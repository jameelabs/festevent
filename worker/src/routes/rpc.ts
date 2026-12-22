import { Hono } from 'hono';
import type { AppContext, D1DatabaseConnection } from '../types';
import { bumpPublicSnapshotRevision, hydrateRow } from './db';
import { generateRandomHex, generateUuid, sha256Hex } from '../utils/crypto';
import {
  deleteFestivalAppeal,
  listFestivalAppeals,
  resolveFestivalAppeal,
  submitFestivalAppeal,
  verifyCredentialQr,
} from '../utils/appealsAndVerify';
import { ensureTableSchema, withSchemaSyncRetry } from '../utils/schemaSync';
import { buildParticipantProfileSlug } from '../utils/participantSlug';
import {
  buildParticipantScopeSql,
  getNextFestivalChestNumber,
  getVisibleOrganisationIds,
  getVisibleOrganisations,
} from '../utils/organisations';
import {
  handleAdminChanceSheetRows,
  handleAdminTeamProgramProgress,
  handleCreateGeneralTeamEntry,
  handleExecuteBulkUnitAssignment,
  handleGetTeamLeaderParticipantAccount,
  handleParticipantImportChunk,
  handlePreviewBulkUnitAssignment,
  handleRollbackUnitAssignment,
  handleScheduleImportChunk,
  handleSetProgramIntakeStatus,
  handleUpdateGroupTeamRoster,
  hydrateParticipantWithOrg,
  loadProgramIntakeMapForFestival,
} from '../utils/participantAndImportRpcs';
import { handleOperationsAndSuperRpc } from '../utils/operationsAndSuperRpcs';
import {
  ensurePointsConfigTables,
  extractPointsConfigColumns,
  hydratePointsConfigRow,
} from '../utils/pointsConfig';
import {
  handleBulkUpdateItemLimits,
  handleEnsureProgramSchedule,
  handleGetProgramPaperResults,
  handleSaveProgramPaperResults,
  handleUpdateCompetitionItem,
  RpcHttpError,
} from '../utils/programManagementRpcs';
import {
  handleGetTallyLiveTeamStandings,
  handlePublishTallyPrograms,
  handleSyncFestivalResultsToTally,
  handleTransitionTallyProgramStage,
  handleUnpublishTallyProgram,
  handleUpdateTallyProgramResult,
  syncSingleItemResultsToTally,
} from '../utils/resultTallyRpcs';
import {
  handleAdminUpsertMark,
  handleExpireJudgeToken,
  handleLogJudgeActivity,
  handlePublishResultsClosingJudgeCodes,
  handleSubmitJudgeMarks,
  handleUpsertJudgeMark,
  resolveValidJudgeToken,
} from '../utils/judgeMarkRpcs';
import {
  applyRpcPagination,
  assertAdminLeaderboardAccess,
  computeCategoryTrophyStandings,
  computeLeaderboardStandings,
  fetchEnrichedFestivalResults,
  handleAdminItemResultsFiltered,
  loadNormalizedLeaderboardSettings,
} from '../utils/leaderboardRpcs';

export const rpcRoutes = new Hono<AppContext>();

function asString(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  return String(val);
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

const RPC_CAT_ALIASES: Record<string, string> = {
  LOWER_PRIMARY: 'LP',
  UPPER_PRIMARY: 'UP',
  HIGH_SCHOOL: 'HS',
  HIGHER_SECONDARY: 'HSS',
  JUNIOR: 'JR',
  JNR: 'JR',
  JUN: 'JR',
  SENIOR: 'SR',
  SNR: 'SR',
  SEN: 'SR',
  SUB_JUNIOR: 'SBJ',
  SUBJUNIOR: 'SBJ',
  SUB: 'SBJ',
  KID: 'KIDS',
  CAMPUS: 'CA',
  GENERAL: 'GN',
  GEN: 'GN',
  GENERAL_A: 'GEN_A',
  GENERAL_CATEGORY_A: 'GEN_A',
  GENA: 'GEN_A',
  GEN_A: 'GEN_A',
  GENERAL_B: 'GEN_B',
  GENERAL_CATEGORY_B: 'GEN_B',
  GENB: 'GEN_B',
  GEN_B: 'GEN_B',
};

function normalizeRpcCat(value: unknown): string {
  const upper = String(value ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return RPC_CAT_ALIASES[upper] || upper;
}

function isRpcGeneralCode(code: string): boolean {
  const upper = code.trim().toUpperCase();
  return upper === 'GN' || upper === 'GEN' || upper === 'GENERAL' || upper === 'ALL' || /^GEN(ERAL)?_[A-Z0-9_]+$/.test(upper);
}

type RpcFestivalCategory = { code: string; is_general: number; eligible_category_codes: string[] };

async function loadFestivalCategoriesForRpc(db: D1DatabaseConnection, festivalId: string | null | undefined): Promise<RpcFestivalCategory[]> {
  if (!festivalId) return [];
  try {
    const res = await db
      .prepare(`SELECT code, is_general, eligible_category_codes FROM festival_categories WHERE festival_id = ?`)
      .bind(festivalId)
      .all<{ code: string; is_general?: number; eligible_category_codes?: string }>();
    return (res.results ?? []).map((row) => ({
      code: String(row.code || '').trim().toUpperCase(),
      is_general: Number(row.is_general || 0),
      eligible_category_codes: parseJsonArray<string>(row.eligible_category_codes).map((c) => normalizeRpcCat(c)),
    }));
  } catch {
    const res = await db
      .prepare(`SELECT code FROM festival_categories WHERE festival_id = ?`)
      .bind(festivalId)
      .all<{ code: string }>();
    return (res.results ?? []).map((row) => ({
      code: String(row.code || '').trim().toUpperCase(),
      is_general: 0,
      eligible_category_codes: [],
    }));
  }
}

function participantMatchesItemCategories(
  participantCatRaw: unknown,
  itemCatsUpper: string[],
  festivalCategories: RpcFestivalCategory[],
): boolean {
  if (itemCatsUpper.length === 0) return true;
  const pAlias = normalizeRpcCat(participantCatRaw);
  for (const itemCat of itemCatsUpper) {
    const itemNorm = normalizeRpcCat(itemCat);
    const configured = festivalCategories.find(
      (c) => c.code === itemCat || normalizeRpcCat(c.code) === itemNorm,
    );
    if (itemCat === 'GEN' || itemCat === 'ALL' || itemCat === 'GN' || itemCat === 'GENERAL') {
      if (configured && configured.eligible_category_codes.length > 0) {
        if (configured.eligible_category_codes.includes(pAlias)) return true;
        continue;
      }
      return true;
    }
    if (configured && (configured.is_general === 1 || isRpcGeneralCode(configured.code))) {
      if (configured.eligible_category_codes.length === 0 || configured.eligible_category_codes.includes(pAlias)) {
        return true;
      }
      continue;
    }
    if (isRpcGeneralCode(itemCat)) return true;
    if (pAlias && itemNorm === pAlias) return true;
  }
  return false;
}

function normalizeFilterSentinel(value: string | null | undefined): string | null {
  const clean = (value || '').trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (
    lower === 'all' ||
    lower.startsWith('all ') ||
    lower === 'any' ||
    lower === 'none'
  ) {
    return null;
  }
  return clean;
}

async function resolveDefaultTenantAndFestival(db: D1DatabaseConnection, tenantId?: string | null, festivalId?: string | null) {
  let resolvedTenantId = tenantId || null;
  let resolvedFestivalId = festivalId || null;

  if (resolvedFestivalId) {
    const fest = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(resolvedFestivalId).first<{ tenant_id: string }>();
    if (!resolvedTenantId && fest?.tenant_id) {
      resolvedTenantId = fest.tenant_id;
    }
  }
  if (!resolvedTenantId) {
    const firstTenant = await db.prepare(`SELECT id FROM tenants WHERE access_disabled = 0 ORDER BY created_at ASC LIMIT 1`).first<{ id: string }>();
    resolvedTenantId = firstTenant?.id ?? 'fe-tenant-0001';
  }
  if (!resolvedFestivalId && resolvedTenantId) {
    const activeFest = await db
      .prepare(`SELECT id FROM festival_calendar WHERE tenant_id = ? ORDER BY is_active DESC, created_at DESC LIMIT 1`)
      .bind(resolvedTenantId)
      .first<{ id: string }>();
    resolvedFestivalId = activeFest?.id ?? null;
  }
  return { tenantId: resolvedTenantId, festivalId: resolvedFestivalId };
}

async function computeLeaderboard(
  db: D1DatabaseConnection,
  tenantId: string | null,
  festivalId: string | null,
  publicOnly: boolean,
  options?: { rankingMode?: string | null; itemLimit?: number | null; applySavedSettings?: boolean },
) {
  return computeLeaderboardStandings(db, tenantId, festivalId, publicOnly, options);
}

async function fetchPublishedResults(
  db: D1DatabaseConnection,
  tenantId: string | null,
  festivalId: string | null,
  publicOnly = true,
) {
  return fetchEnrichedFestivalResults(db, tenantId, festivalId, {
    publicOnly,
    applyPublicResultLimit: publicOnly,
    includePublicOrder: true,
  });
}

function parseJsonObject(val: unknown): Record<string, unknown> {
  if (!val) return {};
  if (typeof val === 'object' && !Array.isArray(val)) return val as Record<string, unknown>;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

const DEFAULT_FEATURE_MODULES: Record<string, boolean> = {
  team_leader_management: true,
  team_leader_portal: true,
  smart_announcer: true,
  stage_management: true,
  judge_portal: true,
  direct_entry: true,
  public_page: true,
  public_leaderboard: true,
  poster_studio: true,
  media_center: true,
};

const DEFAULT_TEAM_SECTIONS: Record<string, boolean> = {
  my_team: true,
  schedule: true,
  results: true,
  participants: true,
  programs: true,
  announcements: true,
};

const DEFAULT_PUBLIC_SECTIONS: Record<string, boolean> = {
  schedule: true,
  results: true,
  participant_results: true,
  media: true,
};

async function buildTenantFeatureSettings(db: D1DatabaseConnection, tenantId: string, publicOnly = false) {
  const row = await db
    .prepare(`SELECT settings_json, updated_at FROM tenant_feature_settings WHERE tenant_id = ? LIMIT 1`)
    .bind(tenantId)
    .first<{ settings_json?: string; updated_at?: string }>();
  const raw = parseJsonObject(row?.settings_json);
  const rawModules = parseJsonObject(raw.modules);
  const rawSections = parseJsonObject(raw.sections);
  const rawTeamSec = parseJsonObject(rawSections.team_leader_portal ?? raw.team_leader_portal);
  const rawPubSec = parseJsonObject(rawSections.public_page ?? raw.public_page);

  const modules: Record<string, boolean> = {};
  for (const [k, def] of Object.entries(DEFAULT_FEATURE_MODULES)) {
    const val =
      rawModules[k] ??
      raw[k] ??
      (k === 'public_page' ? raw.public_portal : k === 'public_leaderboard' ? raw.leaderboard : undefined);
    modules[k] = typeof val === 'boolean' ? val : def;
  }

  const teamSec: Record<string, boolean> = {};
  for (const [k, def] of Object.entries(DEFAULT_TEAM_SECTIONS)) {
    teamSec[k] = typeof rawTeamSec[k] === 'boolean' ? Boolean(rawTeamSec[k]) : def;
  }

  const pubSec: Record<string, boolean> = {};
  for (const [k, def] of Object.entries(DEFAULT_PUBLIC_SECTIONS)) {
    pubSec[k] = typeof rawPubSec[k] === 'boolean' ? Boolean(rawPubSec[k]) : def;
  }

  const revision = typeof raw.revision === 'number' && Number.isFinite(raw.revision) ? raw.revision : 1;

  if (publicOnly) {
    return {
      tenant_id: tenantId,
      revision,
      public_page: modules.public_page,
      public_leaderboard: modules.public_leaderboard,
      modules: { public_page: modules.public_page, public_leaderboard: modules.public_leaderboard },
      sections: { public_page: pubSec },
    };
  }

  return {
    tenant_id: tenantId,
    revision,
    modules,
    sections: {
      team_leader_portal: teamSec,
      public_page: pubSec,
    },
    updated_at: row?.updated_at || new Date().toISOString(),
  };
}

async function resolveTeamLeaderContext(db: D1DatabaseConnection, authUser: { id: string; tenant_id?: string | null } | null) {
  if (!authUser) return null;
  const row = await db
    .prepare(
      `SELECT tla.id AS assignment_id, tla.festival_team_id,
              ft.parent_tenant_id, ft.festival_id, ft.organisation_id,
              ft.portal_primary_color, ft.portal_accent_color,
              o.name AS team_name,
              COALESCE(fc.custom_name, t.name, 'Festevent Festival') AS festival_name
       FROM team_leader_assignments tla
       JOIN festival_teams ft ON ft.id = tla.festival_team_id
       LEFT JOIN organisations o ON o.id = ft.organisation_id
       LEFT JOIN festival_calendar fc ON fc.id = ft.festival_id
       LEFT JOIN tenants t ON t.id = ft.parent_tenant_id
       WHERE tla.user_id = ? AND tla.status = 'active' AND ft.is_active = 1
       ORDER BY tla.created_at DESC
       LIMIT 1`,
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
        `SELECT ft.id AS festival_team_id, ft.parent_tenant_id, ft.festival_id, ft.organisation_id,
                ft.portal_primary_color, ft.portal_accent_color,
                o.name AS team_name,
                COALESCE(fc.custom_name, t.name, 'Festevent Festival') AS festival_name
         FROM festival_teams ft
         LEFT JOIN organisations o ON o.id = ft.organisation_id
         LEFT JOIN festival_calendar fc ON fc.id = ft.festival_id
         LEFT JOIN tenants t ON t.id = ft.parent_tenant_id
         WHERE ft.organisation_id = ? AND ft.is_active = 1
         ORDER BY ft.created_at DESC LIMIT 1`,
      )
      .bind(profile.organisation_id)
      .first<Record<string, unknown>>();
    if (ft) {
      return { assignment_id: `profile-${authUser.id}`, ...ft };
    }
  }
  return null;
}

rpcRoutes.post('/:fn', async (c) => {
  const fn = c.req.param('fn');
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const params = (body.params && typeof body.params === 'object' ? body.params : body) as Record<string, unknown>;
  const options = (body.options && typeof body.options === 'object' ? body.options : {}) as {
    count?: string;
    head?: boolean;
    filters?: { column: string; op: string; value: unknown }[];
    order?: { column: string; ascending?: boolean }[];
    offset?: number;
    limit?: number;
  };
  const authUser = c.get('user');
  const db = c.env.DB;
  const now = new Date().toISOString();

  try {
    return await withSchemaSyncRetry(db, async () => {
      let data: unknown = null;
      let count: number | null = null;

      switch (fn) {
      // ======================================================================
      // AUTH & ACCESS
      // ======================================================================
      case 'get_my_login_profile': {
        if (!authUser) {
          data = [];
          break;
        }
        const row = await db
          .prepare(`SELECT id, tenant_id, role, full_name, is_superadmin, organisation_id, team_leader_code FROM profiles WHERE id = ? LIMIT 1`)
          .bind(authUser.id)
          .first<Record<string, unknown>>();
        data = row
          ? [hydrateRow(row)]
          : [{
              id: authUser.id,
              tenant_id: authUser.tenant_id,
              role: authUser.role,
              full_name: authUser.full_name,
              is_superadmin: authUser.is_superadmin,
              organisation_id: authUser.organisation_id,
              team_leader_code: null,
            }];
        break;
      }

      case 'get_my_access_status': {
        if (!authUser || !authUser.tenant_id) {
          data = { access_disabled: false, subscription_status: 'active' };
          break;
        }
        const tenant = await db
          .prepare(`SELECT access_disabled, access_disabled_reason, subscription_status FROM tenants WHERE id = ? LIMIT 1`)
          .bind(authUser.tenant_id)
          .first<Record<string, unknown>>();
        data = {
          access_disabled: Number(tenant?.access_disabled || 0) === 1,
          reason: tenant?.access_disabled_reason ?? null,
          subscription_status: tenant?.subscription_status ?? 'active',
        };
        break;
      }

      case 'main_admin_dashboard_enabled': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const row = await db
          .prepare(`SELECT main_admin_dashboard_enabled FROM tenant_feature_settings WHERE tenant_id = ? LIMIT 1`)
          .bind(tenantId)
          .first<{ main_admin_dashboard_enabled: number }>();
        data = row ? Number(row.main_admin_dashboard_enabled) === 1 : true;
        break;
      }

      case 'get_visible_organisations': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const visibleOrgs = await getVisibleOrganisations(db, tenantId);
        data = visibleOrgs.map(hydrateRow);
        break;
      }

      // ======================================================================
      // ADMIN DASHBOARD & PARTICIPANTS
      // ======================================================================
      case 'admin_dashboard_aggregates': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );

        const pFilter = festivalId ? 'festival_id = ?' : 'tenant_id = ?';
        const pBind = festivalId || tenantId;

        const [tenantResult, pCountResult, iCountResult, sCountResult, catRows, unitRows] = await db.batch<Record<string, unknown>>([
          db.prepare(`SELECT name, org_type FROM tenants WHERE id = ? LIMIT 1`).bind(tenantId),
          db.prepare(`SELECT COUNT(*) AS cnt FROM participants WHERE ${pFilter} AND is_terminated = 0`).bind(pBind),
          db.prepare(`SELECT COUNT(*) AS cnt FROM items WHERE ${pFilter} AND is_active = 1`).bind(pBind),
          db.prepare(`SELECT COUNT(*) AS cnt FROM schedules WHERE ${pFilter} AND status IN ('scheduled','ongoing','in_progress','live')`).bind(pBind),
          db.prepare(`SELECT COALESCE(category_code, 'GEN') AS id, COALESCE(category_code, 'GEN') AS name, COUNT(*) AS count FROM participants WHERE ${pFilter} AND is_terminated = 0 GROUP BY category_code ORDER BY count DESC`).bind(pBind),
          db.prepare(`SELECT p.organisation_id AS id, COALESCE(o.name, p.org_name, 'Unassigned') AS unit_name, COUNT(*) AS count FROM participants p LEFT JOIN organisations o ON o.id = p.organisation_id WHERE p.${pFilter} AND p.is_terminated = 0 GROUP BY p.organisation_id, unit_name ORDER BY count DESC`).bind(pBind),
        ]);
        const tenant = tenantResult.results[0] as { name: string; org_type: string } | undefined;
        const pCountRow = pCountResult.results[0] as { cnt: number } | undefined;
        const iCountRow = iCountResult.results[0] as { cnt: number } | undefined;
        const sCountRow = sCountResult.results[0] as { cnt: number } | undefined;

        data = {
          orgName: tenant?.name || 'Festevent Workspace',
          orgType: tenant?.org_type || 'campus',
          participantsCount: Number(pCountRow?.cnt ?? 0),
          itemsCount: Number(iCountRow?.cnt ?? 0),
          activeSchedulesCount: Number(sCountRow?.cnt ?? 0),
          categoryGraph: (catRows.results ?? []).map((r) => ({ id: String(r.id), name: String(r.name), count: Number(r.count) })),
          unitGraph: (unitRows.results ?? []).map((r) => ({ id: r.id ? String(r.id) : null, name: String(r.unit_name), count: Number(r.count) })),
        };
        break;
      }

      case 'admin_filtered_participants': {
        await ensureTableSchema(db, 'participants');
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const festivalId = asString(params.p_festival_id);
        const search = asString(params.p_search);
        const category = asString(params.p_category);
        const status = asString(params.p_status);
        const gender = asString(params.p_gender);
        const itemId = asString(params.p_item_id);

        const visibleOrgIds = await getVisibleOrganisationIds(db, tenantId);
        const scope = buildParticipantScopeSql(tenantId, visibleOrgIds, 'p');

        const where: string[] = [scope.clause];
        const bindings: unknown[] = [...scope.bindings];

        if (festivalId) {
          where.push('p.festival_id = ?');
          bindings.push(festivalId);
        }
        if (category) {
          where.push('UPPER(p.category_code) = UPPER(?)');
          bindings.push(category);
        }
        if (status) {
          const normStatus = status.trim().toLowerCase();
          if (normStatus === 'approved' || normStatus === 'active') {
            where.push(`LOWER(COALESCE(p.status, 'approved')) IN ('approved', 'active')`);
          } else if (normStatus === 'pending') {
            where.push(`LOWER(COALESCE(p.status, 'pending')) NOT IN ('approved', 'active', 'rejected', 'terminated')`);
          } else {
            where.push('LOWER(p.status) = LOWER(?)');
            bindings.push(status);
          }
        }
        if (gender) {
          where.push('LOWER(p.gender) = LOWER(?)');
          bindings.push(gender);
        }
        if (search) {
          where.push(
            `(LOWER(p.name) LIKE LOWER(?) OR LOWER(COALESCE(p.chest_number, '')) LIKE LOWER(?) OR LOWER(COALESCE(o.name, p.org_name, '')) LIKE LOWER(?))`,
          );
          const pat = `%${search}%`;
          bindings.push(pat, pat, pat);
        }
        if (itemId) {
          where.push('EXISTS (SELECT 1 FROM registrations r WHERE r.participant_id = p.id AND r.item_id = ?)');
          bindings.push(itemId);
        }

        const allowedOrderCols: Record<string, string> = {
          name: 'p.name',
          created_at: 'p.created_at',
          chest_number: 'p.chest_number',
          category_code: 'p.category_code',
          status: 'p.status',
          gender: 'p.gender',
          id: 'p.id',
        };
        const orderClauses = Array.isArray(options.order) && options.order.length > 0
          ? options.order
              .map((o) => {
                const col = allowedOrderCols[String(o.column || '').trim()];
                if (!col) return null;
                return `${col} ${o.ascending === false ? 'DESC' : 'ASC'}`;
              })
              .filter(Boolean)
          : [];
        const orderSql = orderClauses.length > 0 ? orderClauses.join(', ') : 'p.created_at DESC, p.id DESC';

        const whereSql = `WHERE ${where.join(' AND ')}`;
        const limitSql = options.limit !== undefined ? `LIMIT ${Math.max(1, options.limit)}` : 'LIMIT 500';
        const offsetSql = options.offset !== undefined ? `OFFSET ${Math.max(0, options.offset)}` : '';
        const [cntResult, res] = await db.batch<Record<string, unknown>>([
          db
            .prepare(`SELECT COUNT(*) AS cnt FROM participants p LEFT JOIN organisations o ON o.id = p.organisation_id ${whereSql}`)
            .bind(...bindings),
          db
            .prepare(
              `SELECT p.*, o.id AS _org_id, o.name AS _org_name, o.org_type AS _org_type
               FROM participants p
               LEFT JOIN organisations o ON o.id = p.organisation_id
               ${whereSql}
               ORDER BY ${orderSql}
               ${limitSql} ${offsetSql}`,
            )
            .bind(...bindings),
        ]);
        const cntRow = cntResult.results[0] as { cnt: number } | undefined;
        count = Number(cntRow?.cnt ?? 0);

        data = (res.results ?? []).map(hydrateParticipantWithOrg);
        break;
      }

      case 'admin_participant_categories': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const visibleOrgIds = await getVisibleOrganisationIds(db, tenantId);
        const scope = buildParticipantScopeSql(tenantId, visibleOrgIds, 'p');
        const res = await db
          .prepare(`SELECT DISTINCT p.category_code FROM participants p WHERE ${scope.clause} AND p.category_code IS NOT NULL ORDER BY p.category_code ASC`)
          .bind(...scope.bindings)
          .all<Record<string, unknown>>();
        data = res.results ?? [];
        break;
      }

      case 'get_next_festival_chest_number': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        data = await getNextFestivalChestNumber(db, festivalId);
        break;
      }

      case 'create_participant_with_chest_number': {
        await ensureTableSchema(db, 'participants');
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const name = String(params.p_name || 'New Participant').trim();
        const categoryCode = String(params.p_category_code || 'GEN');
        const orgId = asString(params.p_organisation_id);
        const gender = String(params.p_gender || 'male');
        const requestedStatus = asString(params.p_status) || 'approved';
        const ageVal = params.p_age !== undefined && params.p_age !== null && params.p_age !== '' ? Number(params.p_age) : null;
        const publicProfileEnabled = params.p_public_profile_enabled === false ? 0 : 1;
        const showOrgPublic = params.p_show_organisation_public === false ? 0 : 1;

        let orgRow: { id: string; name: string; org_type: string | null } | null = null;
        if (orgId) {
          orgRow = await db
            .prepare(`SELECT id, name, org_type FROM organisations WHERE id = ? LIMIT 1`)
            .bind(orgId)
            .first<{ id: string; name: string; org_type: string | null }>();
        }
        const resolvedOrgName = orgRow?.name ?? asString(params.p_org_name);

        const chestNumber = asString(params.p_chest_number) || (await getNextFestivalChestNumber(db, festivalId));
        const id = generateUuid();
        const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'participant';
        const slug = `${slugBase}-${chestNumber}-${id.slice(0, 4)}`;

        const inserted = await db
          .prepare(
            `INSERT INTO participants (
               id, tenant_id, festival_id, organisation_id, org_name, name, gender, dob,
               category_code, chest_number, unique_code, phone, email, age, class_std,
               education_type, public_profile_enabled, show_organisation_public,
               status, is_verified, profile_slug, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
             RETURNING *`,
          )
          .bind(
            id,
            tenantId,
            festivalId,
            orgId,
            resolvedOrgName,
            name,
            gender,
            asString(params.p_dob),
            categoryCode,
            chestNumber,
            `FE-${chestNumber}`,
            asString(params.p_phone),
            asString(params.p_email),
            Number.isFinite(ageVal) ? ageVal : null,
            asString(params.p_class_std),
            asString(params.p_education_type),
            publicProfileEnabled,
            showOrgPublic,
            requestedStatus,
            slug,
            now,
            now,
          )
          .first<Record<string, unknown>>();

        data = inserted
          ? hydrateParticipantWithOrg({
              ...inserted,
              _org_id: orgRow?.id ?? null,
              _org_name: resolvedOrgName,
              _org_type: orgRow?.org_type ?? null,
            })
          : null;
        break;
      }

      case 'admin_bulk_create_participants': {
        await ensureTableSchema(db, 'participants');
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        let nextChest = Number(await getNextFestivalChestNumber(db, festivalId));

        if (Array.isArray(params.p_names)) {
          const names = (params.p_names as unknown[]).map((n) => String(n ?? '').trim()).filter(Boolean);
          const orgId = asString(params.p_organisation_id);
          const categoryCode = String(params.p_category_code || 'GEN');
          const gender = String(params.p_gender || 'boys');
          let orgName: string | null = null;
          if (orgId) {
            const orgRow = await db.prepare(`SELECT name FROM organisations WHERE id = ? LIMIT 1`).bind(orgId).first<{ name: string }>();
            orgName = orgRow?.name ?? null;
          }
          const statements: D1PreparedStatement[] = [];
          for (const name of names) {
            const id = generateUuid();
            const chest = String(nextChest++);
            const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'participant';
            const slug = `${slugBase}-${chest}-${id.slice(0, 4)}`;
            statements.push(
              db
                .prepare(
                  `INSERT INTO participants (
                     id, tenant_id, festival_id, organisation_id, org_name, name, gender, category_code,
                     chest_number, unique_code, status, is_verified, profile_slug, created_at, updated_at
                   ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 1, ?, ?, ?)`,
                )
                .bind(id, tenantId, festivalId, orgId, orgName, name, gender, categoryCode, chest, `FE-${chest}`, slug, now, now),
            );
          }
          if (statements.length > 0) await db.batch(statements);
          data = statements.length;
          break;
        }

        const rows = parseJsonArray<Record<string, unknown>>(params.p_participants || params.p_rows);
        const orgIdsToFetch = Array.from(new Set(rows.map((r) => asString(r.organisation_id)).filter(Boolean))) as string[];
        const orgNameMap = new Map<string, string>();
        if (orgIdsToFetch.length > 0) {
          const orgRes = await db
            .prepare(`SELECT id, name FROM organisations WHERE id IN (${orgIdsToFetch.map(() => '?').join(', ')})`)
            .bind(...orgIdsToFetch)
            .all<{ id: string; name: string }>();
          for (const o of orgRes.results ?? []) orgNameMap.set(o.id, o.name);
        }

        const statements: D1PreparedStatement[] = [];
        for (const item of rows) {
          const id = generateUuid();
          const name = String(item.name || 'Participant').trim();
          const chest = item.chest_number ? String(item.chest_number) : String(nextChest++);
          const itemOrgId = asString(item.organisation_id);
          const itemOrgName = (itemOrgId ? orgNameMap.get(itemOrgId) : null) ?? asString(item.org_name);
          const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'participant';
          const slug = `${slugBase}-${chest}-${id.slice(0, 4)}`;
          statements.push(
            db
              .prepare(
                `INSERT INTO participants (
                   id, tenant_id, festival_id, organisation_id, org_name, name, gender, category_code,
                   chest_number, unique_code, status, is_verified, profile_slug, created_at, updated_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 1, ?, ?, ?) RETURNING *`,
              )
              .bind(
                id,
                tenantId,
                festivalId,
                itemOrgId,
                itemOrgName,
                name,
                String(item.gender || 'male'),
                String(item.category_code || 'GEN'),
                chest,
                `FE-${chest}`,
                slug,
                now,
                now,
              ),
          );
        }
        const results = statements.length > 0 ? await db.batch<Record<string, unknown>>(statements) : [];
        data = results.flatMap((result) => (result.results ?? []).map(hydrateParticipantWithOrg));
        break;
      }

      case 'terminate_participant': {
        await db
          .prepare(`UPDATE participants SET is_terminated = 1, status = 'terminated', termination_reason = ?, updated_at = ? WHERE id = ?`)
          .bind(asString(params.p_reason) || 'Terminated by admin', now, asString(params.p_participant_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'revoke_termination': {
        await db
          .prepare(`UPDATE participants SET is_terminated = 0, status = 'approved', termination_reason = NULL, updated_at = ? WHERE id = ?`)
          .bind(now, asString(params.p_participant_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'transfer_participant_team': {
        const participantId = asString(params.p_participant_id);
        const targetOrgId = asString(
          params.p_new_org_id || params.p_organisation_id || params.p_target_organisation_id,
        );
        if (!participantId || !targetOrgId) {
          throw new Error('Participant ID and target team organisation ID are required');
        }
        const existingPart = await db
          .prepare(`SELECT id, tenant_id, organisation_id FROM participants WHERE id = ? LIMIT 1`)
          .bind(participantId)
          .first<{ id: string; tenant_id: string; organisation_id: string | null }>();
        if (!existingPart) throw new Error('Participant not found');

        const targetOrg = await db
          .prepare(`SELECT id, name FROM organisations WHERE id = ? LIMIT 1`)
          .bind(targetOrgId)
          .first<{ id: string; name: string }>();
        if (!targetOrg) throw new Error('Target team organisation not found');

        await db
          .prepare(`UPDATE participants SET organisation_id = ?, org_name = ?, updated_at = ? WHERE id = ?`)
          .bind(targetOrg.id, targetOrg.name, now, participantId)
          .run();

        await db
          .prepare(`UPDATE registrations SET organisation_id = ?, updated_at = ? WHERE participant_id = ? AND is_group_registration = 0`)
          .bind(targetOrg.id, now, participantId)
          .run();

        await db
          .prepare(
            `INSERT INTO participant_unit_audit_logs (
               id, tenant_id, participant_id, previous_organisation_id, new_organisation_id,
               old_unit_id, new_unit_id, is_reverted, changed_by, changed_at, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
          )
          .bind(
            generateUuid(),
            existingPart.tenant_id,
            participantId,
            existingPart.organisation_id,
            targetOrg.id,
            existingPart.organisation_id,
            targetOrg.id,
            authUser?.id || null,
            now,
            now,
          )
          .run();

        data = { ok: true, organisation_id: targetOrg.id, org_name: targetOrg.name };
        break;
      }

      case 'safe_unassign_registration': {
        const regId = asString(params.p_registration_id);
        const existing = await db.prepare(`SELECT id FROM registrations WHERE id = ? LIMIT 1`).bind(regId).first<{ id: string }>();
        if (!existing) {
          data = { status: 'not_found', registration_id: regId };
          break;
        }
        await db.prepare(`DELETE FROM group_members WHERE registration_id = ?`).bind(regId).run();
        await db.prepare(`DELETE FROM registrations WHERE id = ?`).bind(regId).run();
        data = { status: 'removed', registration_id: regId };
        break;
      }

      case 'safe_remove_group_member': {
        const regId = asString(params.p_registration_id);
        const participantId = asString(params.p_participant_id);
        const replacementLeaderId = asString(params.p_replacement_leader_id);
        const existing = await db.prepare(`SELECT id, group_leader_participant_id FROM registrations WHERE id = ? LIMIT 1`).bind(regId).first<{ id: string; group_leader_participant_id: string | null }>();
        if (!existing) {
          data = { status: 'not_found', registration_id: regId };
          break;
        }
        await db.prepare(`DELETE FROM group_members WHERE registration_id = ? AND participant_id = ?`).bind(regId, participantId).run();
        if (replacementLeaderId) {
          await db.prepare(`UPDATE registrations SET group_leader_participant_id = ?, updated_at = ? WHERE id = ?`).bind(replacementLeaderId, now, regId).run();
        } else if (existing.group_leader_participant_id === participantId) {
          const nextMember = await db.prepare(`SELECT participant_id FROM group_members WHERE registration_id = ? ORDER BY created_at ASC LIMIT 1`).bind(regId).first<{ participant_id: string }>();
          await db.prepare(`UPDATE registrations SET group_leader_participant_id = ?, updated_at = ? WHERE id = ?`).bind(nextMember?.participant_id || null, now, regId).run();
        }
        data = { status: 'removed', registration_id: regId };
        break;
      }

      case 'safe_delete_group_entry_if_unchanged': {
        const regId = asString(params.p_registration_id);
        const existing = await db.prepare(`SELECT id FROM registrations WHERE id = ? LIMIT 1`).bind(regId).first<{ id: string }>();
        if (!existing) {
          data = { status: 'not_found', registration_id: regId };
          break;
        }
        await db.prepare(`DELETE FROM group_members WHERE registration_id = ?`).bind(regId).run();
        await db.prepare(`DELETE FROM registrations WHERE id = ?`).bind(regId).run();
        data = { status: 'removed', registration_id: regId };
        break;
      }

      // ======================================================================
      // PROGRAMS & ITEMS
      // ======================================================================
      case 'save_competition_items': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const codes = parseJsonArray<string>(params.p_codes);
        const records = parseJsonArray<Record<string, unknown>>(params.p_records);
        const fest = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId).first<{ tenant_id: string }>();
        const tenantId = fest?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001';

        await db.prepare(`UPDATE items SET is_active = 0, updated_at = ? WHERE festival_id = ?`).bind(now, festivalId).run();
        for (const rec of records) {
          const code = String(rec.item_code || '');
          if (!code) continue;
          const existing = await db
            .prepare(`SELECT id FROM items WHERE festival_id = ? AND item_code = ? LIMIT 1`)
            .bind(festivalId, code)
            .first<{ id: string }>();
          if (existing) {
            await db.prepare(`UPDATE items SET is_active = 1, updated_at = ? WHERE id = ?`).bind(now, existing.id).run();
          } else {
            const rawMaxPerTeam = rec.max_participants_per_team;
            const parsedMaxPerTeam =
              rawMaxPerTeam === null || rawMaxPerTeam === undefined || String(rawMaxPerTeam).trim() === ''
                ? null
                : Math.max(1, Math.round(Number(rawMaxPerTeam) || 1));
            const rawItemType = rec.item_type ? String(rec.item_type).toLowerCase().replace(/[\s-]+/g, '') : 'stage';
            const normalizedItemType = rawItemType === 'offstage' || rawItemType === 'off_stage' ? 'offstage' : 'stage';
            await db
              .prepare(
                `INSERT INTO items (id, tenant_id, festival_id, item_code, item_name_ml, item_name_en, item_type, participation_type, category_codes, duration_minutes, group_min_members, group_max_members, max_participants_per_team, is_active, source, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
              )
              .bind(
                generateUuid(),
                tenantId,
                festivalId,
                code,
                String(rec.item_name_ml || rec.item_name_en || code),
                String(rec.item_name_en || rec.item_name_ml || code),
                normalizedItemType,
                String(rec.participation_type || 'individual'),
                JSON.stringify(rec.category_codes || ['GEN']),
                asNumber(rec.duration_minutes, 10),
                Math.max(1, asNumber(rec.group_min_members, 1)),
                Math.max(1, asNumber(rec.group_max_members, 1)),
                parsedMaxPerTeam,
                String(rec.source || 'manual'),
                now,
                now,
              )
              .run();
          }
        }
        if (codes.length > 0) {
          for (const code of codes) {
            await db.prepare(`UPDATE items SET is_active = 1, updated_at = ? WHERE festival_id = ? AND item_code = ?`).bind(now, festivalId, code).run();
          }
        }
        data = { ok: true };
        break;
      }

      case 'apply_competition_item_changes': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const activateCodes = parseJsonArray<string>(params.p_activate_codes);
        const deactivateCodes = parseJsonArray<string>(params.p_deactivate_codes);
        const records = parseJsonArray<Record<string, unknown>>(params.p_records);
        const fest = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId).first<{ tenant_id: string }>();
        const tenantId = fest?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001';
        const recordByCode = new Map(
          records
            .filter((r) => Boolean(r && r.item_code))
            .map((r) => [String(r.item_code), r]),
        );

        for (const code of deactivateCodes) {
          await db.prepare(`UPDATE items SET is_active = 0, updated_at = ? WHERE festival_id = ? AND item_code = ?`).bind(now, festivalId, code).run();
        }
        for (const code of activateCodes) {
          const existing = await db
            .prepare(`SELECT id FROM items WHERE festival_id = ? AND item_code = ? LIMIT 1`)
            .bind(festivalId, code)
            .first<{ id: string }>();
          if (existing) {
            await db.prepare(`UPDATE items SET is_active = 1, updated_at = ? WHERE id = ?`).bind(now, existing.id).run();
          } else {
            const rec = recordByCode.get(code);
            if (rec) {
              const rawMaxPerTeam = rec.max_participants_per_team;
              const parsedMaxPerTeam =
                rawMaxPerTeam === null || rawMaxPerTeam === undefined || String(rawMaxPerTeam).trim() === ''
                  ? null
                  : Math.max(1, Math.round(Number(rawMaxPerTeam) || 1));
              const rawItemType = rec.item_type ? String(rec.item_type).toLowerCase().replace(/[\s-]+/g, '') : 'stage';
              const normalizedItemType = rawItemType === 'offstage' || rawItemType === 'off_stage' ? 'offstage' : 'stage';
              await db
                .prepare(
                  `INSERT INTO items (id, tenant_id, festival_id, item_code, item_name_ml, item_name_en, item_type, participation_type, category_codes, duration_minutes, group_min_members, group_max_members, max_participants_per_team, is_active, source, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
                )
                .bind(
                  generateUuid(),
                  tenantId,
                  festivalId,
                  code,
                  String(rec.item_name_ml || rec.item_name_en || code),
                  String(rec.item_name_en || rec.item_name_ml || code),
                  normalizedItemType,
                  String(rec.participation_type || 'individual'),
                  JSON.stringify(rec.category_codes || ['GEN']),
                  asNumber(rec.duration_minutes, 10),
                  Math.max(1, asNumber(rec.group_min_members, 1)),
                  Math.max(1, asNumber(rec.group_max_members, 1)),
                  parsedMaxPerTeam,
                  String(rec.source || 'custom'),
                  now,
                  now,
                )
                .run();
            }
          }
        }
        data = { ok: true };
        break;
      }

      case 'update_competition_item':
      case 'change_competition_item_type': {
        data = await handleUpdateCompetitionItem(db, authUser, params, now);
        break;
      }

      case 'bulk_update_item_limits': {
        data = await handleBulkUpdateItemLimits(db, authUser, params, now);
        break;
      }

      case 'ensure_program_schedule': {
        data = await handleEnsureProgramSchedule(db, authUser, params, now);
        break;
      }

      case 'get_program_paper_results': {
        data = await handleGetProgramPaperResults(db, authUser, params);
        break;
      }

      case 'save_program_paper_results': {
        data = await handleSaveProgramPaperResults(db, authUser, params, now);
        break;
      }

      case 'sync_festival_results_to_tally': {
        data = await handleSyncFestivalResultsToTally(db, authUser, params, now);
        break;
      }

      case 'publish_tally_programs': {
        data = await handlePublishTallyPrograms(db, authUser, params, now);
        break;
      }

      case 'unpublish_tally_program': {
        data = await handleUnpublishTallyProgram(db, authUser, params, now);
        break;
      }

      case 'get_tally_live_team_standings': {
        data = await handleGetTallyLiveTeamStandings(db, authUser, params);
        break;
      }

      case 'transition_tally_program_stage': {
        data = await handleTransitionTallyProgramStage(db, authUser, params, now);
        break;
      }

      case 'update_tally_program_result': {
        data = await handleUpdateTallyProgramResult(db, authUser, params, now);
        break;
      }

      case 'admin_program_cards_page': {
        const requestedFestivalId = asString(params.p_festival_id);
        const requestedTenantId = asString(params.p_tenant_id) || authUser?.tenant_id;
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          requestedTenantId,
          requestedFestivalId,
        );
        if (!festivalId) {
          data = { cards: [], total: 0, section_total: 0, completed: 0, options: { type: [], stage: [], category: [] } };
          break;
        }
        // Enforce tenant ownership for non-superadmins
        const festOwner = await db
          .prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
          .bind(festivalId)
          .first<{ tenant_id: string | null }>();
        if (!authUser?.is_superadmin && authUser?.tenant_id && festOwner?.tenant_id && festOwner.tenant_id !== authUser.tenant_id) {
          data = { cards: [], total: 0, section_total: 0, completed: 0, options: { type: [], stage: [], category: [] } };
          break;
        }
        const effectiveTenantId = festOwner?.tenant_id || tenantId;
        const search = (asString(params.p_search) || '').trim().toLowerCase();
        const filterCat = normalizeFilterSentinel(asString(params.p_category));
        const filterType = normalizeFilterSentinel(asString(params.p_type));
        const filterStage = normalizeFilterSentinel(asString(params.p_stage));
        const filterStatus = normalizeFilterSentinel(asString(params.p_status));
        const filterSection = normalizeFilterSentinel(asString(params.p_section));
        const page = Math.max(1, asNumber(params.p_page, 1));
        const pageSize = Math.min(100, Math.max(1, asNumber(params.p_page_size, 24)));

        const itemsRes = await db
          .prepare(`SELECT * FROM items WHERE festival_id = ? AND (tenant_id = ? OR tenant_id IS NULL) AND is_active = 1 ORDER BY item_code ASC, COALESCE(item_name_en, item_name_ml) ASC`)
          .bind(festivalId, effectiveTenantId)
          .all<Record<string, unknown>>();

        const [regsRes, resultsRes] = await Promise.all([
          db
            .prepare(`SELECT item_id, COUNT(*) AS cnt FROM registrations WHERE festival_id = ? AND COALESCE(status, '') NOT IN ('rejected', 'cancelled') GROUP BY item_id`)
            .bind(festivalId)
            .all<{ item_id: string; cnt: number }>(),
          db
            .prepare(
              `SELECT res.item_id, p.category_code AS participant_category_code
               FROM results res
               LEFT JOIN registrations r ON r.id = res.registration_id
               LEFT JOIN participants p ON p.id = r.participant_id
               WHERE res.festival_id = ?`,
            )
            .bind(festivalId)
            .all<{ item_id: string; participant_category_code: string | null }>(),
        ]);
        const regCountMap = new Map<string, number>((regsRes.results ?? []).map((r) => [String(r.item_id), Number(r.cnt)]));
        const resultCountByItem = new Map<string, number>();
        const resultCountByItemCat = new Map<string, number>();
        const itemsWithCatResults = new Set<string>();
        for (const r of resultsRes.results ?? []) {
          const itemId = String(r.item_id || '');
          if (!itemId) continue;
          resultCountByItem.set(itemId, (resultCountByItem.get(itemId) ?? 0) + 1);
          const pCat = r.participant_category_code ? normalizeRpcCat(r.participant_category_code) : '';
          if (pCat) {
            itemsWithCatResults.add(itemId);
            const ck = `${itemId}::${pCat}`;
            resultCountByItemCat.set(ck, (resultCountByItemCat.get(ck) ?? 0) + 1);
          }
        }
        const intakeMap = await loadProgramIntakeMapForFestival(db, festivalId);

        const sectionCards: Record<string, unknown>[] = [];
        const filteredCards: Record<string, unknown>[] = [];
        const cats = new Set<string>();
        const types = new Set<string>();
        const stages = new Set<string>();

        const normStageToken = (raw: string) => {
          const t = raw.toLowerCase().replace(/[\s_-]/g, '');
          if (t === 'offstage' || t === 'nonstage') return 'offstage';
          return 'stage';
        };
        const filterCatNorm = filterCat ? normalizeRpcCat(filterCat) : '';
        const filterTypeLower = filterType ? filterType.toLowerCase() : '';
        const filterStageNorm = filterStage ? normStageToken(filterStage) : '';
        const filterStatusLower = filterStatus ? filterStatus.toLowerCase() : '';
        const filterSectionLower = filterSection ? filterSection.toLowerCase() : '';

        for (const raw of itemsRes.results ?? []) {
          const item = hydrateRow(raw);
          const itemCats = parseJsonArray<string>(item.category_codes);
          const effectiveCats = itemCats.length ? itemCats : ['GEN'];
          const participationType = String(item.participation_type || 'individual');
          const itemStage = String(item.item_type || 'stage');
          const entryKind = participationType.toLowerCase() === 'group' ? 'general_team' : 'participant';

          types.add(participationType);
          stages.add(itemStage);

          const matchesSection =
            !filterSectionLower ||
            (filterSectionLower === 'individual' && entryKind === 'participant') ||
            (filterSectionLower === 'group' && entryKind === 'general_team');

          for (const cat of effectiveCats) {
            cats.add(cat);
            const itemId = String(item.id);
            const assignedCount = regCountMap.get(itemId) ?? 0;
            const intakeKey = `${itemId}::${String(cat).toUpperCase()}::${entryKind}`;
            const intakeOverride = intakeMap[intakeKey];
            const isComplete = intakeOverride !== undefined ? Boolean(intakeOverride) : false;
            const itemTotalResults = resultCountByItem.get(itemId) ?? 0;
            const catNorm = normalizeRpcCat(cat);
            const resultCount =
              effectiveCats.length === 1 || entryKind === 'general_team' || !itemsWithCatResults.has(itemId)
                ? itemTotalResults
                : (resultCountByItemCat.get(`${itemId}::${catNorm}`) ?? 0);
            const hasResult = resultCount > 0;
            const cardObj = {
              item,
              category: cat,
              kind: entryKind,
              is_complete: isComplete,
              has_result: hasResult,
              result_count: resultCount,
              assigned_count: assignedCount,
              over_limit_teams: 0,
            };

            if (!matchesSection) continue;
            sectionCards.push(cardObj);

            if (filterCat && cat.toUpperCase() !== filterCat.toUpperCase() && catNorm !== filterCatNorm) continue;
            if (filterTypeLower && participationType.toLowerCase() !== filterTypeLower) continue;
            if (filterStageNorm && normStageToken(itemStage) !== filterStageNorm) continue;
            if (filterStatusLower === 'result_uploaded' || filterStatusLower === 'result uploaded' || filterStatusLower === 'uploaded') {
              if (!hasResult) continue;
            } else if (filterStatusLower === 'result_pending' || filterStatusLower === 'result pending' || filterStatusLower === 'pending') {
              if (hasResult) continue;
            } else if (filterStatusLower === 'participants_assigned' || filterStatusLower === 'participants assigned' || filterStatusLower === 'assigned') {
              if (assignedCount <= 0) continue;
            } else if (filterStatusLower === 'no_participants_assigned' || filterStatusLower === 'no participants assigned' || filterStatusLower === 'unassigned') {
              if (assignedCount > 0) continue;
            } else if (
              filterStatusLower === 'registration_closed' ||
              filterStatusLower === 'registration closed' ||
              filterStatusLower === 'complete' ||
              filterStatusLower === 'completed'
            ) {
              if (!isComplete) continue;
            } else if (
              filterStatusLower === 'registration_open' ||
              filterStatusLower === 'registration open' ||
              filterStatusLower === 'open' ||
              filterStatusLower === 'incomplete'
            ) {
              if (isComplete) continue;
            }
            const label = `${item.item_name_en || ''} ${item.item_name_ml || ''} ${item.item_code || ''} ${cat}`.toLowerCase();
            if (search && !label.includes(search)) continue;

            filteredCards.push(cardObj);
          }
        }

        const start = (page - 1) * pageSize;
        data = {
          cards: filteredCards.slice(start, start + pageSize),
          total: filteredCards.length,
          section_total: sectionCards.length,
          completed: sectionCards.filter((c) => Boolean(c.is_complete)).length,
          options: {
            type: Array.from(types),
            stage: Array.from(stages),
            category: Array.from(cats),
          },
        };
        break;
      }

      case 'admin_program_detail': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        const itemId = asString(params.p_item_id);
        const category = normalizeFilterSentinel(asString(params.p_category));
        if (!festivalId || !itemId) {
          data = { participants: [], registrations: [], organisation_ids: [] };
          break;
        }
        const festOwner = await db
          .prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
          .bind(festivalId)
          .first<{ tenant_id: string | null }>();
        if (!authUser?.is_superadmin && authUser?.tenant_id && festOwner?.tenant_id && festOwner.tenant_id !== authUser.tenant_id) {
          data = { participants: [], registrations: [], organisation_ids: [] };
          break;
        }
        const effectiveTenantId = festOwner?.tenant_id || tenantId;
        const festCats = await loadFestivalCategoriesForRpc(db, festivalId);
        const catUpper = (category || '').trim().toUpperCase();
        const visibleOrgIds = await getVisibleOrganisationIds(db, effectiveTenantId);

        const [regsRes, partsRes] = await db.batch<Record<string, unknown>>([
          db
            .prepare(`SELECT * FROM registrations WHERE festival_id = ? AND item_id = ?`)
            .bind(festivalId, itemId),
          db
            .prepare(
              `SELECT p.*, o.id AS _org_id, o.name AS _org_name, o.org_type AS _org_type
               FROM participants p
               LEFT JOIN organisations o ON o.id = p.organisation_id
               WHERE p.festival_id = ? AND p.is_terminated = 0
               ORDER BY COALESCE(p.chest_number, 'ZZZ') ASC, p.name ASC`,
            )
            .bind(festivalId),
        ]);

        const includeEligible = Boolean(params.p_include_eligible);
        let participantsRows = (partsRes.results ?? []).map(hydrateParticipantWithOrg);
        if (catUpper && !includeEligible) {
          participantsRows = participantsRows.filter((p) =>
            participantMatchesItemCategories(p.category_code, [catUpper], festCats),
          );
        }

        const combinedOrgIds = Array.from(
          new Set([
            ...visibleOrgIds,
            ...participantsRows
              .map((p) => (typeof p.organisation_id === 'string' ? p.organisation_id.trim() : ''))
              .filter(Boolean),
          ]),
        );

        data = {
          participants: participantsRows,
          registrations: (regsRes.results ?? []).map(hydrateRow),
          organisation_ids: combinedOrgIds,
        };
        break;
      }

      case 'admin_program_comparison_options': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const res = await db
          .prepare(`SELECT id, item_code, COALESCE(item_name_en, item_name_ml) AS item_name, category_codes, participation_type FROM items WHERE festival_id = ? AND is_active = 1`)
          .bind(festivalId)
          .all<Record<string, unknown>>();
        const opts: Record<string, unknown>[] = [];
        for (const r of res.results ?? []) {
          const cats = parseJsonArray<string>(r.category_codes);
          for (const cat of cats.length ? cats : ['GEN']) {
            opts.push({
              item_id: r.id,
              item_code: r.item_code,
              item_name: r.item_name,
              category: cat,
              kind: r.participation_type === 'group' ? 'group' : 'individual',
            });
          }
        }
        data = opts;
        break;
      }

      case 'admin_program_participant_comparison': {
        data = [];
        break;
      }

      // ======================================================================
      // SCHEDULES, VENUES & STAGE MANAGEMENT
      // ======================================================================
      case 'admin_schedule_workflow_overview': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const res = await db
          .prepare(
            `SELECT
               s.id AS schedule_id,
               (SELECT COUNT(*) FROM registrations r WHERE r.item_id = s.item_id AND r.festival_id = s.festival_id AND r.status != 'rejected') AS active_count,
               (SELECT COUNT(*) FROM registrations r WHERE r.item_id = s.item_id AND r.festival_id = s.festival_id AND r.is_verified = 1) AS verified_count,
               (SELECT COUNT(*) FROM registrations r WHERE r.item_id = s.item_id AND r.festival_id = s.festival_id AND r.code_letter IS NOT NULL) AS coded_count,
               (SELECT COUNT(*) FROM registrations r WHERE r.item_id = s.item_id AND r.festival_id = s.festival_id AND r.status = 'rejected') AS rejected_count,
               (SELECT COUNT(*) FROM schedule_judge_assignments sja WHERE sja.schedule_id = s.id AND sja.status = 'active') AS assigned_judges,
               (SELECT COUNT(DISTINCT me.judge_id) FROM mark_entries me WHERE me.schedule_id = s.id AND me.is_final = 1) AS submitted_judges,
               EXISTS (SELECT 1 FROM results res WHERE res.schedule_id = s.id AND res.published = 1) AS has_published_result
             FROM schedules s
             WHERE s.festival_id = ?`,
          )
          .bind(festivalId)
          .all<Record<string, unknown>>();

        data = (res.results ?? []).map((r) => ({
          schedule_id: String(r.schedule_id),
          active_count: Number(r.active_count || 0),
          verified_count: Number(r.verified_count || 0),
          coded_count: Number(r.coded_count || 0),
          rejected_count: Number(r.rejected_count || 0),
          assigned_judges: Number(r.assigned_judges || 0),
          submitted_judges: Number(r.submitted_judges || 0),
          marks_completed: Number(r.assigned_judges || 0) > 0 && Number(r.submitted_judges || 0) >= Number(r.assigned_judges || 0),
          has_manual_result: false,
          has_published_result: Number(r.has_published_result || 0) === 1,
        }));
        break;
      }

      case 'admin_schedule_overview_page': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        if (!festivalId) {
          data = { rows: [], total_count: 0, festival_total_count: 0, as_of: now };
          break;
        }
        const festOwner = await db
          .prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
          .bind(festivalId)
          .first<{ tenant_id: string | null }>();
        if (!authUser?.is_superadmin && authUser?.tenant_id && festOwner?.tenant_id && festOwner.tenant_id !== authUser.tenant_id) {
          data = { rows: [], total_count: 0, festival_total_count: 0, as_of: now };
          break;
        }
        const effectiveTenantId = festOwner?.tenant_id || tenantId;
        const search = asString(params.p_search);
        const venueId = normalizeFilterSentinel(asString(params.p_venue_id));
        const itemId = normalizeFilterSentinel(asString(params.p_item_id));
        const categoryFilter = normalizeFilterSentinel(asString(params.p_category));
        const dateFilter = normalizeFilterSentinel(asString(params.p_date));
        const page = Math.max(1, asNumber(params.p_page, 1));
        const pageSize = Math.max(1, asNumber(params.p_page_size, 25));

        const where: string[] = ['s.festival_id = ?', '(s.tenant_id = ? OR s.tenant_id IS NULL)'];
        const bindings: unknown[] = [festivalId, effectiveTenantId];

        if (venueId) {
          where.push('s.venue_id = ?');
          bindings.push(venueId);
        }
        if (itemId) {
          where.push('s.item_id = ?');
          bindings.push(itemId);
        }
        if (dateFilter) {
          where.push('SUBSTR(s.start_time, 1, 10) = ?');
          bindings.push(dateFilter);
        }
        if (search) {
          where.push('(LOWER(COALESCE(i.item_name_en, \'\')) LIKE LOWER(?) OR LOWER(COALESCE(i.item_name_ml, \'\')) LIKE LOWER(?) OR LOWER(COALESCE(i.item_code, \'\')) LIKE LOWER(?) OR LOWER(COALESCE(v.name, \'\')) LIKE LOWER(?))');
          const pat = `%${search}%`;
          bindings.push(pat, pat, pat, pat);
        }

        const whereSql = `WHERE ${where.join(' AND ')}`;
        if (categoryFilter) {
          const filterCatUpper = categoryFilter.trim().toUpperCase();
          const filterCatNorm = normalizeRpcCat(categoryFilter);
          const [festTotalResult, allRowsRes] = await db.batch<Record<string, unknown>>([
            db.prepare(`SELECT COUNT(*) AS cnt FROM schedules WHERE festival_id = ? AND (tenant_id = ? OR tenant_id IS NULL)`).bind(festivalId, effectiveTenantId),
            db
              .prepare(
                `SELECT s.*, v.name AS venue_name, i.item_code, i.item_name_en, i.item_name_ml, i.category_codes
                 FROM schedules s
                 LEFT JOIN items i ON i.id = s.item_id
                 LEFT JOIN venues v ON v.id = s.venue_id
                 ${whereSql}
                 ORDER BY s.start_time ASC`,
              )
              .bind(...bindings),
          ]);
          const matchedRows = (allRowsRes.results ?? [])
            .map(hydrateRow)
            .filter((row) => {
              const codes = parseJsonArray<string>(row.category_codes)
                .map((c) => String(c || '').trim().toUpperCase())
                .filter(Boolean);
              const effectiveCodes = codes.length > 0 ? codes : ['GEN'];
              return effectiveCodes.some((code) => code === filterCatUpper || normalizeRpcCat(code) === filterCatNorm);
            });
          const festTotalRow = festTotalResult.results[0] as { cnt: number } | undefined;
          const start = (page - 1) * pageSize;
          data = {
            rows: matchedRows.slice(start, start + pageSize),
            total_count: matchedRows.length,
            festival_total_count: Number(festTotalRow?.cnt ?? 0),
            as_of: now,
          };
        } else {
          const [totalResult, festTotalResult, rowsRes] = await db.batch<Record<string, unknown>>([
            db.prepare(`SELECT COUNT(*) AS cnt FROM schedules s LEFT JOIN items i ON i.id = s.item_id LEFT JOIN venues v ON v.id = s.venue_id ${whereSql}`).bind(...bindings),
            db.prepare(`SELECT COUNT(*) AS cnt FROM schedules WHERE festival_id = ? AND (tenant_id = ? OR tenant_id IS NULL)`).bind(festivalId, effectiveTenantId),
            db
              .prepare(
                `SELECT s.*, v.name AS venue_name, i.item_code, i.item_name_en, i.item_name_ml, i.category_codes
                 FROM schedules s
                 LEFT JOIN items i ON i.id = s.item_id
                 LEFT JOIN venues v ON v.id = s.venue_id
                 ${whereSql}
                 ORDER BY s.start_time ASC
                 LIMIT ? OFFSET ?`,
              )
              .bind(...bindings, pageSize, (page - 1) * pageSize),
          ]);
          const totalRow = totalResult.results[0] as { cnt: number } | undefined;
          const festTotalRow = festTotalResult.results[0] as { cnt: number } | undefined;

          data = {
            rows: (rowsRes.results ?? []).map(hydrateRow),
            total_count: Number(totalRow?.cnt ?? 0),
            festival_total_count: Number(festTotalRow?.cnt ?? 0),
            as_of: now,
          };
        }
        break;
      }

      case 'admin_schedule_available_dates': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const res = await db
          .prepare(`SELECT DISTINCT SUBSTR(start_time, 1, 10) AS d FROM schedules WHERE festival_id = ? ORDER BY d ASC`)
          .bind(festivalId)
          .all<{ d: string }>();
        data = (res.results ?? []).map((r) => r.d).filter(Boolean);
        break;
      }

      case 'bulk_create_schedules': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const schedules = parseJsonArray<Record<string, unknown>>(params.p_schedules);
        const fest = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId).first<{ tenant_id: string }>();
        const tenantId = fest?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001';
        const statements: D1PreparedStatement[] = [];
        for (const s of schedules) {
          const itemId = asString(s?.item_id);
          if (!itemId) {
            throw new RpcHttpError(400, 'INVALID_INPUT', 'Each schedule entry requires a valid item_id.');
          }
          const id = generateUuid();
          const statement = db
            .prepare(
              `INSERT INTO schedules (id, tenant_id, festival_id, item_id, venue_id, start_time, end_time, status, expected_judge_count, is_public_visible, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?) RETURNING *`,
            )
            .bind(
              id,
              tenantId,
              festivalId,
              itemId,
              asString(s?.venue_id),
              String(s?.start_time || now),
              String(s?.end_time || now),
              String(s?.status || 'scheduled'),
              asNumber(s?.expected_judge_count, 3),
              now,
              now,
            );
          statements.push(statement);
        }
        const results = statements.length > 0
          ? await db.batch<Record<string, unknown>>(statements)
          : [];
        data = results.flatMap((result) => (result.results ?? []).map(hydrateRow));
        break;
      }

      case 'safe_delete_schedule': {
        const id = asString(params.p_schedule_id);
        await db.prepare(`DELETE FROM schedules WHERE id = ?`).bind(id).run();
        data = { status: 'deleted', schedule_id: id };
        break;
      }

      case 'safe_delete_venue': {
        const id = asString(params.p_venue_id);
        const dep = await db.prepare(`SELECT COUNT(*) AS cnt FROM schedules WHERE venue_id = ?`).bind(id).first<{ cnt: number }>();
        if (Number(dep?.cnt ?? 0) > 0) {
          data = { status: 'blocked', message: 'Venue has dependent schedules. Reassign or remove schedules first.' };
        } else {
          await db.prepare(`DELETE FROM venues WHERE id = ?`).bind(id).run();
          data = { status: 'deleted', venue_id: id };
        }
        break;
      }

      case 'get_schedule_registrations':
      case 'get_stage_management_registrations_scoped':
      case 'get_stage_management_registrations_with_letters': {
        const scheduleId = asString(params.p_schedule_id);
        const sched = await db.prepare(`SELECT festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ festival_id: string; item_id: string }>();
        if (!sched) {
          data = [];
          break;
        }
        const res = await db
          .prepare(
            `SELECT r.*,
                    COALESCE(p.name, o.name, 'Team Entry') AS participant_name,
                    COALESCE(p.chest_number, r.entry_chest_number) AS participant_chest_number,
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
        const hydratedRows: Record<string, unknown>[] = [];
        for (const r of res.results ?? []) {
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
          hydratedRows.push({
            ...h,
            schedule_id: scheduleId,
            entry_kind: Number(r.is_group_registration || 0) === 1 ? 'general_team' : 'participant',
            is_verified: Number(r.is_verified || 0) === 1,
            members,
          });
        }
        data = hydratedRows;
        break;
      }

      case 'get_schedule_readiness': {
        const scheduleId = asString(params.p_schedule_id);
        const sched = await db.prepare(`SELECT * FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<Record<string, unknown>>();
        if (!sched) {
          data = [];
          break;
        }
        const [regResult, codedResult, judgeResult, markResult] = await db.batch<Record<string, unknown>>([
          db.prepare(`SELECT COUNT(*) AS cnt FROM registrations WHERE festival_id = ? AND item_id = ?`).bind(sched.festival_id, sched.item_id),
          db.prepare(`SELECT COUNT(*) AS cnt FROM registrations WHERE festival_id = ? AND item_id = ? AND code_letter IS NOT NULL`).bind(sched.festival_id, sched.item_id),
          db.prepare(`SELECT COUNT(*) AS cnt FROM schedule_judge_assignments WHERE schedule_id = ? AND status = 'active'`).bind(scheduleId),
          db.prepare(`SELECT COUNT(*) AS cnt FROM mark_entries WHERE schedule_id = ? AND is_final = 1`).bind(scheduleId),
        ]);
        const regCnt = regResult.results[0] as { cnt: number } | undefined;
        const codedCnt = codedResult.results[0] as { cnt: number } | undefined;
        const judgeCnt = judgeResult.results[0] as { cnt: number } | undefined;
        const markCnt = markResult.results[0] as { cnt: number } | undefined;
        data = [
          {
            schedule_id: scheduleId,
            registration_count: Number(regCnt?.cnt ?? 0),
            coded_count: Number(codedCnt?.cnt ?? 0),
            assigned_judges: Number(judgeCnt?.cnt ?? 0),
            final_marks_count: Number(markCnt?.cnt ?? 0),
            is_ready: Number(regCnt?.cnt ?? 0) > 0 && Number(judgeCnt?.cnt ?? 0) > 0,
          },
        ];
        break;
      }

      case 'get_stage_management_context': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        if (!festivalId) {
          data = [];
          break;
        }
        const [festRow, venues, schedules] = await db.batch<Record<string, unknown>>([
          db.prepare(`SELECT id, tenant_id, custom_name, level FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId),
          db
            .prepare(`SELECT * FROM venues WHERE festival_id = ? OR (tenant_id = ? AND (festival_id IS NULL OR festival_id = '')) ORDER BY name ASC`)
            .bind(festivalId, tenantId),
          db
            .prepare(`SELECT s.*, i.item_name_en, i.item_name_ml, i.item_code, i.category_codes, v.name AS venue_name FROM schedules s LEFT JOIN items i ON i.id = s.item_id LEFT JOIN venues v ON v.id = s.venue_id WHERE s.festival_id = ? ORDER BY s.start_time ASC`)
            .bind(festivalId),
        ]);
        const fest = festRow.results[0] as { id?: string; tenant_id?: string; custom_name?: string | null; level?: string | null } | undefined;
        const levelStr = fest?.level ? String(fest.level) : null;
        const festivalName =
          (fest?.custom_name && String(fest.custom_name).trim()) ||
          (levelStr ? `${levelStr.charAt(0).toUpperCase()}${levelStr.slice(1)} Festival` : 'Festival');
        data = [
          {
            tenant_id: fest?.tenant_id || tenantId,
            festival_id: festivalId,
            festival_name: festivalName,
            festival_level: levelStr,
            venues: (venues.results ?? []).map(hydrateRow),
            schedules: (schedules.results ?? []).map(hydrateRow),
          },
        ];
        break;
      }

      case 'get_stage_management_venues': {
        const requestedFestivalId = asString(params.p_festival_id);
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          requestedFestivalId,
        );
        const festOwner = festivalId
          ? await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId).first<{ tenant_id: string | null }>()
          : null;
        if (!authUser?.is_superadmin && authUser?.tenant_id && festOwner?.tenant_id && festOwner.tenant_id !== authUser.tenant_id) {
          data = [];
          break;
        }
        const effectiveTenantId = festOwner?.tenant_id || tenantId;
        const res = festivalId
          ? await db
              .prepare(`SELECT * FROM venues WHERE festival_id = ? OR (tenant_id = ? AND (festival_id IS NULL OR festival_id = '')) ORDER BY name ASC`)
              .bind(festivalId, effectiveTenantId)
              .all<Record<string, unknown>>()
          : await db
              .prepare(`SELECT * FROM venues WHERE tenant_id = ? ORDER BY name ASC`)
              .bind(effectiveTenantId)
              .all<Record<string, unknown>>();
        let venueRows = res.results ?? [];
        if (venueRows.length === 0 && effectiveTenantId) {
          const fallbackRes = await db
            .prepare(`SELECT * FROM venues WHERE tenant_id = ? ORDER BY name ASC`)
            .bind(effectiveTenantId)
            .all<Record<string, unknown>>();
          venueRows = fallbackRes.results ?? [];
        }
        data = venueRows.map(hydrateRow);
        break;
      }

      case 'get_stage_management_schedules': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        if (!festivalId) {
          data = [];
          break;
        }
        const festOwner = await db
          .prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
          .bind(festivalId)
          .first<{ tenant_id: string | null }>();
        if (!authUser?.is_superadmin && authUser?.tenant_id && festOwner?.tenant_id && festOwner.tenant_id !== authUser.tenant_id) {
          data = [];
          break;
        }
        const venueId = normalizeFilterSentinel(asString(params.p_venue_id));
        const sql = venueId
          ? `SELECT s.*, i.item_name_en, i.item_name_ml, i.item_code, i.category_codes, v.name AS venue_name FROM schedules s LEFT JOIN items i ON i.id = s.item_id LEFT JOIN venues v ON v.id = s.venue_id WHERE s.festival_id = ? AND s.venue_id = ? ORDER BY s.start_time ASC`
          : `SELECT s.*, i.item_name_en, i.item_name_ml, i.item_code, i.category_codes, v.name AS venue_name FROM schedules s LEFT JOIN items i ON i.id = s.item_id LEFT JOIN venues v ON v.id = s.venue_id WHERE s.festival_id = ? ORDER BY s.start_time ASC`;
        const res = await db
          .prepare(sql)
          .bind(...(venueId ? [festivalId, venueId] : [festivalId]))
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      case 'stage_update_code_letter':
      case 'stage_edit_code_letter': {
        const regId = asString(params.p_registration_id);
        if (!regId) {
          throw new RpcHttpError(400, 'INVALID_INPUT', 'Registration ID is required to update code letter.');
        }
        const letter = asString(params.p_code_letter);
        await db.prepare(`UPDATE registrations SET code_letter = ?, updated_at = ? WHERE id = ?`).bind(letter, now, regId).run();
        data = { ok: true, registration_id: regId, code_letter: letter };
        break;
      }

      case 'stage_draw_code_letters': {
        const scheduleId = asString(params.p_schedule_id);
        const sched = await db.prepare(`SELECT festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ festival_id: string; item_id: string }>();
        if (!sched) {
          data = [];
          break;
        }
        const regs = await db
          .prepare(`SELECT id FROM registrations WHERE festival_id = ? AND item_id = ? AND status != 'rejected'`)
          .bind(sched.festival_id, sched.item_id)
          .all<{ id: string }>();
        const ids = (regs.results ?? []).map((r) => r.id);
        // Fisher-Yates shuffle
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
        data = assigned;
        break;
      }

      case 'stage_set_schedule_status': {
        await db
          .prepare(`UPDATE schedules SET status = ?, updated_at = ? WHERE id = ?`)
          .bind(asString(params.p_status) || 'scheduled', now, asString(params.p_schedule_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'stage_update_schedule_lock': {
        const locked = params.p_locked ? 1 : 0;
        await db
          .prepare(`UPDATE schedules SET is_shuffle_locked = ?, shuffle_locked_at = ?, updated_at = ? WHERE id = ?`)
          .bind(locked, locked ? now : null, now, asString(params.p_schedule_id))
          .run();
        data = { ok: true };
        break;
      }

      // ======================================================================
      // JUDGING, TOKENS, MARKS & RESULTS
      // ======================================================================
      case 'set_schedule_judges': {
        if (!authUser) {
          throw new RpcHttpError(401, 'UNAUTHORIZED', 'Authentication is required to assign judges.');
        }
        const normalizedRole = String(authUser.role ?? '').trim().toLowerCase();
        if (!authUser.is_superadmin && normalizedRole !== 'admin' && normalizedRole !== 'superadmin' && normalizedRole !== 'tenant_admin') {
          throw new RpcHttpError(403, 'FORBIDDEN', 'Administrator access is required to assign judges.');
        }
        const scheduleId = asString(params.p_schedule_id);
        if (!scheduleId) {
          throw new RpcHttpError(400, 'INVALID_INPUT', 'Schedule ID is required.');
        }
        const judgeIds = [...new Set(parseJsonArray<string>(params.p_judge_ids).map((id) => asString(id)).filter((id): id is string => Boolean(id)))];
        const sched = await db.prepare(`SELECT tenant_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ tenant_id: string | null }>();
        if (!sched) {
          throw new RpcHttpError(404, 'NOT_FOUND', 'Schedule was not found.');
        }
        if (!authUser.is_superadmin && authUser.tenant_id && sched.tenant_id && sched.tenant_id !== authUser.tenant_id) {
          throw new RpcHttpError(403, 'FORBIDDEN', 'Cannot assign judges to another tenant schedule.');
        }
        const tenantId = sched.tenant_id || authUser.tenant_id || 'fe-tenant-0001';
        await db.prepare(`UPDATE schedule_judge_assignments SET status = 'removed', removed_at = ? WHERE schedule_id = ?`).bind(now, scheduleId).run();
        for (const judgeId of judgeIds) {
          await db
            .prepare(`INSERT INTO schedule_judge_assignments (id, tenant_id, schedule_id, judge_id, status, assigned_at) VALUES (?, ?, ?, ?, 'active', ?)`)
            .bind(generateUuid(), tenantId, scheduleId, judgeId, now)
            .run();
        }
        data = { ok: true };
        break;
      }

      case 'remove_schedule_judge': {
        await db
          .prepare(`UPDATE schedule_judge_assignments SET status = 'removed', removed_at = ? WHERE schedule_id = ? AND judge_id = ?`)
          .bind(now, asString(params.p_schedule_id), asString(params.p_judge_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'delete_judge_safely': {
        if (!authUser) {
          throw new Error('Authentication required to delete a judge.');
        }
        const judgeId = asString(params.p_judge_id);
        if (!judgeId) throw new Error('Judge ID is required.');
        const existingJudge = await db
          .prepare(`SELECT id, tenant_id, name FROM judges WHERE id = ? LIMIT 1`)
          .bind(judgeId)
          .first<{ id: string; tenant_id: string | null; name: string | null }>();
        if (!existingJudge) {
          data = { ok: true };
          break;
        }
        if (
          !authUser.is_superadmin &&
          authUser.tenant_id &&
          existingJudge.tenant_id &&
          existingJudge.tenant_id !== authUser.tenant_id
        ) {
          throw new Error('Not authorized to delete this judge.');
        }
        const markCountRow = await db
          .prepare(`SELECT COUNT(*) AS cnt FROM mark_entries WHERE judge_id = ?`)
          .bind(judgeId)
          .first<{ cnt: number }>();
        if (Number(markCountRow?.cnt || 0) > 0) {
          throw new Error(
            'This judge has already submitted marks. Remove their marks or keep them archived to preserve scoring history.',
          );
        }
        await db.prepare(`DELETE FROM judge_tokens WHERE judge_id = ?`).bind(judgeId).run();
        await db.prepare(`DELETE FROM schedule_judge_assignments WHERE judge_id = ?`).bind(judgeId).run();
        await db.prepare(`DELETE FROM judges WHERE id = ?`).bind(judgeId).run();
        data = { ok: true, id: judgeId };
        break;
      }

      case 'generate_judge_token': {
        if (!authUser) {
          throw new RpcHttpError(401, 'UNAUTHORIZED', 'Authentication is required to generate judge access codes.');
        }
        const normalizedRole = String(authUser.role ?? '').trim().toLowerCase();
        if (!authUser.is_superadmin && normalizedRole !== 'admin' && normalizedRole !== 'superadmin' && normalizedRole !== 'tenant_admin') {
          throw new RpcHttpError(403, 'FORBIDDEN', 'Administrator access is required to generate judge access codes.');
        }
        const judgeId = asString(params.p_judge_id);
        const scheduleId = asString(params.p_schedule_id);
        if (!judgeId || !scheduleId) {
          throw new RpcHttpError(400, 'INVALID_INPUT', 'Judge ID and Schedule ID are required.');
        }
        const sched = await db.prepare(`SELECT tenant_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ tenant_id: string | null }>();
        if (!sched) {
          throw new RpcHttpError(404, 'NOT_FOUND', 'Schedule was not found.');
        }
        if (!authUser.is_superadmin && authUser.tenant_id && sched.tenant_id && sched.tenant_id !== authUser.tenant_id) {
          throw new RpcHttpError(403, 'FORBIDDEN', 'Cannot generate access codes for another tenant schedule.');
        }
        const tenantId = sched.tenant_id || asString(params.p_tenant_id) || authUser.tenant_id || 'fe-tenant-0001';
        if (params.p_force_refresh) {
          await db
            .prepare(`UPDATE judge_tokens SET is_revoked = 1, status = 'revoked', revoked_at = ? WHERE judge_id = ? AND schedule_id = ? AND is_revoked = 0`)
            .bind(now, judgeId, scheduleId)
            .run();
        }
        const token = `FE${generateRandomHex(2).toUpperCase()}`;
        const tokenHash = await sha256Hex(token);
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const id = generateUuid();

        const inserted = await db
          .prepare(
            `INSERT INTO judge_tokens (id, judge_id, schedule_id, tenant_id, created_by, token, token_hash, expires_at, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?) RETURNING *`,
          )
          .bind(id, judgeId, scheduleId, tenantId, authUser.id || null, token, tokenHash, expiresAt, now)
          .first<Record<string, unknown>>();
        data = inserted ? hydrateRow(inserted) : null;
        break;
      }

      case 'validate_judge_token': {
        const token = (asString(params.p_token) || '').toUpperCase().trim();
        const row = await db
          .prepare(
            `SELECT jt.*, j.name AS judge_name, s.item_id, s.venue_id, s.status AS schedule_status,
                    s.start_time, s.end_time, i.item_name_en, i.item_name_ml, i.item_code,
                    i.item_type, i.participation_type, i.category_codes, v.name AS venue_name
             FROM judge_tokens jt
             JOIN judges j ON j.id = jt.judge_id
             JOIN schedules s ON s.id = jt.schedule_id
             JOIN items i ON i.id = s.item_id
             LEFT JOIN venues v ON v.id = s.venue_id
             WHERE UPPER(jt.token) = ? AND jt.is_revoked = 0 AND jt.status IN ('active', 'approved', 'pending')
             LIMIT 1`,
          )
          .bind(token)
          .first<Record<string, unknown>>();
        if (!row) {
          return c.json({ data: null, error: { code: 'INVALID_TOKEN', message: 'Invalid or expired judge token' } }, 401);
        }
        if (row.expires_at) {
          const expMs = Date.parse(String(row.expires_at));
          const nowMs = Date.parse(now) || Date.now();
          if (Number.isFinite(expMs) && expMs < nowMs) {
            return c.json({ data: null, error: { code: 'TOKEN_EXPIRED', message: 'This judge access code has expired. Please request a new code.' } }, 401);
          }
        }
        const hydrated = hydrateRow(row);
        data = {
          ...hydrated,
          schedules: {
            id: hydrated.schedule_id,
            status: hydrated.schedule_status,
            start_time: hydrated.start_time,
            end_time: hydrated.end_time,
            items: {
              id: hydrated.item_id,
              item_name_en: hydrated.item_name_en,
              item_name_ml: hydrated.item_name_ml,
              item_code: hydrated.item_code,
              item_type: hydrated.item_type || 'stage',
              participation_type: hydrated.participation_type || 'individual',
              category_codes: parseJsonArray<string>(hydrated.category_codes),
            },
            venues: hydrated.venue_name ? { name: hydrated.venue_name } : null,
          },
        };
        break;
      }

      case 'expire_judge_token': {
        data = await handleExpireJudgeToken(db, authUser, params, now);
        break;
      }

      case 'get_judge_registrations': {
        const token = (asString(params.p_token) || '').toUpperCase().trim();
        let scheduleId = asString(params.p_schedule_id);
        let judgeId = asString(params.p_judge_id);
        if (token) {
          const jt = await db
            .prepare(`SELECT schedule_id, judge_id, expires_at FROM judge_tokens WHERE UPPER(token) = ? AND is_revoked = 0 AND status IN ('active', 'approved', 'pending') LIMIT 1`)
            .bind(token)
            .first<{ schedule_id: string; judge_id: string; expires_at: string | null }>();
          if (!jt) {
            throw new RpcHttpError(401, 'INVALID_TOKEN', 'Invalid or revoked judge access code.');
          }
          if (jt.expires_at) {
            const expMs = Date.parse(jt.expires_at);
            const nowMs = Date.parse(now) || Date.now();
            if (Number.isFinite(expMs) && expMs < nowMs) {
              throw new RpcHttpError(401, 'TOKEN_EXPIRED', 'This judge access code has expired.');
            }
          }
          scheduleId = jt.schedule_id;
          judgeId = jt.judge_id;
        }
        if (!scheduleId) {
          data = [];
          break;
        }
        const sched = await db.prepare(`SELECT festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ festival_id: string; item_id: string }>();
        if (!sched) {
          data = [];
          break;
        }
        const res = await db
          .prepare(
            `SELECT r.id, r.tenant_id, r.item_id, r.code_letter, r.status, r.is_group_registration, r.entry_chest_number,
                    p.name AS participant_name, p.photo_url,
                    COALESCE(p.chest_number, r.entry_chest_number) AS chest_number,
                    p.category_code AS category_code,
                    p.category_code AS participant_category_code,
                    i.item_name_en, i.item_name_ml, i.item_code,
                    me.id AS mark_entry_id, me.criteria_scores, me.total_mark, me.is_draft, me.is_final,
                    me.entry_mode_snapshot, me.max_mark_snapshot, me.criteria_snapshot
             FROM registrations r
             JOIN items i ON i.id = r.item_id
             LEFT JOIN participants p ON p.id = COALESCE(r.participant_id, r.group_leader_participant_id)
             LEFT JOIN mark_entries me ON me.registration_id = r.id AND me.schedule_id = ? AND me.judge_id = ?
             WHERE r.festival_id = ? AND r.item_id = ? AND COALESCE(r.status, 'approved') != 'rejected'
             ORDER BY COALESCE(r.code_letter, p.chest_number, r.entry_chest_number, 'ZZZ') ASC`,
          )
          .bind(scheduleId, judgeId, sched.festival_id, sched.item_id)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map((r) => {
          const hydrated = hydrateRow(r);
          return {
            ...hydrated,
            participants: {
              name: r.participant_name ?? null,
              chest_number: r.chest_number ?? null,
              photo_url: r.photo_url ?? null,
              category_code: r.category_code ?? null,
            },
            existing_mark: r.mark_entry_id
              ? {
                  id: r.mark_entry_id,
                  criteria_scores: parseJsonObject(r.criteria_scores),
                  total_mark: Number(r.total_mark ?? 0),
                  is_draft: Number(r.is_draft ?? 1) === 1,
                  is_final: Number(r.is_final ?? 0) === 1,
                  entry_mode_snapshot: r.entry_mode_snapshot || 'criteria',
                  max_mark_snapshot: Number(r.max_mark_snapshot ?? 100),
                  criteria_snapshot: parseJsonArray(r.criteria_snapshot),
                }
              : null,
          };
        });
        break;
      }

      case 'submit_judge_marks': {
        data = await handleSubmitJudgeMarks(db, params, now);
        break;
      }

      case 'upsert_judge_mark': {
        data = await handleUpsertJudgeMark(db, params, now);
        break;
      }

      case 'admin_upsert_mark': {
        data = await handleAdminUpsertMark(db, authUser, params, now);
        break;
      }

      case 'get_judge_submission_summary': {
        const scheduleId = asString(params.p_schedule_id);
        const res = await db
          .prepare(
            `WITH schedule_judges AS (
               SELECT judge_id FROM schedule_judge_assignments WHERE schedule_id = ? AND status = 'active'
               UNION
               SELECT judge_id FROM judge_tokens WHERE schedule_id = ? AND judge_id IS NOT NULL AND COALESCE(is_revoked, 0) = 0
               UNION
               SELECT judge_id FROM mark_entries WHERE schedule_id = ? AND judge_id IS NOT NULL
             )
             SELECT sj.judge_id,
                    COALESCE(j.name, 'Judge') AS judge_name,
                    COUNT(me.id) AS total_entries,
                    SUM(CASE WHEN me.is_final = 1 THEN 1 ELSE 0 END) AS final_entries
             FROM schedule_judges sj
             LEFT JOIN judges j ON j.id = sj.judge_id
             LEFT JOIN mark_entries me ON me.schedule_id = ? AND me.judge_id = sj.judge_id
             GROUP BY sj.judge_id, j.name`,
          )
          .bind(scheduleId, scheduleId, scheduleId, scheduleId)
          .all<Record<string, unknown>>();
        data = res.results ?? [];
        break;
      }

      case 'unlock_judge_marks': {
        if (!authUser) {
          throw new RpcHttpError(401, 'UNAUTHORIZED', 'Authentication is required to unlock judge marks.');
        }
        const normalizedRole = String(authUser.role ?? '').trim().toLowerCase();
        if (!authUser.is_superadmin && normalizedRole !== 'admin' && normalizedRole !== 'superadmin' && normalizedRole !== 'tenant_admin') {
          throw new RpcHttpError(403, 'FORBIDDEN', 'Administrator access is required to unlock judge marks.');
        }
        const scheduleId = asString(params.p_schedule_id);
        const judgeId = asString(params.p_judge_id);
        if (!scheduleId || !judgeId) {
          throw new RpcHttpError(400, 'INVALID_INPUT', 'Schedule ID and Judge ID are required.');
        }
        await db
          .prepare(`UPDATE mark_entries SET is_draft = 1, is_final = 0, updated_at = ? WHERE schedule_id = ? AND judge_id = ?`)
          .bind(now, scheduleId, judgeId)
          .run();
        data = { ok: true };
        break;
      }

      case 'unlock_schedule_marks': {
        if (!authUser) {
          throw new RpcHttpError(401, 'UNAUTHORIZED', 'Authentication is required to unlock schedule marks.');
        }
        const normalizedRole = String(authUser.role ?? '').trim().toLowerCase();
        if (!authUser.is_superadmin && normalizedRole !== 'admin' && normalizedRole !== 'superadmin' && normalizedRole !== 'tenant_admin') {
          throw new RpcHttpError(403, 'FORBIDDEN', 'Administrator access is required to unlock schedule marks.');
        }
        const scheduleId = asString(params.p_schedule_id);
        if (!scheduleId) {
          throw new RpcHttpError(400, 'INVALID_INPUT', 'Schedule ID is required.');
        }
        await db
          .prepare(`UPDATE mark_entries SET is_draft = 1, is_final = 0, updated_at = ? WHERE schedule_id = ?`)
          .bind(now, scheduleId)
          .run();
        const schedInfo = await db
          .prepare(`SELECT tenant_id, festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`)
          .bind(scheduleId)
          .first<{ tenant_id: string; festival_id: string; item_id: string }>();
        if (schedInfo) {
          await db
            .prepare(
              `UPDATE results
               SET published = 0, public_visible = 0, result_status = 'draft', published_at = NULL, updated_at = ?
               WHERE tenant_id = ? AND festival_id = ? AND item_id = ?`,
            )
            .bind(now, schedInfo.tenant_id, schedInfo.festival_id, schedInfo.item_id)
            .run();
          await syncSingleItemResultsToTally(
            db,
            schedInfo.tenant_id,
            schedInfo.festival_id,
            schedInfo.item_id,
            authUser.id,
            now,
          );
          await bumpPublicSnapshotRevision(db, schedInfo.tenant_id, schedInfo.festival_id, now);
        }
        data = { ok: true };
        break;
      }

      case 'publish_results_closing_judge_codes': {
        data = await handlePublishResultsClosingJudgeCodes(db, authUser, params, now);
        break;
      }

      case 'save_scoring_configuration': {
        if (!authUser) {
          return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication is required to save points configuration.' } }, 401);
        }
        const normalizedRole = String(authUser.role ?? '').trim().toLowerCase();
        if (!authUser.is_superadmin && normalizedRole !== 'admin' && normalizedRole !== 'superadmin' && normalizedRole !== 'tenant_admin') {
          return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Administrator access is required to update points configuration.' } }, 403);
        }
        await ensurePointsConfigTables(db);
        const festivalId = asString(params.p_festival_id);
        if (!festivalId) {
          throw new Error('Festival ID is required to save points configuration.');
        }
        const fest = await db
          .prepare(`SELECT id, tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
          .bind(festivalId)
          .first<{ id: string; tenant_id: string }>();
        const existing = await db
          .prepare(`SELECT id, config_version, tenant_id FROM points_config WHERE festival_id = ? ORDER BY config_version DESC LIMIT 1`)
          .bind(festivalId)
          .first<{ id: string; config_version: number; tenant_id: string }>();
        const tenantId = fest?.tenant_id || existing?.tenant_id || authUser.tenant_id || 'fe-tenant-0001';
        if (!authUser.is_superadmin && authUser.tenant_id && tenantId.trim() !== authUser.tenant_id.trim()) {
          return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Cannot modify points configuration for another tenant.' } }, 403);
        }

        const extracted = extractPointsConfigColumns(params.p_config);
        const nextVersion = Math.max(Number(existing?.config_version ?? 0), 0) + 1;
        const changeReason = asString(params.p_reason);
        const id = generateUuid();
        const thresholdsJson = JSON.stringify(extracted.thresholds);
        const configJson = JSON.stringify(extracted.config_json);

        const insertRes = await db
          .prepare(
            `INSERT INTO points_config (id, tenant_id, festival_id, config_version, individual_first, individual_second, individual_third, group_first, group_second, group_third, grade_a_plus, grade_a, grade_b, grade_c, thresholds, config_json, change_reason, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
          )
          .bind(
            id,
            tenantId,
            festivalId,
            nextVersion,
            extracted.individual_first,
            extracted.individual_second,
            extracted.individual_third,
            extracted.group_first,
            extracted.group_second,
            extracted.group_third,
            extracted.grade_a_plus,
            extracted.grade_a,
            extracted.grade_b,
            extracted.grade_c,
            thresholdsJson,
            configJson,
            changeReason,
            now,
            now,
          )
          .all<Record<string, unknown>>();

        const row =
          insertRes.results?.[0] ??
          (await db
            .prepare(`SELECT * FROM points_config WHERE id = ? LIMIT 1`)
            .bind(id)
            .first<Record<string, unknown>>());

        // Record immutable version history snapshot
        try {
          await db
            .prepare(
              `INSERT INTO points_config_versions (id, tenant_id, festival_id, config_version, config_snapshot, change_reason, created_by, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              generateUuid(),
              tenantId,
              festivalId,
              nextVersion,
              configJson,
              changeReason,
              authUser.id ?? null,
              now,
            )
            .run();
        } catch (versionErr) {
          console.warn('Could not insert points_config_versions snapshot:', versionErr);
        }

        data = row ? hydratePointsConfigRow(hydrateRow(row)) : null;
        break;
      }

      case 'delete_scoring_configuration': {
        if (!authUser) {
          return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication is required to delete points configuration.' } }, 401);
        }
        const normalizedRole = String(authUser.role ?? '').trim().toLowerCase();
        if (!authUser.is_superadmin && normalizedRole !== 'admin' && normalizedRole !== 'superadmin' && normalizedRole !== 'tenant_admin') {
          return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Administrator access is required to delete points configuration.' } }, 403);
        }
        await ensurePointsConfigTables(db);
        const festivalId = asString(params.p_festival_id);
        if (!festivalId) {
          throw new Error('Festival ID is required to delete points configuration.');
        }
        const fest = await db
          .prepare(`SELECT id, tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
          .bind(festivalId)
          .first<{ id: string; tenant_id: string }>();
        const existing = await db
          .prepare(`SELECT id, tenant_id FROM points_config WHERE festival_id = ? ORDER BY config_version DESC LIMIT 1`)
          .bind(festivalId)
          .first<{ id: string; tenant_id: string }>();
        const tenantId = fest?.tenant_id || existing?.tenant_id || authUser.tenant_id || '';
        if (!authUser.is_superadmin && authUser.tenant_id && tenantId && tenantId.trim() !== authUser.tenant_id.trim()) {
          return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Cannot delete points configuration for another tenant.' } }, 403);
        }

        await db.prepare(`DELETE FROM points_config WHERE festival_id = ?`).bind(festivalId).run();
        try {
          await db.prepare(`DELETE FROM points_config_versions WHERE festival_id = ?`).bind(festivalId).run();
        } catch (versionErr) {
          console.warn('Could not delete points_config_versions rows:', versionErr);
        }
        data = { deleted: true, festival_id: festivalId };
        break;
      }

      // ======================================================================
      // LEADERBOARD, PUBLIC RESULTS & CANDIDATE/UNIT PROFILES
      // ======================================================================
      case 'get_admin_leaderboard': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        assertAdminLeaderboardAccess(authUser, tenantId);
        data = await computeLeaderboard(db, tenantId, festivalId, false);
        break;
      }

      case 'get_public_leaderboard':
      case 'get_public_leaderboard_scoped': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        data = await computeLeaderboard(db, tenantId, festivalId, true, {
          applySavedSettings: true,
        });
        break;
      }

      case 'get_leaderboard_preview': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        assertAdminLeaderboardAccess(authUser, tenantId);
        const publicOnly = Boolean(params.p_use_public_only);
        const rankingMode = asString(params.p_ranking_mode) ?? 'ALL';
        const itemLimit = params.p_item_limit !== undefined && params.p_item_limit !== null ? Number(params.p_item_limit) : null;
        data = await computeLeaderboard(db, tenantId, festivalId, publicOnly, {
          rankingMode,
          itemLimit,
          applySavedSettings: false,
        });
        break;
      }

      case 'get_public_leaderboard_settings': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        const settings = await loadNormalizedLeaderboardSettings(db, tenantId, festivalId);
        data = [settings];
        break;
      }

      case 'get_admin_published_results':
      case 'get_admin_published_results_with_public_number': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        assertAdminLeaderboardAccess(authUser, tenantId);
        const allRows = await fetchEnrichedFestivalResults(db, tenantId, festivalId, {
          publicOnly: false,
          applyPublicResultLimit: false,
          includePublicOrder: true,
        });
        const paged = applyRpcPagination(allRows, options);
        data = paged.rows;
        count = paged.totalCount;
        break;
      }

      case 'get_public_published_results':
      case 'get_public_published_results_scoped':
      case 'get_public_participant_results_scoped': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        const allRows = await fetchEnrichedFestivalResults(db, tenantId, festivalId, {
          publicOnly: true,
          applyPublicResultLimit: true,
          includePublicOrder: true,
        });
        const paged = applyRpcPagination(allRows, options);
        data = paged.rows;
        count = paged.totalCount;
        break;
      }

      case 'admin_item_results_filtered': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        data = await handleAdminItemResultsFiltered(db, authUser, tenantId, festivalId, params);
        break;
      }

      case 'get_public_schedules_scoped': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        const res = await db
          .prepare(`SELECT * FROM vw_public_schedule WHERE tenant_id = ? AND festival_id = ? ORDER BY start_time ASC`)
          .bind(tenantId, festivalId)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      case 'get_public_candidate_profile': {
        const slug = (asString(params.p_slug) || '').trim();
        if (!slug) {
          data = null;
          break;
        }
        const part = await db
          .prepare(
            `SELECT p.*, o.name AS organisation_name, o.org_type AS organisation_type
             FROM participants p
             LEFT JOIN organisations o ON o.id = p.organisation_id
             WHERE (p.profile_slug = ? OR p.id = ? OR p.chest_number = ?)
               AND COALESCE(p.public_profile_enabled, 1) = 1
               AND COALESCE(p.is_terminated, 0) = 0
             ORDER BY CASE
               WHEN p.profile_slug = ? THEN 0
               WHEN p.id = ? THEN 1
               ELSE 2
             END ASC
             LIMIT 1`,
          )
          .bind(slug, slug, slug, slug, slug)
          .first<Record<string, unknown>>();
        if (!part) {
          data = null;
          break;
        }
        const hydratedPart = hydrateRow(part);
        const partId = String(hydratedPart.id);
        let resolvedSlug =
          typeof hydratedPart.profile_slug === 'string' && hydratedPart.profile_slug.trim()
            ? hydratedPart.profile_slug.trim()
            : '';
        if (!resolvedSlug) {
          const generatedSlug = buildParticipantProfileSlug({
            name: hydratedPart.name,
            chestNumber: hydratedPart.chest_number,
            id: partId,
          });
          try {
            await db
              .prepare(
                `UPDATE participants SET profile_slug = ? WHERE id = ? AND (profile_slug IS NULL OR TRIM(profile_slug) = '')`,
              )
              .bind(generatedSlug, partId)
              .run();
            resolvedSlug = generatedSlug;
          } catch {
            resolvedSlug = partId;
          }
        }

        const partFestivalId = asString(hydratedPart.festival_id);
        const [resultsRes, regsRes, settingsRes] = await db.batch<Record<string, unknown>>([
          db
            .prepare(
              `SELECT DISTINCT r.id AS result_id, r.registration_id, r.rank, r.grade, r.points_awarded, r.published_at,
                      reg.is_group_registration, reg.entry_kind,
                      i.id AS item_id, i.item_code, COALESCE(i.item_name_en, i.item_name_ml) AS item_name,
                      i.item_name_ml, i.item_name_en, i.category_codes, i.participation_type
               FROM results r
               JOIN registrations reg ON reg.id = r.registration_id
               JOIN items i ON i.id = r.item_id
               LEFT JOIN group_members gm ON gm.registration_id = reg.id
               WHERE (reg.participant_id = ? OR reg.group_leader_participant_id = ? OR gm.participant_id = ?)
                 AND r.published = 1 AND r.public_visible = 1
               ORDER BY r.published_at DESC`,
            )
            .bind(partId, partId, partId),
          db
            .prepare(
              `SELECT DISTINCT reg.id AS registration_id, reg.item_id, reg.status, reg.is_group_registration,
                      reg.entry_kind, reg.entry_chest_number, reg.checkin_cancelled,
                      i.item_code, COALESCE(i.item_name_en, i.item_name_ml) AS item_name,
                      i.item_name_en, i.item_name_ml, i.category_codes, i.participation_type
               FROM registrations reg
               JOIN items i ON i.id = reg.item_id
               LEFT JOIN group_members gm ON gm.registration_id = reg.id
               WHERE (reg.participant_id = ? OR reg.group_leader_participant_id = ? OR gm.participant_id = ?)
                 AND reg.status != 'rejected'
               ORDER BY i.item_code ASC`,
            )
            .bind(partId, partId, partId),
          db
            .prepare(
              `SELECT show_candidate_points_grades
               FROM festival_leaderboard_settings
               WHERE festival_id = ?
               LIMIT 1`,
            )
            .bind(partFestivalId || ''),
        ]);

        const rawResults = (resultsRes.results ?? []).map(hydrateRow);
        const rawRegistrations = (regsRes.results ?? []).map(hydrateRow);
        const settingsRow = settingsRes.results?.[0] ? hydrateRow(settingsRes.results[0]) : null;
        const showCandidatePointsGrades =
          settingsRow?.show_candidate_points_grades === undefined
            ? true
            : Boolean(settingsRow.show_candidate_points_grades);
        const showOrgPublic = hydratedPart.show_organisation_public !== false;

        data = {
          show_candidate_points_grades: showCandidatePointsGrades,
          profile: {
            id: partId,
            slug: resolvedSlug,
            name: String(hydratedPart.name || 'Candidate'),
            chest_number: asString(hydratedPart.chest_number),
            photo_url: asString(hydratedPart.photo_url),
            category_code: asString(hydratedPart.category_code),
            bio: String(hydratedPart.profile_bio ?? ''),
            organisation_name: showOrgPublic
              ? asString(hydratedPart.organisation_name) ?? asString(hydratedPart.org_name)
              : null,
            organisation_type: showOrgPublic ? asString(hydratedPart.organisation_type) : null,
          },
          participated_items: rawRegistrations.map((reg) => ({
            registration_id: String(reg.registration_id ?? ''),
            entry_kind: reg.entry_kind === 'general_team' ? 'general_team' : 'participant',
            entry_chest_number: asString(reg.entry_chest_number),
            item_id: asString(reg.item_id),
            item_name: String(reg.item_name ?? reg.item_name_en ?? reg.item_name_ml ?? 'Item'),
            item_name_ml: String(reg.item_name_ml ?? reg.item_name ?? reg.item_name_en ?? 'Item'),
            category_codes: Array.isArray(reg.category_codes) ? reg.category_codes.map(String) : [],
            participation_type: String(reg.participation_type ?? 'individual'),
            status: String(reg.status ?? 'approved'),
            checkin_cancelled: Boolean(reg.checkin_cancelled),
          })),
          published_results: rawResults.map((res) => ({
            result_id: String(res.result_id ?? ''),
            item_id: asString(res.item_id),
            item_name: String(res.item_name ?? res.item_name_en ?? res.item_name_ml ?? 'Item'),
            item_name_ml: String(res.item_name_ml ?? res.item_name ?? res.item_name_en ?? 'Item'),
            is_group: Boolean(res.is_group_registration) || String(res.participation_type ?? '') === 'group',
            entry_kind: res.entry_kind === 'general_team' ? 'general_team' : 'participant',
            category_codes: Array.isArray(res.category_codes) ? res.category_codes.map(String) : [],
            rank: res.rank === null || res.rank === undefined ? null : asNumber(res.rank, 0),
            grade: asString(res.grade),
            points_awarded:
              res.points_awarded === null || res.points_awarded === undefined
                ? null
                : asNumber(res.points_awarded, 0),
            published_at: asString(res.published_at),
          })),
        };
        break;
      }

      case 'search_public_candidate_profiles': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        const q = (asString(params.p_query) || '').trim();
        const pat = `%${q}%`;
        const res = await db
          .prepare(
            `SELECT p.id, p.name, p.chest_number, p.category_code, p.profile_slug, p.photo_url,
                    o.id AS organisation_id, o.name AS organisation_name
             FROM participants p
             LEFT JOIN organisations o ON o.id = p.organisation_id
             WHERE p.tenant_id = ? AND p.festival_id = ? AND p.public_profile_enabled = 1 AND p.is_terminated = 0
               AND (? = '' OR LOWER(p.name) LIKE LOWER(?) OR LOWER(COALESCE(p.chest_number, '')) LIKE LOWER(?) OR LOWER(COALESCE(o.name, '')) LIKE LOWER(?))
             ORDER BY p.name ASC, p.id ASC
             LIMIT 30`,
          )
          .bind(tenantId, festivalId, q, pat, pat, pat)
          .all<Record<string, unknown>>();
        data = {
          items: (res.results ?? []).map(hydrateRow),
          next_cursor: null,
          has_more: false,
        };
        break;
      }

      case 'get_public_unit_profile': {
        const orgId = asString(params.p_organisation_id || params.p_unit_id);
        if (!orgId) {
          data = null;
          break;
        }
        const org = await db
          .prepare(`SELECT * FROM organisations WHERE id = ? AND archived_at IS NULL LIMIT 1`)
          .bind(orgId)
          .first<Record<string, unknown>>();
        if (!org) {
          data = null;
          break;
        }
        const hydratedOrg = hydrateRow(org);
        const orgNameLower = String(hydratedOrg.name ?? '').trim().toLowerCase();

        const [partsRes, regsRes, gmRes, resultsRes] = await db.batch<Record<string, unknown>>([
          db
            .prepare(
              `SELECT id, tenant_id, festival_id, organisation_id, org_name, name, chest_number, category_code, profile_slug, photo_url, gender, status
               FROM participants
               WHERE is_terminated = 0
                 AND (
                   organisation_id = ?
                   OR ((organisation_id IS NULL OR TRIM(organisation_id) = '') AND ? != '' AND LOWER(TRIM(COALESCE(org_name, ''))) = ?)
                 )
               ORDER BY COALESCE(chest_number, 'ZZZ') ASC, name ASC`,
            )
            .bind(orgId, orgNameLower, orgNameLower),
          db
            .prepare(
              `SELECT DISTINCT reg.id, reg.festival_id, reg.item_id, reg.participant_id, reg.group_leader_participant_id,
                      reg.organisation_id, reg.status, reg.is_group_registration, reg.entry_kind, reg.entry_chest_number,
                      i.item_code, i.item_name_en, i.item_name_ml, i.category_codes, i.participation_type
               FROM registrations reg
               LEFT JOIN items i ON i.id = reg.item_id
               LEFT JOIN participants p ON p.id = reg.participant_id
               LEFT JOIN participants gl ON gl.id = reg.group_leader_participant_id
               LEFT JOIN group_members gm ON gm.registration_id = reg.id
               LEFT JOIN participants gmp ON gmp.id = gm.participant_id
               WHERE reg.status != 'rejected'
                 AND (
                   reg.organisation_id = ?
                   OR p.organisation_id = ?
                   OR gl.organisation_id = ?
                   OR gmp.organisation_id = ?
                   OR (
                     ? != '' AND (
                       ((p.organisation_id IS NULL OR TRIM(p.organisation_id) = '') AND LOWER(TRIM(COALESCE(p.org_name, ''))) = ?)
                       OR ((gl.organisation_id IS NULL OR TRIM(gl.organisation_id) = '') AND LOWER(TRIM(COALESCE(gl.org_name, ''))) = ?)
                       OR ((gmp.organisation_id IS NULL OR TRIM(gmp.organisation_id) = '') AND LOWER(TRIM(COALESCE(gmp.org_name, ''))) = ?)
                     )
                   )
                 )`,
            )
            .bind(orgId, orgId, orgId, orgId, orgNameLower, orgNameLower, orgNameLower, orgNameLower),
          db
            .prepare(
              `SELECT DISTINCT gm.registration_id, gm.participant_id
               FROM group_members gm
               JOIN registrations reg ON reg.id = gm.registration_id
               LEFT JOIN participants gmp ON gmp.id = gm.participant_id
               WHERE reg.status != 'rejected'
                 AND (
                   reg.organisation_id = ?
                   OR gmp.organisation_id = ?
                   OR ((gmp.organisation_id IS NULL OR TRIM(gmp.organisation_id) = '') AND ? != '' AND LOWER(TRIM(COALESCE(gmp.org_name, ''))) = ?)
                 )`,
            )
            .bind(orgId, orgId, orgNameLower, orgNameLower),
          db.prepare(`SELECT * FROM vw_public_results WHERE organisation_id = ? ORDER BY published_at DESC`).bind(orgId),
        ]);

        const results = (resultsRes.results ?? []).map(hydrateRow);
        const resultsByRegId = new Map<string, Record<string, unknown>[]>();
        for (const r of results) {
          const rid = String(r.registration_id || '');
          if (!rid) continue;
          const list = resultsByRegId.get(rid) ?? [];
          list.push(r);
          resultsByRegId.set(rid, list);
        }

        const participantLookup = new Map<string, Record<string, unknown>>();
        for (const rawPart of partsRes.results ?? []) {
          const p = hydrateRow(rawPart);
          const pid = String(p.id || '');
          if (pid) participantLookup.set(pid, p);
        }

        const regsByPartId = new Map<string, Record<string, unknown>[]>();
        const groupMemberMap = new Map<string, string[]>();
        for (const gm of gmRes.results ?? []) {
          const rid = String(gm.registration_id || '');
          const pid = String(gm.participant_id || '');
          if (!rid || !pid) continue;
          const list = groupMemberMap.get(rid) ?? [];
          if (!list.includes(pid)) list.push(pid);
          groupMemberMap.set(rid, list);
        }

        const programsMap = new Map<
          string,
          {
            item_id: string;
            item_code: string | null;
            name: string;
            name_ml: string | null;
            participation_type: string;
            category_codes: string[];
            registration_count: number;
            registration_ids: string[];
            participants: Array<{
              id: string;
              name: string;
              chest_number: string;
              category_code: string;
              status: string;
            }>;
            statuses: string[];
          }
        >();

        for (const rawReg of regsRes.results ?? []) {
          const reg = hydrateRow(rawReg);
          const rid = String(reg.id || '');
          const itemId = String(reg.item_id || '');
          const isGroup =
            Boolean(reg.is_group_registration) ||
            reg.entry_kind === 'general_team' ||
            String(reg.participation_type || '').toLowerCase() === 'group';
          const categoryCodes = parseJsonArray<string>(reg.category_codes);
          const regPayload = {
            id: rid,
            item_id: reg.item_id,
            status: reg.status || 'approved',
            is_group_registration: isGroup,
            entry_kind: reg.entry_kind || null,
            entry_chest_number: reg.entry_chest_number || null,
            item: {
              id: reg.item_id,
              item_code: reg.item_code || null,
              item_name_en: reg.item_name_en || reg.item_name_ml || 'Program',
              item_name_ml: reg.item_name_ml || null,
              category_codes: categoryCodes,
              participation_type: isGroup ? 'group' : (reg.participation_type || 'individual'),
            },
            results: resultsByRegId.get(rid) ?? [],
          };
          const linkedPartIds = new Set<string>();
          if (typeof reg.participant_id === 'string' && reg.participant_id) linkedPartIds.add(reg.participant_id);
          if (typeof reg.group_leader_participant_id === 'string' && reg.group_leader_participant_id) {
            linkedPartIds.add(reg.group_leader_participant_id);
          }
          for (const memberPid of groupMemberMap.get(rid) ?? []) {
            linkedPartIds.add(memberPid);
          }
          for (const pid of linkedPartIds) {
            const list = regsByPartId.get(pid) ?? [];
            if (!list.some((existing) => existing.id === rid)) {
              list.push(regPayload);
              regsByPartId.set(pid, list);
            }
          }

          if (itemId) {
            const linkedTeamParticipants = Array.from(linkedPartIds)
              .map((pid) => participantLookup.get(pid))
              .filter(Boolean)
              .map((part) => ({
                id: String(part!.id || ''),
                name: String(part!.name || ''),
                chest_number: part!.chest_number != null ? String(part!.chest_number) : '',
                category_code: part!.category_code != null ? String(part!.category_code) : '',
                status: String(part!.status || 'active'),
              }));
            const statusStr = String(reg.status || 'approved');
            const existingProg = programsMap.get(itemId);
            if (!existingProg) {
              programsMap.set(itemId, {
                item_id: itemId,
                item_code: reg.item_code ? String(reg.item_code) : null,
                name: String(reg.item_name_en || reg.item_name_ml || 'Program'),
                name_ml: reg.item_name_ml ? String(reg.item_name_ml) : null,
                participation_type: isGroup ? 'group' : 'individual',
                category_codes: categoryCodes,
                registration_count: 1,
                registration_ids: rid ? [rid] : [],
                participants: linkedTeamParticipants,
                statuses: [statusStr],
              });
            } else {
              if (rid && !existingProg.registration_ids.includes(rid)) {
                existingProg.registration_ids.push(rid);
                existingProg.registration_count = existingProg.registration_ids.length;
              }
              for (const lp of linkedTeamParticipants) {
                if (!existingProg.participants.some((x) => x.id === lp.id)) {
                  existingProg.participants.push(lp);
                }
              }
              if (!existingProg.statuses.includes(statusStr)) {
                existingProg.statuses.push(statusStr);
              }
            }
          }
        }

        const participants: Record<string, unknown>[] = Array.from(participantLookup.values()).map((p) => {
          const pid = String(p.id || '');
          return {
            ...p,
            registrations: regsByPartId.get(pid) ?? [],
          };
        });

        const programs = Array.from(programsMap.values()).sort((a, b) => {
          const codeA = (a.item_code || '').toLowerCase();
          const codeB = (b.item_code || '').toLowerCase();
          if (codeA && codeB && codeA !== codeB) return codeA.localeCompare(codeB, undefined, { numeric: true });
          return a.name.localeCompare(b.name);
        });

        const firstFestivalId =
          participants.find((p) => typeof p.festival_id === 'string' && p.festival_id)?.festival_id ??
          results.find((r) => typeof r.festival_id === 'string' && r.festival_id)?.festival_id ??
          null;
        const totalPoints = results.reduce((sum, r) => sum + asNumber(r.points_awarded, 0), 0);

        data = {
          id: hydratedOrg.id,
          name: hydratedOrg.name,
          parent_id: hydratedOrg.parent_id ?? null,
          org_type: hydratedOrg.org_type ?? 'unit',
          tenant_id: hydratedOrg.tenant_id ?? null,
          festival_id: firstFestivalId,
          logo_url: hydratedOrg.logo_url ?? null,
          show_competition_points_grades: true,
          organisation: hydratedOrg,
          participants,
          programs,
          results,
          total_points: totalPoints,
        };
        break;
      }

      case 'admin_core_published_item_count': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        assertAdminLeaderboardAccess(authUser, tenantId);
        if (!festivalId) {
          data = 0;
          break;
        }
        const bindings: unknown[] = [festivalId];
        let sql = `SELECT COUNT(DISTINCT r.item_id) AS cnt FROM results r JOIN items i ON i.id = r.item_id WHERE r.festival_id = ? AND r.published = 1`;
        if (tenantId) {
          sql += ` AND r.tenant_id = ?`;
          bindings.push(tenantId);
        }
        const row = await db.prepare(sql).bind(...bindings).first<{ cnt: number }>();
        data = Number(row?.cnt ?? 0);
        break;
      }

      case 'get_public_category_trophy_standings':
      case 'get_admin_category_trophy_standings':
      case 'get_admin_public_category_trophy_standings': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || (fn !== 'get_public_category_trophy_standings' ? authUser?.tenant_id : null),
          asString(params.p_festival_id),
        );
        if (fn !== 'get_public_category_trophy_standings') {
          assertAdminLeaderboardAccess(authUser, tenantId);
        }
        const publicOnly = fn !== 'get_admin_category_trophy_standings';
        data = await computeCategoryTrophyStandings(db, tenantId, festivalId, publicOnly);
        break;
      }

      // ======================================================================
      // TEAM LEADER & SUPERADMIN
      // ======================================================================
      case 'get_team_leader_assignments_for_admin': {
        const { festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        if (!festivalId) {
          data = [];
          break;
        }
        const festOwner = await db
          .prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
          .bind(festivalId)
          .first<{ tenant_id: string | null }>();
        if (!authUser?.is_superadmin && authUser?.tenant_id && festOwner?.tenant_id && festOwner.tenant_id !== authUser.tenant_id) {
          data = [];
          break;
        }
        const res = await db
          .prepare(
            `SELECT tla.*, ft.organisation_id, o.name AS organisation_name,
                    p.full_name, p.team_leader_code, p.email AS profile_email, p.team_leader_email,
                    u.username, u.email AS user_email, u.password_hash
             FROM team_leader_assignments tla
             JOIN festival_teams ft ON ft.id = tla.festival_team_id
             LEFT JOIN organisations o ON o.id = ft.organisation_id
             LEFT JOIN profiles p ON p.id = tla.user_id
             LEFT JOIN users u ON u.id = tla.user_id
             WHERE ft.festival_id = ?
             ORDER BY tla.created_at DESC`,
          )
          .bind(festivalId)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map((raw) => {
          const row = hydrateRow(raw);
          const teamName = row.organisation_name || 'Team';
          const leaderName = row.full_name || row.username || 'Team Leader';
          const leaderEmail = row.team_leader_email || row.user_email || row.profile_email || row.username || null;
          const leaderCode = row.team_leader_code || row.username || null;
          const hasPassword = Boolean(raw.password_hash);
          delete row.password_hash;
          return {
            ...row,
            assignment_id: row.id,
            team_name: teamName,
            organisation_name: teamName,
            leader_name: leaderName,
            full_name: leaderName,
            leader_code: leaderCode,
            team_leader_code: leaderCode,
            leader_email: leaderEmail,
            password_state: hasPassword ? 'active' : 'not_set',
            is_active: String(row.status || 'active').toLowerCase() === 'active',
          };
        });
        break;
      }

      case 'get_team_leader_programs_page': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        const fallback = !ctx ? await resolveDefaultTenantAndFestival(db, authUser?.tenant_id, asString(params.p_festival_id)) : null;
        const festivalId = ctx ? String(ctx.festival_id) : fallback!.festivalId;
        const organisationId = ctx ? String(ctx.organisation_id) : '';
        const festivalTeamId = ctx ? String(ctx.festival_team_id) : '';

        const statements: D1PreparedStatement[] = [
          db.prepare(`SELECT * FROM items WHERE festival_id = ? AND is_active = 1 ORDER BY item_code ASC`).bind(festivalId),
        ];
        if (organisationId) {
          statements.push(
            db.prepare(`SELECT id, category_code, gender FROM participants WHERE organisation_id = ? AND festival_id = ? AND is_terminated = 0`).bind(organisationId, festivalId),
            db.prepare(`SELECT id, item_id, participant_id, group_leader_participant_id FROM registrations WHERE festival_id = ? AND organisation_id = ? AND status != 'rejected'`).bind(festivalId, organisationId),
            db.prepare(`SELECT gm.registration_id, gm.participant_id, r.item_id FROM group_members gm JOIN registrations r ON r.id = gm.registration_id WHERE r.festival_id = ? AND r.organisation_id = ? AND r.status != 'rejected'`).bind(festivalId, organisationId),
          );
        }
        if (festivalTeamId) {
          statements.push(
            db.prepare(`SELECT item_id FROM team_leader_program_completions WHERE festival_team_id = ? AND is_completed = 1`).bind(festivalTeamId),
          );
        }
        const batch = await db.batch<Record<string, unknown>>(statements);
        let resultIndex = 0;
        const itemsRes = batch[resultIndex++];
        const parts = (organisationId
          ? batch[resultIndex++].results
          : []) as { id: string; category_code?: string; gender?: string }[];
        const regs = (organisationId
          ? batch[resultIndex++].results
          : []) as { item_id: string; participant_id: string | null; group_leader_participant_id: string | null }[];
        const gm = (organisationId
          ? batch[resultIndex++].results
          : []) as { participant_id: string; item_id: string }[];
        const comp = (festivalTeamId
          ? batch[resultIndex++].results
          : []) as { item_id: string }[];

        const regCountByItem = new Map<string, number>();
        const assignedByItem = new Map<string, Set<string>>();
        for (const r of regs) {
          regCountByItem.set(r.item_id, (regCountByItem.get(r.item_id) ?? 0) + 1);
          const pid = r.participant_id || r.group_leader_participant_id;
          if (pid) {
            const set = assignedByItem.get(r.item_id) ?? new Set<string>();
            set.add(pid);
            assignedByItem.set(r.item_id, set);
          }
        }
        for (const groupMember of gm) {
          const set = assignedByItem.get(groupMember.item_id) ?? new Set<string>();
          set.add(groupMember.participant_id);
          assignedByItem.set(groupMember.item_id, set);
        }
        const completedSet = new Set(comp.map((completion) => completion.item_id));
        const allCategories = new Set<string>();
        const festCats = await loadFestivalCategoriesForRpc(db, festivalId);

        const allOptions = (itemsRes.results ?? []).map((raw) => {
          const item = hydrateRow(raw);
          const itemId = String(item.id);
          const cats = parseJsonArray<string>(item.category_codes);
          cats.forEach((c) => allCategories.add(String(c)));
          const upperCats = cats.map((c) => String(c).toUpperCase());
          const itemGender = String(item.gender || 'all').toLowerCase();
          const entryKind: 'participant' | 'general_team' = item.participation_type === 'group' ? 'general_team' : 'participant';

          const eligibleParticipantIds = parts
            .filter((p) => {
              const catMatch = participantMatchesItemCategories(p.category_code, upperCats, festCats);
              const gMatch = itemGender === 'all' || !p.gender || String(p.gender).toLowerCase() === itemGender;
              return catMatch && gMatch;
            })
            .map((p) => p.id);

          const teamEntryCount = regCountByItem.get(itemId) ?? 0;
          const assignedParticipantIds = Array.from(assignedByItem.get(itemId) ?? []);
          const maxPerTeam = Number(item.max_participants_per_team || 2);
          const isCompleted =
            completedSet.has(itemId) || (entryKind === 'participant' && teamEntryCount >= maxPerTeam);
          const isEligible = entryKind === 'general_team' ? true : eligibleParticipantIds.length > 0;

          return {
            item_id: itemId,
            item_code: item.item_code ? String(item.item_code) : null,
            item_name_en: item.item_name_en ? String(item.item_name_en) : item.item_name_ml ? String(item.item_name_ml) : null,
            item_name_ml: item.item_name_ml ? String(item.item_name_ml) : null,
            category_codes: cats,
            item_type: item.item_type ? String(item.item_type) : 'stage',
            gender: item.gender ? String(item.gender) : 'all',
            participation_type: item.participation_type ? String(item.participation_type) : 'individual',
            group_min_members: item.group_min_members !== undefined ? Number(item.group_min_members) : 1,
            group_max_members: item.group_max_members !== undefined ? Number(item.group_max_members) : 1,
            entry_kind: entryKind,
            is_assigned: teamEntryCount > 0,
            is_eligible: isEligible,
            team_entry_count: teamEntryCount,
            eligible_participant_ids: eligibleParticipantIds,
            assigned_participant_ids: assignedParticipantIds,
            is_completed: isCompleted,
            assignment_locked: false,
          };
        });

        const eligibleOptions = allOptions.filter((o) => o.is_eligible);
        const visibleOptions =
          eligibleOptions.length > 0 && parts.length > 0
            ? eligibleOptions
            : allOptions;
        const available_count = visibleOptions.length;
        const active_count = visibleOptions.filter((o) => o.is_assigned).length;
        const individual_completed_count = visibleOptions.filter((o) => o.entry_kind === 'participant' && o.is_completed).length;
        const group_entry_count = allOptions
          .filter((o) => o.entry_kind === 'general_team' && o.team_entry_count > 0)
          .reduce((sum, o) => sum + o.team_entry_count, 0);
        const category_codes = allCategories.size > 0 ? Array.from(allCategories) : ['KIDS', 'SUB', 'JR', 'SR', 'HS', 'GEN'];

        const entryKindFilter = normalizeFilterSentinel(asString(params.p_entry_kind));
        const searchFilter = (asString(params.p_search) || '').trim().toLowerCase();
        const catFilter = normalizeFilterSentinel(asString(params.p_category_code));
        const stageFilter = normalizeFilterSentinel(asString(params.p_stage_filter));
        const completionFilter = normalizeFilterSentinel(asString(params.p_completion_filter));
        const sort = asString(params.p_sort) || 'default';

        const filtered = visibleOptions.filter((o) => {
          if (entryKindFilter && o.entry_kind !== entryKindFilter) return false;
          if (searchFilter) {
            const hay = `${o.item_name_en || ''} ${o.item_name_ml || ''} ${o.item_code || ''}`.toLowerCase();
            if (!hay.includes(searchFilter)) return false;
          }
          if (catFilter) {
            const filterCatUpper = catFilter.toUpperCase();
            const filterCatNorm = normalizeRpcCat(catFilter);
            const matchesSelectedCategory = o.category_codes.some((c) => {
              const codeUpper = String(c || '').trim().toUpperCase();
              return codeUpper === filterCatUpper || normalizeRpcCat(codeUpper) === filterCatNorm;
            });
            if (!matchesSelectedCategory) {
              return false;
            }
          }
          if (stageFilter === 'On Stage' || stageFilter === 'stage') {
            const norm = (o.item_type || 'stage').toLowerCase().replace(/[\s_-]/g, '');
            if (norm === 'offstage' || norm === 'nonstage') return false;
          } else if (stageFilter === 'Off Stage' || stageFilter === 'offstage' || stageFilter === 'non-stage' || stageFilter === 'off_stage') {
            const norm = (o.item_type || '').toLowerCase().replace(/[\s_-]/g, '');
            if (norm !== 'offstage' && norm !== 'nonstage') return false;
          }
          if (completionFilter === 'Fully assigned' || completionFilter === 'completed') {
            if (!o.is_completed && !o.is_assigned) return false;
          } else if (completionFilter === 'Not fully assigned' || completionFilter === 'pending') {
            if (o.is_completed) return false;
          }
          return true;
        });

        if (sort === 'name_asc') {
          filtered.sort((a, b) => (a.item_name_en || '').localeCompare(b.item_name_en || ''));
        } else if (sort === 'name_desc') {
          filtered.sort((a, b) => (b.item_name_en || '').localeCompare(a.item_name_en || ''));
        } else if (sort === 'code_asc') {
          filtered.sort((a, b) => (a.item_code || '').localeCompare(b.item_code || ''));
        } else if (sort === 'category_asc') {
          filtered.sort((a, b) => (a.category_codes[0] || '').localeCompare(b.category_codes[0] || ''));
        }

        const page = Math.max(1, asNumber(params.p_page, 1));
        const pageSize = Math.min(100, Math.max(1, asNumber(params.p_page_size, 20)));
        const start = (page - 1) * pageSize;
        const rows = filtered.slice(start, start + pageSize);

        data = {
          rows,
          page,
          page_size: pageSize,
          has_more: page * pageSize < filtered.length,
          has_previous: page > 1,
          available_count,
          active_count,
          individual_completed_count,
          group_entry_count,
          category_codes,
        };
        break;
      }

      case 'super_get_tenant_control_data': {
        await ensureTableSchema(db, 'festival_calendar');
        const tenantId = asString(params.p_tenant_id) || 'fe-tenant-0001';
        const [tenantResult, festivals, visibleOrgs] = await Promise.all([
          db.prepare(`SELECT * FROM tenants WHERE id = ? LIMIT 1`).bind(tenantId).first<Record<string, unknown>>(),
          db.prepare(`SELECT * FROM festival_calendar WHERE tenant_id = ?`).bind(tenantId).all<Record<string, unknown>>(),
          getVisibleOrganisations(db, tenantId),
        ]);
        const tenantHydrated = tenantResult ? hydrateRow(tenantResult) : null;
        if (tenantHydrated) {
          const rootOrg =
            visibleOrgs.find((o) => o.id === tenantHydrated.organisation_id) ||
            visibleOrgs.find((o) => !o.parent_id) ||
            visibleOrgs[0];
          tenantHydrated.organisation_name = rootOrg?.name ?? null;
          if (!tenantHydrated.organisation_id && rootOrg?.id) {
            tenantHydrated.organisation_id = rootOrg.id;
          }
        }
        data = {
          tenant: tenantHydrated,
          settings: await buildTenantFeatureSettings(db, tenantId, false),
          organisations: visibleOrgs.map(hydrateRow),
          festivals: (festivals.results ?? []).map(hydrateRow),
        };
        break;
      }

      case 'archive_child_organisation': {
        if (!authUser || (!authUser.is_superadmin && authUser.role !== 'admin')) {
          throw new Error('Admin access required to archive an organisation');
        }
        const orgId = asString(params.p_org_id);
        if (!orgId) throw new Error('Organisation ID is required');
        const orgRow = await db
          .prepare(`SELECT id, tenant_id FROM organisations WHERE id = ? LIMIT 1`)
          .bind(orgId)
          .first<{ id: string; tenant_id: string | null }>();
        if (!orgRow) throw new Error('Organisation not found');
        if (!authUser.is_superadmin && orgRow.tenant_id && authUser.tenant_id !== orgRow.tenant_id) {
          throw new Error('Cannot archive an organisation from another tenant');
        }
        await db
          .prepare(`UPDATE organisations SET archived_at = ?, updated_at = ? WHERE id = ?`)
          .bind(now, now, orgId)
          .run();
        data = { success: true, ok: true, id: orgId };
        break;
      }

      case 'restore_child_organisation': {
        if (!authUser || (!authUser.is_superadmin && authUser.role !== 'admin')) {
          throw new Error('Admin access required to restore an organisation');
        }
        const orgId = asString(params.p_org_id);
        if (!orgId) throw new Error('Organisation ID is required');
        const orgRow = await db
          .prepare(`SELECT id, tenant_id FROM organisations WHERE id = ? LIMIT 1`)
          .bind(orgId)
          .first<{ id: string; tenant_id: string | null }>();
        if (!orgRow) throw new Error('Organisation not found');
        if (!authUser.is_superadmin && orgRow.tenant_id && authUser.tenant_id !== orgRow.tenant_id) {
          throw new Error('Cannot restore an organisation from another tenant');
        }
        await db
          .prepare(`UPDATE organisations SET archived_at = NULL, updated_at = ? WHERE id = ?`)
          .bind(now, orgId)
          .run();
        data = { success: true, ok: true, id: orgId };
        break;
      }

      case 'delete_archived_organisation': {
        if (!authUser || (!authUser.is_superadmin && authUser.role !== 'admin')) {
          throw new Error('Admin access required to delete an organisation');
        }
        const orgId = asString(params.p_org_id);
        if (!orgId) throw new Error('Organisation ID is required');
        const orgRow = await db
          .prepare(`SELECT id, tenant_id, archived_at FROM organisations WHERE id = ? LIMIT 1`)
          .bind(orgId)
          .first<{ id: string; tenant_id: string | null; archived_at: string | null }>();
        if (!orgRow) throw new Error('Organisation not found');
        if (!authUser.is_superadmin && orgRow.tenant_id && authUser.tenant_id !== orgRow.tenant_id) {
          throw new Error('Cannot delete an organisation from another tenant');
        }
        if (!orgRow.archived_at) {
          throw new Error('Archive the organisation before permanently deleting it');
        }
        const childCount = await db
          .prepare(`SELECT COUNT(*) AS cnt FROM organisations WHERE parent_id = ?`)
          .bind(orgId)
          .first<{ cnt: number }>();
        if (Number(childCount?.cnt ?? 0) > 0) {
          throw new Error('Delete or reassign child organisations before permanently deleting this organisation');
        }
        await db.prepare(`DELETE FROM organisations WHERE id = ?`).bind(orgId).run();
        data = { success: true, ok: true, id: orgId };
        break;
      }

      case 'enable_tenant_access': {
        if (!authUser?.is_superadmin) {
          throw new Error('Super admin access required');
        }
        let targetTenantId = asString(params.p_tenant_id);
        const orgId = asString(params.p_org_id);
        if (!targetTenantId && orgId) {
          const orgRow = await db
            .prepare(`SELECT tenant_id FROM organisations WHERE id = ? LIMIT 1`)
            .bind(orgId)
            .first<{ tenant_id: string | null }>();
          targetTenantId = orgRow?.tenant_id ?? null;
        }
        if (!targetTenantId) throw new Error('Tenant not found for organisation');
        await db
          .prepare(`UPDATE tenants SET access_disabled = 0, access_disabled_reason = NULL, updated_at = ? WHERE id = ?`)
          .bind(now, targetTenantId)
          .run();
        data = { success: true, ok: true, tenant_id: targetTenantId };
        break;
      }

      case 'disable_tenant_access':
      case 'revoke_tenant_access': {
        if (!authUser?.is_superadmin) {
          throw new Error('Super admin access required');
        }
        let targetTenantId = asString(params.p_tenant_id);
        const orgId = asString(params.p_org_id);
        if (!targetTenantId && orgId) {
          const orgRow = await db
            .prepare(`SELECT tenant_id FROM organisations WHERE id = ? LIMIT 1`)
            .bind(orgId)
            .first<{ tenant_id: string | null }>();
          targetTenantId = orgRow?.tenant_id ?? null;
        }
        if (!targetTenantId) throw new Error('Tenant not found for organisation');
        await db
          .prepare(`UPDATE tenants SET access_disabled = 1, access_disabled_reason = ?, updated_at = ? WHERE id = ?`)
          .bind(asString(params.p_reason) || 'Disabled by super admin', now, targetTenantId)
          .run();
        data = { success: true, ok: true, tenant_id: targetTenantId };
        break;
      }

      case 'super_update_tenant_modules': {
        const tenantId = asString(params.p_tenant_id) || 'fe-tenant-0001';
        const current = await buildTenantFeatureSettings(db, tenantId, false);
        const nextRevision = asNumber(current.revision, 1) + 1;
        const nextPayload = {
          revision: nextRevision,
          modules: params.p_modules && typeof params.p_modules === 'object' ? params.p_modules : current.modules,
          sections: params.p_sections && typeof params.p_sections === 'object' ? params.p_sections : current.sections,
        };
        await db
          .prepare(
            `INSERT INTO tenant_feature_settings (tenant_id, settings_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(tenant_id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at`,
          )
          .bind(tenantId, JSON.stringify(nextPayload), now)
          .run();
        await db
          .prepare(`INSERT INTO tenant_audit_logs (id, tenant_id, actor_user_id, action, details, created_at) VALUES (?, ?, ?, 'update_modules', ?, ?)`)
          .bind(generateUuid(), tenantId, authUser?.id || null, JSON.stringify({ table_name: 'tenant_feature_settings', revision: nextRevision }), now)
          .run();
        data = await buildTenantFeatureSettings(db, tenantId, false);
        break;
      }

      case 'get_tenant_criteria_scoring': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const row = await db.prepare(`SELECT criteria_scoring_enabled FROM tenant_feature_settings WHERE tenant_id = ? LIMIT 1`).bind(tenantId).first<{ criteria_scoring_enabled: number }>();
        data = row ? Number(row.criteria_scoring_enabled) === 1 : true;
        break;
      }

      case 'set_tenant_criteria_scoring': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const enabled = params.p_enabled ? 1 : 0;
        await db
          .prepare(`UPDATE tenant_feature_settings SET criteria_scoring_enabled = ?, updated_at = ? WHERE tenant_id = ?`)
          .bind(enabled, now, tenantId)
          .run();
        data = { ok: true };
        break;
      }

      case 'get_tenant_feature_settings': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        data = await buildTenantFeatureSettings(db, tenantId, false);
        break;
      }

      case 'get_public_tenant_feature_settings': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        data = await buildTenantFeatureSettings(db, tenantId, true);
        break;
      }

      // ======================================================================
      // TEAM LEADER PORTAL RPCs
      // ======================================================================
      case 'get_team_leader_context_details': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        data = ctx ? [ctx] : [];
        break;
      }

      case 'get_team_leader_participants': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) {
          data = [];
          break;
        }
        const [fest, festivalCategories, res, regRowsRes] = await Promise.all([
          db
            .prepare(`SELECT custom_name FROM festival_calendar WHERE id = ? LIMIT 1`)
            .bind(ctx.festival_id)
            .first<{ custom_name?: string }>(),
          loadFestivalCategoriesForRpc(db, asString(ctx.festival_id)),
          db
            .prepare(
              `SELECT p.id, p.name, p.category_code, p.gender, p.chest_number, p.status, p.profile_slug
               FROM participants p
               WHERE p.organisation_id = ? AND p.festival_id = ? AND p.is_terminated = 0
               ORDER BY COALESCE(p.chest_number, 'ZZZ') ASC, p.name ASC`,
            )
            .bind(ctx.organisation_id, ctx.festival_id)
            .all<Record<string, unknown>>(),
          db
            .prepare(
              `SELECT r.id, r.participant_id, i.category_codes
               FROM registrations r
               JOIN items i ON i.id = r.item_id
               WHERE r.festival_id = ?
                 AND r.participant_id IS NOT NULL
                 AND COALESCE(i.participation_type, 'individual') != 'group'
                 AND COALESCE(r.status, '') != 'rejected'`,
            )
            .bind(ctx.festival_id)
            .all<{ id: string; participant_id: string; category_codes: unknown }>(),
        ]);
        const generalCatCodes = new Set<string>(
          festivalCategories
            .filter((fc) => fc.is_general === 1 || isRpcGeneralCode(fc.code))
            .map((fc) => normalizeRpcCat(fc.code)),
        );
        const assignedNonGeneralByParticipant = new Map<string, Set<string>>();
        for (const reg of regRowsRes.results ?? []) {
          const pid = String(reg.participant_id || '');
          const regId = String(reg.id || '');
          if (!pid || !regId) continue;
          const itemCats = parseJsonArray<string>(reg.category_codes)
            .map((c) => String(c || '').trim().toUpperCase())
            .filter(Boolean);
          const isGeneralItem =
            itemCats.length > 0 &&
            itemCats.every((code) => isRpcGeneralCode(code) || generalCatCodes.has(normalizeRpcCat(code)));
          if (isGeneralItem) continue;
          const set = assignedNonGeneralByParticipant.get(pid) ?? new Set<string>();
          set.add(regId);
          assignedNonGeneralByParticipant.set(pid, set);
        }
        data = (res.results ?? []).map((row) => {
          const pid = String(row.id || '');
          return {
            id: row.id,
            name: row.name,
            category_code: row.category_code || 'GEN',
            gender: row.gender || null,
            chest_number: row.chest_number || null,
            status: row.status || 'active',
            festival_id: ctx.festival_id,
            organisation_id: ctx.organisation_id,
            profile_slug: row.profile_slug || null,
            assigned_item_count: assignedNonGeneralByParticipant.get(pid)?.size ?? 0,
            max_items_per_participant: 3,
            festival_name: fest?.custom_name || null,
          };
        });
        break;
      }

      case 'get_team_leader_item_limit_status': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) {
          data = [];
          break;
        }
        const res = await db
          .prepare(
            `SELECT i.id AS item_id, i.max_participants_per_team,
                    COUNT(DISTINCT r.id) AS participant_count
             FROM items i
             LEFT JOIN registrations r
               ON r.item_id = i.id
              AND r.festival_id = i.festival_id
              AND r.organisation_id = ?
              AND r.status != 'rejected'
             WHERE i.festival_id = ? AND i.is_active = 1
             GROUP BY i.id, i.max_participants_per_team`,
          )
          .bind(ctx.organisation_id, ctx.festival_id)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map((r) => ({
          item_id: r.item_id,
          participant_count: Number(r.participant_count || 0),
          max_participants_per_team: r.max_participants_per_team !== null && r.max_participants_per_team !== undefined
            ? Number(r.max_participants_per_team)
            : 2,
        }));
        break;
      }

      case 'get_team_leader_participant_export_rows': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) {
          data = [];
          break;
        }
        const res = await db
          .prepare(
            `SELECT p.id AS participant_id, p.name AS participant_name, p.gender,
                    p.category_code, p.chest_number, p.status AS participant_status,
                    p.organisation_id, COALESCE(o.name, '') AS team_name,
                    i.id AS item_id, i.item_code, i.item_name_en, i.item_name_ml,
                    i.category_codes AS item_category_codes, i.participation_type,
                    r.entry_kind, r.id AS registration_id, r.status AS registration_status,
                    r.is_verified, r.is_group_registration
             FROM participants p
             LEFT JOIN organisations o ON o.id = p.organisation_id
             LEFT JOIN group_members gm ON gm.participant_id = p.id
             LEFT JOIN registrations r
               ON r.festival_id = p.festival_id
              AND r.status != 'rejected'
              AND (r.participant_id = p.id OR r.id = gm.registration_id)
             LEFT JOIN items i ON i.id = r.item_id
             WHERE p.organisation_id = ? AND p.festival_id = ? AND p.is_terminated = 0
             ORDER BY COALESCE(p.chest_number, 'ZZZ') ASC, p.name ASC, i.item_code ASC`,
          )
          .bind(ctx.organisation_id, ctx.festival_id)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map((r) => ({
          participant_id: String(r.participant_id),
          participant_name: String(r.participant_name || ''),
          gender: r.gender ? String(r.gender) : null,
          category_code: r.category_code ? String(r.category_code) : null,
          chest_number: r.chest_number ? String(r.chest_number) : null,
          participant_status: r.participant_status ? String(r.participant_status) : 'active',
          organisation_id: String(r.organisation_id || ctx.organisation_id),
          team_name: String(r.team_name || ctx.team_name || ''),
          item_id: r.item_id ? String(r.item_id) : null,
          item_code: r.item_code ? String(r.item_code) : null,
          item_name_en: r.item_name_en ? String(r.item_name_en) : null,
          item_name_ml: r.item_name_ml ? String(r.item_name_ml) : null,
          item_category_codes: r.item_category_codes ? parseJsonArray<string>(r.item_category_codes) : null,
          participation_type: r.participation_type ? String(r.participation_type) : null,
          entry_kind: r.item_id
            ? String(r.entry_kind || (Number(r.is_group_registration || 0) === 1 ? 'general_team' : 'participant'))
            : null,
          registration_id: r.registration_id ? String(r.registration_id) : null,
          registration_status: r.registration_status ? String(r.registration_status) : null,
          is_verified: r.registration_id ? Number(r.is_verified || 0) === 1 : null,
        }));
        break;
      }

      case 'get_team_leader_participant_programs': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) {
          data = [];
          break;
        }
        const participantId = asString(params.p_participant_id);
        const res = await db
          .prepare(
            `SELECT r.id AS registration_id, r.item_id, i.item_code,
                    COALESCE(i.item_name_en, i.item_name_ml) AS item_name_en,
                    i.item_name_ml, i.item_type, i.participation_type, i.category_codes,
                    r.is_group_registration, r.entry_kind, r.status, r.checkin_status, r.entry_chest_number
             FROM registrations r
             JOIN items i ON i.id = r.item_id
             LEFT JOIN group_members gm ON gm.registration_id = r.id
             WHERE r.festival_id = ? AND r.organisation_id = ? AND r.status != 'rejected'
               AND (r.participant_id = ? OR gm.participant_id = ?)
             GROUP BY r.id
             ORDER BY i.item_code ASC`,
          )
          .bind(ctx.festival_id, ctx.organisation_id, participantId, participantId)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map((r) => ({
          ...hydrateRow(r),
          category_codes: parseJsonArray<string>(r.category_codes),
          is_group_registration: Number(r.is_group_registration || 0) === 1,
          entry_kind: Number(r.is_group_registration || 0) === 1 ? 'general_team' : 'participant',
          registration_status: r.status || 'approved',
        }));
        break;
      }

      case 'get_team_leader_eligible_group_member_ids': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        const itemId = asString(params.p_item_id);
        if (!ctx || !itemId) {
          data = [];
          break;
        }
        const festCats = await loadFestivalCategoriesForRpc(db, String(ctx.festival_id));
        const item = await db
          .prepare(`SELECT category_codes, gender FROM items WHERE id = ? LIMIT 1`)
          .bind(itemId)
          .first<{ category_codes?: string; gender?: string }>();
        const cats = parseJsonArray<string>(item?.category_codes).map((c) => c.toUpperCase());
        const itemGender = String(item?.gender || 'all').toLowerCase();
        const parts = await db
          .prepare(`SELECT id, category_code, gender FROM participants WHERE organisation_id = ? AND festival_id = ? AND is_terminated = 0`)
          .bind(ctx.organisation_id, ctx.festival_id)
          .all<{ id: string; category_code?: string; gender?: string }>();
        data = (parts.results ?? [])
          .filter((p) => {
            const catMatch = participantMatchesItemCategories(p.category_code, cats, festCats);
            const gMatch = itemGender === 'all' || !p.gender || String(p.gender).toLowerCase() === itemGender;
            return catMatch && gMatch;
          })
          .map((p) => ({ participant_id: p.id }));
        break;
      }

      case 'get_team_leader_program_group_roster': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        const itemId = asString(params.p_item_id);
        if (!ctx || !itemId) {
          data = [];
          break;
        }
        const regs = await db
          .prepare(
            `SELECT r.id AS registration_id, r.entry_chest_number, r.group_leader_participant_id
             FROM registrations r
             WHERE r.festival_id = ? AND r.organisation_id = ? AND r.item_id = ? AND r.status != 'rejected'
             ORDER BY r.created_at ASC`,
          )
          .bind(ctx.festival_id, ctx.organisation_id, itemId)
          .all<{ registration_id: string; entry_chest_number: string | null; group_leader_participant_id: string | null }>();
        const flatRows: Record<string, unknown>[] = [];
        for (const r of regs.results ?? []) {
          const members = await db
            .prepare(
              `SELECT p.id AS participant_id, p.name AS participant_name, p.chest_number AS participant_chest_number
               FROM group_members gm
               JOIN participants p ON p.id = gm.participant_id
               WHERE gm.registration_id = ?
               ORDER BY gm.created_at ASC, p.name ASC`,
            )
            .bind(r.registration_id)
            .all<{ participant_id: string; participant_name: string; participant_chest_number: string | null }>();
          (members.results ?? []).forEach((m, idx) => {
            flatRows.push({
              registration_id: r.registration_id,
              entry_chest_number: r.entry_chest_number || null,
              participant_id: m.participant_id,
              participant_name: m.participant_name,
              participant_chest_number: m.participant_chest_number || null,
              member_order: idx + 1,
              is_leader: r.group_leader_participant_id ? r.group_leader_participant_id === m.participant_id : idx === 0,
            });
          });
        }
        data = flatRows;
        break;
      }

      case 'get_team_leader_program_individual_roster': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        const itemId = asString(params.p_item_id);
        if (!ctx || !itemId) {
          data = [];
          break;
        }
        const regs = await db
          .prepare(
            `SELECT r.id AS registration_id, r.participant_id, r.status AS registration_status,
                    p.name AS participant_name, p.chest_number AS participant_chest_number,
                    p.category_code AS participant_category_code
             FROM registrations r
             JOIN participants p ON p.id = r.participant_id
             WHERE r.festival_id = ? AND r.organisation_id = ? AND r.item_id = ? AND r.status != 'rejected'
             ORDER BY p.name ASC`,
          )
          .bind(ctx.festival_id, ctx.organisation_id, itemId)
          .all<Record<string, unknown>>();
        data = regs.results ?? [];
        break;
      }

      case 'team_leader_assign_program': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) throw new Error('Team leader context not found');
        const participantId = asString(params.p_participant_id);
        const itemId = asString(params.p_item_id);
        if (!participantId || !itemId) throw new Error('Participant and program are required');
        const existing = await db
          .prepare(
            `SELECT id, status FROM registrations
             WHERE festival_id = ? AND item_id = ? AND participant_id = ? AND status != 'rejected'
             LIMIT 1`,
          )
          .bind(ctx.festival_id, itemId, participantId)
          .first<{ id: string; status: string }>();
        if (existing) {
          data = { registration_id: existing.id, status: existing.status };
          break;
        }
        const regId = generateUuid();
        await db
          .prepare(
            `INSERT INTO registrations (id, tenant_id, festival_id, item_id, participant_id, organisation_id, status, is_group_registration, entry_kind, checkin_status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'approved', 0, 'participant', 'pending', ?, ?)`,
          )
          .bind(regId, ctx.parent_tenant_id, ctx.festival_id, itemId, participantId, ctx.organisation_id, now, now)
          .run();
        data = { registration_id: regId, status: 'approved' };
        break;
      }

      case 'team_leader_assign_program_participants': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) throw new Error('Team leader context not found');
        const itemId = asString(params.p_item_id);
        const participantIds = parseJsonArray<string>(params.p_participant_ids);
        if (!itemId) throw new Error('Program is required');
        const existingRegs = await db
          .prepare(`SELECT id, participant_id FROM registrations WHERE festival_id = ? AND organisation_id = ? AND item_id = ? AND is_group_registration = 0`)
          .bind(ctx.festival_id, ctx.organisation_id, itemId)
          .all<{ id: string; participant_id: string }>();
        const existingMap = new Map((existingRegs.results ?? []).map((r) => [r.participant_id, r.id]));
        const nextSet = new Set(participantIds);
        for (const [pid, regId] of existingMap.entries()) {
          if (!nextSet.has(pid)) {
            await db.prepare(`DELETE FROM registrations WHERE id = ?`).bind(regId).run();
          }
        }
        for (const pid of participantIds) {
          if (!existingMap.has(pid)) {
            await db
              .prepare(
                `INSERT INTO registrations (id, tenant_id, festival_id, item_id, participant_id, organisation_id, status, is_group_registration, entry_kind, checkin_status, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, 'approved', 0, 'participant', 'pending', ?, ?)`,
              )
              .bind(generateUuid(), ctx.parent_tenant_id, ctx.festival_id, itemId, pid, ctx.organisation_id, now, now)
              .run();
          }
        }
        data = {
          item_id: itemId,
          assigned_participant_ids: participantIds,
          assigned_count: participantIds.length,
          status: 'assigned',
        };
        break;
      }

      case 'team_leader_create_general_entry': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) throw new Error('Team leader context not found');
        const itemId = asString(params.p_item_id);
        const participantIds = parseJsonArray<string>(params.p_participant_ids);
        if (!itemId) throw new Error('Program is required');
        const countRow = await db
          .prepare(`SELECT COUNT(*) AS cnt FROM registrations WHERE festival_id = ? AND item_id = ?`)
          .bind(ctx.festival_id, itemId)
          .first<{ cnt: number }>();
        const entryChestNumber = `G${String(Number(countRow?.cnt ?? 0) + 1).padStart(2, '0')}`;
        const regId = generateUuid();
        await db
          .prepare(
            `INSERT INTO registrations (id, tenant_id, festival_id, item_id, group_leader_participant_id, organisation_id, status, is_group_registration, entry_kind, entry_chest_number, checkin_status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'approved', 1, 'general_team', ?, 'pending', ?, ?)`,
          )
          .bind(
            regId,
            ctx.parent_tenant_id,
            ctx.festival_id,
            itemId,
            participantIds[0] || null,
            ctx.organisation_id,
            entryChestNumber,
            now,
            now,
          )
          .run();
        for (const pid of participantIds) {
          await db
            .prepare(`INSERT INTO group_members (id, registration_id, participant_id, created_at) VALUES (?, ?, ?, ?)`)
            .bind(generateUuid(), regId, pid, now)
            .run();
        }
        data = {
          registration_id: regId,
          entry_chest_number: entryChestNumber,
          member_count: participantIds.length,
        };
        break;
      }

      case 'team_leader_mark_program_completed': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) throw new Error('Team leader context not found');
        const itemId = asString(params.p_item_id);
        if (!itemId) throw new Error('Program is required');
        const item = await db.prepare(`SELECT category_codes FROM items WHERE id = ? LIMIT 1`).bind(itemId).first<{ category_codes?: string }>();
        const cat = parseJsonArray<string>(item?.category_codes)[0] || 'GEN';
        await db
          .prepare(`DELETE FROM team_leader_program_completions WHERE festival_team_id = ? AND item_id = ?`)
          .bind(ctx.festival_team_id, itemId)
          .run();
        await db
          .prepare(
            `INSERT INTO team_leader_program_completions (id, festival_team_id, festival_id, item_id, category_code, is_completed, completed_by, completed_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
          )
          .bind(generateUuid(), ctx.festival_team_id, ctx.festival_id, itemId, cat, authUser?.id || null, now)
          .run();
        const cntRow = await db
          .prepare(`SELECT COUNT(*) AS cnt FROM registrations WHERE festival_id = ? AND organisation_id = ? AND item_id = ? AND status != 'rejected'`)
          .bind(ctx.festival_id, ctx.organisation_id, itemId)
          .first<{ cnt: number }>();
        data = {
          item_id: itemId,
          participant_count: Number(cntRow?.cnt ?? 0),
          completed_at: now,
          status: 'completed',
        };
        break;
      }

      case 'get_team_leader_schedule': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) {
          data = [];
          break;
        }
        const res = await db
          .prepare(
            `SELECT s.id AS schedule_id, s.item_id, s.start_time, s.end_time, s.status AS event_status,
                    COALESCE(i.item_name_en, i.item_name_ml) AS item_name,
                    i.item_code, i.category_codes, v.name AS venue_name,
                    (SELECT COUNT(DISTINCT r.id) FROM registrations r WHERE r.festival_id = s.festival_id AND r.item_id = s.item_id AND r.organisation_id = ? AND r.status != 'rejected') AS participant_count,
                    (SELECT COUNT(DISTINCT att.participant_id) FROM attendance att JOIN participants p2 ON p2.id = att.participant_id WHERE att.schedule_id = s.id AND att.status = 'present' AND p2.organisation_id = ?) AS checked_in_count
             FROM schedules s
             JOIN items i ON i.id = s.item_id
             LEFT JOIN venues v ON v.id = s.venue_id
             WHERE s.festival_id = ?
             ORDER BY s.start_time ASC`,
          )
          .bind(ctx.organisation_id, ctx.organisation_id, ctx.festival_id)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map((r) => ({
          schedule_id: String(r.schedule_id),
          item_id: String(r.item_id),
          item_code: r.item_code ? String(r.item_code) : null,
          item_name: r.item_name ? String(r.item_name) : null,
          category_codes: parseJsonArray<string>(r.category_codes),
          venue_name: r.venue_name ? String(r.venue_name) : null,
          start_time: r.start_time ? String(r.start_time) : null,
          end_time: r.end_time ? String(r.end_time) : null,
          event_status: r.event_status ? String(r.event_status) : 'scheduled',
          participant_count: Number(r.participant_count || 0),
          checked_in_count: Number(r.checked_in_count || 0),
        }));
        break;
      }

      case 'get_team_leader_schedule_participants': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        const scheduleId = asString(params.p_schedule_id);
        if (!ctx || !scheduleId) throw new Error('Schedule not found');
        const sched = await db
          .prepare(`SELECT id, item_id, festival_id FROM schedules WHERE id = ? LIMIT 1`)
          .bind(scheduleId)
          .first<{ id: string; item_id: string; festival_id: string }>();
        if (!sched) throw new Error('Schedule not found');
        const regs = await db
          .prepare(
            `SELECT r.id AS registration_id, r.status AS registration_status, r.checkin_status, r.is_group_registration,
                    r.entry_kind, r.is_verified, r.entry_chest_number,
                    p.id AS participant_id, COALESCE(p.name, o.name, 'Team Entry') AS participant_name,
                    p.gender, p.status AS participant_status,
                    COALESCE(p.chest_number, r.entry_chest_number) AS chest_number,
                    p.category_code, o.name AS team_name,
                    i.item_code, i.item_name_en, i.item_name_ml, i.category_codes AS item_category_codes, i.participation_type,
                    att.status AS attendance_status, att.checkin_time
             FROM registrations r
             JOIN items i ON i.id = r.item_id
             LEFT JOIN participants p ON p.id = COALESCE(r.participant_id, r.group_leader_participant_id)
             LEFT JOIN organisations o ON o.id = r.organisation_id
             LEFT JOIN attendance att ON att.schedule_id = ? AND att.participant_id = p.id
             WHERE r.festival_id = ? AND r.item_id = ? AND r.organisation_id = ? AND r.status != 'rejected'
             ORDER BY COALESCE(p.chest_number, r.entry_chest_number, 'ZZZ') ASC, participant_name ASC`,
          )
          .bind(scheduleId, sched.festival_id, sched.item_id, ctx.organisation_id)
          .all<Record<string, unknown>>();
        const participantsList = (regs.results ?? []).map((r) => {
          const checkedIn = r.attendance_status === 'present' || r.checkin_status === 'checked_in';
          return {
            participant_id: String(r.participant_id || r.registration_id),
            participant_name: String(r.participant_name || 'Team Entry'),
            name: String(r.participant_name || 'Team Entry'),
            gender: r.gender ? String(r.gender) : null,
            category_code: r.category_code ? String(r.category_code) : null,
            chest_number: r.chest_number ? String(r.chest_number) : null,
            participant_status: r.participant_status ? String(r.participant_status) : 'active',
            organisation_id: String(ctx.organisation_id),
            team_name: String(r.team_name || ctx.team_name || ''),
            item_id: sched.item_id,
            item_code: r.item_code ? String(r.item_code) : null,
            item_name_en: r.item_name_en ? String(r.item_name_en) : null,
            item_name_ml: r.item_name_ml ? String(r.item_name_ml) : null,
            item_category_codes: parseJsonArray<string>(r.item_category_codes),
            participation_type: r.participation_type ? String(r.participation_type) : 'individual',
            entry_kind: String(r.entry_kind || (Number(r.is_group_registration || 0) === 1 ? 'general_team' : 'participant')),
            registration_id: String(r.registration_id),
            registration_status: String(r.registration_status || 'approved'),
            is_verified: Number(r.is_verified || 0) === 1,
            checked_in: checkedIn,
            checkin_status: checkedIn ? 'checked_in' : String(r.checkin_status || 'pending'),
            checkin_time: r.checkin_time || null,
          };
        });
        const allCheckedIn = participantsList.length > 0 && participantsList.every((p) => p.checked_in);
        data = {
          schedule_id: scheduleId,
          item_id: sched.item_id,
          checkin_complete: allCheckedIn,
          participants: participantsList,
        };
        break;
      }

      case 'get_team_leader_published_results': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) {
          data = [];
          break;
        }
        const results = (await fetchPublishedResults(db, String(ctx.parent_tenant_id), String(ctx.festival_id), true)) as Record<string, unknown>[];
        data = results.map((r) => ({
          ...r,
          is_my_team: r.organisation_id === ctx.organisation_id,
        }));
        break;
      }

      case 'get_team_leader_standings': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) {
          data = [];
          break;
        }
        const rows = (await computeLeaderboard(db, String(ctx.parent_tenant_id), String(ctx.festival_id), true)) as Record<string, unknown>[];
        data = rows.map((r, idx) => ({
          rank: idx + 1,
          organisation_id: String(r.organisation_id || ''),
          team_name: String(r.organisation_name || 'Team'),
          total_points: Number(r.total_points || 0),
          is_own_team: r.organisation_id === ctx.organisation_id,
        }));
        break;
      }

      case 'get_team_leader_announcements': {
        const ctx = await resolveTeamLeaderContext(db, authUser);
        if (!ctx) {
          data = [];
          break;
        }
        const res = await db
          .prepare(
            `SELECT id, title, body, body AS message, category, category AS type, is_read, created_at
             FROM notifications
             WHERE tenant_id = ? AND (user_id IS NULL OR user_id = ?)
             ORDER BY created_at DESC LIMIT 50`,
          )
          .bind(ctx.parent_tenant_id, authUser?.id || '')
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      // ======================================================================
      // JUDGE LOGIN & SCORING CONTEXT RPCs
      // ======================================================================
      case 'request_judge_login': {
        const token = (asString(params.p_token) || '').toUpperCase().trim();
        const deviceId = asString(params.p_device_id);
        const deviceInfo = params.p_device_info ? JSON.stringify(params.p_device_info) : '{}';
        const row = await db
          .prepare(`SELECT * FROM judge_tokens WHERE UPPER(token) = ? AND is_revoked = 0 LIMIT 1`)
          .bind(token)
          .first<Record<string, unknown>>();
        if (!row) throw new Error('Invalid or expired passkey.');
        const currentStatus = String(row.status || 'active');
        if (currentStatus === 'rejected' || currentStatus === 'expired' || currentStatus === 'closed') {
          throw new Error('This judge passkey is no longer active.');
        }
        const resolvedStatus = currentStatus === 'active' || currentStatus === 'approved' ? 'approved' : currentStatus;
        await db
          .prepare(`UPDATE judge_tokens SET status = ?, device_id = COALESCE(?, device_id), device_info = ?, is_used = 1, used_at = COALESCE(used_at, ?) WHERE id = ?`)
          .bind(resolvedStatus, deviceId || null, deviceInfo, now, row.id)
          .run();
        data = {
          ...hydrateRow(row),
          status: resolvedStatus,
          device_id: deviceId || row.device_id || null,
        };
        break;
      }

      case 'get_judge_login_status': {
        const token = (asString(params.p_token) || '').toUpperCase().trim();
        const row = await db
          .prepare(`SELECT status, is_revoked FROM judge_tokens WHERE UPPER(token) = ? LIMIT 1`)
          .bind(token)
          .first<{ status?: string; is_revoked?: number }>();
        if (!row || Number(row.is_revoked || 0) === 1) {
          data = 'rejected';
        } else {
          data = row.status === 'active' ? 'approved' : String(row.status || 'approved');
        }
        break;
      }

      case 'approve_judge_login': {
        await db
          .prepare(`UPDATE judge_tokens SET status = 'approved' WHERE id = ?`)
          .bind(asString(params.p_token_id))
          .run();
        data = { ok: true, status: 'approved' };
        break;
      }

      case 'reject_judge_login': {
        await db
          .prepare(`UPDATE judge_tokens SET status = 'rejected', is_revoked = 1, revoked_at = ? WHERE id = ?`)
          .bind(now, asString(params.p_token_id))
          .run();
        data = { ok: true, status: 'rejected' };
        break;
      }

      case 'get_judge_scoring_context': {
        const jt = await resolveValidJudgeToken(db, asString(params.p_token), now);
        const pc = await db
          .prepare(
            `SELECT thresholds, config_json FROM points_config
             WHERE festival_id = ?
             ORDER BY config_version DESC LIMIT 1`,
          )
          .bind(jt.festival_id)
          .first<{ thresholds?: string; config_json?: string }>();
        const parsedThresh = parseJsonObject(pc?.thresholds);
        const parsedCfg = parseJsonObject(pc?.config_json);
        const cfgGt = parseJsonObject(parsedCfg.grade_thresholds);
        data = {
          token: jt.token,
          token_id: jt.id,
          schedule_id: jt.schedule_id,
          festival_id: jt.festival_id,
          item_id: jt.item_id,
          judge_id: jt.judge_id,
          tenant_id: jt.tenant_id,
          grade_thresholds: {
            a_plus: Number(cfgGt.a_plus ?? parsedThresh.a_plus ?? parsedThresh['A+'] ?? 80),
            a: Number(cfgGt.a ?? parsedThresh.a ?? parsedThresh['A'] ?? 70),
            b: Number(cfgGt.b ?? parsedThresh.b ?? parsedThresh['B'] ?? 60),
            c: Number(cfgGt.c ?? parsedThresh.c ?? parsedThresh['C'] ?? 50),
          },
        };
        break;
      }

      // ======================================================================
      // ADMIN PORTALS, CHEST NUMBERS & SCHEDULE CONFLICT CHECKING
      // ======================================================================
      case 'admin_festival_readonly_portal': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const rotate = Boolean(params.p_rotate);
        const existing = await db
          .prepare(`SELECT id, key_value FROM system_api_keys WHERE provider = 'festival_readonly_portal' AND tenant_id = ? AND key_name = ? AND is_active = 1 LIMIT 1`)
          .bind(tenantId, festivalId)
          .first<{ id: string; key_value: string }>();
        if (existing && !rotate) {
          const parsed = parseJsonObject(existing.key_value);
          if (parsed.link_id && parsed.pin) {
            data = { link_id: String(parsed.link_id), pin: String(parsed.pin) };
            break;
          }
        }
        const linkId = `fv_${generateRandomHex(5).toLowerCase()}`;
        const pin = String(1000 + Math.floor(Math.random() * 9000));
        const valJson = JSON.stringify({ link_id: linkId, pin, festival_id: festivalId, tenant_id: tenantId, failed_attempts: 0 });
        if (existing) {
          await db.prepare(`UPDATE system_api_keys SET key_value = ? WHERE id = ?`).bind(valJson, existing.id).run();
        } else {
          await db
            .prepare(`INSERT INTO system_api_keys (id, tenant_id, provider, key_name, key_value, is_active, created_at) VALUES (?, ?, 'festival_readonly_portal', ?, ?, 1, ?)`)
            .bind(generateUuid(), tenantId, festivalId, valJson, now)
            .run();
        }
        data = { link_id: linkId, pin };
        break;
      }

      case 'festival_readonly_data':
      case 'festival_readonly_programs_page':
      case 'festival_readonly_program_detail': {
        const linkId = asString(params.p_link_id);
        const pin = asString(params.p_pin);
        const portalRows = await db
          .prepare(`SELECT id, tenant_id, key_name, key_value FROM system_api_keys WHERE provider = 'festival_readonly_portal' AND is_active = 1`)
          .all<{ id: string; tenant_id: string; key_name: string; key_value: string }>();
        let matched: { tenant_id: string; festival_id: string } | null = null;
        for (const r of portalRows.results ?? []) {
          const parsed = parseJsonObject(r.key_value);
          if (String(parsed.link_id || '') === linkId && String(parsed.pin || '') === pin) {
            matched = { tenant_id: r.tenant_id, festival_id: r.key_name || String(parsed.festival_id || '') };
            break;
          }
        }
        if (!matched) {
          data = { status: 'denied', rows: [] };
          break;
        }
        if (fn === 'festival_readonly_programs_page') {
          const search = (asString(params.p_search) || '').toLowerCase();
          const page = Math.max(1, asNumber(params.p_page, 1));
          const pageSize = 24;
          const itemsRes = await db
            .prepare(`SELECT * FROM items WHERE festival_id = ? AND is_active = 1 ORDER BY item_code ASC`)
            .bind(matched.festival_id)
            .all<Record<string, unknown>>();
          const filtered = (itemsRes.results ?? [])
            .map((it): Record<string, unknown> => hydrateRow(it))
            .filter((it) => !search || String(it.item_name_en || '').toLowerCase().includes(search) || String(it.item_code || '').toLowerCase().includes(search));
          const cards = filtered.slice((page - 1) * pageSize, page * pageSize).map((it) => ({
            item: { ...it, category_codes: parseJsonArray<string>(it.category_codes) },
            category: parseJsonArray<string>(it.category_codes)[0] || 'GEN',
            kind: it.participation_type === 'group' ? 'general_team' : 'participant',
            is_complete: false,
            assigned_count: 0,
            over_limit_teams: 0,
          }));
          data = { status: 'ok', page: { cards, total: filtered.length, section_total: filtered.length, completed: 0, options: { type: ['individual', 'group'], stage: ['stage', 'non-stage'], category: [] } } };
          break;
        }
        if (fn === 'festival_readonly_program_detail') {
          const itemId = asString(params.p_item_id);
          const regs = await db
            .prepare(
              `SELECT r.id, COALESCE(p.name, o.name, 'Team Entry') AS name, p.chest_number, r.entry_chest_number, r.status, o.name AS team, p.category_code
               FROM registrations r
               LEFT JOIN participants p ON p.id = COALESCE(r.participant_id, r.group_leader_participant_id)
               LEFT JOIN organisations o ON o.id = r.organisation_id
               WHERE r.festival_id = ? AND r.item_id = ? AND r.status != 'rejected'
               ORDER BY p.chest_number ASC`,
            )
            .bind(matched.festival_id, itemId)
            .all<Record<string, unknown>>();
          data = { status: 'ok', rows: regs.results ?? [] };
          break;
        }
        const view = asString(params.p_view) || 'participants';
        const search = (asString(params.p_search) || '').toLowerCase();
        const targetId = asString(params.p_id);
        if (view === 'participant' && targetId) {
          const regs = await db
            .prepare(
              `SELECT r.id, COALESCE(i.item_name_en, i.item_name_ml) AS name, i.item_code, i.item_type, i.participation_type, r.status, p.chest_number
               FROM registrations r
               JOIN items i ON i.id = r.item_id
               LEFT JOIN participants p ON p.id = r.participant_id
               WHERE r.festival_id = ? AND r.participant_id = ? AND r.status != 'rejected'`,
            )
            .bind(matched.festival_id, targetId)
            .all<Record<string, unknown>>();
          data = { status: 'ok', rows: regs.results ?? [] };
        } else if (view === 'program' && targetId) {
          const regs = await db
            .prepare(
              `SELECT r.id, COALESCE(p.name, o.name, 'Team Entry') AS name, p.chest_number, r.entry_chest_number, r.status, o.name AS team, p.category_code
               FROM registrations r
               LEFT JOIN participants p ON p.id = COALESCE(r.participant_id, r.group_leader_participant_id)
               LEFT JOIN organisations o ON o.id = r.organisation_id
               WHERE r.festival_id = ? AND r.item_id = ? AND r.status != 'rejected'`,
            )
            .bind(matched.festival_id, targetId)
            .all<Record<string, unknown>>();
          data = { status: 'ok', rows: regs.results ?? [] };
        } else if (view === 'programs') {
          const itemsRes = await db
            .prepare(`SELECT id, COALESCE(item_name_en, item_name_ml) AS name, item_name_ml, item_code, item_type, participation_type, category_codes FROM items WHERE festival_id = ? AND is_active = 1 ORDER BY item_code ASC`)
            .bind(matched.festival_id)
            .all<Record<string, unknown>>();
          const rows = (itemsRes.results ?? [])
            .map((it): Record<string, unknown> => ({ ...it, category_codes: parseJsonArray<string>(it.category_codes) }))
            .filter((it) => !search || String(it.name || '').toLowerCase().includes(search) || String(it.item_code || '').toLowerCase().includes(search));
          data = { status: 'ok', rows };
        } else {
          const parts = await db
            .prepare(
              `SELECT p.id, p.name, p.chest_number, p.category_code, p.gender, p.status, o.name AS team
               FROM participants p
               LEFT JOIN organisations o ON o.id = p.organisation_id
               WHERE p.festival_id = ? AND p.is_terminated = 0
               ORDER BY COALESCE(p.chest_number, 'ZZZ') ASC, p.name ASC`,
            )
            .bind(matched.festival_id)
            .all<Record<string, unknown>>();
          const rows = (parts.results ?? []).filter(
            (p) => !search || String(p.name || '').toLowerCase().includes(search) || String(p.chest_number || '').toLowerCase().includes(search) || String(p.team || '').toLowerCase().includes(search),
          );
          data = { status: 'ok', rows };
        }
        break;
      }

      case 'regenerate_festival_chest_numbers': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const parts = await db
          .prepare(`SELECT id FROM participants WHERE festival_id = ? AND is_terminated = 0 ORDER BY category_code ASC, name ASC, created_at ASC`)
          .bind(festivalId)
          .all<{ id: string }>();
        let nextNum = 101;
        for (const p of parts.results ?? []) {
          await db
            .prepare(`UPDATE participants SET chest_number = ?, updated_at = ? WHERE id = ?`)
            .bind(String(nextNum++), now, p.id)
            .run();
        }
        data = { festival_id: festivalId, updated_count: (parts.results ?? []).length, starting_number: 101 };
        break;
      }

      case 'preview_schedule_participant_conflicts': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const candidates = parseJsonArray<{
          key: string;
          item_id: string;
          start_time: string;
          end_time: string;
          exclude_schedule_id?: string | null;
        }>(params.p_candidates);
        if (candidates.length === 0) {
          data = [];
          break;
        }
        const [schedRes, regRes, itemRes] = await db.batch<Record<string, unknown>>([
          db
            .prepare(
              `SELECT s.id, s.item_id, s.start_time, s.end_time, v.name AS venue_name, COALESCE(i.item_name_en, i.item_name_ml) AS item_name
               FROM schedules s
               JOIN items i ON i.id = s.item_id
               LEFT JOIN venues v ON v.id = s.venue_id
               WHERE s.festival_id = ? AND s.status != 'cancelled'`,
            )
            .bind(festivalId),
          db
            .prepare(
              `SELECT r.item_id, r.is_group_registration, COALESCE(gm.participant_id, r.participant_id) AS pid, p.name AS participant_name, p.chest_number
               FROM registrations r
               LEFT JOIN group_members gm ON gm.registration_id = r.id
               JOIN participants p ON p.id = COALESCE(gm.participant_id, r.participant_id)
               WHERE r.festival_id = ? AND r.status != 'rejected'`,
            )
            .bind(festivalId),
          db.prepare(`SELECT id, COALESCE(item_name_en, item_name_ml) AS item_name FROM items WHERE festival_id = ?`).bind(festivalId),
        ]);
        const schedules = schedRes.results as { id: string; item_id: string; start_time: string; end_time: string; venue_name?: string | null; item_name?: string | null }[];
        const registrations = regRes.results as { item_id: string; is_group_registration: number; pid: string; participant_name: string | null; chest_number: string | null }[];
        const items = itemRes.results as { id: string; item_name: string | null }[];
        const itemNames = new Map(items.map((i) => [i.id, i.item_name]));
        const participantsByItem = new Map<string, { pid: string; name: string | null; chest_number: string | null; is_group: boolean }[]>();
        for (const r of registrations) {
          const list = participantsByItem.get(r.item_id) ?? [];
          list.push({ pid: r.pid, name: r.participant_name, chest_number: r.chest_number, is_group: Number(r.is_group_registration || 0) === 1 });
          participantsByItem.set(r.item_id, list);
        }
        const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => {
          const as = Date.parse(aStart);
          const ae = Date.parse(aEnd);
          const bs = Date.parse(bStart);
          const be = Date.parse(bEnd);
          if (Number.isNaN(as) || Number.isNaN(ae) || Number.isNaN(bs) || Number.isNaN(be)) return false;
          return as < be && ae > bs;
        };
        const conflicts: Record<string, unknown>[] = [];
        for (const cand of candidates) {
          const candParts = participantsByItem.get(cand.item_id) ?? [];
          for (const ex of schedules) {
            if (cand.exclude_schedule_id && ex.id === cand.exclude_schedule_id) continue;
            if (!overlaps(cand.start_time, cand.end_time, ex.start_time, ex.end_time)) continue;
            const exParts = participantsByItem.get(ex.item_id) ?? [];
            for (const cp of candParts) {
              const hit = exParts.find((ep) => ep.pid === cp.pid);
              if (hit) {
                conflicts.push({
                  candidate_key: cand.key,
                  candidate_item_id: cand.item_id,
                  candidate_item_name: itemNames.get(cand.item_id) ?? null,
                  participant_id: cp.pid,
                  participant_name: cp.name,
                  chest_number: cp.chest_number,
                  conflicting_schedule_id: ex.id,
                  conflicting_candidate_key: null,
                  conflicting_item_id: ex.item_id,
                  conflicting_item_name: ex.item_name ?? null,
                  conflicting_venue_name: ex.venue_name ?? null,
                  conflicting_start_time: ex.start_time,
                  conflicting_end_time: ex.end_time,
                  candidate_is_group_member: cp.is_group,
                  conflict_is_group_member: hit.is_group,
                });
              }
            }
          }
        }
        data = conflicts;
        break;
      }

      case 'smart_announcer_teams': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const visible = await getVisibleOrganisations(db, tenantId);
        const childTeams = visible.filter((o) => Boolean(o.parent_id) || o.org_type === 'unit');
        const list = childTeams.length > 0 ? childTeams : visible;
        data = list.map((o) => ({ id: o.id, name: o.name, org_type: o.org_type }));
        break;
      }

      case 'smart_announcer_admin_queue': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const res = await db
          .prepare(`SELECT schedule_id AS item_id, announced_at, created_at FROM smart_announcer_queue WHERE tenant_id = ? ORDER BY created_at ASC LIMIT 100`)
          .bind(tenantId)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map((r, idx) => ({
          item_id: String(r.item_id || ''),
          queue_position: idx + 1,
          announced_at: r.announced_at ?? null,
        }));
        break;
      }

      case 'smart_announcer_get_queue': {
        const token = asString(params.p_token);
        const cred = token
          ? await db
              .prepare(`SELECT tenant_id, pin_code FROM smart_announcer_credentials WHERE device_name = ? AND is_active = 1 LIMIT 1`)
              .bind(token)
              .first<{ tenant_id: string; pin_code: string | null }>()
          : null;
        if (cred?.pin_code) {
          return c.json({ data: null, error: { code: '42501', message: 'PIN required for announcer session' } }, 403);
        }
        const tenantId = cred?.tenant_id || asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const res = await db
          .prepare(
            `SELECT q.schedule_id AS item_id, q.announced_at, COALESCE(i.item_name_en, i.item_name_ml, 'Program') AS item_name, i.category_codes
             FROM smart_announcer_queue q
             LEFT JOIN items i ON i.id = q.schedule_id
             WHERE q.tenant_id = ?
             ORDER BY q.created_at ASC LIMIT 100`,
          )
          .bind(tenantId)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map((r, idx) => ({
          item_id: String(r.item_id || ''),
          item_name: String(r.item_name || 'Program'),
          queue_position: idx + 1,
          announced_at: r.announced_at ?? null,
          category_codes: parseJsonArray<string>(r.category_codes),
          result_details: [],
        }));
        break;
      }

      case 'smart_announcer_device_queue': {
        const token = asString(params.p_token);
        const deviceToken = asString(params.p_device_token);
        const markItemId = asString(params.p_item_id);
        const sessionRow = deviceToken
          ? await db
              .prepare(
                `SELECT s.tenant_id FROM smart_announcer_sessions s
                 JOIN smart_announcer_credentials c ON c.id = s.credential_id
                 WHERE s.device_token = ? AND c.device_name = ? AND c.is_active = 1 LIMIT 1`,
              )
              .bind(deviceToken, token)
              .first<{ tenant_id: string }>()
          : null;
        if (!sessionRow) {
          data = { status: 'closed', items: [] };
          break;
        }
        if (markItemId) {
          await db
            .prepare(`UPDATE smart_announcer_queue SET status = 'announced', announced_at = ? WHERE tenant_id = ? AND schedule_id = ?`)
            .bind(now, sessionRow.tenant_id, markItemId)
            .run();
        }
        const res = await db
          .prepare(
            `SELECT q.schedule_id AS item_id, q.announced_at, COALESCE(i.item_name_en, i.item_name_ml, 'Program') AS item_name, i.category_codes
             FROM smart_announcer_queue q
             LEFT JOIN items i ON i.id = q.schedule_id
             WHERE q.tenant_id = ?
             ORDER BY q.created_at ASC LIMIT 100`,
          )
          .bind(sessionRow.tenant_id)
          .all<Record<string, unknown>>();
        data = {
          status: 'ok',
          items: (res.results ?? []).map((r) => ({
            item_id: String(r.item_id || ''),
            item_name: String(r.item_name || 'Program'),
            announced_at: r.announced_at ?? null,
            category_codes: parseJsonArray<string>(r.category_codes),
            result_details: [],
          })),
        };
        break;
      }

      case 'smart_announcer_access_mode': {
        const token = asString(params.p_token);
        const cred = token
          ? await db
              .prepare(`SELECT pin_code FROM smart_announcer_credentials WHERE device_name = ? AND is_active = 1 LIMIT 1`)
              .bind(token)
              .first<{ pin_code: string | null }>()
          : null;
        data = cred?.pin_code ? 'pin' : 'standard';
        break;
      }

      case 'delete_festival_category_safely': {
        await db.prepare(`DELETE FROM festival_categories WHERE id = ?`).bind(asString(params.p_category_id)).run();
        data = { ok: true };
        break;
      }

      case 'submit_festival_appeal': {
        data = await submitFestivalAppeal(db, authUser, params);
        break;
      }

      case 'list_festival_appeals': {
        data = await listFestivalAppeals(db, authUser, params);
        break;
      }

      case 'resolve_festival_appeal': {
        data = await resolveFestivalAppeal(db, authUser, params);
        break;
      }

      case 'delete_festival_appeal': {
        data = await deleteFestivalAppeal(db, authUser, params);
        break;
      }

      case 'verify_credential_qr': {
        data = await verifyCredentialQr(db, params);
        break;
      }

      case 'get_tenant_site_settings': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const row = await db
          .prepare(
            `SELECT id, name, public_slug, subdomain, custom_domain, template_theme, site_tagline, site_venue, site_accent_color, site_logo_url, site_hero_image_url, site_config_json FROM tenants WHERE id = ? LIMIT 1`,
          )
          .bind(tenantId)
          .first<Record<string, unknown>>();
        if (!row) throw new Error('Tenant not found');
        const hydrated = hydrateRow(row);
        const sub = String(hydrated.subdomain || hydrated.public_slug || 'festevent-2026').toLowerCase();
        const baseDomain = c.env.BASE_DOMAIN || 'festevent.com';
        data = {
          ...hydrated,
          subdomain: sub,
          base_domain: baseDomain,
          subdomain_url: `https://${baseDomain}/${sub}`,
          preview_url: `/${sub}`,
        };
        break;
      }

      case 'update_tenant_site_settings': {
        if (!authUser) throw new Error('Authentication required');
        const requestedTenantId = asString(params.p_tenant_id) || authUser.tenant_id || 'fe-tenant-0001';
        if (!authUser.is_superadmin && authUser.tenant_id !== requestedTenantId) {
          throw new Error('Not authorized to edit this tenant website');
        }
        const reserved = new Set([
          'www', 'api', 'app', 'admin', 'portal', 'cdn', 'static', 'main', 'festevent',
          't', 'login', 'team', 'judge', 'announcer', 'explore', 'campus', 'results',
          'standings', 'individual', 'schedules', 'schedule', 'news', 'media', 'brochure',
          'gallery', 'fest', 'leaderboard', 'candidate', 'candidate-search', 'verify',
          'festival-view', 'participant-result', 'settings', 'notifications', 'tenants',
        ]);
        const rawSub = asString(params.p_subdomain ?? params.p_public_slug);
        let nextSub: string | null = null;
        if (rawSub !== null) {
          nextSub = rawSub.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '');
          if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(nextSub)) {
            throw new Error('Festival URL slug must be 3–50 characters using lowercase letters, numbers, or hyphens.');
          }
          if (reserved.has(nextSub)) {
            throw new Error(`Festival URL slug "${nextSub}" is reserved.`);
          }
          const collision = await db
            .prepare(`SELECT id FROM tenants WHERE (LOWER(subdomain) = ? OR LOWER(public_slug) = ?) AND id != ? LIMIT 1`)
            .bind(nextSub, nextSub, requestedTenantId)
            .first<{ id: string }>();
          if (collision) {
            throw new Error(`Subdomain "${nextSub}" is already claimed by another festival.`);
          }
        }

        const existing = await db
          .prepare(`SELECT * FROM tenants WHERE id = ? LIMIT 1`)
          .bind(requestedTenantId)
          .first<Record<string, unknown>>();
        if (!existing) throw new Error('Tenant not found');

        const finalSub = nextSub ?? String(existing.subdomain || existing.public_slug || 'festevent-2026').toLowerCase();
        const allowedThemes = new Set(['apple-editorial', 'vibrant-stage', 'classic-campus']);
        const reqTheme = asString(params.p_template_theme);
        const finalTheme = reqTheme && allowedThemes.has(reqTheme) ? reqTheme : String(existing.template_theme || 'apple-editorial');
        const finalTagline = params.p_site_tagline !== undefined ? asString(params.p_site_tagline) : asString(existing.site_tagline);
        const finalVenue = params.p_site_venue !== undefined ? asString(params.p_site_venue) : asString(existing.site_venue);
        const rawAccent = asString(params.p_site_accent_color);
        const finalAccent = rawAccent && /^#[0-9a-fA-F]{6}$/.test(rawAccent.trim()) ? rawAccent.trim() : String(existing.site_accent_color || '#007AFF');
        const finalDomain = params.p_custom_domain !== undefined ? asString(params.p_custom_domain) : asString(existing.custom_domain);
        const finalLogo = params.p_site_logo_url !== undefined ? asString(params.p_site_logo_url) : asString(existing.site_logo_url);
        const finalHero = params.p_site_hero_image_url !== undefined ? asString(params.p_site_hero_image_url) : asString(existing.site_hero_image_url);

        await db
          .prepare(
            `UPDATE tenants
             SET subdomain = ?, public_slug = ?, custom_domain = ?, template_theme = ?,
                 site_tagline = ?, site_venue = ?, site_accent_color = ?,
                 site_logo_url = ?, site_hero_image_url = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(finalSub, finalSub, finalDomain, finalTheme, finalTagline, finalVenue, finalAccent, finalLogo, finalHero, now, requestedTenantId)
          .run();

        const updated = await db
          .prepare(
            `SELECT id, name, public_slug, subdomain, custom_domain, template_theme, site_tagline, site_venue, site_accent_color, site_logo_url, site_hero_image_url, site_config_json FROM tenants WHERE id = ? LIMIT 1`,
          )
          .bind(requestedTenantId)
          .first<Record<string, unknown>>();
        const baseDomain = c.env.BASE_DOMAIN || 'festevent.com';
        data = {
          ...(updated ? hydrateRow(updated) : {}),
          subdomain: finalSub,
          base_domain: baseDomain,
          subdomain_url: `https://${baseDomain}/${finalSub}`,
          preview_url: `/${finalSub}`,
        };
        break;
      }

      case 'log_judge_activity': {
        data = await handleLogJudgeActivity(db, authUser, params, now);
        break;
      }

      case 'preview_bulk_unit_assignment': {
        data = await handlePreviewBulkUnitAssignment(db, authUser, params);
        break;
      }

      case 'execute_bulk_unit_assignment': {
        data = await handleExecuteBulkUnitAssignment(db, authUser, params, now);
        break;
      }

      case 'rollback_unit_assignment': {
        data = await handleRollbackUnitAssignment(db, params, now);
        break;
      }

      case 'execute_junior_import_chunk':
      case 'execute_senior_import_chunk':
      case 'execute_upper_primary_import_chunk':
      case 'execute_lp_import_chunk':
      case 'execute_hs_import_chunk':
      case 'execute_hss_import_chunk':
      case 'execute_general_import_chunk': {
        data = await handleParticipantImportChunk(db, fn, authUser, params, now);
        break;
      }

      case 'execute_schedule_import_chunk': {
        data = await handleScheduleImportChunk(db, authUser, params, now);
        break;
      }

      case 'create_general_team_entry': {
        data = await handleCreateGeneralTeamEntry(db, authUser, params, now);
        break;
      }

      case 'update_group_team_roster': {
        data = await handleUpdateGroupTeamRoster(db, params, now);
        break;
      }

      case 'set_program_intake_status': {
        data = await handleSetProgramIntakeStatus(db, authUser, params, now);
        break;
      }

      case 'get_admin_team_program_progress': {
        data = await handleAdminTeamProgramProgress(db, params);
        break;
      }

      case 'get_team_leader_participant_account': {
        data = await handleGetTeamLeaderParticipantAccount(db, params);
        break;
      }

      case 'admin_chance_sheet_rows': {
        data = await handleAdminChanceSheetRows(db, authUser, params);
        break;
      }

      default: {
        const delegated = await handleOperationsAndSuperRpc(db, fn, authUser, params, now);
        if (delegated.handled) {
          data = delegated.data;
          if (delegated.count !== undefined) count = delegated.count;
          break;
        }
        return c.json({ data: null, error: { code: 'RPC_NOT_FOUND', message: `Unsupported RPC function: ${fn}` } }, 404);
      }
    }

    if (Array.isArray(data) && Array.isArray(options.filters) && options.filters.length > 0) {
      const matchesClause = (row: Record<string, unknown>, col: string, op: string, val: unknown): boolean => {
        const v = row[col];
        if (op === 'eq') return v === val;
        if (op === 'neq') return v !== val;
        if (op === 'is') return val === null ? v == null : v === val;
        if (op === 'in' && Array.isArray(val)) return val.includes(v);
        return true;
      };
      const evalOrExpr = (row: Record<string, unknown>, expr: string): boolean => {
        const parts = expr.split(/,(?![^(]*\))/);
        return parts.some((part) => {
          const m = part.trim().match(/^([^.]+)\.(is|eq|neq|not\.in)\.(.*)$/);
          if (!m) return true;
          const [, col, op, raw] = m;
          const rv = row[col];
          if (op === 'is') return raw === 'null' ? rv == null : String(rv) === raw;
          if (op === 'eq') return String(rv ?? '') === raw;
          if (op === 'neq') return String(rv ?? '') !== raw;
          if (op === 'not.in') {
            const list = raw.replace(/^\(|\)$/g, '').split(',').map((s) => s.trim());
            return rv == null || !list.includes(String(rv));
          }
          return true;
        });
      };
      data = (data as Record<string, unknown>[]).filter((row) =>
        options.filters!.every((f) =>
          f.op === 'or' ? evalOrExpr(row, String(f.value || '')) : matchesClause(row, f.column, f.op, f.value),
        ),
      );
    }

    if (options.count === 'exact' && count === null && Array.isArray(data)) {
      count = data.length;
    }
    if (options.head) {
      data = null;
    }

      return c.json({ data, count, error: null });
    });
  } catch (err: any) {
    if (err instanceof RpcHttpError) {
      return c.json({ data: null, error: { code: err.code, message: err.message } }, err.status as 400 | 401 | 403 | 404 | 500);
    }
    return c.json({ data: null, error: { code: 'RPC_ERROR', message: err?.message || `RPC ${fn} failed` } }, 400);
  }
});
