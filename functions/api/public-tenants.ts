type Environment = {
  FESTEVENT_API_URL?: string;
  EXPO_PUBLIC_API_URL?: string;
};

type PagesContext = {
  request: Request;
  env: Environment;
};

const DEFAULT_API_BASE = 'https://festevent-api.rahawebcompany.workers.dev';

export async function onRequestGet({ env }: PagesContext): Promise<Response> {
  const apiBase = (env.FESTEVENT_API_URL || env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
  try {
    const res = await fetch(`${apiBase}/api/public/tenants`, {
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
    console.error('Public tenants directory proxy failed', error);
    return new Response(JSON.stringify({ ok: false, tenants: [], error: 'Tenant directory unavailable' }), {
      status: 503,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
      },
    });
  }
}
