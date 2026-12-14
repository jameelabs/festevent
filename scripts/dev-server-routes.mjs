import path from 'node:path';

export const DEFAULT_API_BASE = 'https://festevent-api.rahawebcompany.workers.dev';

export function isLocalWorkerUrl(urlString) {
  try {
    const parsed = new URL(String(urlString || ''));
    return (
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      (parsed.port === '8787' || parsed.port === '')
    );
  } catch {
    return false;
  }
}

export function resolveEffectiveApiBase(configured, fallback = DEFAULT_API_BASE) {
  const clean = String(configured || '').trim().replace(/\/+$/, '');
  if (!clean) return fallback;
  return clean;
}

export function rewriteMetroDevHtml(html) {
  return String(html || '').replace(
    /(src="\/node_modules\/expo-router\/entry\.bundle\?[^"]*)/g,
    (match) => {
      let next = match.replace(/&(?:amp;)?transform\.reactCompiler=true/g, '');
      if (!next.includes('transform.asyncRoutes=')) {
        next += '&transform.asyncRoutes=true';
      }
      return next;
    },
  );
}

export const CLEAN_HTML_PAGES = new Set([
  '/explore',
  '/festevent',
  '/campus',
  '/results',
  '/standings',
  '/individual',
  '/schedules',
  '/news',
  '/media',
  '/brochure',
]);

const RESERVED_SUBDOMAINS = new Set([
  'www',
  'api',
  'app',
  'admin',
  'portal',
  'cdn',
  'static',
  'main',
  'festevent',
]);

const VALID_TENANT_TABS = new Set(['standings', 'results', 'schedules', 'schedule', 'media']);

export function escapeHtmlAttr(value) {
  return String(value ?? '').replace(/[&"<>]/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '"' ? '&quot;' : ch === '<' ? '&lt;' : '&gt;',
  );
}

export function parseRedirects(content) {
  const redirects = new Map();
  for (const rawLine of String(content || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const [source, destination, statusRaw] = parts;
    const status = Number.parseInt(statusRaw || '302', 10);
    redirects.set(source, {
      destination,
      status: Number.isFinite(status) ? status : 302,
    });
  }
  return redirects;
}

export function extractRequestedSubdomain(url) {
  const paramSlug = url.searchParams.get('subdomain') || url.searchParams.get('tenant');
  if (paramSlug && /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/i.test(paramSlug.trim())) {
    const clean = paramSlug.trim().toLowerCase();
    return RESERVED_SUBDOMAINS.has(clean) ? null : clean;
  }
  return null;
}

export function injectTenantMeta(html, { slug, tab }) {
  const tags = [];
  if (slug) {
    tags.push(`<meta name="festevent-tenant-slug" content="${escapeHtmlAttr(slug)}" />`);
  }
  if (tab) {
    tags.push(`<meta name="festevent-tenant-tab" content="${escapeHtmlAttr(tab)}" />`);
  }
  if (tags.length === 0) return html;
  const block = tags.join('\n    ');
  return html.includes('</head>') ? html.replace('</head>', `    ${block}\n  </head>`) : `${block}\n${html}`;
}

export function resolveStaticHtmlTarget(url) {
  const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

  if (pathname === '/') {
    const subdomain = extractRequestedSubdomain(url);
    if (subdomain) {
      return {
        file: 'tenant-template.html',
        tenantMeta: { slug: subdomain },
      };
    }
    return { file: 'explore.html', tenantMeta: null };
  }

  if (pathname === '/t' || pathname.startsWith('/t/')) {
    const segments = pathname.replace(/^\/t\/?/, '').split('/').filter(Boolean);
    const slug = String(segments[0] || '').trim().toLowerCase();
    if (!slug) {
      return { redirect: '/', status: 302 };
    }
    const rawTab = String(segments[1] || 'standings').trim().toLowerCase();
    const tab = VALID_TENANT_TABS.has(rawTab) ? (rawTab === 'schedule' ? 'schedules' : rawTab) : 'standings';
    return {
      file: 'tenant-template.html',
      tenantMeta: { slug, tab },
    };
  }

  if (CLEAN_HTML_PAGES.has(pathname)) {
    return {
      file: `${pathname.slice(1)}.html`,
      tenantMeta: null,
    };
  }

  return null;
}

export function safeFilePath(baseDir, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const normalized = path.posix.normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, '');
  const relative = normalized.replace(/^\/+/, '');
  if (!relative) return null;
  const resolvedBase = path.resolve(baseDir);
  const fullPath = path.resolve(resolvedBase, relative);
  if (fullPath !== resolvedBase && !fullPath.startsWith(`${resolvedBase}${path.sep}`)) {
    return null;
  }
  return fullPath;
}

const cleanLabel = (value, fallback) => {
  const cleaned = String(value || fallback).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return Array.from(cleaned || fallback).slice(0, 80).join('');
};

const shortLabel = (value) => {
  const chars = Array.from(value);
  if (chars.length <= 12) return value;
  return `${chars.slice(0, 11).join('').trimEnd()}…`;
};

export function buildPortalManifest(url) {
  const portal = url.searchParams.get('portal');
  if (portal !== 'team' && portal !== 'stage' && portal !== 'candidate') return null;

  const fallbackName =
    portal === 'team' ? 'Team Portal' : portal === 'stage' ? 'Stage Management' : 'Candidate Profile';
  const name = cleanLabel(url.searchParams.get('name'), fallbackName);
  const identity = cleanLabel(url.searchParams.get('identity'), portal);
  const appId = `/${portal}/${encodeURIComponent(identity)}`;

  const startUrl = (() => {
    if (portal === 'team') {
      return new URL('/team/login?installedPortal=team-leader', url.origin).toString();
    }
    if (portal === 'stage') {
      return new URL(`/stage-management/venue/${encodeURIComponent(identity)}`, url.origin).toString();
    }
    const candidateUrl = new URL(`/candidate/${encodeURIComponent(identity)}`, url.origin);
    candidateUrl.searchParams.set('installedPortal', 'candidate');
    const tenantId = url.searchParams.get('tenant_id');
    const festivalId = url.searchParams.get('festival_id');
    if (tenantId) candidateUrl.searchParams.set('tenant_id', tenantId);
    if (festivalId) candidateUrl.searchParams.set('festival_id', festivalId);
    return candidateUrl.toString();
  })();

  const scopePath =
    portal === 'team' ? '/team/' : portal === 'stage' ? '/stage-management/' : '/candidate/';
  const icon = (assetPath) => new URL(assetPath, url.origin).toString();

  return {
    id: appId,
    name,
    short_name: shortLabel(name),
    start_url: startUrl,
    scope: `${url.origin}${scopePath}`,
    display: 'standalone',
    ...(portal === 'team' ? { display_override: ['fullscreen', 'standalone'], orientation: 'any' } : {}),
    background_color: portal === 'team' ? '#1D1B19' : portal === 'candidate' ? '#FAFBFD' : '#ffffff',
    theme_color: portal === 'team' ? '#1D1B19' : portal === 'candidate' ? '#FAFBFD' : '#ffffff',
    icons: [
      { src: icon('/brand/festevent-icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: icon('/brand/festevent-icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: icon('/brand/festevent-maskable-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

export function resolvePublicApiProxy(url, headers = {}, apiBase = DEFAULT_API_BASE) {
  const base = String(apiBase || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
  const pathname = url.pathname.replace(/\/+$/, '');
  const hostHeader = headers['x-forwarded-host'] || headers.host || url.hostname || '';

  const buildStandardQs = () => {
    const qs = new URLSearchParams();
    const tenantId = url.searchParams.get('tenant_id') || url.searchParams.get('tenantId') || '';
    const festivalId = url.searchParams.get('festival_id') || url.searchParams.get('festivalId') || '';
    const slug = url.searchParams.get('slug') || url.searchParams.get('subdomain') || '';
    const host = url.searchParams.get('host') || hostHeader;
    if (tenantId) qs.set('tenantId', tenantId);
    if (festivalId) qs.set('festivalId', festivalId);
    if (slug) qs.set('slug', slug);
    if (host) qs.set('host', host);
    return { qs, tenantId, festivalId };
  };

  if (pathname === '/api/public-tenants') {
    return { kind: 'passthrough', targetUrl: `${base}/api/public/tenants` };
  }

  if (pathname === '/api/public-tenant') {
    const qs = new URLSearchParams();
    for (const key of ['slug', 'subdomain', 'tenantId', 'tenant_id', 'festivalId', 'festival_id', 'host']) {
      const val = url.searchParams.get(key);
      if (val) qs.set(key, val);
    }
    if (!qs.has('host') && hostHeader) qs.set('host', hostHeader);
    return { kind: 'passthrough', targetUrl: `${base}/api/public/tenant-site?${qs.toString()}` };
  }

  if (pathname === '/api/public-snapshot') {
    const { qs } = buildStandardQs();
    return { kind: 'snapshot', targetUrl: `${base}/api/public/snapshot?${qs.toString()}` };
  }

  if (pathname === '/api/public-version') {
    const { qs, tenantId } = buildStandardQs();
    return { kind: 'version', tenantId, targetUrl: `${base}/api/public/version?${qs.toString()}` };
  }

  if (pathname === '/api/public-media') {
    const { qs, tenantId, festivalId } = buildStandardQs();
    return { kind: 'media', tenantId, festivalId, targetUrl: `${base}/api/public/media?${qs.toString()}` };
  }

  if (pathname === '/api/campus-category-standings') {
    const { qs, tenantId, festivalId } = buildStandardQs();
    return {
      kind: 'campus-standings',
      tenantId,
      festivalId,
      targetUrl: `${base}/api/public/campus-category-standings?${qs.toString()}`,
    };
  }

  return null;
}
