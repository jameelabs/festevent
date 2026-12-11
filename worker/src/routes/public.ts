import { Hono } from 'hono';
import type { AppContext } from '../types';
import { hydrateRow } from './db';

export const publicRoutes = new Hono<AppContext>();

async function resolveScope(db: D1Database, tenantId?: string | null, festivalId?: string | null) {
  let tid = tenantId || null;
  let fid = festivalId || null;
  if (!tid && fid) {
    const f = await db.prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`).bind(fid).first<{ tenant_id: string }>();
    tid = f?.tenant_id ?? null;
  }
  if (!tid) {
    const t = await db.prepare(`SELECT id FROM tenants WHERE access_disabled = 0 ORDER BY created_at ASC LIMIT 1`).first<{ id: string }>();
    tid = t?.id ?? 'fe-tenant-0001';
  }
  if (!fid && tid) {
    const f = await db.prepare(`SELECT id FROM festival_calendar WHERE tenant_id = ? ORDER BY is_active DESC, created_at DESC LIMIT 1`).bind(tid).first<{ id: string }>();
    fid = f?.id ?? 'fe-fest-2026';
  }
  return { tenantId: tid, festivalId: fid };
}

publicRoutes.get('/version', async (c) => {
  const { tenantId, festivalId } = await resolveScope(c.env.DB, c.req.query('tenantId'), c.req.query('festivalId'));
  const rev = await c.env.DB.prepare(
    `SELECT revision, updated_at FROM public_snapshot_revisions WHERE tenant_id = ? AND (festival_id = ? OR festival_id IS NULL) ORDER BY revision DESC LIMIT 1`,
  )
    .bind(tenantId, festivalId)
    .first<{ revision: number; updated_at: string }>();

  return c.json({
    ok: true,
    tenantId,
    festivalId,
    revision: Number(rev?.revision ?? 1),
    updatedAt: rev?.updated_at ?? new Date().toISOString(),
  });
});

publicRoutes.get('/snapshot', async (c) => {
  const { tenantId, festivalId } = await resolveScope(c.env.DB, c.req.query('tenantId'), c.req.query('festivalId'));

  const [tenant, festival, settings, leaderboardRes, resultsRes, schedulesRes, liveRes, rev] = await Promise.all([
    c.env.DB.prepare(`SELECT id, name, org_type, public_slug FROM tenants WHERE id = ? LIMIT 1`).bind(tenantId).first<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId).first<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM festival_leaderboard_settings WHERE festival_id = ? LIMIT 1`).bind(festivalId).first<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM vw_public_leaderboard WHERE tenant_id = ? AND festival_id = ? ORDER BY total_points DESC, first_place_count DESC`).bind(tenantId, festivalId).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM vw_public_results WHERE tenant_id = ? AND festival_id = ? ORDER BY published_at DESC, rank ASC`).bind(tenantId, festivalId).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM vw_public_schedule WHERE tenant_id = ? AND festival_id = ? ORDER BY start_time ASC`).bind(tenantId, festivalId).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM vw_public_live_status WHERE tenant_id = ? AND festival_id = ? ORDER BY start_time ASC`).bind(tenantId, festivalId).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT revision, updated_at FROM public_snapshot_revisions WHERE tenant_id = ? ORDER BY revision DESC LIMIT 1`).bind(tenantId).first<{ revision: number; updated_at: string }>(),
  ]);

  const results = (resultsRes.results ?? []).map(hydrateRow);

  // Compute individual top scorers from published individual results
  const byParticipant = new Map<string, Record<string, any>>();
  for (const r of results) {
    if (r.is_group || !r.participant_id) continue;
    const pid = String(r.participant_id);
    const cur = byParticipant.get(pid) ?? {
      participant_id: pid,
      participant_name: String(r.participant_name || 'Participant'),
      chest_number: String(r.chest_number || ''),
      organisation_id: r.organisation_id ?? null,
      organisation_name: String(r.organisation_name || 'Independent'),
      category_code: String(r.participant_category_code || 'GEN'),
      profile_slug: r.participant_profile_slug ?? null,
      total_points: 0,
      result_count: 0,
      first_places: 0,
      second_places: 0,
      third_places: 0,
      grade_a_plus_count: 0,
      grade_a_count: 0,
      grade_b_count: 0,
      grade_c_count: 0,
    };
    cur.total_points += Number(r.points_awarded || 0);
    cur.result_count += 1;
    if (Number(r.rank) === 1) cur.first_places += 1;
    if (Number(r.rank) === 2) cur.second_places += 1;
    if (Number(r.rank) === 3) cur.third_places += 1;
    const g = String(r.grade || '').toUpperCase();
    if (g === 'A+') cur.grade_a_plus_count += 1;
    else if (g === 'A') cur.grade_a_count += 1;
    else if (g === 'B') cur.grade_b_count += 1;
    else if (g === 'C') cur.grade_c_count += 1;
    byParticipant.set(pid, cur);
  }

  const individualStandings = Array.from(byParticipant.values())
    .sort((a, b) => b.total_points - a.total_points || b.first_places - a.first_places)
    .map((row, idx) => ({ ...row, rank: idx + 1 }));

  return c.json({
    ok: true,
    revision: Number(rev?.revision ?? 1),
    generatedAt: rev?.updated_at ?? new Date().toISOString(),
    tenant: tenant ? hydrateRow(tenant) : null,
    festival: festival ? hydrateRow(festival) : null,
    settings: settings ? hydrateRow(settings) : { public_enabled: true, ranking_mode: 'points' },
    leaderboard: (leaderboardRes.results ?? []).map(hydrateRow),
    publishedResults: results,
    individualStandings,
    schedules: (schedulesRes.results ?? []).map(hydrateRow),
    liveStatus: (liveRes.results ?? []).map(hydrateRow),
  });
});

publicRoutes.get('/media', async (c) => {
  const { tenantId, festivalId } = await resolveScope(c.env.DB, c.req.query('tenantId'), c.req.query('festivalId'));
  const res = await c.env.DB.prepare(
    `SELECT * FROM generated_assets WHERE tenant_id = ? AND (festival_id = ? OR festival_id IS NULL) AND public_visible = 1 ORDER BY created_at DESC LIMIT 100`,
  )
    .bind(tenantId, festivalId)
    .all<Record<string, unknown>>();
  return c.json({
    ok: true,
    items: (res.results ?? []).map(hydrateRow),
  });
});

publicRoutes.get('/campus-category-standings', async (c) => {
  const { tenantId, festivalId } = await resolveScope(c.env.DB, c.req.query('tenantId'), c.req.query('festivalId'));
  const res = await c.env.DB.prepare(
    `SELECT p.category_code, COALESCE(reg.organisation_id, p.organisation_id) AS organisation_id,
            COALESCE(o.name, p.org_name, 'Independent') AS organisation_name,
            SUM(COALESCE(r.points_awarded, 0)) AS total_points,
            COUNT(*) AS result_count
     FROM results r
     JOIN registrations reg ON reg.id = r.registration_id
     LEFT JOIN participants p ON p.id = COALESCE(reg.participant_id, reg.group_leader_participant_id)
     LEFT JOIN organisations o ON o.id = COALESCE(reg.organisation_id, p.organisation_id)
     WHERE r.tenant_id = ? AND r.festival_id = ? AND r.published = 1 AND r.public_visible = 1
     GROUP BY p.category_code, COALESCE(reg.organisation_id, p.organisation_id), COALESCE(o.name, p.org_name, 'Independent')
     ORDER BY p.category_code ASC, total_points DESC`,
  )
    .bind(tenantId, festivalId)
    .all<Record<string, unknown>>();

  return c.json({
    ok: true,
    tenantId,
    festivalId,
    standings: res.results ?? [],
  });
});
