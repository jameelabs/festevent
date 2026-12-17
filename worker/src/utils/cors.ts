import type { MiddlewareHandler } from 'hono';
import type { AppContext } from '../types';

function matchesWildcardOrigin(originUrl: URL, pattern: string): boolean {
  const trimmed = pattern.trim().toLowerCase();
  if (!trimmed) return false;
  if (trimmed === '*') return true;
  if (trimmed === originUrl.origin.toLowerCase()) return true;

  // Support host wildcard patterns like "https://*.run.app" or "*.pages.dev"
  const protoMatch = trimmed.match(/^(https?):\/\/\*\.(.+)$/i);
  if (protoMatch) {
    const [, proto, domain] = protoMatch;
    if (originUrl.protocol !== `${proto.toLowerCase()}:`) return false;
    const host = originUrl.hostname.toLowerCase();
    return host === domain || host.endsWith(`.${domain}`);
  }
  if (trimmed.startsWith('*.')) {
    const domain = trimmed.slice(2);
    const host = originUrl.hostname.toLowerCase();
    return host === domain || host.endsWith(`.${domain}`);
  }
  return false;
}

export function isAllowedOrigin(origin: string, configuredOrigins?: string, baseDomain?: string): boolean {
  if (!origin) return false;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return false;
    }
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
    if (host === 'jameelabs.com' || host.endsWith('.jameelabs.com')) {
      return true;
    }
    if (host === 'ourdomain.com' || host.endsWith('.ourdomain.com')) {
      return true;
    }
    if (url.protocol === 'https:' && host.endsWith('.run.app')) {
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
      if (allowed.some((entry) => matchesWildcardOrigin(url, entry))) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

const ALLOWED_CORS_METHODS = 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS';
const ALLOWED_CORS_HEADERS =
  'Authorization, Content-Type, X-Client-Info, X-Api-Key, X-D1-Bookmark, Prefer, Range, If-None-Match, X-Requested-With, Accept';
const EXPOSED_CORS_HEADERS = 'Content-Range, X-Total-Count, ETag, X-D1-Bookmark';

export function resolveCorsOrigin(
  request: Request,
  env: { CORS_ORIGINS?: string; BASE_DOMAIN?: string },
): { origin: string; allowed: boolean; allowOrigin: string } {
  const origin = request.headers.get('Origin') || '';
  const allowed = isAllowedOrigin(origin, env.CORS_ORIGINS, env.BASE_DOMAIN);
  const path = new URL(request.url).pathname;
  const isPublicRead =
    (request.method === 'GET' || request.method === 'HEAD') &&
    (path.startsWith('/api/public/') ||
      path.startsWith('/api/storage/object/') ||
      path.startsWith('/file/') ||
      path === '/api/health' ||
      path === '/');
  const allowOrigin = allowed ? origin : isPublicRead ? '*' : '';
  return { origin, allowed, allowOrigin };
}

export function applyCorsHeaders(
  headers: Headers,
  request: Request,
  env: { CORS_ORIGINS?: string; BASE_DOMAIN?: string },
): void {
  const { allowed, allowOrigin } = resolveCorsOrigin(request, env);
  if (allowOrigin) {
    headers.set('Access-Control-Allow-Origin', allowOrigin);
  }
  headers.set('Access-Control-Allow-Methods', ALLOWED_CORS_METHODS);
  headers.set('Access-Control-Allow-Headers', ALLOWED_CORS_HEADERS);
  headers.set('Access-Control-Expose-Headers', EXPOSED_CORS_HEADERS);
  if (allowed) {
    headers.set('Access-Control-Allow-Credentials', 'true');
  }
  headers.set('Vary', 'Origin');
}

export const corsMiddleware: MiddlewareHandler<AppContext> = async (c, next) => {
  const { allowed, allowOrigin } = resolveCorsOrigin(c.req.raw, c.env);

  if (c.req.method === 'OPTIONS') {
    const headers: Record<string, string> = {
      'Access-Control-Allow-Methods': ALLOWED_CORS_METHODS,
      'Access-Control-Allow-Headers': ALLOWED_CORS_HEADERS,
      'Access-Control-Expose-Headers': EXPOSED_CORS_HEADERS,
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

  try {
    await next();
  } finally {
    if (allowOrigin) {
      c.header('Access-Control-Allow-Origin', allowOrigin);
    }
    c.header('Access-Control-Allow-Methods', ALLOWED_CORS_METHODS);
    c.header('Access-Control-Allow-Headers', ALLOWED_CORS_HEADERS);
    c.header('Access-Control-Expose-Headers', EXPOSED_CORS_HEADERS);
    if (allowed) {
      c.header('Access-Control-Allow-Credentials', 'true');
    }
    c.header('Vary', 'Origin');
  }
};
