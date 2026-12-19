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

async function setupWorkerHarness({ legacyMinimalPointsTable = false } = {}) {
  resetSchemaSyncCache();
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA_SQL);

  if (legacyMinimalPointsTable) {
    sqlite.exec('DROP TABLE points_config;');
    sqlite.exec(`
      CREATE TABLE points_config (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        festival_id TEXT NOT NULL
      );
    `);
  }

  const jwtSecret = 'test-points-config-secret-key-32-chars!!';
  const tenantId = 'tenant-zhelanie-1';
  const festivalId = 'fest-zhelanie-26';
  const adminUserId = 'admin-zhelanie-1';
  const now = new Date().toISOString();

  sqlite.prepare(`
    INSERT INTO tenants (id, name, org_type, subscription_status, access_disabled)
    VALUES (?, 'Zhelanie Tenant', 'state', 'active', 0)
  `).run(tenantId);

  sqlite.prepare(`
    INSERT INTO users (id, email, username, password_hash, salt, role, is_active, created_at, updated_at)
    VALUES (?, 'admin@zhelanie.test', 'zhelanie_admin', 'hash', 'salt', 'admin', 1, ?, ?)
  `).run(adminUserId, now, now);

  sqlite.prepare(`
    INSERT INTO profiles (id, tenant_id, role, full_name, email, is_superadmin, created_at, updated_at)
    VALUES (?, ?, 'admin', 'Zhelanie Admin', 'admin@zhelanie.test', 0, ?, ?)
  `).run(adminUserId, tenantId, now, now);

  sqlite.prepare(`
    INSERT INTO festival_calendar (id, tenant_id, festival_year, level, custom_name, is_active, created_at, updated_at)
    VALUES (?, ?, 2026, 'state', 'Zhelanie 26 Festevent', 1, ?, ?)
  `).run(festivalId, tenantId, now, now);

  const accessToken = await signJwt(
    { sub: adminUserId, email: 'admin@zhelanie.test', role: 'admin', tenant_id: tenantId, is_superadmin: false, type: 'access' },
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

  const call = async (urlPath, init = {}) => {
    const req = new Request(`https://api.jameelabs.com${urlPath}`, {
      ...init,
      headers: {
        Origin: 'http://localhost:3000',
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    const res = await worker.fetch(req, env, ctx);
    const body = await res.json();
    return { status: res.status, headers: res.headers, body };
  };

  return { sqlite, tenantId, festivalId, call };
}

test('save_scoring_configuration persists to D1, advances x-d1-bookmark, stores version history, and reloads cleanly via GET /api/db/points_config', async () => {
  const { festivalId, call } = await setupWorkerHarness();

  const payloadV1 = {
    points_mode: 'custom',
    rank_1_points: 10,
    rank_2_points: 6,
    rank_3_points: 4,
    grade_thresholds: { a_plus: 85, a: 72, b: 60, c: 45 },
    point_brackets: [{ key: 'brk-1', label: 'Default grade points', min: 1, max: null, points: [8, 5, 3, 1], enabled: true }],
    group_point_brackets: [{ key: 'brk-1', label: 'Default grade points', min: 1, max: null, points: [8, 5, 3, 1], enabled: true }],
    separate_group_brackets: false,
    grade_boost_enabled: true,
    rank_boost_enabled: true,
    less_than_3_teams_rule: true,
    rule12_min_teams: 3,
    rule12_behavior: 'grade_only',
    enable_grace_marks: true,
    grade_boost_sections: [{ id: 'g-1', item_ids: ['item-a'], points: { 'brk-1': [12, 8, 5, 2] }, group_points: {} }],
    rank_boost_sections: [{ id: 'r-1', item_ids: ['item-b'], points: [15, 10, 5] }],
    grace_fields: [{ id: 'gf-1', name: 'Discipline Bonus', max_marks: 5 }],
  };

  const save1 = await call('/api/rpc/save_scoring_configuration', {
    method: 'POST',
    headers: { 'X-D1-Bookmark': 'bk-0' },
    body: JSON.stringify({
      params: {
        p_festival_id: festivalId,
        p_expected_version: 0,
        p_config: payloadV1,
        p_reason: 'Initial festival scoring rules',
      },
    }),
  });

  assert.equal(save1.status, 200);
  assert.equal(save1.body.error, null);
  assert.equal(save1.body.data.config_version, 1);
  assert.equal(save1.body.data.rank_1_points, 10);
  assert.equal(save1.body.data.rank_2_points, 6);
  assert.equal(save1.body.data.rank_3_points, 4);
  assert.deepEqual(save1.body.data.grade_thresholds, { a_plus: 85, a: 72, b: 60, c: 45 });
  assert.deepEqual(save1.body.data.point_brackets[0].points, [8, 5, 3, 1]);
  assert.deepEqual(save1.body.data.grace_fields, [{ id: 'gf-1', name: 'Discipline Bonus', max_marks: 5 }]);

  // Verify the D1 bookmark advanced after write (read-after-write consistency!)
  const postWriteBookmark = save1.headers.get('x-d1-bookmark');
  assert.ok(postWriteBookmark && postWriteBookmark !== 'bk-0', `Expected x-d1-bookmark to advance beyond bk-0, got ${postWriteBookmark}`);

  // Fetch back via GET /api/db/points_config (exact query used by frontend usePointsConfig)
  const filters = encodeURIComponent(JSON.stringify([{ column: 'festival_id', op: 'eq', value: festivalId }]));
  const order = encodeURIComponent(JSON.stringify([{ column: 'config_version', ascending: false }]));
  const fetched1 = await call(`/api/db/points_config?select=*&filters=${filters}&order=${order}&limit=1&maybeSingle=1`, {
    method: 'GET',
    headers: { 'X-D1-Bookmark': postWriteBookmark },
  });

  assert.equal(fetched1.status, 200);
  assert.equal(fetched1.body.data.config_version, 1);
  assert.equal(fetched1.body.data.rank_1_points, 10);
  assert.equal(fetched1.body.data.individual_first, 10);
  assert.equal(fetched1.body.data.grade_a_plus, 8);
  assert.equal(fetched1.body.data.change_reason, 'Initial festival scoring rules');
  assert.deepEqual(fetched1.body.data.grade_boost_sections[0].points['brk-1'], [12, 8, 5, 2]);
  assert.deepEqual(fetched1.body.data.rank_boost_sections[0].points, [15, 10, 5]);

  // Verify version history recorded in points_config_versions
  const history1 = await call(`/api/db/points_config_versions?select=id,config_version,change_reason,created_at&filters=${filters}&order=${order}&limit=5`, {
    method: 'GET',
  });
  assert.equal(history1.status, 200);
  assert.equal(history1.body.data.length, 1);
  assert.equal(history1.body.data[0].config_version, 1);
  assert.equal(history1.body.data[0].change_reason, 'Initial festival scoring rules');

  // Update to Version 2 and confirm latest row updates properly
  const save2 = await call('/api/rpc/save_scoring_configuration', {
    method: 'POST',
    body: JSON.stringify({
      params: {
        p_festival_id: festivalId,
        p_expected_version: 1,
        p_config: { ...payloadV1, rank_1_points: 15 },
        p_reason: 'Raised 1st place to 15',
      },
    }),
  });
  assert.equal(save2.status, 200);
  assert.equal(save2.body.data.config_version, 2);
  assert.equal(save2.body.data.rank_1_points, 15);

  const fetched2 = await call(`/api/db/points_config?select=*&filters=${filters}&order=${order}&limit=1&maybeSingle=1`, {
    method: 'GET',
  });
  assert.equal(fetched2.body.data.config_version, 2);
  assert.equal(fetched2.body.data.rank_1_points, 15);
  assert.equal(fetched2.body.data.change_reason, 'Raised 1st place to 15');
});

test('save_scoring_configuration self-heals legacy points_config tables missing newer columns', async () => {
  const { festivalId, call } = await setupWorkerHarness({ legacyMinimalPointsTable: true });

  const save = await call('/api/rpc/save_scoring_configuration', {
    method: 'POST',
    body: JSON.stringify({
      params: {
        p_festival_id: festivalId,
        p_expected_version: 0,
        p_config: {
          rank_1_points: 7,
          rank_2_points: 5,
          rank_3_points: 2,
          grade_thresholds: { a_plus: 90, a: 75, b: 60, c: 45 },
          point_brackets: [{ key: 'def', label: 'Default grade points', min: 1, max: null, points: [6, 4, 2, 1], enabled: true }],
        },
        p_reason: 'Migrated legacy table save',
      },
    }),
  });

  assert.equal(save.status, 200);
  assert.equal(save.body.error, null);
  assert.equal(save.body.data.config_version, 1);
  assert.equal(save.body.data.rank_1_points, 7);
  assert.deepEqual(save.body.data.grade_thresholds, { a_plus: 90, a: 75, b: 60, c: 45 });
});

test('delete_scoring_configuration removes saved points_config and version history and advances bookmark', async () => {
  const { festivalId, call } = await setupWorkerHarness();

  const save = await call('/api/rpc/save_scoring_configuration', {
    method: 'POST',
    body: JSON.stringify({
      params: {
        p_festival_id: festivalId,
        p_expected_version: 0,
        p_config: {
          rank_1_points: 5,
          rank_2_points: 3,
          rank_3_points: 1,
          grade_thresholds: { a_plus: 80, a: 70, b: 60, c: 50 },
          point_brackets: [{ key: 'def', label: 'Default grade points', min: 1, max: null, points: [6, 4, 3, 1], enabled: true }],
        },
        p_reason: 'Applied Standard Arts Fest template',
      },
    }),
  });
  assert.equal(save.status, 200);
  const saveBookmark = save.headers.get('x-d1-bookmark');

  const del = await call('/api/rpc/delete_scoring_configuration', {
    method: 'POST',
    headers: { 'X-D1-Bookmark': saveBookmark },
    body: JSON.stringify({
      params: { p_festival_id: festivalId },
    }),
  });
  assert.equal(del.status, 200);
  assert.equal(del.body.error, null);
  assert.equal(del.body.data.deleted, true);
  const deleteBookmark = del.headers.get('x-d1-bookmark');
  assert.ok(deleteBookmark && deleteBookmark !== saveBookmark, 'Expected bookmark to advance after delete');

  const filters = encodeURIComponent(JSON.stringify([{ column: 'festival_id', op: 'eq', value: festivalId }]));
  const order = encodeURIComponent(JSON.stringify([{ column: 'config_version', ascending: false }]));
  const fetched = await call(`/api/db/points_config?select=*&filters=${filters}&order=${order}&limit=1&maybeSingle=1`, {
    method: 'GET',
    headers: { 'X-D1-Bookmark': deleteBookmark },
  });
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.data, null);

  const history = await call(`/api/db/points_config_versions?select=id,config_version&filters=${filters}&order=${order}&limit=5`, {
    method: 'GET',
  });
  assert.equal(history.status, 200);
  assert.deepEqual(history.body.data, []);
});

