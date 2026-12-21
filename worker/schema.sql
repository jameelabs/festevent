-- Festevent Cloudflare D1 (SQLite) Complete Schema
-- Complete relational tables, indexes, views, and operational stores for Festevent.

PRAGMA foreign_keys = ON;

-- ============================================================================
-- 1. AUTHENTICATION & SESSIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  username TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  is_active INTEGER NOT NULL DEFAULT 1,
  email_confirmed_at TEXT,
  user_metadata TEXT DEFAULT '{}',
  app_metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_refresh_hash ON sessions(refresh_token_hash);

-- ============================================================================
-- 2. TENANCY, ORGANISATIONS & PROFILES
-- ============================================================================

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  org_type TEXT NOT NULL DEFAULT 'campus',
  subscription_status TEXT NOT NULL DEFAULT 'active',
  subscription_end TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  organisation_id TEXT,
  access_disabled INTEGER NOT NULL DEFAULT 0,
  access_disabled_reason TEXT,
  festival_template TEXT NOT NULL DEFAULT 'festevent',
  public_slug TEXT UNIQUE,
  subdomain TEXT UNIQUE,
  custom_domain TEXT,
  template_theme TEXT NOT NULL DEFAULT 'apple-editorial',
  site_tagline TEXT,
  site_venue TEXT,
  site_accent_color TEXT NOT NULL DEFAULT '#007AFF',
  site_logo_url TEXT,
  site_hero_image_url TEXT,
  site_config_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS organisations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  org_type TEXT NOT NULL DEFAULT 'unit',
  parent_id TEXT,
  code TEXT,
  admin_email TEXT,
  admin_password_temp TEXT,
  admin_internal_email TEXT,
  logo_url TEXT,
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_organisations_tenant ON organisations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_organisations_parent ON organisations(parent_id);

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  full_name TEXT,
  phone TEXT,
  email TEXT,
  is_superadmin INTEGER NOT NULL DEFAULT 0,
  notification_enabled INTEGER NOT NULL DEFAULT 1,
  team_leader_code TEXT,
  team_leader_email TEXT,
  organisation_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_profiles_tenant ON profiles(tenant_id);

CREATE TABLE IF NOT EXISTS tenant_feature_settings (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  settings_json TEXT NOT NULL DEFAULT '{}',
  criteria_scoring_enabled INTEGER NOT NULL DEFAULT 1,
  main_admin_dashboard_enabled INTEGER NOT NULL DEFAULT 1,
  category_trophy_mode TEXT NOT NULL DEFAULT 'standard',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS tenant_audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  details TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- 3. FESTIVAL CALENDAR, CATEGORIES & TEAMS
-- ============================================================================

CREATE TABLE IF NOT EXISTS festival_calendar (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_year INTEGER NOT NULL DEFAULT 2026,
  level TEXT NOT NULL DEFAULT 'campus',
  custom_name TEXT,
  start_date TEXT,
  end_date TEXT,
  registration_open TEXT,
  registration_close TEXT,
  result_publish_date TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  source TEXT DEFAULT 'manual',
  festival_template TEXT DEFAULT 'festevent',
  general_category_enabled INTEGER NOT NULL DEFAULT 1,
  chest_number_category_range TEXT DEFAULT '100',
  chest_number_template TEXT DEFAULT 'category',
  gender_mode TEXT DEFAULT 'both',
  team_leader_on_stage_locked INTEGER NOT NULL DEFAULT 0,
  team_leader_off_stage_locked INTEGER NOT NULL DEFAULT 0,
  team_leader_substitution_locked INTEGER NOT NULL DEFAULT 0,
  category_trophy_mode TEXT DEFAULT 'standard',
  program_intake_status TEXT DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_festival_calendar_tenant ON festival_calendar(tenant_id, is_active);

CREATE TABLE IF NOT EXISTS festival_categories (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT NOT NULL REFERENCES festival_calendar(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  is_general INTEGER NOT NULL DEFAULT 0,
  eligible_category_codes TEXT NOT NULL DEFAULT '[]',
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_festival_categories_festival ON festival_categories(festival_id, sort_order);

CREATE TABLE IF NOT EXISTS festival_teams (
  id TEXT PRIMARY KEY,
  parent_tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT NOT NULL REFERENCES festival_calendar(id) ON DELETE CASCADE,
  organisation_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  is_active INTEGER NOT NULL DEFAULT 1,
  portal_primary_color TEXT DEFAULT '#0073EA',
  portal_accent_color TEXT DEFAULT '#00C875',
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_festival_teams_festival ON festival_teams(festival_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_festival_teams_festival_org ON festival_teams(festival_id, organisation_id);

CREATE TABLE IF NOT EXISTS team_leader_assignments (
  id TEXT PRIMARY KEY,
  festival_team_id TEXT NOT NULL REFERENCES festival_teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active',
  assigned_by TEXT,
  assigned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  valid_from TEXT,
  valid_until TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_team_leader_assignments_user ON team_leader_assignments(user_id, status);

CREATE TABLE IF NOT EXISTS team_leader_program_completions (
  id TEXT PRIMARY KEY,
  festival_team_id TEXT NOT NULL,
  festival_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  category_code TEXT NOT NULL DEFAULT 'GEN',
  is_completed INTEGER NOT NULL DEFAULT 1,
  completed_by TEXT,
  completed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS team_substitution_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT NOT NULL,
  festival_team_id TEXT,
  registration_id TEXT NOT NULL,
  item_id TEXT,
  old_participant_id TEXT,
  new_participant_id TEXT,
  request_type TEXT NOT NULL DEFAULT 'individual',
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  requested_by TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- 4. COMPETITIONS, PARTICIPANTS & REGISTRATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT NOT NULL REFERENCES festival_calendar(id) ON DELETE CASCADE,
  item_code TEXT NOT NULL,
  item_name_ml TEXT NOT NULL,
  item_name_en TEXT,
  item_type TEXT DEFAULT 'stage',
  participation_type TEXT NOT NULL DEFAULT 'individual',
  category_codes TEXT NOT NULL DEFAULT '[]',
  gender TEXT DEFAULT 'all',
  duration_minutes INTEGER DEFAULT 10,
  group_min_members INTEGER DEFAULT 1,
  group_max_members INTEGER DEFAULT 1,
  max_participants_per_team INTEGER DEFAULT 2,
  level_availability TEXT DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  custom_rules TEXT DEFAULT '{}',
  source TEXT DEFAULT 'manual',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_items_festival ON items(festival_id, is_active);
CREATE INDEX IF NOT EXISTS idx_items_tenant ON items(tenant_id);

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT NOT NULL REFERENCES festival_calendar(id) ON DELETE CASCADE,
  organisation_id TEXT REFERENCES organisations(id) ON DELETE SET NULL,
  user_id TEXT,
  name TEXT NOT NULL,
  gender TEXT DEFAULT 'male',
  dob TEXT,
  category_code TEXT NOT NULL DEFAULT 'GEN',
  photo_url TEXT,
  chest_number TEXT,
  unique_code TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  phone TEXT,
  email TEXT,
  org_name TEXT,
  age INTEGER,
  class_std TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0,
  is_locked INTEGER NOT NULL DEFAULT 0,
  lock_reason TEXT,
  lock_scope TEXT,
  is_terminated INTEGER NOT NULL DEFAULT 0,
  termination_reason TEXT,
  rejection_reason TEXT,
  education_type TEXT,
  plagiarism_ban_until TEXT,
  registered_by TEXT,
  profile_slug TEXT UNIQUE,
  profile_bio TEXT,
  public_profile_enabled INTEGER NOT NULL DEFAULT 1,
  show_organisation_public INTEGER NOT NULL DEFAULT 1,
  profile_photo_object_key TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_participants_festival ON participants(festival_id);
CREATE INDEX IF NOT EXISTS idx_participants_tenant ON participants(tenant_id);
CREATE INDEX IF NOT EXISTS idx_participants_org ON participants(organisation_id);
CREATE INDEX IF NOT EXISTS idx_participants_chest ON participants(festival_id, chest_number);
CREATE INDEX IF NOT EXISTS idx_participants_slug ON participants(profile_slug);

CREATE TABLE IF NOT EXISTS registrations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT NOT NULL REFERENCES festival_calendar(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  participant_id TEXT REFERENCES participants(id) ON DELETE CASCADE,
  group_leader_participant_id TEXT REFERENCES participants(id) ON DELETE SET NULL,
  organisation_id TEXT REFERENCES organisations(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'approved',
  approved_by TEXT,
  code_letter TEXT,
  is_group_registration INTEGER NOT NULL DEFAULT 0,
  entry_kind TEXT DEFAULT 'individual',
  entry_chest_number TEXT,
  level TEXT DEFAULT 'campus',
  is_locked INTEGER NOT NULL DEFAULT 0,
  is_verified INTEGER NOT NULL DEFAULT 0,
  general_division TEXT,
  raw_group_members TEXT DEFAULT '[]',
  substage_label TEXT,
  checkin_status TEXT DEFAULT 'pending',
  checkin_cancelled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_registrations_festival ON registrations(festival_id);
CREATE INDEX IF NOT EXISTS idx_registrations_item ON registrations(item_id);
CREATE INDEX IF NOT EXISTS idx_registrations_participant ON registrations(participant_id);
CREATE INDEX IF NOT EXISTS idx_registrations_org ON registrations(organisation_id);

CREATE TABLE IF NOT EXISTS group_members (
  id TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  member_order INTEGER DEFAULT 0,
  is_locked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_group_members_reg ON group_members(registration_id);
CREATE INDEX IF NOT EXISTS idx_group_members_part ON group_members(participant_id);

-- ============================================================================
-- 5. VENUES, SCHEDULES, ATTENDANCE & TOPICS
-- ============================================================================

CREATE TABLE IF NOT EXISTS venues (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT REFERENCES festival_calendar(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  venue_type TEXT DEFAULT 'stage',
  capacity INTEGER DEFAULT 100,
  location TEXT,
  stage_pin TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_venues_tenant ON venues(tenant_id);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT NOT NULL REFERENCES festival_calendar(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  venue_id TEXT REFERENCES venues(id) ON DELETE SET NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  judge_panel_id TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',
  buffer_minutes INTEGER DEFAULT 5,
  expected_judge_count INTEGER DEFAULT 3,
  official_participant_bracket TEXT,
  is_shuffle_locked INTEGER NOT NULL DEFAULT 0,
  shuffle_locked_at TEXT,
  shuffle_locked_by TEXT,
  is_public_visible INTEGER NOT NULL DEFAULT 1,
  is_postponed INTEGER NOT NULL DEFAULT 0,
  substage_config TEXT DEFAULT '[]',
  notification_sent INTEGER NOT NULL DEFAULT 0,
  bulk_break_context TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_schedules_festival ON schedules(festival_id, start_time);
CREATE INDEX IF NOT EXISTS idx_schedules_venue ON schedules(venue_id);
CREATE INDEX IF NOT EXISTS idx_schedules_item ON schedules(item_id);

CREATE TABLE IF NOT EXISTS attendance (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  schedule_id TEXT NOT NULL,
  checkin_time TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  checkin_method TEXT DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'present'
);

CREATE INDEX IF NOT EXISTS idx_attendance_schedule ON attendance(schedule_id);

CREATE TABLE IF NOT EXISTS schedule_topics (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  topic_text TEXT NOT NULL,
  topic_number INTEGER DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  is_drawn INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS schedule_topic_draws (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  topic_id TEXT REFERENCES schedule_topics(id) ON DELETE SET NULL,
  registration_id TEXT,
  display_state TEXT DEFAULT 'idle',
  is_paused INTEGER NOT NULL DEFAULT 0,
  drawn_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- 6. JUDGING, TOKENS, MARKS, SCORING & GRACE MARKS
-- ============================================================================

CREATE TABLE IF NOT EXISTS judges (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT REFERENCES festival_calendar(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  specialization TEXT DEFAULT '[]',
  login_user_id TEXT,
  handbook_received INTEGER NOT NULL DEFAULT 0,
  is_approved INTEGER NOT NULL DEFAULT 1,
  login_pin TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_judges_tenant ON judges(tenant_id);

CREATE TABLE IF NOT EXISTS schedule_judge_assignments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  judge_id TEXT NOT NULL REFERENCES judges(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active',
  assigned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  assigned_by TEXT,
  removed_at TEXT,
  removed_by TEXT,
  removal_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_sja_schedule ON schedule_judge_assignments(schedule_id, status);

CREATE TABLE IF NOT EXISTS judge_tokens (
  id TEXT PRIMARY KEY,
  judge_id TEXT NOT NULL REFERENCES judges(id) ON DELETE CASCADE,
  schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL,
  created_by TEXT,
  token TEXT NOT NULL UNIQUE,
  token_hash TEXT,
  is_used INTEGER NOT NULL DEFAULT 0,
  used_at TEXT,
  expires_at TEXT NOT NULL,
  is_revoked INTEGER NOT NULL DEFAULT 0,
  revoked_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  device_id TEXT,
  device_info TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_judge_tokens_token ON judge_tokens(token);
CREATE INDEX IF NOT EXISTS idx_judge_tokens_schedule ON judge_tokens(schedule_id);

CREATE TABLE IF NOT EXISTS judge_activity_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  judge_id TEXT,
  schedule_id TEXT,
  token_id TEXT,
  action TEXT NOT NULL,
  details TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS mark_entries (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  judge_id TEXT NOT NULL REFERENCES judges(id) ON DELETE CASCADE,
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  criteria_scores TEXT DEFAULT '{}',
  total_mark REAL NOT NULL DEFAULT 0,
  is_draft INTEGER NOT NULL DEFAULT 1,
  is_final INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT,
  entry_mode_snapshot TEXT DEFAULT 'criteria',
  max_mark_snapshot REAL DEFAULT 100,
  criteria_snapshot TEXT DEFAULT '[]',
  token_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(schedule_id, judge_id, registration_id)
);

CREATE INDEX IF NOT EXISTS idx_mark_entries_schedule ON mark_entries(schedule_id);

CREATE TABLE IF NOT EXISTS scoring_rules (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  item_id TEXT,
  item_type TEXT,
  event_name TEXT,
  event_name_ml TEXT,
  total_marks REAL DEFAULT 100,
  time_limit TEXT,
  guidelines TEXT,
  entry_mode TEXT DEFAULT 'criteria',
  max_mark REAL DEFAULT 100,
  pass_mark REAL DEFAULT 40,
  criteria_json TEXT DEFAULT '[]',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS scoring_criteria (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  scoring_rule_id TEXT,
  rule_id TEXT,
  item_id TEXT,
  name TEXT NOT NULL,
  max_score REAL NOT NULL DEFAULT 25,
  marks REAL DEFAULT 25,
  weight REAL DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS points_config (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT NOT NULL,
  config_version INTEGER NOT NULL DEFAULT 1,
  individual_first REAL DEFAULT 5,
  individual_second REAL DEFAULT 3,
  individual_third REAL DEFAULT 1,
  group_first REAL DEFAULT 10,
  group_second REAL DEFAULT 6,
  group_third REAL DEFAULT 3,
  grade_a_plus REAL DEFAULT 5,
  grade_a REAL DEFAULT 3,
  grade_b REAL DEFAULT 1,
  grade_c REAL DEFAULT 0,
  thresholds TEXT DEFAULT '{"A+":80,"A":70,"B":60,"C":50}',
  config_json TEXT DEFAULT '{}',
  change_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS points_config_versions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT NOT NULL,
  config_version INTEGER NOT NULL,
  config_snapshot TEXT DEFAULT '{}',
  change_reason TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS grace_workspaces (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT NOT NULL,
  organisation_id TEXT,
  status TEXT DEFAULT 'draft',
  total_grace_marks REAL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS grace_submissions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT,
  tenant_id TEXT NOT NULL,
  festival_id TEXT NOT NULL,
  organisation_id TEXT,
  participant_id TEXT,
  reason TEXT,
  marks REAL DEFAULT 0,
  status TEXT DEFAULT 'draft',
  submitted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- 7. RESULTS, LEADERBOARD & MEDIA / POSTERS
-- ============================================================================

CREATE TABLE IF NOT EXISTS results (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT NOT NULL REFERENCES festival_calendar(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  schedule_id TEXT REFERENCES schedules(id) ON DELETE SET NULL,
  total_score REAL DEFAULT 0,
  rank INTEGER,
  grade TEXT,
  points_awarded REAL DEFAULT 0,
  grade_only INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  published_by TEXT,
  result_status TEXT DEFAULT 'draft',
  public_visible INTEGER NOT NULL DEFAULT 0,
  public_result_no INTEGER,
  points_config_version INTEGER DEFAULT 1,
  points_calculation TEXT DEFAULT '{}',
  audit_log TEXT DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_results_festival ON results(festival_id, published, public_visible);
CREATE INDEX IF NOT EXISTS idx_results_schedule ON results(schedule_id);
CREATE INDEX IF NOT EXISTS idx_results_reg ON results(registration_id);

CREATE TABLE IF NOT EXISTS festival_leaderboard_settings (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT NOT NULL UNIQUE,
  public_enabled INTEGER NOT NULL DEFAULT 1,
  is_public_visible INTEGER NOT NULL DEFAULT 1,
  ranking_mode TEXT NOT NULL DEFAULT 'points',
  auto_refresh_enabled INTEGER NOT NULL DEFAULT 0,
  auto_refresh_interval INTEGER NOT NULL DEFAULT 300,
  show_rank_movement INTEGER NOT NULL DEFAULT 1,
  show_timestamps INTEGER NOT NULL DEFAULT 1,
  show_grade_summary INTEGER NOT NULL DEFAULT 1,
  is_frozen INTEGER NOT NULL DEFAULT 0,
  preview_visibility TEXT DEFAULT 'draft',
  poster_enabled INTEGER NOT NULL DEFAULT 1,
  certificate_enabled INTEGER NOT NULL DEFAULT 1,
  poster_top_count INTEGER NOT NULL DEFAULT 3,
  show_individual_rankings INTEGER NOT NULL DEFAULT 1,
  show_competition_points_grades INTEGER NOT NULL DEFAULT 1,
  show_competition_grades INTEGER NOT NULL DEFAULT 1,
  show_competition_points INTEGER NOT NULL DEFAULT 1,
  show_all_grade_winners INTEGER NOT NULL DEFAULT 1,
  show_category_top_scorers INTEGER NOT NULL DEFAULT 1,
  show_candidate_points_grades INTEGER NOT NULL DEFAULT 1,
  limit_public_results INTEGER NOT NULL DEFAULT 0,
  team_point_status TEXT,
  public_festival_name TEXT,
  show_item_results INTEGER NOT NULL DEFAULT 1,
  show_participant_standings INTEGER NOT NULL DEFAULT 1,
  show_schedule_public INTEGER NOT NULL DEFAULT 1,
  show_media_public INTEGER NOT NULL DEFAULT 1,
  show_candidate_search INTEGER NOT NULL DEFAULT 1,
  item_limit INTEGER,
  published_count_label TEXT,
  theme_config TEXT DEFAULT '{}',
  agent_prompt TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fls_tenant_festival
  ON festival_leaderboard_settings(tenant_id, festival_id);

CREATE TABLE IF NOT EXISTS poster_templates (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  name TEXT NOT NULL,
  template_type TEXT DEFAULT 'result',
  width INTEGER DEFAULT 1080,
  height INTEGER DEFAULT 1080,
  aspect_ratio TEXT DEFAULT '1:1',
  canvas_json TEXT DEFAULT '{}',
  layers TEXT DEFAULT '[]',
  field_mappings TEXT DEFAULT '{}',
  schema_version TEXT DEFAULT '1.0',
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT DEFAULT 'draft',
  category TEXT,
  background_url TEXT,
  background_transform TEXT,
  preview_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS generated_assets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  item_id TEXT,
  event_id TEXT,
  event_name TEXT,
  result_id TEXT,
  result_no INTEGER,
  template_id TEXT,
  generation_id TEXT,
  asset_type TEXT DEFAULT 'poster',
  title TEXT,
  storage_path TEXT,
  public_url TEXT,
  resolution TEXT DEFAULT 'full',
  mime_type TEXT DEFAULT 'image/jpeg',
  file_size INTEGER,
  status TEXT DEFAULT 'ready',
  visibility_status TEXT DEFAULT 'published',
  public_visible INTEGER NOT NULL DEFAULT 1,
  is_current INTEGER NOT NULL DEFAULT 1,
  render_hash TEXT,
  metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS generated_posters (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  item_id TEXT,
  template_id TEXT,
  template_version INTEGER DEFAULT 1,
  storage_path TEXT,
  public_url TEXT,
  file_url TEXT,
  object_key TEXT,
  leaderboard_snapshot TEXT DEFAULT '{}',
  status TEXT DEFAULT 'ready',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS poster_approval_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  festival_id TEXT,
  asset_id TEXT,
  template_id TEXT,
  requested_by TEXT,
  status TEXT DEFAULT 'pending',
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS public_snapshot_revisions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_psr_tenant_festival_rev
  ON public_snapshot_revisions(tenant_id, festival_id, revision DESC);

CREATE TABLE IF NOT EXISTS staged_program_results (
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
  workflow_stage TEXT NOT NULL DEFAULT 'vault',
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
);

CREATE INDEX IF NOT EXISTS idx_staged_program_results_scope
  ON staged_program_results(tenant_id, festival_id, workflow_stage);


-- ============================================================================
-- 8. NOTIFICATIONS, OPERATIONS, SMART ANNOUNCER & STORAGE
-- ============================================================================

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_id TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  message TEXT,
  type TEXT DEFAULT 'info',
  priority TEXT DEFAULT 'normal',
  category TEXT DEFAULT 'general',
  is_read INTEGER NOT NULL DEFAULT 0,
  payload TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS notification_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  festival_id TEXT,
  notification_id TEXT,
  user_id TEXT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  channel TEXT DEFAULT 'push',
  target_scope TEXT DEFAULT 'all',
  sent_by TEXT,
  status TEXT DEFAULT 'sent',
  delivered_at TEXT,
  metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS user_notification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  tenant_id TEXT,
  token TEXT NOT NULL,
  platform TEXT DEFAULT 'web',
  device_type TEXT,
  last_seen TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_notification_tokens_user_token
  ON user_notification_tokens(user_id, token);

CREATE TABLE IF NOT EXISTS admin_web_push_subscriptions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_id TEXT,
  endpoint TEXT NOT NULL UNIQUE,
  subscription TEXT DEFAULT '{}',
  p256dh TEXT,
  auth TEXT,
  updated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS system_api_keys (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  provider TEXT NOT NULL,
  key_name TEXT,
  key_value TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_system_api_keys_tenant_provider ON system_api_keys(tenant_id, provider, is_active);

CREATE TABLE IF NOT EXISTS tenant_ai_request_limits (
  tenant_id TEXT NOT NULL,
  client_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, client_hash, window_start)
);

CREATE INDEX IF NOT EXISTS idx_tenant_ai_request_limits_window
  ON tenant_ai_request_limits(window_start);

CREATE TABLE IF NOT EXISTS system_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  event_type TEXT NOT NULL,
  severity TEXT DEFAULT 'info',
  message TEXT,
  payload TEXT DEFAULT '{}',
  event_metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS export_jobs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  job_type TEXT NOT NULL DEFAULT 'poster_export',
  status TEXT DEFAULT 'completed',
  progress REAL DEFAULT 0,
  retry_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  payload TEXT DEFAULT '{}',
  file_url TEXT,
  object_key TEXT,
  requested_by TEXT,
  metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS import_sessions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  import_type TEXT NOT NULL DEFAULT 'general',
  filename TEXT,
  status TEXT DEFAULT 'completed',
  total_rows INTEGER DEFAULT 0,
  processed_rows INTEGER DEFAULT 0,
  participants_count INTEGER DEFAULT 0,
  registrations_count INTEGER DEFAULT 0,
  skipped_count INTEGER DEFAULT 0,
  error_count INTEGER DEFAULT 0,
  error_summary TEXT DEFAULT '[]',
  report_json TEXT DEFAULT '{}',
  created_by TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS participant_unit_batches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  organisation_id TEXT,
  target_unit_id TEXT,
  status TEXT DEFAULT 'applied',
  affected_count INTEGER DEFAULT 0,
  total_records INTEGER DEFAULT 0,
  processed_count INTEGER DEFAULT 0,
  last_processed_participant_id TEXT,
  success_count INTEGER DEFAULT 0,
  skipped_count INTEGER DEFAULT 0,
  failed_count INTEGER DEFAULT 0,
  skip_reasons TEXT DEFAULT '[]',
  notes TEXT,
  started_at TEXT,
  completed_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS participant_unit_audit_logs (
  id TEXT PRIMARY KEY,
  batch_id TEXT,
  tenant_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  previous_organisation_id TEXT,
  new_organisation_id TEXT,
  old_unit_id TEXT,
  new_unit_id TEXT,
  is_reverted INTEGER NOT NULL DEFAULT 0,
  reverted_at TEXT,
  changed_by TEXT,
  changed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS smart_announcer_credentials (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  device_name TEXT,
  pin_code TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS smart_announcer_sessions (
  id TEXT PRIMARY KEY,
  credential_id TEXT,
  tenant_id TEXT NOT NULL,
  device_token TEXT NOT NULL UNIQUE,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS smart_announcer_batches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  title TEXT,
  status TEXT DEFAULT 'queued',
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS smart_announcer_queue (
  id TEXT PRIMARY KEY,
  batch_id TEXT,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  schedule_id TEXT,
  participant_id TEXT,
  organisation_id TEXT,
  announcement_text TEXT,
  status TEXT DEFAULT 'pending',
  announced_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS file_metadata (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  festival_id TEXT,
  object_key TEXT NOT NULL,
  file_url TEXT,
  bucket_name TEXT DEFAULT 'festevent-assets',
  content_type TEXT,
  asset_type TEXT,
  file_size INTEGER,
  visibility TEXT DEFAULT 'public',
  uploaded_by TEXT,
  metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_file_metadata_public_object
  ON file_metadata(object_key, visibility);

CREATE INDEX IF NOT EXISTS idx_generated_assets_public_storage_path
  ON generated_assets(storage_path, public_visible);

-- Local/D1 object storage fallback when B2 is not configured
CREATE TABLE IF NOT EXISTS storage_objects (
  object_key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  content_length INTEGER NOT NULL DEFAULT 0,
  etag TEXT NOT NULL,
  body_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS storage_object_chunks (
  object_key TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  chunk_base64 TEXT NOT NULL,
  PRIMARY KEY (object_key, chunk_index)
);

CREATE TABLE IF NOT EXISTS festival_appeals (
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
);

CREATE INDEX IF NOT EXISTS idx_festival_appeals_tenant_festival
  ON festival_appeals(tenant_id, festival_id, created_at DESC);

-- ============================================================================
-- 9. PUBLIC SQL VIEWS
-- ============================================================================

CREATE VIEW IF NOT EXISTS vw_public_results AS
SELECT
  r.id AS result_id,
  r.id,
  r.tenant_id,
  r.festival_id,
  r.registration_id,
  r.item_id,
  r.schedule_id,
  COALESCE(i.item_name_en, i.item_name_ml) AS item_name,
  i.item_name_ml,
  i.item_code,
  CASE WHEN i.participation_type = 'group' OR reg.is_group_registration = 1 THEN 1 ELSE 0 END AS is_group,
  i.category_codes AS item_category_codes,
  COALESCE(reg.organisation_id, p.organisation_id) AS organisation_id,
  COALESCE(o.name, p.org_name, 'Independent') AS organisation_name,
  o.org_type AS organisation_type,
  p.id AS participant_id,
  COALESCE(p.name, o.name, 'Team Entry') AS participant_name,
  p.profile_slug AS participant_profile_slug,
  COALESCE(p.chest_number, reg.entry_chest_number, '') AS chest_number,
  p.category_code AS participant_category_code,
  r.rank,
  r.grade,
  r.points_awarded,
  r.total_score,
  r.published,
  r.public_visible,
  r.published_at,
  r.public_result_no,
  fc.level AS festival_level
FROM results r
JOIN registrations reg ON reg.id = r.registration_id
JOIN items i ON i.id = r.item_id
LEFT JOIN participants p ON p.id = COALESCE(reg.participant_id, reg.group_leader_participant_id)
LEFT JOIN organisations o ON o.id = COALESCE(reg.organisation_id, p.organisation_id)
LEFT JOIN festival_calendar fc ON fc.id = r.festival_id
WHERE r.published = 1 AND r.public_visible = 1;

CREATE VIEW IF NOT EXISTS vw_public_leaderboard AS
SELECT
  v.tenant_id,
  v.festival_id,
  v.organisation_id,
  v.organisation_name,
  v.organisation_type,
  o.parent_id,
  SUM(COALESCE(v.points_awarded, 0)) AS total_points,
  SUM(CASE WHEN v.rank = 1 THEN 1 ELSE 0 END) AS first_place_count,
  SUM(CASE WHEN v.rank = 2 THEN 1 ELSE 0 END) AS second_place_count,
  SUM(CASE WHEN v.rank = 3 THEN 1 ELSE 0 END) AS third_place_count,
  SUM(CASE WHEN UPPER(COALESCE(v.grade, '')) = 'A+' THEN 1 ELSE 0 END) AS grade_a_plus_count,
  SUM(CASE WHEN UPPER(COALESCE(v.grade, '')) = 'A' THEN 1 ELSE 0 END) AS grade_a_count,
  SUM(CASE WHEN UPPER(COALESCE(v.grade, '')) = 'B' THEN 1 ELSE 0 END) AS grade_b_count,
  SUM(CASE WHEN UPPER(COALESCE(v.grade, '')) = 'C' THEN 1 ELSE 0 END) AS grade_c_count,
  COUNT(*) AS result_count,
  MAX(v.published_at) AS latest_published_at,
  0 AS grace_marks_awarded
FROM vw_public_results v
LEFT JOIN organisations o ON o.id = v.organisation_id
GROUP BY v.tenant_id, v.festival_id, v.organisation_id, v.organisation_name, v.organisation_type, o.parent_id;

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

CREATE VIEW IF NOT EXISTS vw_public_participants AS
SELECT
  p.id,
  p.tenant_id,
  p.festival_id,
  p.organisation_id,
  o.name AS organisation_name,
  p.name,
  p.category_code,
  p.chest_number,
  p.profile_slug,
  p.photo_url,
  p.status
FROM participants p
LEFT JOIN organisations o ON o.id = p.organisation_id
WHERE p.public_profile_enabled = 1 AND p.is_terminated = 0;

CREATE VIEW IF NOT EXISTS vw_public_live_status AS
SELECT
  s.id AS schedule_id,
  s.tenant_id,
  s.festival_id,
  s.status,
  s.start_time,
  s.end_time,
  v.name AS venue_name,
  COALESCE(i.item_name_en, i.item_name_ml) AS item_name,
  i.item_code
FROM schedules s
JOIN items i ON i.id = s.item_id
LEFT JOIN venues v ON v.id = s.venue_id
WHERE s.is_public_visible = 1 AND LOWER(s.status) IN ('live', 'ongoing', 'in_progress', 'scheduled');
