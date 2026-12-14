import { Hono } from 'hono';
import type { AppContext, Env } from './types';
import { corsMiddleware } from './utils/cors';
import { optionalAuthMiddleware } from './middleware/auth';
import { authRoutes } from './routes/auth';
import { dbRoutes } from './routes/db';
import { rpcRoutes } from './routes/rpc';
import { functionRoutes } from './routes/functions';
import { publicRoutes } from './routes/public';
import { storageRoutes } from './routes/storage';
import { aiRoutes } from './routes/ai';

const app = new Hono<AppContext>();

app.use('*', corsMiddleware);
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  c.header('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
});
app.use('/api/*', optionalAuthMiddleware);

app.get('/', (c) =>
  c.json({
    service: 'festevent-api',
    app: c.env.APP_NAME || 'Festevent',
    status: 'ok',
    storage: c.env.ASSETS_BUCKET ? 'r2' : 'd1-fallback',
    aiMode: 'tenant-byok',
    endpoints: [
      'GET /api/health',
      'POST /api/auth/login',
      'POST /api/auth/register',
      'POST /api/auth/refresh',
      'POST /api/auth/logout',
      'GET /api/auth/session',
      'GET /api/auth/me',
      'GET|POST|PATCH|DELETE /api/db/:table',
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
      storage: c.env.ASSETS_BUCKET ? 'r2' : 'd1-fallback',
      r2Bucket: c.env.STORAGE_BUCKET_NAME || 'festevent-assets',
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

app.notFound((c) => c.json({ error: 'NOT_FOUND', message: `Route not found: ${c.req.path}` }, 404));

app.onError((err, c) => {
  console.error('[festevent-api] Unhandled error:', err);
  return c.json({ error: 'INTERNAL_ERROR', message: err?.message || 'Internal server error' }, 500);
});

type WorkerBindings = Omit<Env, 'DB'> & { DB: D1Database };

export default {
  async fetch(request: Request, env: WorkerBindings, ctx: ExecutionContext): Promise<Response> {
    const bookmark = request.headers.get('x-d1-bookmark') ?? 'first-unconstrained';
    const session = env.DB.withSession(bookmark);
    const sessionEnv: Env = { ...env, DB: session };
    const response = await app.fetch(request, sessionEnv, ctx);
    const headers = new Headers(response.headers);
    headers.set('x-d1-bookmark', session.getBookmark() ?? '');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
