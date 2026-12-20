import type { AuthUser, D1DatabaseConnection } from '../types';
import { bumpPublicSnapshotRevision, hydrateRow } from '../routes/db';
import { generateUuid } from './crypto';
import { ensureTableSchema } from './schemaSync';
import { RpcHttpError } from './programManagementRpcs';

function asString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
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

function assertTenantMatch(
  authUser: AuthUser,
  targetTenantId: string | null | undefined,
  actionLabel: string,
): void {
  if (authUser.is_superadmin) return;
  const userTenant = String(authUser.tenant_id ?? '').trim();
  const resourceTenant = String(targetTenantId ?? '').trim();
  if (userTenant && resourceTenant && userTenant !== resourceTenant) {
    throw new RpcHttpError(403, 'FORBIDDEN', `Cannot ${actionLabel} for another tenant.`);
  }
}

interface EnrichedResultRow {
  result_id: string;
  item_id: string;
  item_code: string | null;
  item_name_en: string | null;
  item_name_ml: string | null;
  category_codes: string | null;
  participation_type: string | null;
  registration_id: string | null;
  rank: number | null;
  grade: string | null;
  points_awarded: number | null;
  total_score: number | null;
  published: number | null;
  public_visible: number | null;
  result_status: string | null;
  participant_name: string | null;
  chest_number: string | null;
  organisation_id: string | null;
  organisation_name: string | null;
  is_group_registration: number | null;
  updated_at: string | null;
}

function firstCategoryCode(raw: unknown): string {
  const arr = parseJsonArray<string>(raw);
  if (arr.length > 0 && String(arr[0] ?? '').trim()) {
    return String(arr[0]).trim();
  }
  if (typeof raw === 'string' && raw.trim() && !raw.trim().startsWith('[')) {
    return raw.trim();
  }
  return 'General';
}

function buildEntriesFromResultRows(rows: EnrichedResultRow[]) {
  return rows
    .map((r) => {
      const isGroup =
        String(r.participation_type ?? '').toLowerCase() === 'group' ||
        Boolean(r.is_group_registration);
      const orgName = String(r.organisation_name ?? '').trim() || 'Unassigned';
      const participantName = isGroup
        ? orgName
        : String(r.participant_name ?? '').trim() ||
          (r.chest_number ? `Chest #${r.chest_number}` : 'Participant');
      return {
        id: String(r.result_id || generateUuid()),
        registration_id: r.registration_id ? String(r.registration_id) : null,
        rank: r.rank != null && Number.isFinite(Number(r.rank)) ? Math.max(0, Math.floor(Number(r.rank))) : 0,
        participant_name: participantName,
        chest_number: String(r.chest_number ?? '').trim(),
        organisation_id: r.organisation_id ? String(r.organisation_id).trim() || null : null,
        organisation_name: orgName,
        grade: String(r.grade ?? '').trim().toUpperCase(),
        points: Math.max(0, Math.round(asNumber(r.points_awarded, 0) * 100) / 100),
        score: r.total_score != null && Number.isFinite(Number(r.total_score)) ? Number(r.total_score) : null,
      };
    })
    .sort((a, b) => {
      const aRank = a.rank > 0 ? a.rank : 999;
      const bRank = b.rank > 0 ? b.rank : 999;
      if (aRank !== bRank) return aRank - bRank;
      if (b.points !== a.points) return b.points - a.points;
      return a.participant_name.localeCompare(b.participant_name);
    });
}

async function fetchGroupedFestivalResults(
  db: D1DatabaseConnection,
  festivalId: string,
  itemId?: string | null,
): Promise<Map<string, EnrichedResultRow[]>> {
  const resolvedOrgIdExpr = `COALESCE(
    NULLIF(TRIM(reg.organisation_id), ''),
    NULLIF(TRIM(p.organisation_id), ''),
    NULLIF(TRIM(lp.organisation_id), ''),
    NULLIF(TRIM(gmp.organisation_id), '')
  )`;
  const baseSql = `
    SELECT
      r.id AS result_id,
      r.item_id,
      i.item_code,
      i.item_name_en,
      i.item_name_ml,
      i.category_codes,
      i.participation_type,
      r.registration_id,
      r.rank,
      r.grade,
      r.points_awarded,
      r.total_score,
      r.published,
      r.public_visible,
      r.result_status,
      r.updated_at,
      reg.is_group_registration,
      COALESCE(
        NULLIF(TRIM(reg.entry_chest_number), ''),
        NULLIF(TRIM(p.chest_number), ''),
        NULLIF(TRIM(lp.chest_number), ''),
        NULLIF(TRIM(gmp.chest_number), '')
      ) AS chest_number,
      COALESCE(
        NULLIF(TRIM(p.name), ''),
        NULLIF(TRIM(lp.name), ''),
        NULLIF(TRIM(gmp.name), '')
      ) AS participant_name,
      ${resolvedOrgIdExpr} AS organisation_id,
      COALESCE(
        NULLIF(TRIM(o.name), ''),
        NULLIF(TRIM(p.org_name), ''),
        NULLIF(TRIM(lp.org_name), ''),
        NULLIF(TRIM(gmp.org_name), '')
      ) AS organisation_name
    FROM results r
    JOIN items i ON i.id = r.item_id
    LEFT JOIN registrations reg ON reg.id = r.registration_id
    LEFT JOIN participants p ON p.id = reg.participant_id
    LEFT JOIN participants lp ON lp.id = reg.group_leader_participant_id
    LEFT JOIN participants gmp ON gmp.id = (
      SELECT gm.participant_id
      FROM group_members gm
      WHERE gm.registration_id = reg.id
      ORDER BY gm.member_order ASC, gm.id ASC
      LIMIT 1
    )
    LEFT JOIN organisations o ON o.id = ${resolvedOrgIdExpr}
    WHERE r.festival_id = ?
      ${itemId ? 'AND r.item_id = ?' : ''}
    ORDER BY i.item_code ASC, COALESCE(r.rank, 999) ASC, r.points_awarded DESC
  `;

  const stmt = itemId
    ? db.prepare(baseSql).bind(festivalId, itemId)
    : db.prepare(baseSql).bind(festivalId);
  const res = await stmt.all<EnrichedResultRow>();
  const grouped = new Map<string, EnrichedResultRow[]>();

  for (const row of res.results ?? []) {
    if (!row.item_id) continue;
    const list = grouped.get(row.item_id) ?? [];
    list.push(row);
    grouped.set(row.item_id, list);
  }
  return grouped;
}

/**
 * Automatically stores or updates a single program's saved results inside
 * `staged_program_results` so coordinators immediately see uploaded program
 * results in the Tally Area without any manual pull step.
 */
export async function syncSingleItemResultsToTally(
  db: D1DatabaseConnection,
  tenantId: string,
  festivalId: string,
  itemId: string,
  actorId: string | null,
  now: string,
  forcedStage?: 'vault' | 'active_tally' | 'published',
): Promise<Record<string, unknown> | null> {
  await ensureTableSchema(db, 'staged_program_results');

  const grouped = await fetchGroupedFestivalResults(db, festivalId, itemId);
  const rows = grouped.get(itemId) ?? [];
  if (rows.length === 0) return null;

  const first = rows[0];
  const entries = buildEntriesFromResultRows(rows);
  const totalPoints = Math.round(entries.reduce((sum, e) => sum + e.points, 0) * 100) / 100;
  const winnerCount = entries.length;
  const isGroup =
    String(first.participation_type ?? '').toLowerCase() === 'group' ||
    Boolean(first.is_group_registration);
  const allPublic = rows.every((r) => Boolean(r.published) && Boolean(r.public_visible));
  const itemName = String(first.item_name_en || first.item_name_ml || first.item_code || 'Untitled Program').trim();
  const itemNameMl = String(first.item_name_ml || '').trim();
  const itemCode = String(first.item_code || '').trim();
  const categoryName = firstCategoryCode(first.category_codes);

  const existing = await db
    .prepare(
      `SELECT * FROM staged_program_results
       WHERE tenant_id = ? AND festival_id = ? AND item_id = ?
       ORDER BY updated_at DESC LIMIT 1`,
    )
    .bind(tenantId, festivalId, itemId)
    .first<Record<string, unknown>>();

  if (existing?.id) {
    const existingStage = String(existing.workflow_stage || 'vault');
    let nextStage = existingStage;
    if (forcedStage) {
      nextStage = forcedStage;
    } else if (allPublic) {
      nextStage = 'published';
    } else if (existingStage === 'published') {
      // Underlying results are no longer public; bring back to Waiting to Tally
      nextStage = 'vault';
    }

    const updated = await db
      .prepare(
        `UPDATE staged_program_results
         SET item_code = ?,
             item_name = ?,
             item_name_ml = ?,
             category_name = ?,
             is_group = ?,
             entries_json = ?,
             total_points = ?,
             winner_count = ?,
             workflow_stage = ?,
             reconciled_at = CASE WHEN ? = 'published' THEN COALESCE(reconciled_at, ?) ELSE reconciled_at END,
             updated_at = ?
         WHERE id = ?
         RETURNING *`,
      )
      .bind(
        itemCode,
        itemName,
        itemNameMl,
        categoryName,
        isGroup ? 1 : 0,
        JSON.stringify(entries),
        totalPoints,
        winnerCount,
        nextStage,
        nextStage,
        now,
        now,
        String(existing.id),
      )
      .first<Record<string, unknown>>();
    return updated ? hydrateRow(updated) : null;
  }

  const initialStage = forcedStage ?? (allPublic ? 'published' : 'vault');
  const inserted = await db
    .prepare(
      `INSERT INTO staged_program_results (
         id, tenant_id, festival_id, item_id, item_code, item_name, item_name_ml,
         category_name, is_group, entries_json, total_points, winner_count,
         workflow_stage, tally_order, reconciliation_status, reconciliation_notes,
         source_type, batch_label, created_by, moved_to_tally_at, reconciled_at,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, '', 'festival_results', 'From Programs', ?, NULL, ?, ?, ?)
       RETURNING *`,
    )
    .bind(
      generateUuid(),
      tenantId,
      festivalId,
      itemId,
      itemCode,
      itemName,
      itemNameMl,
      categoryName,
      isGroup ? 1 : 0,
      JSON.stringify(entries),
      totalPoints,
      winnerCount,
      initialStage,
      initialStage === 'published' ? 'verified' : 'pending',
      actorId,
      initialStage === 'published' ? now : null,
      now,
      now,
    )
    .first<Record<string, unknown>>();

  return inserted ? hydrateRow(inserted) : null;
}

/**
 * Syncs all uploaded/judged festival results into the Tally Area (`staged_program_results`)
 * automatically and returns the full up-to-date list for the festival.
 */
export async function handleSyncFestivalResultsToTally(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'sync program results to the tally area');
  const festivalId = asString(params.p_festival_id);
  if (!festivalId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Festival ID is required.');
  }

  const festival = await db
    .prepare(`SELECT id, tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
    .bind(festivalId)
    .first<{ id: string; tenant_id: string | null }>();
  if (!festival) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Festival was not found.');
  }

  const tenantId = String(festival.tenant_id || actor.tenant_id || '');
  assertTenantMatch(actor, tenantId, 'sync tally results for this festival');

  await ensureTableSchema(db, 'staged_program_results');

  const grouped = await fetchGroupedFestivalResults(db, festivalId);
  let syncedCount = 0;

  for (const itemId of grouped.keys()) {
    const row = await syncSingleItemResultsToTally(db, tenantId, festivalId, itemId, actor.id, now);
    if (row) syncedCount += 1;
  }

  const allRes = await db
    .prepare(
      `SELECT * FROM staged_program_results
       WHERE tenant_id = ? AND festival_id = ?
       ORDER BY updated_at DESC`,
    )
    .bind(tenantId, festivalId)
    .all<Record<string, unknown>>();

  return {
    ok: true,
    synced_count: syncedCount,
    programs: (allRes.results ?? []).map(hydrateRow),
  };
}

/**
 * Publishes one or multiple tallied programs directly to the public leaderboard
 * and public results feed, updating D1 `results` rows + `staged_program_results`
 * and bumping `public_snapshot_revisions`.
 */
export async function handlePublishTallyPrograms(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'publish tallied program results');
  const festivalId = asString(params.p_festival_id);
  const stagedIds = parseJsonArray<string>(params.p_staged_ids)
    .map((id) => String(id ?? '').trim())
    .filter(Boolean);

  if (!festivalId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Festival ID is required.');
  }
  if (stagedIds.length === 0) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Select at least one program to publish.');
  }

  const festival = await db
    .prepare(`SELECT id, tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
    .bind(festivalId)
    .first<{ id: string; tenant_id: string | null }>();
  if (!festival) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Festival was not found.');
  }

  const tenantId = String(festival.tenant_id || actor.tenant_id || '');
  assertTenantMatch(actor, tenantId, 'publish tally results for this festival');

  await ensureTableSchema(db, 'staged_program_results');

  const updatedPrograms: Record<string, unknown>[] = [];
  let publishedResultsRows = 0;
  let manualOnlyCount = 0;

  for (const stagedId of stagedIds) {
    const staged = await db
      .prepare(
        `SELECT * FROM staged_program_results
         WHERE id = ? AND tenant_id = ? AND festival_id = ?
         LIMIT 1`,
      )
      .bind(stagedId, tenantId, festivalId)
      .first<Record<string, unknown>>();

    if (!staged) {
      throw new RpcHttpError(404, 'NOT_FOUND', 'One of the selected tally programs could not be found.');
    }

    const itemId = asString(staged.item_id);
    let updatedResultRowsForProgram = 0;

    if (itemId) {
      const countRow = await db
        .prepare(`SELECT COUNT(*) AS cnt FROM results WHERE festival_id = ? AND item_id = ?`)
        .bind(festivalId, itemId)
        .first<{ cnt: number }>();
      updatedResultRowsForProgram = Number(countRow?.cnt ?? 0);

      if (updatedResultRowsForProgram > 0) {
        await db
          .prepare(
            `UPDATE results
             SET published = 1,
                 public_visible = 1,
                 result_status = 'published',
                 published_at = COALESCE(published_at, ?),
                 published_by = COALESCE(published_by, ?),
                 updated_at = ?
             WHERE festival_id = ? AND item_id = ?`,
          )
          .bind(now, actor.id, now, festivalId, itemId)
          .run();

        await db
          .prepare(
            `UPDATE schedules
             SET status = 'completed', updated_at = ?
             WHERE festival_id = ? AND item_id = ?`,
          )
          .bind(now, festivalId, itemId)
          .run();

        publishedResultsRows += updatedResultRowsForProgram;
      }
    }

    if (updatedResultRowsForProgram === 0) {
      manualOnlyCount += 1;
    }

    const updatedStaged = await db
      .prepare(
        `UPDATE staged_program_results
         SET workflow_stage = 'published',
             reconciliation_status = 'verified',
             reconciled_at = ?,
             updated_at = ?
         WHERE id = ?
         RETURNING *`,
      )
      .bind(now, now, stagedId)
      .first<Record<string, unknown>>();

    if (updatedStaged) {
      updatedPrograms.push(hydrateRow(updatedStaged));
    }
  }

  await bumpPublicSnapshotRevision(db, tenantId, festivalId, now);

  return {
    ok: true,
    published_count: updatedPrograms.length,
    published_results_count: publishedResultsRows,
    manual_only_count: manualOnlyCount,
    programs: updatedPrograms,
  };
}

/**
 * Safely returns a published program back to the private Tally Area (hides it
 * from the public leaderboard & public results feed until published again).
 */
export async function handleUnpublishTallyProgram(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'unpublish a program result');
  const festivalId = asString(params.p_festival_id);
  const stagedId = asString(params.p_staged_id);

  if (!festivalId || !stagedId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Festival ID and program ID are required.');
  }

  const festival = await db
    .prepare(`SELECT id, tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
    .bind(festivalId)
    .first<{ id: string; tenant_id: string | null }>();
  if (!festival) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Festival was not found.');
  }

  const tenantId = String(festival.tenant_id || actor.tenant_id || '');
  assertTenantMatch(actor, tenantId, 'unpublish results for this festival');

  await ensureTableSchema(db, 'staged_program_results');

  const staged = await db
    .prepare(
      `SELECT * FROM staged_program_results
       WHERE id = ? AND tenant_id = ? AND festival_id = ?
       LIMIT 1`,
    )
    .bind(stagedId, tenantId, festivalId)
    .first<Record<string, unknown>>();

  if (!staged) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Program was not found in the Tally Area.');
  }

  const itemId = asString(staged.item_id);
  if (itemId) {
    await db
      .prepare(
        `UPDATE results
         SET published = 0,
             public_visible = 0,
             result_status = 'draft',
             updated_at = ?
         WHERE festival_id = ? AND item_id = ?`,
      )
      .bind(now, festivalId, itemId)
      .run();
  }

  const updated = await db
    .prepare(
      `UPDATE staged_program_results
       SET workflow_stage = 'active_tally',
           updated_at = ?
       WHERE id = ?
       RETURNING *`,
    )
    .bind(now, stagedId)
    .first<Record<string, unknown>>();

  await bumpPublicSnapshotRevision(db, tenantId, festivalId, now);

  return {
    ok: true,
    program: updated ? hydrateRow(updated) : null,
  };
}
