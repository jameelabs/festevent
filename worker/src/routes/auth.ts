import { Hono } from 'hono';
import type { AppContext, D1DatabaseConnection } from '../types';
import {
  generateUuid,
  hashPassword,
  sha256Hex,
  signJwt,
  TOKEN_TTLS,
  verifyJwt,
  verifyPassword,
} from '../utils/crypto';
import { resolveAuthUser } from '../middleware/auth';
import { withSchemaSyncRetry } from '../utils/schemaSync';

export const authRoutes = new Hono<AppContext>();

async function issueSessionTokens(
  db: D1DatabaseConnection,
  jwtSecret: string,
  user: {
    id: string;
    email: string | null;
    username: string | null;
    role: string;
    tenant_id: string | null;
    is_superadmin: boolean;
    full_name: string | null;
    organisation_id: string | null;
    created_at: string;
  },
  precedingStatements: D1PreparedStatement[] = [],
) {
  const sessionId = generateUuid();
  const accessToken = await signJwt(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenant_id: user.tenant_id,
      is_superadmin: user.is_superadmin,
      type: 'access',
      jti: sessionId,
    },
    jwtSecret,
    TOKEN_TTLS.accessSeconds,
  );

  const refreshToken = await signJwt(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenant_id: user.tenant_id,
      is_superadmin: user.is_superadmin,
      type: 'refresh',
      jti: sessionId,
    },
    jwtSecret,
    TOKEN_TTLS.refreshSeconds,
  );

  const refreshHash = await sha256Hex(refreshToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTLS.refreshSeconds * 1000).toISOString();

  const sessionInsert = db
    .prepare(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(sessionId, user.id, refreshHash, expiresAt)
  if (precedingStatements.length > 0) {
    await db.batch([...precedingStatements, sessionInsert]);
  } else {
    await sessionInsert.run();
  }

  const expiresAtUnix = Math.floor(Date.now() / 1000) + TOKEN_TTLS.accessSeconds;

  const userObj = {
    id: user.id,
    email: user.email,
    username: user.username,
    role: user.role,
    tenant_id: user.tenant_id,
    is_superadmin: user.is_superadmin,
    full_name: user.full_name,
    organisation_id: user.organisation_id,
    user_metadata: { full_name: user.full_name, role: user.role },
    app_metadata: { provider: 'festevent', role: user.role },
    created_at: user.created_at,
  };

  return {
    user: userObj,
    profile: {
      id: user.id,
      tenant_id: user.tenant_id,
      role: user.role,
      full_name: user.full_name,
      is_superadmin: user.is_superadmin,
      organisation_id: user.organisation_id,
    },
    session: {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'bearer',
      expires_in: TOKEN_TTLS.accessSeconds,
      expires_at: expiresAtUnix,
      user: userObj,
    },
  };
}

export async function authenticateIdentifier(
  db: D1DatabaseConnection,
  jwtSecret: string,
  identifier: string,
  password: string,
  loginType?: string,
) {
  const cleanIdentifier = identifier.trim();
  if (!cleanIdentifier || !password) {
    return { error: 'INVALID_CREDENTIALS', message: 'Invalid login credentials', status: 401 as const };
  }

  const normalized = cleanIdentifier.toLowerCase();
  const row = await withSchemaSyncRetry(
    db,
    () =>
      db
        .prepare(
          `SELECT u.id, u.email, u.username, u.password_hash, u.salt, u.role AS user_role, u.is_active, u.created_at,
                  p.tenant_id, p.role AS profile_role, p.full_name, p.is_superadmin, p.organisation_id, p.team_leader_code
           FROM users u
           LEFT JOIN profiles p ON p.id = u.id
           WHERE (LOWER(u.email) = ? OR LOWER(u.username) = ? OR LOWER(p.team_leader_code) = ?)
             AND u.is_active = 1
           LIMIT 1`,
        )
        .bind(normalized, normalized, normalized)
        .first<Record<string, unknown>>(),
    ['profiles'],
  );

  if (!row) {
    return { error: 'INVALID_CREDENTIALS', message: 'Invalid login credentials', status: 401 as const };
  }

  const valid = await verifyPassword(password, String(row.password_hash), String(row.salt));
  if (!valid) {
    return { error: 'INVALID_CREDENTIALS', message: 'Invalid login credentials', status: 401 as const };
  }

  const role = String(row.profile_role || row.user_role || 'admin');
  if (loginType === 'team_leader' && role !== 'team_leader') {
    return { error: 'INVALID_CREDENTIALS', message: 'Invalid team leader credentials', status: 401 as const };
  }

  const issued = await issueSessionTokens(db, jwtSecret, {
    id: String(row.id),
    email: row.email ? String(row.email) : null,
    username: row.username ? String(row.username) : null,
    role,
    tenant_id: row.tenant_id ? String(row.tenant_id) : null,
    is_superadmin: Number(row.is_superadmin || 0) === 1,
    full_name: row.full_name ? String(row.full_name) : null,
    organisation_id: row.organisation_id ? String(row.organisation_id) : null,
    created_at: String(row.created_at || new Date().toISOString()),
  });

  return { data: issued, error: null, status: 200 as const };
}

authRoutes.post('/login', async (c) => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const identifier = String(body.email || body.username || body.identifier || '').trim();
  const password = String(body.password || '');
  const loginType = body.login_type ? String(body.login_type) : undefined;

  const result = await authenticateIdentifier(c.env.DB, c.env.JWT_SECRET, identifier, password, loginType);
  if (result.error || !result.data) {
    return c.json({ error: result.error, message: result.message }, result.status);
  }
  return c.json(result.data, 200);
});

authRoutes.post('/register', async (c) => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const email = String(body.email || '').trim().toLowerCase();
  const username = body.username ? String(body.username).trim().toLowerCase() : null;
  const password = String(body.password || '');
  const fullName = String(body.full_name || body.name || email.split('@')[0] || 'Festevent User').trim();
  const role = String(body.role || 'admin');
  const tenantId = body.tenant_id ? String(body.tenant_id) : 'fe-tenant-0001';

  if (!email || password.length < 6) {
    return c.json({ error: 'VALIDATION_ERROR', message: 'Valid email and password (min 6 chars) are required.' }, 400);
  }

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1').bind(email).first();
  if (existing) {
    return c.json({ error: 'EMAIL_EXISTS', message: 'An account with this email already exists.' }, 409);
  }

  const userId = generateUuid();
  const { hash, salt } = await hashPassword(password);
  const now = new Date().toISOString();

  const issued = await issueSessionTokens(c.env.DB, c.env.JWT_SECRET, {
    id: userId,
    email,
    username,
    role,
    tenant_id: tenantId,
    is_superadmin: false,
    full_name: fullName,
    organisation_id: null,
    created_at: now,
  }, [
    c.env.DB.prepare(
      `INSERT INTO users (id, email, username, password_hash, salt, role, is_active, email_confirmed_at, user_metadata, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    ).bind(userId, email, username, hash, salt, role, now, JSON.stringify({ full_name: fullName }), now, now),
    c.env.DB.prepare(
      `INSERT INTO profiles (id, tenant_id, role, full_name, email, is_superadmin, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    ).bind(userId, tenantId, role, fullName, email, now, now),
  ]);

  return c.json(issued, 201);
});

authRoutes.post('/refresh', async (c) => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const refreshToken = String(body.refresh_token || '');
  if (!refreshToken) {
    return c.json({ error: 'INVALID_TOKEN', message: 'Refresh token is required.' }, 400);
  }

  const payload = await verifyJwt(refreshToken, c.env.JWT_SECRET);
  if (!payload || payload.type !== 'refresh' || !payload.sub) {
    return c.json({ error: 'INVALID_TOKEN', message: 'Invalid or expired refresh token.' }, 401);
  }

  const refreshHash = await sha256Hex(refreshToken);
  const sessionRow = await c.env.DB.prepare(
    `SELECT id, user_id, expires_at, revoked_at FROM sessions WHERE refresh_token_hash = ? LIMIT 1`,
  )
    .bind(refreshHash)
    .first<Record<string, unknown>>();

  if (!sessionRow || sessionRow.revoked_at) {
    return c.json({ error: 'SESSION_REVOKED', message: 'Session has been revoked.' }, 401);
  }

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.username, u.role AS user_role, u.created_at,
            p.tenant_id, p.role AS profile_role, p.full_name, p.is_superadmin, p.organisation_id
     FROM users u
     LEFT JOIN profiles p ON p.id = u.id
     WHERE u.id = ? AND u.is_active = 1
     LIMIT 1`,
  )
    .bind(String(sessionRow.user_id))
    .first<Record<string, unknown>>();

  if (!row) {
    return c.json({ error: 'USER_NOT_FOUND', message: 'User account not found.' }, 401);
  }

  const issued = await issueSessionTokens(c.env.DB, c.env.JWT_SECRET, {
    id: String(row.id),
    email: row.email ? String(row.email) : null,
    username: row.username ? String(row.username) : null,
    role: String(row.profile_role || row.user_role || 'admin'),
    tenant_id: row.tenant_id ? String(row.tenant_id) : null,
    is_superadmin: Number(row.is_superadmin || 0) === 1,
    full_name: row.full_name ? String(row.full_name) : null,
    organisation_id: row.organisation_id ? String(row.organisation_id) : null,
    created_at: String(row.created_at || new Date().toISOString()),
  }, [
    c.env.DB.prepare(`UPDATE sessions SET revoked_at = ? WHERE id = ?`)
      .bind(new Date().toISOString(), String(sessionRow.id)),
  ]);

  return c.json(issued, 200);
});

authRoutes.post('/logout', async (c) => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const refreshToken = body.refresh_token ? String(body.refresh_token) : null;
  if (refreshToken) {
    const refreshHash = await sha256Hex(refreshToken);
    await c.env.DB.prepare(`UPDATE sessions SET revoked_at = ? WHERE refresh_token_hash = ?`)
      .bind(new Date().toISOString(), refreshHash)
      .run();
  }
  const user = await resolveAuthUser(c.env.DB, c.env.JWT_SECRET, c.req.header('Authorization'));
  if (user && body.scope !== 'local') {
    await c.env.DB.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
      .bind(new Date().toISOString(), user.id)
      .run();
  }
  return c.json({ ok: true }, 200);
});

authRoutes.get('/session', async (c) => {
  const user = await resolveAuthUser(c.env.DB, c.env.JWT_SECRET, c.req.header('Authorization'));
  if (!user) {
    return c.json({ session: null, user: null, profile: null }, 200);
  }
  const authHeader = c.req.header('Authorization') || '';
  const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return c.json({
    session: {
      access_token: accessToken,
      token_type: 'bearer',
      user,
    },
    user,
    profile: {
      id: user.id,
      tenant_id: user.tenant_id,
      role: user.role,
      full_name: user.full_name,
      is_superadmin: user.is_superadmin,
      organisation_id: user.organisation_id,
    },
  });
});

authRoutes.get('/me', async (c) => {
  const user = await resolveAuthUser(c.env.DB, c.env.JWT_SECRET, c.req.header('Authorization'));
  if (!user) {
    return c.json({ error: 'UNAUTHORIZED', message: 'Not authenticated' }, 401);
  }
  return c.json({
    user,
    profile: {
      id: user.id,
      tenant_id: user.tenant_id,
      role: user.role,
      full_name: user.full_name,
      is_superadmin: user.is_superadmin,
      organisation_id: user.organisation_id,
    },
  });
});
