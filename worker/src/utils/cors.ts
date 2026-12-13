import type { MiddlewareHandler } from 'hono';
import type { AppContext } from '../types';

function isAllowedOrigin(origin: string, configuredOrigins?: string, baseDomain?: string): boolean {
  if (!origin) return false;
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
      return true;
    }
    if (host === 'festevent.pages.dev' || host.endsWith('.festevent.pages.dev')) {
      return true;
    }
    if (host === 'ourdomain.com' || host.endsWith('.ourdomain.com')) {
      return true;
    }
    const cleanBase = (baseDomain || '').trim().toLowerCase().replace(/^\.+/, '');
    if (cleanBase && (host === cleanBase || host.endsWith(`.${cleanBase}`))) {
      return true;
    }
    if (configuredOrigins) {
      const allowed = configuredOrigins
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      if (allowed.includes(origin) || allowed.includes('*')) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

export const corsMiddleware: MiddlewareHandler<AppContext> = async (c, next) => {
  const origin = c.req.header('Origin') || '';
  const allowed = isAllowedOrigin(origin, c.env.CORS_ORIGINS, c.env.BASE_DOMAIN);
  const allowOrigin = allowed ? origin : '*';

  if (c.req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': allowOrigin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Client-Info, X-Api-Key, Prefer, Range, If-None-Match',
        'Access-Control-Expose-Headers': 'Content-Range, X-Total-Count, ETag',
        'Access-Control-Allow-Credentials': allowed ? 'true' : 'false',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    });
  }

  await next();

  c.header('Access-Control-Allow-Origin', allowOrigin);
  c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS');
  c.header('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Client-Info, X-Api-Key, Prefer, Range, If-None-Match');
  c.header('Access-Control-Expose-Headers', 'Content-Range, X-Total-Count, ETag');
  if (allowed) {
    c.header('Access-Control-Allow-Credentials', 'true');
  }
  c.header('Vary', 'Origin');
};
