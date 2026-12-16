-- Allow organisations to be created before they are onboarded to a tenant.
-- SQLite / Cloudflare D1 requires dropping dependent views and rebuilding the table
-- to remove the NOT NULL constraint from organisations.tenant_id.
PRAGMA defer_foreign_keys = ON;

DROP VIEW IF EXISTS vw_public_leaderboard;
DROP VIEW IF EXISTS vw_public_results;
DROP VIEW IF EXISTS vw_public_participants;

CREATE TABLE IF NOT EXISTS organisations_new (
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

DELETE FROM organisations_new;

INSERT INTO organisations_new (
  id,
  tenant_id,
  name,
  org_type,
  parent_id,
  code,
  admin_email,
  admin_password_temp,
  admin_internal_email,
  logo_url,
  archived_at,
  created_at,
  updated_at
)
SELECT
  id,
  tenant_id,
  name,
  org_type,
  parent_id,
  code,
  admin_email,
  admin_password_temp,
  admin_internal_email,
  logo_url,
  archived_at,
  created_at,
  updated_at
FROM organisations;

DROP TABLE organisations;
ALTER TABLE organisations_new RENAME TO organisations;

CREATE INDEX IF NOT EXISTS idx_organisations_tenant ON organisations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_organisations_parent ON organisations(parent_id);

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
