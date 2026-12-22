import type { AuthUser, D1DatabaseConnection } from '../types';
import { hydrateRow } from '../routes/db';
import { ensureTableSchema } from './schemaSync';
import { RpcHttpError } from './programManagementRpcs';

export type LeaderboardLimitOptions = {
  rankingMode?: string | null;
  itemLimit?: number | null;
  applySavedSettings?: boolean;
};

export type NormalizedLeaderboardSettings = {
  id: string | null;
  tenant_id: string | null;
  festival_id: string | null;
  festival_level: string | null;
  public_enabled: boolean;
  is_public_visible: boolean;
  ranking_mode: 'ALL' | 'LIMITED';
  item_limit: number | null;
  limit_public_results: boolean;
  auto_refresh_enabled: boolean;
  auto_refresh_interval: number;
  show_rank_movement: boolean;
  show_timestamps: boolean;
  show_grade_summary: boolean;
  is_frozen: boolean;
  preview_visibility: string;
  poster_enabled: boolean;
  certificate_enabled: boolean;
  poster_top_count: number;
  show_individual_rankings: boolean;
  show_competition_points_grades: boolean;
  show_competition_grades: boolean;
  show_competition_points: boolean;
  show_all_grade_winners: boolean;
  show_category_top_scorers: boolean;
  show_candidate_points_grades: boolean;
  show_item_results: boolean;
  show_participant_standings: boolean;
  show_schedule_public: boolean;
  show_media_public: boolean;
  show_candidate_search: boolean;
  team_point_status: string | null;
  public_festival_name: string | null;
  theme_config: Record<string, unknown>;
};

export type AdminItemResultGroupMeta = {
  result_ids: string[];
  all_public: boolean;
  any_public: boolean;
  all_hidden: boolean;
  public_order: number | null;
};

export function isEnrichedResultPublic(row: Record<string, unknown>): boolean {
  const status = String(row.result_status ?? 'published').trim().toLowerCase();
  return row.published === true && row.public_visible === true && (!status || status === 'published');
}

function normalizeLeaderboardCategoryAlias(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '');
  if (!cleaned) return '';
  if (cleaned === 'GENA' || cleaned === 'GENERALA' || cleaned === 'GENERALCATEGORYA') return 'GEN_A';
  if (cleaned === 'GENB' || cleaned === 'GENERALB' || cleaned === 'GENERALCATEGORYB') return 'GEN_B';
  if (cleaned === 'GEN' || cleaned === 'GN' || cleaned === 'GENERAL' || cleaned === 'GENERALSINGLE' || cleaned === 'GENERALGROUP') {
    return 'GEN';
  }
  if (cleaned === 'LP' || cleaned === 'LOWERPRIMARY') return 'LP';
  if (cleaned === 'UP' || cleaned === 'UPPERPRIMARY') return 'UP';
  if (cleaned === 'HS' || cleaned === 'HIGHSCHOOL') return 'HS';
  if (cleaned === 'HSS' || cleaned === 'HIGHERSECONDARY') return 'HSS';
  if (cleaned === 'JR' || cleaned === 'JUN' || cleaned === 'JUNIOR' || cleaned === 'JNR') return 'JUNIOR';
  if (cleaned === 'SR' || cleaned === 'SEN' || cleaned === 'SENIOR' || cleaned === 'SNR') return 'SENIOR';
  if (cleaned === 'SUB' || cleaned === 'SBJ' || cleaned === 'SUBJR' || cleaned === 'SUBJUN' || cleaned === 'SUBJUNIOR') return 'SUB_JUNIOR';
  if (cleaned === 'KID' || cleaned === 'KIDS') return 'KIDS';
  return cleaned;
}

const GENERAL_CATEGORY_CODES = new Set(['GN', 'GEN', 'GENERAL', 'ALL']);

function isGeneralCategoryCode(code: string | null | undefined, isGeneralFlag?: unknown): boolean {
  if (Number(isGeneralFlag || 0) === 1 || isGeneralFlag === true) return true;
  const upper = String(code ?? '').trim().toUpperCase();
  if (!upper) return true;
  if (GENERAL_CATEGORY_CODES.has(upper)) return true;
  return /^GEN(ERAL)?_[A-Z0-9_]+$/.test(upper);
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

function toBool(value: unknown, fallback: boolean): boolean {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const s = String(value).trim().toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  return fallback;
}

export function normalizeRankingMode(value: unknown): 'ALL' | 'LIMITED' {
  const upper = String(value ?? '').trim().toUpperCase();
  return upper === 'LIMITED' ? 'LIMITED' : 'ALL';
}

export function normalizeItemLimit(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

export function assertAdminLeaderboardAccess(
  authUser: AuthUser | null | undefined,
  requestedTenantId: string | null,
): void {
  if (!authUser) {
    throw new RpcHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
  }
  const role = String(authUser.role || '').toLowerCase();
  const isAdmin =
    Boolean(authUser.is_superadmin) ||
    role === 'admin' ||
    role === 'superadmin' ||
    role === 'super_admin' ||
    role === 'festival_admin' ||
    role === 'tenant_admin' ||
    role === 'coordinator' ||
    role === 'operator';
  if (!isAdmin) {
    throw new RpcHttpError(403, 'FORBIDDEN', 'Admin permissions are required for this action.');
  }
  if (!authUser.is_superadmin && requestedTenantId && authUser.tenant_id && requestedTenantId !== authUser.tenant_id) {
    throw new RpcHttpError(403, 'FORBIDDEN', 'Cross-tenant access is not allowed.');
  }
}

export function normalizeLeaderboardSettingsRow(
  rawRow: Record<string, unknown> | null | undefined,
  tenantId: string | null,
  festivalId: string | null,
  festivalLevel: string | null = null,
): NormalizedLeaderboardSettings {
  const row = rawRow ? hydrateRow(rawRow) : {};
  const isPublicVisible =
    row.is_public_visible !== undefined && row.is_public_visible !== null
      ? toBool(row.is_public_visible, true)
      : toBool(row.public_enabled, true);
  const rankingMode = normalizeRankingMode(row.ranking_mode);
  const itemLimit = rankingMode === 'LIMITED' ? normalizeItemLimit(row.item_limit) : null;
  const showCompetitionPointsGrades = toBool(row.show_competition_points_grades, true);
  const showCompetitionGrades =
    row.show_competition_grades !== undefined && row.show_competition_grades !== null
      ? toBool(row.show_competition_grades, showCompetitionPointsGrades)
      : showCompetitionPointsGrades;
  const showCompetitionPoints =
    row.show_competition_points !== undefined && row.show_competition_points !== null
      ? toBool(row.show_competition_points, showCompetitionPointsGrades)
      : showCompetitionPointsGrades;

  return {
    id: row.id ? String(row.id) : null,
    tenant_id: (row.tenant_id ? String(row.tenant_id) : tenantId) ?? null,
    festival_id: (row.festival_id ? String(row.festival_id) : festivalId) ?? null,
    festival_level: (row.festival_level ? String(row.festival_level) : festivalLevel) ?? null,
    public_enabled: isPublicVisible,
    is_public_visible: isPublicVisible,
    ranking_mode: rankingMode,
    item_limit: itemLimit,
    limit_public_results: toBool(row.limit_public_results, false),
    auto_refresh_enabled: toBool(row.auto_refresh_enabled, false),
    auto_refresh_interval: Number(row.auto_refresh_interval ?? 300) || 300,
    show_rank_movement: toBool(row.show_rank_movement, true),
    show_timestamps: toBool(row.show_timestamps, true),
    show_grade_summary: toBool(row.show_grade_summary, true),
    is_frozen: toBool(row.is_frozen, false),
    preview_visibility: typeof row.preview_visibility === 'string' && row.preview_visibility ? row.preview_visibility : 'draft',
    poster_enabled: toBool(row.poster_enabled, true),
    certificate_enabled: toBool(row.certificate_enabled, true),
    poster_top_count: Number(row.poster_top_count ?? 3) || 3,
    show_individual_rankings: toBool(row.show_individual_rankings, true),
    show_competition_points_grades: showCompetitionGrades || showCompetitionPoints,
    show_competition_grades: showCompetitionGrades,
    show_competition_points: showCompetitionPoints,
    show_all_grade_winners: toBool(row.show_all_grade_winners, true),
    show_category_top_scorers: toBool(row.show_category_top_scorers, true),
    show_candidate_points_grades: toBool(row.show_candidate_points_grades, true),
    show_item_results: toBool(row.show_item_results, true),
    show_participant_standings: toBool(row.show_participant_standings, true),
    show_schedule_public: toBool(row.show_schedule_public, true),
    show_media_public: toBool(row.show_media_public, true),
    show_candidate_search: toBool(row.show_candidate_search, true),
    team_point_status: typeof row.team_point_status === 'string' ? row.team_point_status : null,
    public_festival_name: typeof row.public_festival_name === 'string' ? row.public_festival_name : null,
    theme_config:
      row.theme_config && typeof row.theme_config === 'object' && !Array.isArray(row.theme_config)
        ? (row.theme_config as Record<string, unknown>)
        : {},
  };
}

export async function loadNormalizedLeaderboardSettings(
  db: D1DatabaseConnection,
  tenantId: string | null,
  festivalId: string | null,
): Promise<NormalizedLeaderboardSettings> {
  await ensureTableSchema(db, 'festival_leaderboard_settings');
  await ensureTableSchema(db, 'festival_calendar');

  let settingsRow: Record<string, unknown> | null = null;
  let festivalLevel: string | null = null;

  if (festivalId) {
    const bindings: unknown[] = [festivalId];
    let sql = `SELECT fls.*, fc.level AS festival_level
               FROM festival_leaderboard_settings fls
               LEFT JOIN festival_calendar fc ON fc.id = fls.festival_id
               WHERE fls.festival_id = ?`;
    if (tenantId) {
      sql += ` AND fls.tenant_id = ?`;
      bindings.push(tenantId);
    }
    sql += ` LIMIT 1`;
    settingsRow = (await db.prepare(sql).bind(...bindings).first<Record<string, unknown>>()) ?? null;

    if (!settingsRow) {
      const fest = await db
        .prepare(`SELECT level FROM festival_calendar WHERE id = ? LIMIT 1`)
        .bind(festivalId)
        .first<{ level?: string | null }>();
      festivalLevel = fest?.level ?? null;
    } else if (typeof settingsRow.festival_level === 'string') {
      festivalLevel = settingsRow.festival_level;
    }
  }

  return normalizeLeaderboardSettingsRow(settingsRow, tenantId, festivalId, festivalLevel);
}

/**
 * Returns ordered item IDs (`MIN(published_at) ASC NULLS LAST, item_id ASC`) for a festival.
 * Matches frontend `resolvePublicOrder` & `computeDraftPreviewAnalytics` ordering identically.
 */
export async function listOrderedCompletedItemIds(
  db: D1DatabaseConnection,
  tenantId: string | null,
  festivalId: string | null,
  publicOnly: boolean,
): Promise<string[]> {
  const bindings: unknown[] = [];
  const where: string[] = ['r.published = 1'];
  if (tenantId) {
    where.push('r.tenant_id = ?');
    bindings.push(tenantId);
  }
  if (festivalId) {
    where.push('r.festival_id = ?');
    bindings.push(festivalId);
  }
  if (publicOnly) {
    where.push('r.public_visible = 1');
    where.push("(r.result_status IS NULL OR r.result_status = 'published')");
  }

  const res = await db
    .prepare(
      `SELECT r.item_id, MIN(r.published_at) AS first_published_at
       FROM results r
       JOIN items i ON i.id = r.item_id
       WHERE ${where.join(' AND ')}
       GROUP BY r.item_id
       ORDER BY CASE WHEN MIN(r.published_at) IS NULL THEN 1 ELSE 0 END ASC, MIN(r.published_at) ASC, r.item_id ASC`,
    )
    .bind(...bindings)
    .all<{ item_id: string }>();

  return (res.results ?? []).map((row) => String(row.item_id)).filter(Boolean);
}

async function resolveAllowedItemIds(
  db: D1DatabaseConnection,
  tenantId: string | null,
  festivalId: string | null,
  publicOnly: boolean,
  options?: LeaderboardLimitOptions,
): Promise<string[] | null> {
  let rankingMode: 'ALL' | 'LIMITED' = 'ALL';
  let itemLimit: number | null = null;

  if (options?.rankingMode !== undefined) {
    rankingMode = normalizeRankingMode(options.rankingMode);
    itemLimit = normalizeItemLimit(options.itemLimit);
  } else if (options?.applySavedSettings && festivalId) {
    const saved = await loadNormalizedLeaderboardSettings(db, tenantId, festivalId);
    rankingMode = saved.ranking_mode;
    itemLimit = saved.item_limit;
  }

  if (rankingMode !== 'LIMITED' || !itemLimit || itemLimit <= 0) {
    return null;
  }

  const orderedIds = await listOrderedCompletedItemIds(db, tenantId, festivalId, publicOnly);
  return orderedIds.slice(0, itemLimit);
}

export async function computeLeaderboardStandings(
  db: D1DatabaseConnection,
  tenantId: string | null,
  festivalId: string | null,
  publicOnly: boolean,
  options?: LeaderboardLimitOptions,
): Promise<Record<string, unknown>[]> {
  const allowedItemIds = await resolveAllowedItemIds(db, tenantId, festivalId, publicOnly, options);
  if (allowedItemIds !== null && allowedItemIds.length === 0) {
    return [];
  }

  const bindings: unknown[] = [];
  const where: string[] = [];
  if (tenantId) {
    where.push('r.tenant_id = ?');
    bindings.push(tenantId);
  }
  if (festivalId) {
    where.push('r.festival_id = ?');
    bindings.push(festivalId);
  }
  if (publicOnly) {
    where.push('r.published = 1 AND r.public_visible = 1');
    where.push("(r.result_status IS NULL OR r.result_status = 'published')");
  } else {
    where.push('r.published = 1');
  }
  if (allowedItemIds && allowedItemIds.length > 0) {
    where.push(`r.item_id IN (${allowedItemIds.map(() => '?').join(', ')})`);
    bindings.push(...allowedItemIds);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const resolvedOrgIdExpr = `COALESCE(
    NULLIF(TRIM(reg.organisation_id), ''),
    NULLIF(TRIM(p.organisation_id), ''),
    NULLIF(TRIM(lp.organisation_id), ''),
    NULLIF(TRIM(gmp.organisation_id), '')
  )`;
  const resolvedOrgNameExpr = `COALESCE(
    NULLIF(TRIM(o.name), ''),
    NULLIF(TRIM(p.org_name), ''),
    NULLIF(TRIM(lp.org_name), ''),
    NULLIF(TRIM(gmp.org_name), ''),
    'Independent'
  )`;
  const sql = `
    SELECT
      ${resolvedOrgIdExpr} AS organisation_id,
      ${resolvedOrgNameExpr} AS organisation_name,
      o.org_type AS organisation_type,
      o.parent_id AS parent_id,
      SUM(COALESCE(r.points_awarded, 0)) AS total_points,
      SUM(CASE WHEN r.rank = 1 THEN 1 ELSE 0 END) AS first_place_count,
      SUM(CASE WHEN r.rank = 2 THEN 1 ELSE 0 END) AS second_place_count,
      SUM(CASE WHEN r.rank = 3 THEN 1 ELSE 0 END) AS third_place_count,
      SUM(CASE WHEN UPPER(COALESCE(r.grade, '')) = 'A+' THEN 1 ELSE 0 END) AS grade_a_plus_count,
      SUM(CASE WHEN UPPER(COALESCE(r.grade, '')) = 'A' THEN 1 ELSE 0 END) AS grade_a_count,
      SUM(CASE WHEN UPPER(COALESCE(r.grade, '')) = 'B' THEN 1 ELSE 0 END) AS grade_b_count,
      SUM(CASE WHEN UPPER(COALESCE(r.grade, '')) = 'C' THEN 1 ELSE 0 END) AS grade_c_count,
      COUNT(*) AS result_count,
      MAX(r.published_at) AS latest_published_at,
      0 AS grace_marks_awarded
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
    ${whereSql}
    GROUP BY ${resolvedOrgIdExpr}, ${resolvedOrgNameExpr}, o.org_type, o.parent_id
    ORDER BY total_points DESC, first_place_count DESC, second_place_count DESC, organisation_name ASC
  `;

  const res = await db.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
  return (res.results ?? []).map(hydrateRow);
}

export async function fetchEnrichedFestivalResults(
  db: D1DatabaseConnection,
  tenantId: string | null,
  festivalId: string | null,
  options: {
    publicOnly: boolean;
    applyPublicResultLimit?: boolean;
    includePublicOrder?: boolean;
  },
): Promise<Record<string, unknown>[]> {
  let allowedPublicItemIds: string[] | null = null;
  const publicOrderMap = new Map<string, number>();

  if (options.includePublicOrder || (options.publicOnly && options.applyPublicResultLimit)) {
    const orderedPublicIds = await listOrderedCompletedItemIds(db, tenantId, festivalId, true);
    orderedPublicIds.forEach((itemId, idx) => {
      publicOrderMap.set(itemId, idx + 1);
    });

    if (options.publicOnly && options.applyPublicResultLimit && festivalId) {
      const saved = await loadNormalizedLeaderboardSettings(db, tenantId, festivalId);
      if (saved.ranking_mode === 'LIMITED' && saved.limit_public_results && saved.item_limit && saved.item_limit > 0) {
        allowedPublicItemIds = orderedPublicIds.slice(0, saved.item_limit);
        if (allowedPublicItemIds.length === 0) {
          return [];
        }
      }
    }
  }

  const bindings: unknown[] = [];
  const where: string[] = [];
  if (tenantId) {
    where.push('r.tenant_id = ?');
    bindings.push(tenantId);
  }
  if (festivalId) {
    where.push('r.festival_id = ?');
    bindings.push(festivalId);
  }
  if (options.publicOnly) {
    where.push('r.published = 1 AND r.public_visible = 1');
    where.push("(r.result_status IS NULL OR r.result_status = 'published')");
  }
  if (allowedPublicItemIds && allowedPublicItemIds.length > 0) {
    where.push(`r.item_id IN (${allowedPublicItemIds.map(() => '?').join(', ')})`);
    bindings.push(...allowedPublicItemIds);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const resolvedOrgIdExpr = `COALESCE(
    NULLIF(TRIM(reg.organisation_id), ''),
    NULLIF(TRIM(p.organisation_id), ''),
    NULLIF(TRIM(lp.organisation_id), ''),
    NULLIF(TRIM(gmp.organisation_id), '')
  )`;
  const resolvedOrgNameExpr = `COALESCE(
    NULLIF(TRIM(o.name), ''),
    NULLIF(TRIM(p.org_name), ''),
    NULLIF(TRIM(lp.org_name), ''),
    NULLIF(TRIM(gmp.org_name), ''),
    'Independent'
  )`;
  const sql = `
    SELECT
      r.id AS result_id,
      r.tenant_id,
      r.festival_id,
      r.schedule_id,
      r.registration_id,
      r.item_id,
      COALESCE(i.item_name_en, i.item_name_ml) AS item_name,
      i.item_name_ml,
      i.item_code,
      CASE WHEN i.participation_type = 'group' OR reg.is_group_registration = 1 THEN 1 ELSE 0 END AS is_group,
      i.category_codes AS item_category_codes,
      ${resolvedOrgIdExpr} AS organisation_id,
      ${resolvedOrgNameExpr} AS organisation_name,
      o.org_type AS organisation_type,
      COALESCE(p.id, lp.id, gmp.id) AS participant_id,
      COALESCE(NULLIF(TRIM(p.name), ''), NULLIF(TRIM(lp.name), ''), NULLIF(TRIM(gmp.name), ''), ${resolvedOrgNameExpr}, 'Team Entry') AS participant_name,
      COALESCE(p.profile_slug, lp.profile_slug, gmp.profile_slug) AS participant_profile_slug,
      COALESCE(NULLIF(TRIM(p.chest_number), ''), NULLIF(TRIM(reg.entry_chest_number), ''), NULLIF(TRIM(lp.chest_number), ''), NULLIF(TRIM(gmp.chest_number), ''), '') AS chest_number,
      COALESCE(p.category_code, lp.category_code, gmp.category_code) AS participant_category_code,
      r.rank,
      r.grade,
      r.points_awarded,
      r.total_score,
      r.published,
      r.published_at,
      COALESCE(r.result_status, CASE WHEN r.published = 1 THEN 'published' ELSE 'draft' END) AS result_status,
      r.public_visible,
      r.public_result_no,
      fc.level AS festival_level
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
    LEFT JOIN festival_calendar fc ON fc.id = r.festival_id
    ${whereSql}
    ORDER BY
      CASE WHEN r.published_at IS NULL THEN 1 ELSE 0 END ASC,
      r.published_at DESC,
      r.id DESC,
      r.rank ASC
  `;

  const res = await db.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
  return (res.results ?? []).map((row) => {
    const hydrated = hydrateRow(row);
    const itemId = String(row.item_id ?? '');
    const computedPublicOrder = publicOrderMap.get(itemId) ?? null;
    const explicitPublicNo = row.public_result_no !== null && row.public_result_no !== undefined ? Number(row.public_result_no) : null;
    const resolvedPublicNo =
      options.includePublicOrder
        ? (computedPublicOrder ?? explicitPublicNo)
        : explicitPublicNo;

    return {
      ...hydrated,
      is_group: Number(row.is_group || 0) === 1,
      published: Number(row.published || 0) === 1,
      public_visible: Number(row.public_visible || 0) === 1,
      result_status: String(hydrated.result_status || (Number(row.published || 0) === 1 ? 'published' : 'draft')),
      item_category_codes: parseJsonArray<string>(row.item_category_codes),
      public_result_no: resolvedPublicNo,
      public_order: computedPublicOrder,
    };
  });
}

export async function handleAdminItemResultsFiltered(
  db: D1DatabaseConnection,
  authUser: AuthUser | null | undefined,
  tenantId: string | null,
  festivalId: string | null,
  params: Record<string, unknown>,
): Promise<{
  rows: Record<string, unknown>[];
  items: Record<string, AdminItemResultGroupMeta>;
}> {
  assertAdminLeaderboardAccess(authUser, tenantId);

  const allRows = await fetchEnrichedFestivalResults(db, tenantId, festivalId, {
    publicOnly: false,
    applyPublicResultLimit: false,
    includePublicOrder: true,
  });

  // Compute full item-level visibility metadata across ALL rows of the festival first
  const itemsMeta: Record<string, AdminItemResultGroupMeta> = {};
  const byItem = new Map<string, Record<string, unknown>[]>();
  for (const row of allRows) {
    const itemId = String(row.item_id || '');
    if (!itemId) continue;
    const list = byItem.get(itemId) ?? [];
    list.push(row);
    byItem.set(itemId, list);
  }

  for (const [itemId, itemRows] of byItem.entries()) {
    const resultIds = itemRows.map((r) => String(r.result_id)).filter(Boolean);
    const allPublic = itemRows.length > 0 && itemRows.every((r) => isEnrichedResultPublic(r));
    const anyPublic = itemRows.some((r) => isEnrichedResultPublic(r));
    const allHidden = itemRows.length > 0 && itemRows.every((r) => r.public_visible !== true);
    const publicOrderRaw = itemRows[0]?.public_order;
    const publicOrder = typeof publicOrderRaw === 'number' && Number.isFinite(publicOrderRaw) ? publicOrderRaw : null;
    itemsMeta[itemId] = {
      result_ids: resultIds,
      all_public: allPublic,
      any_public: anyPublic,
      all_hidden: allHidden,
      public_order: publicOrder,
    };
  }

  const search = String(params.p_search ?? '').trim().toLowerCase();
  const category = String(params.p_category ?? 'all').trim();
  const categoryUpper = category.toUpperCase();
  const typeFilter = String(params.p_type ?? 'all').trim().toLowerCase();
  const statusFilter = String(params.p_status ?? 'all').trim().toLowerCase();

  const filteredRows = allRows.filter((row) => {
    if (typeFilter === 'group' && row.is_group !== true) return false;
    if (typeFilter === 'individual' && row.is_group === true) return false;

    if (category && categoryUpper !== 'ALL') {
      const targetNorm = normalizeLeaderboardCategoryAlias(categoryUpper);
      const partCat = String(row.participant_category_code ?? '').trim().toUpperCase();
      const itemCats = Array.isArray(row.item_category_codes)
        ? row.item_category_codes.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
        : [];
      const matchesCode = (code: string) =>
        code === categoryUpper || normalizeLeaderboardCategoryAlias(code) === targetNorm;
      const matchesCategory = itemCats.length > 0
        ? itemCats.some(matchesCode)
        : (partCat !== '' && matchesCode(partCat));
      if (!matchesCategory) {
        return false;
      }
    }

    if (statusFilter && statusFilter !== 'all') {
      const isPublic = isEnrichedResultPublic(row);
      const status = String(row.result_status || (row.published === true ? 'published' : 'draft')).toLowerCase();
      if (statusFilter === 'public' || statusFilter === 'published') {
        if (!isPublic) return false;
      } else if (statusFilter === 'unpublished') {
        if (isPublic) return false;
      } else if (statusFilter === 'hidden') {
        if (row.public_visible === true) return false;
      } else if (status !== statusFilter) {
        return false;
      }
    }

    if (search) {
      const haystack = [
        row.item_name,
        row.item_name_ml,
        row.item_code,
        row.participant_name,
        row.chest_number,
        row.organisation_name,
        row.participant_category_code,
      ]
        .filter((v) => v !== null && v !== undefined)
        .map((v) => String(v).toLowerCase())
        .join(' ');
      if (!haystack.includes(search)) return false;
    }

    return true;
  });

  // Preserve full item metadata for all matched items so bulk actions remain exact
  const matchedItems: Record<string, AdminItemResultGroupMeta> = {};
  for (const row of filteredRows) {
    const itemId = String(row.item_id || '');
    if (itemId && itemsMeta[itemId]) {
      matchedItems[itemId] = itemsMeta[itemId];
    }
  }

  return {
    rows: filteredRows,
    items: matchedItems,
  };
}

export async function computeCategoryTrophyStandings(
  db: D1DatabaseConnection,
  tenantId: string | null,
  festivalId: string | null,
  publicOnly: boolean,
): Promise<Record<string, unknown>[]> {
  if (!festivalId) return [];

  const allowedItemIds = publicOnly
    ? await resolveAllowedItemIds(db, tenantId, festivalId, true, { applySavedSettings: true })
    : null;
  if (allowedItemIds !== null && allowedItemIds.length === 0) {
    return [];
  }

  const catRes = await db
    .prepare(`SELECT code, name, is_general, sort_order FROM festival_categories WHERE festival_id = ?`)
    .bind(festivalId)
    .all<{ code: string; name?: string | null; is_general?: number | null; sort_order?: number | null }>();

  const catMetaByCode = new Map<string, { name: string; isGeneral: boolean; sortOrder: number }>();
  for (const c of catRes.results ?? []) {
    const code = String(c.code || '').trim().toUpperCase();
    if (!code) continue;
    catMetaByCode.set(code, {
      name: String(c.name || code),
      isGeneral: isGeneralCategoryCode(code, c.is_general),
      sortOrder: Number(c.sort_order ?? 999),
    });
  }

  const bindings: unknown[] = [];
  const where: string[] = ['r.published = 1'];
  if (tenantId) {
    where.push('r.tenant_id = ?');
    bindings.push(tenantId);
  }
  where.push('r.festival_id = ?');
  bindings.push(festivalId);

  if (publicOnly) {
    where.push('r.public_visible = 1');
    where.push("(r.result_status IS NULL OR r.result_status = 'published')");
  }
  if (allowedItemIds && allowedItemIds.length > 0) {
    where.push(`r.item_id IN (${allowedItemIds.map(() => '?').join(', ')})`);
    bindings.push(...allowedItemIds);
  }

  const rawRes = await db
    .prepare(
      `SELECT
         r.item_id,
         i.category_codes AS item_category_codes,
         p.category_code AS participant_category_code,
         COALESCE(reg.organisation_id, p.organisation_id) AS organisation_id,
         COALESCE(o.name, p.org_name, 'Independent') AS organisation_name,
         r.rank,
         COALESCE(r.points_awarded, 0) AS points_awarded
       FROM results r
       JOIN registrations reg ON reg.id = r.registration_id
       JOIN items i ON i.id = r.item_id
       LEFT JOIN participants p ON p.id = COALESCE(reg.participant_id, reg.group_leader_participant_id)
       LEFT JOIN organisations o ON o.id = COALESCE(reg.organisation_id, p.organisation_id)
       WHERE ${where.join(' AND ')}`,
    )
    .bind(...bindings)
    .all<Record<string, unknown>>();

  type Bucket = {
    category_code: string;
    category_name: string;
    category_sort_order: number;
    organisation_id: string;
    organisation_name: string;
    total_points: number;
    first_place_count: number;
    result_count: number;
  };

  const buckets = new Map<string, Bucket>();

  for (const row of rawRes.results ?? []) {
    const itemCats = parseJsonArray<string>(row.item_category_codes)
      .map((c) => String(c || '').trim().toUpperCase())
      .filter(Boolean);
    const nonGeneralItemCats = itemCats.filter((code) => {
      const meta = catMetaByCode.get(code);
      return !(meta ? meta.isGeneral : isGeneralCategoryCode(code));
    });
    // General-only items (GEN, GEN_A, GEN_B, or any is_general=1 category) must not bleed into subcategory trophies
    if (itemCats.length > 0 && nonGeneralItemCats.length === 0) {
      continue;
    }
    const partCat = String(row.participant_category_code || '').trim().toUpperCase();
    const partMeta = partCat ? catMetaByCode.get(partCat) : undefined;
    const partIsNonGeneral = Boolean(partCat) && !(partMeta ? partMeta.isGeneral : isGeneralCategoryCode(partCat));

    // Prefer single non-general item category, otherwise fall back to participant category
    let resolvedCategory = '';
    if (nonGeneralItemCats.length === 1) {
      resolvedCategory = nonGeneralItemCats[0];
    } else if (partIsNonGeneral) {
      resolvedCategory = partCat;
    } else if (nonGeneralItemCats.length > 0) {
      resolvedCategory = nonGeneralItemCats[0];
    }

    if (!resolvedCategory) continue;
    const meta = catMetaByCode.get(resolvedCategory);
    if (meta ? meta.isGeneral : isGeneralCategoryCode(resolvedCategory)) continue;

    const orgId = String(row.organisation_id || 'independent');
    const orgName = String(row.organisation_name || 'Independent');
    const key = `${resolvedCategory}::${orgId}`;
    const existing = buckets.get(key) ?? {
      category_code: resolvedCategory,
      category_name: meta?.name || resolvedCategory,
      category_sort_order: meta?.sortOrder ?? 999,
      organisation_id: orgId,
      organisation_name: orgName,
      total_points: 0,
      first_place_count: 0,
      result_count: 0,
    };

    existing.total_points += Number(row.points_awarded || 0);
    if (Number(row.rank || 0) === 1) existing.first_place_count += 1;
    existing.result_count += 1;
    buckets.set(key, existing);
  }

  // Group per category, rank, and flatten
  const byCategory = new Map<string, Bucket[]>();
  for (const bucket of buckets.values()) {
    const list = byCategory.get(bucket.category_code) ?? [];
    list.push(bucket);
    byCategory.set(bucket.category_code, list);
  }

  const orderedCategories = Array.from(byCategory.entries()).sort((a, b) => {
    const sortDiff = (a[1][0]?.category_sort_order ?? 999) - (b[1][0]?.category_sort_order ?? 999);
    if (sortDiff !== 0) return sortDiff;
    return a[0].localeCompare(b[0]);
  });

  const output: Record<string, unknown>[] = [];
  for (const [, entries] of orderedCategories) {
    entries.sort((a, b) => {
      if (b.total_points !== a.total_points) return b.total_points - a.total_points;
      if (b.first_place_count !== a.first_place_count) return b.first_place_count - a.first_place_count;
      return a.organisation_name.localeCompare(b.organisation_name);
    });

    let currentRank = 0;
    let prevPoints: number | null = null;
    let prevFirsts: number | null = null;

    entries.forEach((entry, idx) => {
      if (prevPoints === null || entry.total_points !== prevPoints || entry.first_place_count !== prevFirsts) {
        currentRank = idx + 1;
        prevPoints = entry.total_points;
        prevFirsts = entry.first_place_count;
      }
      output.push({
        ...entry,
        rank_position: currentRank,
        is_winner: currentRank === 1 && entry.total_points > 0,
      });
    });
  }

  return output;
}

export function applyRpcPagination(
  rows: Record<string, unknown>[],
  options: {
    order?: { column: string; ascending?: boolean }[];
    offset?: number;
    limit?: number;
  },
): { rows: Record<string, unknown>[]; totalCount: number } {
  const totalCount = rows.length;
  let working = rows;

  if (Array.isArray(options.order) && options.order.length > 0) {
    working = [...rows].sort((a, b) => {
      for (const spec of options.order!) {
        const col = String(spec.column || '').trim();
        if (!col) continue;
        const dir = spec.ascending === false ? -1 : 1;
        const av = a[col];
        const bv = b[col];
        if (av == null && bv == null) continue;
        if (av == null) return 1;
        if (bv == null) return -1;
        if (typeof av === 'number' && typeof bv === 'number') {
          if (av !== bv) return (av - bv) * dir;
          continue;
        }
        const cmp = String(av).localeCompare(String(bv));
        if (cmp !== 0) return cmp * dir;
      }
      return 0;
    });
  }

  const start = options.offset !== undefined ? Math.max(0, Math.floor(options.offset)) : 0;
  const end = options.limit !== undefined ? start + Math.max(0, Math.floor(options.limit)) : undefined;
  const paged = end !== undefined ? working.slice(start, end) : start > 0 ? working.slice(start) : working;

  return { rows: paged, totalCount };
}
