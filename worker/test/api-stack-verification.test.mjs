import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import worker from '../src/index.ts';
import { resetSchemaSyncCache } from '../src/utils/schemaSync.ts';

if (typeof globalThis.caches === 'undefined') {
  globalThis.caches = {
    default: {
      async match() {
        return undefined;
      },
      async put() {},
      async delete() {
        return false;
      },
    },
  };
}

function workerRequest(urlPath, init = {}, env = {}) {
  const req = new Request(`http://localhost${urlPath}`, init);
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  return worker.fetch(req, env, ctx);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKER_ROOT = path.resolve(__dirname, '..');
const SCHEMA_SQL = fs.readFileSync(path.join(WORKER_ROOT, 'schema.sql'), 'utf8');

function createSqliteD1Adapter(sqlite) {
  function makeStatement(sql, boundParams = []) {
    return {
      sql,
      params: boundParams,
      bind(...params) {
        return makeStatement(sql, params);
      },
      async all() {
        const stmt = sqlite.prepare(sql);
        const results = stmt.all(...boundParams);
        return { results, success: true, meta: {} };
      },
      async first(colName) {
        const stmt = sqlite.prepare(sql);
        const row = stmt.get(...boundParams);
        if (!row) return null;
        return colName ? row[colName] ?? null : row;
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...boundParams);
        return {
          results: [],
          success: true,
          meta: {
            changes: info?.changes ?? 0,
            last_row_id: info?.lastInsertRowid ?? 0,
          },
        };
      },
    };
  }

  const adapter = {
    prepare(sql) {
      return makeStatement(sql);
    },
    withSession() {
      return adapter;
    },
    getBookmark() {
      return null;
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
    async exec(sql) {
      sqlite.exec(sql);
      return { count: 1, duration: 0 };
    },
  };
  return adapter;
}

function createTestEnv() {
  resetSchemaSyncCache();
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec(SCHEMA_SQL);
  const db = createSqliteD1Adapter(sqlite);
  const env = {
    DB: db,
    JWT_SECRET: 'test-jwt-secret-key-for-api-verification-12345',
    ALLOWED_ORIGINS: 'http://localhost:3000,https://festevent.pages.dev',
    ENVIRONMENT: 'test',
  };
  return { sqlite, env };
}

test('CORS preflight, security middleware headers, health endpoint, and HTTP status codes work end-to-end', async () => {
  const { sqlite, env } = createTestEnv();

  const preflight = await workerRequest(
    '/api/db/participants',
    {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:3000',
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'Authorization, Content-Type',
      },
    },
    env,
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'http://localhost:3000');
  assert.equal(preflight.headers.get('Access-Control-Allow-Credentials'), 'true');
  assert.match(preflight.headers.get('Access-Control-Allow-Methods') || '', /GET/);
  assert.match(preflight.headers.get('Access-Control-Allow-Methods') || '', /POST/);
  assert.match(preflight.headers.get('Access-Control-Allow-Methods') || '', /PUT/);
  assert.match(preflight.headers.get('Access-Control-Allow-Methods') || '', /PATCH/);
  assert.match(preflight.headers.get('Access-Control-Allow-Methods') || '', /DELETE/);

  const health = await workerRequest('/api/health', { headers: { Origin: 'http://localhost:3000' } }, env);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(health.headers.get('Access-Control-Allow-Origin'), 'http://localhost:3000');
  const healthJson = await health.json();
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.db, 'connected');

  const missing = await workerRequest('/api/does-not-exist', { headers: { Origin: 'http://localhost:3000' } }, env);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('Access-Control-Allow-Origin'), 'http://localhost:3000');

  sqlite.close();
});

test('JWT authentication lifecycle (register, login, /me, refresh rotation, logout) and access guardrails work', async () => {
  const { sqlite, env } = createTestEnv();

  sqlite.exec(`
    INSERT INTO tenants (id, name, subdomain) VALUES ('t-auth', 'Campus Fest', 'campus-auth');
  `);

  const unauthMe = await workerRequest('/api/auth/me', {}, env);
  assert.equal(unauthMe.status, 401);

  for (const blockedTable of ['users', 'sessions', 'system_api_keys']) {
    const blockedRes = await workerRequest(`/api/db/${blockedTable}`, {}, env);
    assert.equal(blockedRes.status, 400, `Expected ${blockedTable} to be rejected`);
  }

  const unauthProfiles = await workerRequest('/api/db/profiles', {}, env);
  assert.equal(unauthProfiles.status, 401);

  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const res = await workerRequest(
      '/api/db/festival_categories',
      {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rows: { id: 'c1' }, values: { name: 'X' }, filters: [{ column: 'id', op: 'eq', value: 'c1' }] }),
      },
      env,
    );
    assert.equal(res.status, 401, `Expected unauthenticated ${method} to return 401`);
  }

  const registerRes = await workerRequest(
    '/api/auth/register',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'coordinator@festevent.test',
        password: 'StrongPassword#2026',
        full_name: 'Festival Coordinator',
        tenant_id: 't-auth',
      }),
    },
    env,
  );
  assert.equal(registerRes.status, 201);
  const regJson = await registerRes.json();
  assert.ok(regJson.session.access_token);
  assert.ok(regJson.session.refresh_token);

  const dupRes = await workerRequest(
    '/api/auth/register',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'coordinator@festevent.test', password: 'StrongPassword#2026' }),
    },
    env,
  );
  assert.equal(dupRes.status, 409);

  const badLogin = await workerRequest(
    '/api/auth/login',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'coordinator@festevent.test', password: 'WrongPassword!' }),
    },
    env,
  );
  assert.equal(badLogin.status, 401);

  const loginRes = await workerRequest(
    '/api/auth/login',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'coordinator@festevent.test', password: 'StrongPassword#2026' }),
    },
    env,
  );
  assert.equal(loginRes.status, 200);
  const loginJson = await loginRes.json();

  const meRes = await workerRequest(
    '/api/auth/me',
    { headers: { Authorization: `Bearer ${loginJson.session.access_token}` } },
    env,
  );
  assert.equal(meRes.status, 200);
  assert.equal((await meRes.json()).user.email, 'coordinator@festevent.test');

  const refreshRes = await workerRequest(
    '/api/auth/refresh',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: loginJson.session.refresh_token }),
    },
    env,
  );
  assert.equal(refreshRes.status, 200);
  const refreshJson = await refreshRes.json();
  assert.notEqual(refreshJson.session.refresh_token, loginJson.session.refresh_token);

  const logoutRes = await workerRequest(
    '/api/auth/logout',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshJson.session.refresh_token }),
    },
    env,
  );
  assert.equal(logoutRes.status, 200);

  const revokedRefresh = await workerRequest(
    '/api/auth/refresh',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshJson.session.refresh_token }),
    },
    env,
  );
  assert.equal(revokedRefresh.status, 401);

  sqlite.close();
});

test('REST CRUD (GET, POST, PUT, PATCH, DELETE), JSON serialization/deserialization, PK/FK constraints, and SQL JOINs work', async () => {
  const { sqlite, env } = createTestEnv();

  sqlite.exec(`
    INSERT INTO tenants (id, name, subdomain) VALUES ('t1', 'Kalolsavam Hub', 'kalolsavam-2026');
    INSERT INTO organisations (id, tenant_id, name) VALUES ('org-alpha', 't1', 'Alpha Campus');
    INSERT INTO festival_calendar (id, tenant_id, festival_year, level, custom_name, is_active)
      VALUES ('fest-1', 't1', 2026, 'campus', 'Kalolsavam 2026', 1);
    INSERT INTO festival_leaderboard_settings (id, tenant_id, festival_id, is_public_visible, public_festival_name)
      VALUES ('fls-1', 't1', 'fest-1', 1, 'Kalolsavam Live 2026');
  `);

  const regRes = await workerRequest(
    '/api/auth/register',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@kalolsavam.test', password: 'AdminPassword#2026', tenant_id: 't1' }),
    },
    env,
  );
  const { session } = await regRes.json();
  const authHeaders = {
    'content-type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
  };

  const postCat = await workerRequest(
    '/api/db/festival_categories',
    {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        rows: {
          id: 'cat-gen-a',
          tenant_id: 't1',
          festival_id: 'fest-1',
          code: 'GEN_A',
          name: 'General Category A',
          is_general: true,
          eligible_category_codes: ['HS', 'HSS'],
          sort_order: 1,
        },
        single: true,
      }),
    },
    env,
  );
  assert.equal(postCat.status, 201);
  const createdCat = (await postCat.json()).data;
  assert.equal(createdCat.is_general, true);
  assert.deepEqual(createdCat.eligible_category_codes, ['HS', 'HSS']);

  const fkViolation = await workerRequest(
    '/api/db/participants',
    {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        rows: { id: 'p-bad', tenant_id: 'non-existent-tenant', festival_id: 'fest-1', name: 'Invalid FK Student' },
      }),
    },
    env,
  );
  assert.equal(fkViolation.status, 400);

  const postParticipant = await workerRequest(
    '/api/db/participants',
    {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        rows: {
          id: 'p-1',
          tenant_id: 't1',
          festival_id: 'fest-1',
          organisation_id: 'org-alpha',
          name: 'Amina K',
          category_code: 'HS',
          chest_number: '101',
        },
        single: true,
      }),
    },
    env,
  );
  assert.equal(postParticipant.status, 201);

  const joinedParticipants = await workerRequest(
    `/api/db/participants?select=${encodeURIComponent('id,name,org_name,organisations(id,name)')}&filters=${encodeURIComponent(JSON.stringify([{ column: 'id', op: 'eq', value: 'p-1' }]))}`,
    { headers: authHeaders },
    env,
  );
  assert.equal(joinedParticipants.status, 200);
  const joinedJson = await joinedParticipants.json();
  assert.equal(joinedJson.data[0].organisations.name, 'Alpha Campus');

  const patchCat = await workerRequest(
    '/api/db/festival_categories',
    {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        values: { name: 'General Category A (Updated)' },
        filters: [{ column: 'id', op: 'eq', value: 'cat-gen-a' }],
        single: true,
      }),
    },
    env,
  );
  assert.equal(patchCat.status, 200);
  assert.equal((await patchCat.json()).data.name, 'General Category A (Updated)');

  const putCat = await workerRequest(
    '/api/db/festival_categories',
    {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        values: { name: 'General Category A (PUT)', eligible_category_codes: ['HS', 'HSS', 'SR'] },
        filters: [{ column: 'id', op: 'eq', value: 'cat-gen-a' }],
        single: true,
      }),
    },
    env,
  );
  assert.equal(putCat.status, 200);
  const putJson = await putCat.json();
  assert.equal(putJson.data.name, 'General Category A (PUT)');
  assert.deepEqual(putJson.data.eligible_category_codes, ['HS', 'HSS', 'SR']);

  const missingFilterPatch = await workerRequest(
    '/api/db/festival_categories',
    {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ values: { name: 'Unsafe' }, filters: [] }),
    },
    env,
  );
  assert.equal(missingFilterPatch.status, 400);

  const delCat = await workerRequest(
    '/api/db/festival_categories',
    {
      method: 'DELETE',
      headers: authHeaders,
      body: JSON.stringify({ filters: [{ column: 'id', op: 'eq', value: 'cat-gen-a' }] }),
    },
    env,
  );
  assert.equal(delCat.status, 200);
  assert.equal((await delCat.json()).data.length, 1);

  const notFoundSingle = await workerRequest(
    `/api/db/festival_categories?single=1&filters=${encodeURIComponent(JSON.stringify([{ column: 'id', op: 'eq', value: 'cat-gen-a' }]))}`,
    { headers: authHeaders },
    env,
  );
  assert.equal(notFoundSingle.status, 406);

  const publicTenants = await workerRequest('/api/public/tenants', {}, env);
  assert.equal(publicTenants.status, 200);
  const ptJson = await publicTenants.json();
  assert.equal(ptJson.ok, true);
  assert.ok(ptJson.tenants.some((t) => t.subdomain === 'kalolsavam-2026'));

  sqlite.close();
});
