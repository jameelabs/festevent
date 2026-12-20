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

function createD1Adapter(sqlite) {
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
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const jwtSecret = 'test-judge-marks-secret-key-32-chars-minimum!!';
  const tenantId = 'tenant-main';
  const otherTenantId = 'tenant-other';
  const festivalId = 'fest-2026';
  const adminUserId = 'admin-1';
  const otherAdminId = 'admin-other';
  const leaderUserId = 'leader-1';
  const now = new Date().toISOString();
  const futureIso = new Date(Date.now() + 86_400_000).toISOString();
  const pastIso = new Date(Date.now() - 86_400_000).toISOString();

  sqlite.prepare(`
    INSERT INTO tenants (id, name, org_type, subscription_status, access_disabled)
    VALUES (?, 'Main Org', 'state', 'active', 0), (?, 'Other Org', 'state', 'active', 0)
  `).run(tenantId, otherTenantId);

  sqlite.prepare(`
    INSERT INTO users (id, email, username, password_hash, salt, role, is_active, created_at, updated_at)
    VALUES
      (?, 'admin@main.test', 'main_admin', 'hash', 'salt', 'admin', 1, ?, ?),
      (?, 'admin@other.test', 'other_admin', 'hash', 'salt', 'admin', 1, ?, ?),
      (?, 'leader@main.test', 'main_leader', 'hash', 'salt', 'team_leader', 1, ?, ?)
  `).run(adminUserId, now, now, otherAdminId, now, now, leaderUserId, now, now);

  sqlite.prepare(`
    INSERT INTO profiles (id, tenant_id, role, full_name, email, is_superadmin)
    VALUES
      (?, ?, 'admin', 'Main Admin', 'admin@main.test', 0),
      (?, ?, 'admin', 'Other Admin', 'admin@other.test', 0),
      (?, ?, 'team_leader', 'Team Leader', 'leader@main.test', 0)
  `).run(adminUserId, tenantId, otherAdminId, otherTenantId, leaderUserId, tenantId);

  sqlite.prepare(`
    INSERT INTO festival_calendar (id, tenant_id, festival_year, level, custom_name, is_active)
    VALUES (?, ?, 2026, 'state', 'Main Fest 2026', 1)
  `).run(festivalId, tenantId);

  sqlite.prepare(`
    INSERT INTO organisations (id, tenant_id, name, org_type, code)
    VALUES
      ('org-a', ?, 'Team Alpha', 'unit', 'ALP'),
      ('org-b', ?, 'Team Beta', 'unit', 'BET')
  `).run(tenantId, tenantId);

  sqlite.prepare(`
    INSERT INTO items (id, tenant_id, festival_id, item_code, item_name_ml, item_name_en, item_type, participation_type, category_codes, is_active)
    VALUES
      ('item-1', ?, ?, 'S01', 'പ്രസംഗം', 'Speech', 'stage', 'individual', '["SR"]', 1),
      ('item-2', ?, ?, 'S02', 'കവിത', 'Poem', 'stage', 'individual', '["SR"]', 1)
  `).run(tenantId, festivalId, tenantId, festivalId);

  sqlite.prepare(`
    INSERT INTO venues (id, tenant_id, festival_id, name, venue_type)
    VALUES ('venue-1', ?, ?, 'Main Stage', 'stage')
  `).run(tenantId, festivalId);

  sqlite.prepare(`
    INSERT INTO schedules (id, tenant_id, festival_id, item_id, venue_id, start_time, end_time, status)
    VALUES
      ('sched-1', ?, ?, 'item-1', 'venue-1', ?, ?, 'live'),
      ('sched-2', ?, ?, 'item-2', 'venue-1', ?, ?, 'scheduled')
  `).run(tenantId, festivalId, now, futureIso, tenantId, festivalId, now, futureIso);

  sqlite.prepare(`
    INSERT INTO participants (id, tenant_id, festival_id, organisation_id, name, category_code, chest_number, status)
    VALUES
      ('part-1', ?, ?, 'org-a', 'Amina', 'SR', '101', 'active'),
      ('part-2', ?, ?, 'org-b', 'Bilal', 'SR', '102', 'active'),
      ('part-3', ?, ?, 'org-a', 'Chitra', 'SR', '103', 'active'),
      ('part-4', ?, ?, 'org-b', 'Danish', 'SR', '104', 'active'),
      ('part-foreign', ?, ?, 'org-a', 'Foreign Item Entry', 'SR', '199', 'active')
  `).run(tenantId, festivalId, tenantId, festivalId, tenantId, festivalId, tenantId, festivalId, tenantId, festivalId);

  sqlite.prepare(`
    INSERT INTO registrations (id, tenant_id, festival_id, item_id, participant_id, organisation_id, status, code_letter)
    VALUES
      ('reg-1', ?, ?, 'item-1', 'part-1', 'org-a', 'approved', 'A'),
      ('reg-2', ?, ?, 'item-1', 'part-2', 'org-b', 'approved', 'B'),
      ('reg-3', ?, ?, 'item-1', 'part-3', 'org-a', 'approved', 'C'),
      ('reg-4', ?, ?, 'item-1', 'part-4', 'org-b', 'approved', 'D'),
      ('reg-other-item', ?, ?, 'item-2', 'part-foreign', 'org-a', 'approved', 'Z')
  `).run(tenantId, festivalId, tenantId, festivalId, tenantId, festivalId, tenantId, festivalId, tenantId, festivalId);

  sqlite.prepare(`
    INSERT INTO judges (id, tenant_id, festival_id, name, phone, is_approved)
    VALUES
      ('judge-1', ?, ?, 'Judge One', '9999990001', 1),
      ('judge-2', ?, ?, 'Judge Two', '9999990002', 1)
  `).run(tenantId, festivalId, tenantId, festivalId);

  sqlite.prepare(`
    INSERT INTO judge_tokens (id, judge_id, schedule_id, tenant_id, token, expires_at, is_revoked, status)
    VALUES
      ('tok-1', 'judge-1', 'sched-1', ?, 'JDG-ACTIVE-1', ?, 0, 'active'),
      ('tok-2', 'judge-2', 'sched-1', ?, 'JDG-ACTIVE-2', ?, 0, 'active'),
      ('tok-expired', 'judge-1', 'sched-1', ?, 'JDG-EXPIRED', ?, 0, 'active'),
      ('tok-revoked', 'judge-1', 'sched-1', ?, 'JDG-REVOKED', ?, 1, 'revoked')
  `).run(tenantId, futureIso, tenantId, futureIso, tenantId, pastIso, tenantId, futureIso);

  sqlite.prepare(`
    INSERT INTO points_config (
      id, tenant_id, festival_id, config_version,
      individual_first, individual_second, individual_third,
      group_first, group_second, group_third,
      grade_a_plus, grade_a, grade_b, grade_c,
      thresholds, config_json
    ) VALUES (
      'pc-1', ?, ?, 1,
      5, 3, 1,
      10, 6, 3,
      6, 4, 3, 1,
      '{"A+":80,"A":70,"B":60,"C":50}',
      '{"grade_thresholds":{"a_plus":80,"a":70,"b":60,"c":50},"position_points":{"individual":{"1":5,"2":3,"3":1},"group":{"1":10,"2":6,"3":3}},"grade_points":{"individual":{"A+":6,"A":4,"B":3,"C":1},"group":{"A+":6,"A":4,"B":3,"C":1}}}'
    )
  `).run(tenantId, festivalId);

  const env = {
    DB: createD1Adapter(sqlite),
    JWT_SECRET: jwtSecret,
    ENVIRONMENT: 'test',
  };

  const adminJwt = await signJwt(
    { sub: adminUserId, email: 'admin@main.test', role: 'admin', tenant_id: tenantId, is_superadmin: false, type: 'access' },
    jwtSecret,
    3600,
  );
  const otherAdminJwt = await signJwt(
    { sub: otherAdminId, email: 'admin@other.test', role: 'admin', tenant_id: otherTenantId, is_superadmin: false, type: 'access' },
    jwtSecret,
    3600,
  );
  const leaderJwt = await signJwt(
    { sub: leaderUserId, email: 'leader@main.test', role: 'team_leader', tenant_id: tenantId, is_superadmin: false, type: 'access' },
    jwtSecret,
    3600,
  );

  async function rpc(name, body = {}, bearerToken = null) {
    const headers = { 'Content-Type': 'application/json' };
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    const res = await worker.fetch(
      new Request(`https://api.test/api/rpc/${name}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      }),
      env,
    );
    const json = await res.json();
    return { status: res.status, json };
  }

  return { sqlite, env, rpc, adminJwt, otherAdminJwt, leaderJwt, tenantId, festivalId };
}

test('validate_judge_token, get_judge_scoring_context & get_judge_registrations enforce expiry/revocation and return expected columns', async () => {
  const { rpc } = await setupHarness();

  // Case-insensitive valid token
  const valid = await rpc('validate_judge_token', { p_token: 'jdg-active-1' });
  assert.equal(valid.status, 200);
  assert.equal(valid.json.data.token, 'JDG-ACTIVE-1');

  // Expired token rejected on all 3 endpoints
  const expiredValidate = await rpc('validate_judge_token', { p_token: 'JDG-EXPIRED' });
  assert.equal(expiredValidate.status, 401);

  const expiredCtx = await rpc('get_judge_scoring_context', { p_token: 'JDG-EXPIRED' });
  assert.equal(expiredCtx.status, 401);

  const expiredRegs = await rpc('get_judge_registrations', { p_token: 'JDG-EXPIRED' });
  assert.equal(expiredRegs.status, 401);

  // Revoked token rejected
  const revokedRegs = await rpc('get_judge_registrations', { p_token: 'JDG-REVOKED' });
  assert.equal(revokedRegs.status, 401);

  // Active scoring context returns token_id and grade_thresholds
  const ctx = await rpc('get_judge_scoring_context', { p_token: 'jdg-active-1' });
  assert.equal(ctx.status, 200);
  assert.equal(ctx.json.data.token_id, 'tok-1');
  assert.equal(ctx.json.data.grade_thresholds.a_plus, 80);

  // Active registrations include tenant_id, item_id, participant_name, category_code
  const regs = await rpc('get_judge_registrations', { p_token: 'jdg-active-1' });
  assert.equal(regs.status, 200);
  assert.equal(regs.json.data.length, 4);
  const first = regs.json.data[0];
  assert.equal(first.id, 'reg-1');
  assert.equal(first.tenant_id, 'tenant-main');
  assert.equal(first.item_id, 'item-1');
  assert.equal(first.participant_name, 'Amina');
  assert.equal(first.category_code, 'SR');
});

test('upsert_judge_mark & submit_judge_marks fix mark_entries.registration_id NOT NULL error and persist snapshots atomically', async () => {
  const { rpc, sqlite } = await setupHarness();

  const criteriaSnapshot = [
    { key: 'content', label: 'Content', max: 50 },
    { key: 'delivery', label: 'Delivery', max: 50 },
  ];

  // Missing registration_id returns clean 400 instead of SQLITE_CONSTRAINT_NOTNULL
  const badDraft = await rpc('upsert_judge_mark', {
    p_token: 'JDG-ACTIVE-1',
    p_criteria_scores: { content: 40, delivery: 45 },
    p_total_mark: 85,
  });
  assert.equal(badDraft.status, 400);
  assert.match(String(badDraft.json.error?.message || ''), /registration id/i);

  // Foreign item registration_id rejected (IDOR guard)
  const foreignDraft = await rpc('upsert_judge_mark', {
    p_token: 'JDG-ACTIVE-1',
    p_registration_id: 'reg-other-item',
    p_criteria_scores: { content: 40, delivery: 45 },
    p_total_mark: 85,
  });
  assert.equal(foreignDraft.status, 400);

  // Valid draft upsert persists snapshots
  const draft = await rpc('upsert_judge_mark', {
    p_token: 'jdg-active-1',
    p_registration_id: 'reg-1',
    p_criteria_scores: { content: 42, delivery: 44 },
    p_total_mark: 86,
    p_entry_mode: 'criteria',
    p_max_mark: 100,
    p_criteria_snapshot: criteriaSnapshot,
  });
  assert.equal(draft.status, 200);
  const savedDraft = sqlite
    .prepare(`SELECT * FROM mark_entries WHERE schedule_id = 'sched-1' AND judge_id = 'judge-1' AND registration_id = 'reg-1'`)
    .get();
  assert.equal(savedDraft.total_mark, 86);
  assert.equal(savedDraft.is_draft, 1);
  assert.equal(savedDraft.is_final, 0);
  assert.equal(savedDraft.entry_mode_snapshot, 'criteria');
  assert.equal(savedDraft.max_mark_snapshot, 100);
  assert.equal(JSON.parse(savedDraft.criteria_snapshot).length, 2);

  // Empty or malformed p_entries rejected with 400 (never NOT NULL 500)
  const emptySubmit = await rpc('submit_judge_marks', { p_token: 'JDG-ACTIVE-1', p_entries: [] });
  assert.equal(emptySubmit.status, 400);

  const missingRegSubmit = await rpc('submit_judge_marks', {
    p_token: 'JDG-ACTIVE-1',
    p_entries: [{ criteria_scores: { content: 40 }, total_mark: 40 }],
  });
  assert.equal(missingRegSubmit.status, 400);

  const foreignSubmit = await rpc('submit_judge_marks', {
    p_token: 'JDG-ACTIVE-1',
    p_entries: [{ registration_id: 'reg-other-item', criteria_scores: { content: 40 }, total_mark: 40 }],
  });
  assert.equal(foreignSubmit.status, 400);

  // Real frontend payload: batch p_entries for Judge 1
  const submit1 = await rpc('submit_judge_marks', {
    p_token: 'jdg-active-1',
    p_entries: [
      { registration_id: 'reg-1', criteria_scores: { content: 45, delivery: 45 }, total_mark: 90, entry_mode_snapshot: 'criteria', max_mark_snapshot: 100, criteria_snapshot: criteriaSnapshot },
      { registration_id: 'reg-2', criteria_scores: { content: 40, delivery: 40 }, total_mark: 80, entry_mode_snapshot: 'criteria', max_mark_snapshot: 100, criteria_snapshot: criteriaSnapshot },
      { registration_id: 'reg-3', criteria_scores: { content: 40, delivery: 40 }, total_mark: 80, entry_mode_snapshot: 'criteria', max_mark_snapshot: 100, criteria_snapshot: criteriaSnapshot },
      { registration_id: 'reg-4', criteria_scores: { content: 30, delivery: 30 }, total_mark: 60, entry_mode_snapshot: 'criteria', max_mark_snapshot: 100, criteria_snapshot: criteriaSnapshot },
    ],
  });
  assert.equal(submit1.status, 200);
  assert.equal(submit1.json.data.submitted_count, 4);

  const finalRows = sqlite
    .prepare(`SELECT registration_id, total_mark, is_draft, is_final, submitted_at FROM mark_entries WHERE schedule_id = 'sched-1' AND judge_id = 'judge-1' ORDER BY registration_id`)
    .all();
  assert.equal(finalRows.length, 4);
  assert.ok(finalRows.every((r) => r.is_draft === 0 && r.is_final === 1 && Boolean(r.submitted_at)));

  const tokRow = sqlite.prepare(`SELECT is_used, used_at FROM judge_tokens WHERE id = 'tok-1'`).get();
  assert.equal(tokRow.is_used, 1);
  assert.ok(tokRow.used_at);

  // Judge 2 also submits marks so averaging works across multiple judges
  const submit2 = await rpc('submit_judge_marks', {
    p_token: 'JDG-ACTIVE-2',
    p_entries: [
      { registration_id: 'reg-1', criteria_scores: { content: 45, delivery: 43 }, total_mark: 88 },
      { registration_id: 'reg-2', criteria_scores: { content: 41, delivery: 39 }, total_mark: 80 },
      { registration_id: 'reg-3', criteria_scores: { content: 39, delivery: 41 }, total_mark: 80 },
      { registration_id: 'reg-4', criteria_scores: { content: 31, delivery: 29 }, total_mark: 60 },
    ],
  });
  assert.equal(submit2.status, 200);

  // preview_competition_points with p_mode = 'judges' reads D1 mark_entries and computes tie-safe ranks (1, 2, 2, 3)
  const preview = await rpc('preview_competition_points', {
    p_festival_id: 'fest-2026',
    p_schedule_id: 'sched-1',
    p_mode: 'judges',
    p_entries: [
      { registration_id: 'reg-1' },
      { registration_id: 'reg-2' },
      { registration_id: 'reg-3' },
      { registration_id: 'reg-4' },
    ],
  });
  assert.equal(preview.status, 200);
  const byReg = Object.fromEntries(preview.json.data.rows.map((row) => [row.registration_id, row]));
  assert.equal(byReg['reg-1'].total_score, 89); // avg(90, 88)
  assert.equal(byReg['reg-1'].rank, 1);
  assert.equal(byReg['reg-1'].grade, 'A+');
  assert.equal(byReg['reg-1'].points_awarded, 11); // 5 (1st) + 6 (A+)

  assert.equal(byReg['reg-2'].total_score, 80);
  assert.equal(byReg['reg-2'].rank, 2);
  assert.equal(byReg['reg-3'].total_score, 80);
  assert.equal(byReg['reg-3'].rank, 2); // tied for 2nd!
  assert.equal(byReg['reg-4'].total_score, 60);
  assert.equal(byReg['reg-4'].rank, 3); // dense rank after tie: 1, 2, 2, 3
  assert.equal(byReg['reg-4'].grade, 'B');
  assert.equal(byReg['reg-4'].points_awarded, 4); // 1 (3rd) + 3 (B)
});

test('publish_results_closing_judge_codes enforces admin auth, saves judge results from p_entries, upserts without duplicates, and closes codes', async () => {
  const { rpc, sqlite, adminJwt, otherAdminJwt, leaderJwt } = await setupHarness();

  // Seed finalized marks for judge-1
  await rpc('submit_judge_marks', {
    p_token: 'JDG-ACTIVE-1',
    p_entries: [
      { registration_id: 'reg-1', criteria_scores: {}, total_mark: 92 },
      { registration_id: 'reg-2', criteria_scores: {}, total_mark: 75 },
    ],
  });

  // Unauthenticated / non-admin / cross-tenant rejected
  assert.equal((await rpc('publish_results_closing_judge_codes', { p_schedule_id: 'sched-1', p_entries: [] })).status, 401);
  assert.equal((await rpc('publish_results_closing_judge_codes', { p_schedule_id: 'sched-1', p_entries: [] }, leaderJwt)).status, 403);
  assert.equal((await rpc('publish_results_closing_judge_codes', { p_schedule_id: 'sched-1', p_entries: [] }, otherAdminJwt)).status, 403);

  // Admin publish with frontend p_entries + p_mode = 'judges'
  const pub1 = await rpc(
    'publish_results_closing_judge_codes',
    {
      p_schedule_id: 'sched-1',
      p_mode: 'judges',
      p_publish: true,
      p_entries: [{ registration_id: 'reg-1' }, { registration_id: 'reg-2' }],
    },
    adminJwt,
  );
  assert.equal(pub1.status, 200);
  assert.equal(pub1.json.data.published_count, 2);

  const results1 = sqlite.prepare(`SELECT registration_id, total_score, rank, grade, points_awarded, published FROM results WHERE schedule_id = 'sched-1' ORDER BY rank`).all();
  assert.equal(results1.length, 2);
  assert.equal(results1[0].registration_id, 'reg-1');
  assert.equal(results1[0].total_score, 92);
  assert.equal(results1[0].rank, 1);
  assert.equal(results1[0].published, 1);

  // Judge tokens closed & schedule marked completed
  const activeTokens = sqlite.prepare(`SELECT COUNT(*) AS cnt FROM judge_tokens WHERE schedule_id = 'sched-1' AND is_revoked = 0`).get();
  assert.equal(activeTokens.cnt, 0);
  const sched = sqlite.prepare(`SELECT status FROM schedules WHERE id = 'sched-1'`).get();
  assert.equal(sched.status, 'completed');

  // Republishing updates in place (no duplicate result rows)
  const pub2 = await rpc(
    'publish_results_closing_judge_codes',
    {
      p_schedule_id: 'sched-1',
      p_mode: 'manual',
      p_publish: true,
      p_entries: [
        { registration_id: 'reg-1', raw_marks: 95 },
        { registration_id: 'reg-2', raw_marks: 78 },
      ],
    },
    adminJwt,
  );
  assert.equal(pub2.status, 200);
  const results2 = sqlite.prepare(`SELECT registration_id, total_score FROM results WHERE schedule_id = 'sched-1' ORDER BY total_score DESC`).all();
  assert.equal(results2.length, 2);
  assert.equal(results2[0].total_score, 95);
});

test('expire_judge_token, log_judge_activity, admin_upsert_mark, bulk_create_schedules & unlock RPCs validate auth and params', async () => {
  const { rpc, sqlite, adminJwt, otherAdminJwt, leaderJwt } = await setupHarness();

  // log_judge_activity accepts frontend p_action_type / p_action_details / p_token
  const logRes = await rpc('log_judge_activity', {
    p_token: 'jdg-active-1',
    p_action_type: 'MARKS_SUBMITTED',
    p_action_details: { entries_count: 4 },
  });
  assert.equal(logRes.status, 200);
  const logRow = sqlite.prepare(`SELECT tenant_id, judge_id, schedule_id, token_id, action, details FROM judge_activity_logs ORDER BY created_at DESC LIMIT 1`).get();
  assert.equal(logRow.tenant_id, 'tenant-main');
  assert.equal(logRow.judge_id, 'judge-1');
  assert.equal(logRow.schedule_id, 'sched-1');
  assert.equal(logRow.token_id, 'tok-1');
  assert.equal(logRow.action, 'MARKS_SUBMITTED');
  assert.equal(JSON.parse(logRow.details).entries_count, 4);

  // expire_judge_token works via p_token (case-insensitive)
  const expByToken = await rpc('expire_judge_token', { p_token: 'jdg-active-1' });
  assert.equal(expByToken.status, 200);
  const tok1After = sqlite.prepare(`SELECT is_revoked, status FROM judge_tokens WHERE id = 'tok-1'`).get();
  assert.equal(tok1After.is_revoked, 1);
  assert.equal(tok1After.status, 'expired');

  // expire_judge_token via p_token_id requires admin + same tenant
  assert.equal((await rpc('expire_judge_token', { p_token_id: 'tok-2' })).status, 401);
  assert.equal((await rpc('expire_judge_token', { p_token_id: 'tok-2' }, otherAdminJwt)).status, 403);
  const expById = await rpc('expire_judge_token', { p_token_id: 'tok-2' }, adminJwt);
  assert.equal(expById.status, 200);

  // admin_upsert_mark enforces admin auth & tenant scope & saves snapshots
  assert.equal((await rpc('admin_upsert_mark', { p_schedule_id: 'sched-1', p_judge_id: 'judge-1', p_registration_id: 'reg-1', p_total_mark: 88 })).status, 401);
  assert.equal((await rpc('admin_upsert_mark', { p_schedule_id: 'sched-1', p_judge_id: 'judge-1', p_registration_id: 'reg-1', p_total_mark: 88 }, leaderJwt)).status, 403);
  assert.equal((await rpc('admin_upsert_mark', { p_schedule_id: 'sched-1', p_judge_id: 'judge-1', p_registration_id: 'reg-1', p_total_mark: 88 }, otherAdminJwt)).status, 403);

  const adminMark = await rpc(
    'admin_upsert_mark',
    {
      p_schedule_id: 'sched-1',
      p_judge_id: 'judge-1',
      p_registration_id: 'reg-1',
      p_criteria_scores: { total: 88 },
      p_total_mark: 88,
      p_entry_mode: 'total_only',
      p_max_mark: 100,
    },
    adminJwt,
  );
  assert.equal(adminMark.status, 200);
  const adminMarkRow = sqlite.prepare(`SELECT total_mark, is_final, entry_mode_snapshot FROM mark_entries WHERE schedule_id = 'sched-1' AND judge_id = 'judge-1' AND registration_id = 'reg-1'`).get();
  assert.equal(adminMarkRow.total_mark, 88);
  assert.equal(adminMarkRow.is_final, 1);
  assert.equal(adminMarkRow.entry_mode_snapshot, 'total_only');

  // unlock_judge_marks requires admin auth
  assert.equal((await rpc('unlock_judge_marks', { p_schedule_id: 'sched-1', p_judge_id: 'judge-1' })).status, 401);
  assert.equal((await rpc('unlock_judge_marks', { p_schedule_id: 'sched-1', p_judge_id: 'judge-1' }, leaderJwt)).status, 403);
  const unlocked = await rpc('unlock_judge_marks', { p_schedule_id: 'sched-1', p_judge_id: 'judge-1' }, adminJwt);
  assert.equal(unlocked.status, 200);
  const unlockedRow = sqlite.prepare(`SELECT is_draft, is_final FROM mark_entries WHERE schedule_id = 'sched-1' AND judge_id = 'judge-1' AND registration_id = 'reg-1'`).get();
  assert.equal(unlockedRow.is_draft, 1);
  assert.equal(unlockedRow.is_final, 0);

  // bulk_create_schedules rejects missing item_id with 400 (not 'undefined')
  const badBulk = await rpc(
    'bulk_create_schedules',
    {
      p_festival_id: 'fest-2026',
      p_schedules: [{ venue_id: 'venue-1', start_time: new Date().toISOString() }],
    },
    adminJwt,
  );
  assert.equal(badBulk.status, 400);
});
