import { Hono } from 'hono';
import type { AppContext } from '../types';
import { authenticateIdentifier } from './auth';
import { handleStoragePresign } from './storage';
import { handleTenantAiFunction } from './tenantAi';
import { generateUuid, hashPassword } from '../utils/crypto';
import { generateTemporaryPassword, slugifyTenantSubdomain } from '../utils/organisations';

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
      if (!authUser) {
        return c.json({ error: 'UNAUTHORIZED', message: 'Authentication required.' }, 401);
      }

      const operation = String(body.operation || 'root_tenant').trim().toLowerCase();

      if (operation === 'status') {
        const key = String(body.idempotency_key || '').trim();
        const orgId = key.startsWith('root-') ? key.slice(5) : String(body.org_id || '').trim();
        if (!orgId) {
          return c.json({ success: true, status: 'not_found', tenant_id: null });
        }
        const existingOrg = await c.env.DB
          .prepare(`SELECT id, tenant_id, admin_email FROM organisations WHERE id = ? LIMIT 1`)
          .bind(orgId)
          .first<{ id: string; tenant_id: string | null; admin_email: string | null }>();
        if (!existingOrg || !existingOrg.tenant_id) {
          return c.json({ success: true, status: 'not_found', tenant_id: null, org_id: orgId });
        }
        return c.json({
          success: true,
          status: 'completed',
          tenant_id: existingOrg.tenant_id,
          org_id: existingOrg.id,
          organisation_id: existingOrg.id,
          admin_email: existingOrg.admin_email,
          login_identifier: existingOrg.admin_email,
        });
      }

      if (operation === 'reset_credential') {
        const targetType = String(body.target_type || 'root_admin').trim();
        const organisationId = String(body.organisation_id || body.org_id || '').trim();
        if (!organisationId) {
          return c.json({ error: 'INVALID_REQUEST', message: 'organisation_id is required' }, 400);
        }
        if (targetType === 'root_admin' && !authUser.is_superadmin) {
          return c.json({ error: 'FORBIDDEN', message: 'Super admin access required.' }, 403);
        }
        if (targetType !== 'root_admin' && !authUser.is_superadmin && authUser.role !== 'admin') {
          return c.json({ error: 'FORBIDDEN', message: 'Admin access required.' }, 403);
        }

        const orgRow = await c.env.DB
          .prepare(`SELECT id, tenant_id, admin_email, admin_internal_email FROM organisations WHERE id = ? LIMIT 1`)
          .bind(organisationId)
          .first<{ id: string; tenant_id: string | null; admin_email: string | null; admin_internal_email: string | null }>();
        if (!orgRow) {
          return c.json({ error: 'NOT_FOUND', message: 'Organisation not found.' }, 404);
        }
        if (!authUser.is_superadmin && orgRow.tenant_id && authUser.tenant_id !== orgRow.tenant_id) {
          return c.json({ error: 'FORBIDDEN', message: 'Organisation belongs to another tenant.' }, 403);
        }

        let targetUser = await c.env.DB
          .prepare(
            `SELECT u.id, u.email, u.username
             FROM profiles p
             JOIN users u ON u.id = p.id
             WHERE p.organisation_id = ? AND p.role = 'admin'
             LIMIT 1`,
          )
          .bind(organisationId)
          .first<{ id: string; email: string | null; username: string | null }>();

        if (!targetUser && (orgRow.admin_email || orgRow.admin_internal_email)) {
          const lookupEmail = (orgRow.admin_email || orgRow.admin_internal_email || '').trim().toLowerCase();
          targetUser = await c.env.DB
            .prepare(`SELECT id, email, username FROM users WHERE LOWER(email) = ? LIMIT 1`)
            .bind(lookupEmail)
            .first<{ id: string; email: string | null; username: string | null }>();
        }

        if (!targetUser) {
          return c.json({ error: 'USER_NOT_FOUND', message: 'No admin account found for this organisation.' }, 404);
        }

        const temporaryPassword = generateTemporaryPassword();
        const { hash, salt } = await hashPassword(temporaryPassword);
        const statements = [
          c.env.DB
            .prepare(`UPDATE users SET password_hash = ?, salt = ?, is_active = 1, updated_at = ? WHERE id = ?`)
            .bind(hash, salt, now, targetUser.id),
        ];
        let auditRecorded = false;
        if (orgRow.tenant_id) {
          auditRecorded = true;
          statements.push(
            c.env.DB
              .prepare(
                `INSERT INTO tenant_audit_logs (id, tenant_id, actor_user_id, action, details, created_at)
                 VALUES (?, ?, ?, 'reset_admin_credential', ?, ?)`,
              )
              .bind(
                generateUuid(),
                orgRow.tenant_id,
                authUser.id,
                JSON.stringify({ organisation_id: organisationId, target_type: targetType, user_id: targetUser.id }),
                now,
              ),
          );
        }
        await c.env.DB.batch(statements);

        const loginIdentifier = targetType === 'child_admin'
          ? (targetUser.username || targetUser.email || '')
          : (targetUser.email || targetUser.username || '');

        return c.json({
          success: true,
          status: 'completed',
          organisation_id: organisationId,
          tenant_id: orgRow.tenant_id,
          login_identifier: loginIdentifier,
          temporary_password: temporaryPassword,
          target_type: targetType,
          audit_recorded: auditRecorded,
        });
      }

      if (operation === 'child_organisation') {
        if (!authUser.is_superadmin && authUser.role !== 'admin') {
          return c.json({ error: 'FORBIDDEN', message: 'Admin access required.' }, 403);
        }
        const parentId = String(body.parent_id || '').trim();
        const orgName = String(body.org_name || body.name || '').trim();
        const orgType = String(body.org_type || 'unit').trim().toLowerCase();
        const username = String(body.username || '').trim().toLowerCase();

        if (!parentId || !orgName || !username) {
          return c.json({ error: 'INVALID_REQUEST', message: 'parent_id, org_name, and username are required.' }, 400);
        }
        if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
          return c.json({ error: 'INVALID_USERNAME', message: 'Invalid username format. Use 3-40 lowercase letters, numbers, dots, underscores, or hyphens.' }, 400);
        }

        const parentOrg = await c.env.DB
          .prepare(`SELECT id, tenant_id FROM organisations WHERE id = ? LIMIT 1`)
          .bind(parentId)
          .first<{ id: string; tenant_id: string | null }>();
        if (!parentOrg) {
          return c.json({ error: 'PARENT_NOT_FOUND', message: 'Parent organisation not found.' }, 404);
        }
        const resolvedTenantId = parentOrg.tenant_id || authUser.tenant_id || null;
        if (!authUser.is_superadmin && resolvedTenantId && authUser.tenant_id !== resolvedTenantId) {
          return c.json({ error: 'FORBIDDEN', message: 'Cannot create child organisation under another tenant.' }, 403);
        }

        const existingUser = await c.env.DB
          .prepare(`SELECT id FROM users WHERE LOWER(username) = ? LIMIT 1`)
          .bind(username)
          .first<{ id: string }>();
        if (existingUser) {
          return c.json({ error: 'USERNAME_TAKEN', message: `Username "${username}" is already in use.` }, 409);
        }

        const childOrgId = generateUuid();
        const userId = generateUuid();
        const internalEmail = `${username}@org.festevent.app`;
        const temporaryPassword = generateTemporaryPassword();
        const { hash, salt } = await hashPassword(temporaryPassword);

        await c.env.DB.batch([
          c.env.DB
            .prepare(
              `INSERT INTO organisations (id, tenant_id, name, org_type, parent_id, admin_email, admin_internal_email, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(childOrgId, resolvedTenantId, orgName, orgType, parentId, internalEmail, internalEmail, now, now),
          c.env.DB
            .prepare(
              `INSERT INTO users (id, email, username, password_hash, salt, role, is_active, email_confirmed_at, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'admin', 1, ?, ?, ?)`,
            )
            .bind(userId, internalEmail, username, hash, salt, now, now, now),
          c.env.DB
            .prepare(
              `INSERT INTO profiles (id, tenant_id, role, full_name, email, organisation_id, is_superadmin, created_at, updated_at)
               VALUES (?, ?, 'admin', ?, ?, ?, 0, ?, ?)`,
            )
            .bind(userId, resolvedTenantId, `${orgName} Admin`, internalEmail, childOrgId, now, now),
        ]);

        return c.json({
          success: true,
          status: 'completed',
          tenant_id: resolvedTenantId,
          org_id: childOrgId,
          organisation_id: childOrgId,
          parent_id: parentId,
          user_id: userId,
          username,
          login_identifier: username,
          temporary_password: temporaryPassword,
        });
      }

      // Default operation: root_tenant (Super Admin onboarding a root organisation or creating a new tenant)
      if (!authUser.is_superadmin) {
        return c.json({ error: 'FORBIDDEN', message: 'Super admin access required to provision a tenant.' }, 403);
      }

      const existingOrgId = String(body.org_id || '').trim() || null;
      const orgName = String(body.org_name || body.name || 'New Festevent Organisation').trim();
      const orgType = String(body.org_type || 'campus').trim().toLowerCase();
      const email = String(body.email || body.admin_email || '').trim().toLowerCase();
      const fullName = String(body.full_name || `${orgName} Admin`);
      const phone = body.phone ? String(body.phone) : null;
      const festivalTemplate = String(body.festival_template || 'festevent').trim();
      const explicitPassword = typeof body.password === 'string' && body.password.trim() ? body.password.trim() : null;
      const temporaryPassword = explicitPassword || generateTemporaryPassword();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return c.json({ error: 'INVALID_EMAIL', message: 'A valid admin email is required.' }, 400);
      }

      if (existingOrgId) {
        const existingOrg = await c.env.DB
          .prepare(`SELECT id, name, org_type, tenant_id, admin_email FROM organisations WHERE id = ? LIMIT 1`)
          .bind(existingOrgId)
          .first<{ id: string; name: string; org_type: string; tenant_id: string | null; admin_email: string | null }>();
        if (!existingOrg) {
          return c.json({ error: 'ORG_NOT_FOUND', message: 'Selected organisation does not exist.' }, 404);
        }
        if (existingOrg.tenant_id) {
          return c.json({
            success: true,
            status: 'completed',
            tenant_id: existingOrg.tenant_id,
            org_id: existingOrg.id,
            organisation_id: existingOrg.id,
            admin_email: existingOrg.admin_email || email,
            login_identifier: existingOrg.admin_email || email,
            temporary_password: null,
          });
        }
      }

      const existingUser = await c.env.DB
        .prepare(`SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1`)
        .bind(email)
        .first<{ id: string }>();
      if (existingUser) {
        return c.json({ error: 'EMAIL_EXISTS', message: `An account with email "${email}" already exists.` }, 409);
      }

      const tenantId = generateUuid();
      const orgId = existingOrgId || generateUuid();
      const userId = generateUuid();
      const festivalId = generateUuid();
      const slug = slugifyTenantSubdomain(orgName, tenantId.slice(0, 6));
      const { hash, salt } = await hashPassword(temporaryPassword);

      const statements = [
        c.env.DB.prepare(
          `INSERT INTO tenants (id, name, org_type, subscription_status, contact_email, contact_phone, organisation_id, festival_template, public_slug, subdomain, created_at, updated_at)
           VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(tenantId, orgName, orgType, email, phone, orgId, festivalTemplate, slug, slug, now, now),
        existingOrgId
          ? c.env.DB.prepare(
              `UPDATE organisations SET tenant_id = ?, admin_email = ?, updated_at = ? WHERE id = ?`,
            ).bind(tenantId, email, now, orgId)
          : c.env.DB.prepare(
              `INSERT INTO organisations (id, tenant_id, name, org_type, admin_email, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
            ).bind(orgId, tenantId, orgName, orgType, email, now, now),
        c.env.DB.prepare(
          `INSERT INTO users (id, email, username, password_hash, salt, role, is_active, email_confirmed_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'admin', 1, ?, ?, ?)`,
        ).bind(userId, email, email.split('@')[0].replace(/[^a-z0-9._-]/g, '') + '_' + userId.slice(0, 4), hash, salt, now, now, now),
        c.env.DB.prepare(
          `INSERT INTO profiles (id, tenant_id, role, full_name, email, phone, organisation_id, is_superadmin, created_at, updated_at)
           VALUES (?, ?, 'admin', ?, ?, ?, ?, 0, ?, ?)`,
        ).bind(userId, tenantId, fullName, email, phone, orgId, now, now),
        c.env.DB.prepare(
          `INSERT INTO festival_calendar (id, tenant_id, festival_year, level, custom_name, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        ).bind(festivalId, tenantId, new Date().getFullYear(), orgType, `${orgName} Festevent`, now, now),
        c.env.DB.prepare(
          `INSERT INTO tenant_feature_settings (tenant_id, settings_json, updated_at)
           VALUES (?, '{}', ?)`,
        ).bind(tenantId, now),
      ];

      await c.env.DB.batch(statements);

      return c.json({
        success: true,
        status: 'completed',
        tenant_id: tenantId,
        org_id: orgId,
        organisation_id: orgId,
        user_id: userId,
        festival_id: festivalId,
        email,
        admin_email: email,
        login_identifier: email,
        temporary_password: temporaryPassword,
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

      let assignmentId: string | null = null;
      const statements = [
        c.env.DB.prepare(
          `INSERT INTO users (id, email, username, password_hash, salt, role, is_active, email_confirmed_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'team_leader', 1, ?, ?, ?)`,
        ).bind(userId, internalEmail, username, hash, salt, now, now, now),
        c.env.DB.prepare(
          `INSERT INTO profiles (id, tenant_id, role, full_name, email, team_leader_code, team_leader_email, is_superadmin, created_at, updated_at)
           VALUES (?, ?, 'team_leader', ?, ?, ?, ?, 0, ?, ?)`,
        ).bind(userId, tenantId, fullName, internalEmail, username, internalEmail, now, now),
      ];
      if (festivalTeamId) {
        assignmentId = generateUuid();
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO team_leader_assignments (id, festival_team_id, user_id, status, assigned_by, assigned_at, created_at, updated_at)
             VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`,
          ).bind(assignmentId, festivalTeamId, userId, authUser?.id || null, now, now, now),
        );
      }
      await c.env.DB.batch(statements);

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

      await c.env.DB.batch([
        c.env.DB.prepare(
          `INSERT INTO notification_logs (id, tenant_id, festival_id, title, body, channel, target_scope, sent_by, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?)`,
        ).bind(
          logId,
          tenantId,
          body.festival_id ? String(body.festival_id) : null,
          title,
          message,
          String(body.channel || 'push'),
          String(body.target_scope || 'all'),
          authUser?.id || null,
          now,
        ),
        c.env.DB.prepare(
          `INSERT INTO notifications (id, tenant_id, user_id, title, body, category, is_read, created_at)
           VALUES (?, ?, ?, ?, ?, 'broadcast', 0, ?)`,
        ).bind(generateUuid(), tenantId, body.user_id ? String(body.user_id) : null, title, message, now),
      ]);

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
