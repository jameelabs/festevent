import { Hono } from 'hono';
import type { AppContext } from '../types';
import { authenticateIdentifier } from './auth';
import { handleStoragePresign } from './storage';
import { handleTenantAiFunction } from './tenantAi';
import { generateUuid, hashPassword } from '../utils/crypto';

export const functionRoutes = new Hono<AppContext>();

functionRoutes.post('/:name', async (c) => {
  const fnName = c.req.param('name');
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const authUser = c.get('user');
  const now = new Date().toISOString();

  switch (fnName) {
    case 'resolve-login-identifier': {
      const username = String(body.username || body.identifier || '').trim();
      const password = String(body.password || '');
      const loginType = body.login_type ? String(body.login_type) : undefined;
      const result = await authenticateIdentifier(c.env.DB, c.env.JWT_SECRET, username, password, loginType);
      if (result.error || !result.data) {
        return c.json({ success: false, error: result.error, message: result.message }, result.status);
      }
      return c.json({
        success: true,
        userId: result.data.user.id,
        session: {
          access_token: result.data.session.access_token,
          refresh_token: result.data.session.refresh_token,
        },
        user: result.data.user,
      });
    }

    case 'b2-presign':
    case 'r2-presign': {
      const origin = new URL(c.req.url).origin;
      const res = await handleStoragePresign(
        c.env,
        origin,
        {
          objectKey: body.objectKey ? String(body.objectKey) : undefined,
          contentType: body.contentType ? String(body.contentType) : undefined,
          operation: body.operation ? String(body.operation) : undefined,
          visibility: body.visibility ? String(body.visibility) : undefined,
        },
        authUser,
      );
      return c.json(res.payload, res.status);
    }

    case 'tenant-ai': {
      const result = await handleTenantAiFunction(c.env, authUser, body, c.req.header('CF-Connecting-IP'));
      return c.json(result.payload, result.status);
    }

    case 'provision-admin': {
      const orgName = String(body.org_name || body.name || 'New Festevent Organisation').trim();
      const orgType = String(body.org_type || 'campus');
      const email = String(body.email || body.admin_email || '').trim().toLowerCase();
      const password = String(body.password || 'festevent123');
      const fullName = String(body.full_name || `${orgName} Admin`);
      const phone = body.phone ? String(body.phone) : null;

      if (!email) {
        return c.json({ error: 'Admin email is required' }, 400);
      }

      const tenantId = generateUuid();
      const orgId = generateUuid();
      const userId = generateUuid();
      const festivalId = generateUuid();
      const { hash, salt } = await hashPassword(password);

      await c.env.DB.prepare(
        `INSERT INTO tenants (id, name, org_type, subscription_status, contact_email, contact_phone, organisation_id, created_at, updated_at)
         VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
      )
        .bind(tenantId, orgName, orgType, email, phone, orgId, now, now)
        .run();

      await c.env.DB.prepare(
        `INSERT INTO organisations (id, tenant_id, name, org_type, admin_email, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(orgId, tenantId, orgName, orgType, email, now, now)
        .run();

      await c.env.DB.prepare(
        `INSERT INTO users (id, email, username, password_hash, salt, role, is_active, email_confirmed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'admin', 1, ?, ?, ?)`,
      )
        .bind(userId, email, email.split('@')[0] + '_' + userId.slice(0, 4), hash, salt, now, now, now)
        .run();

      await c.env.DB.prepare(
        `INSERT INTO profiles (id, tenant_id, role, full_name, email, phone, organisation_id, is_superadmin, created_at, updated_at)
         VALUES (?, ?, 'admin', ?, ?, ?, ?, 0, ?, ?)`,
      )
        .bind(userId, tenantId, fullName, email, phone, orgId, now, now)
        .run();

      await c.env.DB.prepare(
        `INSERT INTO festival_calendar (id, tenant_id, festival_year, level, custom_name, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      )
        .bind(festivalId, tenantId, new Date().getFullYear(), orgType, `${orgName} Festevent`, now, now)
        .run();

      return c.json({
        success: true,
        tenant_id: tenantId,
        organisation_id: orgId,
        user_id: userId,
        festival_id: festivalId,
        email,
      });
    }

    case 'provision-team-leader': {
      const action = String(body.action || 'provision');
      const festivalTeamId = String(body.festival_team_id || body.festivalTeamId || '');
      const username = String(body.username || body.team_leader_code || `tl_${generateUuid().slice(0, 6)}`).trim();
      const password = String(body.password || 'team123');
      const fullName = String(body.full_name || body.name || `Team Leader (${username})`);
      const tenantId = String(body.tenant_id || authUser?.tenant_id || 'fe-tenant-0001');

      if (action === 'revoke' && body.assignment_id) {
        await c.env.DB.prepare(
          `UPDATE team_leader_assignments SET status = 'revoked', revoked_at = ?, updated_at = ? WHERE id = ?`,
        )
          .bind(now, now, String(body.assignment_id))
          .run();
        return c.json({ success: true, status: 'revoked' });
      }

      const userId = generateUuid();
      const internalEmail = `${username.toLowerCase().replace(/[^a-z0-9._-]/g, '')}@team.festevent.app`;
      const { hash, salt } = await hashPassword(password);

      await c.env.DB.prepare(
        `INSERT INTO users (id, email, username, password_hash, salt, role, is_active, email_confirmed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'team_leader', 1, ?, ?, ?)`,
      )
        .bind(userId, internalEmail, username, hash, salt, now, now, now)
        .run();

      await c.env.DB.prepare(
        `INSERT INTO profiles (id, tenant_id, role, full_name, email, team_leader_code, team_leader_email, is_superadmin, created_at, updated_at)
         VALUES (?, ?, 'team_leader', ?, ?, ?, ?, 0, ?, ?)`,
      )
        .bind(userId, tenantId, fullName, internalEmail, username, internalEmail, now, now)
        .run();

      let assignmentId: string | null = null;
      if (festivalTeamId) {
        assignmentId = generateUuid();
        await c.env.DB.prepare(
          `INSERT INTO team_leader_assignments (id, festival_team_id, user_id, status, assigned_by, assigned_at, created_at, updated_at)
           VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`,
        )
          .bind(assignmentId, festivalTeamId, userId, authUser?.id || null, now, now, now)
          .run();
      }

      return c.json({
        success: true,
        user_id: userId,
        assignment_id: assignmentId,
        username,
      });
    }

    case 'send-notification': {
      const tenantId = String(body.tenant_id || authUser?.tenant_id || 'fe-tenant-0001');
      const title = String(body.title || 'Festevent Update');
      const message = String(body.body || body.message || '');
      const logId = generateUuid();

      await c.env.DB.prepare(
        `INSERT INTO notification_logs (id, tenant_id, festival_id, title, body, channel, target_scope, sent_by, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?)`,
      )
        .bind(
          logId,
          tenantId,
          body.festival_id ? String(body.festival_id) : null,
          title,
          message,
          String(body.channel || 'push'),
          String(body.target_scope || 'all'),
          authUser?.id || null,
          now,
        )
        .run();

      await c.env.DB.prepare(
        `INSERT INTO notifications (id, tenant_id, user_id, title, body, category, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, 'broadcast', 0, ?)`,
      )
        .bind(generateUuid(), tenantId, body.user_id ? String(body.user_id) : null, title, message, now)
        .run();

      return c.json({ success: true, id: logId, status: 'sent' });
    }

    case 'poster-generation': {
      const assetId = generateUuid();
      const tenantId = String(body.tenant_id || authUser?.tenant_id || 'fe-tenant-0001');
      await c.env.DB.prepare(
        `INSERT INTO generated_assets (id, tenant_id, festival_id, item_id, template_id, asset_type, title, status, public_visible, created_at)
         VALUES (?, ?, ?, ?, ?, 'poster', ?, 'ready', 1, ?)`,
      )
        .bind(
          assetId,
          tenantId,
          body.festival_id ? String(body.festival_id) : null,
          body.item_id ? String(body.item_id) : null,
          body.template_id ? String(body.template_id) : null,
          String(body.title || 'Festevent Result Poster'),
          now,
        )
        .run();

      return c.json({ success: true, id: assetId, status: 'ready' });
    }

    default:
      return c.json({ success: true, function: fnName, data: null });
  }
});
