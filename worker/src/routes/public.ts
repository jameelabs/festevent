import { Hono } from 'hono';
import type { AppContext, D1DatabaseConnection } from '../types';
import { hydrateRow } from './db';
import { ensureTableSchema, withSchemaSyncRetry } from '../utils/schemaSync';
import {
  computeLeaderboardStandings,
  fetchEnrichedFestivalResults,
  normalizeLeaderboardSettingsRow,
} from '../utils/leaderboardRpcs';

export const publicRoutes = new Hono<AppContext>();

const RESERVED_SUBDOMAINS = new Set([
  'www',
  'api',
  'app',
  'admin',
  'portal',
  'cdn',
  'static',
  'main',
  'festevent',
]);

export function extractSubdomainFromHost(rawHost?: string | null, baseDomain?: string): string | null {
  if (!rawHost) return null;
  const host = String(rawHost).split(':')[0].trim().toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
    return null;
  }
  if (host === 'festevent.pages.dev') return null;
  if (/^[0-9a-f]{8}\.festevent\.pages\.dev$/.test(host)) return null;
  if (host === 'main.festevent.pages.dev') return null;

  const cleanBase = (baseDomain || 'festevent.com').trim().toLowerCase().replace(/^\.+/, '');
  if (cleanBase && host === cleanBase) return null;
  if (cleanBase && host.endsWith(`.${cleanBase}`)) {
    const sub = host.slice(0, -1 * (cleanBase.length + 1)).split('.')[0];
    return sub && !RESERVED_SUBDOMAINS.has(sub) ? sub : null;
  }
  if (host.endsWith('.festevent.pages.dev')) {
    const sub = host.slice(0, -'.festevent.pages.dev'.length).split('.')[0];
    return sub && !RESERVED_SUBDOMAINS.has(sub) ? sub : null;
  }

  const parts = host.split('.').filter(Boolean);
  if (parts.length >= 3) {
    const sub = parts[0];
    return sub && !RESERVED_SUBDOMAINS.has(sub) ? sub : null;
  }
  return null;
}

type ScopeOptions = {
  tenantId?: string | null;
  festivalId?: string | null;
  slug?: string | null;
  host?: string | null;
  baseDomain?: string;
  allowDefault?: boolean;
};

async function resolveScope(db: D1DatabaseConnection, opts: ScopeOptions) {
  let tid = opts.tenantId?.trim() || null;
  let fid = opts.festivalId?.trim() || null;
  const cleanHost = opts.host ? String(opts.host).split(':')[0].trim().toLowerCase() : null;
  const slugCandidate =
    opts.slug?.trim().toLowerCase() ||
    extractSubdomainFromHost(cleanHost, opts.baseDomain) ||
    null;

  if (!tid && slugCandidate) {
    const bySlug = await db
      .prepare(
        `SELECT id FROM tenants WHERE access_disabled = 0 AND (LOWER(subdomain) = ? OR LOWER(public_slug) = ?) LIMIT 1`,
      )
      .bind(slugCandidate, slugCandidate)
      .first<{ id: string }>();
    tid = bySlug?.id ?? null;
  }

  if (!tid && cleanHost) {
    const byDomain = await db
      .prepare(`SELECT id FROM tenants WHERE access_disabled = 0 AND LOWER(custom_domain) = ? LIMIT 1`)
      .bind(cleanHost)
      .first<{ id: string }>();
    tid = byDomain?.id ?? null;
  }

  if (!tid && fid) {
    const f = await db
      .prepare(`SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`)
      .bind(fid)
      .first<{ tenant_id: string }>();
    tid = f?.tenant_id ?? null;
  }

  const explicitSlugOrHost = Boolean(opts.slug?.trim() || extractSubdomainFromHost(cleanHost, opts.baseDomain));
  if (!tid && (opts.allowDefault !== false || !explicitSlugOrHost)) {
    const t = await db
      .prepare(`SELECT id FROM tenants WHERE access_disabled = 0 ORDER BY created_at ASC LIMIT 1`)
      .first<{ id: string }>();
    tid = t?.id ?? 'fe-tenant-0001';
  }

  if (!fid && tid) {
    const f = await db
      .prepare(`SELECT id FROM festival_calendar WHERE tenant_id = ? ORDER BY is_active DESC, created_at DESC LIMIT 1`)
      .bind(tid)
      .first<{ id: string }>();
    fid = f?.id ?? null;
  }

  return { tenantId: tid, festivalId: fid, requestedSlug: slugCandidate };
}

function buildIndividualStandings(results: Record<string, any>[]) {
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

  return Array.from(byParticipant.values())
    .sort((a, b) => b.total_points - a.total_points || b.first_places - a.first_places)
    .map((row, idx) => ({ ...row, rank: idx + 1 }));
}

publicRoutes.get('/version', async (c) =>
  withSchemaSyncRetry(c.env.DB, async () => {
    const { tenantId, festivalId } = await resolveScope(c.env.DB, {
      tenantId: c.req.query('tenantId') || c.req.query('tenant_id'),
      festivalId: c.req.query('festivalId') || c.req.query('festival_id'),
      slug: c.req.query('slug') || c.req.query('subdomain'),
      host: c.req.query('host') || c.req.header('X-Forwarded-Host') || c.req.header('Host'),
      baseDomain: c.env.BASE_DOMAIN,
    });
    const rev = await c.env.DB.prepare(
      `SELECT revision, updated_at FROM public_snapshot_revisions WHERE tenant_id = ? AND (festival_id = ? OR festival_id IS NULL) ORDER BY revision DESC LIMIT 1`,
    )
      .bind(tenantId, festivalId)
      .first<{ revision: number; updated_at: string }>();

    const revisionStr = String(rev?.revision ?? 1);
    const updatedAt = rev?.updated_at ?? new Date().toISOString();
    return c.json({
      ok: true,
      tenantId,
      tenant_id: tenantId,
      festivalId,
      festival_id: festivalId,
      revision: revisionStr,
      updatedAt,
      checked_at: new Date().toISOString(),
    });
  }),
);

publicRoutes.get('/snapshot', async (c) =>
  withSchemaSyncRetry(c.env.DB, async () => {
  const { tenantId, festivalId } = await resolveScope(c.env.DB, {
    tenantId: c.req.query('tenantId') || c.req.query('tenant_id'),
    festivalId: c.req.query('festivalId') || c.req.query('festival_id'),
    slug: c.req.query('slug') || c.req.query('subdomain'),
    host: c.req.query('host') || c.req.header('X-Forwarded-Host') || c.req.header('Host'),
    baseDomain: c.env.BASE_DOMAIN,
  });

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `SELECT id, name, org_type, public_slug, subdomain, custom_domain, template_theme, site_tagline, site_venue, site_accent_color, site_logo_url, site_hero_image_url, site_config_json FROM tenants WHERE id = ? LIMIT 1`,
    )
      .bind(tenantId),
  ];
  if (festivalId) {
    await Promise.all([
      ensureTableSchema(c.env.DB, 'festival_calendar'),
      ensureTableSchema(c.env.DB, 'festival_leaderboard_settings'),
    ]);
    statements.push(
      c.env.DB.prepare(`SELECT * FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId),
      c.env.DB.prepare(`SELECT * FROM festival_leaderboard_settings WHERE festival_id = ? LIMIT 1`).bind(festivalId),
      c.env.DB.prepare(`SELECT * FROM vw_public_schedule WHERE tenant_id = ? AND festival_id = ? ORDER BY start_time ASC`).bind(tenantId, festivalId),
      c.env.DB.prepare(`SELECT * FROM vw_public_live_status WHERE tenant_id = ? AND festival_id = ? ORDER BY start_time ASC`).bind(tenantId, festivalId),
    );
  }
  statements.push(
    c.env.DB.prepare(`SELECT revision, updated_at FROM public_snapshot_revisions WHERE tenant_id = ? ORDER BY revision DESC LIMIT 1`).bind(tenantId),
  );
  const batch = await c.env.DB.batch<Record<string, unknown>>(statements);
  let resultIndex = 0;
  const tenant = batch[resultIndex++].results[0] ?? null;
  let festival: Record<string, unknown> | null = null;
  let settingsRaw: Record<string, unknown> | null = null;
  let schedulesRes = { results: [] as Record<string, unknown>[] };
  let liveRes = { results: [] as Record<string, unknown>[] };
  if (festivalId) {
    festival = batch[resultIndex++].results[0] ?? null;
    settingsRaw = batch[resultIndex++].results[0] ?? null;
    schedulesRes = batch[resultIndex++];
    liveRes = batch[resultIndex++];
  }
  const rev = batch[resultIndex].results[0] as { revision: number; updated_at: string } | undefined;

  const hydratedFestival = festival ? hydrateRow(festival) : null;
  const normalizedSettings = normalizeLeaderboardSettingsRow(
    settingsRaw,
    tenantId,
    festivalId,
    hydratedFestival?.level ? String(hydratedFestival.level) : null,
  );
  const [leaderboard, results] = festivalId
    ? await Promise.all([
        computeLeaderboardStandings(c.env.DB, tenantId, festivalId, true, {
          rankingMode: normalizedSettings.ranking_mode,
          itemLimit: normalizedSettings.item_limit,
          applySavedSettings: false,
        }),
        fetchEnrichedFestivalResults(c.env.DB, tenantId, festivalId, {
          publicOnly: true,
          applyPublicResultLimit: true,
          includePublicOrder: true,
        }),
      ])
    : [[], []];
  const individualStandings = buildIndividualStandings(results);

  const revisionNum = Number(rev?.revision ?? 1);
  const generatedAt = rev?.updated_at ?? new Date().toISOString();
  const expiresAt = new Date(Date.now() + 120_000).toISOString();
  const hydratedSchedules = (schedulesRes.results ?? []).map(hydrateRow);

  return c.json({
    ok: true,
    tenant_id: tenantId,
    festival_id: festivalId,
    revision: String(revisionNum),
    generatedAt,
    generated_at: generatedAt,
    expires_at: expiresAt,
    features: {
      public_page: true,
      public_leaderboard: true,
      sections: {
        schedule: true,
        results: true,
        participant_results: true,
        media: true,
      },
    },
    tenant: tenant ? hydrateRow(tenant) : null,
    festival: hydratedFestival,
    settings: normalizedSettings,
    leaderboard,
    publishedResults: results,
    results,
    participant_results: results,
    individualStandings,
    individual_rankings: individualStandings,
    schedules: hydratedSchedules,
    liveStatus: (liveRes.results ?? []).map(hydrateRow),
  });
  }),
);

publicRoutes.get('/tenants', async (c) =>
  withSchemaSyncRetry(c.env.DB, async () => {
  const baseDomain = c.env.BASE_DOMAIN || 'festevent.com';
  const companyName = c.env.COMPANY_NAME || 'JAMEE Labs';

  const tenantsRes = await c.env.DB.prepare(
    `SELECT
       t.id,
       t.name,
       t.org_type,
       COALESCE(NULLIF(t.subdomain, ''), NULLIF(t.public_slug, ''), LOWER(REPLACE(t.id, '_', '-'))) AS subdomain,
       t.public_slug,
       t.custom_domain,
       COALESCE(NULLIF(t.template_theme, ''), 'apple-editorial') AS template_theme,
       t.site_tagline,
       t.site_venue,
       COALESCE(NULLIF(t.site_accent_color, ''), '#007AFF') AS site_accent_color,
       t.site_logo_url,
       fc.id AS festival_id,
       fc.custom_name AS festival_name,
       fc.festival_year,
       fc.start_date,
       fc.end_date,
       (SELECT COUNT(*) FROM results r WHERE r.tenant_id = t.id AND r.published = 1 AND r.public_visible = 1) AS published_results_count,
       (SELECT COUNT(*) FROM organisations o WHERE o.tenant_id = t.id AND o.archived_at IS NULL) AS teams_count,
       (SELECT COUNT(*) FROM schedules s WHERE s.tenant_id = t.id) AS schedules_count,
       (SELECT COUNT(*) FROM participants p WHERE p.tenant_id = t.id) AS participants_count
     FROM tenants t
     LEFT JOIN festival_calendar fc ON fc.id = (
       SELECT id FROM festival_calendar fc2
       WHERE fc2.tenant_id = t.id
       ORDER BY fc2.is_active DESC, fc2.created_at DESC
       LIMIT 1
     )
     WHERE t.access_disabled = 0
     ORDER BY t.created_at ASC`,
  ).all<Record<string, unknown>>();

  const tenants = (tenantsRes.results ?? []).map((row) => {
    const item = hydrateRow(row);
    const sub = String(item.subdomain || item.public_slug || 'festival').toLowerCase();
    return {
      ...item,
      subdomain: sub,
      subdomain_url: `https://${baseDomain}/${encodeURIComponent(sub)}`,
      preview_path: `/${encodeURIComponent(sub)}`,
    };
  });

  return c.json({
    ok: true,
    baseDomain,
    companyName,
    tenants,
  });
  }),
);

publicRoutes.get('/tenant-site', async (c) =>
  withSchemaSyncRetry(c.env.DB, async () => {
  const baseDomain = c.env.BASE_DOMAIN || 'festevent.com';
  const companyName = c.env.COMPANY_NAME || 'JAMEE Labs';

  const { tenantId, festivalId, requestedSlug } = await resolveScope(c.env.DB, {
    tenantId: c.req.query('tenantId') || c.req.query('tenant_id'),
    festivalId: c.req.query('festivalId') || c.req.query('festival_id'),
    slug: c.req.query('slug') || c.req.query('subdomain'),
    host: c.req.query('host') || c.req.header('X-Forwarded-Host') || c.req.header('Host'),
    baseDomain,
    allowDefault: false,
  });

  if (!tenantId) {
    return c.json(
      {
        ok: false,
        error: 'TENANT_NOT_FOUND',
        requestedSlug,
        baseDomain,
        companyName,
        message: 'No festival workspace is mapped to this subdomain yet.',
      },
      404,
    );
  }

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `SELECT id, name, org_type, public_slug, subdomain, custom_domain, template_theme, site_tagline, site_venue, site_accent_color, site_logo_url, site_hero_image_url, site_config_json FROM tenants WHERE id = ? AND access_disabled = 0 LIMIT 1`,
    )
      .bind(tenantId),
  ];
  await ensureTableSchema(c.env.DB, 'generated_assets');
  if (festivalId) {
    await Promise.all([
      ensureTableSchema(c.env.DB, 'festival_calendar'),
      ensureTableSchema(c.env.DB, 'festival_leaderboard_settings'),
    ]);
    statements.push(
      c.env.DB.prepare(`SELECT * FROM festival_calendar WHERE id = ? LIMIT 1`).bind(festivalId),
      c.env.DB.prepare(`SELECT * FROM festival_leaderboard_settings WHERE festival_id = ? LIMIT 1`).bind(festivalId),
      c.env.DB.prepare(`SELECT * FROM vw_public_schedule WHERE tenant_id = ? AND festival_id = ? ORDER BY start_time ASC`).bind(tenantId, festivalId),
      c.env.DB.prepare(`SELECT * FROM vw_public_live_status WHERE tenant_id = ? AND festival_id = ? ORDER BY start_time ASC`).bind(tenantId, festivalId),
    );
  }
  statements.push(
    c.env.DB.prepare(
      `SELECT * FROM generated_assets WHERE tenant_id = ? AND (festival_id = ? OR festival_id IS NULL) AND public_visible = 1 ORDER BY created_at DESC LIMIT 60`,
    )
      .bind(tenantId, festivalId),
    c.env.DB.prepare(`SELECT COUNT(*) AS count FROM organisations WHERE tenant_id = ? AND archived_at IS NULL`).bind(tenantId),
    c.env.DB.prepare(`SELECT COUNT(*) AS count FROM participants WHERE tenant_id = ?`).bind(tenantId),
    c.env.DB.prepare(`SELECT revision, updated_at FROM public_snapshot_revisions WHERE tenant_id = ? ORDER BY revision DESC LIMIT 1`).bind(tenantId),
  );
  const batch = await c.env.DB.batch<Record<string, unknown>>(statements);
  let resultIndex = 0;
  const tenantRaw = batch[resultIndex++].results[0] ?? null;
  let festivalRaw: Record<string, unknown> | null = null;
  let settingsRaw: Record<string, unknown> | null = null;
  let schedulesRes = { results: [] as Record<string, unknown>[] };
  let liveRes = { results: [] as Record<string, unknown>[] };
  if (festivalId) {
    festivalRaw = batch[resultIndex++].results[0] ?? null;
    settingsRaw = batch[resultIndex++].results[0] ?? null;
    schedulesRes = batch[resultIndex++];
    liveRes = batch[resultIndex++];
  }
  const mediaRes = batch[resultIndex++];
  const orgCount = batch[resultIndex++].results[0] as { count: number } | undefined;
  const partCount = batch[resultIndex++].results[0] as { count: number } | undefined;
  const rev = batch[resultIndex].results[0] as { revision: number; updated_at: string } | undefined;

  if (!tenantRaw) {
    return c.json(
      {
        ok: false,
        error: 'TENANT_NOT_FOUND',
        requestedSlug,
        baseDomain,
        companyName,
      },
      404,
    );
  }

  const tenant = hydrateRow(tenantRaw);
  const slug = String(tenant.subdomain || tenant.public_slug || requestedSlug || 'festival').toLowerCase();
  const hydratedFestival = festivalRaw ? hydrateRow(festivalRaw) : null;
  const normalizedSettings = normalizeLeaderboardSettingsRow(
    settingsRaw,
    tenantId,
    festivalId,
    hydratedFestival?.level ? String(hydratedFestival.level) : null,
  );
  const [leaderboard, results] = festivalId
    ? await Promise.all([
        computeLeaderboardStandings(c.env.DB, tenantId, festivalId, true, {
          rankingMode: normalizedSettings.ranking_mode,
          itemLimit: normalizedSettings.item_limit,
          applySavedSettings: false,
        }),
        fetchEnrichedFestivalResults(c.env.DB, tenantId, festivalId, {
          publicOnly: true,
          applyPublicResultLimit: true,
          includePublicOrder: true,
        }),
      ])
    : [[], []];
  const schedules = (schedulesRes.results ?? []).map(hydrateRow);
  const individualStandings = buildIndividualStandings(results);
  const liveStatus = (liveRes.results ?? []).map(hydrateRow);

  return c.json({
    ok: true,
    baseDomain,
    companyName,
    subdomainUrl: `https://${baseDomain}/${encodeURIComponent(slug)}`,
    previewPath: `/${encodeURIComponent(slug)}`,
    revision: Number(rev?.revision ?? 1),
    generatedAt: rev?.updated_at ?? new Date().toISOString(),
    tenant: {
      ...tenant,
      subdomain: slug,
    },
    festival: hydratedFestival,
    settings: normalizedSettings,
    stats: {
      teams: Number(orgCount?.count ?? leaderboard.length ?? 0),
      participants: Number(partCount?.count ?? 0),
      publishedResults: results.length,
      schedules: schedules.length,
      liveSessions: schedules.filter((s) => String(s.status || '').toLowerCase() === 'ongoing').length,
    },
    leaderboard,
    publishedResults: results,
    individualStandings,
    schedules,
    liveStatus,
    media: (mediaRes.results ?? []).map(hydrateRow),
  });
  }),
);

publicRoutes.get('/media', async (c) =>
  withSchemaSyncRetry(c.env.DB, async () => {
    const { tenantId, festivalId } = await resolveScope(c.env.DB, {
      tenantId: c.req.query('tenantId') || c.req.query('tenant_id'),
      festivalId: c.req.query('festivalId') || c.req.query('festival_id'),
      slug: c.req.query('slug') || c.req.query('subdomain'),
      host: c.req.query('host') || c.req.header('X-Forwarded-Host') || c.req.header('Host'),
      baseDomain: c.env.BASE_DOMAIN,
    });
    const res = await c.env.DB.prepare(
      `SELECT * FROM generated_assets WHERE tenant_id = ? AND (festival_id = ? OR festival_id IS NULL) AND public_visible = 1 ORDER BY created_at DESC LIMIT 100`,
    )
      .bind(tenantId, festivalId)
      .all<Record<string, unknown>>();
    return c.json({
      ok: true,
      items: (res.results ?? []).map(hydrateRow),
    });
  }),
);

publicRoutes.get('/campus-category-standings', async (c) =>
  withSchemaSyncRetry(c.env.DB, async () => {
    const { tenantId, festivalId } = await resolveScope(c.env.DB, {
      tenantId: c.req.query('tenantId') || c.req.query('tenant_id'),
      festivalId: c.req.query('festivalId') || c.req.query('festival_id'),
      slug: c.req.query('slug') || c.req.query('subdomain'),
      host: c.req.query('host') || c.req.header('X-Forwarded-Host') || c.req.header('Host'),
      baseDomain: c.env.BASE_DOMAIN,
    });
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
  }),
);
