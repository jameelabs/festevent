import type { AuthUser, D1DatabaseConnection } from '../types';
import { bumpPublicSnapshotRevision, hydrateRow } from '../routes/db';
import { generateUuid } from './crypto';
import { ensureTableSchema } from './schemaSync';
import { getVisibleOrganisations } from './organisations';
import { RpcHttpError } from './programManagementRpcs';

export type CanonicalTallyStage = 'waiting_list' | 'tally_staging' | 'published';

export function normalizeTallyWorkflowStage(raw: unknown): CanonicalTallyStage {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'published') return 'published';
  if (val === 'tally_staging' || val === 'active_tally') return 'tally_staging';
  return 'waiting_list';
}

/**
 * Canonical rule matching `leaderboardRpcs.ts` & Item Results:
 * a `results` row is publicly published iff `published = 1`, `public_visible = 1`,
 * and `result_status` is null/empty or `'published'`.
 */
export function isResultRowPublic(row: {
  published?: unknown;
  public_visible?: unknown;
  result_status?: unknown;
}): boolean {
  const isPublished = row.published === true || Number(row.published || 0) === 1;
  const isVisible = row.public_visible === true || Number(row.public_visible || 0) === 1;
  const status = String(row.result_status ?? '').trim().toLowerCase();
  return isPublished && isVisible && (!status || status === 'published');
}

export interface DbTallyTeamStandingRow {
  rank: number;
  organisation_id: string | null;
  organisation_name: string;
  published_points: number;
  staging_points: number;
  total_points: number;
  published_program_count: number;
  staging_program_count: number;
  first_count: number;
  second_count: number;
  third_count: number;
}

function roundPts(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Derives live team standings directly from the database via SQL `SUM(...)`
 * across all `published` and `tally_staging` (plus legacy `active_tally`)
 * program results—reconciled against published `results` rows not yet in
 * `staged_program_results`—so rollbacks never drift from source records.
 */
export async function computeDbTallyTeamStandings(
  db: D1DatabaseConnection,
  tenantId: string,
  festivalId: string,
): Promise<DbTallyTeamStandingRow[]> {
  await ensureTableSchema(db, 'staged_program_results');

  const sql = `
    WITH staged_entries AS (
      SELECT
        spr.id AS source_id,
        spr.item_id AS item_id,
        CASE
          WHEN spr.workflow_stage = 'published' THEN 'published'
          ELSE 'tally_staging'
        END AS effective_stage,
        NULLIF(TRIM(COALESCE(json_extract(je.value, '$.organisation_id'), '')), '') AS raw_org_id,
        TRIM(COALESCE(json_extract(je.value, '$.organisation_name'), '')) AS raw_org_name,
        COALESCE(CAST(json_extract(je.value, '$.rank') AS INTEGER), 0) AS rank_num,
        CASE
          WHEN COALESCE(CAST(json_extract(je.value, '$.points') AS REAL), 0.0) > 0
          THEN COALESCE(CAST(json_extract(je.value, '$.points') AS REAL), 0.0)
          ELSE 0.0
        END AS pts
      FROM staged_program_results spr,
           json_each(CASE WHEN json_valid(spr.entries_json) THEN spr.entries_json ELSE '[]' END) je
      WHERE spr.tenant_id = ?
        AND spr.festival_id = ?
        AND spr.workflow_stage IN ('published', 'tally_staging', 'active_tally')
    ),
    legacy_published_results AS (
      SELECT
        r.id AS source_id,
        r.item_id AS item_id,
        'published' AS effective_stage,
        COALESCE(
          NULLIF(TRIM(reg.organisation_id), ''),
          NULLIF(TRIM(p.organisation_id), ''),
          NULLIF(TRIM(lp.organisation_id), ''),
          NULLIF(TRIM(gmp.organisation_id), '')
        ) AS raw_org_id,
        COALESCE(
          NULLIF(TRIM(o.name), ''),
          NULLIF(TRIM(p.org_name), ''),
          NULLIF(TRIM(lp.org_name), ''),
          NULLIF(TRIM(gmp.org_name), ''),
          'Unassigned'
        ) AS raw_org_name,
        COALESCE(CAST(r.rank AS INTEGER), 0) AS rank_num,
        CASE
          WHEN COALESCE(CAST(r.points_awarded AS REAL), 0.0) > 0
          THEN COALESCE(CAST(r.points_awarded AS REAL), 0.0)
          ELSE 0.0
        END AS pts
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
      LEFT JOIN organisations o ON o.id = COALESCE(
        NULLIF(TRIM(reg.organisation_id), ''),
        NULLIF(TRIM(p.organisation_id), ''),
        NULLIF(TRIM(lp.organisation_id), ''),
        NULLIF(TRIM(gmp.organisation_id), '')
      )
      WHERE r.tenant_id = ?
        AND r.festival_id = ?
        AND r.published = 1
        AND r.public_visible = 1
        AND (r.result_status IS NULL OR r.result_status = 'published')
        AND NOT EXISTS (
          SELECT 1
          FROM staged_program_results spr2
          WHERE spr2.tenant_id = ?
            AND spr2.festival_id = ?
            AND spr2.item_id = r.item_id
            AND spr2.workflow_stage IN ('published', 'tally_staging', 'active_tally')
        )
    ),
    all_entries AS (
      SELECT * FROM staged_entries
      UNION ALL
      SELECT * FROM legacy_published_results
    ),
    resolved_entries AS (
      SELECT
        ae.source_id,
        ae.effective_stage,
        COALESCE(
          ae.raw_org_id,
          (
            SELECT o2.id
            FROM organisations o2
            WHERE o2.tenant_id = ?
              AND LOWER(TRIM(o2.name)) = LOWER(TRIM(ae.raw_org_name))
            LIMIT 1
          )
        ) AS organisation_id,
        COALESCE(
          NULLIF(TRIM(o_by_id.name), ''),
          NULLIF(TRIM(ae.raw_org_name), ''),
          'Unassigned'
        ) AS organisation_name,
        ae.rank_num,
        ae.pts
      FROM all_entries ae
      LEFT JOIN organisations o_by_id ON o_by_id.id = ae.raw_org_id
    )
    SELECT
      MAX(organisation_id) AS organisation_id,
      MAX(organisation_name) AS organisation_name,
      ROUND(SUM(CASE WHEN effective_stage = 'published' THEN pts ELSE 0 END), 2) AS published_points,
      ROUND(SUM(CASE WHEN effective_stage = 'tally_staging' THEN pts ELSE 0 END), 2) AS staging_points,
      ROUND(SUM(pts), 2) AS total_points,
      COUNT(DISTINCT CASE WHEN effective_stage = 'published' THEN source_id END) AS published_program_count,
      COUNT(DISTINCT CASE WHEN effective_stage = 'tally_staging' THEN source_id END) AS staging_program_count,
      SUM(CASE WHEN rank_num = 1 THEN 1 ELSE 0 END) AS first_count,
      SUM(CASE WHEN rank_num = 2 THEN 1 ELSE 0 END) AS second_count,
      SUM(CASE WHEN rank_num = 3 THEN 1 ELSE 0 END) AS third_count
    FROM resolved_entries
    WHERE TRIM(COALESCE(organisation_name, '')) != ''
      AND LOWER(TRIM(organisation_name)) NOT IN (
        'unassigned',
        'unassigned team',
        'unassigned unit',
        'no unit',
        'no team',
        'unknown',
        'n/a',
        'na',
        'none',
        'null',
        '-'
      )
    GROUP BY COALESCE(NULLIF(TRIM(organisation_id), ''), LOWER(TRIM(organisation_name)))
    ORDER BY total_points DESC, first_count DESC, second_count DESC, third_count DESC, organisation_name ASC
  `;

  const res = await db
    .prepare(sql)
    .bind(tenantId, festivalId, tenantId, festivalId, tenantId, festivalId, tenantId)
    .all<{
      organisation_id: string | null;
      organisation_name: string | null;
      published_points: number | null;
      staging_points: number | null;
      total_points: number | null;
      published_program_count: number | null;
      staging_program_count: number | null;
      first_count: number | null;
      second_count: number | null;
      third_count: number | null;
    }>();

  const PLACEHOLDER_NAMES = new Set([
    '',
    'unassigned',
    'unassigned team',
    'unassigned unit',
    'no unit',
    'no team',
    'unknown',
    'n/a',
    'na',
    'none',
    'null',
    '-',
  ]);

  const rows: DbTallyTeamStandingRow[] = (res.results ?? [])
    .filter((row) => {
      const name = (asString(row.organisation_name) ?? '').trim().toLowerCase();
      return name.length > 0 && !PLACEHOLDER_NAMES.has(name);
    })
    .map((row) => ({
      rank: 0,
      organisation_id: asString(row.organisation_id),
      organisation_name: asString(row.organisation_name) as string,
      published_points: roundPts(Math.max(0, asNumber(row.published_points, 0))),
      staging_points: roundPts(Math.max(0, asNumber(row.staging_points, 0))),
      total_points: roundPts(Math.max(0, asNumber(row.total_points, 0))),
      published_program_count: Math.max(0, Math.floor(asNumber(row.published_program_count, 0))),
      staging_program_count: Math.max(0, Math.floor(asNumber(row.staging_program_count, 0))),
      first_count: Math.max(0, Math.floor(asNumber(row.first_count, 0))),
      second_count: Math.max(0, Math.floor(asNumber(row.second_count, 0))),
      third_count: Math.max(0, Math.floor(asNumber(row.third_count, 0))),
    }));

  // Ensure every registered team for this festival appears in standings (even with 0 points)
  try {
    const visibleOrgs = await getVisibleOrganisations(db, tenantId);
    const seenIds = new Set(rows.map((r) => r.organisation_id).filter(Boolean) as string[]);
    const seenNames = new Set(rows.map((r) => r.organisation_name.trim().toLowerCase()));
    for (const org of visibleOrgs) {
      const orgId = asString(org.id);
      const orgName = asString(org.name);
      if (!orgName || PLACEHOLDER_NAMES.has(orgName.toLowerCase())) continue;
      if ((orgId && seenIds.has(orgId)) || seenNames.has(orgName.toLowerCase())) continue;
      rows.push({
        rank: 0,
        organisation_id: orgId,
        organisation_name: orgName,
        published_points: 0,
        staging_points: 0,
        total_points: 0,
        published_program_count: 0,
        staging_program_count: 0,
        first_count: 0,
        second_count: 0,
        third_count: 0,
      });
      if (orgId) seenIds.add(orgId);
      seenNames.add(orgName.toLowerCase());
    }
  } catch {
    // Non-fatal: SQL SUM rows already contain all scoring teams
  }

  rows.sort((a, b) => {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.first_count !== a.first_count) return b.first_count - a.first_count;
    if (b.second_count !== a.second_count) return b.second_count - a.second_count;
    if (b.third_count !== a.third_count) return b.third_count - a.third_count;
    return a.organisation_name.localeCompare(b.organisation_name);
  });

  let prevPts: number | null = null;
  let currentRank = 0;
  for (let i = 0; i < rows.length; i++) {
    if (prevPts === null || rows[i].total_points !== prevPts) {
      currentRank = i + 1;
      prevPts = rows[i].total_points;
    }
    rows[i].rank = currentRank;
  }

  return rows;
}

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
  published_at: string | null;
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
  tenantId?: string | null,
): Promise<Map<string, EnrichedResultRow[]>> {
  const resolvedOrgIdExpr = `COALESCE(
    NULLIF(TRIM(reg.organisation_id), ''),
    NULLIF(TRIM(p.organisation_id), ''),
    NULLIF(TRIM(lp.organisation_id), ''),
    NULLIF(TRIM(gmp.organisation_id), '')
  )`;
  const whereClauses: string[] = ['r.festival_id = ?'];
  const bindings: unknown[] = [festivalId];
  if (tenantId) {
    whereClauses.push('r.tenant_id = ?');
    bindings.push(tenantId);
  }
  if (itemId) {
    whereClauses.push('r.item_id = ?');
    bindings.push(itemId);
  }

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
      r.published_at,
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
    WHERE ${whereClauses.join(' AND ')}
    ORDER BY i.item_code ASC, COALESCE(r.rank, 999) ASC, r.points_awarded DESC
  `;

  const res = await db.prepare(baseSql).bind(...bindings).all<EnrichedResultRow>();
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
  forcedStage?: 'waiting_list' | 'tally_staging' | 'published' | 'vault' | 'active_tally',
): Promise<Record<string, unknown> | null> {
  await ensureTableSchema(db, 'staged_program_results');

  const grouped = await fetchGroupedFestivalResults(db, festivalId, itemId, tenantId);
  const rows = grouped.get(itemId) ?? [];
  if (rows.length === 0) {
    // Clean up orphaned synced rows when all underlying `results` rows for this item were deleted
    await db
      .prepare(
        `DELETE FROM staged_program_results
         WHERE tenant_id = ? AND festival_id = ? AND item_id = ? AND source_type = 'festival_results'`,
      )
      .bind(tenantId, festivalId, itemId)
      .run();
    return null;
  }

  const first = rows[0];
  const entries = buildEntriesFromResultRows(rows);
  const totalPoints = Math.round(entries.reduce((sum, e) => sum + e.points, 0) * 100) / 100;
  const winnerCount = entries.length;
  const isGroup =
    String(first.participation_type ?? '').toLowerCase() === 'group' ||
    Boolean(first.is_group_registration);
  const publicRows = rows.filter((r) => isResultRowPublic(r));
  const isItemPublic = publicRows.length > 0;
  const firstPublishedAt =
    publicRows
      .map((r) => asString(r.published_at))
      .filter((v): v is string => Boolean(v))
      .sort((a, b) => a.localeCompare(b))[0] ?? null;

  const itemName = String(first.item_name_en || first.item_name_ml || first.item_code || 'Untitled Program').trim();
  const itemNameMl = String(first.item_name_ml || '').trim();
  const itemCode = String(first.item_code || '').trim();
  const categoryName = firstCategoryCode(first.category_codes);

  const existingAllRes = await db
    .prepare(
      `SELECT * FROM staged_program_results
       WHERE tenant_id = ? AND festival_id = ? AND item_id = ?
       ORDER BY
         CASE workflow_stage
           WHEN 'published' THEN 0
           WHEN 'tally_staging' THEN 1
           WHEN 'active_tally' THEN 1
           ELSE 2
         END ASC,
         updated_at DESC`,
    )
    .bind(tenantId, festivalId, itemId)
    .all<Record<string, unknown>>();

  const existingRows = existingAllRes.results ?? [];
  const existing = existingRows[0] ?? null;

  // Remove any duplicate rows for the same (tenant_id, festival_id, item_id) so counts never double-count
  if (existingRows.length > 1) {
    for (let i = 1; i < existingRows.length; i += 1) {
      const dupId = asString(existingRows[i]?.id);
      if (dupId) {
        await db
          .prepare(`DELETE FROM staged_program_results WHERE id = ? AND tenant_id = ? AND festival_id = ?`)
          .bind(dupId, tenantId, festivalId)
          .run();
      }
    }
  }

  const normalizedForced = forcedStage ? normalizeTallyWorkflowStage(forcedStage) : undefined;

  if (existing?.id) {
    const existingStage = normalizeTallyWorkflowStage(existing.workflow_stage);
    let nextStage: CanonicalTallyStage = existingStage;
    if (normalizedForced) {
      nextStage = normalizedForced;
    } else if (isItemPublic) {
      nextStage = 'published';
    } else if (existingStage === 'published') {
      // Underlying results are no longer public; bring back to Waiting List
      nextStage = 'waiting_list';
    }

    const reconciledTimestamp = firstPublishedAt || now;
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
             reconciliation_status = CASE WHEN ? = 'published' THEN 'verified' ELSE reconciliation_status END,
             reconciled_at = CASE WHEN ? = 'published' THEN COALESCE(reconciled_at, ?) ELSE NULL END,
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
        nextStage,
        reconciledTimestamp,
        now,
        String(existing.id),
      )
      .first<Record<string, unknown>>();
    return updated ? hydrateRow(updated) : null;
  }

  const initialStage: CanonicalTallyStage = normalizedForced ?? (isItemPublic ? 'published' : 'waiting_list');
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
      initialStage === 'published' ? (firstPublishedAt || now) : null,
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

  const grouped = await fetchGroupedFestivalResults(db, festivalId, null, tenantId);
  let syncedCount = 0;

  for (const itemId of grouped.keys()) {
    const row = await syncSingleItemResultsToTally(db, tenantId, festivalId, itemId, actor.id, now);
    if (row) syncedCount += 1;
  }

  // Reconcile stale/orphaned synced rows whose `results` or `items` were deleted
  const existingSyncedRes = await db
    .prepare(
      `SELECT id, item_id, source_type, workflow_stage, updated_at
       FROM staged_program_results
       WHERE tenant_id = ? AND festival_id = ? AND item_id IS NOT NULL
       ORDER BY
         CASE workflow_stage
           WHEN 'published' THEN 0
           WHEN 'tally_staging' THEN 1
           WHEN 'active_tally' THEN 1
           ELSE 2
         END ASC,
         updated_at DESC`,
    )
    .bind(tenantId, festivalId)
    .all<{
      id: string;
      item_id: string | null;
      source_type: string | null;
      workflow_stage: string | null;
      updated_at: string | null;
    }>();

  const seenItemIds = new Set<string>();
  for (const row of existingSyncedRes.results ?? []) {
    const rowId = asString(row.id);
    const rowItemId = asString(row.item_id);
    if (!rowId || !rowItemId) continue;
    const isOrphanFestivalResult =
      String(row.source_type ?? '').trim().toLowerCase() === 'festival_results' && !grouped.has(rowItemId);
    const isDuplicateItemRow = seenItemIds.has(rowItemId);
    if (isOrphanFestivalResult || isDuplicateItemRow) {
      await db
        .prepare(`DELETE FROM staged_program_results WHERE id = ? AND tenant_id = ? AND festival_id = ?`)
        .bind(rowId, tenantId, festivalId)
        .run();
      continue;
    }
    seenItemIds.add(rowItemId);
  }

  const allRes = await db
    .prepare(
      `SELECT * FROM staged_program_results
       WHERE tenant_id = ? AND festival_id = ?
       ORDER BY updated_at DESC`,
    )
    .bind(tenantId, festivalId)
    .all<Record<string, unknown>>();

  const teamStandings = await computeDbTallyTeamStandings(db, tenantId, festivalId);

  return {
    ok: true,
    synced_count: syncedCount,
    programs: (allRes.results ?? []).map(hydrateRow),
    team_standings: teamStandings,
  };
}

/**
 * Returns live database-derived team standings (`SUM` of points where status is
 * `published` or `tally_staging`) plus stage counts for the festival.
 */
export async function handleGetTallyLiveTeamStandings(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'view live tally team standings');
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
  assertTenantMatch(actor, tenantId, 'view tally standings for this festival');

  const teamStandings = await computeDbTallyTeamStandings(db, tenantId, festivalId);
  const countsRow = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN workflow_stage IN ('waiting_list', 'vault') THEN 1 ELSE 0 END) AS waiting_count,
         SUM(CASE WHEN workflow_stage IN ('tally_staging', 'active_tally') THEN 1 ELSE 0 END) AS staging_count,
         SUM(CASE WHEN workflow_stage = 'published' THEN 1 ELSE 0 END) AS published_count
       FROM staged_program_results
       WHERE tenant_id = ? AND festival_id = ?`,
    )
    .bind(tenantId, festivalId)
    .first<{ waiting_count: number | null; staging_count: number | null; published_count: number | null }>();

  return {
    ok: true,
    source: 'database_sum',
    waiting_count: Math.max(0, Number(countsRow?.waiting_count ?? 0)),
    staging_count: Math.max(0, Number(countsRow?.staging_count ?? 0)),
    published_count: Math.max(0, Number(countsRow?.published_count ?? 0)),
    team_standings: teamStandings,
  };
}

/**
 * Transitions one or more staged program results between `waiting_list` and
 * `tally_staging` and returns the updated programs along with freshly
 * database-derived (`SUM`) team standings so rollbacks and batch moves never drift.
 */
export async function handleTransitionTallyProgramStage(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'move program results between waiting list and tally staging');
  const festivalId = asString(params.p_festival_id);
  const stagedIds = parseJsonArray<string>(params.p_staged_ids)
    .map((id) => String(id ?? '').trim())
    .filter(Boolean);
  const rawTarget = String(params.p_target_stage ?? '').trim().toLowerCase();

  if (!festivalId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Festival ID is required.');
  }
  if (stagedIds.length === 0) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Select at least one program to move.');
  }

  let targetStage: 'waiting_list' | 'tally_staging';
  if (rawTarget === 'tally_staging' || rawTarget === 'active_tally') {
    targetStage = 'tally_staging';
  } else if (rawTarget === 'waiting_list' || rawTarget === 'vault') {
    targetStage = 'waiting_list';
  } else {
    throw new RpcHttpError(
      400,
      'INVALID_INPUT',
      'Target stage must be waiting_list or tally_staging.',
    );
  }

  const festival = await db
    .prepare(`SELECT id, tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
    .bind(festivalId)
    .first<{ id: string; tenant_id: string | null }>();
  if (!festival) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Festival was not found.');
  }

  const tenantId = String(festival.tenant_id || actor.tenant_id || '');
  assertTenantMatch(actor, tenantId, 'update tally staging for this festival');

  await ensureTableSchema(db, 'staged_program_results');

  let nextTallyOrder = 0;
  if (targetStage === 'tally_staging') {
    const orderRow = await db
      .prepare(
        `SELECT COALESCE(MAX(tally_order), 0) AS max_order
         FROM staged_program_results
         WHERE tenant_id = ? AND festival_id = ? AND workflow_stage IN ('tally_staging', 'active_tally')`,
      )
      .bind(tenantId, festivalId)
      .first<{ max_order: number | null }>();
    nextTallyOrder = Math.max(0, Number(orderRow?.max_order ?? 0));
  }

  const updatedPrograms: Record<string, unknown>[] = [];
  for (const stagedId of stagedIds) {
    const existing = await db
      .prepare(
        `SELECT * FROM staged_program_results
         WHERE id = ? AND tenant_id = ? AND festival_id = ?
         LIMIT 1`,
      )
      .bind(stagedId, tenantId, festivalId)
      .first<Record<string, unknown>>();

    if (!existing) {
      throw new RpcHttpError(404, 'NOT_FOUND', 'One of the selected programs could not be found.');
    }
    if (normalizeTallyWorkflowStage(existing.workflow_stage) === 'published') {
      throw new RpcHttpError(
        409,
        'INVALID_STAGE_TRANSITION',
        'Published programs must be unpublished before moving back to waiting list or staging.',
      );
    }

    if (targetStage === 'tally_staging') {
      nextTallyOrder += 1;
      const updated = await db
        .prepare(
          `UPDATE staged_program_results
           SET workflow_stage = 'tally_staging',
               tally_order = ?,
               moved_to_tally_at = ?,
               updated_at = ?
           WHERE id = ?
           RETURNING *`,
        )
        .bind(nextTallyOrder, now, now, stagedId)
        .first<Record<string, unknown>>();
      if (updated) updatedPrograms.push(hydrateRow(updated));
    } else {
      const updated = await db
        .prepare(
          `UPDATE staged_program_results
           SET workflow_stage = 'waiting_list',
               tally_order = 0,
               moved_to_tally_at = NULL,
               updated_at = ?
           WHERE id = ?
           RETURNING *`,
        )
        .bind(now, stagedId)
        .first<Record<string, unknown>>();
      if (updated) updatedPrograms.push(hydrateRow(updated));
    }
  }

  const teamStandings = await computeDbTallyTeamStandings(db, tenantId, festivalId);

  return {
    ok: true,
    target_stage: targetStage,
    updated_count: updatedPrograms.length,
    programs: updatedPrograms,
    team_standings: teamStandings,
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
        .prepare(`SELECT COUNT(*) AS cnt FROM results WHERE tenant_id = ? AND festival_id = ? AND item_id = ?`)
        .bind(tenantId, festivalId, itemId)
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
             WHERE tenant_id = ? AND festival_id = ? AND item_id = ?`,
          )
          .bind(now, actor.id, now, tenantId, festivalId, itemId)
          .run();

        await db
          .prepare(
            `UPDATE schedules
             SET status = 'completed', updated_at = ?
             WHERE tenant_id = ? AND festival_id = ? AND item_id = ?`,
          )
          .bind(now, tenantId, festivalId, itemId)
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
  const teamStandings = await computeDbTallyTeamStandings(db, tenantId, festivalId);

  return {
    ok: true,
    published_count: updatedPrograms.length,
    published_results_count: publishedResultsRows,
    manual_only_count: manualOnlyCount,
    programs: updatedPrograms,
    team_standings: teamStandings,
  };
}

/**
 * Safely returns a published program back to either Team Marks (`tally_staging`)
 * or Waiting to Tally (`waiting_list`), hiding it from the public leaderboard &
 * public results feed until published again.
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
  const rawTarget = String(params.p_target_stage ?? 'tally_staging').trim().toLowerCase();
  const targetStage: 'tally_staging' | 'waiting_list' =
    rawTarget === 'waiting_list' || rawTarget === 'vault' ? 'waiting_list' : 'tally_staging';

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
             published_at = NULL,
             updated_at = ?
         WHERE tenant_id = ? AND festival_id = ? AND item_id = ?`,
      )
      .bind(now, tenantId, festivalId, itemId)
      .run();
  }

  let updated: Record<string, unknown> | null = null;
  if (targetStage === 'waiting_list') {
    updated = await db
      .prepare(
        `UPDATE staged_program_results
         SET workflow_stage = 'waiting_list',
             tally_order = 0,
             moved_to_tally_at = NULL,
             reconciled_at = NULL,
             updated_at = ?
         WHERE id = ?
         RETURNING *`,
      )
      .bind(now, stagedId)
      .first<Record<string, unknown>>();
  } else {
    const orderRow = await db
      .prepare(
        `SELECT COALESCE(MAX(tally_order), 0) AS max_order
         FROM staged_program_results
         WHERE tenant_id = ? AND festival_id = ? AND workflow_stage IN ('tally_staging', 'active_tally')`,
      )
      .bind(tenantId, festivalId)
      .first<{ max_order: number | null }>();
    const nextOrder = Math.max(0, Number(orderRow?.max_order ?? 0)) + 1;

    updated = await db
      .prepare(
        `UPDATE staged_program_results
         SET workflow_stage = 'tally_staging',
             tally_order = ?,
             moved_to_tally_at = ?,
             reconciled_at = NULL,
             updated_at = ?
         WHERE id = ?
         RETURNING *`,
      )
      .bind(nextOrder, now, now, stagedId)
      .first<Record<string, unknown>>();
  }

  await bumpPublicSnapshotRevision(db, tenantId, festivalId, now);
  const teamStandings = await computeDbTallyTeamStandings(db, tenantId, festivalId);

  return {
    ok: true,
    target_stage: targetStage,
    program: updated ? hydrateRow(updated) : null,
    team_standings: teamStandings,
  };
}

/**
 * Updates a staged or published program's results and synchronizes matching
 * `results` table rows (when linked to an `item_id`) so editing a published
 * program immediately recalculates public and admin team totals without
 * getting overwritten on the next sync.
 */
export async function handleUpdateTallyProgramResult(
  db: D1DatabaseConnection,
  authUser: AuthUser | null,
  params: Record<string, unknown>,
  now: string,
): Promise<Record<string, unknown>> {
  const actor = assertAdminUser(authUser, 'update a tallied program result');
  const stagedId = asString(params.p_staged_id);
  const festivalId = asString(params.p_festival_id);
  if (!stagedId) {
    throw new RpcHttpError(400, 'INVALID_INPUT', 'Program ID is required.');
  }

  await ensureTableSchema(db, 'staged_program_results');

  const existing = await db
    .prepare(
      `SELECT * FROM staged_program_results
       WHERE id = ? ${festivalId ? 'AND festival_id = ?' : ''}
       LIMIT 1`,
    )
    .bind(...(festivalId ? [stagedId, festivalId] : [stagedId]))
    .first<Record<string, unknown>>();

  if (!existing) {
    throw new RpcHttpError(404, 'NOT_FOUND', 'Program result was not found.');
  }

  const resolvedFestivalId = String(existing.festival_id || festivalId || '');
  const tenantId = String(existing.tenant_id || actor.tenant_id || '');
  assertTenantMatch(actor, tenantId, 'update tally program results for this festival');

  const rawEntries = parseJsonArray<Record<string, unknown>>(params.p_entries_json);
  const normalizedEntries = rawEntries
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => {
      const rankNum = Math.max(0, Math.floor(asNumber(entry.rank, 0)));
      const pointsNum = roundPts(Math.max(0, asNumber(entry.points, 0)));
      const scoreVal =
        entry.score === null || entry.score === undefined || entry.score === ''
          ? null
          : asNumber(entry.score, 0);
      return {
        id: asString(entry.id) ?? generateUuid(),
        registration_id: asString(entry.registration_id),
        rank: rankNum,
        participant_name: String(entry.participant_name ?? '').trim(),
        chest_number: String(entry.chest_number ?? '').trim(),
        organisation_id: asString(entry.organisation_id),
        organisation_name: String(entry.organisation_name ?? '').trim(),
        grade: String(entry.grade ?? '').trim().toUpperCase(),
        points: pointsNum,
        score: scoreVal,
      };
    })
    .filter((e) => e.participant_name || e.organisation_name || e.chest_number);

  const totalPoints = roundPts(normalizedEntries.reduce((sum, e) => sum + e.points, 0));
  const winnerCount = normalizedEntries.length;

  const itemId = params.p_item_id !== undefined ? asString(params.p_item_id) : asString(existing.item_id);
  const itemCode =
    params.p_item_code !== undefined ? String(params.p_item_code ?? '').trim() : String(existing.item_code ?? '').trim();
  const itemName =
    asString(params.p_item_name) ?? String(existing.item_name ?? 'Untitled Program').trim();
  const itemNameMl =
    params.p_item_name_ml !== undefined
      ? String(params.p_item_name_ml ?? '').trim()
      : String(existing.item_name_ml ?? '').trim();
  const categoryName =
    asString(params.p_category_name) ?? (String(existing.category_name ?? 'General').trim() || 'General');
  const isGroup =
    params.p_is_group !== undefined ? (params.p_is_group ? 1 : 0) : Number(existing.is_group ?? 0) ? 1 : 0;
  const batchLabel =
    params.p_batch_label !== undefined
      ? String(params.p_batch_label ?? '').trim()
      : String(existing.batch_label ?? '').trim();
  const notes =
    params.p_reconciliation_notes !== undefined
      ? String(params.p_reconciliation_notes ?? '').trim()
      : String(existing.reconciliation_notes ?? '').trim();

  const updated = await db
    .prepare(
      `UPDATE staged_program_results
       SET item_id = ?,
           item_code = ?,
           item_name = ?,
           item_name_ml = ?,
           category_name = ?,
           is_group = ?,
           entries_json = ?,
           total_points = ?,
           winner_count = ?,
           batch_label = ?,
           reconciliation_notes = ?,
           updated_at = ?
       WHERE id = ?
       RETURNING *`,
    )
    .bind(
      itemId,
      itemCode,
      itemName,
      itemNameMl,
      categoryName,
      isGroup,
      JSON.stringify(normalizedEntries),
      totalPoints,
      winnerCount,
      batchLabel,
      notes,
      now,
      stagedId,
    )
    .first<Record<string, unknown>>();

  // Keep linked `results` rows synchronized when editing a program tied to a festival item
  if (itemId && resolvedFestivalId) {
    const prevEntries = parseJsonArray<Record<string, unknown>>(existing.entries_json);
    const prevIds = new Set(prevEntries.map((e) => asString(e?.id)).filter(Boolean) as string[]);
    const nextIds = new Set(normalizedEntries.map((e) => e.id).filter(Boolean));

    for (const entry of normalizedEntries) {
      const rankValue = entry.rank > 0 ? entry.rank : null;
      const gradeValue = entry.grade || null;
      const byIdRes = await db
        .prepare(
          `UPDATE results
           SET rank = ?,
               grade = ?,
               points_awarded = ?,
               total_score = COALESCE(?, total_score),
               updated_at = ?
           WHERE id = ? AND festival_id = ? AND item_id = ?`,
        )
        .bind(rankValue, gradeValue, entry.points, entry.score, now, entry.id, resolvedFestivalId, itemId)
        .run();

      const changes = Number((byIdRes as any)?.meta?.changes ?? 0);
      if (changes === 0 && entry.registration_id) {
        await db
          .prepare(
            `UPDATE results
             SET rank = ?,
                 grade = ?,
                 points_awarded = ?,
                 total_score = COALESCE(?, total_score),
                 updated_at = ?
             WHERE registration_id = ? AND festival_id = ? AND item_id = ?`,
          )
          .bind(
            rankValue,
            gradeValue,
            entry.points,
            entry.score,
            now,
            entry.registration_id,
            resolvedFestivalId,
            itemId,
          )
          .run();
      }
    }

    // If any previously-synced result entry was explicitly removed in the edit modal, remove its linked row
    for (const removedId of prevIds) {
      if (!nextIds.has(removedId)) {
        await db
          .prepare(`DELETE FROM results WHERE id = ? AND festival_id = ? AND item_id = ?`)
          .bind(removedId, resolvedFestivalId, itemId)
          .run();
      }
    }
  }

  if (normalizeTallyWorkflowStage(existing.workflow_stage) === 'published' && resolvedFestivalId) {
    await bumpPublicSnapshotRevision(db, tenantId, resolvedFestivalId, now);
  }

  const teamStandings = resolvedFestivalId
    ? await computeDbTallyTeamStandings(db, tenantId, resolvedFestivalId)
    : [];

  return {
    ok: true,
    program: updated ? hydrateRow(updated) : null,
    team_standings: teamStandings,
  };
}

