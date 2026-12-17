import { Hono } from 'hono';
import type { AppContext, Env } from './types';
import { applyCorsHeaders, corsMiddleware } from './utils/cors';
import { optionalAuthMiddleware } from './middleware/auth';
import { authRoutes } from './routes/auth';
import { dbRoutes } from './routes/db';
import { rpcRoutes } from './routes/rpc';
import { functionRoutes } from './routes/functions';
import { publicRoutes } from './routes/public';
import { publicFileRoutes, storageRoutes } from './routes/storage';
import { aiRoutes } from './routes/ai';
import { isB2Configured, isB2Selected } from './utils/b2';
import { createRequestDb } from './utils/db';
import { publicGetCacheMiddleware } from './middleware/publicCache';

const app = new Hono<AppContext>();

function getStorageStatus(env: Env): string {
  if (isB2Configured(env)) return 'b2';
  return isB2Selected(env) ? 'b2-misconfigured' : 'd1-fallback';
}

app.use('*', corsMiddleware);
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  c.header('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
});
app.use('/api/public/*', publicGetCacheMiddleware);
app.use('/api/*', optionalAuthMiddleware);

app.get('/', (c) =>
  c.json({
    service: 'festevent-api',
    app: c.env.APP_NAME || 'Festevent',
    status: 'ok',
    storage: getStorageStatus(c.env),
    aiMode: 'tenant-byok',
    endpoints: [
      'GET /api/health',
      'POST /api/auth/login',
      'POST /api/auth/register',
      'POST /api/auth/refresh',
      'POST /api/auth/logout',
      'GET /api/auth/session',
      'GET /api/auth/me',
      'GET|POST|PUT|PATCH|DELETE /api/db/:table',
      'POST /api/rpc/:fn',
      'POST /api/functions/:name',
      'GET /api/public/snapshot',
      'GET /api/public/version',
      'GET /api/public/tenants',
      'GET /api/public/tenant-site',
      'GET /api/public/media',
      'GET /api/public/campus-category-standings',
      'POST /api/storage/presign',
      'GET|PUT|DELETE /api/storage/object/:key',
      'GET /file/:key',
      'GET|POST /api/ai/keys',
      'PATCH|DELETE /api/ai/keys/:id',
      'POST /api/ai/chat',
    ],
  }),
);

app.get('/api/health', async (c) => {
  try {
    const ping = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    return c.json({
      ok: true,
      service: 'festevent-api',
      db: ping?.ok === 1 ? 'connected' : 'degraded',
      storage: getStorageStatus(c.env),
      storageBucket: c.env.B2_BUCKET_NAME || c.env.STORAGE_BUCKET_NAME || 'festevent-assets',
      aiMode: 'tenant-byok',
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return c.json(
      {
        ok: false,
        service: 'festevent-api',
        db: 'error',
        error: err?.message || 'Database check failed',
      },
      500,
    );
  }
});

app.route('/api/auth', authRoutes);
app.route('/api/db', dbRoutes);
app.route('/api/rpc', rpcRoutes);
app.route('/api/functions', functionRoutes);
app.route('/api/public', publicRoutes);
app.route('/api/storage', storageRoutes);
app.route('/api/ai', aiRoutes);
app.route('/file', publicFileRoutes);

app.notFound((c) => {
  const res = c.json({ error: 'NOT_FOUND', message: `Route not found: ${c.req.path}` }, 404);
  applyCorsHeaders(res.headers, c.req.raw, c.env);
  return res;
});

app.onError((err, c) => {
  console.error('[festevent-api] Unhandled error:', err);
  const res = c.json({ error: 'INTERNAL_ERROR', message: err?.message || 'Internal server error' }, 500);
  applyCorsHeaders(res.headers, c.req.raw, c.env);
  return res;
});

type WorkerBindings = Omit<Env, 'DB'> & { DB: D1Database };

export default {
  async fetch(request: Request, env: WorkerBindings, ctx: ExecutionContext): Promise<Response> {
    const requestUrl = new URL(request.url);
    if (requestUrl.hostname === 'files.jameelabs.com' && !requestUrl.pathname.startsWith('/file/')) {
      requestUrl.pathname = `/file${requestUrl.pathname}`;
      request = new Request(requestUrl, request);
    }

    const startedAt = performance.now();
    const metrics = {
      d1Ms: 0,
      queryCount: 0,
      b2Ms: 0,
      cacheStatus: 'not-applicable',
      servedByRegion: null as string | null,
      bookmark: null as string | null,
    };
    const { db, session } = createRequestDb(request, env, metrics);
    const sessionEnv: Env = { ...env, DB: db, __requestMetrics: metrics };
    try {
      const response = await app.fetch(request, sessionEnv, ctx);
      const headers = new Headers(response.headers);
      applyCorsHeaders(headers, request, env);
      headers.set('x-d1-bookmark', metrics.bookmark ?? session.getBookmark() ?? '');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch (err: any) {
      console.error('[festevent-api] Fatal fetch error:', err);
      const headers = new Headers({ 'Content-Type': 'application/json' });
      applyCorsHeaders(headers, request, env);
      headers.set('x-d1-bookmark', metrics.bookmark ?? session.getBookmark() ?? '');
      return new Response(
        JSON.stringify({ error: 'INTERNAL_ERROR', message: err?.message || 'Internal server error' }),
        { status: 500, headers },
      );
    } finally {
      console.log(JSON.stringify({
        event: 'request',
        route: `${request.method} ${new URL(request.url).pathname}`,
        total_ms: Math.round(performance.now() - startedAt),
        d1_ms: Math.round(metrics.d1Ms),
        query_count: metrics.queryCount,
        b2_ms: Math.round(metrics.b2Ms),
        cache_status: metrics.cacheStatus,
        served_by_region: metrics.servedByRegion,
      }));
    }
  },
};
