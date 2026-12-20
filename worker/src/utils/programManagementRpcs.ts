import type { AuthUser, D1DatabaseConnection } from '../types';
import { bumpPublicSnapshotRevision, hydrateRow } from '../routes/db';
import { generateUuid } from './crypto';
import { syncSingleItemResultsToTally } from './resultTallyRpcs';

export class RpcHttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function asString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseJsonArray<T = unknown>(raw: unknown): T[] {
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

function assertAdminUser(authUser: AuthUser | null, actionLabel: string): AuthUser {
  if (!authUser) {
    throw new RpcHttpError(401, 'UNAUTHORIZED', `Authentication is required to ${actionLabel}.`);
  }
  const normalizedRole = String(authUser.role ?? '').trim().toLowerCase();
  const isAllowed =
    authUser.is_superadmin ||
    normalizedRole === 'admin' ||
    normalizedRole === 'superadmin' ||
    normalizedRole === 'tenant_admin';
  if (!isAllowed) {
    throw new RpcHttpError(403, 'FORBIDDEN', `Administrator access is required to ${actionLabel}.`);
  }
  return authUser;
}

function assertTenantMatch(authUser: AuthUser, targetTenantId: string | null | undefined, actionLabel: string): void {
  if (authUser.is_superadmin) return;
  const userTenant = String(authUser.tenant_id ?? '').trim();
  const resourceTenant = String(targetTenantId ?? '').trim();
  if (userTenant && resourceTenant && userTenant !== resourceTenant) {
    throw new RpcHttpError(403, 'FORBIDDEN', `Cannot ${actionLabel} for another tenant.`);
  }
}

function parseOptionalPositiveInt(
  raw: unknown,
  fieldLabel: string,
  maxValue = 1000,
): { provided: boolean; value: number | null } {
  if (raw === undefined) return { provided: false, value: null };
  if (raw === null || raw === '') return { provided: true, value: null };
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > maxValue) {
    throw new RpcHttpError(400, 'INVALID_INPUT', `${fieldLabel} must be a whole number between 1 and ${maxValue}.`);
  }
  return { provided: true, value: n };
}

/**
 * Updates a single competition item in D1, preserving explicit NULL updates
 * (e.g. clearing max_participants_per_team to Unlimited) and persisting
 * group_min_members / group_max_members / item_name_en.
 */
export async function handleUpdateCompetitionItem(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'update competition settings');
  const itemId = asString(params.p_item_id);
  if (!itemId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Competition item ID is required.');
  }

  const existing = await db
    .prepare(`SELECT * FROM items WHERE id = ? LIMIT 1`)
    .bind(itemId)
    .first<Record<string, unknown>>();
  if (!existing) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Competition item was not found.');
  }

  assertTenantMatch(actor, existing.tenant_id as string | null, 'update competitions');

  const requestedFestivalId = asString(params.p_festival_id);
  if (requestedFestivalId && existing.festival_id && String(existing.festival_id) !== requestedFestivalId) {
    throw new RpcHttpError(403, 'FORBIDDEN', 'Competition item does not belong to the selected festival.');
  }

  const nextNameMl = params.p_item_name_ml !== undefined
    ? asString(params.p_item_name_ml)
    : (existing.item_name_ml as string);
  if (!nextNameMl) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Competition name is required.');
  }

  const existingNameEn = asString(existing.item_name_en);
  const existingNameMl = asString(existing.item_name_ml);
  let nextNameEn = existingNameEn;
  if (params.p_item_name_en !== undefined) {
    nextNameEn = asString(params.p_item_name_en) || nextNameMl;
  } else if (!existingNameEn || existingNameEn === existingNameMl) {
    nextNameEn = nextNameMl;
  }

  let nextCategoryCodesJson = String(existing.category_codes ?? '[]');
  if (params.p_category_codes !== undefined) {
    const parsedCats = parseJsonArray<string>(params.p_category_codes)
      .map((c) => String(c).trim())
      .filter(Boolean);
    if (parsedCats.length === 0) {
      throw new RpcHttpError(400, 'INVALID_INPUT', 'At least one category code is required.');
    }
    nextCategoryCodesJson = JSON.stringify(parsedCats);
  }

  let nextItemType: string | null = (existing.item_type as string | null) ?? null;
  if (params.p_item_type !== undefined) {
    const rawType = asString(params.p_item_type);
    if (rawType === null) {
      nextItemType = null;
    } else {
      const normalizedType = rawType.toLowerCase().replace(/[\s-]+/g, '');
      if (normalizedType === 'stage' || normalizedType === 'onstage') {
        nextItemType = 'stage';
      } else if (normalizedType === 'offstage' || normalizedType === 'off_stage') {
        nextItemType = 'offstage';
      } else {
        throw new RpcHttpError(400, 'INVALID_INPUT', 'Stage type must be stage or offstage.');
      }
    }
  }

  let nextParticipationType = String(existing.participation_type ?? 'individual');
  if (params.p_participation_type !== undefined && params.p_participation_type !== null) {
    const pt = String(params.p_participation_type).trim().toLowerCase();
    if (pt !== 'individual' && pt !== 'group') {
      throw new RpcHttpError(400, 'INVALID_INPUT', 'Participation type must be individual or group.');
    }
    nextParticipationType = pt;
  }

  // Max participants per team: explicit null clears to Unlimited; never allows 0 or negative.
  const maxPerTeamParsed = parseOptionalPositiveInt(
    params.p_max_participants_per_team,
    'Max participants per team',
  );
  const nextMaxPerTeam: number | null = maxPerTeamParsed.provided
    ? maxPerTeamParsed.value
    : existing.max_participants_per_team !== null && existing.max_participants_per_team !== undefined
      ? Number(existing.max_participants_per_team)
      : null;

  // Group min/max members: accept explicit p_group_min_members / p_group_max_members,
  // falling back to legacy p_group_member_count if supplied.
  const legacyCountParsed = parseOptionalPositiveInt(params.p_group_member_count, 'Members per group');
  const minParsed = parseOptionalPositiveInt(params.p_group_min_members, 'Minimum group members');
  const maxParsed = parseOptionalPositiveInt(params.p_group_max_members, 'Maximum group members');

  let nextGroupMin = Number(existing.group_min_members ?? 1);
  let nextGroupMax = Number(existing.group_max_members ?? 1);

  if (minParsed.provided || maxParsed.provided) {
    if (minParsed.provided && minParsed.value !== null) {
      nextGroupMin = minParsed.value;
    }
    if (maxParsed.provided && maxParsed.value !== null) {
      nextGroupMax = maxParsed.value;
    } else if (minParsed.provided && minParsed.value !== null && nextGroupMax < nextGroupMin) {
      nextGroupMax = nextGroupMin;
    }
  } else if (legacyCountParsed.provided && legacyCountParsed.value !== null) {
    nextGroupMin = legacyCountParsed.value;
    nextGroupMax = legacyCountParsed.value;
  }

  if (nextParticipationType === 'group') {
    if (nextGroupMin < 1) nextGroupMin = 1;
    if (nextGroupMax < nextGroupMin) {
      throw new RpcHttpError(400, 'INVALID_INPUT', 'Maximum group members must be greater than or equal to minimum group members.');
    }
  }

  const updated = await db
    .prepare(
      `UPDATE items
       SET item_name_ml = ?,
           item_name_en = ?,
           category_codes = ?,
           item_type = ?,
           participation_type = ?,
           max_participants_per_team = ?,
           group_min_members = ?,
           group_max_members = ?,
           updated_at = ?
       WHERE id = ?
       RETURNING *`,
    )
    .bind(
      nextNameMl,
      nextNameEn,
      nextCategoryCodesJson,
      nextItemType,
      nextParticipationType,
      nextMaxPerTeam,
      nextGroupMin,
      nextGroupMax,
      now,
      itemId,
    )
    .first<Record<string, unknown>>();

  return updated ? hydrateRow(updated) : { ok: true, id: itemId };
}

/**
 * Bulk updates max_participants_per_team (and optional group min/max members)
 * across zero-limit, selected, or all active festival competitions in D1.
 */
export async function handleBulkUpdateItemLimits(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<{
  ok: true;
  updated_count: number;
  remaining_zero_count: number;
  max_participants_per_team: number | null;
}> {
  const actor = assertAdminUser(authUser, 'bulk update competition limits');
  const festivalId = asString(params.p_festival_id);
  if (!festivalId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Festival ID is required.');
  }

  const fest = await db
    .prepare(`SELECT id, tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
    .bind(festivalId)
    .first<{ id: string; tenant_id: string | null }>();
  if (!fest) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Festival was not found.');
  }
  assertTenantMatch(actor, fest.tenant_id, 'update competition limits');

  const modeRaw = (asString(params.p_mode) || 'fix_zero_only').toLowerCase();
  if (!['fix_zero_only', 'all_active', 'selected_ids'].includes(modeRaw)) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Invalid bulk update mode.');
  }

  const maxPerTeamParsed = parseOptionalPositiveInt(
    params.p_max_participants_per_team,
    'Max participants per team',
  );
  if (!maxPerTeamParsed.provided) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Provide a max participants per team limit or null for unlimited.');
  }

  const minParsed = parseOptionalPositiveInt(params.p_group_min_members, 'Minimum group members');
  const maxParsed = parseOptionalPositiveInt(params.p_group_max_members, 'Maximum group members');
  if (
    minParsed.provided &&
    maxParsed.provided &&
    minParsed.value !== null &&
    maxParsed.value !== null &&
    maxParsed.value < minParsed.value
  ) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Maximum group members must be greater than or equal to minimum group members.');
  }

  let updatedCount = 0;

  if (modeRaw === 'fix_zero_only') {
    const res = await db
      .prepare(
        `UPDATE items
         SET max_participants_per_team = ?,
             updated_at = ?
         WHERE festival_id = ?
           AND is_active = 1
           AND max_participants_per_team IS NOT NULL
           AND max_participants_per_team <= 0`,
      )
      .bind(maxPerTeamParsed.value, now, festivalId)
      .run();
    updatedCount = Number(res.meta?.changes ?? 0);
  } else if (modeRaw === 'all_active') {
    const res = await db
      .prepare(
        `UPDATE items
         SET max_participants_per_team = ?,
             updated_at = ?
         WHERE festival_id = ?
           AND is_active = 1`,
      )
      .bind(maxPerTeamParsed.value, now, festivalId)
      .run();
    updatedCount = Number(res.meta?.changes ?? 0);
  } else {
    const itemIds = parseJsonArray<string>(params.p_item_ids)
      .map((id) => String(id).trim())
      .filter(Boolean);
    if (itemIds.length === 0) {
      throw new RpcHttpError(400, 'INVALID_INPUT', 'Select at least one competition to update.');
    }
    const placeholders = itemIds.map(() => '?').join(', ');
    const res = await db
      .prepare(
        `UPDATE items
         SET max_participants_per_team = ?,
             updated_at = ?
         WHERE festival_id = ?
           AND id IN (${placeholders})`,
      )
      .bind(maxPerTeamParsed.value, now, festivalId, ...itemIds)
      .run();
    updatedCount = Number(res.meta?.changes ?? 0);
  }

  // Optional group min/max update on group items within the same scope
  if ((minParsed.provided && minParsed.value !== null) || (maxParsed.provided && maxParsed.value !== null)) {
    const groupMinVal = minParsed.value;
    const groupMaxVal = maxParsed.value;
    if (groupMinVal !== null && groupMaxVal !== null) {
      await db
        .prepare(
          `UPDATE items
           SET group_min_members = ?,
               group_max_members = ?,
               updated_at = ?
           WHERE festival_id = ?
             AND is_active = 1
             AND LOWER(participation_type) = 'group'`,
        )
        .bind(groupMinVal, groupMaxVal, now, festivalId)
        .run();
    } else if (groupMinVal !== null) {
      await db
        .prepare(
          `UPDATE items
           SET group_min_members = ?,
               group_max_members = CASE WHEN COALESCE(group_max_members, 0) < ? THEN ? ELSE group_max_members END,
               updated_at = ?
           WHERE festival_id = ?
             AND is_active = 1
             AND LOWER(participation_type) = 'group'`,
        )
        .bind(groupMinVal, groupMinVal, groupMinVal, now, festivalId)
        .run();
    } else if (groupMaxVal !== null) {
      await db
        .prepare(
          `UPDATE items
           SET group_max_members = ?,
               group_min_members = CASE WHEN COALESCE(group_min_members, 1) > ? THEN ? ELSE group_min_members END,
               updated_at = ?
           WHERE festival_id = ?
             AND is_active = 1
             AND LOWER(participation_type) = 'group'`,
        )
        .bind(groupMaxVal, groupMaxVal, groupMaxVal, now, festivalId)
        .run();
    }
  }

  const remainingRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM items
       WHERE festival_id = ?
         AND is_active = 1
         AND max_participants_per_team IS NOT NULL
         AND max_participants_per_team <= 0`,
    )
    .bind(festivalId)
    .first<{ cnt: number }>();

  return {
    ok: true,
    updated_count: updatedCount,
    remaining_zero_count: Number(remainingRow?.cnt ?? 0),
    max_participants_per_team: maxPerTeamParsed.value,
  };
}

/**
 * Ensures a schedule row exists in D1 for an uploaded/active program so judges
 * can be assigned and access codes generated even before stage scheduling.
 */
export async function handleEnsureProgramSchedule(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'prepare a program schedule for judging');
  const itemId = asString(params.p_item_id);
  if (!itemId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Program item ID is required.');
  }

  const item = await db
    .prepare(`SELECT * FROM items WHERE id = ? LIMIT 1`)
    .bind(itemId)
    .first<Record<string, unknown>>();
  if (!item) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Program item was not found.');
  }

  const festivalId = asString(params.p_festival_id) || asString(item.festival_id);
  if (!festivalId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Festival ID is required.');
  }
  const tenantId = String(item.tenant_id || actor.tenant_id || '');
  assertTenantMatch(actor, tenantId, 'assign judges to this program');

  const existing = await db
    .prepare(
      `SELECT * FROM schedules
       WHERE festival_id = ? AND item_id = ? AND status != 'cancelled'
       ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(festivalId, itemId)
    .first<Record<string, unknown>>();

  let scheduleRow = existing;
  if (!scheduleRow) {
    const durationMin = Math.max(5, Math.min(240, Number(item.duration_minutes ?? 15) || 15));
    const startMs = Date.parse(now) || Date.now();
    const endTime = new Date(startMs + durationMin * 60_000).toISOString();
    const expectedJudgeCount = Math.max(1, Math.min(10, Number(params.p_expected_judge_count ?? 3) || 3));
    const scheduleId = generateUuid();

    scheduleRow = await db
      .prepare(
        `INSERT INTO schedules (
           id, tenant_id, festival_id, item_id, venue_id,
           start_time, end_time, status, expected_judge_count,
           is_public_visible, is_postponed, created_at, updated_at
         ) VALUES (?, ?, ?, ?, NULL, ?, ?, 'scheduled', ?, 1, 0, ?, ?)
         RETURNING *`,
      )
      .bind(scheduleId, tenantId, festivalId, itemId, now, endTime, expectedJudgeCount, now, now)
      .first<Record<string, unknown>>();
  }

  const hydratedSchedule = scheduleRow ? hydrateRow(scheduleRow) : null;
  if (!hydratedSchedule) {
    throw new RpcHttpError(500, 'INTERNAL_ERROR', 'Could not create schedule for this program.');
  }

  const assignedRows = await db
    .prepare(`SELECT judge_id FROM schedule_judge_assignments WHERE schedule_id = ? AND status = 'active'`)
    .bind(String(hydratedSchedule.id))
    .all<{ judge_id: string }>();

  return {
    ...hydratedSchedule,
    items: hydrateRow(item),
    venues: null,
    assigned_judge_ids: (assignedRows.results ?? []).map((r) => r.judge_id),
  };
}

/**
 * Loads all active registrations (individual & group) and existing results
 * for a program so an admin can record paper-judged marks/ranks/grades directly.
 */
export async function handleGetProgramPaperResults(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'view program results');
  const itemId = asString(params.p_item_id);
  const festivalId = asString(params.p_festival_id);
  if (!itemId || !festivalId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Festival ID and Program item ID are required.');
  }

  const item = await db
    .prepare(`SELECT * FROM items WHERE id = ? AND festival_id = ? LIMIT 1`)
    .bind(itemId, festivalId)
    .first<Record<string, unknown>>();
  if (!item) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Program item was not found in this festival.');
  }
  assertTenantMatch(actor, item.tenant_id as string | null, 'view program results');

  const schedule = await db
    .prepare(
      `SELECT id, status, venue_id, start_time, official_participant_bracket
       FROM schedules
       WHERE festival_id = ? AND item_id = ? AND status != 'cancelled'
       ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(festivalId, itemId)
    .first<Record<string, unknown>>();

  const regsRes = await db
    .prepare(
      `SELECT r.id, r.participant_id, r.group_leader_participant_id, r.organisation_id,
              r.is_group_registration, r.entry_kind, r.entry_chest_number, r.code_letter, r.status,
              COALESCE(p.name, lp.name) AS participant_name,
              COALESCE(p.chest_number, r.entry_chest_number, lp.chest_number) AS chest_number,
              COALESCE(p.category_code, lp.category_code) AS category_code,
              COALESCE(o.name, p.org_name, lp.org_name) AS organisation_name
       FROM registrations r
       LEFT JOIN participants p ON p.id = r.participant_id
       LEFT JOIN participants lp ON lp.id = r.group_leader_participant_id
       LEFT JOIN organisations o ON o.id = COALESCE(r.organisation_id, p.organisation_id, lp.organisation_id)
       WHERE r.festival_id = ? AND r.item_id = ? AND COALESCE(r.status, 'approved') NOT IN ('rejected', 'cancelled')
       ORDER BY COALESCE(p.chest_number, r.entry_chest_number, lp.chest_number, r.code_letter, r.id) ASC`,
    )
    .bind(festivalId, itemId)
    .all<Record<string, unknown>>();

  const registrations = regsRes.results ?? [];
  const groupRegIds = registrations
    .filter((r) => Number(r.is_group_registration ?? 0) === 1 || String(r.entry_kind ?? '') === 'general_team')
    .map((r) => String(r.id));

  const memberCountByReg = new Map<string, number>();
  const memberNamesByReg = new Map<string, string[]>();
  if (groupRegIds.length > 0) {
    const placeholders = groupRegIds.map(() => '?').join(', ');
    const gmRes = await db
      .prepare(
        `SELECT gm.registration_id, p.name
         FROM group_members gm
         LEFT JOIN participants p ON p.id = gm.participant_id
         WHERE gm.registration_id IN (${placeholders})
         ORDER BY gm.member_order ASC`,
      )
      .bind(...groupRegIds)
      .all<{ registration_id: string; name: string | null }>();
    for (const gm of gmRes.results ?? []) {
      memberCountByReg.set(gm.registration_id, (memberCountByReg.get(gm.registration_id) ?? 0) + 1);
      const list = memberNamesByReg.get(gm.registration_id) ?? [];
      if (gm.name) list.push(gm.name);
      memberNamesByReg.set(gm.registration_id, list);
    }
  }

  const resultsRes = await db
    .prepare(
      `SELECT * FROM results
       WHERE festival_id = ? AND item_id = ?
       ORDER BY COALESCE(rank, 999) ASC, total_score DESC`,
    )
    .bind(festivalId, itemId)
    .all<Record<string, unknown>>();

  const resultsByReg = new Map<string, Record<string, unknown>>();
  for (const row of resultsRes.results ?? []) {
    const hydrated = hydrateRow(row);
    resultsByReg.set(String(hydrated.registration_id), hydrated);
  }

  const entries = registrations.map((r) => {
    const regId = String(r.id);
    const existingResult = resultsByReg.get(regId) ?? null;
    const isGroup = Number(r.is_group_registration ?? 0) === 1 || String(r.entry_kind ?? '') === 'general_team';
    return {
      registration_id: regId,
      participant_id: r.participant_id ?? r.group_leader_participant_id ?? null,
      participant_name: String(r.participant_name || 'Participant'),
      chest_number: r.chest_number ? String(r.chest_number) : null,
      code_letter: r.code_letter ? String(r.code_letter) : null,
      category_code: r.category_code ? String(r.category_code) : null,
      organisation_id: r.organisation_id ? String(r.organisation_id) : null,
      organisation_name: r.organisation_name ? String(r.organisation_name) : null,
      is_group: isGroup,
      member_count: isGroup ? Math.max(1, memberCountByReg.get(regId) ?? 1) : 1,
      member_names: memberNamesByReg.get(regId) ?? [],
      existing_result: existingResult,
    };
  });

  return {
    item: hydrateRow(item),
    schedule: schedule ? hydrateRow(schedule) : null,
    entries,
    has_published_results: (resultsRes.results ?? []).some(
      (r) => Number(r.published ?? 0) === 1 || String(r.result_status ?? '') === 'published',
    ),
  };
}

export interface PaperResultSubmissionEntry {
  registration_id: string;
  total_score: number | null;
  max_score?: number | null;
  rank: number | null;
  grade: string | null;
  points_awarded: number;
  rank_points?: number;
  grade_points?: number;
}

/**
 * Persists paper-judged results entered directly by an admin from Programs & Entries
 * into the canonical D1 `results` table (supporting both draft save and live publish).
 */
export async function handleSaveProgramPaperResults(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'save paper-judged results');
  const festivalId = asString(params.p_festival_id);
  const itemId = asString(params.p_item_id);
  const publish = Boolean(params.p_publish);
  const rawEntries = parseJsonArray<Record<string, unknown>>(params.p_entries);

  if (!festivalId || !itemId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Festival ID and Program item ID are required.');
  }
  if (rawEntries.length === 0) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Enter at least one participant result before saving.');
  }

  const item = await db
    .prepare(`SELECT * FROM items WHERE id = ? AND festival_id = ? LIMIT 1`)
    .bind(itemId, festivalId)
    .first<Record<string, unknown>>();
  if (!item) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Program item was not found in this festival.');
  }
  const tenantId = String(item.tenant_id || actor.tenant_id || '');
  assertTenantMatch(actor, tenantId, 'save results for this program');

  // Verify every submitted registration belongs to this exact festival + item (prevents IDOR)
  const validRegsRes = await db
    .prepare(
      `SELECT id FROM registrations
       WHERE festival_id = ? AND item_id = ? AND COALESCE(status, 'approved') NOT IN ('rejected', 'cancelled')`,
    )
    .bind(festivalId, itemId)
    .all<{ id: string }>();
  const validRegIds = new Set((validRegsRes.results ?? []).map((r) => r.id));

  const validatedEntries: PaperResultSubmissionEntry[] = [];
  for (const raw of rawEntries) {
    const registrationId = asString(raw.registration_id);
    if (!registrationId || !validRegIds.has(registrationId)) {
      throw new RpcHttpError(400, 'INVALID_INPUT', 'One or more registrations do not belong to this program.');
    }

    let totalScore: number | null = null;
    if (raw.total_score !== null && raw.total_score !== undefined && String(raw.total_score).trim() !== '') {
      const s = Number(raw.total_score);
      if (!Number.isFinite(s) || s < 0 || s > 1000) {
        throw new RpcHttpError(400, 'INVALID_INPUT', 'Marks must be between 0 and 1000.');
      }
      totalScore = Math.round(s * 100) / 100;
    }

    let rank: number | null = null;
    if (raw.rank !== null && raw.rank !== undefined && String(raw.rank).trim() !== '') {
      const r = Number(raw.rank);
      if (!Number.isInteger(r) || r < 1 || r > 100) {
        throw new RpcHttpError(400, 'INVALID_INPUT', 'Rank must be a whole number between 1 and 100.');
      }
      rank = r;
    }

    const gradeRaw = asString(raw.grade);
    const grade = gradeRaw && gradeRaw !== '-' ? gradeRaw.slice(0, 10) : null;

    const pointsAwarded = Number(raw.points_awarded ?? 0);
    if (!Number.isFinite(pointsAwarded) || pointsAwarded < 0 || pointsAwarded > 10000) {
      throw new RpcHttpError(400, 'INVALID_INPUT', 'Points awarded must be a valid non-negative number.');
    }

    // Skip completely empty rows (no score, no rank, no grade)
    if (totalScore === null && rank === null && grade === null) continue;

    validatedEntries.push({
      registration_id: registrationId,
      total_score: totalScore,
      max_score: raw.max_score != null && Number.isFinite(Number(raw.max_score)) ? Number(raw.max_score) : 100,
      rank,
      grade,
      points_awarded: Math.round(pointsAwarded * 100) / 100,
      rank_points: Number.isFinite(Number(raw.rank_points)) ? Number(raw.rank_points) : 0,
      grade_points: Number.isFinite(Number(raw.grade_points)) ? Number(raw.grade_points) : 0,
    });
  }

  if (validatedEntries.length === 0) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Enter marks, rank, or grade for at least one participant.');
  }

  // Link to an existing schedule if present, or ensure one on publish so
  // schedule-aware views (Results, Posters, Certificates, Leaderboard) stay synced.
  let scheduleId = asString(params.p_schedule_id);
  if (scheduleId) {
    const checkSched = await db
      .prepare(`SELECT id FROM schedules WHERE id = ? AND festival_id = ? AND item_id = ? LIMIT 1`)
      .bind(scheduleId, festivalId, itemId)
      .first<{ id: string }>();
    if (!checkSched) scheduleId = null;
  }
  if (!scheduleId) {
    const ensured = await handleEnsureProgramSchedule(
      db,
      actor,
      { p_festival_id: festivalId, p_item_id: itemId },
      now,
    );
    scheduleId = String(ensured.id);
  }

  const pointsConfigVersionRow = await db
    .prepare(`SELECT config_version FROM points_config WHERE festival_id = ? ORDER BY config_version DESC LIMIT 1`)
    .bind(festivalId)
    .first<{ config_version: number }>();
  const configVersion = Number(pointsConfigVersionRow?.config_version ?? 1);

  const savedRows: Record<string, unknown>[] = [];
  for (const entry of validatedEntries) {
    await db
      .prepare(`DELETE FROM results WHERE festival_id = ? AND item_id = ? AND registration_id = ?`)
      .bind(festivalId, itemId, entry.registration_id)
      .run();

    const resultId = generateUuid();
    const calcPayload = JSON.stringify({
      source: 'paper_admin',
      collection_method: 'manual',
      rank_points: entry.rank_points ?? 0,
      grade_points: entry.grade_points ?? 0,
      total_points: entry.points_awarded,
      max_score: entry.max_score ?? 100,
    });
    const auditLog = JSON.stringify([
      {
        action: publish ? 'paper_result_published' : 'paper_result_draft_saved',
        actor_id: actor.id,
        at: now,
      },
    ]);

    const inserted = await db
      .prepare(
        `INSERT INTO results (
           id, tenant_id, festival_id, item_id, registration_id, schedule_id,
           total_score, rank, grade, points_awarded, grade_only,
           published, published_at, published_by, result_status, public_visible,
           points_config_version, points_calculation, audit_log, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING *`,
      )
      .bind(
        resultId,
        tenantId,
        festivalId,
        itemId,
        entry.registration_id,
        scheduleId,
        entry.total_score ?? 0,
        entry.rank,
        entry.grade,
        entry.points_awarded,
        entry.rank === null && entry.grade !== null ? 1 : 0,
        publish ? 1 : 0,
        publish ? now : null,
        publish ? actor.id : null,
        publish ? 'published' : 'draft',
        publish ? 1 : 0,
        configVersion,
        calcPayload,
        auditLog,
        now,
        now,
      )
      .first<Record<string, unknown>>();
    if (inserted) savedRows.push(hydrateRow(inserted));
  }

  if (publish && scheduleId) {
    await db
      .prepare(`UPDATE schedules SET status = 'completed', updated_at = ? WHERE id = ?`)
      .bind(now, scheduleId)
      .run();
  }

  let tallyRecord: Record<string, unknown> | null = null;
  try {
    tallyRecord = await syncSingleItemResultsToTally(
      db,
      tenantId,
      festivalId,
      itemId,
      actor.id,
      now,
      publish ? 'published' : 'waiting_list',
    );
  } catch {
    // Best-effort auto-sync so saving program results never fails if tally sync encounters a transient issue
  }

  if (publish) {
    await bumpPublicSnapshotRevision(db, tenantId, festivalId, now);
  }

  return {
    ok: true,
    saved_count: savedRows.length,
    published: publish,
    schedule_id: scheduleId,
    results: savedRows,
    tally_record: tallyRecord,
  };
}
