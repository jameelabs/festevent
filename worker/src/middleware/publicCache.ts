import type { MiddlewareHandler } from 'hono';
import type { AppContext } from '../types';

const PUBLIC_CACHE_CONTROL = 'public, s-maxage=60, stale-while-revalidate=300';

export const publicGetCacheMiddleware: MiddlewareHandler<AppContext> = async (c, next) => {
  const metrics = c.env.__requestMetrics;
  if (c.req.method !== 'GET' || c.req.header('Authorization')) {
    if (metrics) metrics.cacheStatus = 'bypass';
    await next();
    return;
  }

  if (typeof caches === 'undefined') {
    await next();
    return;
  }

  const cacheKey = new Request(c.req.url, { method: 'GET' });
  const cached = await caches.default.match(cacheKey);
  if (cached) {
    if (metrics) metrics.cacheStatus = 'hit';
    const cachedBody = await cached.arrayBuffer();
    return c.newResponse(cachedBody, cached.status as any, Object.fromEntries(cached.headers.entries()));
  }

  if (metrics) metrics.cacheStatus = 'miss';
  await next();
  if (c.res.status !== 200) return;

  const bodyBuffer = await c.res.arrayBuffer();
  const headers = new Headers(c.res.headers);
  headers.set('Cache-Control', PUBLIC_CACHE_CONTROL);
  c.res = new Response(bodyBuffer, {
    status: c.res.status,
    statusText: c.res.statusText,
    headers,
  });
  const cacheResponse = new Response(bodyBuffer.slice(0), {
    status: c.res.status,
    statusText: c.res.statusText,
    headers: new Headers(headers),
  });
  c.executionCtx.waitUntil(caches.default.put(cacheKey, cacheResponse));
};
