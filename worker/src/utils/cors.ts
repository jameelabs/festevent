import type { MiddlewareHandler } from 'hono';
import type { AppContext } from '../types';

export function isAllowedOrigin(origin: string, configuredOrigins?: string, baseDomain?: string): boolean {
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
    if (host === 'festevent.com' || host.endsWith('.festevent.com')) {
      return true;
    }
    if (host === 'ourdomain.com' || host.endsWith('.ourdomain.com')) {
      return true;
    }
    const cleanBase = (baseDomain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .replace(/^\.+/, '');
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
  const path = new URL(c.req.url).pathname;
  const isPublicRead =
    (c.req.method === 'GET' || c.req.method === 'HEAD') &&
    (path.startsWith('/api/public/') || path.startsWith('/api/storage/object/') || path.startsWith('/file/') || path === '/api/health' || path === '/');
  const allowOrigin = allowed ? origin : isPublicRead ? '*' : '';

  if (c.req.method === 'OPTIONS') {
    const headers: Record<string, string> = {
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Client-Info, X-Api-Key, X-D1-Bookmark, Prefer, Range, If-None-Match',
      'Access-Control-Expose-Headers': 'Content-Range, X-Total-Count, ETag, X-D1-Bookmark',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (allowOrigin) {
      headers['Access-Control-Allow-Origin'] = allowOrigin;
    }
    if (allowed) {
      headers['Access-Control-Allow-Credentials'] = 'true';
    }
    return new Response(null, { status: 204, headers });
  }

  await next();

  if (allowOrigin) {
    c.header('Access-Control-Allow-Origin', allowOrigin);
  }
  c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS');
  c.header('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Client-Info, X-Api-Key, X-D1-Bookmark, Prefer, Range, If-None-Match');
  c.header('Access-Control-Expose-Headers', 'Content-Range, X-Total-Count, ETag, X-D1-Bookmark');
  if (allowed) {
    c.header('Access-Control-Allow-Credentials', 'true');
  }
  c.header('Vary', 'Origin');
};
