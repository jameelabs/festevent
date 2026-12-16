import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseGoogleSheetUrl,
  buildCanonicalGoogleSheetCsvUrl,
  isAllowedGoogleRedirectHost,
  fetchGoogleSheetCsv,
} from '../src/utils/googleSheets.ts';
import {
  doesTenantConfirmNameMatch,
  buildPermanentDeleteTenantStatements,
} from '../src/utils/tenantLifecycle.ts';

test('parseGoogleSheetUrl parses standard Google Sheets links with or without gid', () => {
  const withHash = parseGoogleSheetUrl(
    'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=123456',
  );
  assert.deepEqual(withHash, {
    spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
    gid: '123456',
  });

  const withQuery = parseGoogleSheetUrl(
    'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit?usp=sharing&gid=77',
  );
  assert.deepEqual(withQuery, {
    spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
    gid: '77',
  });

  const canonical = buildCanonicalGoogleSheetCsvUrl(withQuery.spreadsheetId, withQuery.gid);
  assert.equal(
    canonical,
    'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/export?format=csv&gid=77',
  );
});

test('parseGoogleSheetUrl rejects non-Google, HTTP, and SSRF URLs', () => {
  assert.equal(parseGoogleSheetUrl('http://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit'), null);
  assert.equal(parseGoogleSheetUrl('https://evil.example.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit'), null);
  assert.equal(parseGoogleSheetUrl('http://127.0.0.1:8787/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'), null);
  assert.equal(parseGoogleSheetUrl('https://docs.google.com/document/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit'), null);
});

test('isAllowedGoogleRedirectHost restricts redirects strictly to Google hosts', () => {
  assert.equal(isAllowedGoogleRedirectHost('docs.google.com'), true);
  assert.equal(isAllowedGoogleRedirectHost('doc-0c-4s-sheets.googleusercontent.com'), true);
  assert.equal(isAllowedGoogleRedirectHost('evil.example.com'), false);
  assert.equal(isAllowedGoogleRedirectHost('169.254.169.254'), false);
});

test('fetchGoogleSheetCsv loads valid CSV and blocks private/HTML responses or disallowed redirects', async () => {
  const validUrl = 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0';

  const okRes = await fetchGoogleSheetCsv(validUrl, async () => {
    return new Response('name,category_code\nAmina,SEN\n', {
      status: 200,
      headers: { 'content-type': 'text/csv; charset=utf-8' },
    });
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.match(okRes.csv, /Amina,SEN/);
  }

  const htmlRes = await fetchGoogleSheetCsv(validUrl, async () => {
    return new Response('<!DOCTYPE html><html><body>Sign in</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  });
  assert.equal(htmlRes.ok, false);
  if (!htmlRes.ok) {
    assert.equal(htmlRes.error, 'SHEET_NOT_PUBLIC');
  }

  const evilRedirect = await fetchGoogleSheetCsv(validUrl, async () => {
    return new Response(null, {
      status: 302,
      headers: { location: 'https://evil.example.com/steal' },
    });
  });
  assert.equal(evilRedirect.ok, false);
  if (!evilRedirect.ok) {
    assert.equal(evilRedirect.error, 'DISALLOWED_REDIRECT');
  }
});

test('doesTenantConfirmNameMatch validates exact trimmed tenant name case-insensitively', () => {
  assert.equal(doesTenantConfirmNameMatch('Malabar Arts Fest', 'malabar arts fest'), true);
  assert.equal(doesTenantConfirmNameMatch('Malabar Arts Fest', '  Malabar Arts Fest  '), true);
  assert.equal(doesTenantConfirmNameMatch('Malabar Arts Fest', 'Malabar Arts'), false);
  assert.equal(doesTenantConfirmNameMatch('', ''), false);
});

test('buildPermanentDeleteTenantStatements detaches superadmins and deletes tenant data cleanly', () => {
  const sqlLog = [];
  const fakeDb = {
    prepare(sql) {
      return {
        bind(...args) {
          return { sql, args };
        },
      };
    },
  };

  const statements = buildPermanentDeleteTenantStatements(fakeDb, {
    tenantId: 'tenant-123',
    tenantName: 'Campus Fest 2026',
    actorUserId: 'super-1',
    auditLogId: 'audit-1',
    now: '2026-12-16T00:00:00.000Z',
  });

  for (const stmt of statements) {
    sqlLog.push(stmt.sql);
  }

  assert.ok(sqlLog.some((s) => s.includes('UPDATE profiles SET tenant_id = NULL') && s.includes('is_superadmin = 1')));
  assert.ok(sqlLog.some((s) => s.includes('DELETE FROM users WHERE id IN (SELECT id FROM profiles WHERE tenant_id = ? AND is_superadmin = 0)')));
  assert.ok(sqlLog.some((s) => s.includes('DELETE FROM tenants WHERE id = ?')));
  assert.ok(sqlLog.some((s) => s.includes("INSERT INTO tenant_audit_logs")));
});
