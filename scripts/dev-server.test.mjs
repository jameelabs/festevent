import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  buildOfflinePublicFallback,
  buildPortalManifest,
  injectTenantMeta,
  isLocalWorkerUrl,
  parseRedirects,
  resolvePublicApiProxy,
  resolveStaticHtmlTarget,
  rewriteMetroDevHtml,
  safeFilePath,
} from './dev-server-routes.mjs';

test('parseRedirects reads clean 302 rules and ignores blanks/comments', () => {
  const map = parseRedirects(`
    # comment
    /fest /festevent 302
    /gallery /media 302
  `);
  assert.deepEqual(map.get('/fest'), { destination: '/festevent', status: 302 });
  assert.deepEqual(map.get('/gallery'), { destination: '/media', status: 302 });
  assert.equal(map.size, 2);
});

test('resolveStaticHtmlTarget resolves root, tenant query, /:slug/:tab, /t/:slug/:tab, and clean pages', () => {
  assert.deepEqual(resolveStaticHtmlTarget(new URL('http://localhost:3000/')), {
    file: 'explore.html',
    tenantMeta: null,
  });

  assert.deepEqual(resolveStaticHtmlTarget(new URL('http://localhost:3000/?tenant=campus-2026')), {
    file: 'tenant-template.html',
    tenantMeta: { slug: 'campus-2026' },
  });

  assert.deepEqual(resolveStaticHtmlTarget(new URL('http://localhost:3000/festevent-2026')), {
    file: 'tenant-template.html',
    tenantMeta: { slug: 'festevent-2026', tab: 'standings' },
  });

  assert.deepEqual(resolveStaticHtmlTarget(new URL('http://localhost:3000/festevent-2026/results')), {
    file: 'tenant-template.html',
    tenantMeta: { slug: 'festevent-2026', tab: 'results' },
  });

  assert.deepEqual(resolveStaticHtmlTarget(new URL('http://localhost:3000/festevent-2026/schedule')), {
    file: 'tenant-template.html',
    tenantMeta: { slug: 'festevent-2026', tab: 'schedules' },
  });

  assert.deepEqual(resolveStaticHtmlTarget(new URL('http://localhost:3000/t/festevent-2026/results')), {
    file: 'tenant-template.html',
    tenantMeta: { slug: 'festevent-2026', tab: 'results' },
  });

  assert.deepEqual(resolveStaticHtmlTarget(new URL('http://localhost:3000/t/festevent-2026/schedule')), {
    file: 'tenant-template.html',
    tenantMeta: { slug: 'festevent-2026', tab: 'schedules' },
  });

  assert.deepEqual(resolveStaticHtmlTarget(new URL('http://localhost:3000/standings')), {
    file: 'standings.html',
    tenantMeta: null,
  });

  assert.equal(resolveStaticHtmlTarget(new URL('http://localhost:3000/login')), null);
  assert.equal(resolveStaticHtmlTarget(new URL('http://localhost:3000/admin')), null);
  assert.equal(resolveStaticHtmlTarget(new URL('http://localhost:3000/team/login')), null);
  assert.equal(resolveStaticHtmlTarget(new URL('http://localhost:3000/leaderboard')), null);
  assert.equal(resolveStaticHtmlTarget(new URL('http://localhost:3000/verify')), null);
  assert.equal(resolveStaticHtmlTarget(new URL('http://localhost:3000/candidate-search')), null);
  assert.equal(resolveStaticHtmlTarget(new URL('http://localhost:3000/festevent-2026/unknown')), null);
});

test('injectTenantMeta escapes attribute values and injects before </head>', () => {
  const html = '<html><head><title>Test</title></head><body></body></html>';
  const out = injectTenantMeta(html, { slug: 'demo"2026', tab: 'results' });
  assert.match(out, /content="demo&quot;2026"/);
  assert.match(out, /name="festevent-tenant-tab" content="results"/);
  assert.ok(out.indexOf('festevent-tenant-slug') < out.indexOf('</head>'));
});

test('buildPortalManifest returns valid manifests and rejects unknown portals', () => {
  const team = buildPortalManifest(new URL('http://localhost:3000/portal-manifest?portal=team&name=Alpha'));
  assert.equal(team.name, 'Alpha');
  assert.equal(team.scope, 'http://localhost:3000/team/');
  assert.equal(buildPortalManifest(new URL('http://localhost:3000/portal-manifest?portal=other')), null);
});

test('resolvePublicApiProxy maps Cloudflare Pages /api/public-* endpoints to Worker routes', () => {
  const tenants = resolvePublicApiProxy(new URL('http://localhost:3000/api/public-tenants'));
  assert.equal(tenants.targetUrl, 'https://api.jameelabs.com/api/public/tenants');

  const snapshot = resolvePublicApiProxy(
    new URL('http://localhost:3000/api/public-snapshot?slug=festevent-2026'),
    { host: 'localhost:3000' },
  );
  assert.equal(snapshot.kind, 'snapshot');
  assert.match(snapshot.targetUrl, /\/api\/public\/snapshot\?.*slug=festevent-2026/);
});

test('safeFilePath blocks path traversal outside base directory', () => {
  const base = path.resolve('/tmp/fake-public');
  assert.equal(safeFilePath(base, '/../../etc/passwd'), path.join(base, 'etc/passwd'));
  assert.equal(safeFilePath(base, '/brand/favicon.png'), path.join(base, 'brand/favicon.png'));
  assert.equal(safeFilePath(base, '/%E0%A4%A'), null);
});

test('isLocalWorkerUrl detects loopback Wrangler URLs and preserves remote Worker URLs', () => {
  assert.equal(isLocalWorkerUrl('http://127.0.0.1:8787'), true);
  assert.equal(isLocalWorkerUrl('http://localhost:8787'), true);
  assert.equal(isLocalWorkerUrl('https://api.jameelabs.com'), false);
});

test('rewriteMetroDevHtml enables asyncRoutes and disables reactCompiler in dev bundle URL', () => {
  const html =
    '<script src="/node_modules/expo-router/entry.bundle?platform=web&dev=true&hot=false&lazy=true&transform.routerRoot=src%2Fapp&transform.reactCompiler=true" defer></script>';
  const out = rewriteMetroDevHtml(html);
  assert.match(out, /transform\.asyncRoutes=true/);
  assert.doesNotMatch(out, /transform\.reactCompiler=true/);
});

test('buildOfflinePublicFallback returns clean schema-valid payloads when upstream API is unreachable', () => {
  const tenantsUrl = new URL('http://localhost:3000/api/public-tenants');
  const tenantsFallback = buildOfflinePublicFallback(resolvePublicApiProxy(tenantsUrl), tenantsUrl);
  assert.equal(tenantsFallback.ok, true);
  assert.deepEqual(tenantsFallback.tenants, []);
  assert.equal(tenantsFallback.offlineFallback, true);

  const tenantUrl = new URL('http://localhost:3000/api/public-tenant?slug=campus-2026');
  const tenantFallback = buildOfflinePublicFallback(resolvePublicApiProxy(tenantUrl), tenantUrl);
  assert.equal(tenantFallback.ok, true);
  assert.equal(tenantFallback.tenant.subdomain, 'campus-2026');
  assert.ok(Array.isArray(tenantFallback.leaderboard));

  const standingsUrl = new URL('http://localhost:3000/api/campus-category-standings?tenant_id=t1&festival_id=f1');
  const standingsFallback = buildOfflinePublicFallback(resolvePublicApiProxy(standingsUrl), standingsUrl);
  assert.equal(standingsFallback.tenant_id, 't1');
  assert.deepEqual(standingsFallback.rows, []);
});
