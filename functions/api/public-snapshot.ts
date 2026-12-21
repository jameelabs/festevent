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

const DEFAULT_API_BASE = 'https://api.jameelabs.com';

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
    const raw = (await res.json()) as Record<string, any>;
    const resolvedTenantId = String(raw.tenant_id || raw.tenant?.id || tenantId || '');
    const resolvedFestivalId = raw.festival_id || raw.festival?.id || raw.settings?.festival_id || festivalId || null;
    const resolvedResults = Array.isArray(raw.results)
      ? raw.results
      : Array.isArray(raw.publishedResults)
        ? raw.publishedResults
        : [];
    const nowMs = Date.now();
    const rawGeneratedMs = Date.parse(String(raw.generated_at || raw.generatedAt || ''));
    const rawExpiresMs = Date.parse(String(raw.expires_at || raw.expiresAt || ''));
    const hasValidWindow =
      Number.isFinite(rawGeneratedMs) &&
      Number.isFinite(rawExpiresMs) &&
      rawExpiresMs >= rawGeneratedMs &&
      rawExpiresMs <= rawGeneratedMs + 120_000 &&
      rawExpiresMs > nowMs;
    const generatedAt = hasValidWindow ? new Date(rawGeneratedMs).toISOString() : new Date(nowMs).toISOString();
    const expiresAt = hasValidWindow ? new Date(rawExpiresMs).toISOString() : new Date(nowMs + 120_000).toISOString();
    const normalized = {
      ...raw,
      tenant_id: resolvedTenantId,
      festival_id: resolvedFestivalId,
      revision: raw.revision == null ? '1' : String(raw.revision),
      generated_at: generatedAt,
      expires_at: expiresAt,
      features: raw.features ?? {
        public_page: true,
        public_leaderboard: true,
        sections: { schedule: true, results: true, participant_results: true, media: true },
      },
      results: resolvedResults,
      participant_results: Array.isArray(raw.participant_results) ? raw.participant_results : resolvedResults,
      individual_rankings: Array.isArray(raw.individual_rankings)
        ? raw.individual_rankings
        : Array.isArray(raw.individualStandings)
          ? raw.individualStandings
          : [],
    };
    return json(normalized, 200, 'WORKER');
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
    return json({ tenant_id: tenantId, revision: '1', checked_at: new Date().toISOString() }, 200);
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
    const data = (await res.json()) as { tenantId?: string; tenant_id?: string; revision?: number | string };
    return json(
      {
        tenant_id: data.tenant_id || data.tenantId || tenantId,
        revision: data.revision == null ? '1' : String(data.revision),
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
