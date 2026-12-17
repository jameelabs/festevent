-- Synchronize missing columns, unique indexes, and views onto existing D1 databases.
-- Note: For live databases upgraded automatically, runtime schemaSync.ts checks PRAGMA table_info
-- and adds missing columns/indexes idempotently without failing if columns already exist.

-- 1. festival_calendar
ALTER TABLE festival_calendar ADD COLUMN chest_number_template TEXT DEFAULT 'category';
ALTER TABLE festival_calendar ADD COLUMN gender_mode TEXT DEFAULT 'both';
ALTER TABLE festival_calendar ADD COLUMN team_leader_on_stage_locked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE festival_calendar ADD COLUMN team_leader_off_stage_locked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE festival_calendar ADD COLUMN team_leader_substitution_locked INTEGER NOT NULL DEFAULT 0;
UPDATE festival_calendar
SET chest_number_category_range = '100'
WHERE chest_number_category_range IS NULL OR TRIM(chest_number_category_range) IN ('', '{}');

-- 2. festival_teams
CREATE UNIQUE INDEX IF NOT EXISTS idx_festival_teams_festival_org
  ON festival_teams(festival_id, organisation_id);

-- 3. registrations, attendance & group_members
ALTER TABLE registrations ADD COLUMN checkin_status TEXT DEFAULT 'pending';
ALTER TABLE registrations ADD COLUMN checkin_cancelled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE attendance ADD COLUMN checkin_time TEXT DEFAULT '';
ALTER TABLE attendance ADD COLUMN checkin_method TEXT DEFAULT 'manual';
ALTER TABLE group_members ADD COLUMN member_order INTEGER DEFAULT 0;

-- 4. scoring_rules & scoring_criteria
ALTER TABLE scoring_rules ADD COLUMN event_name TEXT;
ALTER TABLE scoring_rules ADD COLUMN event_name_ml TEXT;
ALTER TABLE scoring_rules ADD COLUMN total_marks REAL DEFAULT 100;
ALTER TABLE scoring_rules ADD COLUMN time_limit TEXT;
ALTER TABLE scoring_rules ADD COLUMN guidelines TEXT;

ALTER TABLE scoring_criteria ADD COLUMN rule_id TEXT;
ALTER TABLE scoring_criteria ADD COLUMN marks REAL DEFAULT 25;

-- 5. festival_leaderboard_settings
ALTER TABLE festival_leaderboard_settings ADD COLUMN is_public_visible INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN auto_refresh_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE festival_leaderboard_settings ADD COLUMN auto_refresh_interval INTEGER NOT NULL DEFAULT 300;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_rank_movement INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_timestamps INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_grade_summary INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN is_frozen INTEGER NOT NULL DEFAULT 0;
ALTER TABLE festival_leaderboard_settings ADD COLUMN preview_visibility TEXT DEFAULT 'draft';
ALTER TABLE festival_leaderboard_settings ADD COLUMN poster_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN certificate_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN poster_top_count INTEGER NOT NULL DEFAULT 3;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_individual_rankings INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_competition_points_grades INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_competition_grades INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_competition_points INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_all_grade_winners INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_category_top_scorers INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN show_candidate_points_grades INTEGER NOT NULL DEFAULT 1;
ALTER TABLE festival_leaderboard_settings ADD COLUMN limit_public_results INTEGER NOT NULL DEFAULT 0;
ALTER TABLE festival_leaderboard_settings ADD COLUMN team_point_status TEXT;
ALTER TABLE festival_leaderboard_settings ADD COLUMN public_festival_name TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_fls_tenant_festival
  ON festival_leaderboard_settings(tenant_id, festival_id);

-- 6. poster_templates, generated_assets, generated_posters, poster_approval_requests
ALTER TABLE poster_templates ADD COLUMN aspect_ratio TEXT DEFAULT '1:1';
ALTER TABLE poster_templates ADD COLUMN layers TEXT DEFAULT '[]';
ALTER TABLE poster_templates ADD COLUMN field_mappings TEXT DEFAULT '{}';
ALTER TABLE poster_templates ADD COLUMN schema_version TEXT DEFAULT '1.0';
ALTER TABLE poster_templates ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE poster_templates ADD COLUMN status TEXT DEFAULT 'draft';
ALTER TABLE poster_templates ADD COLUMN category TEXT;
ALTER TABLE poster_templates ADD COLUMN background_transform TEXT;

ALTER TABLE generated_assets ADD COLUMN event_id TEXT;
ALTER TABLE generated_assets ADD COLUMN event_name TEXT;
ALTER TABLE generated_assets ADD COLUMN visibility_status TEXT DEFAULT 'published';
ALTER TABLE generated_assets ADD COLUMN is_current INTEGER NOT NULL DEFAULT 1;
ALTER TABLE generated_assets ADD COLUMN render_hash TEXT;
ALTER TABLE generated_assets ADD COLUMN result_no INTEGER;
ALTER TABLE generated_assets ADD COLUMN generation_id TEXT;
ALTER TABLE generated_assets ADD COLUMN updated_at TEXT;

ALTER TABLE generated_posters ADD COLUMN template_version INTEGER DEFAULT 1;
ALTER TABLE generated_posters ADD COLUMN file_url TEXT;
ALTER TABLE generated_posters ADD COLUMN object_key TEXT;
ALTER TABLE generated_posters ADD COLUMN leaderboard_snapshot TEXT DEFAULT '{}';

ALTER TABLE poster_approval_requests ADD COLUMN template_id TEXT;
ALTER TABLE poster_approval_requests ADD COLUMN updated_at TEXT;

-- 7. notifications, notification_logs, user_notification_tokens, admin_web_push_subscriptions
ALTER TABLE notifications ADD COLUMN message TEXT;
ALTER TABLE notifications ADD COLUMN type TEXT DEFAULT 'info';
ALTER TABLE notifications ADD COLUMN priority TEXT DEFAULT 'normal';

ALTER TABLE notification_logs ADD COLUMN notification_id TEXT;
ALTER TABLE notification_logs ADD COLUMN user_id TEXT;
ALTER TABLE notification_logs ADD COLUMN delivered_at TEXT;

ALTER TABLE user_notification_tokens ADD COLUMN device_type TEXT;
ALTER TABLE user_notification_tokens ADD COLUMN last_seen TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_notification_tokens_user_token
  ON user_notification_tokens(user_id, token);

ALTER TABLE admin_web_push_subscriptions ADD COLUMN subscription TEXT DEFAULT '{}';
ALTER TABLE admin_web_push_subscriptions ADD COLUMN updated_at TEXT;

-- 8. system_events, export_jobs, participant_unit_batches, participant_unit_audit_logs, file_metadata
ALTER TABLE system_events ADD COLUMN severity TEXT DEFAULT 'info';
ALTER TABLE system_events ADD COLUMN message TEXT;
ALTER TABLE system_events ADD COLUMN payload TEXT DEFAULT '{}';
ALTER TABLE system_events ADD COLUMN event_metadata TEXT DEFAULT '{}';

ALTER TABLE export_jobs ADD COLUMN progress REAL DEFAULT 0;
ALTER TABLE export_jobs ADD COLUMN retry_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE export_jobs ADD COLUMN error_message TEXT;
ALTER TABLE export_jobs ADD COLUMN payload TEXT DEFAULT '{}';

ALTER TABLE participant_unit_batches ADD COLUMN target_unit_id TEXT;
ALTER TABLE participant_unit_batches ADD COLUMN total_records INTEGER DEFAULT 0;
ALTER TABLE participant_unit_batches ADD COLUMN processed_count INTEGER DEFAULT 0;
ALTER TABLE participant_unit_batches ADD COLUMN last_processed_participant_id TEXT;
ALTER TABLE participant_unit_batches ADD COLUMN success_count INTEGER DEFAULT 0;
ALTER TABLE participant_unit_batches ADD COLUMN skipped_count INTEGER DEFAULT 0;
ALTER TABLE participant_unit_batches ADD COLUMN failed_count INTEGER DEFAULT 0;
ALTER TABLE participant_unit_batches ADD COLUMN notes TEXT;
ALTER TABLE participant_unit_batches ADD COLUMN started_at TEXT;
ALTER TABLE participant_unit_batches ADD COLUMN completed_at TEXT;

ALTER TABLE participant_unit_audit_logs ADD COLUMN old_unit_id TEXT;
ALTER TABLE participant_unit_audit_logs ADD COLUMN new_unit_id TEXT;
ALTER TABLE participant_unit_audit_logs ADD COLUMN changed_at TEXT;

ALTER TABLE file_metadata ADD COLUMN asset_type TEXT;

-- 9. Rebuild vw_public_schedule with item_name, scheduled_start, scheduled_end aliases
DROP VIEW IF EXISTS vw_public_schedule;
CREATE VIEW IF NOT EXISTS vw_public_schedule AS
SELECT
  s.id,
  s.tenant_id,
  s.festival_id,
  s.item_id,
  s.venue_id,
  s.start_time,
  s.end_time,
  s.start_time AS scheduled_start,
  s.end_time AS scheduled_end,
  s.status,
  s.is_postponed,
  i.item_code,
  COALESCE(i.item_name_en, i.item_name_ml) AS item_name,
  COALESCE(i.item_name_en, i.item_name_ml) AS item_name_en,
  i.item_name_ml,
  i.category_codes,
  i.item_type,
  i.participation_type,
  v.name AS venue_name,
  v.location AS venue_location
FROM schedules s
JOIN items i ON i.id = s.item_id
LEFT JOIN venues v ON v.id = s.venue_id
WHERE s.is_public_visible = 1;
