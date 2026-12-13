type Context = {
  request: Request;
  env: {
    FESTEVENT_API_URL?: string;
    EXPO_PUBLIC_API_URL?: string;
  };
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

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const tenantId = params.get('tenant_id') || params.get('tenantId') || '';
  const festivalId = params.get('festival_id') || params.get('festivalId') || '';
  const slug = params.get('slug') || params.get('subdomain') || '';
  const host = params.get('host') || request.headers.get('X-Forwarded-Host') || request.headers.get('Host') || '';

  const apiBase = (env.FESTEVENT_API_URL || env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
  if (!apiBase) {
    return json({ tenant_id: tenantId, festival_id: festivalId, rows: [] }, 200);
  }

  try {
    const qs = new URLSearchParams();
    if (tenantId) qs.set('tenantId', tenantId);
    if (festivalId) qs.set('festivalId', festivalId);
    if (slug) qs.set('slug', slug);
    if (host) qs.set('host', host);
    const response = await fetch(`${apiBase}/api/public/campus-category-standings?${qs.toString()}`, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Festevent API returned ${response.status}`);
    const payload = (await response.json()) as { standings?: unknown[] };
    return json({
      tenant_id: tenantId,
      festival_id: festivalId,
      rows: Array.isArray(payload.standings) ? payload.standings : [],
    });
  } catch (error) {
    console.error('Campus category standings read failed', error);
    return json({ error: 'Category standings are temporarily unavailable' }, 503);
  }
}
