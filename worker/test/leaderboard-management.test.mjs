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
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec(SCHEMA_SQL);

  const env = {
    DB: createD1Adapter(sqlite),
    JWT_SECRET: 'test-jwt-secret-leaderboard',
    CORS_ORIGINS: 'http://localhost:3000',
    BASE_DOMAIN: 'festevent.test',
    COMPANY_NAME: 'Festevent',
  };

  // Seed tenant, festival, categories, organisations, participants, items, registrations, group_members, results
  sqlite.exec(`
    INSERT INTO tenants (id, name, public_slug, subdomain, org_type)
    VALUES
      ('t1', 'Kalotsav Tenant', 'kalotsav', 'kalotsav', 'district'),
      ('t2', 'Other Tenant', 'other', 'other', 'district');

    INSERT INTO users (id, email, username, password_hash, salt, role, is_active)
    VALUES
      ('admin-1', 'admin@kalotsav.test', 'kalotsav_admin', 'hash', 'salt', 'admin', 1),
      ('admin-2', 'admin@other.test', 'other_admin', 'hash', 'salt', 'admin', 1);

    INSERT INTO profiles (id, tenant_id, role, full_name, email, is_superadmin)
    VALUES
      ('admin-1', 't1', 'admin', 'Kalotsav Admin', 'admin@kalotsav.test', 0),
      ('admin-2', 't2', 'admin', 'Other Admin', 'admin@other.test', 0);

    INSERT INTO festival_calendar (id, tenant_id, custom_name, level, festival_year, is_active, category_trophy_mode)
    VALUES
      ('f1', 't1', 'State Kalotsav 2026', 'district', 2026, 1, 'category_trophy');

    INSERT INTO festival_categories (id, tenant_id, festival_id, code, name, is_general, sort_order)
    VALUES
      ('cat-jr', 't1', 'f1', 'JR', 'Junior', 0, 1),
      ('cat-sr', 't1', 'f1', 'SR', 'Senior', 0, 2),
      ('cat-gn', 't1', 'f1', 'GN', 'General', 1, 9);

    INSERT INTO organisations (id, tenant_id, name, org_type)
    VALUES
      ('org-alpha', 't1', 'Unit Alpha', 'unit'),
      ('org-beta', 't1', 'Unit Beta', 'unit');

    INSERT INTO participants (id, tenant_id, festival_id, organisation_id, org_name, name, chest_number, category_code, profile_slug, public_profile_enabled)
    VALUES
      ('p1', 't1', 'f1', 'org-alpha', 'Unit Alpha', 'Amina', '101', 'JR', 'amina-101', 1),
      ('p2', 't1', 'f1', 'org-beta', 'Unit Beta', 'Bilal', '102', 'JR', 'bilal-102', 1),
      ('p3', 't1', 'f1', 'org-beta', 'Unit Beta', 'Celine', '201', 'SR', 'celine-201', 1),
      ('p4', 't1', 'f1', 'org-alpha', 'Unit Alpha', 'Danish', '202', 'SR', 'danish-202', 1);

    INSERT INTO items (id, tenant_id, festival_id, item_name_en, item_name_ml, item_code, participation_type, category_codes)
    VALUES
      ('item-1', 't1', 'f1', 'Elocution', 'പ്രസംഗം', 'E01', 'individual', '["JR"]'),
      ('item-2', 't1', 'f1', 'Group Song', 'സംഘഗാനം', 'G01', 'group', '["SR"]'),
      ('item-3', 't1', 'f1', 'General Quiz', 'പൊതുവിജ്ഞാനം', 'Q01', 'individual', '["GN"]');

    INSERT INTO registrations (id, tenant_id, festival_id, item_id, participant_id, organisation_id, is_group_registration, entry_chest_number)
    VALUES
      ('reg-1', 't1', 'f1', 'item-1', 'p1', 'org-alpha', 0, '101'),
      ('reg-2', 't1', 'f1', 'item-1', 'p2', 'org-beta', 0, '102'),
      ('reg-3', 't1', 'f1', 'item-2', 'p3', 'org-beta', 1, '201'),
      ('reg-4', 't1', 'f1', 'item-3', 'p4', 'org-alpha', 0, '202');

    INSERT INTO group_members (id, registration_id, participant_id)
    VALUES
      ('gm-1', 'reg-3', 'p3'),
      ('gm-2', 'reg-3', 'p2');

    INSERT INTO results (
      id, tenant_id, festival_id, item_id, registration_id, total_score, rank, grade,
      points_awarded, published, published_at, result_status, public_visible
    )
    VALUES
      -- Item 1 published FIRST publicly (Order #1): Alpha +10, Beta +6
      ('res-1', 't1', 'f1', 'item-1', 'reg-1', 92, 1, 'A+', 10, 1, '2026-05-01T10:00:00.000Z', 'published', 1),
      ('res-2', 't1', 'f1', 'item-1', 'reg-2', 84, 2, 'A', 6, 1, '2026-05-01T10:00:00.000Z', 'published', 1),
      -- Item 2 published SECOND publicly (Order #2): Beta +20 (Group Song)
      ('res-3', 't1', 'f1', 'item-2', 'reg-3', 95, 1, 'A+', 20, 1, '2026-05-01T11:00:00.000Z', 'published', 1),
      -- Item 3 published but HIDDEN from public (General Quiz): Alpha +15
      ('res-4', 't1', 'f1', 'item-3', 'reg-4', 90, 1, 'A', 15, 1, '2026-05-01T12:00:00.000Z', 'published', 0);
  `);

  const adminToken = await signJwt(
    { sub: 'admin-1', email: 'admin@kalotsav.test', role: 'admin', tenant_id: 't1', is_superadmin: false, type: 'access' },
    env.JWT_SECRET,
    3600,
  );
  const otherTenantToken = await signJwt(
    { sub: 'admin-2', email: 'admin@other.test', role: 'admin', tenant_id: 't2', is_superadmin: false, type: 'access' },
    env.JWT_SECRET,
    3600,
  );

  async function req(method, urlPath, body, token = adminToken) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await worker.fetch(
      new Request(`http://localhost:8787${urlPath}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env,
      {},
    );
    const json = await response.json();
    return { status: response.status, json };
  }

  return { sqlite, env, adminToken, otherTenantToken, req };
}

test('Leaderboard settings upsert, reload, public_enabled sync, and snapshot revision bump', async () => {
  const { req } = await setupHarness();

  const payload = {
    tenant_id: 't1',
    festival_id: 'f1',
    is_public_visible: true,
    ranking_mode: 'LIMITED',
    item_limit: 1,
    limit_public_results: true,
    auto_refresh_enabled: true,
    auto_refresh_interval: 60,
    show_timestamps: false,
    show_grade_summary: true,
    is_frozen: true,
    preview_visibility: 'public',
    poster_enabled: true,
    certificate_enabled: false,
    poster_top_count: 5,
    show_individual_rankings: true,
    show_competition_points_grades: true,
    show_competition_grades: true,
    show_competition_points: false,
    show_all_grade_winners: true,
    show_category_top_scorers: false,
    show_candidate_points_grades: true,
    team_point_status: 'Final Official Standings',
    public_festival_name: 'Grand Kalotsav Finale 2026',
  };

  const created = await req('POST', '/api/db/festival_leaderboard_settings', {
    rows: payload,
    upsert: true,
    onConflict: 'tenant_id,festival_id',
    select: '*',
    single: true,
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.error, null);
  assert.equal(created.json.data.ranking_mode, 'LIMITED');
  assert.equal(created.json.data.item_limit, 1);
  assert.equal(created.json.data.limit_public_results, true);
  assert.equal(created.json.data.public_festival_name, 'Grand Kalotsav Finale 2026');
  assert.equal(created.json.data.is_frozen, true);
  assert.equal(created.json.data.poster_top_count, 5);
  assert.equal(created.json.data.show_competition_points, false);

  // Update same row via upsert again (conflict on tenant_id,festival_id)
  const updated = await req('POST', '/api/db/festival_leaderboard_settings', {
    rows: { ...payload, is_frozen: false, team_point_status: 'After 1st Item' },
    upsert: true,
    onConflict: 'tenant_id,festival_id',
    select: '*',
    single: true,
  });
  assert.equal(updated.status, 201);
  assert.equal(updated.json.data.is_frozen, false);
  assert.equal(updated.json.data.team_point_status, 'After 1st Item');

  // Public leaderboard settings RPC returns array with normalized row
  const pubSettings = await req(
    'POST',
    '/api/rpc/get_public_leaderboard_settings',
    { params: { p_tenant_id: 't1', p_festival_id: 'f1' } },
    null,
  );
  assert.equal(pubSettings.status, 200);
  assert.ok(Array.isArray(pubSettings.json.data));
  assert.equal(pubSettings.json.data[0].ranking_mode, 'LIMITED');
  assert.equal(pubSettings.json.data[0].item_limit, 1);
  assert.equal(pubSettings.json.data[0].limit_public_results, true);
  assert.equal(pubSettings.json.data[0].festival_level, 'district');

  // Public leaderboard scoped respects saved LIMITED item_limit = 1 (only Item 1: Alpha 10, Beta 6)
  const pubBoard = await req(
    'POST',
    '/api/rpc/get_public_leaderboard_scoped',
    { params: { p_tenant_id: 't1', p_festival_id: 'f1' } },
    null,
  );
  assert.equal(pubBoard.status, 200);
  assert.equal(pubBoard.json.data[0].organisation_name, 'Unit Alpha');
  assert.equal(Number(pubBoard.json.data[0].total_points), 10);
  assert.equal(pubBoard.json.data[1].organisation_name, 'Unit Beta');
  assert.equal(Number(pubBoard.json.data[1].total_points), 6);

  // Public results RPC & /api/public/snapshot respect limit_public_results = true (only Item 1 rows)
  const pubResults = await req(
    'POST',
    '/api/rpc/get_public_published_results_scoped',
    { params: { p_tenant_id: 't1', p_festival_id: 'f1' }, options: { count: 'exact' } },
    null,
  );
  assert.equal(pubResults.status, 200);
  assert.equal(pubResults.json.data.length, 2);
  assert.ok(pubResults.json.data.every((r) => r.item_id === 'item-1'));

  const snapshot = await req('GET', '/api/public/snapshot?tenant_id=t1&festival_id=f1', undefined, null);
  assert.equal(snapshot.status, 200);
  assert.equal(snapshot.json.leaderboard[0].organisation_name, 'Unit Alpha');
  assert.equal(Number(snapshot.json.leaderboard[0].total_points), 10);
  assert.equal(snapshot.json.publishedResults.length, 2);
  assert.ok(snapshot.json.revision >= 2);
});

test('get_leaderboard_preview applies draft ALL vs LIMITED and publicOnly overrides', async () => {
  const { req } = await setupHarness();

  // Draft ALL public-only: Item 1 (Alpha 10, Beta 6) + Item 2 (Beta 20) => Beta 26, Alpha 10
  const allPublic = await req('POST', '/api/rpc/get_leaderboard_preview', {
    params: {
      p_tenant_id: 't1',
      p_festival_id: 'f1',
      p_ranking_mode: 'ALL',
      p_item_limit: null,
      p_use_public_only: true,
    },
  });
  assert.equal(allPublic.status, 200);
  assert.equal(allPublic.json.data[0].organisation_name, 'Unit Beta');
  assert.equal(Number(allPublic.json.data[0].total_points), 26);
  assert.equal(allPublic.json.data[1].organisation_name, 'Unit Alpha');
  assert.equal(Number(allPublic.json.data[1].total_points), 10);

  // Draft LIMITED to first 1 public item => Item 1 only => Alpha 10, Beta 6
  const limited1 = await req('POST', '/api/rpc/get_leaderboard_preview', {
    params: {
      p_tenant_id: 't1',
      p_festival_id: 'f1',
      p_ranking_mode: 'LIMITED',
      p_item_limit: 1,
      p_use_public_only: true,
    },
  });
  assert.equal(limited1.status, 200);
  assert.equal(limited1.json.data[0].organisation_name, 'Unit Alpha');
  assert.equal(Number(limited1.json.data[0].total_points), 10);
  assert.equal(limited1.json.data[1].organisation_name, 'Unit Beta');
  assert.equal(Number(limited1.json.data[1].total_points), 6);

  // Draft ALL including hidden published items (Item 3: Alpha +15) => Beta 26, Alpha 25
  const allAdmin = await req('POST', '/api/rpc/get_leaderboard_preview', {
    params: {
      p_tenant_id: 't1',
      p_festival_id: 'f1',
      p_ranking_mode: 'ALL',
      p_item_limit: null,
      p_use_public_only: false,
    },
  });
  assert.equal(allAdmin.status, 200);
  assert.equal(allAdmin.json.data[0].organisation_name, 'Unit Beta');
  assert.equal(Number(allAdmin.json.data[0].total_points), 26);
  assert.equal(allAdmin.json.data[1].organisation_name, 'Unit Alpha');
  assert.equal(Number(allAdmin.json.data[1].total_points), 25);
});

test('get_admin_published_results, get_admin_published_results_with_public_number, and admin_item_results_filtered', async () => {
  const { req, otherTenantToken } = await setupHarness();

  // Auth enforcement
  const unauth = await req(
    'POST',
    '/api/rpc/get_admin_published_results',
    { params: { p_tenant_id: 't1', p_festival_id: 'f1' } },
    null,
  );
  assert.equal(unauth.status, 401);

  const crossTenant = await req(
    'POST',
    '/api/rpc/admin_item_results_filtered',
    { params: { p_tenant_id: 't1', p_festival_id: 'f1' } },
    otherTenantToken,
  );
  assert.equal(crossTenant.status, 403);

  // Admin published results with pagination & exact count
  const adminPage = await req('POST', '/api/rpc/get_admin_published_results', {
    params: { p_tenant_id: 't1', p_festival_id: 'f1' },
    options: { count: 'exact', offset: 0, limit: 2 },
  });
  assert.equal(adminPage.status, 200);
  assert.equal(adminPage.json.count, 4);
  assert.equal(adminPage.json.data.length, 2);
  assert.equal(typeof adminPage.json.data[0].published, 'boolean');
  assert.equal(typeof adminPage.json.data[0].public_visible, 'boolean');
  assert.ok(adminPage.json.data[0].result_status);

  // Poster Studio public number RPC
  const posterRows = await req('POST', '/api/rpc/get_admin_published_results_with_public_number', {
    params: { p_tenant_id: 't1', p_festival_id: 'f1' },
    options: { count: 'exact' },
  });
  assert.equal(posterRows.status, 200);
  assert.equal(posterRows.json.count, 4);
  const item1Row = posterRows.json.data.find((r) => r.item_id === 'item-1');
  const item2Row = posterRows.json.data.find((r) => r.item_id === 'item-2');
  const item3Row = posterRows.json.data.find((r) => r.item_id === 'item-3');
  assert.equal(item1Row.public_result_no, 1);
  assert.equal(item2Row.public_result_no, 2);
  assert.equal(item3Row.public_result_no, null);

  // admin_item_results_filtered: full unfiltered shape
  const allFiltered = await req('POST', '/api/rpc/admin_item_results_filtered', {
    params: { p_tenant_id: 't1', p_festival_id: 'f1', p_search: '', p_category: 'all', p_type: 'all', p_status: 'all' },
  });
  assert.equal(allFiltered.status, 200);
  assert.equal(allFiltered.json.data.rows.length, 4);
  assert.equal(allFiltered.json.data.items['item-1'].public_order, 1);
  assert.equal(allFiltered.json.data.items['item-1'].all_public, true);
  assert.equal(allFiltered.json.data.items['item-1'].result_ids.length, 2);
  assert.equal(allFiltered.json.data.items['item-2'].public_order, 2);
  assert.equal(allFiltered.json.data.items['item-3'].all_hidden, true);
  assert.equal(allFiltered.json.data.items['item-3'].public_order, null);

  // Filters: type=group, status=unpublished, search=Amina, category=SR
  const groupOnly = await req('POST', '/api/rpc/admin_item_results_filtered', {
    params: { p_tenant_id: 't1', p_festival_id: 'f1', p_type: 'group' },
  });
  assert.equal(groupOnly.json.data.rows.length, 1);
  assert.equal(groupOnly.json.data.rows[0].item_id, 'item-2');

  const unpublishedOnly = await req('POST', '/api/rpc/admin_item_results_filtered', {
    params: { p_tenant_id: 't1', p_festival_id: 'f1', p_status: 'unpublished' },
  });
  assert.equal(unpublishedOnly.json.data.rows.length, 1);
  assert.equal(unpublishedOnly.json.data.rows[0].item_id, 'item-3');

  const searchAmina = await req('POST', '/api/rpc/admin_item_results_filtered', {
    params: { p_tenant_id: 't1', p_festival_id: 'f1', p_search: 'amina' },
  });
  assert.equal(searchAmina.json.data.rows.length, 1);
  assert.equal(searchAmina.json.data.rows[0].participant_name, 'Amina');
  // Bulk item metadata still includes ALL result_ids for item-1 even when narrowed by search!
  assert.equal(searchAmina.json.data.items['item-1'].result_ids.length, 2);

  // PATCH visibility toggle (hide item-1 -> item-2 becomes public_order #1)
  const hideRes = await req('PATCH', '/api/db/results', {
    values: { public_visible: false },
    filters: [{ column: 'id', op: 'in', value: ['res-1', 'res-2'] }],
  });
  assert.equal(hideRes.status, 200);

  const afterHide = await req('POST', '/api/rpc/admin_item_results_filtered', {
    params: { p_tenant_id: 't1', p_festival_id: 'f1', p_status: 'published' },
  });
  assert.equal(afterHide.json.data.rows.length, 1);
  assert.equal(afterHide.json.data.items['item-2'].public_order, 1);

  // admin_core_published_item_count
  const countRes = await req('POST', '/api/rpc/admin_core_published_item_count', {
    params: { p_tenant_id: 't1', p_festival_id: 'f1' },
  });
  assert.equal(countRes.status, 200);
  assert.equal(countRes.json.data, 3);
});

test('Category Trophy mode, standings (excluding General), and group_members relation query', async () => {
  const { req } = await setupHarness();

  // Mode check when leaderboard is public
  const modeOn = await req('POST', '/api/rpc/get_category_trophy_mode', {
    params: { p_festival_id: 'f1' },
  });
  assert.equal(modeOn.status, 200);
  assert.equal(modeOn.json.data.enabled, true);
  assert.equal(modeOn.json.data.public_visible, true);

  // Set is_public_visible = false -> category trophy public_visible turns false
  await req('POST', '/api/db/festival_leaderboard_settings', {
    rows: { tenant_id: 't1', festival_id: 'f1', is_public_visible: false },
    upsert: true,
    onConflict: 'tenant_id,festival_id',
    single: true,
  });
  const modeHidden = await req('POST', '/api/rpc/get_category_trophy_mode', {
    params: { p_festival_id: 'f1' },
  });
  assert.equal(modeHidden.json.data.enabled, true);
  assert.equal(modeHidden.json.data.public_visible, false);

  // Standings exclude General (GN) and include category_name, rank_position, first_place_count, is_winner
  const standings = await req('POST', '/api/rpc/get_admin_category_trophy_standings', {
    params: { p_tenant_id: 't1', p_festival_id: 'f1' },
  });
  assert.equal(standings.status, 200);
  assert.ok(standings.json.data.length >= 3);
  assert.ok(standings.json.data.every((row) => row.category_code !== 'GN'));

  const jrRows = standings.json.data.filter((row) => row.category_code === 'JR');
  assert.equal(jrRows.length, 2);
  assert.equal(jrRows[0].category_name, 'Junior');
  assert.equal(jrRows[0].organisation_name, 'Unit Alpha');
  assert.equal(jrRows[0].rank_position, 1);
  assert.equal(jrRows[0].first_place_count, 1);
  assert.equal(jrRows[0].is_winner, true);
  assert.equal(jrRows[1].organisation_name, 'Unit Beta');
  assert.equal(jrRows[1].rank_position, 2);
  assert.equal(jrRows[1].is_winner, false);

  // GroupMembers query used inside Item Results expanded row
  const gmParams = new URLSearchParams({
    select: 'participant_id, participant:participants(name, chest_number), registration:registrations!inner(festival_id, tenant_id)',
    filters: JSON.stringify([
      { column: 'registration_id', op: 'eq', value: 'reg-3' },
      { column: 'registration.festival_id', op: 'eq', value: 'f1' },
      { column: 'registration.tenant_id', op: 'eq', value: 't1' },
    ]),
  });
  const gmRes = await req('GET', `/api/db/group_members?${gmParams.toString()}`);
  assert.equal(gmRes.status, 200);
  assert.equal(gmRes.json.data.length, 2);
  assert.ok(gmRes.json.data.some((m) => m.participant?.name === 'Celine'));
});
