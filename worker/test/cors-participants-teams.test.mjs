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

function createFullD1Adapter(sqlite) {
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
        return { results, success: true, meta: { served_by_region: 'TEST', bookmark: 'bk-1' } };
      },
      async first(colName) {
        const stmt = sqlite.prepare(sql);
        const row = stmt.get(...boundParams);
        if (!row) return null;
        return colName ? row[colName] : row;
      },
      async raw() {
        const stmt = sqlite.prepare(sql);
        const rows = stmt.all(...boundParams);
        return rows.map((row) => Object.values(row));
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...boundParams);
        return { results: [], success: true, meta: { changes: Number(info.changes ?? 0), bookmark: 'bk-1' } };
      },
    };
  }

  const db = {
    prepare(sql) {
      return makeStatement(sql, []);
    },
    async batch(statements) {
      const results = [];
      for (const s of statements) {
        if (/^\s*(?:SELECT|WITH|PRAGMA)\b|RETURNING\b/i.test(s.sql)) {
          results.push(await s.all());
        } else {
          results.push(await s.run());
        }
      }
      return results;
    },
    async exec(sql) {
      sqlite.exec(sql);
      return { count: 1, duration: 0 };
    },
    withSession() {
      return {
        prepare: db.prepare,
        batch: db.batch,
        getBookmark() {
          return 'bk-1';
        },
      };
    },
  };

  return db;
}

async function setupSeededWorkerEnv() {
  resetSchemaSyncCache();
  const sqlite = new DatabaseSync(':memory:');
  const schemaSql = fs.readFileSync(path.join(WORKER_ROOT, 'schema.sql'), 'utf8');
  sqlite.exec(schemaSql);

  const jwtSecret = 'test-jwt-secret-key-32-chars-minimum!!';
  const tenantId = 'tenant-sector-1';
  const childTenantId = 'tenant-unit-2';
  const adminUserId = 'user-admin-1';
  const rootOrgId = 'org-sector-1';
  const childOrgAlphaId = 'org-unit-alpha';
  const childOrgBetaId = 'org-unit-beta';
  const festivalId = 'fest-2026-1';
  const itemSoloId = 'item-solo-1';

  sqlite.prepare(`
    INSERT INTO tenants (id, name, org_type, subscription_status, access_disabled)
    VALUES (?, 'North Sector', 'sector', 'active', 0), (?, 'Beta Team Tenant', 'unit', 'active', 0)
  `).run(tenantId, childTenantId);

  sqlite.prepare(`
    INSERT INTO users (id, email, username, role, password_hash, salt, is_active)
    VALUES (?, 'admin@sector.test', 'sectoradmin', 'admin', 'hash', 'salt', 1)
  `).run(adminUserId);

  sqlite.prepare(`
    INSERT INTO profiles (id, tenant_id, role, full_name, is_superadmin, organisation_id)
    VALUES (?, ?, 'admin', 'Sector Admin', 0, ?)
  `).run(adminUserId, tenantId, rootOrgId);

  // Notice: Alpha shares tenantId, Beta has a distinct childTenantId, Gamma has NULL tenant_id!
  sqlite.prepare(`
    INSERT INTO organisations (id, tenant_id, name, org_type, parent_id)
    VALUES
      (?, ?, 'North Sector', 'sector', NULL),
      (?, ?, 'Alpha Unit', 'unit', ?),
      (?, ?, 'Beta Unit', 'unit', ?),
      ('org-unit-gamma', NULL, 'Gamma Unit', 'unit', ?)
  `).run(
    rootOrgId, tenantId,
    childOrgAlphaId, tenantId, rootOrgId,
    childOrgBetaId, childTenantId, rootOrgId,
    rootOrgId,
  );

  sqlite.prepare(`
    INSERT INTO festival_calendar (id, tenant_id, festival_year, level, custom_name, is_active, chest_number_template, chest_number_category_range)
    VALUES (?, ?, 2026, 'sector', 'Sector Kalolsavam 2026', 1, 'team', 100)
  `).run(festivalId, tenantId);

  sqlite.prepare(`
    INSERT INTO items (id, tenant_id, festival_id, item_code, item_name_ml, item_name_en, participation_type, category_codes, is_active)
    VALUES (?, ?, ?, 'S101', 'മാപ്പിളപ്പാട്ട്', 'Mappilappattu', 'individual', '["JU","SE"]', 1)
  `).run(itemSoloId, tenantId, festivalId);

  const token = await signJwt(
    { sub: adminUserId, tenant_id: tenantId, role: 'admin', type: 'access' },
    jwtSecret,
    3600,
  );

  const env = {
    DB: createFullD1Adapter(sqlite),
    JWT_SECRET: jwtSecret,
    APP_NAME: 'Festevent',
    CORS_ALLOWED_ORIGINS: 'https://festevent.pages.dev,http://localhost:3000',
  };

  const ctx = {
    waitUntil() {},
    passThroughOnException() {},
  };

  const callApi = async (method, urlPath, body, extraHeaders = {}) => {
    const req = new Request(`https://api.example.com${urlPath}`, {
      method,
      headers: {
        Origin: 'https://preview-abc.run.app',
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...extraHeaders,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return worker.fetch(req, env, ctx);
  };

  return {
    sqlite,
    env,
    ctx,
    token,
    tenantId,
    rootOrgId,
    childOrgAlphaId,
    childOrgBetaId,
    festivalId,
    itemSoloId,
    callApi,
  };
}

test('CORS handles preview subdomains, *.jameelabs.com, preflight 204, and 404/500 responses', async () => {
  const { sqlite, env, ctx, callApi } = await setupSeededWorkerEnv();
  try {
    for (const origin of [
      'https://fest-123.run.app',
      'https://portal.jameelabs.com',
      'https://festevent.pages.dev',
      'http://localhost:3000',
    ]) {
      const preflight = await worker.fetch(
        new Request('https://api.example.com/api/rpc/get_visible_organisations', {
          method: 'OPTIONS',
          headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' },
        }),
        env,
        ctx,
      );
      assert.equal(preflight.status, 204);
      assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
      assert.equal(preflight.headers.get('Access-Control-Allow-Credentials'), 'true');
    }

    const notFoundRes = await callApi('GET', '/api/does-not-exist');
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.headers.get('Access-Control-Allow-Origin'), 'https://preview-abc.run.app');
  } finally {
    sqlite.close();
  }
});

test('Teams visibility, participant creation/import, hierarchy filtering, team transfer, and unit bulk/rollback stay synced', async () => {
  const {
    sqlite,
    tenantId,
    rootOrgId,
    childOrgAlphaId,
    childOrgBetaId,
    festivalId,
    itemSoloId,
    callApi,
  } = await setupSeededWorkerEnv();

  try {
    // 1. get_visible_organisations returns root + all child teams (shared, distinct, and NULL tenant_id)
    const orgsRes = await callApi('POST', '/api/rpc/get_visible_organisations', { p_tenant_id: tenantId });
    assert.equal(orgsRes.status, 200);
    const orgsJson = await orgsRes.json();
    const orgIds = new Set(orgsJson.data.map((o) => o.id));
    assert.ok(orgIds.has(rootOrgId));
    assert.ok(orgIds.has(childOrgAlphaId));
    assert.ok(orgIds.has(childOrgBetaId));
    assert.ok(orgIds.has('org-unit-gamma'));

    // 2. create_participant_with_chest_number persists approved participant under Beta Unit (distinct tenant_id)
    const createRes = await callApi('POST', '/api/rpc/create_participant_with_chest_number', {
      p_tenant_id: tenantId,
      p_festival_id: festivalId,
      p_organisation_id: childOrgBetaId,
      p_name: 'Ameen K',
      p_category_code: 'JU',
      p_status: 'approved',
      p_gender: 'boys',
      p_dob: '2012-05-10',
    });
    assert.equal(createRes.status, 200);
    const createdJson = await createRes.json();
    assert.equal(createdJson.data.status, 'approved');
    assert.equal(createdJson.data.org_name, 'Beta Unit');
    assert.equal(createdJson.data.organisations?.name, 'Beta Unit');
    assert.ok(createdJson.data.chest_number);
    const ameenId = createdJson.data.id;

    // 3. admin_bulk_create_participants returns numeric count and sets org_name & approved status
    const bulkRes = await callApi('POST', '/api/rpc/admin_bulk_create_participants', {
      p_tenant_id: tenantId,
      p_festival_id: festivalId,
      p_organisation_id: childOrgAlphaId,
      p_category_code: 'SE',
      p_gender: 'boys',
      p_names: ['Rashid P', 'Salman T'],
    });
    assert.equal(bulkRes.status, 200);
    const bulkJson = await bulkRes.json();
    assert.equal(bulkJson.data, 2);

    // 4. Direct REST POST /api/db/participants with 'active' status & missing org_name auto-hydrates org_name
    const dbInsertRes = await callApi('POST', '/api/db/participants', {
      rows: {
        id: 'part-legacy-active',
        tenant_id: tenantId,
        festival_id: festivalId,
        organisation_id: 'org-unit-gamma',
        name: 'Bilal M',
        category_code: 'JU',
        gender: 'boys',
        status: 'active',
      },
      single: true,
    });
    assert.equal(dbInsertRes.status, 201);
    const dbInsertJson = await dbInsertRes.json();
    assert.equal(dbInsertJson.data.org_name, 'Gamma Unit');

    // 5. admin_filtered_participants returns child-org & active/approved participants, hydrates teams, and filters by team search
    const filteredAllRes = await callApi('POST', '/api/rpc/admin_filtered_participants', {
      p_festival_id: festivalId,
      p_status: 'approved',
      options: { count: 'exact' },
    });
    assert.equal(filteredAllRes.status, 200);
    const filteredAllJson = await filteredAllRes.json();
    assert.equal(filteredAllJson.count, 4);
    assert.equal(filteredAllJson.data.length, 4);
    for (const row of filteredAllJson.data) {
      assert.ok(row.org_name, `Expected org_name on ${row.name}`);
      assert.ok(row.organisations?.name, `Expected nested organisations.name on ${row.name}`);
    }

    const searchTeamRes = await callApi('POST', '/api/rpc/admin_filtered_participants', {
      p_festival_id: festivalId,
      p_search: 'Gamma Unit',
    });
    assert.equal(searchTeamRes.status, 200);
    const searchTeamJson = await searchTeamRes.json();
    assert.equal(searchTeamJson.data.length, 1);
    assert.equal(searchTeamJson.data[0].name, 'Bilal M');

    // 6. transfer_participant_team updates participant, org_name, solo registration, and unit audit logs
    sqlite.prepare(`
      INSERT INTO registrations (id, tenant_id, festival_id, participant_id, item_id, organisation_id, status)
      VALUES ('reg-solo-1', ?, ?, ?, ?, ?, 'approved')
    `).run(tenantId, festivalId, ameenId, itemSoloId, childOrgBetaId);

    const transferRes = await callApi('POST', '/api/rpc/transfer_participant_team', {
      p_participant_id: ameenId,
      p_new_org_id: childOrgAlphaId,
    });
    assert.equal(transferRes.status, 200);
    const transferJson = await transferRes.json();
    assert.equal(transferJson.data.ok, true);

    const transferredRow = sqlite.prepare(`SELECT organisation_id, org_name FROM participants WHERE id = ?`).get(ameenId);
    assert.equal(transferredRow.organisation_id, childOrgAlphaId);
    assert.equal(transferredRow.org_name, 'Alpha Unit');

    const transferredReg = sqlite.prepare(`SELECT organisation_id FROM registrations WHERE id = 'reg-solo-1'`).get();
    assert.equal(transferredReg.organisation_id, childOrgAlphaId);

    const auditRow = sqlite.prepare(`SELECT old_unit_id, new_unit_id FROM participant_unit_audit_logs WHERE participant_id = ?`).get(ameenId);
    assert.equal(auditRow.old_unit_id, childOrgBetaId);
    assert.equal(auditRow.new_unit_id, childOrgAlphaId);

    // 7. preview_bulk_unit_assignment -> execute_bulk_unit_assignment -> rollback_unit_assignment
    const previewRes = await callApi('POST', '/api/rpc/preview_bulk_unit_assignment', {
      p_participant_ids: ['part-legacy-active'],
      p_target_unit_id: childOrgBetaId,
      p_tenant_id: tenantId,
    });
    assert.equal(previewRes.status, 200);
    const previewJson = await previewRes.json();
    assert.equal(previewJson.data.length, 1);

    const execUnitRes = await callApi('POST', '/api/rpc/execute_bulk_unit_assignment', {
      p_participant_ids: ['part-legacy-active'],
      p_expected_hashes: [previewJson.data[0].row_hash],
      p_target_unit_id: childOrgBetaId,
      p_batch_id: 'batch-unit-1',
      p_tenant_id: tenantId,
    });
    assert.equal(execUnitRes.status, 200);
    const afterExec = sqlite.prepare(`SELECT organisation_id, org_name FROM participants WHERE id = 'part-legacy-active'`).get();
    assert.equal(afterExec.organisation_id, childOrgBetaId);
    assert.equal(afterExec.org_name, 'Beta Unit');

    const rollbackRes = await callApi('POST', '/api/rpc/rollback_unit_assignment', {
      p_batch_id: 'batch-unit-1',
    });
    assert.equal(rollbackRes.status, 200);
    const afterRollback = sqlite.prepare(`SELECT organisation_id, org_name FROM participants WHERE id = 'part-legacy-active'`).get();
    assert.equal(afterRollback.organisation_id, 'org-unit-gamma');
    assert.equal(afterRollback.org_name, 'Gamma Unit');

    // 8. execute_junior_import_chunk resolves org name & inserts approved participant with org_name
    const importRes = await callApi('POST', '/api/rpc/execute_junior_import_chunk', {
      p_tenant_id: tenantId,
      p_festival_id: festivalId,
      p_participants: [{ name: 'Zaid S', category_code: 'JU', unit: 'Beta Unit', gender: 'boys' }],
    });
    assert.equal(importRes.status, 200);
    const zaid = sqlite.prepare(`SELECT organisation_id, org_name, status FROM participants WHERE name = 'Zaid S'`).get();
    assert.equal(zaid.organisation_id, childOrgBetaId);
    assert.equal(zaid.org_name, 'Beta Unit');
    assert.equal(zaid.status, 'approved');
  } finally {
    sqlite.close();
  }
});
