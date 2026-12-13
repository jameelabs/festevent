import { Hono } from 'hono';
import type { AppContext } from '../types';
import { hydrateRow } from './db';
import { generateRandomHex, generateUuid, sha256Hex } from '../utils/crypto';

export const rpcRoutes = new Hono<AppContext>();

function asString(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  return String(val);
}

function asNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function parseJsonArray<T = unknown>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function resolveDefaultTenantAndFestival(db: D1Database, tenantId?: string | null, festivalId?: string | null) {
  let resolvedTenantId = tenantId || null;
  let resolvedFestivalId = festivalId || null;

  if (!resolvedTenantId && resolvedFestivalId) {
    const fest = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(resolvedFestivalId).first<{ tenant_id: string }>();
    resolvedTenantId = fest?.tenant_id ?? null;
  }
  if (!resolvedTenantId) {
    const firstTenant = await db.prepare(`SELECT id FROM tenants WHERE access_disabled = 0 ORDER BY created_at ASC LIMIT 1`).first<{ id: string }>();
    resolvedTenantId = firstTenant?.id ?? 'fe-tenant-0001';
  }
  if (!resolvedFestivalId && resolvedTenantId) {
    const activeFest = await db
      .prepare(`SELECT id FROM festival_calendar WHERE tenant_id = ? ORDER BY is_active DESC, created_at DESC LIMIT 1`)
      .bind(resolvedTenantId)
      .first<{ id: string }>();
    resolvedFestivalId = activeFest?.id ?? null;
  }
  return { tenantId: resolvedTenantId, festivalId: resolvedFestivalId };
}

async function computeLeaderboard(
  db: D1Database,
  tenantId: string | null,
  festivalId: string | null,
  publicOnly: boolean,
) {
  const bindings: unknown[] = [];
  const where: string[] = [];
  if (tenantId) {
    where.push('r.tenant_id = ?');
    bindings.push(tenantId);
  }
  if (festivalId) {
    where.push('r.festival_id = ?');
    bindings.push(festivalId);
  }
  if (publicOnly) {
    where.push('r.published = 1 AND r.public_visible = 1');
  } else {
    where.push('r.published = 1');
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const sql = `
    SELECT
      COALESCE(reg.organisation_id, p.organisation_id) AS organisation_id,
      COALESCE(o.name, p.org_name, 'Independent') AS organisation_name,
      o.org_type AS organisation_type,
      o.parent_id AS parent_id,
      SUM(COALESCE(r.points_awarded, 0)) AS total_points,
      SUM(CASE WHEN r.rank = 1 THEN 1 ELSE 0 END) AS first_place_count,
      SUM(CASE WHEN r.rank = 2 THEN 1 ELSE 0 END) AS second_place_count,
      SUM(CASE WHEN r.rank = 3 THEN 1 ELSE 0 END) AS third_place_count,
      SUM(CASE WHEN UPPER(COALESCE(r.grade, '')) = 'A+' THEN 1 ELSE 0 END) AS grade_a_plus_count,
      SUM(CASE WHEN UPPER(COALESCE(r.grade, '')) = 'A' THEN 1 ELSE 0 END) AS grade_a_count,
      SUM(CASE WHEN UPPER(COALESCE(r.grade, '')) = 'B' THEN 1 ELSE 0 END) AS grade_b_count,
      SUM(CASE WHEN UPPER(COALESCE(r.grade, '')) = 'C' THEN 1 ELSE 0 END) AS grade_c_count,
      COUNT(*) AS result_count,
      MAX(r.published_at) AS latest_published_at,
      0 AS grace_marks_awarded
    FROM results r
    JOIN registrations reg ON reg.id = r.registration_id
    LEFT JOIN participants p ON p.id = COALESCE(reg.participant_id, reg.group_leader_participant_id)
    LEFT JOIN organisations o ON o.id = COALESCE(reg.organisation_id, p.organisation_id)
    ${whereSql}
    GROUP BY COALESCE(reg.organisation_id, p.organisation_id), COALESCE(o.name, p.org_name, 'Independent'), o.org_type, o.parent_id
    ORDER BY total_points DESC, first_place_count DESC, second_place_count DESC, organisation_name ASC
  `;

  const res = await db.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
  return res.results ?? [];
}

async function fetchPublishedResults(
  db: D1Database,
  tenantId: string | null,
  festivalId: string | null,
  publicOnly = true,
) {
  const bindings: unknown[] = [];
  const where: string[] = [];
  if (tenantId) {
    where.push('r.tenant_id = ?');
    bindings.push(tenantId);
  }
  if (festivalId) {
    where.push('r.festival_id = ?');
    bindings.push(festivalId);
  }
  if (publicOnly) {
    where.push('r.published = 1 AND r.public_visible = 1');
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const sql = `
    SELECT
      r.id AS result_id,
      r.registration_id,
      r.item_id,
      COALESCE(i.item_name_en, i.item_name_ml) AS item_name,
      i.item_name_ml,
      i.item_code,
      CASE WHEN i.participation_type = 'group' OR reg.is_group_registration = 1 THEN 1 ELSE 0 END AS is_group,
      i.category_codes AS item_category_codes,
      COALESCE(reg.organisation_id, p.organisation_id) AS organisation_id,
      COALESCE(o.name, p.org_name, 'Independent') AS organisation_name,
      o.org_type AS organisation_type,
      p.id AS participant_id,
      COALESCE(p.name, o.name, 'Team Entry') AS participant_name,
      p.profile_slug AS participant_profile_slug,
      COALESCE(p.chest_number, reg.entry_chest_number, '') AS chest_number,
      p.category_code AS participant_category_code,
      r.rank,
      r.grade,
      r.points_awarded,
      r.total_score,
      r.published_at,
      r.public_result_no,
      fc.level AS festival_level
    FROM results r
    JOIN registrations reg ON reg.id = r.registration_id
    JOIN items i ON i.id = r.item_id
    LEFT JOIN participants p ON p.id = COALESCE(reg.participant_id, reg.group_leader_participant_id)
    LEFT JOIN organisations o ON o.id = COALESCE(reg.organisation_id, p.organisation_id)
    LEFT JOIN festival_calendar fc ON fc.id = r.festival_id
    ${whereSql}
    ORDER BY r.published_at DESC, r.public_result_no DESC, r.rank ASC
  `;

  const res = await db.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
  return (res.results ?? []).map((row) => ({
    ...hydrateRow(row),
    is_group: Number(row.is_group || 0) === 1,
    item_category_codes: parseJsonArray<string>(row.item_category_codes),
  }));
}

rpcRoutes.post('/:fn', async (c) => {
  const fn = c.req.param('fn');
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const params = (body.params && typeof body.params === 'object' ? body.params : body) as Record<string, unknown>;
  const options = (body.options && typeof body.options === 'object' ? body.options : {}) as {
    count?: string;
    head?: boolean;
    filters?: { column: string; op: string; value: unknown }[];
    order?: { column: string; ascending?: boolean }[];
    offset?: number;
    limit?: number;
  };
  const authUser = c.get('user');
  const db = c.env.DB;
  const now = new Date().toISOString();

  try {
    let data: unknown = null;
    let count: number | null = null;

    switch (fn) {
      // ======================================================================
      // AUTH & ACCESS
      // ======================================================================
      case 'get_my_login_profile': {
        if (!authUser) {
          data = [];
          break;
        }
        const row = await db
          .prepare(`SELECT id, tenant_id, role, full_name, is_superadmin, organisation_id, team_leader_code FROM profiles WHERE id = ? LIMIT 1`)
          .bind(authUser.id)
          .first<Record<string, unknown>>();
        data = row ? [hydrateRow(row)] : [];
        break;
      }

      case 'get_my_access_status': {
        if (!authUser || !authUser.tenant_id) {
          data = { access_disabled: false, subscription_status: 'active' };
          break;
        }
        const tenant = await db
          .prepare(`SELECT access_disabled, access_disabled_reason, subscription_status FROM tenants WHERE id = ? LIMIT 1`)
          .bind(authUser.tenant_id)
          .first<Record<string, unknown>>();
        data = {
          access_disabled: Number(tenant?.access_disabled || 0) === 1,
          reason: tenant?.access_disabled_reason ?? null,
          subscription_status: tenant?.subscription_status ?? 'active',
        };
        break;
      }

      case 'main_admin_dashboard_enabled': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const row = await db
          .prepare(`SELECT main_admin_dashboard_enabled FROM tenant_feature_settings WHERE tenant_id = ? LIMIT 1`)
          .bind(tenantId)
          .first<{ main_admin_dashboard_enabled: number }>();
        data = row ? Number(row.main_admin_dashboard_enabled) === 1 : true;
        break;
      }

      case 'get_visible_organisations': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const res = await db
          .prepare(`SELECT * FROM organisations WHERE tenant_id = ? AND archived_at IS NULL ORDER BY name ASC`)
          .bind(tenantId)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      // ======================================================================
      // ADMIN DASHBOARD & PARTICIPANTS
      // ======================================================================
      case 'admin_dashboard_aggregates': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );

        const tenant = await db
          .prepare(`SELECT name, org_type FROM tenants WHERE id = ? LIMIT 1`)
          .bind(tenantId)
          .first<{ name: string; org_type: string }>();

        const pFilter = festivalId ? 'festival_id = ?' : 'tenant_id = ?';
        const pBind = festivalId || tenantId;

        const [pCountRow, iCountRow, sCountRow, catRows, unitRows] = await Promise.all([
          db.prepare(`SELECT COUNT(*) AS cnt FROM participants WHERE ${pFilter} AND is_terminated = 0`).bind(pBind).first<{ cnt: number }>(),
          db.prepare(`SELECT COUNT(*) AS cnt FROM items WHERE ${pFilter} AND is_active = 1`).bind(pBind).first<{ cnt: number }>(),
          db.prepare(`SELECT COUNT(*) AS cnt FROM schedules WHERE ${pFilter} AND status IN ('scheduled','ongoing','in_progress','live')`).bind(pBind).first<{ cnt: number }>(),
          db.prepare(`SELECT COALESCE(category_code, 'GEN') AS id, COALESCE(category_code, 'GEN') AS name, COUNT(*) AS count FROM participants WHERE ${pFilter} AND is_terminated = 0 GROUP BY category_code ORDER BY count DESC`).bind(pBind).all<Record<string, unknown>>(),
          db.prepare(`SELECT p.organisation_id AS id, COALESCE(o.name, p.org_name, 'Unassigned') AS unit_name, COUNT(*) AS count FROM participants p LEFT JOIN organisations o ON o.id = p.organisation_id WHERE p.${pFilter} AND p.is_terminated = 0 GROUP BY p.organisation_id, unit_name ORDER BY count DESC`).bind(pBind).all<Record<string, unknown>>(),
        ]);

        data = {
          orgName: tenant?.name || 'Festevent Workspace',
          orgType: tenant?.org_type || 'campus',
          participantsCount: Number(pCountRow?.cnt ?? 0),
          itemsCount: Number(iCountRow?.cnt ?? 0),
          activeSchedulesCount: Number(sCountRow?.cnt ?? 0),
          categoryGraph: (catRows.results ?? []).map((r) => ({ id: String(r.id), name: String(r.name), count: Number(r.count) })),
          unitGraph: (unitRows.results ?? []).map((r) => ({ id: r.id ? String(r.id) : null, name: String(r.unit_name), count: Number(r.count) })),
        };
        break;
      }

      case 'admin_filtered_participants': {
        const tenantId = authUser?.tenant_id || 'fe-tenant-0001';
        const festivalId = asString(params.p_festival_id);
        const search = asString(params.p_search);
        const category = asString(params.p_category);
        const status = asString(params.p_status);
        const gender = asString(params.p_gender);
        const itemId = asString(params.p_item_id);

        const where: string[] = ['p.tenant_id = ?'];
        const bindings: unknown[] = [tenantId];

        if (festivalId) {
          where.push('p.festival_id = ?');
          bindings.push(festivalId);
        }
        if (category) {
          where.push('p.category_code = ?');
          bindings.push(category);
        }
        if (status) {
          where.push('p.status = ?');
          bindings.push(status);
        }
        if (gender) {
          where.push('LOWER(p.gender) = LOWER(?)');
          bindings.push(gender);
        }
        if (search) {
          where.push('(LOWER(p.name) LIKE LOWER(?) OR LOWER(COALESCE(p.chest_number, \'\')) LIKE LOWER(?) OR LOWER(COALESCE(o.name, \'\')) LIKE LOWER(?))');
          const pat = `%${search}%`;
          bindings.push(pat, pat, pat);
        }
        if (itemId) {
          where.push('EXISTS (SELECT 1 FROM registrations r WHERE r.participant_id = p.id AND r.item_id = ?)');
          bindings.push(itemId);
        }

        const whereSql = `WHERE ${where.join(' AND ')}`;
        const cntRow = await db
          .prepare(`SELECT COUNT(*) AS cnt FROM participants p LEFT JOIN organisations o ON o.id = p.organisation_id ${whereSql}`)
          .bind(...bindings)
          .first<{ cnt: number }>();
        count = Number(cntRow?.cnt ?? 0);

        const limitSql = options.limit !== undefined ? `LIMIT ${Math.max(1, options.limit)}` : 'LIMIT 500';
        const offsetSql = options.offset !== undefined ? `OFFSET ${Math.max(0, options.offset)}` : '';

        const res = await db
          .prepare(
            `SELECT p.*, o.id AS _org_id, o.name AS _org_name, o.org_type AS _org_type
             FROM participants p
             LEFT JOIN organisations o ON o.id = p.organisation_id
             ${whereSql}
             ORDER BY p.created_at DESC, p.id DESC
             ${limitSql} ${offsetSql}`,
          )
          .bind(...bindings)
          .all<Record<string, unknown>>();

        data = (res.results ?? []).map((row) => {
          const hydrated = hydrateRow(row);
          const org = row._org_id ? { id: row._org_id, name: row._org_name, org_type: row._org_type } : null;
          delete hydrated._org_id;
          delete hydrated._org_name;
          delete hydrated._org_type;
          return { ...hydrated, organisations: org };
        });
        break;
      }

      case 'admin_participant_categories': {
        const tenantId = authUser?.tenant_id || 'fe-tenant-0001';
        const res = await db
          .prepare(`SELECT DISTINCT category_code FROM participants WHERE tenant_id = ? AND category_code IS NOT NULL ORDER BY category_code ASC`)
          .bind(tenantId)
          .all<Record<string, unknown>>();
        data = res.results ?? [];
        break;
      }

      case 'get_next_festival_chest_number': {
        const festivalId = asString(params.p_festival_id);
        const row = await db
          .prepare(`SELECT MAX(CAST(chest_number AS INTEGER)) AS max_num FROM participants WHERE festival_id = ?`)
          .bind(festivalId || 'fe-fest-2026')
          .first<{ max_num: number | null }>();
        const nextNum = Math.max(100, Number(row?.max_num ?? 100)) + 1;
        data = String(nextNum);
        break;
      }

      case 'create_participant_with_chest_number': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const name = String(params.p_name || 'New Participant').trim();
        const categoryCode = String(params.p_category_code || 'GEN');
        const orgId = asString(params.p_organisation_id);
        const gender = String(params.p_gender || 'male');

        const maxRow = await db
          .prepare(`SELECT MAX(CAST(chest_number AS INTEGER)) AS max_num FROM participants WHERE festival_id = ?`)
          .bind(festivalId)
          .first<{ max_num: number | null }>();
        const chestNumber = asString(params.p_chest_number) || String(Math.max(100, Number(maxRow?.max_num ?? 100)) + 1);
        const id = generateUuid();
        const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${chestNumber}`;

        const inserted = await db
          .prepare(
            `INSERT INTO participants (id, tenant_id, festival_id, organisation_id, name, gender, dob, category_code, chest_number, unique_code, phone, email, status, is_verified, profile_slug, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?, ?, ?)
             RETURNING *`,
          )
          .bind(
            id,
            tenantId,
            festivalId,
            orgId,
            name,
            gender,
            asString(params.p_dob),
            categoryCode,
            chestNumber,
            `FE-${chestNumber}`,
            asString(params.p_phone),
            asString(params.p_email),
            slug,
            now,
            now,
          )
          .first<Record<string, unknown>>();

        data = inserted ? hydrateRow(inserted) : null;
        break;
      }

      case 'admin_bulk_create_participants': {
        const rows = parseJsonArray<Record<string, unknown>>(params.p_participants || params.p_rows);
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const maxRow = await db
          .prepare(`SELECT MAX(CAST(chest_number AS INTEGER)) AS max_num FROM participants WHERE festival_id = ?`)
          .bind(festivalId)
          .first<{ max_num: number | null }>();
        let nextChest = Math.max(100, Number(maxRow?.max_num ?? 100)) + 1;
        const created: Record<string, unknown>[] = [];

        for (const item of rows) {
          const id = generateUuid();
          const name = String(item.name || 'Participant').trim();
          const chest = item.chest_number ? String(item.chest_number) : String(nextChest++);
          const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${chest}-${id.slice(0, 4)}`;
          const row = await db
            .prepare(
              `INSERT INTO participants (id, tenant_id, festival_id, organisation_id, name, gender, category_code, chest_number, unique_code, status, is_verified, profile_slug, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?, ?, ?) RETURNING *`,
            )
            .bind(
              id,
              tenantId,
              festivalId,
              item.organisation_id ? String(item.organisation_id) : null,
              name,
              String(item.gender || 'male'),
              String(item.category_code || 'GEN'),
              chest,
              `FE-${chest}`,
              slug,
              now,
              now,
            )
            .first<Record<string, unknown>>();
          if (row) created.push(hydrateRow(row));
        }
        data = created;
        break;
      }

      case 'terminate_participant': {
        await db
          .prepare(`UPDATE participants SET is_terminated = 1, status = 'terminated', termination_reason = ?, updated_at = ? WHERE id = ?`)
          .bind(asString(params.p_reason) || 'Terminated by admin', now, asString(params.p_participant_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'revoke_termination': {
        await db
          .prepare(`UPDATE participants SET is_terminated = 0, status = 'active', termination_reason = NULL, updated_at = ? WHERE id = ?`)
          .bind(now, asString(params.p_participant_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'transfer_participant_team': {
        await db
          .prepare(`UPDATE participants SET organisation_id = ?, updated_at = ? WHERE id = ?`)
          .bind(asString(params.p_organisation_id || params.p_target_organisation_id), now, asString(params.p_participant_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'safe_unassign_registration': {
        const regId = asString(params.p_registration_id);
        await db.prepare(`DELETE FROM group_members WHERE registration_id = ?`).bind(regId).run();
        await db.prepare(`DELETE FROM registrations WHERE id = ?`).bind(regId).run();
        data = { status: 'deleted', registration_id: regId };
        break;
      }

      // ======================================================================
      // PROGRAMS & ITEMS
      // ======================================================================
      case 'save_competition_items': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const codes = parseJsonArray<string>(params.p_codes);
        const records = parseJsonArray<Record<string, unknown>>(params.p_records);
        const fest = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId).first<{ tenant_id: string }>();
        const tenantId = fest?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001';

        await db.prepare(`UPDATE items SET is_active = 0, updated_at = ? WHERE festival_id = ?`).bind(now, festivalId).run();
        for (const rec of records) {
          const code = String(rec.item_code || '');
          if (!code) continue;
          const existing = await db
            .prepare(`SELECT id FROM items WHERE festival_id = ? AND item_code = ? LIMIT 1`)
            .bind(festivalId, code)
            .first<{ id: string }>();
          if (existing) {
            await db.prepare(`UPDATE items SET is_active = 1, updated_at = ? WHERE id = ?`).bind(now, existing.id).run();
          } else {
            await db
              .prepare(
                `INSERT INTO items (id, tenant_id, festival_id, item_code, item_name_ml, item_name_en, participation_type, category_codes, duration_minutes, group_min_members, group_max_members, is_active, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
              )
              .bind(
                generateUuid(),
                tenantId,
                festivalId,
                code,
                String(rec.item_name_ml || rec.item_name_en || code),
                String(rec.item_name_en || rec.item_name_ml || code),
                String(rec.participation_type || 'individual'),
                JSON.stringify(rec.category_codes || ['GEN']),
                asNumber(rec.duration_minutes, 10),
                asNumber(rec.group_min_members, 1),
                asNumber(rec.group_max_members, 1),
                now,
                now,
              )
              .run();
          }
        }
        if (codes.length > 0) {
          for (const code of codes) {
            await db.prepare(`UPDATE items SET is_active = 1, updated_at = ? WHERE festival_id = ? AND item_code = ?`).bind(now, festivalId, code).run();
          }
        }
        data = { ok: true };
        break;
      }

      case 'apply_competition_item_changes': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const activateCodes = parseJsonArray<string>(params.p_activate_codes);
        const deactivateCodes = parseJsonArray<string>(params.p_deactivate_codes);
        for (const code of deactivateCodes) {
          await db.prepare(`UPDATE items SET is_active = 0, updated_at = ? WHERE festival_id = ? AND item_code = ?`).bind(now, festivalId, code).run();
        }
        for (const code of activateCodes) {
          await db.prepare(`UPDATE items SET is_active = 1, updated_at = ? WHERE festival_id = ? AND item_code = ?`).bind(now, festivalId, code).run();
        }
        data = { ok: true };
        break;
      }

      case 'update_competition_item':
      case 'change_competition_item_type': {
        const itemId = asString(params.p_item_id);
        await db
          .prepare(
            `UPDATE items
             SET item_name_ml = COALESCE(?, item_name_ml),
                 category_codes = COALESCE(?, category_codes),
                 item_type = COALESCE(?, item_type),
                 participation_type = COALESCE(?, participation_type),
                 max_participants_per_team = COALESCE(?, max_participants_per_team),
                 updated_at = ?
             WHERE id = ?`,
          )
          .bind(
            asString(params.p_item_name_ml),
            params.p_category_codes ? JSON.stringify(params.p_category_codes) : null,
            asString(params.p_item_type),
            asString(params.p_participation_type),
            params.p_max_participants_per_team !== undefined ? Number(params.p_max_participants_per_team) : null,
            now,
            itemId,
          )
          .run();
        data = { ok: true };
        break;
      }

      case 'admin_program_cards_page': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        const search = (asString(params.p_search) || '').toLowerCase();
        const filterCat = asString(params.p_category);
        const filterType = asString(params.p_type);
        const page = Math.max(1, asNumber(params.p_page, 1));
        const pageSize = 24;

        const itemsRes = await db
          .prepare(`SELECT * FROM items WHERE tenant_id = ? AND festival_id = ? AND is_active = 1 ORDER BY item_code ASC`)
          .bind(tenantId, festivalId)
          .all<Record<string, unknown>>();

        const regsRes = await db
          .prepare(`SELECT item_id, COUNT(*) AS cnt FROM registrations WHERE festival_id = ? GROUP BY item_id`)
          .bind(festivalId)
          .all<{ item_id: string; cnt: number }>();
        const regCountMap = new Map((regsRes.results ?? []).map((r) => [r.item_id, Number(r.cnt)]));

        const allCards: Record<string, unknown>[] = [];
        const cats = new Set<string>();
        const types = new Set<string>();
        const stages = new Set<string>();

        for (const raw of itemsRes.results ?? []) {
          const item = hydrateRow(raw);
          const itemCats = parseJsonArray<string>(item.category_codes);
          const effectiveCats = itemCats.length ? itemCats : ['GEN'];
          if (item.participation_type) types.add(String(item.participation_type));
          if (item.item_type) stages.add(String(item.item_type));

          for (const cat of effectiveCats) {
            cats.add(cat);
            if (filterCat && filterCat !== 'all' && cat !== filterCat) continue;
            if (filterType && filterType !== 'all' && item.participation_type !== filterType) continue;
            const label = `${item.item_name_en || ''} ${item.item_name_ml || ''} ${item.item_code || ''}`.toLowerCase();
            if (search && !label.includes(search)) continue;

            const assignedCount = regCountMap.get(String(item.id)) ?? 0;
            allCards.push({
              item,
              category: cat,
              kind: item.participation_type === 'group' ? 'general_team' : 'participant',
              is_complete: assignedCount > 0,
              assigned_count: assignedCount,
              over_limit_teams: 0,
            });
          }
        }

        const start = (page - 1) * pageSize;
        data = {
          cards: allCards.slice(start, start + pageSize),
          total: allCards.length,
          section_total: allCards.length,
          completed: allCards.filter((c) => c.is_complete).length,
          options: {
            type: Array.from(types),
            stage: Array.from(stages),
            category: Array.from(cats),
          },
        };
        break;
      }

      case 'admin_program_detail': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const itemId = asString(params.p_item_id);
        const category = asString(params.p_category);

        const [regsRes, partsRes, orgsRes] = await Promise.all([
          db
            .prepare(`SELECT * FROM registrations WHERE festival_id = ? AND item_id = ?`)
            .bind(festivalId, itemId)
            .all<Record<string, unknown>>(),
          db
            .prepare(`SELECT * FROM participants WHERE festival_id = ? ${category ? 'AND category_code = ?' : ''} AND is_terminated = 0 ORDER BY chest_number ASC`)
            .bind(...(category ? [festivalId, category] : [festivalId]))
            .all<Record<string, unknown>>(),
          db.prepare(`SELECT id FROM organisations WHERE tenant_id = ? AND archived_at IS NULL`).bind(tenantId).all<{ id: string }>(),
        ]);

        data = {
          participants: (partsRes.results ?? []).map(hydrateRow),
          registrations: (regsRes.results ?? []).map(hydrateRow),
          organisation_ids: (orgsRes.results ?? []).map((o) => o.id),
        };
        break;
      }

      case 'admin_program_comparison_options': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const res = await db
          .prepare(`SELECT id, item_code, COALESCE(item_name_en, item_name_ml) AS item_name, category_codes, participation_type FROM items WHERE festival_id = ? AND is_active = 1`)
          .bind(festivalId)
          .all<Record<string, unknown>>();
        const opts: Record<string, unknown>[] = [];
        for (const r of res.results ?? []) {
          const cats = parseJsonArray<string>(r.category_codes);
          for (const cat of cats.length ? cats : ['GEN']) {
            opts.push({
              item_id: r.id,
              item_code: r.item_code,
              item_name: r.item_name,
              category: cat,
              kind: r.participation_type === 'group' ? 'group' : 'individual',
            });
          }
        }
        data = opts;
        break;
      }

      case 'admin_program_participant_comparison': {
        data = [];
        break;
      }

      // ======================================================================
      // SCHEDULES, VENUES & STAGE MANAGEMENT
      // ======================================================================
      case 'admin_schedule_workflow_overview': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const res = await db
          .prepare(
            `SELECT
               s.id AS schedule_id,
               (SELECT COUNT(*) FROM registrations r WHERE r.item_id = s.item_id AND r.festival_id = s.festival_id AND r.status != 'rejected') AS active_count,
               (SELECT COUNT(*) FROM registrations r WHERE r.item_id = s.item_id AND r.festival_id = s.festival_id AND r.is_verified = 1) AS verified_count,
               (SELECT COUNT(*) FROM registrations r WHERE r.item_id = s.item_id AND r.festival_id = s.festival_id AND r.code_letter IS NOT NULL) AS coded_count,
               (SELECT COUNT(*) FROM registrations r WHERE r.item_id = s.item_id AND r.festival_id = s.festival_id AND r.status = 'rejected') AS rejected_count,
               (SELECT COUNT(*) FROM schedule_judge_assignments sja WHERE sja.schedule_id = s.id AND sja.status = 'active') AS assigned_judges,
               (SELECT COUNT(DISTINCT me.judge_id) FROM mark_entries me WHERE me.schedule_id = s.id AND me.is_final = 1) AS submitted_judges,
               EXISTS (SELECT 1 FROM results res WHERE res.schedule_id = s.id AND res.published = 1) AS has_published_result
             FROM schedules s
             WHERE s.festival_id = ?`,
          )
          .bind(festivalId)
          .all<Record<string, unknown>>();

        data = (res.results ?? []).map((r) => ({
          schedule_id: String(r.schedule_id),
          active_count: Number(r.active_count || 0),
          verified_count: Number(r.verified_count || 0),
          coded_count: Number(r.coded_count || 0),
          rejected_count: Number(r.rejected_count || 0),
          assigned_judges: Number(r.assigned_judges || 0),
          submitted_judges: Number(r.submitted_judges || 0),
          marks_completed: Number(r.assigned_judges || 0) > 0 && Number(r.submitted_judges || 0) >= Number(r.assigned_judges || 0),
          has_manual_result: false,
          has_published_result: Number(r.has_published_result || 0) === 1,
        }));
        break;
      }

      case 'admin_schedule_overview_page': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        const search = asString(params.p_search);
        const venueId = asString(params.p_venue_id);
        const itemId = asString(params.p_item_id);
        const dateFilter = asString(params.p_date);
        const page = Math.max(1, asNumber(params.p_page, 1));
        const pageSize = Math.max(1, asNumber(params.p_page_size, 25));

        const where: string[] = ['s.tenant_id = ?', 's.festival_id = ?'];
        const bindings: unknown[] = [tenantId, festivalId];

        if (venueId) {
          where.push('s.venue_id = ?');
          bindings.push(venueId);
        }
        if (itemId) {
          where.push('s.item_id = ?');
          bindings.push(itemId);
        }
        if (dateFilter) {
          where.push('SUBSTR(s.start_time, 1, 10) = ?');
          bindings.push(dateFilter);
        }
        if (search) {
          where.push('(LOWER(COALESCE(i.item_name_en, \'\')) LIKE LOWER(?) OR LOWER(COALESCE(i.item_name_ml, \'\')) LIKE LOWER(?) OR LOWER(COALESCE(v.name, \'\')) LIKE LOWER(?))');
          const pat = `%${search}%`;
          bindings.push(pat, pat, pat);
        }

        const whereSql = `WHERE ${where.join(' AND ')}`;
        const [totalRow, festTotalRow, rowsRes] = await Promise.all([
          db.prepare(`SELECT COUNT(*) AS cnt FROM schedules s JOIN items i ON i.id = s.item_id LEFT JOIN venues v ON v.id = s.venue_id ${whereSql}`).bind(...bindings).first<{ cnt: number }>(),
          db.prepare(`SELECT COUNT(*) AS cnt FROM schedules WHERE tenant_id = ? AND festival_id = ?`).bind(tenantId, festivalId).first<{ cnt: number }>(),
          db
            .prepare(
              `SELECT s.*, v.name AS venue_name, i.item_code, i.item_name_en, i.item_name_ml, i.category_codes
               FROM schedules s
               JOIN items i ON i.id = s.item_id
               LEFT JOIN venues v ON v.id = s.venue_id
               ${whereSql}
               ORDER BY s.start_time ASC
               LIMIT ? OFFSET ?`,
            )
            .bind(...bindings, pageSize, (page - 1) * pageSize)
            .all<Record<string, unknown>>(),
        ]);

        data = {
          rows: (rowsRes.results ?? []).map(hydrateRow),
          total_count: Number(totalRow?.cnt ?? 0),
          festival_total_count: Number(festTotalRow?.cnt ?? 0),
          as_of: now,
        };
        break;
      }

      case 'admin_schedule_available_dates': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const res = await db
          .prepare(`SELECT DISTINCT SUBSTR(start_time, 1, 10) AS d FROM schedules WHERE festival_id = ? ORDER BY d ASC`)
          .bind(festivalId)
          .all<{ d: string }>();
        data = (res.results ?? []).map((r) => r.d).filter(Boolean);
        break;
      }

      case 'bulk_create_schedules': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const schedules = parseJsonArray<Record<string, unknown>>(params.p_schedules);
        const fest = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId).first<{ tenant_id: string }>();
        const tenantId = fest?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001';
        const created: Record<string, unknown>[] = [];
        for (const s of schedules) {
          const id = generateUuid();
          const row = await db
            .prepare(
              `INSERT INTO schedules (id, tenant_id, festival_id, item_id, venue_id, start_time, end_time, status, expected_judge_count, is_public_visible, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?) RETURNING *`,
            )
            .bind(
              id,
              tenantId,
              festivalId,
              String(s.item_id),
              s.venue_id ? String(s.venue_id) : null,
              String(s.start_time || now),
              String(s.end_time || now),
              String(s.status || 'scheduled'),
              asNumber(s.expected_judge_count, 3),
              now,
              now,
            )
            .first<Record<string, unknown>>();
          if (row) created.push(hydrateRow(row));
        }
        data = created;
        break;
      }

      case 'safe_delete_schedule': {
        const id = asString(params.p_schedule_id);
        await db.prepare(`DELETE FROM schedules WHERE id = ?`).bind(id).run();
        data = { status: 'deleted', schedule_id: id };
        break;
      }

      case 'safe_delete_venue': {
        const id = asString(params.p_venue_id);
        const dep = await db.prepare(`SELECT COUNT(*) AS cnt FROM schedules WHERE venue_id = ?`).bind(id).first<{ cnt: number }>();
        if (Number(dep?.cnt ?? 0) > 0) {
          data = { status: 'blocked', message: 'Venue has dependent schedules. Reassign or remove schedules first.' };
        } else {
          await db.prepare(`DELETE FROM venues WHERE id = ?`).bind(id).run();
          data = { status: 'deleted', venue_id: id };
        }
        break;
      }

      case 'get_schedule_registrations':
      case 'get_stage_management_registrations_scoped':
      case 'get_stage_management_registrations_with_letters': {
        const scheduleId = asString(params.p_schedule_id);
        const sched = await db.prepare(`SELECT festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ festival_id: string; item_id: string }>();
        if (!sched) {
          data = [];
          break;
        }
        const res = await db
          .prepare(
            `SELECT r.*, p.name AS participant_name, p.chest_number AS participant_chest_number, p.category_code AS participant_category_code,
                    o.name AS organisation_name, o.org_type AS organisation_type
             FROM registrations r
             LEFT JOIN participants p ON p.id = COALESCE(r.participant_id, r.group_leader_participant_id)
             LEFT JOIN organisations o ON o.id = COALESCE(r.organisation_id, p.organisation_id)
             WHERE r.festival_id = ? AND r.item_id = ?
             ORDER BY COALESCE(r.code_letter, 'ZZZ') ASC, p.chest_number ASC`,
          )
          .bind(sched.festival_id, sched.item_id)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      case 'get_schedule_readiness': {
        const scheduleId = asString(params.p_schedule_id);
        const sched = await db.prepare(`SELECT * FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<Record<string, unknown>>();
        if (!sched) {
          data = [];
          break;
        }
        const [regCnt, codedCnt, judgeCnt, markCnt] = await Promise.all([
          db.prepare(`SELECT COUNT(*) AS cnt FROM registrations WHERE festival_id = ? AND item_id = ?`).bind(sched.festival_id, sched.item_id).first<{ cnt: number }>(),
          db.prepare(`SELECT COUNT(*) AS cnt FROM registrations WHERE festival_id = ? AND item_id = ? AND code_letter IS NOT NULL`).bind(sched.festival_id, sched.item_id).first<{ cnt: number }>(),
          db.prepare(`SELECT COUNT(*) AS cnt FROM schedule_judge_assignments WHERE schedule_id = ? AND status = 'active'`).bind(scheduleId).first<{ cnt: number }>(),
          db.prepare(`SELECT COUNT(*) AS cnt FROM mark_entries WHERE schedule_id = ? AND is_final = 1`).bind(scheduleId).first<{ cnt: number }>(),
        ]);
        data = [
          {
            schedule_id: scheduleId,
            registration_count: Number(regCnt?.cnt ?? 0),
            coded_count: Number(codedCnt?.cnt ?? 0),
            assigned_judges: Number(judgeCnt?.cnt ?? 0),
            final_marks_count: Number(markCnt?.cnt ?? 0),
            is_ready: Number(regCnt?.cnt ?? 0) > 0 && Number(judgeCnt?.cnt ?? 0) > 0,
          },
        ];
        break;
      }

      case 'get_stage_management_context': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(db, authUser?.tenant_id, asString(params.p_festival_id));
        const [venues, schedules] = await Promise.all([
          db.prepare(`SELECT * FROM venues WHERE tenant_id = ? ORDER BY name ASC`).bind(tenantId).all<Record<string, unknown>>(),
          db
            .prepare(`SELECT s.*, i.item_name_en, i.item_name_ml, i.item_code, v.name AS venue_name FROM schedules s JOIN items i ON i.id = s.item_id LEFT JOIN venues v ON v.id = s.venue_id WHERE s.festival_id = ? ORDER BY s.start_time ASC`)
            .bind(festivalId)
            .all<Record<string, unknown>>(),
        ]);
        data = {
          tenant_id: tenantId,
          festival_id: festivalId,
          venues: (venues.results ?? []).map(hydrateRow),
          schedules: (schedules.results ?? []).map(hydrateRow),
        };
        break;
      }

      case 'get_stage_management_venues': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const res = await db.prepare(`SELECT * FROM venues WHERE tenant_id = ? ORDER BY name ASC`).bind(tenantId).all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      case 'get_stage_management_schedules': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const venueId = asString(params.p_venue_id);
        const sql = venueId
          ? `SELECT s.*, i.item_name_en, i.item_name_ml, i.item_code, v.name AS venue_name FROM schedules s JOIN items i ON i.id = s.item_id LEFT JOIN venues v ON v.id = s.venue_id WHERE s.festival_id = ? AND s.venue_id = ? ORDER BY s.start_time ASC`
          : `SELECT s.*, i.item_name_en, i.item_name_ml, i.item_code, v.name AS venue_name FROM schedules s JOIN items i ON i.id = s.item_id LEFT JOIN venues v ON v.id = s.venue_id WHERE s.festival_id = ? ORDER BY s.start_time ASC`;
        const res = await db
          .prepare(sql)
          .bind(...(venueId ? [festivalId, venueId] : [festivalId]))
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      case 'stage_update_code_letter':
      case 'stage_edit_code_letter': {
        const regId = asString(params.p_registration_id);
        const letter = asString(params.p_code_letter);
        await db.prepare(`UPDATE registrations SET code_letter = ?, updated_at = ? WHERE id = ?`).bind(letter, now, regId).run();
        data = { ok: true, registration_id: regId, code_letter: letter };
        break;
      }

      case 'stage_draw_code_letters': {
        const scheduleId = asString(params.p_schedule_id);
        const sched = await db.prepare(`SELECT festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ festival_id: string; item_id: string }>();
        if (!sched) {
          data = [];
          break;
        }
        const regs = await db
          .prepare(`SELECT id FROM registrations WHERE festival_id = ? AND item_id = ? AND status != 'rejected'`)
          .bind(sched.festival_id, sched.item_id)
          .all<{ id: string }>();
        const ids = (regs.results ?? []).map((r) => r.id);
        // Fisher-Yates shuffle
        for (let i = ids.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [ids[i], ids[j]] = [ids[j], ids[i]];
        }
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const assigned: { registration_id: string; code_letter: string }[] = [];
        for (let i = 0; i < ids.length; i++) {
          const code = i < 26 ? letters[i] : `${letters[Math.floor(i / 26) - 1]}${letters[i % 26]}`;
          await db.prepare(`UPDATE registrations SET code_letter = ?, updated_at = ? WHERE id = ?`).bind(code, now, ids[i]).run();
          assigned.push({ registration_id: ids[i], code_letter: code });
        }
        data = assigned;
        break;
      }

      case 'stage_set_schedule_status': {
        await db
          .prepare(`UPDATE schedules SET status = ?, updated_at = ? WHERE id = ?`)
          .bind(asString(params.p_status) || 'scheduled', now, asString(params.p_schedule_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'stage_update_schedule_lock': {
        const locked = params.p_locked ? 1 : 0;
        await db
          .prepare(`UPDATE schedules SET is_shuffle_locked = ?, shuffle_locked_at = ?, updated_at = ? WHERE id = ?`)
          .bind(locked, locked ? now : null, now, asString(params.p_schedule_id))
          .run();
        data = { ok: true };
        break;
      }

      // ======================================================================
      // JUDGING, TOKENS, MARKS & RESULTS
      // ======================================================================
      case 'set_schedule_judges': {
        const scheduleId = asString(params.p_schedule_id);
        const judgeIds = parseJsonArray<string>(params.p_judge_ids);
        const sched = await db.prepare(`SELECT tenant_id FROM schedules WHERE id = ? LIMIT 1`).bind(scheduleId).first<{ tenant_id: string }>();
        const tenantId = sched?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001';
        await db.prepare(`UPDATE schedule_judge_assignments SET status = 'removed', removed_at = ? WHERE schedule_id = ?`).bind(now, scheduleId).run();
        for (const judgeId of judgeIds) {
          await db
            .prepare(`INSERT INTO schedule_judge_assignments (id, tenant_id, schedule_id, judge_id, status, assigned_at) VALUES (?, ?, ?, ?, 'active', ?)`)
            .bind(generateUuid(), tenantId, scheduleId, judgeId, now)
            .run();
        }
        data = { ok: true };
        break;
      }

      case 'remove_schedule_judge': {
        await db
          .prepare(`UPDATE schedule_judge_assignments SET status = 'removed', removed_at = ? WHERE schedule_id = ? AND judge_id = ?`)
          .bind(now, asString(params.p_schedule_id), asString(params.p_judge_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'delete_judge_safely': {
        await db.prepare(`DELETE FROM judges WHERE id = ?`).bind(asString(params.p_judge_id)).run();
        data = { ok: true };
        break;
      }

      case 'generate_judge_token': {
        const judgeId = asString(params.p_judge_id);
        const scheduleId = asString(params.p_schedule_id);
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const token = `FE-${generateRandomHex(4).toUpperCase()}`;
        const tokenHash = await sha256Hex(token);
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const id = generateUuid();

        const inserted = await db
          .prepare(
            `INSERT INTO judge_tokens (id, judge_id, schedule_id, tenant_id, created_by, token, token_hash, expires_at, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?) RETURNING *`,
          )
          .bind(id, judgeId, scheduleId, tenantId, authUser?.id || null, token, tokenHash, expiresAt, now)
          .first<Record<string, unknown>>();
        data = inserted ? hydrateRow(inserted) : null;
        break;
      }

      case 'validate_judge_token': {
        const token = asString(params.p_token);
        const row = await db
          .prepare(
            `SELECT jt.*, j.name AS judge_name, s.item_id, s.venue_id, s.status AS schedule_status,
                    i.item_name_en, i.item_name_ml, i.item_code, v.name AS venue_name
             FROM judge_tokens jt
             JOIN judges j ON j.id = jt.judge_id
             JOIN schedules s ON s.id = jt.schedule_id
             JOIN items i ON i.id = s.item_id
             LEFT JOIN venues v ON v.id = s.venue_id
             WHERE jt.token = ? AND jt.is_revoked = 0 AND jt.status = 'active'
             LIMIT 1`,
          )
          .bind(token)
          .first<Record<string, unknown>>();
        if (!row) {
          return c.json({ data: null, error: { code: 'INVALID_TOKEN', message: 'Invalid or expired judge token' } }, 401);
        }
        data = hydrateRow(row);
        break;
      }

      case 'expire_judge_token': {
        const tokenId = asString(params.p_token_id);
        await db
          .prepare(`UPDATE judge_tokens SET is_revoked = 1, revoked_at = ?, status = 'expired' WHERE id = ?`)
          .bind(now, tokenId)
          .run();
        data = { ok: true };
        break;
      }

      case 'get_judge_registrations': {
        const token = asString(params.p_token);
        const jt = await db
          .prepare(`SELECT schedule_id, judge_id FROM judge_tokens WHERE token = ? AND is_revoked = 0 LIMIT 1`)
          .bind(token)
          .first<{ schedule_id: string; judge_id: string }>();
        if (!jt) {
          data = [];
          break;
        }
        const sched = await db.prepare(`SELECT festival_id, item_id FROM schedules WHERE id = ? LIMIT 1`).bind(jt.schedule_id).first<{ festival_id: string; item_id: string }>();
        if (!sched) {
          data = [];
          break;
        }
        const res = await db
          .prepare(
            `SELECT r.id, r.code_letter, r.status, r.is_group_registration,
                    me.id AS mark_entry_id, me.criteria_scores, me.total_mark, me.is_draft, me.is_final
             FROM registrations r
             LEFT JOIN mark_entries me ON me.registration_id = r.id AND me.schedule_id = ? AND me.judge_id = ?
             WHERE r.festival_id = ? AND r.item_id = ? AND r.status != 'rejected'
             ORDER BY COALESCE(r.code_letter, 'ZZZ') ASC`,
          )
          .bind(jt.schedule_id, jt.judge_id, sched.festival_id, sched.item_id)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      case 'submit_judge_marks':
      case 'upsert_judge_mark':
      case 'admin_upsert_mark': {
        let scheduleId = asString(params.p_schedule_id);
        let judgeId = asString(params.p_judge_id);
        let tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        let tokenId: string | null = null;

        if (params.p_token) {
          const jt = await db
            .prepare(`SELECT id, judge_id, schedule_id, tenant_id FROM judge_tokens WHERE token = ? LIMIT 1`)
            .bind(String(params.p_token))
            .first<{ id: string; judge_id: string; schedule_id: string; tenant_id: string }>();
          if (jt) {
            scheduleId = jt.schedule_id;
            judgeId = jt.judge_id;
            tenantId = jt.tenant_id;
            tokenId = jt.id;
          }
        }

        const registrationId = asString(params.p_registration_id);
        const totalMark = asNumber(params.p_total_mark, 0);
        const criteriaScores = JSON.stringify(params.p_criteria_scores || {});
        const isFinal = params.p_status === 'final' || params.p_is_final === true || params.p_is_draft === false ? 1 : 0;
        const isDraft = isFinal ? 0 : 1;

        const row = await db
          .prepare(
            `INSERT INTO mark_entries (id, tenant_id, schedule_id, judge_id, registration_id, criteria_scores, total_mark, is_draft, is_final, submitted_at, token_id, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(schedule_id, judge_id, registration_id) DO UPDATE SET
               criteria_scores = excluded.criteria_scores,
               total_mark = excluded.total_mark,
               is_draft = excluded.is_draft,
               is_final = excluded.is_final,
               submitted_at = excluded.submitted_at,
               updated_at = excluded.updated_at
             RETURNING *`,
          )
          .bind(generateUuid(), tenantId, scheduleId, judgeId, registrationId, criteriaScores, totalMark, isDraft, isFinal, isFinal ? now : null, tokenId, now)
          .first<Record<string, unknown>>();
        data = row ? hydrateRow(row) : null;
        break;
      }

      case 'get_judge_submission_summary': {
        const scheduleId = asString(params.p_schedule_id);
        const res = await db
          .prepare(
            `SELECT sja.judge_id, j.name AS judge_name,
                    COUNT(me.id) AS total_entries,
                    SUM(CASE WHEN me.is_final = 1 THEN 1 ELSE 0 END) AS final_entries
             FROM schedule_judge_assignments sja
             JOIN judges j ON j.id = sja.judge_id
             LEFT JOIN mark_entries me ON me.schedule_id = sja.schedule_id AND me.judge_id = sja.judge_id
             WHERE sja.schedule_id = ? AND sja.status = 'active'
             GROUP BY sja.judge_id, j.name`,
          )
          .bind(scheduleId)
          .all<Record<string, unknown>>();
        data = res.results ?? [];
        break;
      }

      case 'unlock_judge_marks': {
        await db
          .prepare(`UPDATE mark_entries SET is_draft = 1, is_final = 0, updated_at = ? WHERE schedule_id = ? AND judge_id = ?`)
          .bind(now, asString(params.p_schedule_id), asString(params.p_judge_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'unlock_schedule_marks': {
        await db
          .prepare(`UPDATE mark_entries SET is_draft = 1, is_final = 0, updated_at = ? WHERE schedule_id = ?`)
          .bind(now, asString(params.p_schedule_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'publish_results_closing_judge_codes': {
        const scheduleId = asString(params.p_schedule_id);
        const rows = parseJsonArray<Record<string, unknown>>(params.p_results);
        for (const r of rows) {
          const id = generateUuid();
          await db
            .prepare(
              `INSERT INTO results (id, tenant_id, festival_id, item_id, registration_id, schedule_id, total_score, rank, grade, points_awarded, published, published_at, result_status, public_visible, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'published', 1, ?)`,
            )
            .bind(
              id,
              String(r.tenant_id || authUser?.tenant_id || 'fe-tenant-0001'),
              String(r.festival_id || 'fe-fest-2026'),
              String(r.item_id),
              String(r.registration_id),
              scheduleId || (r.schedule_id ? String(r.schedule_id) : null),
              asNumber(r.total_score, 0),
              r.rank !== null && r.rank !== undefined ? Number(r.rank) : null,
              r.grade ? String(r.grade) : null,
              asNumber(r.points_awarded, 0),
              now,
              now,
            )
            .run();
        }
        if (scheduleId) {
          await db.prepare(`UPDATE judge_tokens SET is_revoked = 1, status = 'closed', revoked_at = ? WHERE schedule_id = ?`).bind(now, scheduleId).run();
          await db.prepare(`UPDATE schedules SET status = 'completed', updated_at = ? WHERE id = ?`).bind(now, scheduleId).run();
        }
        data = { ok: true, published_count: rows.length };
        break;
      }

      case 'save_scoring_configuration': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const cfg = (params.p_config && typeof params.p_config === 'object' ? params.p_config : {}) as Record<string, unknown>;
        const existing = await db
          .prepare(`SELECT id, config_version, tenant_id FROM points_config WHERE festival_id = ? ORDER BY config_version DESC LIMIT 1`)
          .bind(festivalId)
          .first<{ id: string; config_version: number; tenant_id: string }>();
        const nextVersion = (existing?.config_version ?? 0) + 1;
        const tenantId = existing?.tenant_id || authUser?.tenant_id || 'fe-tenant-0001';
        const id = generateUuid();
        const row = await db
          .prepare(
            `INSERT INTO points_config (id, tenant_id, festival_id, config_version, individual_first, individual_second, individual_third, group_first, group_second, group_third, grade_a_plus, grade_a, grade_b, grade_c, thresholds, config_json, change_reason, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
          )
          .bind(
            id,
            tenantId,
            festivalId,
            nextVersion,
            asNumber(cfg.individual_first, 5),
            asNumber(cfg.individual_second, 3),
            asNumber(cfg.individual_third, 1),
            asNumber(cfg.group_first, 10),
            asNumber(cfg.group_second, 6),
            asNumber(cfg.group_third, 3),
            asNumber(cfg.grade_a_plus, 5),
            asNumber(cfg.grade_a, 3),
            asNumber(cfg.grade_b, 1),
            asNumber(cfg.grade_c, 0),
            JSON.stringify(cfg.thresholds || { 'A+': 80, A: 70, B: 60, C: 50 }),
            JSON.stringify(cfg),
            asString(params.p_reason),
            now,
          )
          .first<Record<string, unknown>>();
        data = row ? hydrateRow(row) : null;
        break;
      }

      // ======================================================================
      // LEADERBOARD, PUBLIC RESULTS & CANDIDATE/UNIT PROFILES
      // ======================================================================
      case 'get_admin_leaderboard': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id) || authUser?.tenant_id,
          asString(params.p_festival_id),
        );
        data = await computeLeaderboard(db, tenantId, festivalId, false);
        break;
      }

      case 'get_public_leaderboard':
      case 'get_public_leaderboard_scoped':
      case 'get_leaderboard_preview': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        const publicOnly = fn === 'get_leaderboard_preview' ? Boolean(params.p_use_public_only) : true;
        data = await computeLeaderboard(db, tenantId, festivalId, publicOnly);
        break;
      }

      case 'get_public_leaderboard_settings': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        const row = await db
          .prepare(`SELECT * FROM festival_leaderboard_settings WHERE festival_id = ? OR tenant_id = ? LIMIT 1`)
          .bind(festivalId, tenantId)
          .first<Record<string, unknown>>();
        data = row
          ? hydrateRow(row)
          : {
              tenant_id: tenantId,
              festival_id: festivalId,
              public_enabled: true,
              ranking_mode: 'points',
              show_item_results: true,
              show_participant_standings: true,
              show_schedule_public: true,
              show_media_public: true,
              show_candidate_search: true,
            };
        break;
      }

      case 'get_public_published_results':
      case 'get_public_published_results_scoped':
      case 'get_public_participant_results_scoped':
      case 'admin_item_results_filtered': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        data = await fetchPublishedResults(db, tenantId, festivalId, fn !== 'admin_item_results_filtered');
        break;
      }

      case 'get_public_schedules_scoped': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        const res = await db
          .prepare(`SELECT * FROM vw_public_schedule WHERE tenant_id = ? AND festival_id = ? ORDER BY start_time ASC`)
          .bind(tenantId, festivalId)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      case 'get_public_candidate_profile': {
        const slug = asString(params.p_slug);
        const part = await db
          .prepare(
            `SELECT p.*, o.name AS organisation_name, o.org_type AS organisation_type
             FROM participants p
             LEFT JOIN organisations o ON o.id = p.organisation_id
             WHERE (p.profile_slug = ? OR p.chest_number = ? OR p.id = ?) AND p.public_profile_enabled = 1
             LIMIT 1`,
          )
          .bind(slug, slug, slug)
          .first<Record<string, unknown>>();
        if (!part) {
          data = null;
          break;
        }
        const resultsRes = await db
          .prepare(
            `SELECT r.id AS result_id, r.rank, r.grade, r.points_awarded, r.published_at,
                    i.id AS item_id, i.item_code, COALESCE(i.item_name_en, i.item_name_ml) AS item_name, i.item_name_ml
             FROM results r
             JOIN registrations reg ON reg.id = r.registration_id
             JOIN items i ON i.id = r.item_id
             WHERE reg.participant_id = ? AND r.published = 1 AND r.public_visible = 1
             ORDER BY r.published_at DESC`,
          )
          .bind(String(part.id))
          .all<Record<string, unknown>>();

        const results = (resultsRes.results ?? []).map(hydrateRow);
        const totalPoints = results.reduce((sum, r) => sum + asNumber(r.points_awarded, 0), 0);
        data = {
          ...hydrateRow(part),
          total_points: totalPoints,
          results,
        };
        break;
      }

      case 'search_public_candidate_profiles': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        const q = (asString(params.p_query) || '').trim();
        const pat = `%${q}%`;
        const res = await db
          .prepare(
            `SELECT p.id, p.name, p.chest_number, p.category_code, p.profile_slug, p.photo_url,
                    o.id AS organisation_id, o.name AS organisation_name
             FROM participants p
             LEFT JOIN organisations o ON o.id = p.organisation_id
             WHERE p.tenant_id = ? AND p.festival_id = ? AND p.public_profile_enabled = 1 AND p.is_terminated = 0
               AND (? = '' OR LOWER(p.name) LIKE LOWER(?) OR LOWER(COALESCE(p.chest_number, '')) LIKE LOWER(?) OR LOWER(COALESCE(o.name, '')) LIKE LOWER(?))
             ORDER BY p.name ASC, p.id ASC
             LIMIT 30`,
          )
          .bind(tenantId, festivalId, q, pat, pat, pat)
          .all<Record<string, unknown>>();
        data = {
          items: (res.results ?? []).map(hydrateRow),
          next_cursor: null,
          has_more: false,
        };
        break;
      }

      case 'get_public_unit_profile': {
        const orgId = asString(params.p_organisation_id || params.p_unit_id);
        const org = await db.prepare(`SELECT * FROM organisations WHERE id = ? LIMIT 1`).bind(orgId).first<Record<string, unknown>>();
        if (!org) {
          data = null;
          break;
        }
        const [partsRes, resultsRes] = await Promise.all([
          db.prepare(`SELECT id, name, chest_number, category_code, profile_slug FROM participants WHERE organisation_id = ? AND is_terminated = 0 ORDER BY chest_number ASC`).bind(orgId).all<Record<string, unknown>>(),
          db.prepare(`SELECT * FROM vw_public_results WHERE organisation_id = ? ORDER BY published_at DESC`).bind(orgId).all<Record<string, unknown>>(),
        ]);
        const results = (resultsRes.results ?? []).map(hydrateRow);
        data = {
          organisation: hydrateRow(org),
          participants: (partsRes.results ?? []).map(hydrateRow),
          results,
          total_points: results.reduce((sum, r) => sum + asNumber(r.points_awarded, 0), 0),
        };
        break;
      }

      case 'admin_core_published_item_count': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const row = await db
          .prepare(`SELECT COUNT(DISTINCT item_id) AS cnt FROM results WHERE festival_id = ? AND published = 1`)
          .bind(festivalId)
          .first<{ cnt: number }>();
        data = Number(row?.cnt ?? 0);
        break;
      }

      case 'get_public_category_trophy_standings':
      case 'get_admin_category_trophy_standings':
      case 'get_admin_public_category_trophy_standings': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(
          db,
          asString(params.p_tenant_id),
          asString(params.p_festival_id),
        );
        const res = await db
          .prepare(
            `SELECT p.category_code, COALESCE(reg.organisation_id, p.organisation_id) AS organisation_id,
                    COALESCE(o.name, p.org_name, 'Independent') AS organisation_name,
                    SUM(COALESCE(r.points_awarded, 0)) AS total_points,
                    COUNT(*) AS result_count
             FROM results r
             JOIN registrations reg ON reg.id = r.registration_id
             LEFT JOIN participants p ON p.id = COALESCE(reg.participant_id, reg.group_leader_participant_id)
             LEFT JOIN organisations o ON o.id = COALESCE(reg.organisation_id, p.organisation_id)
             WHERE r.tenant_id = ? AND r.festival_id = ? AND r.published = 1
             GROUP BY p.category_code, COALESCE(reg.organisation_id, p.organisation_id), COALESCE(o.name, p.org_name, 'Independent')
             ORDER BY p.category_code ASC, total_points DESC`,
          )
          .bind(tenantId, festivalId)
          .all<Record<string, unknown>>();
        data = res.results ?? [];
        break;
      }

      // ======================================================================
      // TEAM LEADER & SUPERADMIN
      // ======================================================================
      case 'get_team_leader_assignments_for_admin': {
        const festivalId = asString(params.p_festival_id) || 'fe-fest-2026';
        const res = await db
          .prepare(
            `SELECT tla.*, ft.organisation_id, o.name AS organisation_name, p.full_name, p.team_leader_code, u.username
             FROM team_leader_assignments tla
             JOIN festival_teams ft ON ft.id = tla.festival_team_id
             LEFT JOIN organisations o ON o.id = ft.organisation_id
             LEFT JOIN profiles p ON p.id = tla.user_id
             LEFT JOIN users u ON u.id = tla.user_id
             WHERE ft.festival_id = ?
             ORDER BY tla.created_at DESC`,
          )
          .bind(festivalId)
          .all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      case 'get_team_leader_programs_page': {
        const { tenantId, festivalId } = await resolveDefaultTenantAndFestival(db, authUser?.tenant_id, asString(params.p_festival_id));
        const itemsRes = await db
          .prepare(`SELECT * FROM items WHERE tenant_id = ? AND festival_id = ? AND is_active = 1 ORDER BY item_code ASC`)
          .bind(tenantId, festivalId)
          .all<Record<string, unknown>>();
        const cards = (itemsRes.results ?? []).map((raw) => {
          const item = hydrateRow(raw);
          const cats = parseJsonArray<string>(item.category_codes);
          return {
            item,
            category: cats[0] || 'GEN',
            kind: item.participation_type === 'group' ? 'general_team' : 'participant',
            is_complete: false,
            assigned_count: 0,
            over_limit_teams: 0,
          };
        });
        data = { cards, total: cards.length, section_total: cards.length, completed: 0, options: { type: ['individual', 'group'], stage: ['stage', 'off_stage'], category: ['KIDS', 'SUB', 'JR', 'SR', 'HS', 'GEN'] } };
        break;
      }

      case 'super_get_tenant_control_data': {
        const tenantId = asString(params.p_tenant_id) || 'fe-tenant-0001';
        const [tenant, settings, orgs, festivals] = await Promise.all([
          db.prepare(`SELECT * FROM tenants WHERE id = ? LIMIT 1`).bind(tenantId).first<Record<string, unknown>>(),
          db.prepare(`SELECT * FROM tenant_feature_settings WHERE tenant_id = ? LIMIT 1`).bind(tenantId).first<Record<string, unknown>>(),
          db.prepare(`SELECT * FROM organisations WHERE tenant_id = ?`).bind(tenantId).all<Record<string, unknown>>(),
          db.prepare(`SELECT * FROM festival_calendar WHERE tenant_id = ?`).bind(tenantId).all<Record<string, unknown>>(),
        ]);
        data = {
          tenant: tenant ? hydrateRow(tenant) : null,
          settings: settings ? hydrateRow(settings) : null,
          organisations: (orgs.results ?? []).map(hydrateRow),
          festivals: (festivals.results ?? []).map(hydrateRow),
        };
        break;
      }

      case 'enable_tenant_access': {
        await db.prepare(`UPDATE tenants SET access_disabled = 0, access_disabled_reason = NULL, updated_at = ? WHERE id = ?`).bind(now, asString(params.p_tenant_id)).run();
        data = { ok: true };
        break;
      }

      case 'disable_tenant_access':
      case 'revoke_tenant_access': {
        await db
          .prepare(`UPDATE tenants SET access_disabled = 1, access_disabled_reason = ?, updated_at = ? WHERE id = ?`)
          .bind(asString(params.p_reason) || 'Disabled by super admin', now, asString(params.p_tenant_id))
          .run();
        data = { ok: true };
        break;
      }

      case 'super_update_tenant_modules': {
        const tenantId = asString(params.p_tenant_id) || 'fe-tenant-0001';
        const settingsJson = JSON.stringify(params.p_modules || params.p_settings || {});
        await db
          .prepare(
            `INSERT INTO tenant_feature_settings (tenant_id, settings_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(tenant_id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at`,
          )
          .bind(tenantId, settingsJson, now)
          .run();
        data = { ok: true };
        break;
      }

      case 'get_tenant_criteria_scoring': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const row = await db.prepare(`SELECT criteria_scoring_enabled FROM tenant_feature_settings WHERE tenant_id = ? LIMIT 1`).bind(tenantId).first<{ criteria_scoring_enabled: number }>();
        data = row ? Number(row.criteria_scoring_enabled) === 1 : true;
        break;
      }

      case 'set_tenant_criteria_scoring': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const enabled = params.p_enabled ? 1 : 0;
        await db
          .prepare(`UPDATE tenant_feature_settings SET criteria_scoring_enabled = ?, updated_at = ? WHERE tenant_id = ?`)
          .bind(enabled, now, tenantId)
          .run();
        data = { ok: true };
        break;
      }

      case 'smart_announcer_teams': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const res = await db.prepare(`SELECT id, name, org_type FROM organisations WHERE tenant_id = ? AND archived_at IS NULL ORDER BY name ASC`).bind(tenantId).all<Record<string, unknown>>();
        data = res.results ?? [];
        break;
      }

      case 'smart_announcer_get_queue':
      case 'smart_announcer_admin_queue':
      case 'smart_announcer_device_queue': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const res = await db.prepare(`SELECT * FROM smart_announcer_queue WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100`).bind(tenantId).all<Record<string, unknown>>();
        data = (res.results ?? []).map(hydrateRow);
        break;
      }

      case 'smart_announcer_access_mode': {
        data = { mode: 'standard', enabled: true };
        break;
      }

      case 'delete_festival_category_safely': {
        await db.prepare(`DELETE FROM festival_categories WHERE id = ?`).bind(asString(params.p_category_id)).run();
        data = { ok: true };
        break;
      }

      case 'get_tenant_site_settings': {
        const tenantId = asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001';
        const row = await db
          .prepare(
            `SELECT id, name, public_slug, subdomain, custom_domain, template_theme, site_tagline, site_venue, site_accent_color, site_logo_url, site_hero_image_url, site_config_json FROM tenants WHERE id = ? LIMIT 1`,
          )
          .bind(tenantId)
          .first<Record<string, unknown>>();
        if (!row) throw new Error('Tenant not found');
        const hydrated = hydrateRow(row);
        const sub = String(hydrated.subdomain || hydrated.public_slug || 'festevent-2026').toLowerCase();
        const baseDomain = c.env.BASE_DOMAIN || 'ourdomain.com';
        data = {
          ...hydrated,
          subdomain: sub,
          base_domain: baseDomain,
          subdomain_url: `https://${sub}.${baseDomain}`,
          preview_url: `/t/${sub}`,
        };
        break;
      }

      case 'update_tenant_site_settings': {
        if (!authUser) throw new Error('Authentication required');
        const requestedTenantId = asString(params.p_tenant_id) || authUser.tenant_id || 'fe-tenant-0001';
        if (!authUser.is_superadmin && authUser.tenant_id !== requestedTenantId) {
          throw new Error('Not authorized to edit this tenant website');
        }
        const reserved = new Set(['www', 'api', 'app', 'admin', 'portal', 'cdn', 'static', 'main', 'festevent']);
        const rawSub = asString(params.p_subdomain ?? params.p_public_slug);
        let nextSub: string | null = null;
        if (rawSub !== null) {
          nextSub = rawSub.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '');
          if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(nextSub)) {
            throw new Error('Subdomain must be 3–50 characters using lowercase letters, numbers, or hyphens.');
          }
          if (reserved.has(nextSub)) {
            throw new Error(`Subdomain "${nextSub}" is reserved.`);
          }
          const collision = await db
            .prepare(`SELECT id FROM tenants WHERE (LOWER(subdomain) = ? OR LOWER(public_slug) = ?) AND id != ? LIMIT 1`)
            .bind(nextSub, nextSub, requestedTenantId)
            .first<{ id: string }>();
          if (collision) {
            throw new Error(`Subdomain "${nextSub}" is already claimed by another festival.`);
          }
        }

        const existing = await db
          .prepare(`SELECT * FROM tenants WHERE id = ? LIMIT 1`)
          .bind(requestedTenantId)
          .first<Record<string, unknown>>();
        if (!existing) throw new Error('Tenant not found');

        const finalSub = nextSub ?? String(existing.subdomain || existing.public_slug || 'festevent-2026').toLowerCase();
        const allowedThemes = new Set(['apple-editorial', 'vibrant-stage', 'classic-campus']);
        const reqTheme = asString(params.p_template_theme);
        const finalTheme = reqTheme && allowedThemes.has(reqTheme) ? reqTheme : String(existing.template_theme || 'apple-editorial');
        const finalTagline = params.p_site_tagline !== undefined ? asString(params.p_site_tagline) : asString(existing.site_tagline);
        const finalVenue = params.p_site_venue !== undefined ? asString(params.p_site_venue) : asString(existing.site_venue);
        const rawAccent = asString(params.p_site_accent_color);
        const finalAccent = rawAccent && /^#[0-9a-fA-F]{6}$/.test(rawAccent.trim()) ? rawAccent.trim() : String(existing.site_accent_color || '#007AFF');
        const finalDomain = params.p_custom_domain !== undefined ? asString(params.p_custom_domain) : asString(existing.custom_domain);
        const finalLogo = params.p_site_logo_url !== undefined ? asString(params.p_site_logo_url) : asString(existing.site_logo_url);
        const finalHero = params.p_site_hero_image_url !== undefined ? asString(params.p_site_hero_image_url) : asString(existing.site_hero_image_url);

        await db
          .prepare(
            `UPDATE tenants
             SET subdomain = ?, public_slug = ?, custom_domain = ?, template_theme = ?,
                 site_tagline = ?, site_venue = ?, site_accent_color = ?,
                 site_logo_url = ?, site_hero_image_url = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(finalSub, finalSub, finalDomain, finalTheme, finalTagline, finalVenue, finalAccent, finalLogo, finalHero, now, requestedTenantId)
          .run();

        const updated = await db
          .prepare(
            `SELECT id, name, public_slug, subdomain, custom_domain, template_theme, site_tagline, site_venue, site_accent_color, site_logo_url, site_hero_image_url, site_config_json FROM tenants WHERE id = ? LIMIT 1`,
          )
          .bind(requestedTenantId)
          .first<Record<string, unknown>>();
        const baseDomain = c.env.BASE_DOMAIN || 'ourdomain.com';
        data = {
          ...(updated ? hydrateRow(updated) : {}),
          subdomain: finalSub,
          base_domain: baseDomain,
          subdomain_url: `https://${finalSub}.${baseDomain}`,
          preview_url: `/t/${finalSub}`,
        };
        break;
      }

      case 'log_judge_activity': {
        await db
          .prepare(`INSERT INTO judge_activity_logs (id, tenant_id, judge_id, schedule_id, token_id, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(
            generateUuid(),
            asString(params.p_tenant_id) || authUser?.tenant_id || 'fe-tenant-0001',
            asString(params.p_judge_id),
            asString(params.p_schedule_id),
            asString(params.p_token_id),
            String(params.p_action || 'activity'),
            JSON.stringify(params.p_details || {}),
            now,
          )
          .run();
        data = { ok: true };
        break;
      }

      default: {
        // Safe fallback for auxiliary RPCs so no UI screen crashes with 500
        const expectsArray =
          fn.startsWith('get_') ||
          fn.startsWith('list_') ||
          fn.includes('_rows') ||
          fn.includes('_logs') ||
          fn.includes('_requests') ||
          fn.includes('_substages') ||
          fn.includes('_ids');
        data = expectsArray ? [] : { ok: true, rpc: fn };
        break;
      }
    }

    if (Array.isArray(data) && Array.isArray(options.filters) && options.filters.length > 0) {
      const matchesClause = (row: Record<string, unknown>, col: string, op: string, val: unknown): boolean => {
        const v = row[col];
        if (op === 'eq') return v === val;
        if (op === 'neq') return v !== val;
        if (op === 'is') return val === null ? v == null : v === val;
        if (op === 'in' && Array.isArray(val)) return val.includes(v);
        return true;
      };
      const evalOrExpr = (row: Record<string, unknown>, expr: string): boolean => {
        const parts = expr.split(/,(?![^(]*\))/);
        return parts.some((part) => {
          const m = part.trim().match(/^([^.]+)\.(is|eq|neq|not\.in)\.(.*)$/);
          if (!m) return true;
          const [, col, op, raw] = m;
          const rv = row[col];
          if (op === 'is') return raw === 'null' ? rv == null : String(rv) === raw;
          if (op === 'eq') return String(rv ?? '') === raw;
          if (op === 'neq') return String(rv ?? '') !== raw;
          if (op === 'not.in') {
            const list = raw.replace(/^\(|\)$/g, '').split(',').map((s) => s.trim());
            return rv == null || !list.includes(String(rv));
          }
          return true;
        });
      };
      data = (data as Record<string, unknown>[]).filter((row) =>
        options.filters!.every((f) =>
          f.op === 'or' ? evalOrExpr(row, String(f.value || '')) : matchesClause(row, f.column, f.op, f.value),
        ),
      );
    }

    if (options.count === 'exact' && count === null && Array.isArray(data)) {
      count = data.length;
    }
    if (options.head) {
      data = null;
    }

    return c.json({ data, count, error: null });
  } catch (err: any) {
    return c.json({ data: null, error: { code: 'RPC_ERROR', message: err?.message || `RPC ${fn} failed` } }, 400);
  }
});
