import type { MiddlewareHandler } from 'hono';
import type { AppContext, AuthUser, D1DatabaseConnection } from '../types';
import { verifyJwt } from '../utils/crypto';

export async function resolveAuthUser(db: D1DatabaseConnection, jwtSecret: string, authHeader?: string | null): Promise<AuthUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const payload = await verifyJwt(token, jwtSecret);
  if (!payload || payload.type !== 'access' || !payload.sub) return null;

  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.username, u.role AS user_role, u.is_active, u.user_metadata, u.app_metadata, u.created_at,
              p.tenant_id, p.role AS profile_role, p.full_name, p.is_superadmin, p.organisation_id
       FROM users u
       LEFT JOIN profiles p ON p.id = u.id
       WHERE u.id = ? AND u.is_active = 1
       LIMIT 1`,
    )
    .bind(payload.sub)
    .first<Record<string, unknown>>();

  if (!row) return null;

  const safeParse = (val: unknown): Record<string, unknown> => {
    if (typeof val !== 'string') return {};
    try {
      const parsed = JSON.parse(val);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };

  return {
    id: String(row.id),
    email: row.email ? String(row.email) : null,
    username: row.username ? String(row.username) : null,
    role: String(row.profile_role || row.user_role || 'admin'),
    tenant_id: row.tenant_id ? String(row.tenant_id) : null,
    is_superadmin: Number(row.is_superadmin || 0) === 1,
    full_name: row.full_name ? String(row.full_name) : null,
    organisation_id: row.organisation_id ? String(row.organisation_id) : null,
    user_metadata: safeParse(row.user_metadata),
    app_metadata: safeParse(row.app_metadata),
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

export const optionalAuthMiddleware: MiddlewareHandler<AppContext> = async (c, next) => {
  const user = await resolveAuthUser(c.env.DB, c.env.JWT_SECRET, c.req.header('Authorization'));
  c.set('user', user);
  await next();
};
