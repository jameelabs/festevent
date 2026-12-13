type Environment = {
  FESTEVENT_API_URL?: string;
  EXPO_PUBLIC_API_URL?: string;
};

type PagesContext = {
  request: Request;
  env: Environment;
};

function json(body: unknown, status = 200, cacheStatus = 'BYPASS'): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'X-Public-Snapshot-Cache': cacheStatus,
    },
  });
}

const DEFAULT_API_BASE = 'https://festevent-api.rahawebcompany.workers.dev';

function getWorkerBase(env: Environment): string {
  return (env.FESTEVENT_API_URL || env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
}

export async function onRequestGet({ request, env }: PagesContext): Promise<Response> {
  const requestUrl = new URL(request.url);
  const tenantId = requestUrl.searchParams.get('tenant_id') || requestUrl.searchParams.get('tenantId') || '';
  const festivalId = requestUrl.searchParams.get('festival_id') || requestUrl.searchParams.get('festivalId') || '';
  const slug = requestUrl.searchParams.get('slug') || requestUrl.searchParams.get('subdomain') || '';
  const host = requestUrl.searchParams.get('host') || request.headers.get('X-Forwarded-Host') || request.headers.get('Host') || '';
  const apiBase = getWorkerBase(env);

  if (!apiBase) {
    return json({ error: 'Festevent API URL is not configured' }, 503);
  }

  try {
    const qs = new URLSearchParams();
    if (tenantId) qs.set('tenantId', tenantId);
    if (festivalId) qs.set('festivalId', festivalId);
    if (slug) qs.set('slug', slug);
    if (host) qs.set('host', host);
    const res = await fetch(`${apiBase}/api/public/snapshot?${qs.toString()}`, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return json({ error: 'Public snapshot is temporarily unavailable' }, res.status);
    }
    const data = await res.json();
    return json(data, 200, 'WORKER');
  } catch (error) {
    console.error('Public snapshot read failed', error);
    return json({ error: 'Public data is temporarily unavailable' }, 503);
  }
}

export async function onRequestGetVersion({ request, env }: PagesContext): Promise<Response> {
  const requestUrl = new URL(request.url);
  const tenantId = requestUrl.searchParams.get('tenant_id') || requestUrl.searchParams.get('tenantId') || '';
  const festivalId = requestUrl.searchParams.get('festival_id') || requestUrl.searchParams.get('festivalId') || '';
  const slug = requestUrl.searchParams.get('slug') || requestUrl.searchParams.get('subdomain') || '';
  const host = requestUrl.searchParams.get('host') || request.headers.get('X-Forwarded-Host') || request.headers.get('Host') || '';
  const apiBase = getWorkerBase(env);

  if (!apiBase) {
    return json({ tenant_id: tenantId, revision: 1, checked_at: new Date().toISOString() }, 200);
  }

  try {
    const qs = new URLSearchParams();
    if (tenantId) qs.set('tenantId', tenantId);
    if (festivalId) qs.set('festivalId', festivalId);
    if (slug) qs.set('slug', slug);
    if (host) qs.set('host', host);
    const res = await fetch(`${apiBase}/api/public/version?${qs.toString()}`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return json({ error: 'Public version is temporarily unavailable' }, res.status);
    }
    const data = (await res.json()) as { tenantId?: string; revision?: number };
    return json(
      {
        tenant_id: data.tenantId || tenantId,
        revision: data.revision ?? 1,
        checked_at: new Date().toISOString(),
      },
      200,
      'WORKER',
    );
  } catch (error) {
    console.error('Public snapshot version read failed', error);
    return json({ error: 'Public data is temporarily unavailable' }, 503);
  }
}
