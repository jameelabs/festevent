type Environment = {
  FESTEVENT_API_URL?: string;
  EXPO_PUBLIC_API_URL?: string;
};

type PagesContext = {
  request: Request;
  env: Environment;
};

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

const DEFAULT_API_BASE = 'https://festevent-api.rahawebcompany.workers.dev';

export async function onRequestGet({ request, env }: PagesContext): Promise<Response> {
  const requestUrl = new URL(request.url);
  const tenantId = requestUrl.searchParams.get('tenant_id') || requestUrl.searchParams.get('tenantId') || '';
  const festivalId = requestUrl.searchParams.get('festival_id') || requestUrl.searchParams.get('festivalId') || '';
  const slug = requestUrl.searchParams.get('slug') || requestUrl.searchParams.get('subdomain') || '';
  const host = requestUrl.searchParams.get('host') || request.headers.get('X-Forwarded-Host') || request.headers.get('Host') || '';
  const apiBase = (env.FESTEVENT_API_URL || env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).trim().replace(/\/+$/, '');

  if (!apiBase) {
    return json({ tenant_id: tenantId, festival_id: festivalId, enabled: true, items: [], generated_at: new Date().toISOString() }, 200);
  }

  try {
    const qs = new URLSearchParams();
    if (tenantId) qs.set('tenantId', tenantId);
    if (festivalId) qs.set('festivalId', festivalId);
    if (slug) qs.set('slug', slug);
    if (host) qs.set('host', host);
    const res = await fetch(`${apiBase}/api/public/media?${qs.toString()}`, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return json({ error: 'Public media is temporarily unavailable' }, res.status);
    }
    const data = (await res.json()) as { items?: unknown[] };
    return json({
      tenant_id: tenantId,
      festival_id: festivalId,
      enabled: true,
      generated_at: new Date().toISOString(),
      items: Array.isArray(data.items) ? data.items : [],
    });
  } catch (error) {
    console.error('Public media read failed', error);
    return json({ error: 'Public media is temporarily unavailable' }, 503);
  }
}
