PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE users (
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
INSERT INTO "users" ("id","email","username","password_hash","salt","role","is_active","email_confirmed_at","user_metadata","app_metadata","created_at","updated_at") VALUES('fe-user-admin','admin@festevent.app','admin','44138abc921d1c95bb573a09516cd4c82e8271fc3d9604b7c5f7f1bf26b6292d','a1b2c3d4e5f60718293a4b5c6d7e8f90','admin',1,'2026-01-01T00:00:00.000Z','{"full_name":"Festevent Coordinator"}','{}','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "users" ("id","email","username","password_hash","salt","role","is_active","email_confirmed_at","user_metadata","app_metadata","created_at","updated_at") VALUES('fe-user-super','superadmin@festevent.app','superadmin','c03140970d0c1d7e72bf2b58ef3451184082f77ad3042ee6d5b27fdb7bb7de37','b2c3d4e5f60718293a4b5c6d7e8f90a1','admin',1,'2026-01-01T00:00:00.000Z','{"full_name":"Festevent Super Admin"}','{}','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "users" ("id","email","username","password_hash","salt","role","is_active","email_confirmed_at","user_metadata","app_metadata","created_at","updated_at") VALUES('fe-user-tl-demo','teamleader@festevent.app','tl_demo','4d5229121260e927be0e4975c7e53ad37a85f7a4e9228ae34dff6d49c0620926','c3d4e5f60718293a4b5c6d7e8f90a1b2','team_leader',1,'2026-01-01T00:00:00.000Z','{"full_name":"Emerald Team Leader"}','{}','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('f56fd5fa-db02-40b2-b25d-6ffe8111616d','fe-user-admin','e78e98ea91a859d90f74399294dd39a23e07c5dc90ae6b8597bbe5ccf03aa06b','2027-01-10T23:16:38.935Z','2026-12-13T18:26:33.263Z','2026-12-11T23:16:38.998Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('7bbda020-54f1-4359-bef0-9c991c249e4e','fe-user-admin','548352c743c03f4573feeead465cba22051518244db1c48bf28317fd94577228','2027-01-10T23:24:23.954Z','2026-12-13T18:26:33.263Z','2026-12-11T23:24:23.987Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('46deee4e-5be6-4421-a8bc-d1a636fc62c6','fe-user-super','89ff14ae16856bceafda6b609312cb44db2b38951659369fd5a2a3c92f46d9cb','2027-01-10T23:24:24.236Z',NULL,'2026-12-11T23:24:24.264Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('7d5bf2ca-d07f-4490-82aa-2f05b72cb4ab','fe-user-tl-demo','b3b201863b3295deeb8e800359b5cb76a904b5a10f3739bb5e157e3ba0b96d47','2027-01-10T23:24:24.517Z',NULL,'2026-12-11T23:24:24.548Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('7e6e12c2-cc9b-474a-b95d-7f7b0703676d','fe-user-super','b099d7cd6b5c48035f72a5a8d632bd19e1d4ed6bc0e9d0c53599d28d20a05e31','2027-01-10T23:46:22.134Z',NULL,'2026-12-11T23:46:22.255Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('07b39427-6e9b-4d92-94a4-bb964bf33489','fe-user-admin','4515b540ea9249e65d2ba24afba51d8e14bf9ddc3833016ae5452cd75118238c','2027-01-11T10:22:21.689Z','2026-12-13T18:26:33.263Z','2026-12-12T10:22:21.716Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('8c704892-6fed-46d2-8749-a3cb88c77c94','fe-user-admin','5820b2fe7ca382c975ae5d46ba6ec3c3c2d1e44e71bcced53c231412c3696dbf','2027-01-12T18:24:44.543Z','2026-12-13T18:26:33.173Z','2026-12-13T18:24:44.585Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('dd4816a0-5703-4f3c-aa12-e63362234792','fe-user-tl-demo','1084aaad3fdb6a0c33345c4aadae45afc5c08c2eb4c81a037f75202ebb4d200a','2027-01-12T18:26:44.855Z','2026-12-13T18:27:12.765Z','2026-12-13T18:26:44.901Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('7e08220a-aa4b-4f4b-a7ed-b0ec4ad1c6bb','fe-user-tl-demo','aafb49d04e1566e7262c24ae16eef9382503fecc2c9cabb24e139b875718c667','2027-01-12T19:19:21.681Z',NULL,'2026-12-13T19:19:21.716Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('a2ce9b42-242e-49a2-a286-416654057d33','fe-user-tl-demo','f7489c14080857bd43193a793b7de45da7dec0ced99f80a56760b23aa02b3208','2027-01-12T19:19:32.812Z',NULL,'2026-12-13T19:19:32.848Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('86d979c1-ef89-4f4b-9f9d-78e9991fee36','fe-user-tl-demo','9ac1fb8dda50e5dad1c02fdc309fa8c8d9153238973aeeed0b1e090c7bd0f0ce','2027-01-12T19:19:41.997Z',NULL,'2026-12-13T19:19:42.045Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('4d591271-b84b-425d-9237-802626b42ece','fe-user-tl-demo','a5aabda32e486e67e05bfcad06c4481ac30bebd7cc2649ed9c6e3ccc3546c71e','2027-01-12T19:20:03.448Z',NULL,'2026-12-13T19:20:03.558Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('6395740a-bab5-4402-a059-812a638f4334','fe-user-admin','41168cf325af2b103fbc2a9211c9d987311cc470afd55d638a670091f472b139','2027-01-12T19:21:52.525Z','2026-12-13T19:23:18.565Z','2026-12-13T19:21:52.569Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('be9d9631-2502-4cf6-8f1f-339b362db998','fe-user-tl-demo','fe74bcf78bf3b22b0961e2adb865c58581d7331b48ada1282ce7efecccdcc83e','2027-01-12T19:23:28.280Z','2026-12-13T19:24:03.044Z','2026-12-13T19:23:28.319Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('2969f9bb-b811-47a5-bb2f-102a1679ec0a','fe-user-admin','3a43eeb567d7b4ec3b560991d1a7b1ba6d8fe6b214f8559034a5763e27ba863a','2027-01-12T19:30:57.602Z',NULL,'2026-12-13T19:30:57.685Z');
INSERT INTO "sessions" ("id","user_id","refresh_token_hash","expires_at","revoked_at","created_at") VALUES('81007e9e-de49-478e-8789-985153f79140','fe-user-admin','3dc1363684cb7934ecf561939a05a2f92ebf948537ac88755f3ef92295022a8b','2027-01-12T21:23:15.710Z',NULL,'2026-12-13T21:23:15.829Z');
CREATE TABLE tenants (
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
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
, subdomain TEXT, custom_domain TEXT, template_theme TEXT NOT NULL DEFAULT 'apple-editorial', site_tagline TEXT, site_venue TEXT, site_accent_color TEXT NOT NULL DEFAULT '#0B70B8', site_logo_url TEXT, site_hero_image_url TEXT, site_config_json TEXT NOT NULL DEFAULT '{}');
INSERT INTO "tenants" ("id","name","org_type","subscription_status","subscription_end","contact_phone","contact_email","organisation_id","access_disabled","access_disabled_reason","festival_template","public_slug","created_at","updated_at","subdomain","custom_domain","template_theme","site_tagline","site_venue","site_accent_color","site_logo_url","site_hero_image_url","site_config_json") VALUES('fe-tenant-0001','Festevent Arts & Cultural Campus 2026','campus','active',NULL,'+91-9847000100','admin@festevent.app',NULL,0,NULL,'festevent','festevent-2026','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z','festevent-2026',NULL,'apple-editorial','Annual Campus Arts, Literature & Cultural Festival','Main Campus Auditorium & Halls','#0B70B8',NULL,NULL,'{}');
CREATE TABLE organisations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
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
INSERT INTO "organisations" ("id","tenant_id","name","org_type","parent_id","code","admin_email","admin_password_temp","admin_internal_email","logo_url","archived_at","created_at","updated_at") VALUES('fe-org-0001','fe-tenant-0001','Emerald House','unit',NULL,'EMR','emerald@festevent.app',NULL,NULL,NULL,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "organisations" ("id","tenant_id","name","org_type","parent_id","code","admin_email","admin_password_temp","admin_internal_email","logo_url","archived_at","created_at","updated_at") VALUES('fe-org-0002','fe-tenant-0001','Royal Blue House','unit',NULL,'RBL','royalblue@festevent.app',NULL,NULL,NULL,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "organisations" ("id","tenant_id","name","org_type","parent_id","code","admin_email","admin_password_temp","admin_internal_email","logo_url","archived_at","created_at","updated_at") VALUES('fe-org-0003','fe-tenant-0001','Amber House','unit',NULL,'AMB','amber@festevent.app',NULL,NULL,NULL,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "organisations" ("id","tenant_id","name","org_type","parent_id","code","admin_email","admin_password_temp","admin_internal_email","logo_url","archived_at","created_at","updated_at") VALUES('fe-org-0004','fe-tenant-0001','Crimson House','unit',NULL,'CRM','crimson@festevent.app',NULL,NULL,NULL,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE profiles (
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
INSERT INTO "profiles" ("id","tenant_id","role","full_name","phone","email","is_superadmin","notification_enabled","team_leader_code","team_leader_email","organisation_id","created_at","updated_at") VALUES('fe-user-admin','fe-tenant-0001','admin','Festevent Coordinator','+91-9847000100','admin@festevent.app',0,1,NULL,NULL,'fe-org-0001','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "profiles" ("id","tenant_id","role","full_name","phone","email","is_superadmin","notification_enabled","team_leader_code","team_leader_email","organisation_id","created_at","updated_at") VALUES('fe-user-super','fe-tenant-0001','admin','Festevent Super Admin','+91-9847000101','superadmin@festevent.app',1,1,NULL,NULL,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "profiles" ("id","tenant_id","role","full_name","phone","email","is_superadmin","notification_enabled","team_leader_code","team_leader_email","organisation_id","created_at","updated_at") VALUES('fe-user-tl-demo','fe-tenant-0001','team_leader','Emerald Team Leader','+91-9847000102','teamleader@festevent.app',0,1,'tl_demo','teamleader@festevent.app','fe-org-0001','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE tenant_feature_settings (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  settings_json TEXT NOT NULL DEFAULT '{}',
  criteria_scoring_enabled INTEGER NOT NULL DEFAULT 1,
  main_admin_dashboard_enabled INTEGER NOT NULL DEFAULT 1,
  category_trophy_mode TEXT NOT NULL DEFAULT 'standard',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "tenant_feature_settings" ("tenant_id","settings_json","criteria_scoring_enabled","main_admin_dashboard_enabled","category_trophy_mode","updated_at") VALUES('fe-tenant-0001','{"leaderboard":true,"public_portal":true,"team_leader_portal":true,"judge_portal":true,"stage_management":true,"poster_studio":true,"smart_announcer":true}',1,1,'standard','2026-12-11T23:16:10.836Z');
CREATE TABLE tenant_audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  details TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE festival_calendar (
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
  chest_number_category_range TEXT DEFAULT '{}',
  category_trophy_mode TEXT DEFAULT 'standard',
  program_intake_status TEXT DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "festival_calendar" ("id","tenant_id","festival_year","level","custom_name","start_date","end_date","registration_open","registration_close","result_publish_date","is_active","source","festival_template","general_category_enabled","chest_number_category_range","category_trophy_mode","program_intake_status","created_at","updated_at") VALUES('fe-fest-2026','fe-tenant-0001',2026,'campus','Festevent Grand Arts Festival 2026','2026-12-10','2026-12-14','2026-11-01T00:00:00.000Z','2026-12-09T23:59:59.000Z',NULL,1,'manual','festevent',1,'{}','standard','open','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE festival_categories (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  festival_id TEXT NOT NULL REFERENCES festival_calendar(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "festival_categories" ("id","tenant_id","festival_id","name","code","sort_order","is_active","archived_at","created_at","updated_at") VALUES('fe-cat-kids','fe-tenant-0001','fe-fest-2026','Kids','KIDS',1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "festival_categories" ("id","tenant_id","festival_id","name","code","sort_order","is_active","archived_at","created_at","updated_at") VALUES('fe-cat-sub','fe-tenant-0001','fe-fest-2026','Sub Junior','SUB',2,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "festival_categories" ("id","tenant_id","festival_id","name","code","sort_order","is_active","archived_at","created_at","updated_at") VALUES('fe-cat-jr','fe-tenant-0001','fe-fest-2026','Junior','JR',3,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "festival_categories" ("id","tenant_id","festival_id","name","code","sort_order","is_active","archived_at","created_at","updated_at") VALUES('fe-cat-sr','fe-tenant-0001','fe-fest-2026','Senior','SR',4,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "festival_categories" ("id","tenant_id","festival_id","name","code","sort_order","is_active","archived_at","created_at","updated_at") VALUES('fe-cat-hs','fe-tenant-0001','fe-fest-2026','High School','HS',5,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "festival_categories" ("id","tenant_id","festival_id","name","code","sort_order","is_active","archived_at","created_at","updated_at") VALUES('fe-cat-gen','fe-tenant-0001','fe-fest-2026','General','GEN',6,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE festival_teams (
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
INSERT INTO "festival_teams" ("id","parent_tenant_id","festival_id","organisation_id","is_active","portal_primary_color","portal_accent_color","created_by","created_at","updated_at") VALUES('fe-team-0001','fe-tenant-0001','fe-fest-2026','fe-org-0001',1,'#00C875','#0073EA',NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "festival_teams" ("id","parent_tenant_id","festival_id","organisation_id","is_active","portal_primary_color","portal_accent_color","created_by","created_at","updated_at") VALUES('fe-team-0002','fe-tenant-0001','fe-fest-2026','fe-org-0002',1,'#0073EA','#579BFC',NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "festival_teams" ("id","parent_tenant_id","festival_id","organisation_id","is_active","portal_primary_color","portal_accent_color","created_by","created_at","updated_at") VALUES('fe-team-0003','fe-tenant-0001','fe-fest-2026','fe-org-0003',1,'#FDAB3D','#0073EA',NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "festival_teams" ("id","parent_tenant_id","festival_id","organisation_id","is_active","portal_primary_color","portal_accent_color","created_by","created_at","updated_at") VALUES('fe-team-0004','fe-tenant-0001','fe-fest-2026','fe-org-0004',1,'#E2445C','#0073EA',NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE team_leader_assignments (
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
INSERT INTO "team_leader_assignments" ("id","festival_team_id","user_id","status","assigned_by","assigned_at","valid_from","valid_until","revoked_at","created_at","updated_at") VALUES('fe-tla-0001','fe-team-0001','fe-user-tl-demo','active','fe-user-admin','2026-12-11T23:16:10.836Z',NULL,NULL,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE team_leader_program_completions (
  id TEXT PRIMARY KEY,
  festival_team_id TEXT NOT NULL,
  festival_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  category_code TEXT NOT NULL DEFAULT 'GEN',
  is_completed INTEGER NOT NULL DEFAULT 1,
  completed_by TEXT,
  completed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE team_substitution_requests (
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
CREATE TABLE items (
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
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-001','fe-tenant-0001','fe-fest-2026','FE101','Classical Vocal Solo','Classical Vocal Solo','stage','individual','["JR","SR"]','all',10,1,1,2,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-002','fe-tenant-0001','fe-fest-2026','FE102','English Elocution','English Elocution','stage','individual','["JR","SR","HS"]','all',7,1,1,2,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-003','fe-tenant-0001','fe-fest-2026','FE103','Poetry Recitation','Poetry Recitation','stage','individual','["SUB","JR","SR"]','all',5,1,1,2,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-004','fe-tenant-0001','fe-fest-2026','FE104','Group Harmony Song','Group Harmony Song','stage','group','["GEN","SR"]','all',12,3,7,1,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-005','fe-tenant-0001','fe-fest-2026','FE105','Essay Writing','Essay Writing','off_stage','individual','["JR","SR","HS"]','all',45,1,1,2,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-006','fe-tenant-0001','fe-fest-2026','FE106','Pencil Sketching','Pencil Sketching','off_stage','individual','["SUB","JR","SR"]','all',60,1,1,2,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-007','fe-tenant-0001','fe-fest-2026','FE107','Debate Championship','Debate Championship','stage','group','["GEN","SR"]','all',20,2,4,1,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-008','fe-tenant-0001','fe-fest-2026','FE108','Folk Ensemble Dance','Folk Ensemble Dance','stage','group','["GEN"]','all',15,4,8,1,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-009','fe-tenant-0001','fe-fest-2026','FE109','Quiz Bowl Finals','Quiz Bowl Finals','stage','group','["GEN","HS"]','all',30,2,3,1,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "items" ("id","tenant_id","festival_id","item_code","item_name_ml","item_name_en","item_type","participation_type","category_codes","gender","duration_minutes","group_min_members","group_max_members","max_participants_per_team","level_availability","is_active","custom_rules","source","created_at","updated_at") VALUES('fe-item-010','fe-tenant-0001','fe-fest-2026','FE110','Storytelling Showcase','Storytelling Showcase','stage','individual','["KIDS","SUB"]','all',6,1,1,2,'[]',1,'{}','manual','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE participants (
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
  is_terminated INTEGER NOT NULL DEFAULT 0,
  termination_reason TEXT,
  profile_slug TEXT UNIQUE,
  profile_bio TEXT,
  public_profile_enabled INTEGER NOT NULL DEFAULT 1,
  show_organisation_public INTEGER NOT NULL DEFAULT 1,
  profile_photo_object_key TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-101','fe-tenant-0001','fe-fest-2026','fe-org-0001',NULL,'Aarav Menon','male',NULL,'SR',NULL,'101','FE-101','active',NULL,NULL,'Emerald House',NULL,NULL,1,0,0,NULL,'aarav-menon-101',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-102','fe-tenant-0001','fe-fest-2026','fe-org-0001',NULL,'Diya Nair','female',NULL,'JR',NULL,'102','FE-102','active',NULL,NULL,'Emerald House',NULL,NULL,1,0,0,NULL,'diya-nair-102',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-103','fe-tenant-0001','fe-fest-2026','fe-org-0001',NULL,'Zayan Rahman','male',NULL,'HS',NULL,'103','FE-103','active',NULL,NULL,'Emerald House',NULL,NULL,1,0,0,NULL,'zayan-rahman-103',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-104','fe-tenant-0001','fe-fest-2026','fe-org-0001',NULL,'Hana Fathima','female',NULL,'SUB',NULL,'104','FE-104','active',NULL,NULL,'Emerald House',NULL,NULL,1,0,0,NULL,'hana-fathima-104',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-105','fe-tenant-0001','fe-fest-2026','fe-org-0002',NULL,'Rohan Varma','male',NULL,'SR',NULL,'105','FE-105','active',NULL,NULL,'Royal Blue House',NULL,NULL,1,0,0,NULL,'rohan-varma-105',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-106','fe-tenant-0001','fe-fest-2026','fe-org-0002',NULL,'Meera Krishnan','female',NULL,'JR',NULL,'106','FE-106','active',NULL,NULL,'Royal Blue House',NULL,NULL,1,0,0,NULL,'meera-krishnan-106',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-107','fe-tenant-0001','fe-fest-2026','fe-org-0002',NULL,'Ishan Patel','male',NULL,'HS',NULL,'107','FE-107','active',NULL,NULL,'Royal Blue House',NULL,NULL,1,0,0,NULL,'ishan-patel-107',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-108','fe-tenant-0001','fe-fest-2026','fe-org-0002',NULL,'Ananya Joseph','female',NULL,'SUB',NULL,'108','FE-108','active',NULL,NULL,'Royal Blue House',NULL,NULL,1,0,0,NULL,'ananya-joseph-108',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-109','fe-tenant-0001','fe-fest-2026','fe-org-0003',NULL,'Nihal Ashraf','male',NULL,'SR',NULL,'109','FE-109','active',NULL,NULL,'Amber House',NULL,NULL,1,0,0,NULL,'nihal-ashraf-109',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-110','fe-tenant-0001','fe-fest-2026','fe-org-0003',NULL,'Sana Mariam','female',NULL,'JR',NULL,'110','FE-110','active',NULL,NULL,'Amber House',NULL,NULL,1,0,0,NULL,'sana-mariam-110',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-111','fe-tenant-0001','fe-fest-2026','fe-org-0003',NULL,'Devika Raj','female',NULL,'HS',NULL,'111','FE-111','active',NULL,NULL,'Amber House',NULL,NULL,1,0,0,NULL,'devika-raj-111',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-112','fe-tenant-0001','fe-fest-2026','fe-org-0004',NULL,'Kiran Thomas','male',NULL,'SR',NULL,'112','FE-112','active',NULL,NULL,'Crimson House',NULL,NULL,1,0,0,NULL,'kiran-thomas-112',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-113','fe-tenant-0001','fe-fest-2026','fe-org-0004',NULL,'Fiza Basheer','female',NULL,'JR',NULL,'113','FE-113','active',NULL,NULL,'Crimson House',NULL,NULL,1,0,0,NULL,'fiza-basheer-113',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "participants" ("id","tenant_id","festival_id","organisation_id","user_id","name","gender","dob","category_code","photo_url","chest_number","unique_code","status","phone","email","org_name","age","class_std","is_verified","is_locked","is_terminated","termination_reason","profile_slug","profile_bio","public_profile_enabled","show_organisation_public","profile_photo_object_key","created_at","updated_at") VALUES('fe-part-114','fe-tenant-0001','fe-fest-2026','fe-org-0004',NULL,'Arjun Das','male',NULL,'KIDS',NULL,'114','FE-114','active',NULL,NULL,'Crimson House',NULL,NULL,1,0,0,NULL,'arjun-das-114',NULL,1,1,NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE registrations (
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
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-01','fe-tenant-0001','fe-fest-2026','fe-item-001','fe-part-101',NULL,'fe-org-0001','approved',NULL,'A',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-02','fe-tenant-0001','fe-fest-2026','fe-item-001','fe-part-105',NULL,'fe-org-0002','approved',NULL,'B',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-03','fe-tenant-0001','fe-fest-2026','fe-item-001','fe-part-109',NULL,'fe-org-0003','approved',NULL,'C',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-04','fe-tenant-0001','fe-fest-2026','fe-item-001','fe-part-112',NULL,'fe-org-0004','approved',NULL,'D',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-05','fe-tenant-0001','fe-fest-2026','fe-item-002','fe-part-102',NULL,'fe-org-0001','approved',NULL,'A',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-06','fe-tenant-0001','fe-fest-2026','fe-item-002','fe-part-106',NULL,'fe-org-0002','approved',NULL,'B',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-07','fe-tenant-0001','fe-fest-2026','fe-item-002','fe-part-110',NULL,'fe-org-0003','approved',NULL,'C',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-08','fe-tenant-0001','fe-fest-2026','fe-item-002','fe-part-113',NULL,'fe-org-0004','approved',NULL,'D',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-09','fe-tenant-0001','fe-fest-2026','fe-item-003','fe-part-103',NULL,'fe-org-0001','approved',NULL,'A',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-10','fe-tenant-0001','fe-fest-2026','fe-item-003','fe-part-107',NULL,'fe-org-0002','approved',NULL,'B',0,'individual',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-11','fe-tenant-0001','fe-fest-2026','fe-item-004','fe-part-101',NULL,'fe-org-0001','approved',NULL,'A',1,'group',NULL,'campus',0,1,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-12','fe-tenant-0001','fe-fest-2026','fe-item-004','fe-part-105',NULL,'fe-org-0002','pending',NULL,NULL,1,'group',NULL,'campus',0,0,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "registrations" ("id","tenant_id","festival_id","item_id","participant_id","group_leader_participant_id","organisation_id","status","approved_by","code_letter","is_group_registration","entry_kind","entry_chest_number","level","is_locked","is_verified","general_division","raw_group_members","substage_label","checkin_status","created_at","updated_at") VALUES('fe-reg-13','fe-tenant-0001','fe-fest-2026','fe-item-005','fe-part-111',NULL,'fe-org-0003','pending',NULL,NULL,0,'individual',NULL,'campus',0,0,NULL,'[]',NULL,'pending','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE group_members (
  id TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  is_locked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "group_members" ("id","registration_id","participant_id","is_locked","created_at") VALUES('fe-gm-01','fe-reg-11','fe-part-101',0,'2026-12-11T23:16:10.836Z');
INSERT INTO "group_members" ("id","registration_id","participant_id","is_locked","created_at") VALUES('fe-gm-02','fe-reg-11','fe-part-102',0,'2026-12-11T23:16:10.836Z');
INSERT INTO "group_members" ("id","registration_id","participant_id","is_locked","created_at") VALUES('fe-gm-03','fe-reg-11','fe-part-103',0,'2026-12-11T23:16:10.836Z');
INSERT INTO "group_members" ("id","registration_id","participant_id","is_locked","created_at") VALUES('fe-gm-04','fe-reg-12','fe-part-105',0,'2026-12-11T23:16:10.836Z');
INSERT INTO "group_members" ("id","registration_id","participant_id","is_locked","created_at") VALUES('fe-gm-05','fe-reg-12','fe-part-106',0,'2026-12-11T23:16:10.836Z');
CREATE TABLE venues (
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
INSERT INTO "venues" ("id","tenant_id","festival_id","name","venue_type","capacity","location","stage_pin","created_at","updated_at") VALUES('fe-venue-01','fe-tenant-0001','fe-fest-2026','Main Auditorium — Stage 1','stage',500,'Central Block','1001','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "venues" ("id","tenant_id","festival_id","name","venue_type","capacity","location","stage_pin","created_at","updated_at") VALUES('fe-venue-02','fe-tenant-0001','fe-fest-2026','Harmony Hall — Stage 2','stage',250,'East Wing','1002','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "venues" ("id","tenant_id","festival_id","name","venue_type","capacity","location","stage_pin","created_at","updated_at") VALUES('fe-venue-03','fe-tenant-0001','fe-fest-2026','Literary Pavilion — Hall 3','off_stage',120,'Library Annex','1003','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE schedules (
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
INSERT INTO "schedules" ("id","tenant_id","festival_id","item_id","venue_id","start_time","end_time","judge_panel_id","status","buffer_minutes","expected_judge_count","official_participant_bracket","is_shuffle_locked","shuffle_locked_at","shuffle_locked_by","is_public_visible","is_postponed","substage_config","notification_sent","bulk_break_context","created_at","updated_at") VALUES('fe-sched-01','fe-tenant-0001','fe-fest-2026','fe-item-001','fe-venue-01','2026-12-11T09:00:00.000Z','2026-12-11T10:30:00.000Z',NULL,'completed',5,3,NULL,0,NULL,NULL,1,0,'[]',0,'{}','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "schedules" ("id","tenant_id","festival_id","item_id","venue_id","start_time","end_time","judge_panel_id","status","buffer_minutes","expected_judge_count","official_participant_bracket","is_shuffle_locked","shuffle_locked_at","shuffle_locked_by","is_public_visible","is_postponed","substage_config","notification_sent","bulk_break_context","created_at","updated_at") VALUES('fe-sched-02','fe-tenant-0001','fe-fest-2026','fe-item-002','fe-venue-02','2026-12-11T10:00:00.000Z','2026-12-11T11:30:00.000Z',NULL,'completed',5,2,NULL,0,NULL,NULL,1,0,'[]',0,'{}','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "schedules" ("id","tenant_id","festival_id","item_id","venue_id","start_time","end_time","judge_panel_id","status","buffer_minutes","expected_judge_count","official_participant_bracket","is_shuffle_locked","shuffle_locked_at","shuffle_locked_by","is_public_visible","is_postponed","substage_config","notification_sent","bulk_break_context","created_at","updated_at") VALUES('fe-sched-03','fe-tenant-0001','fe-fest-2026','fe-item-003','fe-venue-01','2026-12-11T11:00:00.000Z','2026-12-11T12:30:00.000Z',NULL,'ongoing',5,3,NULL,0,NULL,NULL,1,0,'[]',0,'{}','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "schedules" ("id","tenant_id","festival_id","item_id","venue_id","start_time","end_time","judge_panel_id","status","buffer_minutes","expected_judge_count","official_participant_bracket","is_shuffle_locked","shuffle_locked_at","shuffle_locked_by","is_public_visible","is_postponed","substage_config","notification_sent","bulk_break_context","created_at","updated_at") VALUES('fe-sched-04','fe-tenant-0001','fe-fest-2026','fe-item-004','fe-venue-01','2026-12-11T14:00:00.000Z','2026-12-11T15:30:00.000Z',NULL,'scheduled',5,3,NULL,0,NULL,NULL,1,0,'[]',0,'{}','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "schedules" ("id","tenant_id","festival_id","item_id","venue_id","start_time","end_time","judge_panel_id","status","buffer_minutes","expected_judge_count","official_participant_bracket","is_shuffle_locked","shuffle_locked_at","shuffle_locked_by","is_public_visible","is_postponed","substage_config","notification_sent","bulk_break_context","created_at","updated_at") VALUES('fe-sched-05','fe-tenant-0001','fe-fest-2026','fe-item-005','fe-venue-03','2026-12-12T09:30:00.000Z','2026-12-12T10:30:00.000Z',NULL,'scheduled',5,2,NULL,0,NULL,NULL,1,0,'[]',0,'{}','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "schedules" ("id","tenant_id","festival_id","item_id","venue_id","start_time","end_time","judge_panel_id","status","buffer_minutes","expected_judge_count","official_participant_bracket","is_shuffle_locked","shuffle_locked_at","shuffle_locked_by","is_public_visible","is_postponed","substage_config","notification_sent","bulk_break_context","created_at","updated_at") VALUES('fe-sched-06','fe-tenant-0001','fe-fest-2026','fe-item-007','fe-venue-02','2026-12-12T13:30:00.000Z','2026-12-12T15:00:00.000Z',NULL,'scheduled',5,3,NULL,0,NULL,NULL,1,0,'[]',0,'{}','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE attendance (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  schedule_id TEXT NOT NULL,
  checkin_time TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  checkin_method TEXT DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'present'
);
CREATE TABLE schedule_topics (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  topic_text TEXT NOT NULL,
  topic_number INTEGER DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  is_drawn INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE schedule_topic_draws (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  topic_id TEXT REFERENCES schedule_topics(id) ON DELETE SET NULL,
  registration_id TEXT,
  display_state TEXT DEFAULT 'idle',
  is_paused INTEGER NOT NULL DEFAULT 0,
  drawn_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE judges (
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
INSERT INTO "judges" ("id","tenant_id","festival_id","name","phone","specialization","login_user_id","handbook_received","is_approved","login_pin","created_at","updated_at") VALUES('fe-judge-01','fe-tenant-0001','fe-fest-2026','Dr. Lakshmi Menon','+91-9847100201','["Classical Music","Stage"]',NULL,0,1,'4411','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "judges" ("id","tenant_id","festival_id","name","phone","specialization","login_user_id","handbook_received","is_approved","login_pin","created_at","updated_at") VALUES('fe-judge-02','fe-tenant-0001','fe-fest-2026','Prof. Thomas Mathew','+91-9847100202','["Elocution","Debate","Literary"]',NULL,0,1,'4422','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "judges" ("id","tenant_id","festival_id","name","phone","specialization","login_user_id","handbook_received","is_approved","login_pin","created_at","updated_at") VALUES('fe-judge-03','fe-tenant-0001','fe-fest-2026','Ustad Rafiq Ahmed','+91-9847100203','["Music","Group Song","Poetry"]',NULL,0,1,'4433','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE schedule_judge_assignments (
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
INSERT INTO "schedule_judge_assignments" ("id","tenant_id","schedule_id","judge_id","status","assigned_at","assigned_by","removed_at","removed_by","removal_reason") VALUES('fe-sja-01','fe-tenant-0001','fe-sched-01','fe-judge-01','active','2026-12-11T23:16:10.836Z',NULL,NULL,NULL,NULL);
INSERT INTO "schedule_judge_assignments" ("id","tenant_id","schedule_id","judge_id","status","assigned_at","assigned_by","removed_at","removed_by","removal_reason") VALUES('fe-sja-02','fe-tenant-0001','fe-sched-01','fe-judge-03','active','2026-12-11T23:16:10.836Z',NULL,NULL,NULL,NULL);
INSERT INTO "schedule_judge_assignments" ("id","tenant_id","schedule_id","judge_id","status","assigned_at","assigned_by","removed_at","removed_by","removal_reason") VALUES('fe-sja-03','fe-tenant-0001','fe-sched-02','fe-judge-02','active','2026-12-11T23:16:10.836Z',NULL,NULL,NULL,NULL);
INSERT INTO "schedule_judge_assignments" ("id","tenant_id","schedule_id","judge_id","status","assigned_at","assigned_by","removed_at","removed_by","removal_reason") VALUES('fe-sja-04','fe-tenant-0001','fe-sched-03','fe-judge-01','active','2026-12-11T23:16:10.836Z',NULL,NULL,NULL,NULL);
INSERT INTO "schedule_judge_assignments" ("id","tenant_id","schedule_id","judge_id","status","assigned_at","assigned_by","removed_at","removed_by","removal_reason") VALUES('fe-sja-05','fe-tenant-0001','fe-sched-03','fe-judge-02','active','2026-12-11T23:16:10.836Z',NULL,NULL,NULL,NULL);
CREATE TABLE judge_tokens (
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
INSERT INTO "judge_tokens" ("id","judge_id","schedule_id","tenant_id","created_by","token","token_hash","is_used","used_at","expires_at","is_revoked","revoked_at","status","device_id","device_info","created_at") VALUES('fe-jtok-01','fe-judge-01','fe-sched-03','fe-tenant-0001',NULL,'FE2026',NULL,1,'2026-12-13T19:19:42.948Z','2026-12-31T23:59:59.000Z',0,NULL,'approved','dev_j2yawuf0ceke4upu8i3gfh','"Browser (Linux)"','2026-12-11T23:16:10.836Z');
CREATE TABLE judge_activity_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  judge_id TEXT,
  schedule_id TEXT,
  token_id TEXT,
  action TEXT NOT NULL,
  details TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "judge_activity_logs" ("id","tenant_id","judge_id","schedule_id","token_id","action","details","created_at") VALUES('82419910-410c-4a3d-8046-e2777be4ecfb','fe-tenant-0001','fe-judge-01','fe-sched-03',NULL,'activity','{}','2026-12-13T19:24:23.991Z');
INSERT INTO "judge_activity_logs" ("id","tenant_id","judge_id","schedule_id","token_id","action","details","created_at") VALUES('67b1b6c0-d9bb-4b3c-8d28-c7aea862a76f','fe-tenant-0001','fe-judge-01','fe-sched-03',NULL,'activity','{}','2026-12-13T19:30:28.897Z');
CREATE TABLE mark_entries (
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
INSERT INTO "mark_entries" ("id","tenant_id","schedule_id","judge_id","registration_id","criteria_scores","total_mark","is_draft","is_final","submitted_at","entry_mode_snapshot","max_mark_snapshot","criteria_snapshot","token_id","created_at","updated_at") VALUES('fe-mark-01','fe-tenant-0001','fe-sched-01','fe-judge-01','fe-reg-01','{"technique":32,"expression":31,"overall":28}',91,0,1,'2026-12-11T10:35:00.000Z','criteria',100,'[]',NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "mark_entries" ("id","tenant_id","schedule_id","judge_id","registration_id","criteria_scores","total_mark","is_draft","is_final","submitted_at","entry_mode_snapshot","max_mark_snapshot","criteria_snapshot","token_id","created_at","updated_at") VALUES('fe-mark-02','fe-tenant-0001','fe-sched-01','fe-judge-01','fe-reg-02','{"technique":30,"expression":29,"overall":26}',85,0,1,'2026-12-11T10:36:00.000Z','criteria',100,'[]',NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "mark_entries" ("id","tenant_id","schedule_id","judge_id","registration_id","criteria_scores","total_mark","is_draft","is_final","submitted_at","entry_mode_snapshot","max_mark_snapshot","criteria_snapshot","token_id","created_at","updated_at") VALUES('fe-mark-03','fe-tenant-0001','fe-sched-01','fe-judge-01','fe-reg-03','{"technique":27,"expression":27,"overall":24}',78,0,1,'2026-12-11T10:37:00.000Z','criteria',100,'[]',NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "mark_entries" ("id","tenant_id","schedule_id","judge_id","registration_id","criteria_scores","total_mark","is_draft","is_final","submitted_at","entry_mode_snapshot","max_mark_snapshot","criteria_snapshot","token_id","created_at","updated_at") VALUES('fe-mark-04','fe-tenant-0001','fe-sched-01','fe-judge-01','fe-reg-04','{"technique":25,"expression":24,"overall":22}',71,0,1,'2026-12-11T10:38:00.000Z','criteria',100,'[]',NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE scoring_rules (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  item_id TEXT,
  item_type TEXT,
  entry_mode TEXT DEFAULT 'criteria',
  max_mark REAL DEFAULT 100,
  pass_mark REAL DEFAULT 40,
  criteria_json TEXT DEFAULT '[]',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "scoring_rules" ("id","tenant_id","festival_id","item_id","item_type","entry_mode","max_mark","pass_mark","criteria_json","is_default","created_at","updated_at") VALUES('fe-srule-01','fe-tenant-0001','fe-fest-2026',NULL,'stage','criteria',100,40,'[{"key":"technique","label":"Technique & Rhythm","max":35},{"key":"expression","label":"Expression & Stage Presence","max":35},{"key":"overall","label":"Overall Impact","max":30}]',1,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE scoring_criteria (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  scoring_rule_id TEXT,
  item_id TEXT,
  name TEXT NOT NULL,
  max_score REAL NOT NULL DEFAULT 25,
  weight REAL DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE points_config (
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
INSERT INTO "points_config" ("id","tenant_id","festival_id","config_version","individual_first","individual_second","individual_third","group_first","group_second","group_third","grade_a_plus","grade_a","grade_b","grade_c","thresholds","config_json","change_reason","created_at","updated_at") VALUES('fe-pconf-01','fe-tenant-0001','fe-fest-2026',1,5,3,1,10,6,3,5,3,1,0,'{"A+":80,"A":70,"B":60,"C":50}','{}',NULL,'2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE points_config_versions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT NOT NULL,
  config_version INTEGER NOT NULL,
  config_snapshot TEXT DEFAULT '{}',
  change_reason TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE grace_workspaces (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT NOT NULL,
  organisation_id TEXT,
  status TEXT DEFAULT 'draft',
  total_grace_marks REAL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE grace_submissions (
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
CREATE TABLE results (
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
INSERT INTO "results" ("id","tenant_id","festival_id","item_id","registration_id","schedule_id","total_score","rank","grade","points_awarded","grade_only","published","published_at","published_by","result_status","public_visible","public_result_no","points_config_version","points_calculation","audit_log","created_at","updated_at") VALUES('fe-res-01','fe-tenant-0001','fe-fest-2026','fe-item-001','fe-reg-01','fe-sched-01',91,1,'A+',10,0,1,'2026-12-11T11:00:00.000Z',NULL,'published',1,1,1,'{}','[]','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "results" ("id","tenant_id","festival_id","item_id","registration_id","schedule_id","total_score","rank","grade","points_awarded","grade_only","published","published_at","published_by","result_status","public_visible","public_result_no","points_config_version","points_calculation","audit_log","created_at","updated_at") VALUES('fe-res-02','fe-tenant-0001','fe-fest-2026','fe-item-001','fe-reg-02','fe-sched-01',85,2,'A+',8,0,1,'2026-12-11T11:00:00.000Z',NULL,'published',1,1,1,'{}','[]','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "results" ("id","tenant_id","festival_id","item_id","registration_id","schedule_id","total_score","rank","grade","points_awarded","grade_only","published","published_at","published_by","result_status","public_visible","public_result_no","points_config_version","points_calculation","audit_log","created_at","updated_at") VALUES('fe-res-03','fe-tenant-0001','fe-fest-2026','fe-item-001','fe-reg-03','fe-sched-01',78,3,'A',4,0,1,'2026-12-11T11:00:00.000Z',NULL,'published',1,1,1,'{}','[]','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "results" ("id","tenant_id","festival_id","item_id","registration_id","schedule_id","total_score","rank","grade","points_awarded","grade_only","published","published_at","published_by","result_status","public_visible","public_result_no","points_config_version","points_calculation","audit_log","created_at","updated_at") VALUES('fe-res-04','fe-tenant-0001','fe-fest-2026','fe-item-001','fe-reg-04','fe-sched-01',71,NULL,'A',3,0,1,'2026-12-11T11:00:00.000Z',NULL,'published',1,1,1,'{}','[]','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "results" ("id","tenant_id","festival_id","item_id","registration_id","schedule_id","total_score","rank","grade","points_awarded","grade_only","published","published_at","published_by","result_status","public_visible","public_result_no","points_config_version","points_calculation","audit_log","created_at","updated_at") VALUES('fe-res-05','fe-tenant-0001','fe-fest-2026','fe-item-002','fe-reg-06','fe-sched-02',93,1,'A+',10,0,1,'2026-12-11T12:00:00.000Z',NULL,'published',1,2,1,'{}','[]','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "results" ("id","tenant_id","festival_id","item_id","registration_id","schedule_id","total_score","rank","grade","points_awarded","grade_only","published","published_at","published_by","result_status","public_visible","public_result_no","points_config_version","points_calculation","audit_log","created_at","updated_at") VALUES('fe-res-06','fe-tenant-0001','fe-fest-2026','fe-item-002','fe-reg-05','fe-sched-02',87,2,'A+',8,0,1,'2026-12-11T12:00:00.000Z',NULL,'published',1,2,1,'{}','[]','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "results" ("id","tenant_id","festival_id","item_id","registration_id","schedule_id","total_score","rank","grade","points_awarded","grade_only","published","published_at","published_by","result_status","public_visible","public_result_no","points_config_version","points_calculation","audit_log","created_at","updated_at") VALUES('fe-res-07','fe-tenant-0001','fe-fest-2026','fe-item-002','fe-reg-08','fe-sched-02',81,3,'A+',6,0,1,'2026-12-11T12:00:00.000Z',NULL,'published',1,2,1,'{}','[]','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
INSERT INTO "results" ("id","tenant_id","festival_id","item_id","registration_id","schedule_id","total_score","rank","grade","points_awarded","grade_only","published","published_at","published_by","result_status","public_visible","public_result_no","points_config_version","points_calculation","audit_log","created_at","updated_at") VALUES('fe-res-08','fe-tenant-0001','fe-fest-2026','fe-item-002','fe-reg-07','fe-sched-02',74,NULL,'A',3,0,1,'2026-12-11T12:00:00.000Z',NULL,'published',1,2,1,'{}','[]','2026-12-11T23:16:10.836Z','2026-12-11T23:16:10.836Z');
CREATE TABLE festival_leaderboard_settings (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT NOT NULL UNIQUE,
  public_enabled INTEGER NOT NULL DEFAULT 1,
  ranking_mode TEXT NOT NULL DEFAULT 'points',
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
INSERT INTO "festival_leaderboard_settings" ("id","tenant_id","festival_id","public_enabled","ranking_mode","show_item_results","show_participant_standings","show_schedule_public","show_media_public","show_candidate_search","item_limit","published_count_label","theme_config","agent_prompt","updated_at") VALUES('fe-lbs-01','fe-tenant-0001','fe-fest-2026',1,'points',1,1,1,1,1,NULL,NULL,'{}',NULL,'2026-12-11T23:16:10.836Z');
CREATE TABLE poster_templates (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  name TEXT NOT NULL,
  template_type TEXT DEFAULT 'result',
  width INTEGER DEFAULT 1080,
  height INTEGER DEFAULT 1080,
  canvas_json TEXT DEFAULT '{}',
  background_url TEXT,
  preview_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE generated_assets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  item_id TEXT,
  result_id TEXT,
  template_id TEXT,
  asset_type TEXT DEFAULT 'poster',
  title TEXT,
  storage_path TEXT,
  public_url TEXT,
  resolution TEXT DEFAULT 'full',
  mime_type TEXT DEFAULT 'image/jpeg',
  file_size INTEGER,
  status TEXT DEFAULT 'ready',
  public_visible INTEGER NOT NULL DEFAULT 1,
  metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE generated_posters (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  item_id TEXT,
  template_id TEXT,
  storage_path TEXT,
  public_url TEXT,
  status TEXT DEFAULT 'ready',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE poster_approval_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  asset_id TEXT,
  requested_by TEXT,
  status TEXT DEFAULT 'pending',
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE public_snapshot_revisions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "public_snapshot_revisions" ("id","tenant_id","festival_id","revision","updated_at") VALUES('fe-snap-01','fe-tenant-0001','fe-fest-2026',1,'2026-12-11T23:16:10.836Z');
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_id TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT DEFAULT 'general',
  is_read INTEGER NOT NULL DEFAULT 0,
  payload TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "notifications" ("id","tenant_id","user_id","title","body","category","is_read","payload","created_at") VALUES('fe-notif-01','fe-tenant-0001','fe-user-admin','Welcome to Festevent 2026','Your Cloudflare Workers + D1 workspace is live with sample competitions, schedules, and results.','system',0,'{}','2026-12-11T23:16:10.836Z');
INSERT INTO "notifications" ("id","tenant_id","user_id","title","body","category","is_read","payload","created_at") VALUES('fe-notif-02','fe-tenant-0001','fe-user-admin','Results Published — Classical Vocal Solo','Official standings for Classical Vocal Solo are now live on the public leaderboard.','results',0,'{}','2026-12-11T23:16:10.836Z');
CREATE TABLE notification_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  channel TEXT DEFAULT 'push',
  target_scope TEXT DEFAULT 'all',
  sent_by TEXT,
  status TEXT DEFAULT 'sent',
  metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE user_notification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  tenant_id TEXT,
  token TEXT NOT NULL,
  platform TEXT DEFAULT 'web',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE admin_web_push_subscriptions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_id TEXT,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT,
  auth TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE system_api_keys (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  provider TEXT NOT NULL,
  key_name TEXT,
  key_value TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "system_api_keys" ("id","tenant_id","provider","key_name","key_value","is_active","created_at") VALUES('79414997-7988-40f3-872b-1ed4c5f25b4a','fe-tenant-0001','festival_readonly_portal','fe-fest-2026','{"link_id":"fv_474a3106e8","pin":"1950","festival_id":"fe-fest-2026","tenant_id":"fe-tenant-0001","failed_attempts":0}',1,'2026-12-13T21:27:09.007Z');
CREATE TABLE system_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  event_type TEXT NOT NULL,
  severity TEXT DEFAULT 'info',
  message TEXT,
  payload TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE export_jobs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  job_type TEXT NOT NULL,
  status TEXT DEFAULT 'completed',
  file_url TEXT,
  object_key TEXT,
  requested_by TEXT,
  metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE import_sessions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  import_type TEXT NOT NULL,
  status TEXT DEFAULT 'completed',
  total_rows INTEGER DEFAULT 0,
  processed_rows INTEGER DEFAULT 0,
  error_summary TEXT DEFAULT '[]',
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE participant_unit_batches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  organisation_id TEXT,
  status TEXT DEFAULT 'applied',
  affected_count INTEGER DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE participant_unit_audit_logs (
  id TEXT PRIMARY KEY,
  batch_id TEXT,
  tenant_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  previous_organisation_id TEXT,
  new_organisation_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE smart_announcer_credentials (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  device_name TEXT,
  pin_code TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE smart_announcer_sessions (
  id TEXT PRIMARY KEY,
  credential_id TEXT,
  tenant_id TEXT NOT NULL,
  device_token TEXT NOT NULL UNIQUE,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE smart_announcer_batches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  festival_id TEXT,
  title TEXT,
  status TEXT DEFAULT 'queued',
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE smart_announcer_queue (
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
CREATE TABLE file_metadata (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  festival_id TEXT,
  object_key TEXT NOT NULL,
  file_url TEXT,
  bucket_name TEXT DEFAULT 'festevent-assets',
  content_type TEXT,
  file_size INTEGER,
  visibility TEXT DEFAULT 'public',
  uploaded_by TEXT,
  metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE storage_objects (
  object_key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  content_length INTEGER NOT NULL DEFAULT 0,
  etag TEXT NOT NULL,
  body_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE tenant_ai_request_limits (
  tenant_id TEXT NOT NULL,
  client_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, client_hash, window_start)
);
CREATE INDEX idx_sessions_user_id ON sessions(user_id);
CREATE INDEX idx_sessions_refresh_hash ON sessions(refresh_token_hash);
CREATE INDEX idx_organisations_tenant ON organisations(tenant_id);
CREATE INDEX idx_organisations_parent ON organisations(parent_id);
CREATE INDEX idx_profiles_tenant ON profiles(tenant_id);
CREATE INDEX idx_festival_calendar_tenant ON festival_calendar(tenant_id, is_active);
CREATE INDEX idx_festival_categories_festival ON festival_categories(festival_id, sort_order);
CREATE INDEX idx_festival_teams_festival ON festival_teams(festival_id);
CREATE INDEX idx_team_leader_assignments_user ON team_leader_assignments(user_id, status);
CREATE INDEX idx_items_festival ON items(festival_id, is_active);
CREATE INDEX idx_items_tenant ON items(tenant_id);
CREATE INDEX idx_participants_festival ON participants(festival_id);
CREATE INDEX idx_participants_tenant ON participants(tenant_id);
CREATE INDEX idx_participants_org ON participants(organisation_id);
CREATE INDEX idx_participants_chest ON participants(festival_id, chest_number);
CREATE INDEX idx_participants_slug ON participants(profile_slug);
CREATE INDEX idx_registrations_festival ON registrations(festival_id);
CREATE INDEX idx_registrations_item ON registrations(item_id);
CREATE INDEX idx_registrations_participant ON registrations(participant_id);
CREATE INDEX idx_registrations_org ON registrations(organisation_id);
CREATE INDEX idx_group_members_reg ON group_members(registration_id);
CREATE INDEX idx_group_members_part ON group_members(participant_id);
CREATE INDEX idx_venues_tenant ON venues(tenant_id);
CREATE INDEX idx_schedules_festival ON schedules(festival_id, start_time);
CREATE INDEX idx_schedules_venue ON schedules(venue_id);
CREATE INDEX idx_schedules_item ON schedules(item_id);
CREATE INDEX idx_attendance_schedule ON attendance(schedule_id);
CREATE INDEX idx_judges_tenant ON judges(tenant_id);
CREATE INDEX idx_sja_schedule ON schedule_judge_assignments(schedule_id, status);
CREATE INDEX idx_judge_tokens_token ON judge_tokens(token);
CREATE INDEX idx_judge_tokens_schedule ON judge_tokens(schedule_id);
CREATE INDEX idx_mark_entries_schedule ON mark_entries(schedule_id);
CREATE INDEX idx_results_festival ON results(festival_id, published, public_visible);
CREATE INDEX idx_results_schedule ON results(schedule_id);
CREATE INDEX idx_results_reg ON results(registration_id);
CREATE UNIQUE INDEX idx_tenants_subdomain ON tenants(LOWER(subdomain));
CREATE INDEX idx_tenant_ai_request_limits_window
  ON tenant_ai_request_limits(window_start);
CREATE INDEX idx_file_metadata_public_object
  ON file_metadata(object_key, visibility);
CREATE INDEX idx_generated_assets_public_storage_path
  ON generated_assets(storage_path, public_visible);
CREATE INDEX idx_system_api_keys_tenant_provider ON system_api_keys(tenant_id, provider, is_active);
CREATE VIEW vw_public_results AS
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
CREATE VIEW vw_public_leaderboard AS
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
CREATE VIEW vw_public_schedule AS
SELECT
  s.id,
  s.tenant_id,
  s.festival_id,
  s.item_id,
  s.venue_id,
  s.start_time,
  s.end_time,
  s.status,
  s.is_postponed,
  i.item_code,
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
CREATE VIEW vw_public_participants AS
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
CREATE VIEW vw_public_live_status AS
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
