type Environment = {
  ASSETS: {
    fetch: (input: RequestInfo | URL) => Promise<Response>;
  };
  BASE_DOMAIN?: string;
};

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

function extractSubdomain(request: Request, url: URL, baseDomain?: string): string | null {
  const paramSlug = url.searchParams.get('subdomain') || url.searchParams.get('tenant');
  if (paramSlug && /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/i.test(paramSlug.trim())) {
    const clean = paramSlug.trim().toLowerCase();
    return RESERVED_SUBDOMAINS.has(clean) ? null : clean;
  }

  const rawHost = request.headers.get('X-Forwarded-Host') || request.headers.get('Host') || url.hostname;
  const host = String(rawHost || '').split(':')[0].trim().toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return null;
  if (host === 'festevent.pages.dev') return null;
  if (/^[0-9a-f]{8}\.festevent\.pages\.dev$/.test(host)) return null;
  if (host === 'main.festevent.pages.dev') return null;

  const cleanBase = (baseDomain || 'festevent.com').trim().toLowerCase().replace(/^\.+/, '');
  if (cleanBase && host === cleanBase) return null;
  if (cleanBase && host.endsWith(`.${cleanBase}`)) {
    const sub = host.slice(0, -1 * (cleanBase.length + 1)).split('.')[0];
    return sub && !RESERVED_SUBDOMAINS.has(sub) ? sub : null;
  }
  if (host.endsWith('.festevent.pages.dev')) {
    const sub = host.slice(0, -'.festevent.pages.dev'.length).split('.')[0];
    return sub && !RESERVED_SUBDOMAINS.has(sub) ? sub : null;
  }

  const parts = host.split('.').filter(Boolean);
  if (parts.length >= 3) {
    const sub = parts[0];
    return sub && !RESERVED_SUBDOMAINS.has(sub) ? sub : null;
  }
  return null;
}

function escapeAttr(value: string): string {
  return value.replace(/[&"<>]/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '"' ? '&quot;' : ch === '<' ? '&lt;' : '&gt;',
  );
}

export const onRequestGet: PagesFunction<Environment> = async ({ request, env }) => {
  const url = new URL(request.url);
  const subdomain = extractSubdomain(request, url, env.BASE_DOMAIN);

  if (subdomain) {
    const tplUrl = new URL('/tenant-template.html', request.url);
    const assetResponse = await env.ASSETS.fetch(tplUrl);
    const html = await assetResponse.text();
    const metaTag = `<meta name="festevent-tenant-slug" content="${escapeAttr(subdomain)}" />`;
    const injected = html.includes('</head>') ? html.replace('</head>', `  ${metaTag}\n  </head>`) : `${metaTag}\n${html}`;
    const headers = new Headers(assetResponse.headers);
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    return new Response(injected, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  }

  const exploreUrl = new URL('/explore.html', request.url);
  const assetResponse = await env.ASSETS.fetch(exploreUrl);
  const headers = new Headers(assetResponse.headers);
  headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  return new Response(assetResponse.body, {
    status: assetResponse.status,
    statusText: assetResponse.statusText,
    headers,
  });
};
