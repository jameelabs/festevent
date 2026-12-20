import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import worker from '../src/index.ts';
import { signJwt } from '../src/utils/crypto.ts';
import { resetSchemaSyncCache } from '../src/utils/schemaSync.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKER_ROOT = path.resolve(__dirname, '..');
const SCHEMA_SQL = fs.readFileSync(path.join(WORKER_ROOT, 'schema.sql'), 'utf8');

function createBookmarkAwareD1Adapter(sqlite) {
  let writeSeq = 0;

  function makeStatement(sql, boundParams = [], onBookmark) {
    const isWrite = /^\s*(?:INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER)\b/i.test(sql);
    const nextBookmark = () => {
      if (isWrite) writeSeq += 1;
      const bk = `bk-${writeSeq}`;
      if (onBookmark) onBookmark(bk);
      return bk;
    };

    return {
      sql,
      params: boundParams,
      bind(...params) {
        return makeStatement(sql, params, onBookmark);
      },
      async all() {
        const stmt = sqlite.prepare(sql);
        const results = stmt.all(...boundParams);
        const bookmark = nextBookmark();
        return { results, success: true, meta: { bookmark } };
      },
      async first(colName) {
        const stmt = sqlite.prepare(sql);
        const row = stmt.get(...boundParams);
        nextBookmark();
        if (!row) return null;
        return colName ? row[colName] : row;
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...boundParams);
        const bookmark = nextBookmark();
        return {
          results: [],
          success: true,
          meta: {
            changes: Number(info?.changes ?? 0),
            last_row_id: Number(info?.lastInsertRowid ?? 0),
            bookmark,
          },
        };
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql, []);
    },
    withSession(initialBookmark) {
      let currentBookmark = initialBookmark === 'first-unconstrained' ? `bk-${writeSeq}` : initialBookmark;
      const updateBookmark = (bk) => {
        currentBookmark = bk;
      };
      return {
        prepare(sql) {
          return makeStatement(sql, [], updateBookmark);
        },
        async batch(statements) {
          const results = [];
          for (const stmt of statements) {
            if (/RETURNING|^\s*(SELECT|PRAGMA|WITH)/i.test(stmt.sql)) {
              results.push(await stmt.all());
            } else {
              results.push(await stmt.run());
            }
          }
          return results;
        },
        getBookmark() {
          return currentBookmark;
        },
      };
    },
  };
}

async function setupHarness() {
  resetSchemaSyncCache();
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA_SQL);

  const jwtSecret = 'test-program-management-secret-key-32-chars!!';
  const tenantId = 'tenant-main';
  const otherTenantId = 'tenant-other';
  const festivalId = 'fest-2026';
  const adminUserId = 'admin-1';
  const teamLeaderId = 'leader-1';
  const otherAdminId = 'admin-other';
  const now = new Date().toISOString();

  sqlite.prepare(`
    INSERT INTO tenants (id, name, org_type, subscription_status, access_disabled)
    VALUES (?, 'Main Org', 'state', 'active', 0), (?, 'Other Org', 'state', 'active', 0)
  `).run(tenantId, otherTenantId);

  sqlite.prepare(`
    INSERT INTO users (id, email, username, password_hash, salt, role, is_active, created_at, updated_at)
    VALUES
      (?, 'admin@main.test', 'main_admin', 'hash', 'salt', 'admin', 1, ?, ?),
      (?, 'leader@main.test', 'main_leader', 'hash', 'salt', 'team_leader', 1, ?, ?),
      (?, 'admin@other.test', 'other_admin', 'hash', 'salt', 'admin', 1, ?, ?)
  `).run(adminUserId, now, now, teamLeaderId, now, now, otherAdminId, now, now);

  sqlite.prepare(`
    INSERT INTO profiles (id, tenant_id, role, full_name, email, is_superadmin, created_at, updated_at)
    VALUES
      (?, ?, 'admin', 'Main Admin', 'admin@main.test', 0, ?, ?),
      (?, ?, 'team_leader', 'Team Leader', 'leader@main.test', 0, ?, ?),
      (?, ?, 'admin', 'Other Admin', 'admin@other.test', 0, ?, ?)
  `).run(
    adminUserId, tenantId, now, now,
    teamLeaderId, tenantId, now, now,
    otherAdminId, otherTenantId, now, now,
  );

  sqlite.prepare(`
    INSERT INTO festival_calendar (id, tenant_id, festival_year, level, custom_name, is_active, created_at, updated_at)
    VALUES (?, ?, 2026, 'state', 'Arts Fest 2026', 1, ?, ?)
  `).run(festivalId, tenantId, now, now);

  const adminToken = await signJwt(
    { sub: adminUserId, email: 'admin@main.test', role: 'admin', tenant_id: tenantId, is_superadmin: false, type: 'access' },
    jwtSecret,
    3600,
  );
  const leaderToken = await signJwt(
    { sub: teamLeaderId, email: 'leader@main.test', role: 'team_leader', tenant_id: tenantId, is_superadmin: false, type: 'access' },
    jwtSecret,
    3600,
  );
  const otherAdminToken = await signJwt(
    { sub: otherAdminId, email: 'admin@other.test', role: 'admin', tenant_id: otherTenantId, is_superadmin: false, type: 'access' },
    jwtSecret,
    3600,
  );

  const env = {
    DB: createBookmarkAwareD1Adapter(sqlite),
    JWT_SECRET: jwtSecret,
    APP_NAME: 'Festevent',
    CORS_ORIGINS: 'http://localhost:3000',
  };
  const ctx = { waitUntil() {}, passThroughOnException() {} };

  const callRpc = async (fnName, params, token = adminToken) => {
    const headers = {
      Origin: 'http://localhost:3000',
      'Content-Type': 'application/json',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = new Request(`https://api.jameelabs.com/api/rpc/${fnName}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ params }),
    });
    const res = await worker.fetch(req, env, ctx);
    const body = await res.json();
    return { status: res.status, headers: res.headers, body };
  };

  return {
    sqlite,
    tenantId,
    otherTenantId,
    festivalId,
    adminToken,
    leaderToken,
    otherAdminToken,
    callRpc,
    now,
  };
}

test('bulk_update_item_limits fixes 32 zero-limit programs in D1 SQL while preserving non-zero limits and supports Unlimited', async () => {
  const { sqlite, tenantId, festivalId, leaderToken, otherAdminToken, callRpc, now } = await setupHarness();

  const insertItem = sqlite.prepare(`
    INSERT INTO items (
      id, tenant_id, festival_id, item_code, item_name_ml, item_name_en,
      category_codes, participation_type, max_participants_per_team,
      group_min_members, group_max_members, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, '["SR"]', 'individual', ?, NULL, NULL, 1, ?, ?)
  `);

  for (let i = 1; i <= 32; i += 1) {
    insertItem.run(`zero-item-${i}`, tenantId, festivalId, `Z${String(i).padStart(3, '0')}`, `Zero Program ${i}`, `Zero Program ${i}`, 0, now, now);
  }
  for (let i = 1; i <= 5; i += 1) {
    insertItem.run(`ok-item-${i}`, tenantId, festivalId, `K${String(i).padStart(3, '0')}`, `Valid Program ${i}`, `Valid Program ${i}`, 3, now, now);
  }

  // Non-admin & cross-tenant must be blocked
  const unauth = await callRpc('bulk_update_item_limits', { p_festival_id: festivalId, p_mode: 'fix_zero_only', p_max_participants_per_team: 2 }, null);
  assert.equal(unauth.status, 401);

  const forbiddenRole = await callRpc('bulk_update_item_limits', { p_festival_id: festivalId, p_mode: 'fix_zero_only', p_max_participants_per_team: 2 }, leaderToken);
  assert.equal(forbiddenRole.status, 403);

  const crossTenant = await callRpc('bulk_update_item_limits', { p_festival_id: festivalId, p_mode: 'fix_zero_only', p_max_participants_per_team: 2 }, otherAdminToken);
  assert.equal(crossTenant.status, 403);

  // Reject setting limit to 0
  const invalidZero = await callRpc('bulk_update_item_limits', { p_festival_id: festivalId, p_mode: 'fix_zero_only', p_max_participants_per_team: 0 });
  assert.equal(invalidZero.status, 400);

  // Fix only the 32 zero-limit items -> 2
  const fixRes = await callRpc('bulk_update_item_limits', {
    p_festival_id: festivalId,
    p_mode: 'fix_zero_only',
    p_max_participants_per_team: 2,
  });
  assert.equal(fixRes.status, 200);
  assert.equal(fixRes.body.error, null);
  assert.equal(fixRes.body.data.updated_count, 32);
  assert.equal(fixRes.body.data.remaining_zero_count, 0);

  const countAt2 = sqlite.prepare(`SELECT COUNT(*) AS cnt FROM items WHERE festival_id = ? AND max_participants_per_team = 2`).get(festivalId).cnt;
  const countAt3 = sqlite.prepare(`SELECT COUNT(*) AS cnt FROM items WHERE festival_id = ? AND max_participants_per_team = 3`).get(festivalId).cnt;
  assert.equal(countAt2, 32);
  assert.equal(countAt3, 5);

  // Apply Unlimited (NULL) to all active programs
  const unlimitedRes = await callRpc('bulk_update_item_limits', {
    p_festival_id: festivalId,
    p_mode: 'all_active',
    p_max_participants_per_team: null,
  });
  assert.equal(unlimitedRes.status, 200);
  assert.equal(unlimitedRes.body.data.updated_count, 37);

  const nullCount = sqlite.prepare(`SELECT COUNT(*) AS cnt FROM items WHERE festival_id = ? AND max_participants_per_team IS NULL`).get(festivalId).cnt;
  assert.equal(nullCount, 37);
});

test('update_competition_item updates min/max members, explicit NULL Unlimited, and names directly in D1 SQL', async () => {
  const { sqlite, tenantId, festivalId, callRpc, now } = await setupHarness();

  sqlite.prepare(`
    INSERT INTO items (
      id, tenant_id, festival_id, item_code, item_name_ml, item_name_en,
      category_codes, item_type, participation_type, max_participants_per_team,
      group_min_members, group_max_members, is_active, created_at, updated_at
    ) VALUES ('grp-1', ?, ?, 'G001', 'ദഫ് മുട്ട്', 'Duff Muttu', '["GN"]', 'stage', 'group', 0, 5, 5, 1, ?, ?)
  `).run(tenantId, festivalId, now, now);

  // 1. Update max_participants_per_team from 0 -> 2 and group min/max to 4..8
  const res1 = await callRpc('update_competition_item', {
    p_festival_id: festivalId,
    p_item_id: 'grp-1',
    p_item_name_ml: 'ദഫ് മുട്ട് (പുതിയത്)',
    p_item_name_en: 'Duff Muttu Updated',
    p_category_codes: ['GN', 'SR'],
    p_item_type: 'stage',
    p_participation_type: 'group',
    p_max_participants_per_team: 2,
    p_group_min_members: 4,
    p_group_max_members: 8,
  });
  assert.equal(res1.status, 200);
  assert.equal(res1.body.data.max_participants_per_team, 2);
  assert.equal(res1.body.data.group_min_members, 4);
  assert.equal(res1.body.data.group_max_members, 8);
  assert.equal(res1.body.data.item_name_en, 'Duff Muttu Updated');

  // Verify raw SQL row updated
  const row1 = sqlite.prepare(`SELECT * FROM items WHERE id = 'grp-1'`).get();
  assert.equal(row1.max_participants_per_team, 2);
  assert.equal(row1.group_min_members, 4);
  assert.equal(row1.group_max_members, 8);
  assert.equal(row1.item_name_ml, 'ദഫ് മുട്ട് (പുതിയത്)');

  // 2. Explicitly clear max_participants_per_team to NULL (Unlimited)
  const res2 = await callRpc('update_competition_item', {
    p_festival_id: festivalId,
    p_item_id: 'grp-1',
    p_max_participants_per_team: null,
    p_item_type: null,
  });
  assert.equal(res2.status, 200);
  assert.equal(res2.body.data.max_participants_per_team, null);
  assert.equal(res2.body.data.item_type, null);

  const row2 = sqlite.prepare(`SELECT max_participants_per_team, item_type FROM items WHERE id = 'grp-1'`).get();
  assert.equal(row2.max_participants_per_team, null);
  assert.equal(row2.item_type, null);

  // 3. Reject invalid group_max < group_min and reject max_participants_per_team = 0
  const badMinMax = await callRpc('update_competition_item', {
    p_festival_id: festivalId,
    p_item_id: 'grp-1',
    p_group_min_members: 8,
    p_group_max_members: 4,
  });
  assert.equal(badMinMax.status, 400);

  const badZero = await callRpc('update_competition_item', {
    p_festival_id: festivalId,
    p_item_id: 'grp-1',
    p_max_participants_per_team: 0,
  });
  assert.equal(badZero.status, 400);
});

test('ensure_program_schedule + set_schedule_judges + generate_judge_token work for unscheduled uploaded programs', async () => {
  const { sqlite, tenantId, festivalId, callRpc, now } = await setupHarness();

  sqlite.prepare(`
    INSERT INTO items (
      id, tenant_id, festival_id, item_code, item_name_ml, item_name_en,
      category_codes, participation_type, max_participants_per_team, is_active, created_at, updated_at
    ) VALUES ('item-unsched', ?, ?, 'U001', 'പ്രസംഗം', 'Speech', '["SR"]', 'individual', 2, 1, ?, ?)
  `).run(tenantId, festivalId, now, now);

  sqlite.prepare(`
    INSERT INTO judges (id, tenant_id, festival_id, name, phone, specialization, is_approved, created_at)
    VALUES ('judge-1', ?, ?, 'Ustad Rahman', '9999999999', '["Literature"]', 1, ?)
  `).run(tenantId, festivalId, now);

  // 1. Ensure schedule creates a D1 schedule row
  const ensure1 = await callRpc('ensure_program_schedule', {
    p_festival_id: festivalId,
    p_item_id: 'item-unsched',
  });
  assert.equal(ensure1.status, 200);
  const scheduleId = ensure1.body.data.id;
  assert.ok(scheduleId);
  assert.equal(ensure1.body.data.item_id, 'item-unsched');

  // 2. Idempotent second call returns the same schedule
  const ensure2 = await callRpc('ensure_program_schedule', {
    p_festival_id: festivalId,
    p_item_id: 'item-unsched',
  });
  assert.equal(ensure2.status, 200);
  assert.equal(ensure2.body.data.id, scheduleId);

  // 3. Assign judge to the auto-created schedule
  const assignRes = await callRpc('set_schedule_judges', {
    p_schedule_id: scheduleId,
    p_judge_ids: ['judge-1'],
    p_expected_judge_count: 3,
  });
  assert.equal(assignRes.status, 200);

  const assignmentRow = sqlite.prepare(
    `SELECT * FROM schedule_judge_assignments WHERE schedule_id = ? AND judge_id = 'judge-1'`,
  ).get(scheduleId);
  assert.ok(assignmentRow);

  // 4. Generate judge access token for that schedule
  const tokenRes = await callRpc('generate_judge_token', {
    p_judge_id: 'judge-1',
    p_schedule_id: scheduleId,
    p_expiry_hours: 12,
  });
  assert.equal(tokenRes.status, 200);
  assert.ok(tokenRes.body.data.token);
  assert.ok(tokenRes.body.data.short_code || tokenRes.body.data.access_code || tokenRes.body.data.token);
});

test('get_program_paper_results and save_program_paper_results persist paper-judged results, enforce IDOR checks, and publish cleanly', async () => {
  const { sqlite, tenantId, festivalId, callRpc, now } = await setupHarness();

  sqlite.prepare(`
    INSERT INTO organisations (id, tenant_id, name, org_type, created_at, updated_at)
    VALUES ('team-a', ?, 'Team Alpha', 'unit', ?, ?), ('team-b', ?, 'Team Beta', 'unit', ?, ?)
  `).run(tenantId, now, now, tenantId, now, now);

  sqlite.prepare(`
    INSERT INTO items (
      id, tenant_id, festival_id, item_code, item_name_ml, item_name_en,
      category_codes, participation_type, max_participants_per_team, is_active, created_at, updated_at
    ) VALUES
      ('item-paper', ?, ?, 'P101', 'കഥാപ്രസംഗം', 'Storytelling', '["SR"]', 'individual', 2, 1, ?, ?),
      ('item-other', ?, ?, 'P102', 'കവിത', 'Poem', '["SR"]', 'individual', 2, 1, ?, ?)
  `).run(tenantId, festivalId, now, now, tenantId, festivalId, now, now);

  sqlite.prepare(`
    INSERT INTO participants (id, tenant_id, festival_id, organisation_id, name, chest_number, category_code, created_at)
    VALUES
      ('part-1', ?, ?, 'team-a', 'Ameen', '101', 'SR', ?),
      ('part-2', ?, ?, 'team-b', 'Fathima', '202', 'SR', ?)
  `).run(tenantId, festivalId, now, tenantId, festivalId, now);

  sqlite.prepare(`
    INSERT INTO registrations (id, tenant_id, festival_id, item_id, participant_id, organisation_id, code_letter, status, created_at)
    VALUES
      ('reg-1', ?, ?, 'item-paper', 'part-1', 'team-a', 'A', 'approved', ?),
      ('reg-2', ?, ?, 'item-paper', 'part-2', 'team-b', 'B', 'approved', ?),
      ('reg-foreign', ?, ?, 'item-other', 'part-1', 'team-a', 'C', 'approved', ?)
  `).run(tenantId, festivalId, now, tenantId, festivalId, now, tenantId, festivalId, now);

  // 1. Load paper results context
  const load1 = await callRpc('get_program_paper_results', {
    p_festival_id: festivalId,
    p_item_id: 'item-paper',
  });
  assert.equal(load1.status, 200);
  assert.equal(load1.body.data.entries.length, 2);
  assert.equal(load1.body.data.entries[0].code_letter, 'A');

  // 2. Reject IDOR registration_id belonging to another item
  const idorRes = await callRpc('save_program_paper_results', {
    p_festival_id: festivalId,
    p_item_id: 'item-paper',
    p_publish: true,
    p_entries: [
      { registration_id: 'reg-foreign', total_score: 90, rank: 1, grade: 'A+', points_awarded: 11 },
    ],
  });
  assert.equal(idorRes.status, 400);

  // 3. Save and publish valid paper results
  const saveRes = await callRpc('save_program_paper_results', {
    p_festival_id: festivalId,
    p_item_id: 'item-paper',
    p_publish: true,
    p_notes: 'Judged on paper sheet #4',
    p_entries: [
      {
        registration_id: 'reg-1',
        total_score: 86,
        rank: 1,
        grade: 'A+',
        rank_points: 5,
        grade_points: 6,
        points_awarded: 11,
      },
      {
        registration_id: 'reg-2',
        total_score: 74,
        rank: 2,
        grade: 'A',
        rank_points: 3,
        grade_points: 4,
        points_awarded: 7,
      },
    ],
  });
  assert.equal(saveRes.status, 200);
  assert.equal(saveRes.body.data.saved_count, 2);
  assert.equal(saveRes.body.data.published, true);
  assert.ok(saveRes.body.data.schedule_id);

  // Verify SQL rows in results + schedules
  const resultRows = sqlite.prepare(
    `SELECT registration_id, total_score, rank, grade, points_awarded, published, public_visible FROM results WHERE festival_id = ? ORDER BY rank ASC`,
  ).all(festivalId);
  assert.equal(resultRows.length, 2);
  assert.equal(resultRows[0].registration_id, 'reg-1');
  assert.equal(resultRows[0].total_score, 86);
  assert.equal(resultRows[0].rank, 1);
  assert.equal(resultRows[0].grade, 'A+');
  assert.equal(resultRows[0].points_awarded, 11);
  assert.equal(resultRows[0].published, 1);
  assert.equal(resultRows[0].public_visible, 1);

  const schedRow = sqlite.prepare(`SELECT status FROM schedules WHERE id = ?`).get(saveRes.body.data.schedule_id);
  assert.equal(schedRow.status, 'completed');

  // Re-fetch via get_program_paper_results to confirm persisted scores reload
  const load2 = await callRpc('get_program_paper_results', {
    p_festival_id: festivalId,
    p_item_id: 'item-paper',
  });
  assert.equal(load2.status, 200);
  const reg1Reloaded = load2.body.data.entries.find((e) => e.registration_id === 'reg-1');
  assert.ok(reg1Reloaded?.existing_result);
  assert.equal(reg1Reloaded.existing_result.total_score, 86);
  assert.equal(reg1Reloaded.existing_result.rank, 1);
  assert.equal(reg1Reloaded.existing_result.grade, 'A+');
  assert.equal(reg1Reloaded.existing_result.points_awarded, 11);
  assert.equal(Boolean(reg1Reloaded.existing_result.published), true);
});
