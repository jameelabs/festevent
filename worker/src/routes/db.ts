import { Hono, type Context } from 'hono';
import type { AppContext, D1DatabaseConnection } from '../types';
import { generateUuid } from '../utils/crypto';
import {
  ensureOrganisationsTenantIdNullable,
  isOrganisationsTenantNotNullError,
  resolveOrganisationInsertTenantId,
} from '../utils/organisations';
import { ensureTableSchema, isMissingSchemaFeatureError } from '../utils/schemaSync';
import { hydratePointsConfigRow } from '../utils/pointsConfig';
import { buildParticipantProfileSlug, sanitizeParticipantProfileSlug } from '../utils/participantSlug';
import { syncSingleItemResultsToTally } from '../utils/resultTallyRpcs';

async function syncTouchedResultItemsToTally(
  db: D1DatabaseConnection,
  rows: Record<string, unknown>[],
  fallbackTenantId: string,
  actorId: string | null,
  now: string,
): Promise<void> {
  const seen = new Set<string>();
  for (const row of rows) {
    const tenantId = String(row.tenant_id || fallbackTenantId || '').trim();
    const festivalId = String(row.festival_id || '').trim();
    const itemId = String(row.item_id || '').trim();
    if (!tenantId || !festivalId || !itemId) continue;
    const key = `${tenantId}|${festivalId}|${itemId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      await syncSingleItemResultsToTally(db, tenantId, festivalId, itemId, actorId, now);
    } catch {
      // Best-effort sync so core result writes never fail on pre-migration schemas
    }
  }
}

export const dbRoutes = new Hono<AppContext>();

const ALLOWED_TABLES = new Set([
  'tenants',
  'organisations',
  'profiles',
  'tenant_feature_settings',
  'tenant_audit_logs',
  'festival_calendar',
  'festival_categories',
  'festival_teams',
  'team_leader_assignments',
  'team_leader_program_completions',
  'team_substitution_requests',
  'items',
  'participants',
  'registrations',
  'group_members',
  'venues',
  'schedules',
  'attendance',
  'schedule_topics',
  'schedule_topic_draws',
  'judges',
  'schedule_judge_assignments',
  'judge_tokens',
  'judge_activity_logs',
  'mark_entries',
  'scoring_rules',
  'scoring_criteria',
  'points_config',
  'points_config_versions',
  'grace_workspaces',
  'grace_submissions',
  'festival_appeals',
  'results',
  'staged_program_results',
  'festival_leaderboard_settings',
  'poster_templates',
  'generated_assets',
  'generated_posters',
  'poster_approval_requests',
  'public_snapshot_revisions',
  'notifications',
  'notification_logs',
  'user_notification_tokens',
  'admin_web_push_subscriptions',
  'system_events',
  'export_jobs',
  'import_sessions',
  'participant_unit_batches',
  'participant_unit_audit_logs',
  'smart_announcer_credentials',
  'smart_announcer_sessions',
  'smart_announcer_batches',
  'smart_announcer_queue',
  'file_metadata',
  'vw_public_leaderboard',
  'vw_public_results',
  'vw_public_schedule',
  'vw_public_participants',
  'vw_public_live_status',
]);

const JSON_COLUMNS = new Set([
  'category_codes',
  'item_category_codes',
  'level_availability',
  'custom_rules',
  'raw_group_members',
  'bulk_break_context',
  'substage_config',
  'specialization',
  'device_info',
  'criteria_scores',
  'site_config_json',
  'criteria_snapshot',
  'criteria_json',
  'thresholds',
  'config_json',
  'config_snapshot',
  'points_calculation',
  'audit_log',
  'theme_config',
  'canvas_json',
  'metadata',
  'payload',
  'details',
  'error_summary',
  'settings_json',
  'chest_number_category_range',
  'user_metadata',
  'app_metadata',
  'eligible_category_codes',
  'layers',
  'field_mappings',
  'background_transform',
  'leaderboard_snapshot',
  'subscription',
  'event_metadata',
  'skip_reasons',
  'report_json',
  'entries_json',
]);

const BOOLEAN_COLUMNS = new Set([
  'is_active',
  'is_general',
  'is_superadmin',
  'notification_enabled',
  'access_disabled',
  'general_category_enabled',
  'team_leader_on_stage_locked',
  'team_leader_off_stage_locked',
  'team_leader_substitution_locked',
  'is_verified',
  'is_locked',
  'is_terminated',
  'is_reverted',
  'public_profile_enabled',
  'show_organisation_public',
  'is_group_registration',
  'is_group',
  'is_shuffle_locked',
  'is_public_visible',
  'is_postponed',
  'notification_sent',
  'is_drawn',
  'is_paused',
  'handbook_received',
  'is_approved',
  'is_used',
  'is_revoked',
  'is_draft',
  'is_final',
  'is_default',
  'grade_only',
  'published',
  'public_visible',
  'public_enabled',
  'auto_refresh_enabled',
  'show_rank_movement',
  'show_timestamps',
  'show_grade_summary',
  'is_frozen',
  'poster_enabled',
  'certificate_enabled',
  'show_individual_rankings',
  'show_competition_points_grades',
  'show_competition_grades',
  'show_competition_points',
  'show_all_grade_winners',
  'show_category_top_scorers',
  'show_candidate_points_grades',
  'limit_public_results',
  'show_item_results',
  'show_participant_standings',
  'show_schedule_public',
  'show_media_public',
  'show_candidate_search',
  'is_current',
  'checkin_cancelled',
  'is_read',
  'is_completed',
  'criteria_scoring_enabled',
  'main_admin_dashboard_enabled',
]);

const IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

const AUTH_REQUIRED_READ_TABLES = new Set([
  'profiles',
  'tenant_audit_logs',
  'judge_tokens',
  'judge_activity_logs',
  'user_notification_tokens',
  'admin_web_push_subscriptions',
  'import_sessions',
  'participant_unit_audit_logs',
  'smart_announcer_credentials',
  'smart_announcer_sessions',
  'staged_program_results',
]);

const ADMIN_SCOPED_TABLES = new Set([
  'staged_program_results',
]);

const ALLOWED_ADMIN_ROLES = new Set([
  'superadmin',
  'super_admin',
  'tenant_admin',
  'admin',
  'festival_admin',
  'controller',
  'coordinator',
]);

function hasAdminTableAccess(user: AppContext['Variables']['user']): boolean {
  if (!user) return false;
  if (user.is_superadmin) return true;
  return ALLOWED_ADMIN_ROLES.has(String(user.role || '').trim().toLowerCase());
}

function assertValidTable(table: string): string {
  if (table === 'system_api_keys') {
    throw new Error('Direct access to system_api_keys is disabled; use /api/ai/keys.');
  }
  if (table === 'users' || table === 'sessions') {
    throw new Error(`Direct access to ${table} is disabled; use /api/auth/*.`);
  }
  if (!ALLOWED_TABLES.has(table)) {
    throw new Error(`Unknown or disallowed table: ${table}`);
  }
  return table;
}

function assertValidIdentifier(col: string): string {
  if (!IDENTIFIER_RE.test(col)) {
    throw new Error(`Invalid identifier: ${col}`);
  }
  return col;
}

export async function bumpPublicSnapshotRevision(
  db: D1DatabaseConnection,
  tenantId: string,
  festivalId: string | null,
  now: string = new Date().toISOString(),
): Promise<void> {
  if (!tenantId) return;
  try {
    const existing = festivalId
      ? await db
          .prepare(`SELECT id FROM public_snapshot_revisions WHERE tenant_id = ? AND festival_id = ? LIMIT 1`)
          .bind(tenantId, festivalId)
          .first<{ id: string }>()
      : await db
          .prepare(`SELECT id FROM public_snapshot_revisions WHERE tenant_id = ? AND festival_id IS NULL LIMIT 1`)
          .bind(tenantId)
          .first<{ id: string }>();

    if (existing?.id) {
      await db
        .prepare(`UPDATE public_snapshot_revisions SET revision = revision + 1, updated_at = ? WHERE id = ?`)
        .bind(now, existing.id)
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO public_snapshot_revisions (id, tenant_id, festival_id, revision, updated_at)
           VALUES (?, ?, ?, 1, ?)`,
        )
        .bind(generateUuid(), tenantId, festivalId, now)
        .run();
    }
  } catch {
    // Best-effort revision bump
  }
}

export function hydrateRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (key === 'chest_number_category_range') {
      if (value === null || value === undefined || value === '' || value === '{}') {
        out[key] = 100;
        continue;
      }
      const parsed = typeof value === 'string' ? (() => { try { return JSON.parse(value); } catch { return value; } })() : value;
      const numeric = Number(parsed);
      out[key] = numeric === 1000 ? 1000 : 100;
      continue;
    }
    if (value === null || value === undefined) {
      out[key] = null;
      continue;
    }
    if (JSON_COLUMNS.has(key) && typeof value === 'string') {
      try {
        out[key] = JSON.parse(value);
        continue;
      } catch {
        out[key] = value;
        continue;
      }
    }
    if (BOOLEAN_COLUMNS.has(key) && (value === 0 || value === 1)) {
      out[key] = value === 1;
      continue;
    }
    out[key] = value;
  }
  return out;
}

function serializeValue(key: string, value: unknown): unknown {
  if (key === 'chest_number_category_range') {
    const numeric = Number(value);
    return numeric === 1000 ? '1000' : '100';
  }
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (JSON_COLUMNS.has(key) && typeof value !== 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return value;
}

interface FilterItem {
  column: string;
  op: string;
  value: unknown;
}

interface OrderItem {
  column: string;
  ascending?: boolean;
  nullsFirst?: boolean;
}

interface RelationSpec {
  alias: string;
  table: string;
  fkHint?: string;
  inner: boolean;
  select: string;
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseSelectSpec(selectStr: string): { columns: string[]; includeAll: boolean; relations: RelationSpec[] } {
  const tokens = splitTopLevelCommas(selectStr || '*');
  const columns: string[] = [];
  const relations: RelationSpec[] = [];
  let includeAll = false;

  for (const token of tokens) {
    const parenIdx = token.indexOf('(');
    if (parenIdx !== -1 && token.endsWith(')')) {
      const header = token.slice(0, parenIdx).trim();
      const innerSelect = token.slice(parenIdx + 1, -1).trim();

      let alias = '';
      let target = header;
      const colonIdx = header.indexOf(':');
      if (colonIdx !== -1) {
        alias = header.slice(0, colonIdx).trim();
        target = header.slice(colonIdx + 1).trim();
      }

      const bangParts = target.split('!');
      const table = bangParts[0].trim();
      let fkHint: string | undefined;
      let inner = false;
      for (const modifier of bangParts.slice(1)) {
        const mod = modifier.trim();
        if (mod === 'inner') inner = true;
        else if (mod && mod !== 'left') fkHint = mod;
      }
      if (!alias) alias = table;
      if (ALLOWED_TABLES.has(table)) {
        relations.push({ alias, table, fkHint, inner, select: innerSelect || '*' });
      }
    } else if (token === '*') {
      includeAll = true;
    } else {
      const cleanCol = token.includes(':') ? token.split(':')[1].trim() : token.trim();
      if (IDENTIFIER_RE.test(cleanCol)) {
        columns.push(cleanCol);
      }
    }
  }

  if (columns.length === 0 && !includeAll) {
    includeAll = true;
  }

  return { columns, includeAll, relations };
}

function inferForeignKey(parentTable: string, rel: RelationSpec): { direction: 'belongs_to' | 'has_many'; fkColumn: string } {
  if (rel.fkHint) {
    // e.g. registrations_participant_id_fkey -> participant_id
    const match = rel.fkHint.match(/_([a-z0-9_]+)_fkey$/i);
    if (match) {
      const candidate = match[1];
      const prefix = `${parentTable}_`;
      const stripped = rel.fkHint.startsWith(prefix)
        ? rel.fkHint.slice(prefix.length).replace(/_fkey$/i, '')
        : candidate;
      if (IDENTIFIER_RE.test(stripped)) {
        return { direction: 'belongs_to', fkColumn: stripped };
      }
    }
    if (IDENTIFIER_RE.test(rel.fkHint)) {
      return { direction: 'belongs_to', fkColumn: rel.fkHint };
    }
  }

  const belongsToMap: Record<string, Record<string, string>> = {
    participants: { organisations: 'organisation_id', festival_calendar: 'festival_id', tenants: 'tenant_id' },
    registrations: {
      participants: 'participant_id',
      items: 'item_id',
      organisations: 'organisation_id',
      festival_calendar: 'festival_id',
    },
    group_members: { registrations: 'registration_id', participants: 'participant_id' },
    schedules: { venues: 'venue_id', items: 'item_id', festival_calendar: 'festival_id' },
    results: {
      registrations: 'registration_id',
      items: 'item_id',
      schedules: 'schedule_id',
      festival_calendar: 'festival_id',
    },
    mark_entries: { schedules: 'schedule_id', judges: 'judge_id', registrations: 'registration_id' },
    judge_tokens: { judges: 'judge_id', schedules: 'schedule_id' },
    schedule_judge_assignments: { schedules: 'schedule_id', judges: 'judge_id' },
    festival_teams: { organisations: 'organisation_id', festival_calendar: 'festival_id' },
    team_leader_assignments: { festival_teams: 'festival_team_id', users: 'user_id', profiles: 'user_id' },
    attendance: { participants: 'participant_id', schedules: 'schedule_id' },
    generated_assets: { items: 'item_id', results: 'result_id', poster_templates: 'template_id' },
    notification_logs: { notifications: 'notification_id' },
    participant_unit_audit_logs: { participants: 'participant_id', organisations: 'previous_organisation_id' },
  };

  const direct = belongsToMap[parentTable]?.[rel.table];
  if (direct) {
    return { direction: 'belongs_to', fkColumn: direct };
  }

  const singularMap: Record<string, string> = {
    organisations: 'organisation_id',
    participants: 'participant_id',
    registrations: 'registration_id',
    items: 'item_id',
    venues: 'venue_id',
    schedules: 'schedule_id',
    judges: 'judge_id',
    tenants: 'tenant_id',
    festival_calendar: 'festival_id',
    festival_teams: 'festival_team_id',
    users: 'user_id',
    profiles: 'user_id',
    results: 'result_id',
    poster_templates: 'template_id',
    notifications: 'notification_id',
    scoring_rules: 'scoring_rule_id',
  };

  if (singularMap[rel.table]) {
    return { direction: 'belongs_to', fkColumn: singularMap[rel.table] };
  }

  const parentFk = singularMap[parentTable] || `${parentTable.replace(/s$/, '')}_id`;
  return { direction: 'has_many', fkColumn: parentFk };
}

function buildFilterClause(filter: FilterItem, bindings: unknown[]): string | null {
  const op = filter.op.toLowerCase();

  if (op === 'or' && typeof filter.value === 'string') {
    const parts = splitTopLevelCommas(filter.value);
    const clauses: string[] = [];
    for (const part of parts) {
      const m = part.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\.(eq|neq|gt|gte|lt|lte|is|ilike|like)\.(.*)$/);
      if (!m) continue;
      const [, col, subOp, rawVal] = m;
      const val = rawVal === 'null' ? null : rawVal === 'true' ? true : rawVal === 'false' ? false : rawVal;
      const clause = buildFilterClause({ column: col, op: subOp, value: val }, bindings);
      if (clause) clauses.push(clause);
    }
    return clauses.length ? `(${clauses.join(' OR ')})` : null;
  }

  if (filter.column.includes('.')) {
    return null; // Handled on relation hydration
  }

  const col = assertValidIdentifier(filter.column);
  const val = filter.value;

  switch (op) {
    case 'eq':
      if (val === null) return `"${col}" IS NULL`;
      bindings.push(typeof val === 'boolean' ? (val ? 1 : 0) : val);
      return `"${col}" = ?`;
    case 'neq':
      if (val === null) return `"${col}" IS NOT NULL`;
      bindings.push(typeof val === 'boolean' ? (val ? 1 : 0) : val);
      return `"${col}" != ?`;
    case 'gt':
      bindings.push(val);
      return `"${col}" > ?`;
    case 'gte':
      bindings.push(val);
      return `"${col}" >= ?`;
    case 'lt':
      bindings.push(val);
      return `"${col}" < ?`;
    case 'lte':
      bindings.push(val);
      return `"${col}" <= ?`;
    case 'is':
      if (val === null || val === 'null') return `"${col}" IS NULL`;
      if (val === true || val === 'true') return `"${col}" = 1`;
      if (val === false || val === 'false') return `"${col}" = 0`;
      return `"${col}" IS NULL`;
    case 'ilike':
    case 'like':
      bindings.push(String(val));
      return `LOWER("${col}") LIKE LOWER(?)`;
    case 'in': {
      const arr = Array.isArray(val) ? val : [];
      if (arr.length === 0) return '1 = 0';
      const placeholders = arr.map(() => '?').join(', ');
      for (const item of arr) {
        bindings.push(typeof item === 'boolean' ? (item ? 1 : 0) : item);
      }
      return `"${col}" IN (${placeholders})`;
    }
    case 'not': {
      const obj = (val && typeof val === 'object' ? val : { op: 'eq', value: val }) as { op?: string; value?: unknown };
      const subOp = String(obj.op || 'eq').toLowerCase();
      if (subOp === 'is' && (obj.value === null || obj.value === 'null')) {
        return `"${col}" IS NOT NULL`;
      }
      if (subOp === 'in' && Array.isArray(obj.value)) {
        if (obj.value.length === 0) return '1 = 1';
        const placeholders = obj.value.map(() => '?').join(', ');
        bindings.push(...obj.value);
        return `"${col}" NOT IN (${placeholders})`;
      }
      const inner = buildFilterClause({ column: col, op: subOp, value: obj.value }, bindings);
      return inner ? `NOT (${inner})` : null;
    }
    case 'contains': {
      const arr = Array.isArray(val) ? val : [val];
      const checks: string[] = [];
      for (const item of arr) {
        bindings.push(`%"${String(item)}"%`);
        checks.push(`"${col}" LIKE ?`);
      }
      return checks.length ? `(${checks.join(' AND ')})` : null;
    }
    case 'overlaps': {
      const arr = Array.isArray(val) ? val : [val];
      const checks: string[] = [];
      for (const item of arr) {
        bindings.push(`%"${String(item)}"%`);
        checks.push(`"${col}" LIKE ?`);
      }
      return checks.length ? `(${checks.join(' OR ')})` : null;
    }
    default:
      return null;
  }
}

async function hydrateRelations(
  db: D1DatabaseConnection,
  parentTable: string,
  rows: Record<string, unknown>[],
  relations: RelationSpec[],
  relationFilters: FilterItem[],
): Promise<Record<string, unknown>[]> {
  if (rows.length === 0 || relations.length === 0) return rows;

  let currentRows = rows;

  for (const rel of relations) {
    await ensureTableSchema(db, rel.table);
    const fk = inferForeignKey(parentTable, rel);
    const parsedNested = parseSelectSpec(rel.select);
    const nestedRelFilters = relationFilters.filter(
      (f) => f.column.startsWith(`${rel.table}.`) || f.column.startsWith(`${rel.alias}.`),
    );

    if (fk.direction === 'belongs_to') {
      const ids = Array.from(
        new Set(
          currentRows
            .map((r) => r[fk.fkColumn])
            .filter((v): v is string => typeof v === 'string' && v.length > 0),
        ),
      );

      const byId = new Map<string, Record<string, unknown>>();
      if (ids.length > 0) {
        const chunkSize = 80;
        for (let i = 0; i < ids.length; i += chunkSize) {
          const chunk = ids.slice(i, i + chunkSize);
          const bindings: unknown[] = [...chunk];
          const whereParts = [`"id" IN (${chunk.map(() => '?').join(', ')})`];
          for (const rf of nestedRelFilters) {
            const subCol = rf.column.split('.').slice(1).join('.');
            const clause = buildFilterClause({ column: subCol, op: rf.op, value: rf.value }, bindings);
            if (clause) whereParts.push(clause);
          }
          const sql = `SELECT * FROM "${rel.table}" WHERE ${whereParts.join(' AND ')}`;
          const res = await db.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
          let childRows = (res.results ?? []).map(hydrateRow);
          if (parsedNested.relations.length > 0) {
            childRows = await hydrateRelations(db, rel.table, childRows, parsedNested.relations, []);
          }
          for (const child of childRows) {
            byId.set(String(child.id), projectRow(child, parsedNested));
          }
        }
      }

      const nextRows: Record<string, unknown>[] = [];
      for (const row of currentRows) {
        const fkVal = row[fk.fkColumn];
        const match = typeof fkVal === 'string' ? byId.get(fkVal) ?? null : null;
        if (rel.inner && !match) continue;
        nextRows.push({ ...row, [rel.alias]: match });
      }
      currentRows = nextRows;
    } else {
      const parentIds = Array.from(
        new Set(
          currentRows
            .map((r) => r.id)
            .filter((v): v is string => typeof v === 'string' && v.length > 0),
        ),
      );
      const grouped = new Map<string, Record<string, unknown>[]>();
      if (parentIds.length > 0) {
        const chunkSize = 80;
        for (let i = 0; i < parentIds.length; i += chunkSize) {
          const chunk = parentIds.slice(i, i + chunkSize);
          const bindings: unknown[] = [...chunk];
          const sql = `SELECT * FROM "${rel.table}" WHERE "${fk.fkColumn}" IN (${chunk.map(() => '?').join(', ')})`;
          const res = await db.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
          let childRows = (res.results ?? []).map(hydrateRow);
          if (parsedNested.relations.length > 0) {
            childRows = await hydrateRelations(db, rel.table, childRows, parsedNested.relations, []);
          }
          for (const child of childRows) {
            const pId = String(child[fk.fkColumn] || '');
            const list = grouped.get(pId) ?? [];
            list.push(projectRow(child, parsedNested));
            grouped.set(pId, list);
          }
        }
      }
      const nextRows: Record<string, unknown>[] = [];
      for (const row of currentRows) {
        const matches = grouped.get(String(row.id || '')) ?? [];
        if (rel.inner && matches.length === 0) continue;
        nextRows.push({ ...row, [rel.alias]: matches });
      }
      currentRows = nextRows;
    }
  }

  return currentRows;
}

function projectRow(
  row: Record<string, unknown>,
  parsed: { columns: string[]; includeAll: boolean; relations: RelationSpec[] },
): Record<string, unknown> {
  if (parsed.includeAll) return row;
  const out: Record<string, unknown> = {};
  for (const col of parsed.columns) {
    if (col in row) out[col] = row[col];
  }
  for (const rel of parsed.relations) {
    if (rel.alias in row) out[rel.alias] = row[rel.alias];
  }
  return out;
}

function parseQueryPayload(c: { req: { query: (k: string) => string | undefined } }): {
  select: string;
  filters: FilterItem[];
  orders: OrderItem[];
  limit?: number;
  offset?: number;
  single: boolean;
  maybeSingle: boolean;
  count: string | null;
  head: boolean;
} {
  const select = c.req.query('select') || '*';
  let filters: FilterItem[] = [];
  let orders: OrderItem[] = [];
  try {
    const rawFilters = c.req.query('filters');
    if (rawFilters) filters = JSON.parse(rawFilters);
  } catch {
    filters = [];
  }
  try {
    const rawOrder = c.req.query('order');
    if (rawOrder) orders = JSON.parse(rawOrder);
  } catch {
    orders = [];
  }
  const limitStr = c.req.query('limit');
  const offsetStr = c.req.query('offset');
  const limit = limitStr !== undefined && limitStr !== '' ? Number(limitStr) : undefined;
  const offset = offsetStr !== undefined && offsetStr !== '' ? Number(offsetStr) : undefined;

  return {
    select,
    filters,
    orders,
    limit: Number.isFinite(limit) ? limit : undefined,
    offset: Number.isFinite(offset) ? offset : undefined,
    single: c.req.query('single') === '1' || c.req.query('single') === 'true',
    maybeSingle: c.req.query('maybeSingle') === '1' || c.req.query('maybeSingle') === 'true',
    count: c.req.query('count') || null,
    head: c.req.query('head') === '1' || c.req.query('head') === 'true',
  };
}

// GET /api/db/:table
dbRoutes.get('/:table', async (c) => {
  try {
    const table = assertValidTable(c.req.param('table'));
    const authUser = c.get('user');
    if (AUTH_REQUIRED_READ_TABLES.has(table) && !authUser) {
      return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: `Authentication required to read ${table}.` } }, 401);
    }
    if (ADMIN_SCOPED_TABLES.has(table) && !hasAdminTableAccess(authUser)) {
      return c.json({ data: null, error: { code: 'FORBIDDEN', message: `Admin access required to read ${table}.` } }, 403);
    }
    await ensureTableSchema(c.env.DB, table);
    const q = parseQueryPayload(c);
    const parsedSelect = parseSelectSpec(q.select);

    const bindings: unknown[] = [];
    const whereClauses: string[] = [];
    const relationFilters: FilterItem[] = [];

    for (const f of q.filters) {
      if (f.column.includes('.')) {
        relationFilters.push(f);
        continue;
      }
      const clause = buildFilterClause(f, bindings);
      if (clause) whereClauses.push(clause);
    }

    if (ADMIN_SCOPED_TABLES.has(table) && authUser && !authUser.is_superadmin) {
      if (!authUser.tenant_id) {
        return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Tenant context required.' } }, 403);
      }
      whereClauses.push(`"tenant_id" = ?`);
      bindings.push(authUser.tenant_id);
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const runCountQuery = async () => {
      const countRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM "${table}" ${whereSql}`)
        .bind(...bindings)
        .first<{ cnt: number }>();
      return Number(countRow?.cnt ?? 0);
    };

    let totalCount: number | null = null;
    if (q.head) {
      try {
        totalCount = await runCountQuery();
      } catch (err) {
        if (!isMissingSchemaFeatureError(err)) throw err;
        await ensureTableSchema(c.env.DB, table, true);
        totalCount = await runCountQuery();
      }
      return c.json({ data: null, count: totalCount, error: null });
    }

    const orderParts: string[] = [];
    for (const o of q.orders) {
      const col = assertValidIdentifier(o.column);
      const dir = o.ascending === false ? 'DESC' : 'ASC';
      orderParts.push(`"${col}" ${dir}`);
    }
    const orderSql = orderParts.length ? `ORDER BY ${orderParts.join(', ')}` : '';
    const limitSql = q.limit !== undefined ? `LIMIT ${Math.max(0, Math.floor(q.limit))}` : '';
    const offsetSql = q.offset !== undefined ? `OFFSET ${Math.max(0, Math.floor(q.offset))}` : '';

    const sql = `SELECT * FROM "${table}" ${whereSql} ${orderSql} ${limitSql} ${offsetSql}`;
    const executeSelect = async () => {
      const selectStatement = c.env.DB.prepare(sql).bind(...bindings);
      if (q.count === 'exact') {
        const [countResult, selectResult] = await c.env.DB.batch<Record<string, unknown>>([
          c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM "${table}" ${whereSql}`).bind(...bindings),
          selectStatement,
        ]);
        const countRow = countResult.results[0] as { cnt: number } | undefined;
        totalCount = Number(countRow?.cnt ?? 0);
        return selectResult;
      }
      return await selectStatement.all<Record<string, unknown>>();
    };

    let rowsResult: D1Result<Record<string, unknown>>;
    try {
      rowsResult = await executeSelect();
    } catch (err) {
      if (!isMissingSchemaFeatureError(err)) throw err;
      await ensureTableSchema(c.env.DB, table, true);
      rowsResult = await executeSelect();
    }
    let rows = (rowsResult.results ?? []).map((raw) => {
      const hydrated = hydrateRow(raw);
      return table === 'points_config' ? hydratePointsConfigRow(hydrated) : hydrated;
    });

    if (parsedSelect.relations.length > 0) {
      rows = await hydrateRelations(c.env.DB, table, rows, parsedSelect.relations, relationFilters);
      if (q.count === 'exact' && parsedSelect.relations.some((r) => r.inner)) {
        totalCount = rows.length;
      }
    }

    const projected = rows.map((row) => projectRow(row, parsedSelect));

    if (q.single) {
      if (projected.length === 0) {
        return c.json({ data: null, error: { code: 'PGRST116', message: 'Row not found' } }, 406);
      }
      return c.json({ data: projected[0], count: totalCount, error: null });
    }
    if (q.maybeSingle) {
      return c.json({ data: projected[0] ?? null, count: totalCount, error: null });
    }
    return c.json({ data: projected, count: totalCount, error: null });
  } catch (err: any) {
    return c.json({ data: null, error: { code: 'DB_ERROR', message: err?.message || 'Query failed' } }, 400);
  }
});

// POST /api/db/:table (insert or upsert)
dbRoutes.post('/:table', async (c) => {
  try {
    const table = assertValidTable(c.req.param('table'));
    await ensureTableSchema(c.env.DB, table);
    const body = (await c.req.json().catch(() => ({}))) as {
      rows?: Record<string, unknown>[] | Record<string, unknown>;
      upsert?: boolean;
      onConflict?: string;
      select?: string;
      single?: boolean;
      maybeSingle?: boolean;
    };

    const rawRows = body.rows !== undefined ? body.rows : body;
    const rowsToInsert = (Array.isArray(rawRows) ? rawRows : [rawRows]) as Record<string, unknown>[];
    if (rowsToInsert.length === 0) {
      return c.json({ data: [], error: null });
    }

    const authUser = c.get('user');
    if (!authUser) {
      return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication required to modify records.' } }, 401);
    }
    if (ADMIN_SCOPED_TABLES.has(table) && !hasAdminTableAccess(authUser)) {
      return c.json({ data: null, error: { code: 'FORBIDDEN', message: `Admin access required to write ${table}.` } }, 403);
    }

    const statements: D1PreparedStatement[] = [];
    const now = new Date().toISOString();

    for (const rawRow of rowsToInsert) {
      const row: Record<string, unknown> = { ...rawRow };
      if (!row.id && table !== 'tenant_feature_settings' && table !== 'storage_objects') {
        row.id = generateUuid();
      }
      if (table === 'staged_program_results') {
        if (!authUser.is_superadmin) {
          if (!authUser.tenant_id) {
            return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Tenant context required.' } }, 403);
          }
          row.tenant_id = authUser.tenant_id;
        } else if (!row.tenant_id && authUser.tenant_id) {
          row.tenant_id = authUser.tenant_id;
        }
        if (!row.created_by) row.created_by = authUser.id;
        if (!row.created_at) row.created_at = now;
        row.updated_at = now;
      }
      if (table === 'festival_calendar' && !row.created_at) {
        row.created_at = now;
      }
      if (table === 'export_jobs' && !row.job_type) {
        row.job_type = 'poster_export';
      }
      if (table === 'poster_approval_requests' && row.tenant_id === undefined) {
        row.tenant_id = authUser?.tenant_id ?? '';
      }
      if (table === 'scoring_criteria') {
        if (row.tenant_id === undefined) {
          row.tenant_id = authUser?.tenant_id ?? '';
        }
        if (!row.scoring_rule_id && typeof row.rule_id === 'string' && row.rule_id.trim()) {
          row.scoring_rule_id = row.rule_id;
        }
        if (row.max_score === undefined && row.marks !== undefined) {
          row.max_score = row.marks;
        }
      }
      if (table === 'notification_logs') {
        if (row.tenant_id === undefined) {
          row.tenant_id = authUser?.tenant_id ?? '';
        }
        if (row.title === undefined) row.title = '';
        if (row.body === undefined) row.body = '';
      }
      if (table === 'notifications' && row.body === undefined) {
        row.body = typeof row.message === 'string' ? row.message : '';
      }
      if (table === 'import_sessions' && row.import_type === undefined) {
        row.import_type =
          typeof row.filename === 'string' && row.filename.toLowerCase().endsWith('.json')
            ? 'json'
            : 'general';
      }
      if (table === 'participants') {
        const orgId = typeof row.organisation_id === 'string' ? row.organisation_id.trim() : '';
        const orgName = typeof row.org_name === 'string' ? row.org_name.trim() : '';
        const rowTenant =
          (typeof row.tenant_id === 'string' && row.tenant_id.trim()) ||
          authUser?.tenant_id ||
          '';
        if (orgId && !orgName) {
          const orgRow = await c.env.DB
            .prepare(`SELECT id, name FROM organisations WHERE id = ? LIMIT 1`)
            .bind(orgId)
            .first<{ id: string; name: string }>();
          if (orgRow?.name) {
            row.org_name = orgRow.name;
          }
        } else if (!orgId && orgName && rowTenant) {
          const orgRow = await c.env.DB
            .prepare(
              `WITH RECURSIVE org_tree AS (
                 SELECT id, name, archived_at FROM organisations
                 WHERE tenant_id = ? OR id = (SELECT organisation_id FROM tenants WHERE id = ? LIMIT 1)
                 UNION ALL
                 SELECT o.id, o.name, o.archived_at FROM organisations o
                 INNER JOIN org_tree ot ON o.parent_id = ot.id
               )
               SELECT id, name FROM org_tree
               WHERE archived_at IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(?))
               LIMIT 1`,
            )
            .bind(rowTenant, rowTenant, orgName)
            .first<{ id: string; name: string }>();
          if (orgRow) {
            row.organisation_id = orgRow.id;
            row.org_name = orgRow.name;
          }
        }
        const providedSlug = sanitizeParticipantProfileSlug(row.profile_slug);
        row.profile_slug =
          providedSlug ||
          buildParticipantProfileSlug({
            name: row.name,
            chestNumber: row.chest_number,
            id: row.id,
          });
        if (row.public_profile_enabled === undefined) {
          row.public_profile_enabled = 1;
        }
      }
      if (table === 'festival_leaderboard_settings') {
        if (row.is_public_visible !== undefined && row.public_enabled === undefined) {
          row.public_enabled = row.is_public_visible;
        } else if (row.public_enabled !== undefined && row.is_public_visible === undefined) {
          row.is_public_visible = row.public_enabled;
        }
        if (row.updated_at === undefined) {
          row.updated_at = now;
        }
      }
      if (table === 'organisations') {
        let parentTenantId: string | null = null;
        if (!authUser?.is_superadmin && !row.tenant_id && typeof row.parent_id === 'string' && row.parent_id.trim()) {
          const parentRow = await c.env.DB
            .prepare(`SELECT tenant_id FROM organisations WHERE id = ? LIMIT 1`)
            .bind(row.parent_id.trim())
            .first<{ tenant_id: string | null }>();
          parentTenantId = parentRow?.tenant_id ?? null;
        }
        row.tenant_id = resolveOrganisationInsertTenantId({
          row,
          authUser,
          parentTenantId,
        });
      }

      const cols = Object.keys(row).map(assertValidIdentifier);
      const values = cols.map((col) => serializeValue(col, row[col]));
      const placeholders = cols.map(() => '?').join(', ');
      const quotedCols = cols.map((col) => `"${col}"`).join(', ');

      let sql: string;
      if (body.upsert) {
        const conflictCols = (body.onConflict || 'id')
          .split(',')
          .map((s) => `"${assertValidIdentifier(s.trim())}"`)
          .join(', ');
        const updateSet = cols
          .filter((col) => col !== 'id' && col !== 'created_at')
          .map((col) => `"${col}" = excluded."${col}"`)
          .join(', ');
        sql = updateSet
          ? `INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders}) ON CONFLICT(${conflictCols}) DO UPDATE SET ${updateSet} RETURNING *`
          : `INSERT OR REPLACE INTO "${table}" (${quotedCols}) VALUES (${placeholders}) RETURNING *`;
      } else {
        sql = `INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders}) RETURNING *`;
      }

      statements.push(c.env.DB.prepare(sql).bind(...values));
    }
    let insertResults: D1Result<Record<string, unknown>>[];
    try {
      insertResults = await c.env.DB.batch<Record<string, unknown>>(statements);
    } catch (batchErr: any) {
      if (table === 'organisations' && isOrganisationsTenantNotNullError(batchErr)) {
        const migrated = await ensureOrganisationsTenantIdNullable(c.env.DB);
        if (migrated) {
          insertResults = await c.env.DB.batch<Record<string, unknown>>(statements);
        } else {
          throw batchErr;
        }
      } else if (isMissingSchemaFeatureError(batchErr)) {
        await ensureTableSchema(c.env.DB, table, true);
        insertResults = await c.env.DB.batch<Record<string, unknown>>(statements);
      } else {
        throw batchErr;
      }
    }
    const insertedRows = insertResults.flatMap((result) =>
      (result.results ?? []).map((raw) => {
        const hydratedRow = hydrateRow(raw);
        return table === 'points_config' ? hydratePointsConfigRow(hydratedRow) : hydratedRow;
      }),
    );

    if ((table === 'festival_leaderboard_settings' || table === 'results') && insertedRows.length > 0) {
      const sample = insertedRows[0];
      const bumpTenant = String(sample.tenant_id || authUser.tenant_id || '');
      const bumpFestival = sample.festival_id ? String(sample.festival_id) : null;
      await bumpPublicSnapshotRevision(c.env.DB, bumpTenant, bumpFestival, now);
      if (table === 'results') {
        await syncTouchedResultItemsToTally(c.env.DB, insertedRows, authUser.tenant_id ?? '', authUser.id, now);
      }
    }

    const parsedSelect = parseSelectSpec(body.select || '*');
    let hydrated = insertedRows;
    if (parsedSelect.relations.length > 0) {
      hydrated = await hydrateRelations(c.env.DB, table, hydrated, parsedSelect.relations, []);
    }
    const projected = hydrated.map((r) => projectRow(r, parsedSelect));

    if (body.single) {
      return c.json({ data: projected[0] ?? null, error: null }, 201);
    }
    if (body.maybeSingle) {
      return c.json({ data: projected[0] ?? null, error: null }, 201);
    }
    return c.json({ data: projected, error: null }, 201);
  } catch (err: any) {
    return c.json({ data: null, error: { code: 'DB_ERROR', message: err?.message || 'Insert failed' } }, 400);
  }
});

// Shared handler for PATCH and PUT /api/db/:table
async function handleDbUpdate(c: Context<AppContext>) {
  try {
    const table = assertValidTable(c.req.param('table') ?? '');
    const authUser = c.get('user');
    if (!authUser) {
      return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication required to update records.' } }, 401);
    }
    if (ADMIN_SCOPED_TABLES.has(table) && !hasAdminTableAccess(authUser)) {
      return c.json({ data: null, error: { code: 'FORBIDDEN', message: `Admin access required to update ${table}.` } }, 403);
    }
    await ensureTableSchema(c.env.DB, table);
    const body = (await c.req.json().catch(() => ({}))) as {
      values?: Record<string, unknown>;
      filters?: FilterItem[];
      select?: string;
      single?: boolean;
      maybeSingle?: boolean;
    };

    const updates = { ...(body.values ?? {}) };
    if (table === 'staged_program_results') {
      if (!authUser.is_superadmin) {
        delete updates.tenant_id;
      }
      updates.updated_at = new Date().toISOString();
    }
    if (table === 'scoring_criteria') {
      if (!updates.scoring_rule_id && typeof updates.rule_id === 'string' && updates.rule_id.trim()) {
        updates.scoring_rule_id = updates.rule_id;
      }
      if (updates.max_score === undefined && updates.marks !== undefined) {
        updates.max_score = updates.marks;
      }
    }
    if (table === 'participants') {
      if (typeof updates.organisation_id === 'string' && updates.organisation_id.trim()) {
        if (updates.org_name === undefined || updates.org_name === null || String(updates.org_name).trim() === '') {
          const orgRow = await c.env.DB
            .prepare(`SELECT id, name FROM organisations WHERE id = ? LIMIT 1`)
            .bind(updates.organisation_id.trim())
            .first<{ id: string; name: string }>();
          if (orgRow?.name) {
            updates.org_name = orgRow.name;
          }
        }
      } else if (updates.organisation_id === null && updates.org_name === undefined) {
        updates.org_name = null;
      }
      if (updates.profile_slug !== undefined) {
        const sanitizedSlug = sanitizeParticipantProfileSlug(updates.profile_slug);
        if (sanitizedSlug) {
          updates.profile_slug = sanitizedSlug;
        } else {
          delete updates.profile_slug;
        }
      }
    }
    const filters = body.filters ?? [];
    const cols = Object.keys(updates).map(assertValidIdentifier);
    if (cols.length === 0) {
      return c.json({ data: body.single ? null : [], error: null });
    }

    const bindings: unknown[] = cols.map((col) => serializeValue(col, updates[col]));
    const setSql = cols.map((col) => `"${col}" = ?`).join(', ');

    const whereClauses: string[] = [];
    for (const f of filters) {
      const clause = buildFilterClause(f, bindings);
      if (clause) whereClauses.push(clause);
    }
    if (whereClauses.length === 0) {
      return c.json({ data: null, error: { code: 'MISSING_FILTER', message: 'Update requires at least one filter' } }, 400);
    }
    if (ADMIN_SCOPED_TABLES.has(table) && !authUser.is_superadmin) {
      if (!authUser.tenant_id) {
        return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Tenant context required.' } }, 403);
      }
      whereClauses.push(`"tenant_id" = ?`);
      bindings.push(authUser.tenant_id);
    }

    const sql = `UPDATE "${table}" SET ${setSql} WHERE ${whereClauses.join(' AND ')} RETURNING *`;
    let res: D1Result<Record<string, unknown>>;
    try {
      res = await c.env.DB.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
    } catch (patchErr) {
      if (!isMissingSchemaFeatureError(patchErr)) throw patchErr;
      await ensureTableSchema(c.env.DB, table, true);
      res = await c.env.DB.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
    }
    let rows = (res.results ?? []).map((raw) => {
      const hydratedRow = hydrateRow(raw);
      return table === 'points_config' ? hydratePointsConfigRow(hydratedRow) : hydratedRow;
    });

    if (table === 'participants' && rows.length > 0) {
      for (const participantRow of rows) {
        const existingSlug =
          typeof participantRow.profile_slug === 'string' ? participantRow.profile_slug.trim() : '';
        const participantId = typeof participantRow.id === 'string' ? participantRow.id.trim() : '';
        if (!existingSlug && participantId) {
          const generatedSlug = buildParticipantProfileSlug({
            name: participantRow.name,
            chestNumber: participantRow.chest_number,
            id: participantId,
          });
          try {
            await c.env.DB
              .prepare(
                `UPDATE participants SET profile_slug = ? WHERE id = ? AND (profile_slug IS NULL OR TRIM(profile_slug) = '')`,
              )
              .bind(generatedSlug, participantId)
              .run();
            participantRow.profile_slug = generatedSlug;
          } catch {
            const fallbackSlug = buildParticipantProfileSlug({
              name: participantRow.name,
              chestNumber: participantRow.chest_number,
              id: generateUuid(),
            });
            try {
              await c.env.DB
                .prepare(
                  `UPDATE participants SET profile_slug = ? WHERE id = ? AND (profile_slug IS NULL OR TRIM(profile_slug) = '')`,
                )
                .bind(fallbackSlug, participantId)
                .run();
              participantRow.profile_slug = fallbackSlug;
            } catch {
              // Keep update successful even if slug backfill collides
            }
          }
        }
      }
    }

    if ((table === 'festival_leaderboard_settings' || table === 'results') && rows.length > 0) {
      const updateNow = new Date().toISOString();
      const sample = rows[0];
      const bumpTenant = String(sample.tenant_id || authUser.tenant_id || '');
      const bumpFestival = sample.festival_id ? String(sample.festival_id) : null;
      await bumpPublicSnapshotRevision(c.env.DB, bumpTenant, bumpFestival, updateNow);
      if (table === 'results') {
        await syncTouchedResultItemsToTally(c.env.DB, rows, authUser.tenant_id ?? '', authUser.id, updateNow);
      }
    }

    const parsedSelect = parseSelectSpec(body.select || '*');
    if (parsedSelect.relations.length > 0) {
      rows = await hydrateRelations(c.env.DB, table, rows, parsedSelect.relations, []);
    }
    const projected = rows.map((r) => projectRow(r, parsedSelect));

    if (body.single) {
      if (!projected[0]) {
        return c.json({ data: null, error: { code: 'PGRST116', message: 'Row not found' } }, 406);
      }
      return c.json({ data: projected[0], error: null });
    }
    if (body.maybeSingle) {
      return c.json({ data: projected[0] ?? null, error: null });
    }
    return c.json({ data: projected, error: null });
  } catch (err: any) {
    return c.json({ data: null, error: { code: 'DB_ERROR', message: err?.message || 'Update failed' } }, 400);
  }
}

// PATCH /api/db/:table
dbRoutes.patch('/:table', handleDbUpdate);

// PUT /api/db/:table
dbRoutes.put('/:table', handleDbUpdate);

// DELETE /api/db/:table
dbRoutes.delete('/:table', async (c) => {
  try {
    const table = assertValidTable(c.req.param('table'));
    const authUser = c.get('user');
    if (!authUser) {
      return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication required to delete records.' } }, 401);
    }
    if (ADMIN_SCOPED_TABLES.has(table) && !hasAdminTableAccess(authUser)) {
      return c.json({ data: null, error: { code: 'FORBIDDEN', message: `Admin access required to delete ${table}.` } }, 403);
    }
    await ensureTableSchema(c.env.DB, table);
    const body = (await c.req.json().catch(() => ({}))) as {
      filters?: FilterItem[];
      select?: string;
    };
    const filters = body.filters ?? parseQueryPayload(c).filters;
    const bindings: unknown[] = [];
    const whereClauses: string[] = [];

    for (const f of filters) {
      const clause = buildFilterClause(f, bindings);
      if (clause) whereClauses.push(clause);
    }
    if (whereClauses.length === 0) {
      return c.json({ data: null, error: { code: 'MISSING_FILTER', message: 'Delete requires at least one filter' } }, 400);
    }
    if (ADMIN_SCOPED_TABLES.has(table) && !authUser.is_superadmin) {
      if (!authUser.tenant_id) {
        return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Tenant context required.' } }, 403);
      }
      whereClauses.push(`"tenant_id" = ?`);
      bindings.push(authUser.tenant_id);
    }

    const sql = `DELETE FROM "${table}" WHERE ${whereClauses.join(' AND ')} RETURNING *`;
    let res: D1Result<Record<string, unknown>>;
    try {
      res = await c.env.DB.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
    } catch (delErr) {
      if (!isMissingSchemaFeatureError(delErr)) throw delErr;
      await ensureTableSchema(c.env.DB, table, true);
      res = await c.env.DB.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
    }
    const rows = (res.results ?? []).map(hydrateRow);
    if ((table === 'festival_leaderboard_settings' || table === 'results') && rows.length > 0) {
      const deleteNow = new Date().toISOString();
      const sample = rows[0];
      const bumpTenant = String(sample.tenant_id || authUser.tenant_id || '');
      const bumpFestival = sample.festival_id ? String(sample.festival_id) : null;
      await bumpPublicSnapshotRevision(c.env.DB, bumpTenant, bumpFestival, deleteNow);
      if (table === 'results') {
        await syncTouchedResultItemsToTally(c.env.DB, rows, authUser.tenant_id ?? '', authUser.id, deleteNow);
      }
    }
    return c.json({ data: rows, error: null });
  } catch (err: any) {
    return c.json({ data: null, error: { code: 'DB_ERROR', message: err?.message || 'Delete failed' } }, 400);
  }
});
