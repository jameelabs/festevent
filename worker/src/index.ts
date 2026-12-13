import { Hono } from 'hono';
import type { AppContext } from './types';
import { corsMiddleware } from './utils/cors';
import { optionalAuthMiddleware } from './middleware/auth';
import { authRoutes } from './routes/auth';
import { dbRoutes } from './routes/db';
import { rpcRoutes } from './routes/rpc';
import { functionRoutes } from './routes/functions';
import { publicRoutes } from './routes/public';
import { storageRoutes } from './routes/storage';

const app = new Hono<AppContext>();

app.use('*', corsMiddleware);
app.use('/api/*', optionalAuthMiddleware);

app.get('/', (c) =>
  c.json({
    service: 'festevent-api',
    app: c.env.APP_NAME || 'Festevent',
    status: 'ok',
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

app.notFound((c) => c.json({ error: 'NOT_FOUND', message: `Route not found: ${c.req.path}` }, 404));

app.onError((err, c) => {
  console.error('[festevent-api] Unhandled error:', err);
  return c.json({ error: 'INTERNAL_ERROR', message: err?.message || 'Internal server error' }, 500);
});

export default app;
