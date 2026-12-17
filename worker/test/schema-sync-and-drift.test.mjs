import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import { Hono } from 'hono';
import {
  TABLE_COLUMN_MIGRATIONS,
  TABLE_UNIQUE_INDEX_MIGRATIONS,
  ensureTableSchema,
  isMissingSchemaFeatureError,
  resetSchemaSyncCache,
} from '../src/utils/schemaSync.ts';
import { dbRoutes, hydrateRow } from '../src/routes/db.ts';
import { rpcRoutes } from '../src/routes/rpc.ts';

function createAuthedDbApp() {
  const app = new Hono();
  app.use('*', async (c, next) => {
    c.set('user', {
      id: 'test-admin-1',
      email: 'admin@test.local',
      tenant_id: 'tenant-1',
      role: 'admin',
      is_superadmin: false,
    });
    await next();
  });
  app.route('/', dbRoutes);
  return app;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKER_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WORKER_ROOT, '..');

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
        return colName ? row[colName] : row;
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...boundParams);
        return { results: [], success: true, meta: { changes: Number(info.changes ?? 0) } };
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql, []);
    },
    async batch(statements) {
      const results = [];
      for (const s of statements) {
        if (/RETURNING\s+\*/i.test(s.sql)) {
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
  };
}

function loadSchemaSqliteMetadata() {
  const schemaSql = fs.readFileSync(path.join(WORKER_ROOT, 'schema.sql'), 'utf8');
  const db = new DatabaseSync(':memory:');
  db.exec(schemaSql);

  const entities = db
    .prepare(`SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'`)
    .all();

  const columnsByEntity = new Map();
  const uniqueSetsByTable = new Map();

  for (const { name, type } of entities) {
    const cols = db.prepare(`PRAGMA table_info("${name}")`).all();
    columnsByEntity.set(name, new Set(cols.map((c) => c.name)));

    if (type === 'table') {
      const uniqueSets = [];
      const pkCols = cols
        .filter((c) => Number(c.pk) > 0)
        .sort((a, b) => Number(a.pk) - Number(b.pk))
        .map((c) => c.name);
      if (pkCols.length > 0) {
        uniqueSets.push(pkCols.join(','));
      }

      const indexes = db.prepare(`PRAGMA index_list("${name}")`).all();
      for (const idx of indexes) {
        if (Number(idx.unique) === 1) {
          const idxCols = db
            .prepare(`PRAGMA index_info("${idx.name}")`)
            .all()
            .sort((a, b) => Number(a.seqno) - Number(b.seqno))
            .map((c) => c.name);
          if (idxCols.length > 0) {
            uniqueSets.push(idxCols.join(','));
          }
        }
      }
      uniqueSetsByTable.set(name, new Set(uniqueSets));
    }
  }

  db.close();
  return { columnsByEntity, uniqueSetsByTable };
}

function listFilesRecursive(dir, exts) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function findMatchingParen(source, openIdx) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = openIdx; i < source.length; i++) {
    const ch = source[i];
    const prev = i > 0 ? source[i - 1] : '';
    const next = i + 1 < source.length ? source[i + 1] : '';

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'" && prev !== '\\') inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"' && prev !== '\\') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '`' && prev !== '\\') inTemplate = false;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }

    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractTopLevelObjectKeys(literalBody) {
  const keys = [];
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let i = 0;

  // Strip comments roughly
  const cleaned = literalBody
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');

  const n = cleaned.length;
  let expectKey = true;

  while (i < n) {
    const ch = cleaned[i];
    const prev = i > 0 ? cleaned[i - 1] : '';

    if (inSingle) {
      if (ch === "'" && prev !== '\\') inSingle = false;
      i++;
      continue;
    }
    if (inDouble) {
      if (ch === '"' && prev !== '\\') inDouble = false;
      i++;
      continue;
    }
    if (inTemplate) {
      if (ch === '`' && prev !== '\\') inTemplate = false;
      i++;
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      i++;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      i++;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      i++;
      continue;
    }

    if (ch === '{' || ch === '[' || ch === '(') {
      depth++;
      expectKey = false;
      i++;
      continue;
    }
    if (ch === '}' || ch === ']' || ch === ')') {
      depth = Math.max(0, depth - 1);
      i++;
      continue;
    }

    if (depth === 0) {
      if (ch === ',') {
        expectKey = true;
        i++;
        continue;
      }
      if (expectKey && !/\s/.test(ch)) {
        if (cleaned.slice(i, i + 3) === '...') {
          expectKey = false;
          i += 3;
          continue;
        }
        const m = cleaned.slice(i).match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*(?::(?!=)|(?=,|\s*$))/);
        if (m) {
          keys.push(m[1]);
          i += m[0].length;
          expectKey = false;
          continue;
        }
        expectKey = false;
      }
    }
    i++;
  }

  return keys;
}

function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of str) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

test('worker/schema.sql executes cleanly in SQLite and defines every runtime migration column and unique index', () => {
  const { columnsByEntity, uniqueSetsByTable } = loadSchemaSqliteMetadata();
  assert.ok(columnsByEntity.has('festival_calendar'));
  assert.ok(columnsByEntity.get('festival_calendar').has('chest_number_template'));
  assert.ok(columnsByEntity.get('festival_calendar').has('gender_mode'));

  for (const [table, specs] of Object.entries(TABLE_COLUMN_MIGRATIONS)) {
    const cols = columnsByEntity.get(table);
    assert.ok(cols, `Missing table ${table} in worker/schema.sql`);
    for (const spec of specs) {
      assert.ok(cols.has(spec.name), `Column ${table}.${spec.name} missing in worker/schema.sql`);
    }
  }

  for (const [table, specs] of Object.entries(TABLE_UNIQUE_INDEX_MIGRATIONS)) {
    const uniques = uniqueSetsByTable.get(table);
    assert.ok(uniques, `Missing unique index map for ${table} in worker/schema.sql`);
    for (const spec of specs) {
      assert.ok(
        uniques.has(spec.columns.join(',')),
        `Unique constraint/index (${spec.columns.join(',')}) on ${table} missing in worker/schema.sql`,
      );
    }
  }
});

test('all frontend .from(table) selects, filters, mutations, and onConflict targets match worker/schema.sql', () => {
  const { columnsByEntity, uniqueSetsByTable } = loadSchemaSqliteMetadata();
  const srcFiles = listFilesRecursive(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx']);
  const errors = [];

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const relPath = path.relative(REPO_ROOT, file);
    const fromRe = /\.from\(\s*['"]([a-zA-Z0-9_]+)['"]\s*\)/g;
    let match;

    while ((match = fromRe.exec(content)) !== null) {
      const table = match[1];
      const cols = columnsByEntity.get(table);
      if (!cols) {
        errors.push(`${relPath}: Unknown table/view "${table}"`);
        continue;
      }

      // Inspect chained methods within same expression (stop at top-level `;`, `,`, `]` or next `.from(`)
      const tail = content.slice(match.index + match[0].length, match.index + match[0].length + 2200);
      let exprEnd = tail.length;
      let pDepth = 0;
      let bDepth = 0;
      let sDepth = 0;
      let inS = false;
      let inD = false;
      let inT = false;
      for (let i = 0; i < tail.length; i++) {
        const ch = tail[i];
        const prev = i > 0 ? tail[i - 1] : '';
        if (inS) { if (ch === "'" && prev !== '\\') inS = false; continue; }
        if (inD) { if (ch === '"' && prev !== '\\') inD = false; continue; }
        if (inT) { if (ch === '`' && prev !== '\\') inT = false; continue; }
        if (ch === "'") { inS = true; continue; }
        if (ch === '"') { inD = true; continue; }
        if (ch === '`') { inT = true; continue; }
        if (pDepth === 0 && bDepth === 0 && sDepth === 0 && tail.slice(i, i + 6) === '.from(') {
          exprEnd = i;
          break;
        }
        if (ch === '(') pDepth++;
        else if (ch === ')') {
          if (pDepth === 0) { exprEnd = i; break; }
          pDepth--;
        } else if (ch === '{') bDepth++;
        else if (ch === '}') {
          if (bDepth === 0) { exprEnd = i; break; }
          bDepth--;
        } else if (ch === '[') sDepth++;
        else if (ch === ']') {
          if (sDepth === 0) { exprEnd = i; break; }
          sDepth--;
        } else if ((ch === ';' || ch === ',') && pDepth === 0 && bDepth === 0 && sDepth === 0) {
          exprEnd = i;
          break;
        }
      }
      const chain = tail.slice(0, exprEnd);

      // 1. Check .select('...') literal columns on parent table
      const selectMatch = chain.match(/\.select\(\s*['"`]([^'"`$]+)['"`]/);
      if (selectMatch) {
        for (const token of splitTopLevelCommas(selectMatch[1])) {
          if (!token || token === '*' || token.includes('(')) continue;
          const colName = token.includes(':') ? token.split(':')[1].trim() : token.trim();
          if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(colName) && !cols.has(colName)) {
            errors.push(`${relPath}: .from('${table}').select(...) references missing column "${colName}"`);
          }
        }
      }

      // 2. Check filter & order columns
      const filterRe = /\.(?:eq|neq|gt|gte|lt|lte|is|in|ilike|like|order)\(\s*['"]([a-zA-Z0-9_]+)['"]/g;
      let fm;
      while ((fm = filterRe.exec(chain)) !== null) {
        const colName = fm[1];
        if (!cols.has(colName)) {
          errors.push(`${relPath}: .from('${table}') filter/order references missing column "${colName}"`);
        }
      }

      // 3. Check literal object keys in insert / update / upsert
      const mutRe = /\.(insert|update|upsert)\s*\(/g;
      let mm;
      while ((mm = mutRe.exec(chain)) !== null) {
        const callOpenIdx = mm.index + mm[0].length - 1;
        const callCloseIdx = findMatchingParen(chain, callOpenIdx);
        if (callCloseIdx === -1) continue;
        const argsBody = chain.slice(callOpenIdx + 1, callCloseIdx).trim();

        // Check object keys when argument is direct {...} or [{...}]
        let objStart = -1;
        if (argsBody.startsWith('{')) objStart = 0;
        else if (argsBody.startsWith('[{')) objStart = 1;
        if (objStart !== -1) {
          let depth = 0;
          let objEnd = -1;
          for (let i = objStart; i < argsBody.length; i++) {
            if (argsBody[i] === '{') depth++;
            else if (argsBody[i] === '}') {
              depth--;
              if (depth === 0) {
                objEnd = i;
                break;
              }
            }
          }
          if (objEnd !== -1) {
            const keys = extractTopLevelObjectKeys(argsBody.slice(objStart + 1, objEnd));
            for (const key of keys) {
              if (!cols.has(key)) {
                errors.push(`${relPath}: .from('${table}').${mm[1]}(...) writes missing column "${key}"`);
              }
            }
          }
        }

        if (mm[1] === 'upsert') {
          const conflictMatch = argsBody.match(/onConflict\s*:\s*['"]([^'"]+)['"]/);
          if (conflictMatch) {
            const targetCols = conflictMatch[1].split(',').map((s) => s.trim()).join(',');
            const tableUniques = uniqueSetsByTable.get(table);
            if (!tableUniques || !tableUniques.has(targetCols)) {
              errors.push(
                `${relPath}: .from('${table}').upsert(..., { onConflict: '${targetCols}' }) lacks matching UNIQUE index/PK in worker/schema.sql`,
              );
            }
          }
        }
      }
    }
  }

  assert.deepEqual(errors, [], `Schema drift found:\n${errors.join('\n')}`);
});

test('all worker raw INSERT/UPDATE/ON CONFLICT statements match worker/schema.sql columns and unique constraints', () => {
  const { columnsByEntity, uniqueSetsByTable } = loadSchemaSqliteMetadata();
  const workerFiles = listFilesRecursive(path.join(WORKER_ROOT, 'src'), ['.ts']);
  const errors = [];

  for (const file of workerFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const relPath = path.relative(REPO_ROOT, file);

    // Check literal INSERT INTO table (col1, col2, ...)
    const insertRe = /INSERT\s+(?:OR\s+(?:IGNORE|REPLACE)\s+)?INTO\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]+)\)/gi;
    let im;
    while ((im = insertRe.exec(content)) !== null) {
      const rawTable = im[1];
      const table = rawTable === 'organisations_new' ? 'organisations' : rawTable;
      const cols = columnsByEntity.get(table);
      if (!cols) {
        errors.push(`${relPath}: raw INSERT INTO unknown table "${rawTable}"`);
        continue;
      }
      if (im[2].includes('${')) continue;
      for (const rawCol of im[2].split(',')) {
        const col = rawCol.trim().replace(/^["'`]|["'`]$/g, '');
        if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(col) && !cols.has(col)) {
          errors.push(`${relPath}: raw INSERT INTO ${table} references missing column "${col}"`);
        }
      }
    }

    // Check literal ON CONFLICT(col1, col2) following INSERT INTO <table>
    const upsertRe = /INSERT\s+(?:OR\s+(?:IGNORE|REPLACE)\s+)?INTO\s+([a-zA-Z_][a-zA-Z0-9_]*)[\s\S]{0,600}?ON\s+CONFLICT\s*\(([^)]+)\)/gi;
    let um;
    while ((um = upsertRe.exec(content)) !== null) {
      const table = um[1];
      if (um[2].includes('${')) continue;
      const targetCols = um[2].split(',').map((s) => s.trim().replace(/^["'`]|["'`]$/g, '')).join(',');
      const tableUniques = uniqueSetsByTable.get(table);
      if (!tableUniques || !tableUniques.has(targetCols)) {
        errors.push(`${relPath}: ON CONFLICT(${targetCols}) on ${table} lacks UNIQUE constraint/PK in worker/schema.sql`);
      }
    }
  }

  assert.deepEqual(errors, [], `Worker raw SQL drift found:\n${errors.join('\n')}`);
});

test('runtime schemaSync upgrades a legacy festival_calendar table and dbRoutes round-trips chest_number_template, booleans, and numeric chest_number_category_range', async () => {
  resetSchemaSyncCache();
  const sqlite = new DatabaseSync(':memory:');

  // Legacy table intentionally missing chest_number_template, gender_mode, and team_leader_*_locked,
  // and storing legacy '{}' in chest_number_category_range.
  sqlite.exec(`
    CREATE TABLE festival_calendar (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      festival_year INTEGER NOT NULL,
      level TEXT NOT NULL,
      custom_name TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      general_category_enabled INTEGER NOT NULL DEFAULT 1,
      chest_number_category_range TEXT DEFAULT '{}',
      created_at TEXT DEFAULT (datetime('now'))
    );
    INSERT INTO festival_calendar (id, tenant_id, festival_year, level, custom_name, is_active, general_category_enabled, chest_number_category_range)
    VALUES ('fest-legacy-1', 'tenant-1', 2026, 'state', 'Legacy Fest', 1, 1, '{}');
  `);

  const db = createSqliteD1Adapter(sqlite);
  const authedApp = createAuthedDbApp();
  const makeRequest = (method, urlPath, body) =>
    authedApp.request(
      urlPath,
      {
        method,
        headers: { 'content-type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      { DB: db },
    );

  // 1. GET legacy row -> automatically adds missing columns & normalizes '{}' -> 100
  const getRes = await makeRequest('GET', '/festival_calendar?select=id,chest_number_template,chest_number_category_range,team_leader_on_stage_locked');
  assert.equal(getRes.status, 200);
  const getJson = await getRes.json();
  assert.equal(getJson.error, null);
  assert.equal(getJson.data.length, 1);
  assert.equal(getJson.data[0].chest_number_template, 'category');
  assert.equal(getJson.data[0].chest_number_category_range, 100);
  assert.equal(getJson.data[0].team_leader_on_stage_locked, false);

  // 2. POST new festival using chest_number_template & gender_mode (the exact failing scenario reported)
  const postRes = await makeRequest('POST', '/festival_calendar', {
    rows: {
      id: 'fest-new-1',
      tenant_id: 'tenant-1',
      festival_year: 2026,
      level: 'district',
      custom_name: 'District Kalolsavam',
      chest_number_template: 'continuous',
      gender_mode: 'boys_girls',
      chest_number_category_range: 1000,
      team_leader_on_stage_locked: true,
    },
    single: true,
  });
  assert.equal(postRes.status, 201);
  const postJson = await postRes.json();
  assert.equal(postJson.error, null);
  assert.equal(postJson.data.chest_number_template, 'continuous');
  assert.equal(postJson.data.gender_mode, 'boys_girls');
  assert.equal(postJson.data.chest_number_category_range, 1000);
  assert.equal(postJson.data.team_leader_on_stage_locked, true);

  // 3. PATCH chest_number_template & lock columns
  const patchRes = await makeRequest('PATCH', '/festival_calendar', {
    values: { chest_number_template: 'category', team_leader_substitution_locked: true },
    filters: [{ column: 'id', op: 'eq', value: 'fest-new-1' }],
    single: true,
  });
  assert.equal(patchRes.status, 200);
  const patchJson = await patchRes.json();
  assert.equal(patchJson.data.chest_number_template, 'category');
  assert.equal(patchJson.data.team_leader_substitution_locked, true);

  sqlite.close();
});

test('runtime schemaSync upgrades legacy leaderboard_settings, deduplicates festival_teams for ON CONFLICT upsert, and fills NOT NULL legacy defaults', async () => {
  resetSchemaSyncCache();
  const sqlite = new DatabaseSync(':memory:');

  sqlite.exec(`
    CREATE TABLE festival_calendar (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      festival_year INTEGER NOT NULL DEFAULT 2026,
      level TEXT NOT NULL DEFAULT 'campus',
      is_active INTEGER NOT NULL DEFAULT 1,
      chest_number_category_range TEXT DEFAULT '{}'
    );
    CREATE TABLE festival_leaderboard_settings (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      festival_id TEXT NOT NULL,
      updated_at TEXT
    );
    CREATE TABLE festival_teams (
      id TEXT PRIMARY KEY,
      festival_id TEXT NOT NULL,
      organisation_id TEXT NOT NULL,
      points_total INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO festival_teams (id, festival_id, organisation_id, points_total)
    VALUES ('ft-old', 'fest-1', 'org-1', 10), ('ft-newer', 'fest-1', 'org-1', 25);

    CREATE TABLE export_jobs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      job_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued'
    );
    CREATE TABLE scoring_criteria (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      scoring_rule_id TEXT NOT NULL,
      name TEXT NOT NULL,
      max_score REAL NOT NULL DEFAULT 25
    );
  `);

  const db = createSqliteD1Adapter(sqlite);
  const authedApp = createAuthedDbApp();
  const makeRequest = (method, urlPath, body) =>
    authedApp.request(
      urlPath,
      {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
      { DB: db },
    );

  // 1. Upsert festival_leaderboard_settings with 21 new fields + ON CONFLICT(tenant_id, festival_id)
  const fls1 = await makeRequest('POST', '/festival_leaderboard_settings', {
    rows: {
      tenant_id: 't1',
      festival_id: 'f1',
      is_public_visible: false,
      is_frozen: true,
      poster_top_count: 5,
      public_festival_name: 'Public Fest',
    },
    upsert: true,
    onConflict: 'tenant_id,festival_id',
    single: true,
  });
  assert.equal(fls1.status, 201);
  const fls1Json = await fls1.json();
  assert.equal(fls1Json.data.is_public_visible, false);
  assert.equal(fls1Json.data.is_frozen, true);
  assert.equal(fls1Json.data.poster_top_count, 5);

  const fls2 = await makeRequest('POST', '/festival_leaderboard_settings', {
    rows: {
      tenant_id: 't1',
      festival_id: 'f1',
      is_public_visible: true,
      poster_top_count: 10,
    },
    upsert: true,
    onConflict: 'tenant_id,festival_id',
    single: true,
  });
  assert.equal(fls2.status, 201);
  const fls2Json = await fls2.json();
  assert.equal(fls2Json.data.is_public_visible, true);
  assert.equal(fls2Json.data.poster_top_count, 10);
  const flsCount = sqlite.prepare('SELECT COUNT(*) AS cnt FROM festival_leaderboard_settings').get();
  assert.equal(Number(flsCount.cnt), 1);

  // 2. Upsert festival_teams safely removes pre-existing duplicates & updates unique key
  const ftRes = await makeRequest('POST', '/festival_teams', {
    rows: { festival_id: 'fest-1', organisation_id: 'org-1', points_total: 42 },
    upsert: true,
    onConflict: 'festival_id,organisation_id',
    single: true,
  });
  assert.equal(ftRes.status, 201);
  const ftJson = await ftRes.json();
  assert.equal(ftJson.data.points_total, 42);
  const ftCount = sqlite.prepare('SELECT COUNT(*) AS cnt FROM festival_teams').get();
  assert.equal(Number(ftCount.cnt), 1);

  // 3. export_jobs insert omitting NOT NULL job_type gets safe default
  const jobRes = await makeRequest('POST', '/export_jobs', {
    rows: { tenant_id: 't1', status: 'queued', progress: 0.25 },
    single: true,
  });
  assert.equal(jobRes.status, 201);
  const jobJson = await jobRes.json();
  assert.equal(jobJson.data.job_type, 'poster_export');
  assert.equal(jobJson.data.progress, 0.25);

  // 4. scoring_criteria insert using rule_id + marks succeeds against legacy NOT NULL schema
  const scRes = await makeRequest('POST', '/scoring_criteria', {
    rows: { rule_id: 'rule-1', name: 'Rhythm', marks: 30 },
    single: true,
  });
  assert.equal(scRes.status, 201);
  const scJson = await scRes.json();
  assert.equal(scJson.data.scoring_rule_id, 'rule-1');
  assert.equal(scJson.data.rule_id, 'rule-1');
  assert.equal(scJson.data.max_score, 30);
  assert.equal(scJson.data.marks, 30);

  // 5. retry-on-missing-schema recovery when cache is stale
  assert.equal(isMissingSchemaFeatureError(new Error('D1_ERROR: table festival_calendar has no column named chest_number_template: SQLITE_ERROR')), true);
  assert.equal(isMissingSchemaFeatureError(new Error('no such column: gender_mode')), true);
  assert.equal(isMissingSchemaFeatureError(new Error('ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint')), true);
  assert.equal(isMissingSchemaFeatureError(new Error('UNIQUE constraint failed: festival_teams.id')), false);

  // Check hydrateRow directly on legacy string '{}' and numeric '1000'
  assert.equal(hydrateRow({ chest_number_category_range: '{}' }).chest_number_category_range, 100);
  assert.equal(hydrateRow({ chest_number_category_range: '1000' }).chest_number_category_range, 1000);

  // Verify force=true bypasses cache
  sqlite.exec(`ALTER TABLE festival_calendar ADD COLUMN dummy_check TEXT`);
  await ensureTableSchema(db, 'festival_calendar', true);
  const colsAfter = sqlite.prepare(`PRAGMA table_info('festival_calendar')`).all().map((c) => c.name);
  assert.ok(colsAfter.includes('chest_number_template'));
  assert.ok(colsAfter.includes('gender_mode'));

  sqlite.close();
});

test('all worker raw SELECT/UPDATE/DELETE SQL statements prepare cleanly against worker/schema.sql with zero missing columns', () => {
  const schemaSql = fs.readFileSync(path.join(WORKER_ROOT, 'schema.sql'), 'utf8');
  const db = new DatabaseSync(':memory:');
  db.exec(schemaSql);
  db.exec(`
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
  `);

  const workerFiles = listFilesRecursive(path.join(WORKER_ROOT, 'src'), ['.ts']);
  const errors = [];

  for (const file of workerFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const relPath = path.relative(REPO_ROOT, file);
    const re = /\.prepare\(\s*`([^`]+)`\s*\)/g;
    let m;
    while ((m = re.exec(content)) !== null) {
      const sql = m[1].trim();
      if (sql.includes('${')) continue;
      if (!/^(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i.test(sql)) continue;
      if (/\borganisations_new\b/i.test(sql)) continue;
      const line = content.slice(0, m.index).split('\n').length;
      try {
        db.prepare(sql);
      } catch (err) {
        errors.push(`${relPath}:${line}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  db.close();
  assert.deepEqual(errors, [], `Invalid raw SQL queries found in worker/src:\n${errors.join('\n')}`);
});

test('RPCs auto-sync legacy system_events.event_metadata for admin_program_cards_page and handle appeals + QR verify cleanly', async () => {
  resetSchemaSyncCache();
  const sqlite = new DatabaseSync(':memory:');
  const schemaSql = fs.readFileSync(path.join(WORKER_ROOT, 'schema.sql'), 'utf8');
  sqlite.exec(schemaSql);

  sqlite.exec(`
    DROP TABLE system_events;
    CREATE TABLE system_events (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      event_type TEXT NOT NULL,
      severity TEXT DEFAULT 'info',
      message TEXT,
      payload TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);

  sqlite.exec(`
    INSERT INTO tenants (id, name, org_type) VALUES ('t-prog', 'Program Test Tenant', 'campus');
    INSERT INTO festival_calendar (id, tenant_id, festival_year, level, custom_name, is_active)
    VALUES ('f-prog', 't-prog', 2026, 'campus', 'Kalolsavam 2026', 1);
    INSERT INTO organisations (id, tenant_id, name, org_type)
    VALUES ('org-1', 't-prog', 'Alpha House', 'unit');
    INSERT INTO users (id, email, username, password_hash, salt, role)
    VALUES ('tl-user-1', 'tl-user-1@test.local', 'tl-user-1', 'hash', 'salt', 'team_leader');
    INSERT INTO festival_teams (id, parent_tenant_id, festival_id, organisation_id, is_active)
    VALUES ('ft-1', 't-prog', 'f-prog', 'org-1', 1);
    INSERT INTO team_leader_assignments (id, festival_team_id, user_id, status)
    VALUES ('tla-1', 'ft-1', 'tl-user-1', 'active');
    INSERT INTO items (id, tenant_id, festival_id, item_code, item_name_ml, item_name_en, item_type, participation_type, category_codes, is_active)
    VALUES ('item-1', 't-prog', 'f-prog', '101', 'മാപ്പിളപ്പാട്ട്', 'Mappilappattu', 'stage', 'individual', '["HS"]', 1);
    INSERT INTO participants (id, tenant_id, festival_id, organisation_id, org_name, name, chest_number, category_code)
    VALUES ('part-1', 't-prog', 'f-prog', 'org-1', 'Alpha House', 'Ameen', '101', 'HS');
    INSERT INTO registrations (id, tenant_id, festival_id, item_id, participant_id, organisation_id, status, entry_chest_number)
    VALUES ('reg-1', 't-prog', 'f-prog', 'item-1', 'part-1', 'org-1', 'approved', '101');
    INSERT INTO results (id, tenant_id, festival_id, item_id, registration_id, total_score, rank, grade, points_awarded, published, public_visible, published_at)
    VALUES ('res-1', 't-prog', 'f-prog', 'item-1', 'reg-1', 92, 1, 'A', 10, 1, 1, '2026-02-01T10:00:00Z');
  `);

  const db = createSqliteD1Adapter(sqlite);
  let activeRole = 'admin';
  let activeUserId = 'admin-1';

  const app = new Hono();
  app.use('*', async (c, next) => {
    c.set('user', {
      id: activeUserId,
      email: `${activeUserId}@test.local`,
      tenant_id: 't-prog',
      role: activeRole,
      is_superadmin: false,
    });
    await next();
  });
  app.route('/rpc', rpcRoutes);

  const callRpc = async (fn, params) => {
    const res = await app.request(
      `/rpc/${fn}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ params }),
      },
      { DB: db },
    );
    return { status: res.status, json: await res.json() };
  };

  const cards1 = await callRpc('admin_program_cards_page', {
    p_tenant_id: 't-prog',
    p_festival_id: 'f-prog',
    p_page: 1,
  });
  assert.equal(cards1.status, 200, JSON.stringify(cards1.json));
  assert.equal(cards1.json.error, null);
  assert.equal(cards1.json.data.cards.length, 1);
  assert.equal(cards1.json.data.cards[0].is_complete, true);

  const toggleRes = await callRpc('set_program_intake_status', {
    p_festival_id: 'f-prog',
    p_item_id: 'item-1',
    p_category_code: 'HS',
    p_entry_kind: 'participant',
    p_is_complete: false,
  });
  assert.equal(toggleRes.status, 200, JSON.stringify(toggleRes.json));
  assert.equal(toggleRes.json.data.is_complete, false);

  const cards2 = await callRpc('admin_program_cards_page', {
    p_tenant_id: 't-prog',
    p_festival_id: 'f-prog',
    p_page: 1,
  });
  assert.equal(cards2.status, 200);
  assert.equal(cards2.json.data.cards[0].is_complete, false);

  activeRole = 'team_leader';
  activeUserId = 'tl-user-1';
  const appealCreate = await callRpc('submit_festival_appeal', {
    p_tenant_id: 't-prog',
    p_festival_id: 'f-prog',
    p_item_id: 'item-1',
    p_item_name: 'Mappilappattu',
    p_reason: 'Audio mic failed during the opening stanza.',
  });
  assert.equal(appealCreate.status, 200, JSON.stringify(appealCreate.json));
  assert.equal(appealCreate.json.data.organisation_id, 'org-1');
  assert.equal(appealCreate.json.data.organisation_name, 'Alpha House');

  const appealList = await callRpc('list_festival_appeals', {
    p_tenant_id: 't-prog',
    p_festival_id: 'f-prog',
  });
  assert.equal(appealList.status, 200, JSON.stringify(appealList.json));
  assert.equal(appealList.json.data.length, 1);

  const certVerify = await callRpc('verify_credential_qr', {
    p_type: 'certificate',
    p_id: 'res-1',
  });
  assert.equal(certVerify.status, 200, JSON.stringify(certVerify.json));
  assert.equal(certVerify.json.data.verified, true);
  assert.equal(certVerify.json.data.festival_name, 'Kalolsavam 2026');

  const idVerify = await callRpc('verify_credential_qr', {
    p_type: 'id_card',
    p_id: 'part-1',
  });
  assert.equal(idVerify.status, 200, JSON.stringify(idVerify.json));
  assert.equal(idVerify.json.data.verified, true);
  assert.equal(idVerify.json.data.festival_name, 'Kalolsavam 2026');

  sqlite.close();
});
