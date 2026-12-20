import type { D1DatabaseConnection } from '../types';

export interface ColumnMigrationSpec {
  name: string;
  definition: string;
}

export interface UniqueIndexSpec {
  name: string;
  columns: string[];
}

export const TABLE_CREATE_MIGRATIONS: Record<string, string[]> = {
  staged_program_results: [
    `CREATE TABLE IF NOT EXISTS staged_program_results (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      festival_id TEXT NOT NULL,
      item_id TEXT,
      item_code TEXT DEFAULT '',
      item_name TEXT NOT NULL,
      item_name_ml TEXT DEFAULT '',
      category_name TEXT DEFAULT 'General',
      is_group INTEGER NOT NULL DEFAULT 0,
      entries_json TEXT NOT NULL DEFAULT '[]',
      total_points REAL NOT NULL DEFAULT 0,
      winner_count INTEGER NOT NULL DEFAULT 0,
      workflow_stage TEXT NOT NULL DEFAULT 'waiting_list',
      tally_order INTEGER NOT NULL DEFAULT 0,
      reconciliation_status TEXT NOT NULL DEFAULT 'pending',
      reconciliation_notes TEXT DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'manual',
      batch_label TEXT DEFAULT '',
      created_by TEXT,
      moved_to_tally_at TEXT,
      reconciled_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_staged_program_results_scope ON staged_program_results(tenant_id, festival_id, workflow_stage)`,
  ],
};

export const TABLE_COLUMN_MIGRATIONS: Record<string, ColumnMigrationSpec[]> = {
  festival_calendar: [
    { name: 'general_category_enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'chest_number_category_range', definition: `TEXT DEFAULT '100'` },
    { name: 'chest_number_template', definition: `TEXT DEFAULT 'category'` },
    { name: 'gender_mode', definition: `TEXT DEFAULT 'both'` },
    { name: 'team_leader_on_stage_locked', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'team_leader_off_stage_locked', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'team_leader_substitution_locked', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'category_trophy_mode', definition: `TEXT DEFAULT 'standard'` },
    { name: 'program_intake_status', definition: `TEXT DEFAULT 'open'` },
  ],
  festival_categories: [
    { name: 'is_general', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'eligible_category_codes', definition: `TEXT NOT NULL DEFAULT '[]'` },
    { name: 'archived_at', definition: 'TEXT' },
  ],
  registrations: [
    { name: 'checkin_status', definition: `TEXT DEFAULT 'pending'` },
    { name: 'checkin_cancelled', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'general_division', definition: 'TEXT' },
    { name: 'raw_group_members', definition: `TEXT DEFAULT '[]'` },
    { name: 'substage_label', definition: 'TEXT' },
  ],
  attendance: [
    { name: 'checkin_time', definition: `TEXT DEFAULT ''` },
    { name: 'checkin_method', definition: `TEXT DEFAULT 'manual'` },
  ],
  tenants: [
    { name: 'access_disabled', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'access_disabled_reason', definition: 'TEXT' },
    { name: 'festival_template', definition: `TEXT NOT NULL DEFAULT 'festevent'` },
    { name: 'public_slug', definition: 'TEXT' },
    { name: 'subdomain', definition: 'TEXT' },
    { name: 'custom_domain', definition: 'TEXT' },
    { name: 'template_theme', definition: `TEXT NOT NULL DEFAULT 'apple-editorial'` },
    { name: 'site_tagline', definition: 'TEXT' },
    { name: 'site_venue', definition: 'TEXT' },
    { name: 'site_accent_color', definition: `TEXT NOT NULL DEFAULT '#007AFF'` },
    { name: 'site_logo_url', definition: 'TEXT' },
    { name: 'site_hero_image_url', definition: 'TEXT' },
    { name: 'site_config_json', definition: `TEXT NOT NULL DEFAULT '{}'` },
  ],
  organisations: [
    { name: 'admin_email', definition: 'TEXT' },
    { name: 'admin_password_temp', definition: 'TEXT' },
    { name: 'admin_internal_email', definition: 'TEXT' },
    { name: 'logo_url', definition: 'TEXT' },
    { name: 'archived_at', definition: 'TEXT' },
  ],
  profiles: [
    { name: 'notification_enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'team_leader_code', definition: 'TEXT' },
    { name: 'team_leader_email', definition: 'TEXT' },
    { name: 'organisation_id', definition: 'TEXT' },
  ],
  tenant_feature_settings: [
    { name: 'criteria_scoring_enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'main_admin_dashboard_enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'category_trophy_mode', definition: `TEXT NOT NULL DEFAULT 'standard'` },
  ],
  items: [
    { name: 'group_min_members', definition: 'INTEGER DEFAULT 1' },
    { name: 'group_max_members', definition: 'INTEGER DEFAULT 1' },
    { name: 'max_participants_per_team', definition: 'INTEGER DEFAULT 2' },
    { name: 'level_availability', definition: `TEXT DEFAULT '[]'` },
    { name: 'custom_rules', definition: `TEXT DEFAULT '{}'` },
    { name: 'source', definition: `TEXT DEFAULT 'manual'` },
  ],
  schedules: [
    { name: 'expected_judge_count', definition: 'INTEGER DEFAULT 3' },
    { name: 'official_participant_bracket', definition: 'TEXT' },
    { name: 'is_shuffle_locked', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'shuffle_locked_at', definition: 'TEXT' },
    { name: 'shuffle_locked_by', definition: 'TEXT' },
    { name: 'is_public_visible', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'is_postponed', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'substage_config', definition: `TEXT DEFAULT '[]'` },
    { name: 'notification_sent', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'bulk_break_context', definition: `TEXT DEFAULT '{}'` },
  ],
  results: [
    { name: 'result_status', definition: `TEXT DEFAULT 'draft'` },
    { name: 'public_visible', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'public_result_no', definition: 'INTEGER' },
    { name: 'points_config_version', definition: 'INTEGER DEFAULT 1' },
    { name: 'points_calculation', definition: `TEXT DEFAULT '{}'` },
    { name: 'audit_log', definition: `TEXT DEFAULT '[]'` },
  ],
  group_members: [
    { name: 'member_order', definition: 'INTEGER DEFAULT 0' },
    { name: 'is_locked', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  scoring_rules: [
    { name: 'event_name', definition: 'TEXT' },
    { name: 'event_name_ml', definition: 'TEXT' },
    { name: 'total_marks', definition: 'REAL DEFAULT 100' },
    { name: 'time_limit', definition: 'TEXT' },
    { name: 'guidelines', definition: 'TEXT' },
  ],
  scoring_criteria: [
    { name: 'scoring_rule_id', definition: 'TEXT' },
    { name: 'rule_id', definition: 'TEXT' },
    { name: 'item_id', definition: 'TEXT' },
    { name: 'max_score', definition: 'REAL NOT NULL DEFAULT 25' },
    { name: 'marks', definition: 'REAL DEFAULT 25' },
    { name: 'weight', definition: 'REAL DEFAULT 1' },
    { name: 'sort_order', definition: 'INTEGER DEFAULT 0' },
  ],
  festival_leaderboard_settings: [
    { name: 'public_enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'is_public_visible', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'ranking_mode', definition: `TEXT NOT NULL DEFAULT 'ALL'` },
    { name: 'item_limit', definition: 'INTEGER' },
    { name: 'auto_refresh_enabled', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'auto_refresh_interval', definition: 'INTEGER NOT NULL DEFAULT 300' },
    { name: 'show_rank_movement', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_timestamps', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_grade_summary', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'is_frozen', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'preview_visibility', definition: `TEXT DEFAULT 'draft'` },
    { name: 'poster_enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'certificate_enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'poster_top_count', definition: 'INTEGER NOT NULL DEFAULT 3' },
    { name: 'show_individual_rankings', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_competition_points_grades', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_competition_grades', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_competition_points', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_all_grade_winners', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_category_top_scorers', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_candidate_points_grades', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'limit_public_results', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'team_point_status', definition: 'TEXT' },
    { name: 'public_festival_name', definition: 'TEXT' },
  ],
  poster_templates: [
    { name: 'aspect_ratio', definition: `TEXT DEFAULT '1:1'` },
    { name: 'layers', definition: `TEXT DEFAULT '[]'` },
    { name: 'field_mappings', definition: `TEXT DEFAULT '{}'` },
    { name: 'schema_version', definition: `TEXT DEFAULT '1.0'` },
    { name: 'version', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'status', definition: `TEXT DEFAULT 'draft'` },
    { name: 'category', definition: 'TEXT' },
    { name: 'background_transform', definition: 'TEXT' },
  ],
  generated_assets: [
    { name: 'event_id', definition: 'TEXT' },
    { name: 'event_name', definition: 'TEXT' },
    { name: 'visibility_status', definition: `TEXT DEFAULT 'published'` },
    { name: 'is_current', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'render_hash', definition: 'TEXT' },
    { name: 'result_no', definition: 'INTEGER' },
    { name: 'generation_id', definition: 'TEXT' },
    { name: 'updated_at', definition: 'TEXT' },
  ],
  generated_posters: [
    { name: 'template_version', definition: 'INTEGER DEFAULT 1' },
    { name: 'file_url', definition: 'TEXT' },
    { name: 'object_key', definition: 'TEXT' },
    { name: 'leaderboard_snapshot', definition: `TEXT DEFAULT '{}'` },
  ],
  poster_approval_requests: [
    { name: 'template_id', definition: 'TEXT' },
    { name: 'updated_at', definition: 'TEXT' },
  ],
  notifications: [
    { name: 'message', definition: 'TEXT' },
    { name: 'type', definition: `TEXT DEFAULT 'info'` },
    { name: 'priority', definition: `TEXT DEFAULT 'normal'` },
  ],
  notification_logs: [
    { name: 'notification_id', definition: 'TEXT' },
    { name: 'user_id', definition: 'TEXT' },
    { name: 'delivered_at', definition: 'TEXT' },
  ],
  user_notification_tokens: [
    { name: 'device_type', definition: 'TEXT' },
    { name: 'last_seen', definition: 'TEXT' },
  ],
  admin_web_push_subscriptions: [
    { name: 'subscription', definition: `TEXT DEFAULT '{}'` },
    { name: 'updated_at', definition: 'TEXT' },
  ],
  system_events: [
    { name: 'severity', definition: `TEXT DEFAULT 'info'` },
    { name: 'message', definition: 'TEXT' },
    { name: 'payload', definition: `TEXT DEFAULT '{}'` },
    { name: 'event_metadata', definition: `TEXT DEFAULT '{}'` },
  ],
  export_jobs: [
    { name: 'progress', definition: 'REAL DEFAULT 0' },
    { name: 'retry_count', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'error_message', definition: 'TEXT' },
    { name: 'payload', definition: `TEXT DEFAULT '{}'` },
  ],
  participants: [
    { name: 'lock_reason', definition: 'TEXT' },
    { name: 'lock_scope', definition: 'TEXT' },
    { name: 'rejection_reason', definition: 'TEXT' },
    { name: 'education_type', definition: 'TEXT' },
    { name: 'plagiarism_ban_until', definition: 'TEXT' },
    { name: 'registered_by', definition: 'TEXT' },
  ],
  import_sessions: [
    { name: 'import_type', definition: `TEXT NOT NULL DEFAULT 'general'` },
    { name: 'filename', definition: 'TEXT' },
    { name: 'participants_count', definition: 'INTEGER DEFAULT 0' },
    { name: 'registrations_count', definition: 'INTEGER DEFAULT 0' },
    { name: 'skipped_count', definition: 'INTEGER DEFAULT 0' },
    { name: 'error_count', definition: 'INTEGER DEFAULT 0' },
    { name: 'report_json', definition: `TEXT DEFAULT '{}'` },
    { name: 'completed_at', definition: 'TEXT' },
  ],
  participant_unit_batches: [
    { name: 'target_unit_id', definition: 'TEXT' },
    { name: 'total_records', definition: 'INTEGER DEFAULT 0' },
    { name: 'processed_count', definition: 'INTEGER DEFAULT 0' },
    { name: 'last_processed_participant_id', definition: 'TEXT' },
    { name: 'success_count', definition: 'INTEGER DEFAULT 0' },
    { name: 'skipped_count', definition: 'INTEGER DEFAULT 0' },
    { name: 'failed_count', definition: 'INTEGER DEFAULT 0' },
    { name: 'skip_reasons', definition: `TEXT DEFAULT '[]'` },
    { name: 'notes', definition: 'TEXT' },
    { name: 'started_at', definition: 'TEXT' },
    { name: 'completed_at', definition: 'TEXT' },
  ],
  participant_unit_audit_logs: [
    { name: 'old_unit_id', definition: 'TEXT' },
    { name: 'new_unit_id', definition: 'TEXT' },
    { name: 'is_reverted', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'reverted_at', definition: 'TEXT' },
    { name: 'changed_by', definition: 'TEXT' },
    { name: 'changed_at', definition: 'TEXT' },
  ],
  file_metadata: [
    { name: 'asset_type', definition: 'TEXT' },
  ],
  points_config: [
    { name: 'config_version', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'individual_first', definition: 'REAL DEFAULT 5' },
    { name: 'individual_second', definition: 'REAL DEFAULT 3' },
    { name: 'individual_third', definition: 'REAL DEFAULT 1' },
    { name: 'group_first', definition: 'REAL DEFAULT 10' },
    { name: 'group_second', definition: 'REAL DEFAULT 6' },
    { name: 'group_third', definition: 'REAL DEFAULT 3' },
    { name: 'grade_a_plus', definition: 'REAL DEFAULT 5' },
    { name: 'grade_a', definition: 'REAL DEFAULT 3' },
    { name: 'grade_b', definition: 'REAL DEFAULT 1' },
    { name: 'grade_c', definition: 'REAL DEFAULT 0' },
    { name: 'thresholds', definition: `TEXT DEFAULT '{"A+":80,"A":70,"B":60,"C":50}'` },
    { name: 'config_json', definition: `TEXT DEFAULT '{}'` },
    { name: 'change_reason', definition: 'TEXT' },
    { name: 'created_at', definition: `TEXT DEFAULT ''` },
    { name: 'updated_at', definition: `TEXT DEFAULT ''` },
  ],
  points_config_versions: [
    { name: 'config_snapshot', definition: `TEXT DEFAULT '{}'` },
    { name: 'change_reason', definition: 'TEXT' },
    { name: 'created_by', definition: 'TEXT' },
    { name: 'created_at', definition: `TEXT DEFAULT ''` },
  ],
  staged_program_results: [
    { name: 'item_id', definition: 'TEXT' },
    { name: 'item_code', definition: `TEXT DEFAULT ''` },
    { name: 'item_name_ml', definition: `TEXT DEFAULT ''` },
    { name: 'category_name', definition: `TEXT DEFAULT 'General'` },
    { name: 'is_group', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'entries_json', definition: `TEXT NOT NULL DEFAULT '[]'` },
    { name: 'total_points', definition: 'REAL NOT NULL DEFAULT 0' },
    { name: 'winner_count', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'workflow_stage', definition: `TEXT NOT NULL DEFAULT 'waiting_list'` },
    { name: 'tally_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'reconciliation_status', definition: `TEXT NOT NULL DEFAULT 'pending'` },
    { name: 'reconciliation_notes', definition: `TEXT DEFAULT ''` },
    { name: 'source_type', definition: `TEXT NOT NULL DEFAULT 'manual'` },
    { name: 'batch_label', definition: `TEXT DEFAULT ''` },
    { name: 'created_by', definition: 'TEXT' },
    { name: 'moved_to_tally_at', definition: 'TEXT' },
    { name: 'reconciled_at', definition: 'TEXT' },
    { name: 'updated_at', definition: `TEXT DEFAULT ''` },
  ],
};

export const TABLE_UNIQUE_INDEX_MIGRATIONS: Record<string, UniqueIndexSpec[]> = {
  festival_teams: [
    { name: 'idx_festival_teams_festival_org', columns: ['festival_id', 'organisation_id'] },
  ],
  festival_leaderboard_settings: [
    { name: 'idx_fls_tenant_festival', columns: ['tenant_id', 'festival_id'] },
  ],
  user_notification_tokens: [
    { name: 'idx_user_notification_tokens_user_token', columns: ['user_id', 'token'] },
  ],
};

const syncedTables = new Set<string>();
const inFlightSync = new Map<string, Promise<void>>();
let allSchemasSynced = false;
let inFlightAllSync: Promise<void> | null = null;

export function resetSchemaSyncCache(): void {
  syncedTables.clear();
  inFlightSync.clear();
  allSchemasSynced = false;
  inFlightAllSync = null;
}

export function isMissingSchemaFeatureError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? '');
  return (
    /no such table/i.test(message) ||
    /no such column/i.test(message) ||
    /has no column named/i.test(message) ||
    /ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint/i.test(message)
  );
}

async function createUniqueIndexSafely(
  db: D1DatabaseConnection,
  table: string,
  spec: UniqueIndexSpec,
): Promise<void> {
  const colsSql = spec.columns.map((col) => `"${col}"`).join(', ');
  const createSql = `CREATE UNIQUE INDEX IF NOT EXISTS "${spec.name}" ON "${table}"(${colsSql})`;
  try {
    await db.prepare(createSql).run();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err ?? '');
    if (/UNIQUE constraint failed/i.test(message)) {
      // Remove older duplicate rows preserving the newest rowid before creating the unique index.
      const dedupeSql = `DELETE FROM "${table}" WHERE rowid NOT IN (SELECT MAX(rowid) FROM "${table}" GROUP BY ${colsSql})`;
      await db.prepare(dedupeSql).run();
      await db.prepare(createSql).run();
    } else if (/no such table/i.test(message)) {
      return;
    } else {
      throw err;
    }
  }
}

export async function ensureTableSchema(
  db: D1DatabaseConnection,
  table: string,
  force = false,
): Promise<void> {
  const createStatements = TABLE_CREATE_MIGRATIONS[table];
  const columnSpecs = TABLE_COLUMN_MIGRATIONS[table];
  const indexSpecs = TABLE_UNIQUE_INDEX_MIGRATIONS[table];
  if (!createStatements && !columnSpecs && !indexSpecs) return;

  if (!force && syncedTables.has(table)) return;
  if (!force && inFlightSync.has(table)) {
    await inFlightSync.get(table);
    return;
  }

  const run = (async () => {
    try {
      if (createStatements && createStatements.length > 0) {
        for (const ddl of createStatements) {
          await db.prepare(ddl).run();
        }
      }
      if (columnSpecs && columnSpecs.length > 0) {
        const info = await db.prepare(`PRAGMA table_info('${table}')`).all<{ name: string }>();
        const existingCols = new Set((info.results ?? []).map((col) => String(col.name)));
        if (existingCols.size > 0) {
          for (const spec of columnSpecs) {
            if (existingCols.has(spec.name)) continue;
            try {
              await db.prepare(`ALTER TABLE "${table}" ADD COLUMN "${spec.name}" ${spec.definition}`).run();
              existingCols.add(spec.name);
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err ?? '');
              if (!/duplicate column name/i.test(msg)) {
                throw err;
              }
            }
          }

          if (table === 'festival_calendar' && existingCols.has('chest_number_category_range')) {
            await db
              .prepare(
                `UPDATE festival_calendar SET chest_number_category_range = '100' WHERE chest_number_category_range IS NULL OR TRIM(chest_number_category_range) IN ('', '{}')`,
              )
              .run();
          }
        }
      }

      if (indexSpecs && indexSpecs.length > 0) {
        for (const spec of indexSpecs) {
          await createUniqueIndexSafely(db, table, spec);
        }
      }

      syncedTables.add(table);
    } finally {
      inFlightSync.delete(table);
    }
  })();

  inFlightSync.set(table, run);
  await run;
}

export async function ensureAllSchemas(
  db: D1DatabaseConnection,
  force = false,
): Promise<void> {
  if (!force && allSchemasSynced) return;
  if (!force && inFlightAllSync) {
    await inFlightAllSync;
    return;
  }

  const allTables = Array.from(
    new Set([
      ...Object.keys(TABLE_CREATE_MIGRATIONS),
      ...Object.keys(TABLE_COLUMN_MIGRATIONS),
      ...Object.keys(TABLE_UNIQUE_INDEX_MIGRATIONS),
    ]),
  );

  const run = (async () => {
    try {
      for (const table of allTables) {
        await ensureTableSchema(db, table, force);
      }
      allSchemasSynced = true;
    } finally {
      inFlightAllSync = null;
    }
  })();

  inFlightAllSync = run;
  await run;
}

export async function withSchemaSyncRetry<T>(
  db: D1DatabaseConnection,
  operation: () => Promise<T>,
  preferredTables?: string[],
): Promise<T> {
  if (preferredTables && preferredTables.length > 0) {
    for (const table of preferredTables) {
      await ensureTableSchema(db, table);
    }
  }
  try {
    return await operation();
  } catch (err) {
    if (!isMissingSchemaFeatureError(err)) {
      throw err;
    }
    await ensureAllSchemas(db, true);
    return await operation();
  }
}
