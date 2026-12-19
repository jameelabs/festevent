import type { AuthUser, D1DatabaseConnection } from '../types';
import { generateRandomHex, generateUuid } from './crypto';
import { hydrateRow } from '../routes/db';
import { hydratePointsConfigRow } from './pointsConfig';
import { getVisibleOrganisations } from './organisations';
import { ensureTableSchema } from './schemaSync';

function asStr(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  return String(val);
}

function asNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function asArr<T = unknown>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function asObj(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

async function getSystemEventState(
  db: D1DatabaseConnection,
  eventType: string,
): Promise<{ id: string; tenant_id: string | null; data: Record<string, unknown> } | null> {
  await ensureTableSchema(db, 'system_events');
  const row = await db
    .prepare(`SELECT id, tenant_id, payload, event_metadata FROM system_events WHERE event_type = ? LIMIT 1`)
    .bind(eventType)
    .first<{ id: string; tenant_id: string | null; payload: string | null; event_metadata: string | null }>();
  if (!row) return null;
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    data: asObj(row.payload || row.event_metadata),
  };
}

async function upsertSystemEventState(
  db: D1DatabaseConnection,
  eventType: string,
  tenantId: string | null,
  data: Record<string, unknown>,
  now: string,
) {
  await ensureTableSchema(db, 'system_events');
  const serialized = JSON.stringify(data);
  const existing = await getSystemEventState(db, eventType);
  if (existing) {
    await db
      .prepare(`UPDATE system_events SET payload = ?, event_metadata = ? WHERE id = ?`)
      .bind(serialized, serialized, existing.id)
      .run();
    return existing.id;
  }
  const id = generateUuid();
  await db
    .prepare(
      `INSERT INTO system_events (id, tenant_id, event_type, severity, message, payload, event_metadata, created_at)
       VALUES (?, ?, ?, 'info', ?, ?, ?, ?)`,
    )
    .bind(id, tenantId, eventType, eventType, serialized, serialized, now)
    .run();
  return id;
}

async function recordTenantAuditLog(
  db: D1DatabaseConnection,
  tenantId: string,
  actorUserId: string | null,
  action: string,
  details: Record<string, unknown>,
  now: string,
) {
  await db
    .prepare(
      `INSERT INTO tenant_audit_logs (id, tenant_id, actor_user_id, action, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(generateUuid(), tenantId, actorUserId, action, JSON.stringify(details), now)
    .run();
}

async function verifyVenuePin(db: D1DatabaseConnection, venueId: string | null, pin: string | null) {
  if (!venueId) throw new Error('Venue ID is required');
  const venue = await db
    .prepare(`SELECT id, tenant_id, festival_id, name, location, stage_pin FROM venues WHERE id = ? LIMIT 1`)
    .bind(venueId)
    .first<{ id: string; tenant_id: string; festival_id: string | null; name: string; location: string | null; stage_pin: string | null }>();
  if (!venue) throw new Error('Venue not found');
  if (venue.stage_pin && pin !== venue.stage_pin) {
    throw new Error('Invalid stage PIN');
  }
  return venue;
}

async function loadTeamLeaderCtx(db: D1DatabaseConnection, authUser: AuthUser | null | undefined) {
  if (!authUser) return null;
  const row = await db
    .prepare(
      `SELECT tla.id AS assignment_id, tla.festival_team_id,
              ft.parent_tenant_id, ft.festival_id, ft.organisation_id, o.name AS team_name
       FROM team_leader_assignments tla
       JOIN festival_teams ft ON ft.id = tla.festival_team_id
       LEFT JOIN organisations o ON o.id = ft.organisation_id
       WHERE tla.user_id = ? AND tla.status = 'active' AND ft.is_active = 1
       ORDER BY tla.created_at DESC LIMIT 1`,
    )
    .bind(authUser.id)
    .first<Record<string, unknown>>();
  if (row) return row;

  const profile = await db
    .prepare(`SELECT organisation_id, tenant_id FROM profiles WHERE id = ? LIMIT 1`)
    .bind(authUser.id)
    .first<{ organisation_id?: string | null; tenant_id?: string | null }>();
  if (profile?.organisation_id) {
    const ft = await db
      .prepare(
        `SELECT ft.id AS festival_team_id, ft.parent_tenant_id, ft.festival_id, ft.organisation_id, o.name AS team_name
         FROM festival_teams ft
         LEFT JOIN organisations o ON o.id = ft.organisation_id
         WHERE ft.organisation_id = ? AND ft.is_active = 1
         ORDER BY ft.created_at DESC LIMIT 1`,
      )
      .bind(profile.organisation_id)
      .first<Record<string, unknown>>();
    if (ft) return ft;
  }
  return null;
}

async function buildChestOrderState(db: D1DatabaseConnection, festivalId: string) {
  await ensureTableSchema(db, 'festival_calendar');
  const fest = await db
    .prepare(`SELECT id, tenant_id, chest_number_template, chest_number_category_range FROM festival_calendar WHERE id = ? LIMIT 1`)
    .bind(festivalId)
    .first<{ id: string; tenant_id: string; chest_number_template?: string | null; chest_number_category_range?: number | string | null }>();
  if (!fest) throw new Error('Festival not found');

  const stored = await getSystemEventState(db, `chest_order_${festivalId}`);
  const savedCfg = stored?.data ?? {};

  const visibleOrgs = await getVisibleOrganisations(db, fest.tenant_id);
  const childOrgs = visibleOrgs.filter((o) => Boolean(o.parent_id) || o.org_type === 'unit');
  const teamOrgs = childOrgs.length > 0 ? childOrgs : visibleOrgs;

  const partsRes = await db
    .prepare(`SELECT organisation_id, category_code FROM participants WHERE festival_id = ? AND is_terminated = 0`)
    .bind(festivalId)
    .all<{ organisation_id: string | null; category_code: string | null }>();
  const catsRes = await db
    .prepare(`SELECT code, name FROM festival_categories WHERE festival_id = ? AND is_active = 1 ORDER BY sort_order ASC`)
    .bind(festivalId)
    .all<{ code: string; name: string }>();

  const countByOrg = new Map<string, number>();
  const countByCat = new Map<string, number>();
  for (const p of partsRes.results ?? []) {
    if (p.organisation_id) countByOrg.set(p.organisation_id, (countByOrg.get(p.organisation_id) || 0) + 1);
    const code = String(p.category_code || 'GEN').toUpperCase();
    countByCat.set(code, (countByCat.get(code) || 0) + 1);
  }

  const savedTeamOrder = asArr<string>(savedCfg.team_ids);
  const orgById = new Map(teamOrgs.map((o) => [String(o.id), o]));
  const orderedOrgIds = [
    ...savedTeamOrder.filter((id) => orgById.has(id)),
    ...teamOrgs.map((o) => String(o.id)).filter((id) => !savedTeamOrder.includes(id)),
  ];

  const teams = orderedOrgIds.map((id, idx) => {
    const o = orgById.get(id)!;
    const total = countByOrg.get(id) || 0;
    return {
      id,
      name: String(o.name || 'Team'),
      slot_number: idx + 1,
      total,
      numeric: idx + 1,
    };
  });

  const savedCatOrder = asArr<string>(savedCfg.category_codes).map((c) => c.toUpperCase());
  const rawCats = (catsRes.results ?? []).map((c) => ({ code: String(c.code).toUpperCase(), name: String(c.name) }));
  const catByCode = new Map(rawCats.map((c) => [c.code, c]));
  const orderedCatCodes = [
    ...savedCatOrder.filter((c) => catByCode.has(c)),
    ...rawCats.map((c) => c.code).filter((c) => !savedCatOrder.includes(c)),
  ];
  const categories = orderedCatCodes.map((code) => ({
    code,
    name: catByCode.get(code)?.name || code,
    total: countByCat.get(code) || 0,
  }));

  const rangeVal = Number(fest.chest_number_category_range || 100);
  const template: 'team' | 'category' = fest.chest_number_template === 'team' ? 'team' : 'category';

  return {
    festival_id: festivalId,
    template,
    range: rangeVal === 1000 ? 1000 : 100,
    locked: Boolean(savedCfg.locked),
    revision: asNum(savedCfg.revision, 1),
    teams,
    category_order_enabled: Boolean(savedCfg.category_order_enabled),
    categories,
    category_order_available: true,
  };
}

async function applyChestRegeneration(
  db: D1DatabaseConnection,
  festivalId: string,
  state: Awaited<ReturnType<typeof buildChestOrderState>>,
  now: string,
) {
  const partsRes = await db
    .prepare(`SELECT id, organisation_id, category_code, name FROM participants WHERE festival_id = ? AND is_terminated = 0 ORDER BY name ASC, created_at ASC`)
    .bind(festivalId)
    .all<{ id: string; organisation_id: string | null; category_code: string | null; name: string }>();
  const parts = partsRes.results ?? [];

  const teamIdx = new Map(state.teams.map((t, i) => [t.id, i + 1]));
  const catIdx = new Map(state.categories.map((c, i) => [c.code.toUpperCase(), i + 1]));
  const step = state.range === 1000 ? 1000 : 100;

  if (state.template === 'team') {
    const seqByTeam = new Map<string, number>();
    const ordered = [...parts].sort((a, b) => {
      const ta = teamIdx.get(a.organisation_id || '') ?? 999;
      const tb = teamIdx.get(b.organisation_id || '') ?? 999;
      if (ta !== tb) return ta - tb;
      if (state.category_order_enabled) {
        const ca = catIdx.get(String(a.category_code || '').toUpperCase()) ?? 999;
        const cb = catIdx.get(String(b.category_code || '').toUpperCase()) ?? 999;
        if (ca !== cb) return ca - cb;
      }
      return a.name.localeCompare(b.name);
    });
    for (const p of ordered) {
      const tSlot = teamIdx.get(p.organisation_id || '') ?? 1;
      const seq = (seqByTeam.get(p.organisation_id || '') || 0) + 1;
      seqByTeam.set(p.organisation_id || '', seq);
      const chest = String(tSlot * step + seq);
      await db.prepare(`UPDATE participants SET chest_number = ?, updated_at = ? WHERE id = ?`).bind(chest, now, p.id).run();
    }
  } else {
    const seqByCat = new Map<string, number>();
    const ordered = [...parts].sort((a, b) => {
      const ca = catIdx.get(String(a.category_code || '').toUpperCase()) ?? 999;
      const cb = catIdx.get(String(b.category_code || '').toUpperCase()) ?? 999;
      if (ca !== cb) return ca - cb;
      return a.name.localeCompare(b.name);
    });
    for (const p of ordered) {
      const code = String(p.category_code || 'GEN').toUpperCase();
      const cSlot = catIdx.get(code) ?? 1;
      const seq = (seqByCat.get(code) || 0) + 1;
      seqByCat.set(code, seq);
      const chest = String(cSlot * step + seq);
      await db.prepare(`UPDATE participants SET chest_number = ?, updated_at = ? WHERE id = ?`).bind(chest, now, p.id).run();
    }
  }
  return parts.length;
}

async function fetchStageRegistrationsForSchedule(db: D1DatabaseConnection, scheduleId: string) {
  const sched = await db
    .prepare(`SELECT id, festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`)
    .bind(scheduleId)
    .first<{ id: string; festival_id: string; item_id: string }>();
  if (!sched) return [];

  const regsRes = await db
    .prepare(
      `SELECT r.*, COALESCE(p.name, o.name, 'Team Entry') AS participant_name,
              p.chest_number AS participant_chest_number,
              p.category_code AS participant_category_code,
              COALESCE(o.name, p.org_name, 'Team') AS organisation_name,
              o.org_type AS organisation_type
       FROM registrations r
       LEFT JOIN participants p ON p.id = COALESCE(r.participant_id, r.group_leader_participant_id)
       LEFT JOIN organisations o ON o.id = COALESCE(r.organisation_id, p.organisation_id)
       WHERE r.festival_id = ? AND r.item_id = ?
       ORDER BY COALESCE(r.code_letter, 'ZZZ') ASC, COALESCE(p.chest_number, r.entry_chest_number, 'ZZZ') ASC`,
    )
    .bind(sched.festival_id, sched.item_id)
    .all<Record<string, unknown>>();

  const rows: Record<string, unknown>[] = [];
  for (const r of regsRes.results ?? []) {
    const h = hydrateRow(r);
    let members: { name: string; chest_number: string | null }[] | undefined;
    if (Number(r.is_group_registration || 0) === 1) {
      const mRes = await db
        .prepare(
          `SELECT p.name, p.chest_number FROM group_members gm JOIN participants p ON p.id = gm.participant_id WHERE gm.registration_id = ? ORDER BY gm.member_order ASC, p.name ASC`,
        )
        .bind(String(r.id))
        .all<{ name: string; chest_number: string | null }>();
      members = mRes.results ?? [];
    }
    rows.push({
      ...h,
      schedule_id: scheduleId,
      entry_kind: Number(r.is_group_registration || 0) === 1 ? 'general_team' : 'participant',
      is_verified: Number(r.is_verified || 0) === 1,
      members,
    });
  }
  return rows;
}

async function buildTopicDrawState(db: D1DatabaseConnection, scheduleId: string) {
  const sched = await db
    .prepare(`SELECT id, tenant_id, festival_id FROM schedules WHERE id = ? LIMIT 1`)
    .bind(scheduleId)
    .first<{ id: string; tenant_id: string; festival_id: string }>();
  if (!sched) {
    return {
      enabled: false,
      participant_duration_seconds: 180,
      display_token: null,
      displayed_assignment_id: null,
      judging_started: false,
      topics: [],
      assignments: [],
    };
  }
  const cfg = (await getSystemEventState(db, `schedule_topic_cfg_${scheduleId}`))?.data ?? {};
  const topicsRes = await db
    .prepare(`SELECT id, topic_text, is_active, created_at FROM schedule_topics WHERE schedule_id = ? ORDER BY topic_number ASC, created_at ASC`)
    .bind(scheduleId)
    .all<Record<string, unknown>>();
  const drawsRes = await db
    .prepare(
      `SELECT d.id, d.registration_id, d.topic_id, COALESCE(t.topic_text, '') AS topic_text, d.drawn_at, d.display_state
       FROM schedule_topic_draws d
       LEFT JOIN schedule_topics t ON t.id = d.topic_id
       WHERE d.schedule_id = ?
       ORDER BY d.drawn_at DESC`,
    )
    .bind(scheduleId)
    .all<Record<string, unknown>>();
  const marks = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM mark_entries WHERE schedule_id = ?`)
    .bind(scheduleId)
    .first<{ cnt: number }>();

  const seenReg = new Set<string>();
  const assignments = (drawsRes.results ?? []).map((d) => {
    const regId = String(d.registration_id || '');
    const isCurrent = !seenReg.has(regId);
    seenReg.add(regId);
    return {
      id: String(d.id),
      registration_id: regId,
      topic_id: String(d.topic_id || ''),
      topic_text: String(d.topic_text || ''),
      drawn_at: String(d.drawn_at || ''),
      is_current: isCurrent,
    };
  });

  return {
    enabled: cfg.enabled !== false && (topicsRes.results?.length ?? 0) > 0,
    participant_duration_seconds: asNum(cfg.duration_seconds, 180),
    display_token: asStr(cfg.display_token) || `td_${scheduleId.slice(0, 8)}`,
    displayed_assignment_id: asStr(cfg.displayed_assignment_id),
    judging_started: Number(marks?.cnt ?? 0) > 0,
    topics: (topicsRes.results ?? []).map((t) => ({
      id: String(t.id),
      topic_text: String(t.topic_text),
      is_active: Number(t.is_active ?? 1) === 1,
      created_at: t.created_at,
    })),
    assignments,
  };
}

async function buildStageTopicDisplayState(db: D1DatabaseConnection, venueId: string) {
  const venue = await db
    .prepare(`SELECT id, tenant_id, name FROM venues WHERE id = ? LIMIT 1`)
    .bind(venueId)
    .first<{ id: string; tenant_id: string; name: string }>();
  const stored = await getSystemEventState(db, `stage_topic_display_${venueId}`);
  const st = stored?.data ?? {};
  const drawsRes = await db
    .prepare(
      `SELECT d.id AS draw_id, d.schedule_id, d.registration_id, COALESCE(t.topic_text, '') AS topic_text,
              COALESCE(i.item_name_en, i.item_name_ml, 'Program') AS item_name,
              COALESCE(r.code_letter, '') AS code_letter
       FROM schedule_topic_draws d
       JOIN schedules s ON s.id = d.schedule_id
       JOIN items i ON i.id = s.item_id
       LEFT JOIN schedule_topics t ON t.id = d.topic_id
       LEFT JOIN registrations r ON r.id = d.registration_id
       WHERE s.venue_id = ?
       ORDER BY d.drawn_at DESC LIMIT 30`,
    )
    .bind(venueId)
    .all<Record<string, unknown>>();

  const ready = (drawsRes.results ?? []).map((d) => ({
    id: String(d.draw_id),
    schedule_id: String(d.schedule_id),
    registration_id: String(d.registration_id || ''),
    draw_id: String(d.draw_id),
    item_name: String(d.item_name),
    code_letter: String(d.code_letter || ''),
    topic_text: String(d.topic_text || ''),
    duration_seconds: 180,
  }));

  return {
    venue_id: venueId,
    venue_name: venue?.name || 'Stage',
    display_token: asStr(st.display_token) || `std_${venueId.slice(0, 8)}`,
    paused: Boolean(st.paused),
    version: asNum(st.version, 1),
    server_time: new Date().toISOString(),
    on_screen: (st.on_screen as Record<string, unknown> | null) ?? null,
    ready,
  };
}

export async function handleOperationsAndSuperRpc(
  db: D1DatabaseConnection,
  fn: string,
  authUser: AuthUser | null | undefined,
  params: Record<string, unknown>,
  now: string,
): Promise<{ handled: boolean; data?: unknown; count?: number | null }> {
  switch (fn) {
    // ========================================================================
    // TEAM SUBSTITUTIONS
    // ========================================================================
    case 'get_team_leader_individual_substitution_requests':
    case 'get_team_leader_group_substitution_requests': {
      const ctx = await loadTeamLeaderCtx(db, authUser);
      const itemId = asStr(params.p_item_id);
      if (!ctx || !itemId) return { handled: true, data: [] };
      const reqType = fn.includes('group') ? 'group' : 'individual';
      const res = await db
        .prepare(
          `SELECT tsr.id AS request_id, tsr.registration_id,
                  tsr.old_participant_id, op.name AS old_participant_name, op.chest_number AS old_chest_number,
                  tsr.new_participant_id, np.name AS new_participant_name, np.chest_number AS new_chest_number,
                  tsr.reason, tsr.status, tsr.review_note AS admin_reason,
                  tsr.created_at AS requested_at, tsr.reviewed_at AS decided_at
           FROM team_substitution_requests tsr
           LEFT JOIN participants op ON op.id = tsr.old_participant_id
           LEFT JOIN participants np ON np.id = tsr.new_participant_id
           WHERE tsr.festival_team_id = ? AND tsr.item_id = ? AND tsr.request_type = ?
           ORDER BY tsr.created_at DESC`,
        )
        .bind(ctx.festival_team_id, itemId, reqType)
        .all<Record<string, unknown>>();
      const mapped = (res.results ?? []).map((r) => ({
        ...r,
        status: r.status === 'pending' ? 'pending_approval' : String(r.status || 'pending_approval'),
      }));
      return { handled: true, data: mapped };
    }

    case 'team_leader_request_individual_substitution':
    case 'team_leader_request_group_substitution': {
      const ctx = await loadTeamLeaderCtx(db, authUser);
      if (!ctx) throw new Error('Team leader context not found');
      const registrationId = asStr(params.p_registration_id);
      const newParticipantId = asStr(params.p_new_participant_id);
      const reason = asStr(params.p_reason) || '';
      if (!registrationId || !newParticipantId) throw new Error('Registration and replacement participant are required');

      const reg = await db
        .prepare(`SELECT id, item_id, participant_id, group_leader_participant_id FROM registrations WHERE id = ? LIMIT 1`)
        .bind(registrationId)
        .first<{ id: string; item_id: string; participant_id: string | null; group_leader_participant_id: string | null }>();
      if (!reg) throw new Error('Registration not found');

      const reqType = fn.includes('group') ? 'group' : 'individual';
      const oldParticipantId =
        asStr(params.p_old_participant_id) || reg.participant_id || reg.group_leader_participant_id;

      const dup = await db
        .prepare(
          `SELECT id FROM team_substitution_requests
           WHERE registration_id = ? AND request_type = ? AND status IN ('pending', 'pending_approval') LIMIT 1`,
        )
        .bind(registrationId, reqType)
        .first<{ id: string }>();
      if (dup) {
        return { handled: true, data: { status: 'pending_exists', request_id: dup.id } };
      }

      const id = generateUuid();
      await db
        .prepare(
          `INSERT INTO team_substitution_requests (
             id, tenant_id, festival_id, festival_team_id, registration_id, item_id,
             old_participant_id, new_participant_id, request_type, reason, status,
             requested_by, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
        )
        .bind(
          id,
          ctx.parent_tenant_id,
          ctx.festival_id,
          ctx.festival_team_id,
          registrationId,
          reg.item_id,
          oldParticipantId,
          newParticipantId,
          reqType,
          reason,
          authUser?.id || null,
          now,
          now,
        )
        .run();

      return { handled: true, data: { status: 'pending_approval', request_id: id } };
    }

    case 'get_admin_program_substitution_summary': {
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) return { handled: true, data: [] };
      const res = await db
        .prepare(
          `SELECT tsr.item_id, i.item_code, COALESCE(i.item_name_en, i.item_name_ml, 'Program') AS item_name,
                  COUNT(*) AS request_count, MIN(tsr.created_at) AS oldest_requested_at
           FROM team_substitution_requests tsr
           LEFT JOIN items i ON i.id = tsr.item_id
           WHERE tsr.festival_id = ? AND tsr.status IN ('pending', 'pending_approval')
           GROUP BY tsr.item_id, i.item_code, item_name
           ORDER BY oldest_requested_at ASC`,
        )
        .bind(festivalId)
        .all<Record<string, unknown>>();
      return { handled: true, data: res.results ?? [] };
    }

    case 'get_admin_program_substitution_requests': {
      const festivalId = asStr(params.p_festival_id);
      const itemId = asStr(params.p_item_id);
      if (!festivalId || !itemId) return { handled: true, data: [] };
      const res = await db
        .prepare(
          `SELECT tsr.id AS request_id, tsr.registration_id,
                  tsr.old_participant_id, op.name AS old_participant_name, op.chest_number AS old_chest_number,
                  tsr.new_participant_id, np.name AS new_participant_name, np.chest_number AS new_chest_number,
                  tsr.reason, tsr.created_at AS requested_at,
                  ft.organisation_id, COALESCE(o.name, 'Team') AS team_name,
                  i.item_code, COALESCE(i.item_name_en, i.item_name_ml, 'Program') AS item_name,
                  COALESCE(pr.full_name, tsr.requested_by, 'Team Leader') AS requested_by
           FROM team_substitution_requests tsr
           LEFT JOIN participants op ON op.id = tsr.old_participant_id
           LEFT JOIN participants np ON np.id = tsr.new_participant_id
           LEFT JOIN festival_teams ft ON ft.id = tsr.festival_team_id
           LEFT JOIN organisations o ON o.id = ft.organisation_id
           LEFT JOIN items i ON i.id = tsr.item_id
           LEFT JOIN profiles pr ON pr.id = tsr.requested_by
           WHERE tsr.festival_id = ? AND tsr.item_id = ? AND tsr.status IN ('pending', 'pending_approval')
           ORDER BY tsr.created_at ASC`,
        )
        .bind(festivalId, itemId)
        .all<Record<string, unknown>>();
      return { handled: true, data: res.results ?? [] };
    }

    case 'review_team_leader_substitution': {
      const requestId = asStr(params.p_request_id);
      const action = asStr(params.p_action);
      const adminReason = asStr(params.p_admin_reason);
      if (!requestId) return { handled: true, data: { status: 'not_found' } };

      const reqRow = await db
        .prepare(`SELECT * FROM team_substitution_requests WHERE id = ? LIMIT 1`)
        .bind(requestId)
        .first<Record<string, unknown>>();
      if (!reqRow) return { handled: true, data: { status: 'not_found' } };

      const nextStatus = action === 'approve' ? 'approved' : 'rejected';
      if (nextStatus === 'approved') {
        const regId = asStr(reqRow.registration_id);
        const oldPid = asStr(reqRow.old_participant_id);
        const newPid = asStr(reqRow.new_participant_id);
        if (regId && newPid) {
          if (reqRow.request_type === 'group') {
            if (oldPid) {
              await db
                .prepare(`UPDATE group_members SET participant_id = ? WHERE registration_id = ? AND participant_id = ?`)
                .bind(newPid, regId, oldPid)
                .run();
              await db
                .prepare(`UPDATE registrations SET group_leader_participant_id = CASE WHEN group_leader_participant_id = ? THEN ? ELSE group_leader_participant_id END, updated_at = ? WHERE id = ?`)
                .bind(oldPid, newPid, now, regId)
                .run();
            }
          } else {
            await db
              .prepare(`UPDATE registrations SET participant_id = ?, updated_at = ? WHERE id = ?`)
              .bind(newPid, now, regId)
              .run();
          }
        }
      }

      await db
        .prepare(
          `UPDATE team_substitution_requests
           SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(nextStatus, adminReason, authUser?.id || null, now, now, requestId)
        .run();

      return { handled: true, data: { status: nextStatus } };
    }

    // ========================================================================
    // GRACE MARKS
    // ========================================================================
    case 'get_grace_workspace':
    case 'save_grace_draft':
    case 'submit_all_grace_marks': {
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) throw new Error('Festival ID is required');
      const fest = await db
        .prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
        .bind(festivalId)
        .first<{ tenant_id: string }>();
      const tenantId = fest?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001';

      const visibleOrgs = await getVisibleOrganisations(db, tenantId);
      const childOrgs = visibleOrgs.filter((o) => Boolean(o.parent_id) || o.org_type === 'unit');
      const teams = (childOrgs.length > 0 ? childOrgs : visibleOrgs).map((o) => ({
        id: String(o.id),
        name: String(o.name || 'Team'),
      }));

      const stateKey = `grace_workspace_${festivalId}`;
      const existing = await getSystemEventState(db, stateKey);
      const current = existing?.data ?? {};
      const latestPointsRow = await db
        .prepare(`SELECT config_version, config_json FROM points_config WHERE festival_id = ? ORDER BY config_version DESC LIMIT 1`)
        .bind(festivalId)
        .first<{ config_version?: number; config_json?: string }>()
        .catch(() => null);
      const latestPointsCfg = asObj(latestPointsRow?.config_json);
      const configuredGraceFields = asArr<{ id?: string; name?: string; max_marks?: number }>(latestPointsCfg.grace_fields)
        .filter((f) => f && f.id && f.name && Number.isFinite(Number(f.max_marks)))
        .map((f) => ({ id: String(f.id), name: String(f.name), max_marks: Number(f.max_marks) }));
      const hasPointsConfig = Boolean(latestPointsRow);
      const graceEnabled = hasPointsConfig
        ? latestPointsCfg.enable_grace_marks === true
        : current.enabled !== false;

      const revision = asNum(current.revision, 1);
      const configVersion = hasPointsConfig
        ? asNum(latestPointsRow?.config_version, 1)
        : asNum(current.config_version, 1);
      const fields = hasPointsConfig
        ? configuredGraceFields
        : asArr<{ id: string; name: string; max_marks: number }>(current.fields);
      const effectiveFields = hasPointsConfig
        ? fields
        : (fields.length > 0 ? fields : [{ id: 'grace-general', name: 'Grace Marks', max_marks: 10 }]);
      let entries = asObj(current.entries) as Record<string, Record<string, number>>;
      let nextRevision = revision;
      let lastSubmission = (current.last_submission as Record<string, unknown> | null) ?? null;

      if (fn === 'save_grace_draft') {
        entries = asObj(params.p_entries) as Record<string, Record<string, number>>;
        nextRevision = revision + 1;
        await upsertSystemEventState(
          db,
          stateKey,
          tenantId,
          {
            config_version: configVersion,
            enabled: graceEnabled,
            fields: effectiveFields,
            entries,
            revision: nextRevision,
            draft_config_version: configVersion,
            last_submission: lastSubmission,
          },
          now,
        );
      } else if (fn === 'submit_all_grace_marks') {
        const subId = generateUuid();
        nextRevision = revision + 1;
        lastSubmission = {
          id: subId,
          revision: nextRevision,
          config_version: configVersion,
          created_at: now,
        };
        for (const [orgId, teamMap] of Object.entries(entries)) {
          const total = Object.values(teamMap || {}).reduce((acc, v) => acc + asNum(v, 0), 0);
          await db
            .prepare(
              `INSERT INTO grace_workspaces (id, tenant_id, festival_id, organisation_id, status, total_grace_marks, updated_at)
               VALUES (?, ?, ?, ?, 'submitted', ?, ?)`,
            )
            .bind(generateUuid(), tenantId, festivalId, orgId, total, now)
            .run();
          await db
            .prepare(
              `INSERT INTO grace_submissions (id, workspace_id, tenant_id, festival_id, organisation_id, reason, marks, status, submitted_at, created_at)
               VALUES (?, ?, ?, ?, ?, 'Bulk grace marks submission', ?, 'submitted', ?, ?)`,
            )
            .bind(generateUuid(), subId, tenantId, festivalId, orgId, total, now, now)
            .run();
        }
        await upsertSystemEventState(
          db,
          stateKey,
          tenantId,
          {
            config_version: configVersion,
            enabled: graceEnabled,
            fields: effectiveFields,
            entries,
            revision: nextRevision,
            draft_config_version: configVersion,
            last_submission: lastSubmission,
          },
          now,
        );
        return { handled: true, data: { submission_id: subId } };
      }

      return {
        handled: true,
        data: {
          config_version: configVersion,
          enabled: graceEnabled,
          fields: effectiveFields,
          teams,
          entries,
          revision: nextRevision,
          draft_config_version: configVersion,
          last_submission: lastSubmission,
        },
      };
    }

    // ========================================================================
    // CATEGORY TROPHY MODE, POINTS PREVIEW & METADATA RPCS
    // ========================================================================
    case 'get_category_trophy_mode':
    case 'super_get_festival_category_trophy_mode': {
      await ensureTableSchema(db, 'festival_calendar');
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) return { handled: true, data: { enabled: false, public_visible: false } };
      const fest = await db
        .prepare(`SELECT category_trophy_mode FROM festival_calendar WHERE id = ? LIMIT 1`)
        .bind(festivalId)
        .first<{ category_trophy_mode?: string | null }>();
      const enabled = fest?.category_trophy_mode === 'category_trophy' || fest?.category_trophy_mode === 'enabled';
      return { handled: true, data: { enabled, public_visible: enabled } };
    }

    case 'super_set_festival_category_trophy_mode': {
      await ensureTableSchema(db, 'festival_calendar');
      const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
      const festivalId = asStr(params.p_festival_id);
      const enabled = Boolean(params.p_enabled);
      if (!festivalId) throw new Error('Festival ID is required');
      const nextVal = enabled ? 'category_trophy' : 'standard';
      await db
        .prepare(`UPDATE festival_calendar SET category_trophy_mode = ?, updated_at = ? WHERE id = ?`)
        .bind(nextVal, now, festivalId)
        .run();
      await recordTenantAuditLog(
        db,
        tenantId,
        authUser?.id || null,
        'set_category_trophy_mode',
        { festival_id: festivalId, enabled },
        now,
      );
      return { handled: true, data: { enabled } };
    }

    case 'preview_competition_points': {
      const scheduleId = asStr(params.p_schedule_id);
      const rawEntries = asArr<Record<string, unknown>>(params.p_entries);
      let isGroup = false;
      let festivalId: string | null = null;
      if (scheduleId) {
        const sched = await db
          .prepare(`SELECT s.festival_id, i.participation_type FROM schedules s JOIN items i ON i.id = s.item_id WHERE s.id = ? LIMIT 1`)
          .bind(scheduleId)
          .first<{ festival_id: string; participation_type: string }>();
        if (sched) {
          festivalId = sched.festival_id;
          isGroup = sched.participation_type === 'group';
        }
      }
      const rawCfg = festivalId
        ? await db
            .prepare(`SELECT * FROM points_config WHERE festival_id = ? ORDER BY config_version DESC LIMIT 1`)
            .bind(festivalId)
            .first<Record<string, unknown>>()
        : null;
      const cfg = rawCfg ? hydratePointsConfigRow(hydrateRow(rawCfg)) : null;
      const thresholds = asObj(cfg?.grade_thresholds ?? cfg?.thresholds);
      const tAPlus = asNum(thresholds.a_plus ?? thresholds['A+'], 80);
      const tA = asNum(thresholds.a ?? thresholds.A, 70);
      const tB = asNum(thresholds.b ?? thresholds.B, 60);
      const tC = asNum(thresholds.c ?? thresholds.C, 50);
      const brackets = asArr<Record<string, unknown>>(cfg?.point_brackets);
      const defaultBracket = brackets.find((b) => b?.enabled !== false) ?? brackets[0];
      const bracketPts = asArr<unknown>(defaultBracket?.points);
      const gradeAPlusPts = asNum(bracketPts[0] ?? cfg?.grade_a_plus, 5);
      const gradeAPts = asNum(bracketPts[1] ?? cfg?.grade_a, 3);
      const gradeBPts = asNum(bracketPts[2] ?? cfg?.grade_b, 1);
      const gradeCPts = asNum(bracketPts[3] ?? cfg?.grade_c, 0);

      const scored = rawEntries.map((entry) => {
        const rawMarks = asArr<{ total?: number; maximum?: number }>(entry.raw_marks);
        const total = rawMarks.length
          ? rawMarks.reduce((s, m) => s + asNum(m.total, 0), 0) / rawMarks.length
          : asNum(entry.total_score, 0);
        const max = rawMarks.length
          ? rawMarks.reduce((s, m) => s + asNum(m.maximum, 100), 0) / rawMarks.length
          : 100;
        const pct = max > 0 ? (total / max) * 100 : 0;
        let grade: string | null = null;
        let gradePts = 0;
        if (pct >= tAPlus) {
          grade = 'A+';
          gradePts = gradeAPlusPts;
        } else if (pct >= tA) {
          grade = 'A';
          gradePts = gradeAPts;
        } else if (pct >= tB) {
          grade = 'B';
          gradePts = gradeBPts;
        } else if (pct >= tC) {
          grade = 'C';
          gradePts = gradeCPts;
        }
        return { registration_id: String(entry.registration_id || ''), total_score: total, pct, grade, gradePts };
      });

      const sorted = [...scored].sort((a, b) => b.total_score - a.total_score);
      const r1 = asNum(cfg?.rank_1_points ?? cfg?.individual_first, 5);
      const r2 = asNum(cfg?.rank_2_points ?? cfg?.individual_second, 3);
      const r3 = asNum(cfg?.rank_3_points ?? cfg?.individual_third, 1);
      const g1 = asNum(cfg?.group_first ?? cfg?.rank_1_points, r1);
      const g2 = asNum(cfg?.group_second ?? cfg?.rank_2_points, r2);
      const g3 = asNum(cfg?.group_third ?? cfg?.rank_3_points, r3);
      const rows = sorted.map((item, idx) => {
        const rank = item.total_score > 0 ? idx + 1 : null;
        const rankPts =
          rank === 1
            ? (isGroup ? g1 : r1)
            : rank === 2
              ? (isGroup ? g2 : r2)
              : rank === 3
                ? (isGroup ? g3 : r3)
                : 0;
        return {
          registration_id: item.registration_id,
          total_score: Number(item.total_score.toFixed(2)),
          rank,
          grade: item.grade,
          points_awarded: rankPts + item.gradePts,
        };
      });
      return { handled: true, data: { schedule_id: scheduleId, rows, entries: rows } };
    }

    case 'get_schedule_scoring_mode': {
      const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
      const scheduleId = asStr(params.p_schedule_id);
      if (scheduleId) {
        const me = await db
          .prepare(`SELECT entry_mode_snapshot FROM mark_entries WHERE schedule_id = ? LIMIT 1`)
          .bind(scheduleId)
          .first<{ entry_mode_snapshot?: string | null }>();
        if (me?.entry_mode_snapshot === 'total_only') return { handled: true, data: 'total_only' };
        if (me?.entry_mode_snapshot === 'criteria') return { handled: true, data: 'criteria' };
      }
      const cfg = await db
        .prepare(`SELECT criteria_scoring_enabled FROM tenant_feature_settings WHERE tenant_id = ? LIMIT 1`)
        .bind(tenantId)
        .first<{ criteria_scoring_enabled: number }>();
      return { handled: true, data: cfg && Number(cfg.criteria_scoring_enabled) === 0 ? 'total_only' : 'criteria' };
    }

    case 'get_judge_management_status':
    case 'get_public_verification_status': {
      const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
      const schedulesRes = await db
        .prepare(`SELECT id, item_id, festival_id FROM schedules WHERE tenant_id = ?`)
        .bind(tenantId)
        .all<{ id: string; item_id: string; festival_id: string }>();
      const rows = [];
      for (const s of schedulesRes.results ?? []) {
        const [codesRes, marksRes, resRes] = await db.batch<{ cnt: number }>([
          db.prepare(`SELECT COUNT(*) AS cnt FROM registrations WHERE festival_id = ? AND item_id = ? AND code_letter IS NOT NULL`).bind(s.festival_id, s.item_id),
          db.prepare(`SELECT COUNT(*) AS cnt FROM mark_entries WHERE schedule_id = ?`).bind(s.id),
          db.prepare(`SELECT COUNT(*) AS cnt FROM results WHERE schedule_id = ? AND published = 1`).bind(s.id),
        ]);
        const hasCodes = Number((codesRes.results?.[0] as { cnt: number } | undefined)?.cnt ?? 0) > 0;
        const hasMarks = Number((marksRes.results?.[0] as { cnt: number } | undefined)?.cnt ?? 0) > 0;
        const hasResults = Number((resRes.results?.[0] as { cnt: number } | undefined)?.cnt ?? 0) > 0;
        rows.push({
          schedule_id: s.id,
          has_codes: hasCodes,
          has_marks: hasMarks,
          has_results: hasResults,
        });
      }
      return { handled: true, data: rows };
    }

    case 'get_judge_topic_assignments': {
      const token = (asStr(params.p_token) || '').toUpperCase().trim();
      if (!token) return { handled: true, data: [] };
      const jt = await db
        .prepare(`SELECT schedule_id FROM judge_tokens WHERE UPPER(token) = ? AND is_revoked = 0 LIMIT 1`)
        .bind(token)
        .first<{ schedule_id: string }>();
      if (!jt) return { handled: true, data: [] };
      const drawsRes = await db
        .prepare(
          `SELECT d.registration_id, COALESCE(t.topic_text, '') AS topic_text
           FROM schedule_topic_draws d
           LEFT JOIN schedule_topics t ON t.id = d.topic_id
           WHERE d.schedule_id = ?
           ORDER BY d.drawn_at DESC`,
        )
        .bind(jt.schedule_id)
        .all<{ registration_id: string; topic_text: string }>();
      return { handled: true, data: drawsRes.results ?? [] };
    }

    case 'get_tenant_leaderboard_agent_prompt': {
      const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
      const row = await db
        .prepare(`SELECT agent_prompt FROM festival_leaderboard_settings WHERE tenant_id = ? LIMIT 1`)
        .bind(tenantId)
        .first<{ agent_prompt?: string | null }>();
      return { handled: true, data: row?.agent_prompt ?? null };
    }

    case 'festival_readonly_program_comparison': {
      const mode = asStr(params.p_mode) || 'options';
      const linkId = asStr(params.p_link_id);
      const pin = asStr(params.p_pin);
      const portalRows = await db
        .prepare(`SELECT tenant_id, key_name, key_value FROM system_api_keys WHERE provider = 'festival_readonly_portal' AND is_active = 1`)
        .all<{ tenant_id: string; key_name: string; key_value: string }>();
      let festivalId: string | null = null;
      for (const r of portalRows.results ?? []) {
        const parsed = asObj(r.key_value);
        if (String(parsed.link_id || '') === linkId && String(parsed.pin || '') === pin) {
          festivalId = r.key_name || String(parsed.festival_id || '');
          break;
        }
      }
      if (!festivalId) return { handled: true, data: { status: 'denied', rows: [] } };
      if (mode === 'options') {
        const res = await db
          .prepare(`SELECT id AS item_id, item_code, COALESCE(item_name_en, item_name_ml) AS item_name, category_codes, participation_type FROM items WHERE festival_id = ? AND is_active = 1 ORDER BY item_code ASC`)
          .bind(festivalId)
          .all<Record<string, unknown>>();
        const opts: Record<string, unknown>[] = [];
        for (const it of res.results ?? []) {
          const cats = asArr<string>(it.category_codes);
          for (const cat of cats.length ? cats : ['GEN']) {
            opts.push({
              item_id: it.item_id,
              item_code: it.item_code,
              item_name: it.item_name,
              category: cat,
              kind: it.participation_type === 'group' ? 'group' : 'individual',
            });
          }
        }
        return { handled: true, data: { status: 'ok', rows: opts } };
      }
      return { handled: true, data: { status: 'ok', rows: [] } };
    }

    // ========================================================================
    // SUPER ADMIN & CHEST NUMBER CONTROL
    // ========================================================================
    case 'super_update_tenant_name': {
      const tenantId = asStr(params.p_tenant_id);
      const name = asStr(params.p_name);
      if (!tenantId || !name) throw new Error('Tenant ID and name are required');
      await db.prepare(`UPDATE tenants SET name = ?, updated_at = ? WHERE id = ?`).bind(name, now, tenantId).run();
      await recordTenantAuditLog(db, tenantId, authUser?.id || null, 'update_tenant_name', { table_name: 'tenants', new_value: name }, now);
      return { handled: true, data: name };
    }

    case 'super_update_organisation_name': {
      const tenantId = asStr(params.p_tenant_id);
      const name = asStr(params.p_name);
      if (!tenantId || !name) throw new Error('Tenant ID and organisation name are required');
      const tenant = await db.prepare(`SELECT organisation_id FROM tenants WHERE id = ? LIMIT 1`).bind(tenantId).first<{ organisation_id: string | null }>();
      if (tenant?.organisation_id) {
        await db.prepare(`UPDATE organisations SET name = ?, updated_at = ? WHERE id = ?`).bind(name, now, tenant.organisation_id).run();
      } else {
        await db.prepare(`UPDATE organisations SET name = ?, updated_at = ? WHERE tenant_id = ? AND parent_id IS NULL`).bind(name, now, tenantId).run();
      }
      await recordTenantAuditLog(db, tenantId, authUser?.id || null, 'update_organisation_name', { table_name: 'organisations', new_value: name }, now);
      return { handled: true, data: name };
    }

    case 'super_update_festival_name': {
      const tenantId = asStr(params.p_tenant_id);
      const festivalId = asStr(params.p_festival_id);
      const name = asStr(params.p_name);
      if (!festivalId || !name) throw new Error('Festival ID and name are required');
      await db.prepare(`UPDATE festival_calendar SET custom_name = ?, updated_at = ? WHERE id = ?`).bind(name, now, festivalId).run();
      if (tenantId) {
        await recordTenantAuditLog(db, tenantId, authUser?.id || null, 'update_festival_name', { table_name: 'festival_calendar', new_value: name }, now);
      }
      return { handled: true, data: name };
    }

    case 'super_list_tenant_audit_logs': {
      const tenantId = asStr(params.p_tenant_id);
      const limit = Math.min(200, Math.max(1, asNum(params.p_limit, 80)));
      if (!tenantId) return { handled: true, data: [] };
      const res = await db
        .prepare(`SELECT id, action, details, created_at FROM tenant_audit_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT ?`)
        .bind(tenantId, limit)
        .all<{ id: string; action: string; details: string; created_at: string }>();
      const rows = (res.results ?? []).map((r) => {
        const d = asObj(r.details);
        return {
          id: r.id,
          action: r.action,
          table_name: String(d.table_name || 'tenants'),
          old_value: d.old_value ?? null,
          new_value: d.new_value ?? d,
          created_at: r.created_at,
        };
      });
      return { handled: true, data: rows };
    }

    case 'super_update_chest_settings': {
      await ensureTableSchema(db, 'festival_calendar');
      const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) throw new Error('Festival ID is required');
      const template = asStr(params.p_template) === 'team' ? 'team' : 'category';
      const range = asNum(params.p_range, 100) === 1000 ? '1000' : '100';
      await db
        .prepare(`UPDATE festival_calendar SET chest_number_template = ?, chest_number_category_range = ?, updated_at = ? WHERE id = ?`)
        .bind(template, range, now, festivalId)
        .run();
      const state = await buildChestOrderState(db, festivalId);
      await applyChestRegeneration(db, festivalId, state, now);
      await recordTenantAuditLog(db, tenantId, authUser?.id || null, 'update_chest_settings', { table_name: 'festival_calendar', template, range }, now);
      return { handled: true, data: state };
    }

    case 'get_festival_chest_order': {
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) throw new Error('Festival ID is required');
      return { handled: true, data: await buildChestOrderState(db, festivalId) };
    }

    case 'save_festival_chest_order':
    case 'save_festival_chest_order_with_categories': {
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) throw new Error('Festival ID is required');
      const existing = await buildChestOrderState(db, festivalId);
      if (existing.locked) throw new Error('Chest numbers are locked');
      const teamIds = asArr<string>(params.p_team_ids);
      const categoryCodes = params.p_category_codes ? asArr<string>(params.p_category_codes) : existing.categories.map((c) => c.code);
      const catEnabled = params.p_category_order_enabled !== undefined ? Boolean(params.p_category_order_enabled) : existing.category_order_enabled;
      const fest = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId).first<{ tenant_id: string }>();

      await upsertSystemEventState(
        db,
        `chest_order_${festivalId}`,
        fest?.tenant_id ?? null,
        {
          locked: existing.locked,
          revision: existing.revision + 1,
          team_ids: teamIds,
          category_codes: categoryCodes,
          category_order_enabled: catEnabled,
        },
        now,
      );
      const nextState = await buildChestOrderState(db, festivalId);
      await applyChestRegeneration(db, festivalId, nextState, now);
      return { handled: true, data: nextState };
    }

    case 'set_festival_chest_lock': {
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) throw new Error('Festival ID is required');
      const locked = Boolean(params.p_locked);
      const stored = await getSystemEventState(db, `chest_order_${festivalId}`);
      const prev = stored?.data ?? {};
      const fest = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId).first<{ tenant_id: string }>();
      await upsertSystemEventState(
        db,
        `chest_order_${festivalId}`,
        fest?.tenant_id ?? null,
        {
          ...prev,
          locked,
          revision: asNum(prev.revision, 1) + 1,
        },
        now,
      );
      return { handled: true, data: await buildChestOrderState(db, festivalId) };
    }

    // ========================================================================
    // STAGE & VENUE PORTAL
    // ========================================================================
    case 'stage_management_read_mode':
    case 'stage_venue_portal_read_mode': {
      return { handled: true, data: 'v1' };
    }

    case 'get_stage_management_registrations': {
      const scheduleId = asStr(params.p_schedule_id);
      if (scheduleId) {
        return { handled: true, data: await fetchStageRegistrationsForSchedule(db, scheduleId) };
      }
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) return { handled: true, data: [] };
      const res = await db
        .prepare(
          `SELECT r.*, COALESCE(p.name, o.name, 'Team Entry') AS participant_name,
                  p.chest_number AS participant_chest_number, p.category_code AS participant_category_code,
                  COALESCE(o.name, p.org_name, 'Team') AS organisation_name, o.org_type AS organisation_type
           FROM registrations r
           LEFT JOIN participants p ON p.id = COALESCE(r.participant_id, r.group_leader_participant_id)
           LEFT JOIN organisations o ON o.id = COALESCE(r.organisation_id, p.organisation_id)
           WHERE r.festival_id = ? LIMIT 500`,
        )
        .bind(festivalId)
        .all<Record<string, unknown>>();
      return { handled: true, data: (res.results ?? []).map(hydrateRow) };
    }

    case 'get_stage_management_postponed_schedule_ids': {
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) return { handled: true, data: [] };
      const res = await db
        .prepare(`SELECT id AS schedule_id FROM schedules WHERE festival_id = ? AND is_postponed = 1`)
        .bind(festivalId)
        .all<{ schedule_id: string }>();
      return { handled: true, data: res.results ?? [] };
    }

    case 'get_stage_management_venue_codes': {
      const festivalId = asStr(params.p_festival_id);
      let tenantId = authUser?.tenant_id || null;
      if (festivalId) {
        const festOwner = await db
          .prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
          .bind(festivalId)
          .first<{ tenant_id: string | null }>();
        if (festOwner?.tenant_id) {
          if (!authUser?.is_superadmin && authUser?.tenant_id && festOwner.tenant_id !== authUser.tenant_id) {
            return { handled: true, data: [] };
          }
          tenantId = festOwner.tenant_id;
        }
      }
      const res = festivalId
        ? await db
            .prepare(`SELECT id AS venue_id, stage_pin AS pin FROM venues WHERE festival_id = ? OR tenant_id = ?`)
            .bind(festivalId, tenantId || '')
            .all<{ venue_id: string; pin: string | null }>()
        : await db
            .prepare(`SELECT id AS venue_id, stage_pin AS pin FROM venues WHERE tenant_id = ?`)
            .bind(tenantId || '')
            .all<{ venue_id: string; pin: string | null }>();
      return { handled: true, data: res.results ?? [] };
    }

    case 'stage_set_schedule_postponed': {
      const scheduleId = asStr(params.p_schedule_id);
      const postponed = params.p_is_postponed ? 1 : 0;
      await db.prepare(`UPDATE schedules SET is_postponed = ?, updated_at = ? WHERE id = ?`).bind(postponed, now, scheduleId).run();
      return { handled: true, data: { ok: true, is_postponed: postponed === 1 } };
    }

    case 'stage_update_registration':
    case 'stage_venue_portal_update_registration': {
      if (fn === 'stage_venue_portal_update_registration') {
        await verifyVenuePin(db, asStr(params.p_venue_id), asStr(params.p_pin));
      }
      const regId = asStr(params.p_registration_id);
      const action = asStr(params.p_action);
      if (!regId) throw new Error('Registration ID is required');
      if (action === 'verify') {
        await db.prepare(`UPDATE registrations SET is_verified = 1, updated_at = ? WHERE id = ?`).bind(now, regId).run();
      } else if (action === 'unverify') {
        await db.prepare(`UPDATE registrations SET is_verified = 0, updated_at = ? WHERE id = ?`).bind(now, regId).run();
      } else if (action === 'reject') {
        await db.prepare(`UPDATE registrations SET status = 'rejected', updated_at = ? WHERE id = ?`).bind(now, regId).run();
      } else if (action === 'restore') {
        await db.prepare(`UPDATE registrations SET status = 'approved', updated_at = ? WHERE id = ?`).bind(now, regId).run();
      }
      return { handled: true, data: { ok: true } };
    }

    case 'get_admin_schedule_checkin_state':
    case 'get_venue_schedule_checkin_state':
    case 'admin_schedule_checkin_action':
    case 'venue_schedule_checkin_action': {
      if (fn.startsWith('venue_') || fn.startsWith('get_venue_')) {
        await verifyVenuePin(db, asStr(params.p_venue_id), asStr(params.p_pin));
      }
      const scheduleId = asStr(params.p_schedule_id);
      if (!scheduleId) return { handled: true, data: { cancelled_ids: [], submitted_stage_ids: [] } };
      const key = `schedule_checkin_${scheduleId}`;
      const existing = await getSystemEventState(db, key);
      const state = {
        cancelled_ids: asArr<string>(existing?.data.cancelled_ids),
        submitted_stage_ids: asArr<string>(existing?.data.submitted_stage_ids),
      };
      if (fn.endsWith('_action')) {
        const action = asStr(params.p_action);
        const stageId = asStr(params.p_stage_id) || 'main';
        const regId = asStr(params.p_registration_id);
        if (action === 'cancel_one' && regId && !state.cancelled_ids.includes(regId)) {
          state.cancelled_ids.push(regId);
          await db.prepare(`UPDATE registrations SET checkin_cancelled = 1, updated_at = ? WHERE id = ?`).bind(now, regId).run();
        } else if (action === 'submit' && !state.submitted_stage_ids.includes(stageId)) {
          state.submitted_stage_ids.push(stageId);
        } else if (action === 'cancel_remaining') {
          const regs = await fetchStageRegistrationsForSchedule(db, scheduleId);
          for (const r of regs) {
            const rid = String(r.id);
            if (!r.is_verified && r.status !== 'rejected' && !state.cancelled_ids.includes(rid)) {
              state.cancelled_ids.push(rid);
              await db.prepare(`UPDATE registrations SET checkin_cancelled = 1, updated_at = ? WHERE id = ?`).bind(now, rid).run();
            }
          }
        }
        await upsertSystemEventState(db, key, authUser?.tenant_id || null, state, now);
      }
      return { handled: true, data: state };
    }

    case 'get_admin_schedule_substages':
    case 'get_venue_schedule_substages': {
      if (fn.startsWith('get_venue_')) {
        await verifyVenuePin(db, asStr(params.p_venue_id), asStr(params.p_pin));
      }
      const scheduleId = asStr(params.p_schedule_id);
      if (!scheduleId) return { handled: true, data: [] };
      const row = await db
        .prepare(`SELECT substage_config FROM schedules WHERE id = ? LIMIT 1`)
        .bind(scheduleId)
        .first<{ substage_config?: string | null }>();
      return { handled: true, data: asArr(row?.substage_config) };
    }

    case 'update_schedule_assignment_scoped': {
      const scheduleId = asStr(params.p_schedule_id);
      const venueId = asStr(params.p_venue_id);
      const updateSubstages = Boolean(params.p_update_substages);
      const substageConfig = JSON.stringify(params.p_substage_config ?? []);
      if (!scheduleId) throw new Error('Schedule ID is required');
      const updated = await db
        .prepare(
          `UPDATE schedules
           SET venue_id = ?,
               substage_config = CASE WHEN ? = 1 THEN ? ELSE substage_config END,
               updated_at = ?
           WHERE id = ? RETURNING *`,
        )
        .bind(venueId, updateSubstages ? 1 : 0, substageConfig, now, scheduleId)
        .first<Record<string, unknown>>();
      return { handled: true, data: updated ? hydrateRow(updated) : null };
    }

    case 'stage_management_schedule_summary_v2': {
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) return { handled: true, data: [] };
      const res = await db
        .prepare(
          `SELECT s.id AS schedule_id,
                  (SELECT COUNT(*) FROM registrations r WHERE r.festival_id = s.festival_id AND r.item_id = s.item_id AND r.status != 'rejected') AS active_count,
                  (SELECT COUNT(*) FROM registrations r WHERE r.festival_id = s.festival_id AND r.item_id = s.item_id AND r.is_verified = 1) AS verified_count,
                  (SELECT COUNT(*) FROM registrations r WHERE r.festival_id = s.festival_id AND r.item_id = s.item_id AND r.code_letter IS NOT NULL) AS coded_count,
                  (SELECT COUNT(*) FROM registrations r WHERE r.festival_id = s.festival_id AND r.item_id = s.item_id AND r.status = 'rejected') AS rejected_count
           FROM schedules s WHERE s.festival_id = ?`,
        )
        .bind(festivalId)
        .all<Record<string, unknown>>();
      return {
        handled: true,
        data: (res.results ?? []).map((r) => ({
          schedule_id: String(r.schedule_id),
          active_count: asNum(r.active_count),
          verified_count: asNum(r.verified_count),
          coded_count: asNum(r.coded_count),
          rejected_count: asNum(r.rejected_count),
        })),
      };
    }

    case 'stage_venue_portal_summary_v2':
    case 'stage_venue_portal_data_with_letters': {
      const venue = await verifyVenuePin(db, asStr(params.p_venue_id), asStr(params.p_pin));
      const schedsRes = await db
        .prepare(
          `SELECT s.*, i.item_code, i.item_name_en, i.item_name_ml, i.category_codes, v.name AS venue_name
           FROM schedules s
           JOIN items i ON i.id = s.item_id
           LEFT JOIN venues v ON v.id = s.venue_id
           WHERE s.venue_id = ?
           ORDER BY s.start_time ASC`,
        )
        .bind(venue.id)
        .all<Record<string, unknown>>();
      const schedules = (schedsRes.results ?? []).map((s) => hydrateRow(s));
      if (fn === 'stage_venue_portal_summary_v2') {
        const summaries = [];
        for (const s of schedules) {
          const regs = await fetchStageRegistrationsForSchedule(db, String(s.id));
          summaries.push({
            ...s,
            registration_summary: {
              active_count: regs.filter((r) => r.status !== 'rejected').length,
              verified_count: regs.filter((r) => Boolean(r.is_verified)).length,
              coded_count: regs.filter((r) => Boolean(r.code_letter)).length,
              rejected_count: regs.filter((r) => r.status === 'rejected').length,
            },
          });
        }
        return {
          handled: true,
          data: { venue: { id: venue.id, name: venue.name, location: venue.location }, schedules: summaries },
        };
      }
      const allRegs: Record<string, unknown>[] = [];
      for (const s of schedules) {
        allRegs.push(...(await fetchStageRegistrationsForSchedule(db, String(s.id))));
      }
      return {
        handled: true,
        data: { venue: { id: venue.id, name: venue.name, location: venue.location }, schedules, registrations: allRegs },
      };
    }

    case 'stage_venue_portal_schedule_detail_v2': {
      await verifyVenuePin(db, asStr(params.p_venue_id), asStr(params.p_pin));
      const scheduleId = asStr(params.p_schedule_id);
      return {
        handled: true,
        data: { registrations: scheduleId ? await fetchStageRegistrationsForSchedule(db, scheduleId) : [] },
      };
    }

    case 'stage_venue_portal_edit_code_letter': {
      await verifyVenuePin(db, asStr(params.p_venue_id), asStr(params.p_pin));
      const regId = asStr(params.p_registration_id);
      const letter = asStr(params.p_code_letter);
      await db.prepare(`UPDATE registrations SET code_letter = ?, updated_at = ? WHERE id = ?`).bind(letter, now, regId).run();
      return { handled: true, data: { ok: true, registration_id: regId, code_letter: letter } };
    }

    case 'stage_venue_portal_draw_letters': {
      await verifyVenuePin(db, asStr(params.p_venue_id), asStr(params.p_pin));
      const scheduleId = asStr(params.p_schedule_id);
      const sched = await db.prepare(`SELECT festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ festival_id: string; item_id: string }>();
      if (!sched) return { handled: true, data: [] };
      const regs = await db
        .prepare(`SELECT id FROM registrations WHERE festival_id = ? AND item_id = ? AND status != 'rejected'`)
        .bind(sched.festival_id, sched.item_id)
        .all<{ id: string }>();
      const ids = (regs.results ?? []).map((r) => r.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const assigned: { registration_id: string; code_letter: string }[] = [];
      for (let i = 0; i < ids.length; i++) {
        const code = i < 26 ? letters[i] : `${letters[Math.floor(i / 26) - 1]}${letters[i % 26]}`;
        await db.prepare(`UPDATE registrations SET code_letter = ?, updated_at = ? WHERE id = ?`).bind(code, now, ids[i]).run();
        assigned.push({ registration_id: ids[i], code_letter: code });
      }
      return { handled: true, data: assigned };
    }

    case 'stage_venue_portal_lock_schedule': {
      await verifyVenuePin(db, asStr(params.p_venue_id), asStr(params.p_pin));
      await db
        .prepare(`UPDATE schedules SET is_shuffle_locked = 1, shuffle_locked_at = ?, updated_at = ? WHERE id = ?`)
        .bind(now, now, asStr(params.p_schedule_id))
        .run();
      return { handled: true, data: { ok: true } };
    }

    case 'stage_venue_portal_set_schedule_status': {
      await verifyVenuePin(db, asStr(params.p_venue_id), asStr(params.p_pin));
      await db
        .prepare(`UPDATE schedules SET status = ?, updated_at = ? WHERE id = ?`)
        .bind(asStr(params.p_status) || 'scheduled', now, asStr(params.p_schedule_id))
        .run();
      return { handled: true, data: { ok: true } };
    }

    // ========================================================================
    // SCHEDULE TOPIC DRAWS & DISPLAY
    // ========================================================================
    case 'admin_schedule_topic_draw_state':
    case 'stage_portal_topic_draw_state': {
      const scheduleId = asStr(params.p_schedule_id);
      if (!scheduleId) throw new Error('Schedule ID is required');
      return { handled: true, data: await buildTopicDrawState(db, scheduleId) };
    }

    case 'admin_save_schedule_topics':
    case 'admin_save_schedule_topics_and_enable': {
      const scheduleId = asStr(params.p_schedule_id);
      const topics = asArr<{ id?: string; topic_text: string }>(params.p_topics);
      const durationSeconds = asNum(params.p_duration_seconds, 180);
      if (!scheduleId) throw new Error('Schedule ID is required');
      const sched = await db.prepare(`SELECT tenant_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ tenant_id: string }>();
      const tenantId = sched?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001';

      const prevCfg = (await getSystemEventState(db, `schedule_topic_cfg_${scheduleId}`))?.data ?? {};
      const displayToken = asStr(prevCfg.display_token) || `td_${scheduleId.slice(0, 8)}`;
      await upsertSystemEventState(
        db,
        `schedule_topic_cfg_${scheduleId}`,
        tenantId,
        {
          ...prevCfg,
          enabled: fn === 'admin_save_schedule_topics_and_enable' ? true : prevCfg.enabled !== false,
          duration_seconds: durationSeconds,
          display_token: displayToken,
        },
        now,
      );

      await db.prepare(`DELETE FROM schedule_topics WHERE schedule_id = ?`).bind(scheduleId).run();
      const saved: { id: string; topic_text: string }[] = [];
      for (let i = 0; i < topics.length; i++) {
        const text = String(topics[i].topic_text || '').trim();
        if (!text) continue;
        const id = topics[i].id || generateUuid();
        await db
          .prepare(`INSERT INTO schedule_topics (id, tenant_id, schedule_id, topic_text, topic_number, is_active, is_drawn, created_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?)`)
          .bind(id, tenantId, scheduleId, text, i + 1, now)
          .run();
        saved.push({ id, topic_text: text });
      }
      return { handled: true, data: saved };
    }

    case 'admin_delete_schedule_topic': {
      const topicId = asStr(params.p_topic_id);
      if (topicId) await db.prepare(`DELETE FROM schedule_topics WHERE id = ?`).bind(topicId).run();
      return { handled: true, data: { ok: true } };
    }

    case 'stage_set_schedule_topic_active':
    case 'stage_portal_set_topic_active': {
      const topicId = asStr(params.p_topic_id);
      const active = params.p_active ? 1 : 0;
      if (topicId) await db.prepare(`UPDATE schedule_topics SET is_active = ? WHERE id = ?`).bind(active, topicId).run();
      return { handled: true, data: { ok: true } };
    }

    case 'stage_draw_schedule_topic':
    case 'stage_portal_draw_topic': {
      const scheduleId = asStr(params.p_schedule_id);
      const registrationId = asStr(params.p_registration_id);
      if (!scheduleId || !registrationId) throw new Error('Schedule and registration are required');
      const sched = await db.prepare(`SELECT tenant_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ tenant_id: string }>();
      const topicsRes = await db
        .prepare(`SELECT id, topic_text FROM schedule_topics WHERE schedule_id = ? AND is_active = 1`)
        .bind(scheduleId)
        .all<{ id: string; topic_text: string }>();
      const pool = topicsRes.results ?? [];
      if (pool.length === 0) throw new Error('No active topics available to draw');
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      const prevDraw = await db
        .prepare(`SELECT id FROM schedule_topic_draws WHERE schedule_id = ? AND registration_id = ? ORDER BY drawn_at DESC LIMIT 1`)
        .bind(scheduleId, registrationId)
        .first<{ id: string }>();
      const assignId = generateUuid();
      await db
        .prepare(
          `INSERT INTO schedule_topic_draws (id, tenant_id, schedule_id, topic_id, registration_id, display_state, is_paused, drawn_at)
           VALUES (?, ?, ?, ?, ?, 'ready', 0, ?)`,
        )
        .bind(assignId, sched?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001', scheduleId, chosen.id, registrationId, now)
        .run();
      await db.prepare(`UPDATE schedule_topics SET is_drawn = 1 WHERE id = ?`).bind(chosen.id).run();
      return {
        handled: true,
        data: {
          assignment_id: assignId,
          registration_id: registrationId,
          topic_id: chosen.id,
          topic_text: chosen.topic_text,
          drawn_at: now,
          judging_started: false,
          replaced_assignment_id: prevDraw?.id ?? null,
        },
      };
    }

    case 'stage_set_schedule_topic_display': {
      const scheduleId = asStr(params.p_schedule_id);
      const assignId = asStr(params.p_assignment_id);
      if (!scheduleId) throw new Error('Schedule ID is required');
      const prevCfg = (await getSystemEventState(db, `schedule_topic_cfg_${scheduleId}`))?.data ?? {};
      await upsertSystemEventState(
        db,
        `schedule_topic_cfg_${scheduleId}`,
        authUser?.tenant_id || null,
        { ...prevCfg, displayed_assignment_id: assignId },
        now,
      );
      return { handled: true, data: { ok: true } };
    }

    case 'get_schedule_topic_display': {
      const displayToken = asStr(params.p_display_token);
      if (!displayToken) return { handled: true, data: null };
      const all = await db
        .prepare(`SELECT event_type, payload FROM system_events WHERE event_type LIKE 'schedule_topic_cfg_%'`)
        .all<{ event_type: string; payload: string }>();
      for (const row of all.results ?? []) {
        const cfg = asObj(row.payload);
        if (cfg.display_token === displayToken && cfg.displayed_assignment_id) {
          const draw = await db
            .prepare(`SELECT t.topic_text FROM schedule_topic_draws d JOIN schedule_topics t ON t.id = d.topic_id WHERE d.id = ? LIMIT 1`)
            .bind(String(cfg.displayed_assignment_id))
            .first<{ topic_text: string }>();
          return { handled: true, data: draw?.topic_text ?? null };
        }
      }
      return { handled: true, data: null };
    }

    case 'stage_portal_topic_display_state':
    case 'admin_stage_topic_display_state': {
      const venueId = asStr(params.p_venue_id);
      if (!venueId) throw new Error('Venue ID is required');
      return { handled: true, data: await buildStageTopicDisplayState(db, venueId) };
    }

    case 'stage_portal_topic_show_draw':
    case 'stage_portal_topic_show_selected':
    case 'stage_portal_topic_set_paused':
    case 'stage_portal_topic_show_next':
    case 'admin_stage_topic_show_draw':
    case 'admin_stage_topic_show_selected':
    case 'admin_stage_topic_set_paused':
    case 'admin_stage_topic_show_next': {
      const venueId = asStr(params.p_venue_id);
      if (!venueId) throw new Error('Venue ID is required');
      const curr = await buildStageTopicDisplayState(db, venueId);
      let nextOnScreen = curr.on_screen;
      let nextPaused = curr.paused;

      if (fn.endsWith('_set_paused')) {
        nextPaused = Boolean(params.p_paused);
      } else if (fn.endsWith('_show_next')) {
        const pick = curr.ready[0];
        if (pick) {
          nextOnScreen = {
            draw_id: pick.draw_id,
            item_name: pick.item_name,
            code_letter: pick.code_letter,
            topic_text: pick.topic_text,
            duration_seconds: pick.duration_seconds,
            published_at: now,
          };
        }
      } else {
        nextOnScreen = {
          draw_id: asStr(params.p_draw_id),
          item_name: asStr(params.p_expected_item_name) || 'Program',
          code_letter: asStr(params.p_expected_code_letter) || '',
          topic_text: asStr(params.p_expected_topic_text) || '',
          duration_seconds: asNum(params.p_expected_duration_seconds, 180),
          published_at: now,
        };
      }

      await upsertSystemEventState(
        db,
        `stage_topic_display_${venueId}`,
        authUser?.tenant_id || null,
        {
          display_token: curr.display_token,
          paused: nextPaused,
          version: curr.version + 1,
          on_screen: nextOnScreen,
        },
        now,
      );
      return { handled: true, data: await buildStageTopicDisplayState(db, venueId) };
    }

    case 'get_stage_topic_display': {
      const displayToken = asStr(params.p_display_token);
      if (!displayToken) return { handled: true, data: null };
      const all = await db
        .prepare(`SELECT payload FROM system_events WHERE event_type LIKE 'stage_topic_display_%'`)
        .all<{ payload: string }>();
      for (const row of all.results ?? []) {
        const st = asObj(row.payload);
        if (st.display_token === displayToken) {
          return {
            handled: true,
            data: {
              version: asNum(st.version, 1),
              paused: Boolean(st.paused),
              has_topics: true,
              server_time: now,
              on_screen: st.on_screen ?? null,
            },
          };
        }
      }
      return { handled: true, data: null };
    }

    // ========================================================================
    // SMART ANNOUNCER V2 & PORTALS
    // ========================================================================
    case 'smart_announcer_session_admin': {
      const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
      const festivalId = asStr(params.p_festival_id);
      const action = asStr(params.p_action);

      if (action === 'close') {
        await db.prepare(`UPDATE smart_announcer_credentials SET is_active = 0 WHERE tenant_id = ?`).bind(tenantId).run();
        return { handled: true, data: null };
      }

      const active = await db
        .prepare(`SELECT id, device_name AS token FROM smart_announcer_credentials WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at DESC LIMIT 1`)
        .bind(tenantId)
        .first<{ id: string; token: string }>();

      if (action === 'create' || !active) {
        if (action !== 'create') return { handled: true, data: null };
        const token = `ann_${generateRandomHex(6).toLowerCase()}`;
        const pin = String(1000 + Math.floor(Math.random() * 9000));
        const id = generateUuid();
        await db.prepare(`UPDATE smart_announcer_credentials SET is_active = 0 WHERE tenant_id = ?`).bind(tenantId).run();
        await db
          .prepare(`INSERT INTO smart_announcer_credentials (id, tenant_id, festival_id, device_name, pin_code, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)`)
          .bind(id, tenantId, festivalId, token, pin, now)
          .run();
        return { handled: true, data: { id, token, pin } };
      }
      return { handled: true, data: active };
    }

    case 'smart_announcer_team_candidates': {
      const festivalId = asStr(params.p_festival_id);
      if (!festivalId) return { handled: true, data: [], count: 0 };
      const res = await db
        .prepare(
          `SELECT DISTINCT i.id, COALESCE(i.item_name_en, i.item_name_ml) AS name, i.item_code, i.category_codes
           FROM results r
           JOIN items i ON i.id = r.item_id
           WHERE r.festival_id = ? AND r.published = 1
             AND NOT EXISTS (SELECT 1 FROM smart_announcer_queue q WHERE q.festival_id = r.festival_id AND q.schedule_id = r.item_id)
           ORDER BY i.item_code ASC`,
        )
        .bind(festivalId)
        .all<Record<string, unknown>>();
      const items = (res.results ?? []).map((r) => ({
        id: String(r.id),
        name: String(r.name || 'Program'),
        item_code: r.item_code ? String(r.item_code) : null,
        category_codes: asArr<string>(r.category_codes),
      }));
      return { handled: true, data: items, count: items.length };
    }

    case 'smart_announcer_batch_preview_v2': {
      const festivalId = asStr(params.p_festival_id);
      const teamId = asStr(params.p_team_id);
      const batchSize = Math.max(1, asNum(params.p_batch_size, 5));
      const explicitIds = asArr<string>(params.p_item_ids);

      const candRes = festivalId
        ? await db
            .prepare(`SELECT DISTINCT r.item_id FROM results r WHERE r.festival_id = ? AND r.published = 1`)
            .bind(festivalId)
            .all<{ item_id: string }>()
        : { results: [] };
      const poolIds = explicitIds.length ? explicitIds : (candRes.results ?? []).map((r) => r.item_id).slice(0, batchSize);

      const items = [];
      for (const itemId of poolIds) {
        const res = await db
          .prepare(
            `SELECT COALESCE(reg.organisation_id, p.organisation_id) AS organisation_id,
                    SUM(COALESCE(r.points_awarded, 0)) AS pts
             FROM results r
             JOIN registrations reg ON reg.id = r.registration_id
             LEFT JOIN participants p ON p.id = COALESCE(reg.participant_id, reg.group_leader_participant_id)
             WHERE r.festival_id = ? AND r.item_id = ?
             GROUP BY COALESCE(reg.organisation_id, p.organisation_id)`,
          )
          .bind(festivalId, itemId)
          .all<{ organisation_id: string | null; pts: number }>();
        const deltas = (res.results ?? [])
          .filter((d) => d.organisation_id)
          .map((d) => ({ organisation_id: String(d.organisation_id), points: asNum(d.pts) }));
        const teamPts = deltas.find((d) => d.organisation_id === teamId)?.points ?? 0;
        items.push({
          item_id: itemId,
          team_rank: 1,
          team_points: teamPts,
          leader_gap: 0,
          spread: 0,
          max_adjacent_gap: 0,
          target_is_first: true,
          target_tied_first: false,
          point_deltas: deltas,
          standings: deltas.map((d, idx) => ({
            organisation_id: d.organisation_id,
            total_points: d.points,
            projected_rank: idx + 1,
          })),
        });
      }

      return {
        handled: true,
        data: {
          batch_size: batchSize,
          batch_spread: 0,
          minimum_batch_spread: 0,
          minimum_team_first_spread: 0,
          mode_met: true,
          available_modes: { very_small: true, small: true, medium: true, high: true, auto: true },
          items,
          candidate_count: candRes.results?.length ?? items.length,
          target_reaches_first: items.length > 0,
          target_first_step: items.length > 0 ? 1 : null,
          target_is_first_at_batch_end: items.length > 0,
          target_tied_first_at_batch_end: false,
          lookahead_steps: 0,
          lookahead_target_first_checkpoints: 0,
          lookahead_max_spread: 0,
          lookahead_first_step: null,
          search_width: 1,
          selection_note: '',
          schedules: [],
        },
      };
    }

    case 'smart_announcer_send_batch_v2': {
      const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
      const festivalId = asStr(params.p_festival_id);
      const itemIds = asArr<string>(params.p_item_ids);
      const batchId = generateUuid();
      await db
        .prepare(`INSERT INTO smart_announcer_batches (id, tenant_id, festival_id, title, status, created_by, created_at) VALUES (?, ?, ?, 'Batch', 'queued', ?, ?)`)
        .bind(batchId, tenantId, festivalId, authUser?.id || null, now)
        .run();
      for (const itemId of itemIds) {
        await db
          .prepare(`INSERT INTO smart_announcer_queue (id, batch_id, tenant_id, festival_id, schedule_id, announcement_text, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`)
          .bind(generateUuid(), batchId, tenantId, festivalId, itemId, itemId, now)
          .run();
      }
      return { handled: true, data: { ok: true, batch_id: batchId, queued_count: itemIds.length } };
    }

    case 'smart_announcer_device_login': {
      const token = asStr(params.p_token);
      const pin = asStr(params.p_pin);
      const cred = await db
        .prepare(`SELECT id, tenant_id, pin_code FROM smart_announcer_credentials WHERE device_name = ? AND is_active = 1 LIMIT 1`)
        .bind(token)
        .first<{ id: string; tenant_id: string; pin_code: string }>();
      if (!cred || cred.pin_code !== pin) {
        return { handled: true, data: { status: 'invalid' } };
      }
      const deviceToken = generateRandomHex(16);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      await db
        .prepare(`INSERT INTO smart_announcer_sessions (id, credential_id, tenant_id, device_token, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(generateUuid(), cred.id, cred.tenant_id, deviceToken, expiresAt, now)
        .run();
      return { handled: true, data: { status: 'ok', device_token: deviceToken } };
    }

    case 'smart_announcer_get_queue_pin':
    case 'smart_announcer_poll_queue_pin': {
      const token = asStr(params.p_token);
      const pin = asStr(params.p_pin);
      const cred = await db
        .prepare(`SELECT tenant_id, festival_id, pin_code FROM smart_announcer_credentials WHERE device_name = ? AND is_active = 1 LIMIT 1`)
        .bind(token)
        .first<{ tenant_id: string; festival_id: string | null; pin_code: string }>();
      if (!cred || cred.pin_code !== pin) {
        return { handled: true, data: { status: 'invalid', items: [] } };
      }
      const res = await db
        .prepare(
          `SELECT q.schedule_id AS item_id, q.announced_at, COALESCE(i.item_name_en, i.item_name_ml, 'Program') AS item_name, i.category_codes
           FROM smart_announcer_queue q
           LEFT JOIN items i ON i.id = q.schedule_id
           WHERE q.tenant_id = ?
           ORDER BY q.created_at ASC`,
        )
        .bind(cred.tenant_id)
        .all<Record<string, unknown>>();
      const items = (res.results ?? []).map((r, idx) => ({
        item_id: String(r.item_id || ''),
        item_name: String(r.item_name || 'Program'),
        queue_position: idx + 1,
        announced_at: r.announced_at ?? null,
        category_codes: asArr<string>(r.category_codes),
        result_details: [],
      }));
      return { handled: true, data: { status: 'ok', items } };
    }

    case 'smart_announcer_mark_announced':
    case 'smart_announcer_mark_announced_pin': {
      const token = asStr(params.p_token);
      const itemId = asStr(params.p_item_id);
      const cred = await db
        .prepare(`SELECT tenant_id, pin_code FROM smart_announcer_credentials WHERE device_name = ? AND is_active = 1 LIMIT 1`)
        .bind(token)
        .first<{ tenant_id: string; pin_code: string }>();
      if (!cred) return { handled: true, data: { status: 'invalid' } };
      if (fn.endsWith('_pin') && asStr(params.p_pin) !== cred.pin_code) {
        return { handled: true, data: { status: 'invalid' } };
      }
      await db
        .prepare(`UPDATE smart_announcer_queue SET status = 'announced', announced_at = ? WHERE tenant_id = ? AND schedule_id = ?`)
        .bind(now, cred.tenant_id, itemId)
        .run();
      return { handled: true, data: { status: 'ok' } };
    }

    default:
      return { handled: false };
  }
}
