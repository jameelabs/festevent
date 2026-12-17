import { Hono } from 'hono';
import type { AppContext, D1DatabaseConnection } from '../types';
import { generateUuid } from '../utils/crypto';
import {
  ensureOrganisationsTenantIdNullable,
  isOrganisationsTenantNotNullError,
  resolveOrganisationInsertTenantId,
} from '../utils/organisations';

export const dbRoutes = new Hono<AppContext>();

const ALLOWED_TABLES = new Set([
  'users',
  'sessions',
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
]);

const BOOLEAN_COLUMNS = new Set([
  'is_active',
  'is_general',
  'is_superadmin',
  'notification_enabled',
  'access_disabled',
  'general_category_enabled',
  'is_verified',
  'is_locked',
  'is_terminated',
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
  'show_item_results',
  'show_participant_standings',
  'show_schedule_public',
  'show_media_public',
  'show_candidate_search',
  'is_read',
  'is_completed',
  'criteria_scoring_enabled',
  'main_admin_dashboard_enabled',
]);

let festivalCategoriesMigrated = false;

async function ensureFestivalCategoriesGeneralColumns(db: D1DatabaseConnection) {
  if (festivalCategoriesMigrated) return;
  try {
    const info = await db.prepare(`PRAGMA table_info('festival_categories')`).all<{ name: string }>();
    const cols = new Set((info.results ?? []).map((r) => String(r.name)));
    if (!cols.has('is_general')) {
      await db.prepare(`ALTER TABLE festival_categories ADD COLUMN is_general INTEGER NOT NULL DEFAULT 0`).run();
    }
    if (!cols.has('eligible_category_codes')) {
      await db.prepare(`ALTER TABLE festival_categories ADD COLUMN eligible_category_codes TEXT NOT NULL DEFAULT '[]'`).run();
    }
    festivalCategoriesMigrated = true;
  } catch {
    // Ignore if already migrated concurrently
  }
}

const IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function assertValidTable(table: string): string {
  if (table === 'system_api_keys') {
    throw new Error('Direct access to system_api_keys is disabled; use /api/ai/keys.');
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

export function hydrateRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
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
    if (table === 'festival_categories') {
      await ensureFestivalCategoriesGeneralColumns(c.env.DB);
    }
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

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    let totalCount: number | null = null;
    if (q.head) {
      const countRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM "${table}" ${whereSql}`)
        .bind(...bindings)
        .first<{ cnt: number }>();
      totalCount = Number(countRow?.cnt ?? 0);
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
    const selectStatement = c.env.DB.prepare(sql).bind(...bindings);
    let rowsResult: D1Result<Record<string, unknown>>;
    if (q.count === 'exact') {
      const [countResult, selectResult] = await c.env.DB.batch<Record<string, unknown>>([
        c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM "${table}" ${whereSql}`).bind(...bindings),
        selectStatement,
      ]);
      const countRow = countResult.results[0] as { cnt: number } | undefined;
      totalCount = Number(countRow?.cnt ?? 0);
      rowsResult = selectResult;
    } else {
      rowsResult = await selectStatement.all<Record<string, unknown>>();
    }
    let rows = (rowsResult.results ?? []).map(hydrateRow);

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
    if (table === 'festival_categories') {
      await ensureFestivalCategoriesGeneralColumns(c.env.DB);
    }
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
    if (table === 'organisations' && !authUser) {
      return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication required to create organisations.' } }, 401);
    }

    const statements: D1PreparedStatement[] = [];
    const now = new Date().toISOString();

    for (const rawRow of rowsToInsert) {
      const row: Record<string, unknown> = { ...rawRow };
      if (!row.id && table !== 'tenant_feature_settings' && table !== 'storage_objects') {
        row.id = generateUuid();
      }
      if (table === 'festival_calendar' && !row.created_at) {
        row.created_at = now;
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
      } else {
        throw batchErr;
      }
    }
    const insertedRows = insertResults.flatMap((result) => (result.results ?? []).map(hydrateRow));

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

// PATCH /api/db/:table
dbRoutes.patch('/:table', async (c) => {
  try {
    const table = assertValidTable(c.req.param('table'));
    if (table === 'festival_categories') {
      await ensureFestivalCategoriesGeneralColumns(c.env.DB);
    }
    const body = (await c.req.json().catch(() => ({}))) as {
      values?: Record<string, unknown>;
      filters?: FilterItem[];
      select?: string;
      single?: boolean;
      maybeSingle?: boolean;
    };

    const updates = body.values ?? {};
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

    const sql = `UPDATE "${table}" SET ${setSql} WHERE ${whereClauses.join(' AND ')} RETURNING *`;
    const res = await c.env.DB.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
    let rows = (res.results ?? []).map(hydrateRow);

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
});

// DELETE /api/db/:table
dbRoutes.delete('/:table', async (c) => {
  try {
    const table = assertValidTable(c.req.param('table'));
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

    const sql = `DELETE FROM "${table}" WHERE ${whereClauses.join(' AND ')} RETURNING *`;
    const res = await c.env.DB.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
    const rows = (res.results ?? []).map(hydrateRow);
    return c.json({ data: rows, error: null });
  } catch (err: any) {
    return c.json({ data: null, error: { code: 'DB_ERROR', message: err?.message || 'Delete failed' } }, 400);
  }
});
