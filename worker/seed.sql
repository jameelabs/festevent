-- Festevent Demo Seed Data for Cloudflare D1
-- Demo credentials:
--   Admin:       admin@festevent.app / admin123  (username: admin)
--   Superadmin:  superadmin@festevent.app / super123 (username: superadmin)
--   Team Leader: tl_demo / team123 (email: teamleader@festevent.app)

-- 1. Tenant
INSERT OR IGNORE INTO tenants (
  id, name, org_type, subscription_status, contact_email, contact_phone,
  access_disabled, festival_template, public_slug, subdomain, template_theme,
  site_tagline, site_venue, site_accent_color
) VALUES (
  'fe-tenant-0001',
  'Festevent Arts & Cultural Campus 2026',
  'campus',
  'active',
  'admin@festevent.app',
  '+91-9847000100',
  0,
  'festevent',
  'festevent-2026',
  'festevent-2026',
  'apple-editorial',
  'Annual Campus Arts, Literature & Cultural Festival',
  'Main Campus Auditorium & Halls',
  '#0B70B8'
);

INSERT OR IGNORE INTO tenant_feature_settings (
  tenant_id, settings_json, criteria_scoring_enabled, main_admin_dashboard_enabled, category_trophy_mode
) VALUES (
  'fe-tenant-0001',
  '{"leaderboard":true,"public_portal":true,"team_leader_portal":true,"judge_portal":true,"stage_management":true,"poster_studio":true,"smart_announcer":true}',
  1,
  1,
  'standard'
);

-- 2. Organisations (4 Houses / Teams)
INSERT OR IGNORE INTO organisations (id, tenant_id, name, org_type, code, admin_email) VALUES
  ('fe-org-0001', 'fe-tenant-0001', 'Emerald House', 'unit', 'EMR', 'emerald@festevent.app'),
  ('fe-org-0002', 'fe-tenant-0001', 'Royal Blue House', 'unit', 'RBL', 'royalblue@festevent.app'),
  ('fe-org-0003', 'fe-tenant-0001', 'Amber House', 'unit', 'AMB', 'amber@festevent.app'),
  ('fe-org-0004', 'fe-tenant-0001', 'Crimson House', 'unit', 'CRM', 'crimson@festevent.app');

-- 3. Users & Profiles (PBKDF2-SHA256 100,000 iterations)
INSERT OR IGNORE INTO users (id, email, username, password_hash, salt, role, is_active, email_confirmed_at, user_metadata) VALUES
  (
    'fe-user-admin',
    'admin@festevent.app',
    'admin',
    '44138abc921d1c95bb573a09516cd4c82e8271fc3d9604b7c5f7f1bf26b6292d',
    'a1b2c3d4e5f60718293a4b5c6d7e8f90',
    'admin',
    1,
    '2026-01-01T00:00:00.000Z',
    '{"full_name":"Festevent Coordinator"}'
  ),
  (
    'fe-user-super',
    'superadmin@festevent.app',
    'superadmin',
    'c03140970d0c1d7e72bf2b58ef3451184082f77ad3042ee6d5b27fdb7bb7de37',
    'b2c3d4e5f60718293a4b5c6d7e8f90a1',
    'admin',
    1,
    '2026-01-01T00:00:00.000Z',
    '{"full_name":"Festevent Super Admin"}'
  ),
  (
    'fe-user-tl-demo',
    'teamleader@festevent.app',
    'tl_demo',
    '4d5229121260e927be0e4975c7e53ad37a85f7a4e9228ae34dff6d49c0620926',
    'c3d4e5f60718293a4b5c6d7e8f90a1b2',
    'team_leader',
    1,
    '2026-01-01T00:00:00.000Z',
    '{"full_name":"Emerald Team Leader"}'
  );

INSERT OR IGNORE INTO profiles (id, tenant_id, role, full_name, email, phone, is_superadmin, team_leader_code, team_leader_email, organisation_id) VALUES
  ('fe-user-admin', 'fe-tenant-0001', 'admin', 'Festevent Coordinator', 'admin@festevent.app', '+91-9847000100', 0, NULL, NULL, 'fe-org-0001'),
  ('fe-user-super', 'fe-tenant-0001', 'admin', 'Festevent Super Admin', 'superadmin@festevent.app', '+91-9847000101', 1, NULL, NULL, NULL),
  ('fe-user-tl-demo', 'fe-tenant-0001', 'team_leader', 'Emerald Team Leader', 'teamleader@festevent.app', '+91-9847000102', 0, 'tl_demo', 'teamleader@festevent.app', 'fe-org-0001');

-- 4. Active Festival
INSERT OR IGNORE INTO festival_calendar (
  id, tenant_id, festival_year, level, custom_name, start_date, end_date,
  registration_open, registration_close, is_active, festival_template, general_category_enabled
) VALUES (
  'fe-fest-2026',
  'fe-tenant-0001',
  2026,
  'campus',
  'Festevent Grand Arts Festival 2026',
  '2026-12-10',
  '2026-12-14',
  '2026-11-01T00:00:00.000Z',
  '2026-12-09T23:59:59.000Z',
  1,
  'festevent',
  1
);

-- 5. Categories
INSERT OR IGNORE INTO festival_categories (id, tenant_id, festival_id, name, code, sort_order, is_active) VALUES
  ('fe-cat-kids', 'fe-tenant-0001', 'fe-fest-2026', 'Kids', 'KIDS', 1, 1),
  ('fe-cat-sub', 'fe-tenant-0001', 'fe-fest-2026', 'Sub Junior', 'SUB', 2, 1),
  ('fe-cat-jr', 'fe-tenant-0001', 'fe-fest-2026', 'Junior', 'JR', 3, 1),
  ('fe-cat-sr', 'fe-tenant-0001', 'fe-fest-2026', 'Senior', 'SR', 4, 1),
  ('fe-cat-hs', 'fe-tenant-0001', 'fe-fest-2026', 'High School', 'HS', 5, 1),
  ('fe-cat-gen', 'fe-tenant-0001', 'fe-fest-2026', 'General', 'GEN', 6, 1);

-- 6. Festival Teams & Team Leader Assignment
INSERT OR IGNORE INTO festival_teams (id, parent_tenant_id, festival_id, organisation_id, is_active, portal_primary_color, portal_accent_color) VALUES
  ('fe-team-0001', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0001', 1, '#00C875', '#0073EA'),
  ('fe-team-0002', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0002', 1, '#0073EA', '#579BFC'),
  ('fe-team-0003', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0003', 1, '#FDAB3D', '#0073EA'),
  ('fe-team-0004', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0004', 1, '#E2445C', '#0073EA');

INSERT OR IGNORE INTO team_leader_assignments (id, festival_team_id, user_id, status, assigned_by) VALUES
  ('fe-tla-0001', 'fe-team-0001', 'fe-user-tl-demo', 'active', 'fe-user-admin');

-- 7. Competition Items (10 items)
INSERT OR IGNORE INTO items (
  id, tenant_id, festival_id, item_code, item_name_ml, item_name_en,
  item_type, participation_type, category_codes, gender, duration_minutes,
  group_min_members, group_max_members, max_participants_per_team, is_active
) VALUES
  ('fe-item-001', 'fe-tenant-0001', 'fe-fest-2026', 'FE101', 'Classical Vocal Solo', 'Classical Vocal Solo', 'stage', 'individual', '["JR","SR"]', 'all', 10, 1, 1, 2, 1),
  ('fe-item-002', 'fe-tenant-0001', 'fe-fest-2026', 'FE102', 'English Elocution', 'English Elocution', 'stage', 'individual', '["JR","SR","HS"]', 'all', 7, 1, 1, 2, 1),
  ('fe-item-003', 'fe-tenant-0001', 'fe-fest-2026', 'FE103', 'Poetry Recitation', 'Poetry Recitation', 'stage', 'individual', '["SUB","JR","SR"]', 'all', 5, 1, 1, 2, 1),
  ('fe-item-004', 'fe-tenant-0001', 'fe-fest-2026', 'FE104', 'Group Harmony Song', 'Group Harmony Song', 'stage', 'group', '["GEN","SR"]', 'all', 12, 3, 7, 1, 1),
  ('fe-item-005', 'fe-tenant-0001', 'fe-fest-2026', 'FE105', 'Essay Writing', 'Essay Writing', 'off_stage', 'individual', '["JR","SR","HS"]', 'all', 45, 1, 1, 2, 1),
  ('fe-item-006', 'fe-tenant-0001', 'fe-fest-2026', 'FE106', 'Pencil Sketching', 'Pencil Sketching', 'off_stage', 'individual', '["SUB","JR","SR"]', 'all', 60, 1, 1, 2, 1),
  ('fe-item-007', 'fe-tenant-0001', 'fe-fest-2026', 'FE107', 'Debate Championship', 'Debate Championship', 'stage', 'group', '["GEN","SR"]', 'all', 20, 2, 4, 1, 1),
  ('fe-item-008', 'fe-tenant-0001', 'fe-fest-2026', 'FE108', 'Folk Ensemble Dance', 'Folk Ensemble Dance', 'stage', 'group', '["GEN"]', 'all', 15, 4, 8, 1, 1),
  ('fe-item-009', 'fe-tenant-0001', 'fe-fest-2026', 'FE109', 'Quiz Bowl Finals', 'Quiz Bowl Finals', 'stage', 'group', '["GEN","HS"]', 'all', 30, 2, 3, 1, 1),
  ('fe-item-010', 'fe-tenant-0001', 'fe-fest-2026', 'FE110', 'Storytelling Showcase', 'Storytelling Showcase', 'stage', 'individual', '["KIDS","SUB"]', 'all', 6, 1, 1, 2, 1);

-- 8. Participants (14 participants across 4 teams)
INSERT OR IGNORE INTO participants (
  id, tenant_id, festival_id, organisation_id, name, gender, category_code,
  chest_number, unique_code, status, org_name, is_verified, profile_slug, public_profile_enabled
) VALUES
  ('fe-part-101', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0001', 'Aarav Menon', 'male', 'SR', '101', 'FE-101', 'active', 'Emerald House', 1, 'aarav-menon-101', 1),
  ('fe-part-102', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0001', 'Diya Nair', 'female', 'JR', '102', 'FE-102', 'active', 'Emerald House', 1, 'diya-nair-102', 1),
  ('fe-part-103', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0001', 'Zayan Rahman', 'male', 'HS', '103', 'FE-103', 'active', 'Emerald House', 1, 'zayan-rahman-103', 1),
  ('fe-part-104', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0001', 'Hana Fathima', 'female', 'SUB', '104', 'FE-104', 'active', 'Emerald House', 1, 'hana-fathima-104', 1),
  ('fe-part-105', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0002', 'Rohan Varma', 'male', 'SR', '105', 'FE-105', 'active', 'Royal Blue House', 1, 'rohan-varma-105', 1),
  ('fe-part-106', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0002', 'Meera Krishnan', 'female', 'JR', '106', 'FE-106', 'active', 'Royal Blue House', 1, 'meera-krishnan-106', 1),
  ('fe-part-107', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0002', 'Ishan Patel', 'male', 'HS', '107', 'FE-107', 'active', 'Royal Blue House', 1, 'ishan-patel-107', 1),
  ('fe-part-108', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0002', 'Ananya Joseph', 'female', 'SUB', '108', 'FE-108', 'active', 'Royal Blue House', 1, 'ananya-joseph-108', 1),
  ('fe-part-109', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0003', 'Nihal Ashraf', 'male', 'SR', '109', 'FE-109', 'active', 'Amber House', 1, 'nihal-ashraf-109', 1),
  ('fe-part-110', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0003', 'Sana Mariam', 'female', 'JR', '110', 'FE-110', 'active', 'Amber House', 1, 'sana-mariam-110', 1),
  ('fe-part-111', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0003', 'Devika Raj', 'female', 'HS', '111', 'FE-111', 'active', 'Amber House', 1, 'devika-raj-111', 1),
  ('fe-part-112', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0004', 'Kiran Thomas', 'male', 'SR', '112', 'FE-112', 'active', 'Crimson House', 1, 'kiran-thomas-112', 1),
  ('fe-part-113', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0004', 'Fiza Basheer', 'female', 'JR', '113', 'FE-113', 'active', 'Crimson House', 1, 'fiza-basheer-113', 1),
  ('fe-part-114', 'fe-tenant-0001', 'fe-fest-2026', 'fe-org-0004', 'Arjun Das', 'male', 'KIDS', '114', 'FE-114', 'active', 'Crimson House', 1, 'arjun-das-114', 1);

-- 9. Venues (3 venues)
INSERT OR IGNORE INTO venues (id, tenant_id, festival_id, name, venue_type, capacity, location, stage_pin) VALUES
  ('fe-venue-01', 'fe-tenant-0001', 'fe-fest-2026', 'Main Auditorium — Stage 1', 'stage', 500, 'Central Block', '1001'),
  ('fe-venue-02', 'fe-tenant-0001', 'fe-fest-2026', 'Harmony Hall — Stage 2', 'stage', 250, 'East Wing', '1002'),
  ('fe-venue-03', 'fe-tenant-0001', 'fe-fest-2026', 'Literary Pavilion — Hall 3', 'off_stage', 120, 'Library Annex', '1003');

-- 10. Schedules (6 schedules)
INSERT OR IGNORE INTO schedules (
  id, tenant_id, festival_id, item_id, venue_id, start_time, end_time,
  status, expected_judge_count, is_public_visible
) VALUES
  ('fe-sched-01', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-001', 'fe-venue-01', '2026-12-11T09:00:00.000Z', '2026-12-11T10:30:00.000Z', 'completed', 3, 1),
  ('fe-sched-02', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-002', 'fe-venue-02', '2026-12-11T10:00:00.000Z', '2026-12-11T11:30:00.000Z', 'completed', 2, 1),
  ('fe-sched-03', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-003', 'fe-venue-01', '2026-12-11T11:00:00.000Z', '2026-12-11T12:30:00.000Z', 'ongoing', 3, 1),
  ('fe-sched-04', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-004', 'fe-venue-01', '2026-12-11T14:00:00.000Z', '2026-12-11T15:30:00.000Z', 'scheduled', 3, 1),
  ('fe-sched-05', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-005', 'fe-venue-03', '2026-12-12T09:30:00.000Z', '2026-12-12T10:30:00.000Z', 'scheduled', 2, 1),
  ('fe-sched-06', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-007', 'fe-venue-02', '2026-12-12T13:30:00.000Z', '2026-12-12T15:00:00.000Z', 'scheduled', 3, 1);

-- 11. Registrations
INSERT OR IGNORE INTO registrations (
  id, tenant_id, festival_id, item_id, participant_id, organisation_id,
  status, code_letter, is_group_registration, entry_kind, is_verified
) VALUES
  ('fe-reg-01', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-001', 'fe-part-101', 'fe-org-0001', 'approved', 'A', 0, 'individual', 1),
  ('fe-reg-02', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-001', 'fe-part-105', 'fe-org-0002', 'approved', 'B', 0, 'individual', 1),
  ('fe-reg-03', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-001', 'fe-part-109', 'fe-org-0003', 'approved', 'C', 0, 'individual', 1),
  ('fe-reg-04', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-001', 'fe-part-112', 'fe-org-0004', 'approved', 'D', 0, 'individual', 1),
  ('fe-reg-05', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-002', 'fe-part-102', 'fe-org-0001', 'approved', 'A', 0, 'individual', 1),
  ('fe-reg-06', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-002', 'fe-part-106', 'fe-org-0002', 'approved', 'B', 0, 'individual', 1),
  ('fe-reg-07', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-002', 'fe-part-110', 'fe-org-0003', 'approved', 'C', 0, 'individual', 1),
  ('fe-reg-08', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-002', 'fe-part-113', 'fe-org-0004', 'approved', 'D', 0, 'individual', 1),
  ('fe-reg-09', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-003', 'fe-part-103', 'fe-org-0001', 'approved', 'A', 0, 'individual', 1),
  ('fe-reg-10', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-003', 'fe-part-107', 'fe-org-0002', 'approved', 'B', 0, 'individual', 1),
  ('fe-reg-11', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-004', 'fe-part-101', 'fe-org-0001', 'approved', 'A', 1, 'group', 1),
  ('fe-reg-12', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-004', 'fe-part-105', 'fe-org-0002', 'pending', NULL, 1, 'group', 0),
  ('fe-reg-13', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-005', 'fe-part-111', 'fe-org-0003', 'pending', NULL, 0, 'individual', 0);

INSERT OR IGNORE INTO group_members (id, registration_id, participant_id, is_locked) VALUES
  ('fe-gm-01', 'fe-reg-11', 'fe-part-101', 0),
  ('fe-gm-02', 'fe-reg-11', 'fe-part-102', 0),
  ('fe-gm-03', 'fe-reg-11', 'fe-part-103', 0),
  ('fe-gm-04', 'fe-reg-12', 'fe-part-105', 0),
  ('fe-gm-05', 'fe-reg-12', 'fe-part-106', 0);

-- 12. Judges, Assignments & Tokens
INSERT OR IGNORE INTO judges (id, tenant_id, festival_id, name, phone, specialization, is_approved, login_pin) VALUES
  ('fe-judge-01', 'fe-tenant-0001', 'fe-fest-2026', 'Dr. Lakshmi Menon', '+91-9847100201', '["Classical Music","Stage"]', 1, '4411'),
  ('fe-judge-02', 'fe-tenant-0001', 'fe-fest-2026', 'Prof. Thomas Mathew', '+91-9847100202', '["Elocution","Debate","Literary"]', 1, '4422'),
  ('fe-judge-03', 'fe-tenant-0001', 'fe-fest-2026', 'Ustad Rafiq Ahmed', '+91-9847100203', '["Music","Group Song","Poetry"]', 1, '4433');

INSERT OR IGNORE INTO schedule_judge_assignments (id, tenant_id, schedule_id, judge_id, status) VALUES
  ('fe-sja-01', 'fe-tenant-0001', 'fe-sched-01', 'fe-judge-01', 'active'),
  ('fe-sja-02', 'fe-tenant-0001', 'fe-sched-01', 'fe-judge-03', 'active'),
  ('fe-sja-03', 'fe-tenant-0001', 'fe-sched-02', 'fe-judge-02', 'active'),
  ('fe-sja-04', 'fe-tenant-0001', 'fe-sched-03', 'fe-judge-01', 'active'),
  ('fe-sja-05', 'fe-tenant-0001', 'fe-sched-03', 'fe-judge-02', 'active');

INSERT OR IGNORE INTO judge_tokens (id, judge_id, schedule_id, tenant_id, token, expires_at, status) VALUES
  ('fe-jtok-01', 'fe-judge-01', 'fe-sched-03', 'fe-tenant-0001', 'FE-JUDGE-2026', '2026-12-31T23:59:59.000Z', 'active');

-- 13. Scoring Rules, Criteria & Points Config
INSERT OR IGNORE INTO points_config (
  id, tenant_id, festival_id, config_version,
  individual_first, individual_second, individual_third,
  group_first, group_second, group_third,
  grade_a_plus, grade_a, grade_b, grade_c, thresholds
) VALUES (
  'fe-pconf-01', 'fe-tenant-0001', 'fe-fest-2026', 1,
  5, 3, 1, 10, 6, 3, 5, 3, 1, 0,
  '{"A+":80,"A":70,"B":60,"C":50}'
);

INSERT OR IGNORE INTO scoring_rules (id, tenant_id, festival_id, item_type, entry_mode, max_mark, pass_mark, criteria_json, is_default) VALUES
  ('fe-srule-01', 'fe-tenant-0001', 'fe-fest-2026', 'stage', 'criteria', 100, 40, '[{"key":"technique","label":"Technique & Rhythm","max":35},{"key":"expression","label":"Expression & Stage Presence","max":35},{"key":"overall","label":"Overall Impact","max":30}]', 1);

-- 14. Sample Mark Entries & Published Results
INSERT OR IGNORE INTO mark_entries (
  id, tenant_id, schedule_id, judge_id, registration_id, criteria_scores, total_mark, is_draft, is_final, submitted_at
) VALUES
  ('fe-mark-01', 'fe-tenant-0001', 'fe-sched-01', 'fe-judge-01', 'fe-reg-01', '{"technique":32,"expression":31,"overall":28}', 91, 0, 1, '2026-12-11T10:35:00.000Z'),
  ('fe-mark-02', 'fe-tenant-0001', 'fe-sched-01', 'fe-judge-01', 'fe-reg-02', '{"technique":30,"expression":29,"overall":26}', 85, 0, 1, '2026-12-11T10:36:00.000Z'),
  ('fe-mark-03', 'fe-tenant-0001', 'fe-sched-01', 'fe-judge-01', 'fe-reg-03', '{"technique":27,"expression":27,"overall":24}', 78, 0, 1, '2026-12-11T10:37:00.000Z'),
  ('fe-mark-04', 'fe-tenant-0001', 'fe-sched-01', 'fe-judge-01', 'fe-reg-04', '{"technique":25,"expression":24,"overall":22}', 71, 0, 1, '2026-12-11T10:38:00.000Z');

INSERT OR IGNORE INTO results (
  id, tenant_id, festival_id, item_id, registration_id, schedule_id,
  total_score, rank, grade, points_awarded, published, published_at, result_status, public_visible, public_result_no
) VALUES
  ('fe-res-01', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-001', 'fe-reg-01', 'fe-sched-01', 91, 1, 'A+', 10, 1, '2026-12-11T11:00:00.000Z', 'published', 1, 1),
  ('fe-res-02', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-001', 'fe-reg-02', 'fe-sched-01', 85, 2, 'A+', 8,  1, '2026-12-11T11:00:00.000Z', 'published', 1, 1),
  ('fe-res-03', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-001', 'fe-reg-03', 'fe-sched-01', 78, 3, 'A',  4,  1, '2026-12-11T11:00:00.000Z', 'published', 1, 1),
  ('fe-res-04', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-001', 'fe-reg-04', 'fe-sched-01', 71, NULL, 'A', 3, 1, '2026-12-11T11:00:00.000Z', 'published', 1, 1),
  ('fe-res-05', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-002', 'fe-reg-06', 'fe-sched-02', 93, 1, 'A+', 10, 1, '2026-12-11T12:00:00.000Z', 'published', 1, 2),
  ('fe-res-06', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-002', 'fe-reg-05', 'fe-sched-02', 87, 2, 'A+', 8,  1, '2026-12-11T12:00:00.000Z', 'published', 1, 2),
  ('fe-res-07', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-002', 'fe-reg-08', 'fe-sched-02', 81, 3, 'A+', 6,  1, '2026-12-11T12:00:00.000Z', 'published', 1, 2),
  ('fe-res-08', 'fe-tenant-0001', 'fe-fest-2026', 'fe-item-002', 'fe-reg-07', 'fe-sched-02', 74, NULL, 'A', 3, 1, '2026-12-11T12:00:00.000Z', 'published', 1, 2);

-- 15. Leaderboard Settings, Snapshot Revision & Notifications
INSERT OR IGNORE INTO festival_leaderboard_settings (
  id, tenant_id, festival_id, public_enabled, ranking_mode, show_item_results, show_participant_standings, show_schedule_public, show_media_public, show_candidate_search
) VALUES (
  'fe-lbs-01', 'fe-tenant-0001', 'fe-fest-2026', 1, 'points', 1, 1, 1, 1, 1
);

INSERT OR IGNORE INTO public_snapshot_revisions (id, tenant_id, festival_id, revision) VALUES
  ('fe-snap-01', 'fe-tenant-0001', 'fe-fest-2026', 1);

INSERT OR IGNORE INTO notifications (id, tenant_id, user_id, title, body, category, is_read) VALUES
  ('fe-notif-01', 'fe-tenant-0001', 'fe-user-admin', 'Welcome to Festevent 2026', 'Your Cloudflare Workers + D1 workspace is live with sample competitions, schedules, and results.', 'system', 0),
  ('fe-notif-02', 'fe-tenant-0001', 'fe-user-admin', 'Results Published — Classical Vocal Solo', 'Official standings for Classical Vocal Solo are now live on the public leaderboard.', 'results', 0);
