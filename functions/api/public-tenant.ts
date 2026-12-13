type Environment = {
  FESTEVENT_API_URL?: string;
  EXPO_PUBLIC_API_URL?: string;
};

type PagesContext = {
  request: Request;
  env: Environment;
};

const DEFAULT_API_BASE = 'https://festevent-api.rahawebcompany.workers.dev';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function onRequestGet({ request, env }: PagesContext): Promise<Response> {
  const url = new URL(request.url);
  const apiBase = (env.FESTEVENT_API_URL || env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
  const qs = new URLSearchParams();

  for (const key of ['slug', 'subdomain', 'tenantId', 'tenant_id', 'festivalId', 'festival_id', 'host']) {
    const val = url.searchParams.get(key);
    if (val) qs.set(key, val);
  }
  if (!qs.has('host')) {
    const fwdHost = request.headers.get('X-Forwarded-Host') || request.headers.get('Host') || url.hostname;
    if (fwdHost) qs.set('host', fwdHost);
  }

  try {
    const res = await fetch(`${apiBase}/api/public/tenant-site?${qs.toString()}`, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json' },
    });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Public tenant site proxy failed', error);
    return json({ ok: false, error: 'Tenant festival service is temporarily unavailable' }, 503);
  }
}
