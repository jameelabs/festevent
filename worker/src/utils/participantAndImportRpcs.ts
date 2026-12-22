import type { AuthUser, D1DatabaseConnection } from '../types';
import { generateUuid, sha256Hex } from './crypto';
import { hydrateRow } from '../routes/db';
import {
  extractChestNumberDigits,
  getVisibleOrganisationIds,
  getVisibleOrganisations,
} from './organisations';
import { ensureTableSchema } from './schemaSync';

function asStr(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  return String(val);
}

function asNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function asArray<T = unknown>(raw: unknown): T[] {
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

async function computeIntegrityHash(participant: Record<string, unknown>): Promise<string> {
  return sha256Hex(
    `${participant.id}:${participant.organisation_id ?? ''}:${participant.is_locked ? 1 : 0}:${participant.updated_at ?? ''}`,
  );
}

export async function handlePreviewBulkUnitAssignment(
  db: D1DatabaseConnection,
  authUser: AuthUser | null | undefined,
  params: Record<string, unknown>,
) {
  await ensureTableSchema(db, 'participants');
  const participantIds = asArray<string>(params.p_participant_ids).filter(Boolean);
  if (participantIds.length === 0) return [];
  const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || '';
  const visibleOrgIds = tenantId ? await getVisibleOrganisationIds(db, tenantId) : [];

  const rows: Record<string, unknown>[] = [];
  const chunkSize = 80;
  for (let i = 0; i < participantIds.length; i += chunkSize) {
    const chunk = participantIds.slice(i, i + chunkSize);
    const res = await db
      .prepare(`SELECT * FROM participants WHERE id IN (${chunk.map(() => '?').join(', ')})`)
      .bind(...chunk)
      .all<Record<string, unknown>>();
    for (const p of res.results ?? []) {
      if (
        tenantId &&
        p.tenant_id !== tenantId &&
        !(typeof p.organisation_id === 'string' && visibleOrgIds.includes(p.organisation_id))
      ) {
        continue;
      }
      rows.push({
        id: p.id,
        name: p.name,
        organisation_id: p.organisation_id ?? null,
        is_locked: Number(p.is_locked || 0) === 1,
        lock_reason: p.lock_reason ?? null,
        lock_scope: p.lock_scope ?? null,
        integrity_hash: await computeIntegrityHash(p),
      });
    }
  }
  return rows;
}

export async function handleExecuteBulkUnitAssignment(
  db: D1DatabaseConnection,
  authUser: AuthUser | null | undefined,
  params: Record<string, unknown>,
  now: string,
) {
  await ensureTableSchema(db, 'participants');
  await ensureTableSchema(db, 'participant_unit_audit_logs');

  const participantIds = asArray<string>(params.p_participant_ids).filter(Boolean);
  const expectedHashes = asArray<string>(params.p_expected_hashes);
  const targetUnitId = asStr(params.p_target_unit_id);
  const batchId = asStr(params.p_batch_id) || generateUuid();
  const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || '';

  if (!targetUnitId) {
    return { success: false, error: 'Target organisation ID is required', updated_count: 0, skipped_count: 0, failed_count: 0 };
  }

  const targetOrg = await db
    .prepare(`SELECT id, name, tenant_id FROM organisations WHERE id = ? AND archived_at IS NULL LIMIT 1`)
    .bind(targetUnitId)
    .first<{ id: string; name: string; tenant_id: string | null }>();
  if (!targetOrg) {
    return { success: false, error: 'Target organisation not found', updated_count: 0, skipped_count: 0, failed_count: 0 };
  }

  let updatedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < participantIds.length; i++) {
    const pid = participantIds[i];
    const expectedHash = expectedHashes[i];
    const part = await db
      .prepare(`SELECT * FROM participants WHERE id = ? LIMIT 1`)
      .bind(pid)
      .first<Record<string, unknown>>();
    if (!part) {
      failedCount++;
      continue;
    }
    if (Number(part.is_locked || 0) === 1) {
      skippedCount++;
      continue;
    }
    if (expectedHash) {
      const currentHash = await computeIntegrityHash(part);
      if (currentHash !== expectedHash) {
        failedCount++;
        continue;
      }
    }
    const oldOrgId = asStr(part.organisation_id);
    if (oldOrgId === targetOrg.id) {
      skippedCount++;
      continue;
    }

    await db
      .prepare(`UPDATE participants SET organisation_id = ?, org_name = ?, updated_at = ? WHERE id = ?`)
      .bind(targetOrg.id, targetOrg.name, now, pid)
      .run();

    await db
      .prepare(`UPDATE registrations SET organisation_id = ?, updated_at = ? WHERE participant_id = ? AND is_group_registration = 0`)
      .bind(targetOrg.id, now, pid)
      .run();

    await db
      .prepare(
        `INSERT INTO participant_unit_audit_logs (
           id, batch_id, tenant_id, participant_id,
           previous_organisation_id, new_organisation_id,
           old_unit_id, new_unit_id,
           is_reverted, changed_by, changed_at, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      )
      .bind(
        generateUuid(),
        batchId,
        tenantId || String(part.tenant_id || ''),
        pid,
        oldOrgId,
        targetOrg.id,
        oldOrgId,
        targetOrg.id,
        authUser?.id || null,
        now,
        now,
      )
      .run();

    updatedCount++;
  }

  return {
    success: true,
    updated_count: updatedCount,
    skipped_count: skippedCount,
    failed_count: failedCount,
  };
}

export async function handleRollbackUnitAssignment(
  db: D1DatabaseConnection,
  params: Record<string, unknown>,
  now: string,
) {
  await ensureTableSchema(db, 'participant_unit_batches');
  await ensureTableSchema(db, 'participant_unit_audit_logs');

  const batchId = asStr(params.p_batch_id);
  if (!batchId) {
    return { success: false, error: 'Batch ID is required', reverted_count: 0, skipped_count: 0 };
  }

  const logsRes = await db
    .prepare(`SELECT * FROM participant_unit_audit_logs WHERE batch_id = ? AND COALESCE(is_reverted, 0) = 0`)
    .bind(batchId)
    .all<Record<string, unknown>>();

  let revertedCount = 0;
  let skippedCount = 0;
  const skipReasons: { name: string; reason: string }[] = [];

  for (const log of logsRes.results ?? []) {
    const pid = String(log.participant_id || '');
    const part = await db
      .prepare(`SELECT id, name, is_locked, lock_reason FROM participants WHERE id = ? LIMIT 1`)
      .bind(pid)
      .first<{ id: string; name: string; is_locked: number; lock_reason?: string | null }>();
    if (!part) {
      skippedCount++;
      skipReasons.push({ name: pid, reason: 'Participant no longer exists' });
      continue;
    }
    if (Number(part.is_locked || 0) === 1) {
      skippedCount++;
      skipReasons.push({ name: part.name, reason: part.lock_reason || 'Participant is locked' });
      continue;
    }

    const prevOrgId = asStr(log.previous_organisation_id ?? log.old_unit_id);
    let prevOrgName: string | null = null;
    if (prevOrgId) {
      const org = await db
        .prepare(`SELECT name FROM organisations WHERE id = ? LIMIT 1`)
        .bind(prevOrgId)
        .first<{ name: string }>();
      prevOrgName = org?.name ?? null;
    }

    await db
      .prepare(`UPDATE participants SET organisation_id = ?, org_name = ?, updated_at = ? WHERE id = ?`)
      .bind(prevOrgId, prevOrgName, now, pid)
      .run();

    await db
      .prepare(`UPDATE registrations SET organisation_id = ?, updated_at = ? WHERE participant_id = ? AND is_group_registration = 0`)
      .bind(prevOrgId, now, pid)
      .run();

    await db
      .prepare(`UPDATE participant_unit_audit_logs SET is_reverted = 1, reverted_at = ? WHERE id = ?`)
      .bind(now, String(log.id))
      .run();

    revertedCount++;
  }

  const batchStatus = skippedCount > 0 && revertedCount > 0 ? 'partial' : 'rolled_back';
  await db
    .prepare(`UPDATE participant_unit_batches SET status = ?, skipped_count = ?, skip_reasons = ?, completed_at = ? WHERE id = ?`)
    .bind(batchStatus, skippedCount, JSON.stringify(skipReasons), now, batchId)
    .run();

  return {
    success: true,
    reverted_count: revertedCount,
    skipped_count: skippedCount,
  };
}

const IMPORT_DEFAULT_CATEGORY: Record<string, string> = {
  execute_junior_import_chunk: 'JR',
  execute_senior_import_chunk: 'SR',
  execute_upper_primary_import_chunk: 'UP',
  execute_lp_import_chunk: 'LP',
  execute_hs_import_chunk: 'HS',
  execute_hss_import_chunk: 'HSS',
  execute_general_import_chunk: 'GEN',
};

export async function handleParticipantImportChunk(
  db: D1DatabaseConnection,
  fn: string,
  authUser: AuthUser | null | undefined,
  params: Record<string, unknown>,
  now: string,
) {
  const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
  const festivalId = asStr(params.p_festival_id);
  if (!festivalId) throw new Error('Festival ID is required for import');

  const rows = asArray<Record<string, unknown>>(params.p_participants ?? params.p_rows);
  const defaultCat = IMPORT_DEFAULT_CATEGORY[fn] || 'GEN';

  const visibleOrgs = await getVisibleOrganisations(db, tenantId);
  const orgByName = new Map<string, { id: string; name: string }>();
  const orgById = new Map<string, { id: string; name: string }>();
  let fallbackOrg: { id: string; name: string } | null = null;
  for (const o of visibleOrgs) {
    const id = String(o.id || '');
    const name = String(o.name || '');
    if (!id) continue;
    orgById.set(id, { id, name });
    if (name) orgByName.set(name.trim().toLowerCase(), { id, name });
    if (!fallbackOrg && o.parent_id) fallbackOrg = { id, name };
  }
  if (!fallbackOrg && visibleOrgs[0]) {
    fallbackOrg = { id: String(visibleOrgs[0].id), name: String(visibleOrgs[0].name || '') };
  }

  const itemsRes = await db
    .prepare(`SELECT id, item_code, participation_type FROM items WHERE festival_id = ? AND is_active = 1`)
    .bind(festivalId)
    .all<{ id: string; item_code: string; participation_type: string }>();
  const itemByCode = new Map<string, { id: string; participation_type: string }>();
  for (const it of itemsRes.results ?? []) {
    if (it.item_code) itemByCode.set(it.item_code.trim().toLowerCase(), it);
  }

  let importedParticipants = 0;
  let skippedParticipants = 0;
  let importedRegistrations = 0;
  let skippedRegistrations = 0;
  const invalidItems: string[] = [];
  const errors: string[] = [];

  for (const entry of rows) {
    const rawName = String(entry.name || '').trim();
    if (!rawName) {
      skippedParticipants++;
      continue;
    }
    const chestNo = asStr(entry.chest_number || entry.chest_no);
    const catCode = (asStr(entry.category_code || entry.category) || defaultCat).toUpperCase();
    const gender = String(entry.gender || 'boys').toLowerCase();
    const rawOrgId = asStr(entry.organisation_id);
    const rawOrgName = asStr(entry.org_name || entry.organisation_name || entry.team || entry.unit || entry.unit_name);

    let resolvedOrg = rawOrgId ? orgById.get(rawOrgId) ?? null : null;
    if (!resolvedOrg && rawOrgName) {
      resolvedOrg = orgByName.get(rawOrgName.trim().toLowerCase()) ?? null;
    }
    if (!resolvedOrg) {
      resolvedOrg = fallbackOrg;
    }

    let existingPart: { id: string; organisation_id: string | null } | null = null;
    if (chestNo) {
      existingPart = await db
        .prepare(`SELECT id, organisation_id FROM participants WHERE festival_id = ? AND chest_number = ? LIMIT 1`)
        .bind(festivalId, chestNo)
        .first<{ id: string; organisation_id: string | null }>();
    }

    let participantId: string;
    let participantOrgId = existingPart?.organisation_id ?? resolvedOrg?.id ?? null;
    if (existingPart) {
      participantId = existingPart.id;
      skippedParticipants++;
    } else {
      participantId = generateUuid();
      const slugBase = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'participant';
      const slug = `${slugBase}-${chestNo || participantId.slice(0, 6)}-${participantId.slice(0, 4)}`;
      await db
        .prepare(
          `INSERT INTO participants (
             id, tenant_id, festival_id, organisation_id, org_name,
             name, gender, dob, category_code, chest_number, unique_code,
             class_std, phone, email, status, is_verified, profile_slug, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 1, ?, ?, ?)`,
        )
        .bind(
          participantId,
          tenantId,
          festivalId,
          resolvedOrg?.id ?? null,
          resolvedOrg?.name ?? rawOrgName ?? null,
          rawName,
          gender,
          asStr(entry.dob),
          catCode,
          chestNo,
          chestNo ? `FE-${chestNo}` : `FE-${participantId.slice(0, 8)}`,
          asStr(entry.class_std),
          asStr(entry.phone),
          asStr(entry.email),
          slug,
          now,
          now,
        )
        .run();
      importedParticipants++;
    }

    const rawItems = Array.isArray(entry.items) ? entry.items : [];
    for (const rawItemCode of rawItems) {
      const code = String(rawItemCode || '').trim();
      if (!code) continue;
      const item = itemByCode.get(code.toLowerCase());
      if (!item) {
        if (!invalidItems.includes(code)) invalidItems.push(code);
        skippedRegistrations++;
        continue;
      }

      const dupReg = await db
        .prepare(`SELECT id FROM registrations WHERE festival_id = ? AND item_id = ? AND participant_id = ? LIMIT 1`)
        .bind(festivalId, item.id, participantId)
        .first<{ id: string }>();
      if (dupReg) {
        skippedRegistrations++;
        continue;
      }

      await db
        .prepare(
          `INSERT INTO registrations (
             id, tenant_id, festival_id, item_id, participant_id, organisation_id,
             status, is_group_registration, entry_kind, checkin_status, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, 'participant', 'pending', ?, ?)`,
        )
        .bind(
          generateUuid(),
          tenantId,
          festivalId,
          item.id,
          participantId,
          participantOrgId,
          item.participation_type === 'group' ? 1 : 0,
          now,
          now,
        )
        .run();
      importedRegistrations++;
    }
  }

  return {
    imported_participants: importedParticipants,
    skipped_participants: skippedParticipants,
    imported_registrations: importedRegistrations,
    skipped_registrations: skippedRegistrations,
    invalid_items: invalidItems,
    errors,
  };
}

export async function handleScheduleImportChunk(
  db: D1DatabaseConnection,
  authUser: AuthUser | null | undefined,
  params: Record<string, unknown>,
  now: string,
) {
  const tenantId = asStr(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
  const festivalId = asStr(params.p_festival_id);
  if (!festivalId) throw new Error('Festival ID is required for schedule import');

  const rows = asArray<Record<string, unknown>>(params.p_schedules);
  const [itemsRes, venuesRes] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT id, item_code FROM items WHERE festival_id = ?`).bind(festivalId),
    db.prepare(`SELECT id, name FROM venues WHERE tenant_id = ?`).bind(tenantId),
  ]);

  const itemByCode = new Map<string, string>();
  for (const i of itemsRes.results ?? []) {
    if (i.item_code) itemByCode.set(String(i.item_code).trim().toLowerCase(), String(i.id));
  }
  const venueByName = new Map<string, string>();
  for (const v of venuesRes.results ?? []) {
    if (v.name) venueByName.set(String(v.name).trim().toLowerCase(), String(v.id));
  }

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const s of rows) {
    const itemId =
      asStr(s.item_id) ||
      (s.item_code ? itemByCode.get(String(s.item_code).trim().toLowerCase()) ?? null : null);
    if (!itemId) {
      skipped++;
      errors.push(`Unknown item ${s.item_code || s.item_id || 'row'}`);
      continue;
    }
    const venueId =
      asStr(s.venue_id) ||
      (s.venue_name ? venueByName.get(String(s.venue_name).trim().toLowerCase()) ?? null : null);

    await db
      .prepare(
        `INSERT INTO schedules (id, tenant_id, festival_id, item_id, venue_id, start_time, end_time, status, expected_judge_count, is_public_visible, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .bind(
        generateUuid(),
        tenantId,
        festivalId,
        itemId,
        venueId,
        String(s.start_time || now),
        String(s.end_time || now),
        String(s.status || 'scheduled'),
        asNum(s.expected_judge_count, 3),
        now,
        now,
      )
      .run();
    imported++;
  }

  return { imported_schedules: imported, skipped_schedules: skipped, errors };
}

export async function handleCreateGeneralTeamEntry(
  db: D1DatabaseConnection,
  authUser: AuthUser | null | undefined,
  params: Record<string, unknown>,
  now: string,
) {
  if (!authUser) throw new Error('Authentication is required');
  const festivalId = asStr(params.p_festival_id);
  const itemId = asStr(params.p_item_id);
  const participantIds = asArray<string>(params.p_participant_ids).filter(Boolean);
  if (!festivalId || !itemId) throw new Error('Select an active group competition');
  if (participantIds.length === 0) throw new Error('Select the team members');
  if (new Set(participantIds).size !== participantIds.length) {
    throw new Error('A participant can only be selected once in a group entry');
  }

  const fest = await db
    .prepare(`SELECT id, tenant_id, is_active, general_category_enabled FROM festival_calendar WHERE id = ? LIMIT 1`)
    .bind(festivalId)
    .first<{ id: string; tenant_id: string; is_active: number; general_category_enabled: number }>();
  if (!fest || Number(fest.is_active || 0) !== 1) throw new Error('Selected festival is not active');
  if (Number(fest.general_category_enabled ?? 1) === 0) throw new Error('General category is disabled');

  const item = await db
    .prepare(`SELECT id, participation_type, group_min_members, group_max_members FROM items WHERE id = ? AND festival_id = ? LIMIT 1`)
    .bind(itemId, festivalId)
    .first<{ id: string; participation_type: string; group_min_members: number | null; group_max_members: number | null }>();
  if (!item) throw new Error('Select an active group competition');

  const minMembers = Number(item.group_min_members ?? 1);
  const maxMembers = Number(item.group_max_members ?? 0);
  if (participantIds.length < minMembers || (maxMembers > 0 && participantIds.length > maxMembers)) {
    throw new Error('Selected team size is outside allowed limits');
  }

  const partRes = await db
    .prepare(
      `SELECT id, festival_id, organisation_id, chest_number FROM participants WHERE id IN (${participantIds.map(() => '?').join(', ')})`,
    )
    .bind(...participantIds)
    .all<{ id: string; festival_id: string; organisation_id: string | null; chest_number: string | null }>();
  const partMap = new Map((partRes.results ?? []).map((p) => [p.id, p]));
  const orderedParts = participantIds.map((id) => partMap.get(id)).filter(Boolean) as {
    id: string;
    festival_id: string;
    organisation_id: string | null;
    chest_number: string | null;
  }[];
  if (orderedParts.length !== participantIds.length) throw new Error('Some selected participants were not found');

  const orgIds = new Set(orderedParts.map((p) => p.organisation_id).filter(Boolean));
  if (orgIds.size !== 1 || orderedParts.some((p) => p.festival_id !== festivalId)) {
    throw new Error('All selected members must belong to the same festival and team');
  }
  const organisationId = String([...orgIds][0]);
  const leader = orderedParts[0];

  const existingRegs = await db
    .prepare(`SELECT entry_chest_number FROM registrations WHERE festival_id = ? AND item_id = ?`)
    .bind(festivalId, itemId)
    .all<{ entry_chest_number: string | null }>();
  const usedChests = new Set((existingRegs.results ?? []).map((r) => String(r.entry_chest_number || '').trim()).filter(Boolean));
  let entryChestNumber = leader.chest_number && !usedChests.has(leader.chest_number) ? leader.chest_number : '';
  if (!entryChestNumber) {
    let seq = (existingRegs.results?.length ?? 0) + 1;
    while (usedChests.has(`G${String(seq).padStart(2, '0')}`)) seq++;
    entryChestNumber = `G${String(seq).padStart(2, '0')}`;
  }

  const regId = generateUuid();
  await db
    .prepare(
      `INSERT INTO registrations (
         id, tenant_id, festival_id, item_id, group_leader_participant_id, organisation_id,
         status, is_group_registration, entry_kind, entry_chest_number, checkin_status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'approved', 1, 'general_team', ?, 'pending', ?, ?)`,
    )
    .bind(regId, fest.tenant_id, festivalId, itemId, leader.id, organisationId, entryChestNumber, now, now)
    .run();

  for (let idx = 0; idx < participantIds.length; idx++) {
    await db
      .prepare(`INSERT INTO group_members (id, registration_id, participant_id, member_order, created_at) VALUES (?, ?, ?, ?, ?)`)
      .bind(generateUuid(), regId, participantIds[idx], idx + 1, now)
      .run();
  }

  return {
    registration_id: regId,
    entry_chest_number: entryChestNumber,
    organisation_id: organisationId,
    member_count: participantIds.length,
  };
}

export async function handleUpdateGroupTeamRoster(
  db: D1DatabaseConnection,
  params: Record<string, unknown>,
  now: string,
) {
  const regId = asStr(params.p_registration_id);
  const participantIds = asArray<string>(params.p_participant_ids).filter(Boolean);
  const expectedIds = asArray<string>(params.p_expected_participant_ids).filter(Boolean);
  const leaderId = asStr(params.p_leader_participant_id) || participantIds[0] || null;

  if (!regId) throw new Error('Registration ID is required');
  if (participantIds.length === 0) throw new Error('Select the required team members');
  if (new Set(participantIds).size !== participantIds.length) {
    throw new Error('A participant can only be selected once in a group entry');
  }

  const reg = await db
    .prepare(`SELECT id, is_locked, code_letter, checkin_status, entry_chest_number, group_leader_participant_id FROM registrations WHERE id = ? LIMIT 1`)
    .bind(regId)
    .first<Record<string, unknown>>();
  if (!reg) throw new Error('Group entry not found');
  if (Number(reg.is_locked || 0) === 1 || reg.code_letter || reg.checkin_status === 'checked_in') {
    throw new Error('Group roster is locked');
  }

  const currentMembersRes = await db
    .prepare(`SELECT participant_id FROM group_members WHERE registration_id = ? ORDER BY member_order ASC, created_at ASC`)
    .bind(regId)
    .all<{ participant_id: string }>();
  const currentIds = (currentMembersRes.results ?? []).map((m) => m.participant_id);
  if (expectedIds.length > 0) {
    const sameSet =
      expectedIds.length === currentIds.length && expectedIds.every((id) => currentIds.includes(id));
    if (!sameSet) {
      throw new Error('Group roster changed in another session. Refresh and retry.');
    }
  }

  await db.prepare(`DELETE FROM group_members WHERE registration_id = ?`).bind(regId).run();
  for (let i = 0; i < participantIds.length; i++) {
    await db
      .prepare(`INSERT INTO group_members (id, registration_id, participant_id, member_order, created_at) VALUES (?, ?, ?, ?, ?)`)
      .bind(generateUuid(), regId, participantIds[i], i + 1, now)
      .run();
  }

  await db
    .prepare(`UPDATE registrations SET group_leader_participant_id = ?, updated_at = ? WHERE id = ?`)
    .bind(leaderId, now, regId)
    .run();

  return {
    registration_id: regId,
    entry_chest_number: String(reg.entry_chest_number || ''),
    member_count: participantIds.length,
    changed: true,
  };
}

export async function handleSetProgramIntakeStatus(
  db: D1DatabaseConnection,
  authUser: AuthUser | null | undefined,
  params: Record<string, unknown>,
  now: string,
) {
  const festivalId = asStr(params.p_festival_id);
  const itemId = asStr(params.p_item_id);
  const categoryCode = (asStr(params.p_category_code) || 'GEN').toUpperCase();
  const entryKind = asStr(params.p_entry_kind) || 'participant';
  const isComplete = Boolean(params.p_is_complete);
  if (!festivalId || !itemId) throw new Error('Festival ID and Item ID are required');

  await ensureTableSchema(db, 'system_events');
  const key = `program_intake_${festivalId}`;
  const existing = await db
    .prepare(`SELECT id, event_metadata, payload FROM system_events WHERE event_type = ? LIMIT 1`)
    .bind(key)
    .first<{ id: string; event_metadata: string | null; payload: string | null }>();
  const rawExisting = existing?.event_metadata || existing?.payload;
  const map: Record<string, boolean> = rawExisting
    ? (() => { try { return JSON.parse(rawExisting); } catch { return {}; } })()
    : {};
  map[`${itemId}::${categoryCode}::${entryKind}`] = isComplete;

  if (existing) {
    await db
      .prepare(`UPDATE system_events SET event_metadata = ?, payload = ? WHERE id = ?`)
      .bind(JSON.stringify(map), JSON.stringify(map), existing.id)
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO system_events (id, tenant_id, event_type, severity, message, payload, event_metadata, created_at)
         VALUES (?, ?, ?, 'info', 'Program intake status map', ?, ?, ?)`,
      )
      .bind(generateUuid(), authUser?.tenant_id || null, key, JSON.stringify(map), JSON.stringify(map), now)
      .run();
  }

  return { ok: true, is_complete: isComplete };
}

export async function handleAdminTeamProgramProgress(
  db: D1DatabaseConnection,
  params: Record<string, unknown>,
) {
  const festivalId = asStr(params.p_festival_id);
  if (!festivalId) return [];

  const fest = await db
    .prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
    .bind(festivalId)
    .first<{ tenant_id: string | null }>();
  const tenantId = fest?.tenant_id || null;

  const [teamsRes, itemsRes, partsRes, regsRes, compRes, intakeRes, visibleOrgs] = await Promise.all([
    db
      .prepare(
        `SELECT ft.id AS festival_team_id, ft.organisation_id, COALESCE(o.name, 'Team') AS team_name
         FROM festival_teams ft
         LEFT JOIN organisations o ON o.id = ft.organisation_id
         WHERE ft.festival_id = ? AND ft.is_active = 1
         ORDER BY team_name ASC`,
      )
      .bind(festivalId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT id, item_code, COALESCE(item_name_en, item_name_ml) AS item_name, participation_type, max_participants_per_team
         FROM items
         WHERE festival_id = ? AND is_active = 1
         ORDER BY item_code ASC`,
      )
      .bind(festivalId)
      .all<Record<string, unknown>>(),
    db
      .prepare(`SELECT id, organisation_id, org_name FROM participants WHERE festival_id = ? AND is_terminated = 0`)
      .bind(festivalId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT id, item_id, participant_id, organisation_id, group_leader_participant_id
         FROM registrations
         WHERE festival_id = ? AND COALESCE(status, '') NOT IN ('rejected', 'cancelled')`,
      )
      .bind(festivalId)
      .all<Record<string, unknown>>(),
    db
      .prepare(`SELECT festival_team_id, item_id, is_completed FROM team_leader_program_completions WHERE festival_id = ?`)
      .bind(festivalId)
      .all<Record<string, unknown>>(),
    db
      .prepare(`SELECT item_id, is_complete FROM program_intake_status WHERE festival_id = ?`)
      .bind(festivalId)
      .all<Record<string, unknown>>()
      .catch(() => ({ results: [] as Record<string, unknown>[] })),
    tenantId ? getVisibleOrganisations(db, tenantId) : Promise.resolve([]),
  ]);

  const orgIdByNameLower = new Map<string, string>();
  const registerOrgName = (id: string, name: string | null | undefined) => {
    const trimmed = String(name ?? '').trim().toLowerCase();
    if (trimmed && !orgIdByNameLower.has(trimmed)) {
      orgIdByNameLower.set(trimmed, id);
    }
  };
  for (const t of teamsRes.results ?? []) {
    const orgId = asStr(t.organisation_id);
    if (orgId) registerOrgName(orgId, asStr(t.team_name));
  }
  const activeVisibleOrgs = visibleOrgs.filter((o) => o && typeof o.id === 'string' && !o.archived_at);
  for (const o of activeVisibleOrgs) {
    registerOrgName(String(o.id), String(o.name || ''));
  }

  const partCountByOrg = new Map<string, number>();
  const partOrgNames = new Map<string, string>();
  const participantOrgById = new Map<string, string>();
  for (const p of partsRes.results ?? []) {
    const pid = asStr(p.id);
    const directOrgId = asStr(p.organisation_id);
    const orgName = typeof p.org_name === 'string' ? p.org_name.trim() : '';
    let resolvedOrgId = directOrgId;
    if (!resolvedOrgId && orgName) {
      resolvedOrgId = orgIdByNameLower.get(orgName.toLowerCase()) || `org_name:${orgName.toLowerCase()}`;
    }
    if (!resolvedOrgId) continue;
    if (pid) participantOrgById.set(pid, resolvedOrgId);
    partCountByOrg.set(resolvedOrgId, (partCountByOrg.get(resolvedOrgId) || 0) + 1);
    if (orgName) {
      partOrgNames.set(resolvedOrgId, orgName);
      registerOrgName(resolvedOrgId, orgName);
    }
  }

  const assignedPartByOrg = new Map<string, Set<string>>();
  const countByOrgItem = new Map<string, number>();
  let hasFallbackUnassignedTeam = false;
  for (const r of regsRes.results ?? []) {
    const itemId = asStr(r.item_id);
    const pid = asStr(r.participant_id) || asStr(r.group_leader_participant_id);
    let orgId = asStr(r.organisation_id) || (pid ? participantOrgById.get(pid) || null : null);
    if (!orgId && (itemId || pid)) {
      orgId = '__unassigned_team__';
      hasFallbackUnassignedTeam = true;
    }
    if (!orgId) continue;
    if (pid) {
      const set = assignedPartByOrg.get(orgId) ?? new Set<string>();
      set.add(pid);
      assignedPartByOrg.set(orgId, set);
    }
    if (itemId) {
      const k = `${orgId}::${itemId}`;
      countByOrgItem.set(k, (countByOrgItem.get(k) || 0) + 1);
    }
  }

  const completedMap = new Map<string, boolean>();
  for (const c of compRes.results ?? []) {
    if (Number(c.is_completed || 0) === 1) {
      completedMap.set(`${c.festival_team_id}::${c.item_id}`, true);
    }
  }
  const intakeCompletedItems = new Set<string>();
  for (const row of intakeRes.results ?? []) {
    const itemId = asStr(row.item_id);
    if (itemId && Number(row.is_complete || 0) === 1) {
      intakeCompletedItems.add(itemId);
    }
  }

  // Merge explicit festival_teams with visible team/child organisations and any org that has festival participants or registrations
  const mergedTeams = new Map<string, { festival_team_id: string; organisation_id: string; team_name: string }>();
  for (const t of teamsRes.results ?? []) {
    const orgId = String(t.organisation_id || '');
    if (!orgId) continue;
    mergedTeams.set(orgId, {
      festival_team_id: String(t.festival_team_id || orgId),
      organisation_id: orgId,
      team_name: String(t.team_name || 'Team'),
    });
  }

  const hasChildOrgs = activeVisibleOrgs.some((o) => Boolean(o.parent_id));
  for (const o of activeVisibleOrgs) {
    const orgId = String(o.id);
    if (mergedTeams.has(orgId)) continue;
    const isTeamLike =
      !hasChildOrgs ||
      Boolean(o.parent_id) ||
      String(o.org_type || '').toLowerCase() === 'unit' ||
      partCountByOrg.has(orgId) ||
      assignedPartByOrg.has(orgId);
    if (!isTeamLike) continue;
    mergedTeams.set(orgId, {
      festival_team_id: orgId,
      organisation_id: orgId,
      team_name: String(o.name || partOrgNames.get(orgId) || 'Team'),
    });
  }
  for (const [orgId, name] of partOrgNames.entries()) {
    if (!mergedTeams.has(orgId)) {
      mergedTeams.set(orgId, {
        festival_team_id: orgId,
        organisation_id: orgId,
        team_name: name,
      });
    }
  }
  for (const orgId of assignedPartByOrg.keys()) {
    if (!mergedTeams.has(orgId)) {
      mergedTeams.set(orgId, {
        festival_team_id: orgId,
        organisation_id: orgId,
        team_name: orgId === '__unassigned_team__' ? 'Unassigned Team' : (partOrgNames.get(orgId) || 'Team'),
      });
    }
  }
  if (hasFallbackUnassignedTeam && !mergedTeams.has('__unassigned_team__')) {
    mergedTeams.set('__unassigned_team__', {
      festival_team_id: '__unassigned_team__',
      organisation_id: '__unassigned_team__',
      team_name: 'Unassigned Team',
    });
  }

  const teamList = Array.from(mergedTeams.values()).sort((a, b) => a.team_name.localeCompare(b.team_name));
  const allItems = itemsRes.results ?? [];
  const individualItems = allItems.filter((item) => {
    const ptype = String(item.participation_type ?? 'individual').trim().toLowerCase();
    return ptype !== 'group' && ptype !== 'general_team' && ptype !== 'team';
  });
  const individualHasAssignments = individualItems.some((item) => {
    const itemId = String(item.id);
    return teamList.some((t) => (countByOrgItem.get(`${t.organisation_id}::${itemId}`) || 0) > 0);
  });
  const items =
    individualItems.length > 0 && (individualHasAssignments || allItems.length === individualItems.length)
      ? individualItems
      : allItems;
  const out: Record<string, unknown>[] = [];
  for (const t of teamList) {
    const teamId = t.festival_team_id;
    const orgId = t.organisation_id;
    const totalParts = partCountByOrg.get(orgId) || 0;
    const assignedParts = assignedPartByOrg.get(orgId)?.size || 0;
    if (items.length === 0) {
      out.push({
        festival_team_id: teamId,
        organisation_id: orgId,
        team_name: t.team_name,
        participant_count: totalParts,
        assigned_participant_count: assignedParts,
        item_id: null,
        item_code: null,
        item_name: null,
        assigned_count: 0,
        is_completed: false,
      });
    } else {
      for (const item of items) {
        const itemId = String(item.id);
        const assignedCount = countByOrgItem.get(`${orgId}::${itemId}`) || 0;
        const maxPerTeam = item.max_participants_per_team != null ? Number(item.max_participants_per_team) : 0;
        const explicitlyCompleted =
          completedMap.get(`${teamId}::${itemId}`) === true ||
          completedMap.get(`${orgId}::${itemId}`) === true;
        const limitReached = maxPerTeam > 0 && assignedCount >= maxPerTeam;
        const intakeCompleted = assignedCount > 0 && intakeCompletedItems.has(itemId);
        out.push({
          festival_team_id: teamId,
          organisation_id: orgId,
          team_name: t.team_name,
          participant_count: totalParts,
          assigned_participant_count: assignedParts,
          item_id: itemId,
          item_code: item.item_code,
          item_name: item.item_name,
          assigned_count: assignedCount,
          is_completed: explicitlyCompleted || limitReached || intakeCompleted,
        });
      }
    }
  }
  return out;
}

export async function handleGetTeamLeaderParticipantAccount(
  db: D1DatabaseConnection,
  params: Record<string, unknown>,
) {
  const pid = asStr(params.p_participant_id);
  if (!pid) return [];
  const part = await db
    .prepare(`SELECT user_id, email, name FROM participants WHERE id = ? LIMIT 1`)
    .bind(pid)
    .first<{ user_id: string | null; email: string | null; name: string }>();
  if (!part) return [];

  if (part.user_id) {
    const profile = await db
      .prepare(`SELECT id AS user_id, full_name, COALESCE(team_leader_email, email) AS team_leader_email, role FROM profiles WHERE id = ? LIMIT 1`)
      .bind(part.user_id)
      .first<Record<string, unknown>>();
    if (profile) return [profile];
  }
  if (part.email) {
    const profile = await db
      .prepare(`SELECT id AS user_id, full_name, COALESCE(team_leader_email, email) AS team_leader_email, role FROM profiles WHERE LOWER(email) = LOWER(?) OR LOWER(team_leader_email) = LOWER(?) LIMIT 1`)
      .bind(part.email, part.email)
      .first<Record<string, unknown>>();
    if (profile) return [profile];
  }
  return [];
}

export async function handleAdminChanceSheetRows(
  db: D1DatabaseConnection,
  authUser: AuthUser | null | undefined,
  params: Record<string, unknown>,
) {
  const festivalId = asStr(params.p_festival_id);
  const itemId = asStr(params.p_item_id);
  if (!festivalId || !itemId) return [];

  const res = await db
    .prepare(
      `SELECT COALESCE(NULLIF(r.entry_chest_number, ''), p.chest_number, '') AS chest_number,
              COALESCE(p.name, o.name, 'Unnamed participant') AS participant_name
       FROM registrations r
       LEFT JOIN participants p ON p.id = COALESCE(r.participant_id, r.group_leader_participant_id)
       LEFT JOIN organisations o ON o.id = COALESCE(r.organisation_id, p.organisation_id)
       WHERE r.festival_id = ? AND r.item_id = ? AND r.status != 'rejected'
       ORDER BY chest_number ASC, participant_name ASC`,
    )
    .bind(festivalId, itemId)
    .all<{ chest_number: string | null; participant_name: string | null }>();

  return (res.results ?? []).sort((a, b) => {
    const da = extractChestNumberDigits(a.chest_number);
    const dbDigits = extractChestNumberDigits(b.chest_number);
    if (da !== dbDigits) return da - dbDigits;
    return String(a.participant_name || '').localeCompare(String(b.participant_name || ''));
  });
}

export async function loadProgramIntakeMapForFestival(
  db: D1DatabaseConnection,
  festivalId: string,
): Promise<Record<string, boolean>> {
  await ensureTableSchema(db, 'system_events');
  const row = await db
    .prepare(`SELECT event_metadata, payload FROM system_events WHERE event_type = ? LIMIT 1`)
    .bind(`program_intake_${festivalId}`)
    .first<{ event_metadata: string | null; payload: string | null }>();
  const raw = row?.event_metadata || row?.payload;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function hydrateParticipantWithOrg(row: Record<string, unknown>): Record<string, unknown> {
  const hydrated = hydrateRow(row);
  const orgId = row._org_id ?? hydrated.organisation_id ?? null;
  const orgName = row._org_name ?? hydrated.org_name ?? null;
  const org = orgId || orgName
    ? {
        id: orgId ? String(orgId) : null,
        name: orgName ? String(orgName) : null,
        org_type: row._org_type ?? null,
      }
    : null;
  delete hydrated._org_id;
  delete hydrated._org_name;
  delete hydrated._org_type;
  return {
    ...hydrated,
    org_name: hydrated.org_name ?? (orgName ? String(orgName) : null),
    organisations: org,
  };
}
