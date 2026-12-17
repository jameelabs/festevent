import type { AuthUser, D1DatabaseConnection } from '../types';
import { generateUuid } from './crypto';

export type AppealStatus = 'pending' | 'under_review' | 'approved' | 'rejected';

export interface FestivalAppealRow {
  id: string;
  appeal_code: string;
  tenant_id: string;
  festival_id: string;
  organisation_id: string | null;
  organisation_name: string | null;
  item_id: string | null;
  item_name: string;
  participant_id: string | null;
  participant_name: string | null;
  chest_number: string | null;
  reason: string;
  fee_receipt_ref: string | null;
  status: AppealStatus;
  resolution_note: string | null;
  submitted_by: string | null;
  submitted_by_role: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

const VALID_APPEAL_STATUSES = new Set<AppealStatus>([
  'pending',
  'under_review',
  'approved',
  'rejected',
]);

function asCleanText(value: unknown, maxLen = 1000): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

export async function ensureAppealsTable(db: D1DatabaseConnection): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS festival_appeals (
        id TEXT PRIMARY KEY,
        appeal_code TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        festival_id TEXT NOT NULL,
        organisation_id TEXT,
        organisation_name TEXT,
        item_id TEXT,
        item_name TEXT NOT NULL,
        participant_id TEXT,
        participant_name TEXT,
        chest_number TEXT,
        reason TEXT NOT NULL,
        fee_receipt_ref TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        resolution_note TEXT,
        submitted_by TEXT,
        submitted_by_role TEXT,
        resolved_by TEXT,
        resolved_at TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
    )
    .run();

  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_festival_appeals_tenant_festival
       ON festival_appeals(tenant_id, festival_id, created_at DESC)`,
    )
    .run();
}

export function isAppealAdminUser(authUser: AuthUser | null | undefined): boolean {
  if (!authUser) return false;
  if (authUser.is_superadmin) return true;
  const role = String(authUser.role ?? '').toLowerCase();
  return role !== 'team_leader' && role !== 'judge' && role !== 'smart_announcer' && role !== 'participant';
}

export async function submitFestivalAppeal(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
): Promise<FestivalAppealRow> {
  if (!authUser) {
    throw new Error('Authentication required to submit an appeal.');
  }
  await ensureAppealsTable(db);

  const requestedTenantId = asCleanText(params.p_tenant_id, 128) || authUser.tenant_id;
  if (!requestedTenantId) {
    throw new Error('Tenant context is required.');
  }
  if (!authUser.is_superadmin && authUser.tenant_id && authUser.tenant_id !== requestedTenantId) {
    throw new Error('Not authorized to submit an appeal for this tenant.');
  }

  const festivalId = asCleanText(params.p_festival_id, 128);
  if (!festivalId) {
    throw new Error('Active festival is required.');
  }

  const itemName = asCleanText(params.p_item_name, 200);
  if (!itemName) {
    throw new Error('Programme / item name is required.');
  }

  const reason = asCleanText(params.p_reason, 2000);
  if (!reason || reason.length < 6) {
    throw new Error('Please provide a clear appeal reason (at least 6 characters).');
  }

  const role = String(authUser.role ?? 'admin').toLowerCase();
  let organisationId = asCleanText(params.p_organisation_id, 128);
  let organisationName = asCleanText(params.p_organisation_name, 200);

  if (role === 'team_leader') {
    const assignment = await db
      .prepare(
        `SELECT ft.organisation_id
         FROM team_leader_assignments tla
         JOIN festival_teams ft ON ft.id = tla.festival_team_id
         WHERE tla.user_id = ? AND tla.status = 'active' AND ft.is_active = 1
         ORDER BY tla.created_at DESC
         LIMIT 1`,
      )
      .bind(authUser.id)
      .first<{ organisation_id: string }>();
    if (assignment?.organisation_id) {
      organisationId = assignment.organisation_id;
    }
  }

  if (organisationId && !organisationName) {
    const org = await db
      .prepare(`SELECT name FROM organisations WHERE id = ? LIMIT 1`)
      .bind(organisationId)
      .first<{ name: string }>();
    organisationName = org?.name ?? null;
  }

  const id = generateUuid();
  const shortNum = Math.floor(1000 + Math.random() * 9000);
  const appealCode = `APL-${shortNum}`;
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO festival_appeals (
        id, appeal_code, tenant_id, festival_id, organisation_id, organisation_name,
        item_id, item_name, participant_id, participant_name, chest_number,
        reason, fee_receipt_ref, status, submitted_by, submitted_by_role,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
    )
    .bind(
      id,
      appealCode,
      requestedTenantId,
      festivalId,
      organisationId,
      organisationName,
      asCleanText(params.p_item_id, 128),
      itemName,
      asCleanText(params.p_participant_id, 128),
      asCleanText(params.p_participant_name, 200),
      asCleanText(params.p_chest_number, 64),
      reason,
      asCleanText(params.p_fee_receipt_ref, 120),
      authUser.id,
      role,
      now,
      now,
    )
    .run();

  const created = await db
    .prepare(`SELECT * FROM festival_appeals WHERE id = ? LIMIT 1`)
    .bind(id)
    .first<FestivalAppealRow>();

  if (!created) {
    throw new Error('Appeal could not be saved.');
  }
  return created;
}

export async function listFestivalAppeals(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
): Promise<FestivalAppealRow[]> {
  if (!authUser) {
    throw new Error('Authentication required.');
  }
  await ensureAppealsTable(db);

  const tenantId = asCleanText(params.p_tenant_id, 128) || authUser.tenant_id;
  if (!tenantId) return [];
  if (!authUser.is_superadmin && authUser.tenant_id && authUser.tenant_id !== tenantId) {
    throw new Error('Not authorized to view appeals for this tenant.');
  }

  const festivalId = asCleanText(params.p_festival_id, 128);
  const statusFilter = asCleanText(params.p_status, 32) as AppealStatus | null;
  const role = String(authUser.role ?? '').toLowerCase();

  const where: string[] = ['tenant_id = ?'];
  const bindings: unknown[] = [tenantId];

  if (festivalId) {
    where.push('festival_id = ?');
    bindings.push(festivalId);
  }
  if (statusFilter && VALID_APPEAL_STATUSES.has(statusFilter)) {
    where.push('status = ?');
    bindings.push(statusFilter);
  }

  if (role === 'team_leader') {
    const requestedOrgId = asCleanText(params.p_organisation_id, 128);
    const assignment = await db
      .prepare(
        `SELECT ft.organisation_id
         FROM team_leader_assignments tla
         JOIN festival_teams ft ON ft.id = tla.festival_team_id
         WHERE tla.user_id = ? AND tla.status = 'active' AND ft.is_active = 1
         ORDER BY tla.created_at DESC
         LIMIT 1`,
      )
      .bind(authUser.id)
      .first<{ organisation_id: string }>();
    const effectiveOrgId = assignment?.organisation_id || requestedOrgId;
    if (effectiveOrgId) {
      where.push('(organisation_id = ? OR submitted_by = ?)');
      bindings.push(effectiveOrgId, authUser.id);
    } else {
      where.push('submitted_by = ?');
      bindings.push(authUser.id);
    }
  }

  const res = await db
    .prepare(`SELECT * FROM festival_appeals WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 200`)
    .bind(...bindings)
    .all<FestivalAppealRow>();

  return res.results ?? [];
}

export async function resolveFestivalAppeal(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
): Promise<FestivalAppealRow> {
  if (!isAppealAdminUser(authUser)) {
    throw new Error('Only Festival Admins can update or decide appeals.');
  }
  await ensureAppealsTable(db);

  const appealId = asCleanText(params.p_appeal_id, 128);
  const nextStatus = asCleanText(params.p_status, 32) as AppealStatus | null;
  const resolutionNote = asCleanText(params.p_resolution_note, 2000);

  if (!appealId) throw new Error('Appeal ID is required.');
  if (!nextStatus || !VALID_APPEAL_STATUSES.has(nextStatus)) {
    throw new Error('Invalid appeal status.');
  }
  if ((nextStatus === 'approved' || nextStatus === 'rejected') && (!resolutionNote || resolutionNote.length < 3)) {
    throw new Error('Please add a brief resolution note when approving or rejecting an appeal.');
  }

  const existing = await db
    .prepare(`SELECT * FROM festival_appeals WHERE id = ? LIMIT 1`)
    .bind(appealId)
    .first<FestivalAppealRow>();

  if (!existing) throw new Error('Appeal record not found.');
  if (!authUser!.is_superadmin && authUser!.tenant_id && existing.tenant_id !== authUser!.tenant_id) {
    throw new Error('Not authorized to modify this appeal.');
  }

  const now = new Date().toISOString();
  const isFinal = nextStatus === 'approved' || nextStatus === 'rejected';

  await db
    .prepare(
      `UPDATE festival_appeals
       SET status = ?, resolution_note = ?, resolved_by = ?, resolved_at = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(
      nextStatus,
      resolutionNote ?? existing.resolution_note,
      isFinal ? authUser!.id : existing.resolved_by,
      isFinal ? now : existing.resolved_at,
      now,
      appealId,
    )
    .run();

  const updated = await db
    .prepare(`SELECT * FROM festival_appeals WHERE id = ? LIMIT 1`)
    .bind(appealId)
    .first<FestivalAppealRow>();

  if (!updated) throw new Error('Failed to load updated appeal.');
  return updated;
}

export async function deleteFestivalAppeal(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
): Promise<{ ok: true; id: string }> {
  if (!isAppealAdminUser(authUser)) {
    throw new Error('Only Festival Admins can delete appeals.');
  }
  await ensureAppealsTable(db);

  const appealId = asCleanText(params.p_appeal_id, 128);
  if (!appealId) throw new Error('Appeal ID is required.');

  const existing = await db
    .prepare(`SELECT id, tenant_id FROM festival_appeals WHERE id = ? LIMIT 1`)
    .bind(appealId)
    .first<{ id: string; tenant_id: string }>();

  if (!existing) throw new Error('Appeal record not found.');
  if (!authUser!.is_superadmin && authUser!.tenant_id && existing.tenant_id !== authUser!.tenant_id) {
    throw new Error('Not authorized to delete this appeal.');
  }

  await db.prepare(`DELETE FROM festival_appeals WHERE id = ?`).bind(appealId).run();
  return { ok: true, id: appealId };
}

export interface VerifiedCredentialPayload {
  verified: boolean;
  type: 'certificate' | 'id_card';
  code: string;
  participant_name: string | null;
  chest_number: string | null;
  category_code: string | null;
  organisation_name: string | null;
  festival_name: string | null;
  item_name: string | null;
  rank: number | null;
  grade: string | null;
  points_awarded: number | null;
  published_at: string | null;
}

export async function verifyCredentialQr(
  db: D1DatabaseConnection,
  params: Record<string, unknown>,
): Promise<VerifiedCredentialPayload> {
  const rawType = asCleanText(params.p_type, 32);
  const type: 'certificate' | 'id_card' = rawType === 'id_card' ? 'id_card' : 'certificate';
  const targetId = asCleanText(params.p_id, 128);

  if (!targetId) {
    return {
      verified: false,
      type,
      code: '',
      participant_name: null,
      chest_number: null,
      category_code: null,
      organisation_name: null,
      festival_name: null,
      item_name: null,
      rank: null,
      grade: null,
      points_awarded: null,
      published_at: null,
    };
  }

  if (type === 'certificate') {
    const row = await db
      .prepare(
        `SELECT
           r.id AS result_id,
           COALESCE(p.name, o.name, 'Participant') AS participant_name,
           COALESCE(p.chest_number, reg.entry_chest_number, '') AS chest_number,
           p.category_code AS category_code,
           COALESCE(o.name, p.org_name, 'Independent') AS organisation_name,
           COALESCE(fc.custom_name, 'Festival ' || fc.festival_year) AS festival_name,
           COALESCE(i.item_name_en, i.item_name_ml, 'Competition') AS item_name,
           r.rank AS rank,
           r.grade AS grade,
           r.points_awarded AS points_awarded,
           r.published_at AS published_at
         FROM results r
         JOIN registrations reg ON reg.id = r.registration_id
         LEFT JOIN items i ON i.id = r.item_id
         LEFT JOIN participants p ON p.id = COALESCE(reg.participant_id, reg.group_leader_participant_id)
         LEFT JOIN organisations o ON o.id = COALESCE(reg.organisation_id, p.organisation_id)
         LEFT JOIN festival_calendar fc ON fc.id = r.festival_id
         WHERE (r.id = ? OR r.registration_id = ?) AND r.published = 1
         LIMIT 1`,
      )
      .bind(targetId, targetId)
      .first<Record<string, unknown>>();

    if (row) {
      return {
        verified: true,
        type: 'certificate',
        code: `CERT-${String(row.result_id || targetId).slice(0, 8).toUpperCase()}`,
        participant_name: asCleanText(row.participant_name, 200),
        chest_number: asCleanText(row.chest_number, 64),
        category_code: asCleanText(row.category_code, 32),
        organisation_name: asCleanText(row.organisation_name, 200),
        festival_name: asCleanText(row.festival_name, 200),
        item_name: asCleanText(row.item_name, 200),
        rank: row.rank !== null && row.rank !== undefined ? Number(row.rank) : null,
        grade: asCleanText(row.grade, 16),
        points_awarded:
          row.points_awarded !== null && row.points_awarded !== undefined ? Number(row.points_awarded) : null,
        published_at: asCleanText(row.published_at, 64),
      };
    }
  }

  // Fallback for participation certificates or participant ID cards
  const participantRow = await db
    .prepare(
      `SELECT
         p.id AS participant_id,
         p.name AS participant_name,
         p.chest_number AS chest_number,
         p.category_code AS category_code,
         COALESCE(o.name, p.org_name, 'Independent') AS organisation_name,
         COALESCE(fc.custom_name, 'Festival ' || fc.festival_year) AS festival_name
       FROM participants p
       LEFT JOIN organisations o ON o.id = p.organisation_id
       LEFT JOIN festival_calendar fc ON fc.id = p.festival_id
       WHERE p.id = ?
       LIMIT 1`,
    )
    .bind(targetId)
    .first<Record<string, unknown>>();

  if (participantRow) {
    return {
      verified: true,
      type,
      code: `${type === 'id_card' ? 'ID' : 'CERT'}-${String(participantRow.participant_id || targetId).slice(0, 8).toUpperCase()}`,
      participant_name: asCleanText(participantRow.participant_name, 200),
      chest_number: asCleanText(participantRow.chest_number, 64),
      category_code: asCleanText(participantRow.category_code, 32),
      organisation_name: asCleanText(participantRow.organisation_name, 200),
      festival_name: asCleanText(participantRow.festival_name, 200),
      item_name: type === 'certificate' ? 'Festival Participation' : null,
      rank: null,
      grade: null,
      points_awarded: null,
      published_at: null,
    };
  }

  return {
    verified: false,
    type,
    code: targetId.slice(0, 12).toUpperCase(),
    participant_name: null,
    chest_number: null,
    category_code: null,
    organisation_name: null,
    festival_name: null,
    item_name: null,
    rank: null,
    grade: null,
    points_awarded: null,
    published_at: null,
  };
}
