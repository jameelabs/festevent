import { isLegacyGeneralCategoryCode } from './generalCategory';

export interface RawJudgeMark {
  id?: string;
  judge_id?: string | null;
  registration_id?: string | null;
  total_mark?: number | string | null;
  max_mark_snapshot?: number | string | null;
  is_final?: boolean | number | string | null;
  is_draft?: boolean | number | string | null;
  judges?: { name?: string | null } | null;
  judge_name?: string | null;
}

export interface JudgeSummaryEntry {
  judge_id: string;
  judge_name: string;
  total_entries: number;
  final_entries: number;
}

export interface RegistrationMarkSummary {
  rawAverage: number;
  percentageAverage: number;
  commonMaximum: number | null;
  count: number;
  isDraftOnly: boolean;
}

export function isMarkFinalized(mark: Pick<RawJudgeMark, 'is_final'> | null | undefined): boolean {
  if (!mark) return false;
  const val = mark.is_final;
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    return clean === '1' || clean === 'true';
  }
  return false;
}

/**
 * Keeps every non-rejected registration that is verified with a code letter,
 * OR already has a code letter assigned, OR already has at least one judge mark
 * recorded — preventing judge-scored participants from disappearing in Result Entry.
 */
export function filterEligibleResultRegistrations<
  T extends { id: string; status?: string | null; is_verified?: boolean | number | null; code_letter?: string | null }
>(
  registrations: T[] | null | undefined,
  markEntries: RawJudgeMark[] | null | undefined,
): T[] {
  const scoredRegIds = new Set(
    (markEntries ?? [])
      .map((m) => String(m?.registration_id ?? '').trim())
      .filter(Boolean),
  );

  return (registrations ?? []).filter((reg) => {
    if (!reg?.id) return false;
    if (String(reg.status ?? '').toLowerCase() === 'rejected') return false;
    const hasCode = Boolean(String(reg.code_letter ?? '').trim());
    const hasMark = scoredRegIds.has(String(reg.id));
    const isVerified = reg.is_verified === true || reg.is_verified === 1;
    return hasMark || hasCode || isVerified;
  });
}

/**
 * Merges assigned judges from `get_judge_submission_summary` with any judge who
 * submitted marks in `mark_entries` (e.g., via access token) so no judge's scores
 * are ever dropped from readiness or averages.
 */
export function deriveEffectiveJudgeSummary(
  judgeSummary: Record<string, any>[] | null | undefined,
  markEntries: RawJudgeMark[] | null | undefined,
): JudgeSummaryEntry[] {
  const byJudge = new Map<string, JudgeSummaryEntry>();

  for (const row of judgeSummary ?? []) {
    const id = String(row?.judge_id ?? '').trim();
    if (!id) continue;
    byJudge.set(id, {
      judge_id: id,
      judge_name: String(row?.judge_name ?? 'Judge').trim() || 'Judge',
      total_entries: Number(row?.total_entries ?? 0) || 0,
      final_entries: Number(row?.final_entries ?? 0) || 0,
    });
  }

  for (const mark of markEntries ?? []) {
    const id = String(mark?.judge_id ?? '').trim();
    if (!id) continue;
    const existing = byJudge.get(id);
    const resolvedName =
      String(mark?.judges?.name ?? mark?.judge_name ?? '').trim() ||
      existing?.judge_name ||
      'Judge';
    if (!existing) {
      byJudge.set(id, {
        judge_id: id,
        judge_name: resolvedName,
        total_entries: 1,
        final_entries: isMarkFinalized(mark) ? 1 : 0,
      });
    } else if (!existing.judge_name || existing.judge_name === 'Judge') {
      existing.judge_name = resolvedName;
    }
  }

  // Recompute counts directly from markEntries when available so counts always match rendered rows
  if ((markEntries ?? []).length > 0) {
    const totals = new Map<string, Set<string>>();
    const finals = new Map<string, Set<string>>();
    for (const mark of markEntries ?? []) {
      const jid = String(mark?.judge_id ?? '').trim();
      const rid = String(mark?.registration_id ?? '').trim();
      if (!jid || !rid) continue;
      if (!totals.has(jid)) totals.set(jid, new Set());
      totals.get(jid)!.add(rid);
      if (isMarkFinalized(mark)) {
        if (!finals.has(jid)) finals.set(jid, new Set());
        finals.get(jid)!.add(rid);
      }
    }
    for (const [jid, entry] of byJudge.entries()) {
      entry.total_entries = Math.max(entry.total_entries, totals.get(jid)?.size ?? 0);
      entry.final_entries = Math.max(entry.final_entries, finals.get(jid)?.size ?? 0);
    }
  }

  return Array.from(byJudge.values()).sort((a, b) => a.judge_name.localeCompare(b.judge_name));
}

/**
 * Computes score average and percentage for a participant from judge marks.
 * Uses finalized marks when present; falls back to saved draft marks (flagged
 * with `isDraftOnly: true`) so admins can preview judge scores immediately.
 */
export function computeRegistrationMarkSummary(
  marks: RawJudgeMark[] | null | undefined,
): RegistrationMarkSummary | null {
  const validAll = (marks ?? []).filter((entry) => {
    const total = Number(entry?.total_mark);
    const max = Number(entry?.max_mark_snapshot ?? 100);
    return Number.isFinite(total) && Number.isFinite(max) && max > 0;
  });
  if (validAll.length === 0) return null;

  const finalized = validAll.filter((e) => isMarkFinalized(e));
  const chosen = finalized.length > 0 ? finalized : validAll;
  const isDraftOnly = finalized.length === 0;

  const rawAverage =
    chosen.reduce((sum, entry) => sum + Number(entry.total_mark ?? 0), 0) / chosen.length;
  const percentageAverage =
    chosen.reduce((sum, entry) => {
      const max = Number(entry.max_mark_snapshot ?? 100);
      return sum + (Number(entry.total_mark ?? 0) / max) * 100;
    }, 0) / chosen.length;
  const maxima = Array.from(new Set(chosen.map((entry) => Number(entry.max_mark_snapshot ?? 100))));

  return {
    rawAverage: Math.round(rawAverage * 100) / 100,
    percentageAverage: Math.round(percentageAverage * 100) / 100,
    commonMaximum: maxima.length === 1 ? maxima[0] : null,
    count: chosen.length,
    isDraftOnly,
  };
}

/**
 * Resolves the effective tenant ID for public pages so anonymous visitors
 * without `?tenantId=` automatically inherit the tenant resolved by public settings.
 */
export function resolveEffectivePublicTenantId(
  queryTenantId?: string | string[] | null,
  settingsTenantId?: string | null,
  authTenantId?: string | null,
): string | null {
  const fromQuery = (Array.isArray(queryTenantId) ? queryTenantId[0] : queryTenantId)?.trim() || null;
  const fromSettings = settingsTenantId?.trim() || null;
  const fromAuth = authTenantId?.trim() || null;
  return fromQuery || fromSettings || fromAuth || null;
}

/**
 * Filters public schedules across ALL valid festival dates (no hardcoded date lock),
 * supporting search, category, and optional day filtering.
 */
export function filterPublicSchedulesByQuery<T extends Record<string, any>>(
  schedules: T[] | null | undefined,
  searchQuery: string,
  categoryFilter: string,
  dayFilter = 'All',
): T[] {
  const cleanSearch = searchQuery.trim().toLowerCase();
  return (schedules ?? []).filter((s) => {
    if (!s) return false;
    if (dayFilter !== 'All' && s.start_time && !Number.isNaN(Date.parse(s.start_time))) {
      const localDay = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(s.start_time));
      if (localDay !== dayFilter) return false;
    }

    const itemName =
      s.items?.item_name_en ||
      s.items?.item_name_ml ||
      s.item_name_en ||
      s.item_name_ml ||
      s.items?.item_code ||
      s.item_code ||
      'Scheduled Event';
    const venueName = s.venues?.name || s.venue_name || 'Stage';
    const itemCode = s.items?.item_code || s.item_code || '';

    const matchesSearch = cleanSearch
      ? String(itemName).toLowerCase().includes(cleanSearch) ||
        String(itemCode).toLowerCase().includes(cleanSearch) ||
        String(venueName).toLowerCase().includes(cleanSearch)
      : true;

    const cats: string[] = Array.isArray(s.items?.category_codes)
      ? s.items.category_codes
      : Array.isArray(s.category_codes)
        ? s.category_codes
        : [];
    const matchesCategory =
      categoryFilter === 'All'
        ? true
        : isLegacyGeneralCategoryCode(categoryFilter)
          ? cats.some(isLegacyGeneralCategoryCode)
          : cats.includes(categoryFilter);

    return matchesSearch && matchesCategory;
  });
}

export interface NormalizedPublicSnapshot {
  tenant_id: string;
  festival_id: string | null;
  revision: string | null;
  generated_at: string;
  expires_at: string;
  features: {
    public_page: boolean;
    public_leaderboard: boolean;
    sections: { schedule: boolean; results: boolean; participant_results: boolean; media: boolean };
  };
  settings: any;
  leaderboard: any[];
  results: any[];
  participant_results: any[];
  individual_rankings: any[];
  category_top_scorers: any[];
  schedules: any[];
}

/**
 * Normalizes public snapshot responses from both Cloudflare Pages Functions
 * (snake_case) and the Workers API (camelCase) so web and mobile clients
 * never reject valid snapshots on revision type or field naming differences.
 */
export function normalizePublicSnapshotPayload(
  raw: Record<string, any> | null | undefined,
  fallbackTenantId?: string | null,
): NormalizedPublicSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;

  const tenantId = String(
    raw.tenant_id || raw.tenantId || raw.tenant?.id || raw.settings?.tenant_id || fallbackTenantId || '',
  ).trim();
  if (!tenantId) return null;

  const festivalId =
    raw.festival_id ||
    raw.festivalId ||
    raw.festival?.id ||
    raw.settings?.festival_id ||
    null;

  const revision =
    raw.revision === null || raw.revision === undefined
      ? null
      : String(raw.revision);

  const nowIso = new Date().toISOString();
  const generatedAt = String(raw.generated_at || raw.generatedAt || nowIso);
  const expiresAt = String(
    raw.expires_at || raw.expiresAt || new Date(Date.now() + 120_000).toISOString(),
  );

  const rawFeatures = raw.features ?? {};
  const rawSections = rawFeatures.sections ?? {};
  const features = {
    public_page: rawFeatures.public_page !== false,
    public_leaderboard: rawFeatures.public_leaderboard !== false,
    sections: {
      schedule: rawSections.schedule !== false,
      results: rawSections.results !== false,
      participant_results: rawSections.participant_results !== false,
      media: rawSections.media !== false,
    },
  };

  const rawResults = Array.isArray(raw.results)
    ? raw.results
    : Array.isArray(raw.publishedResults)
      ? raw.publishedResults
      : [];

  const results = rawResults.map((row: any, idx: number) => {
    const categoryCodes: string[] = Array.isArray(row?.item_category_codes)
      ? row.item_category_codes.filter(Boolean).map(String)
      : Array.isArray(row?.category_codes)
        ? row.category_codes.filter(Boolean).map(String)
        : row?.category_code
          ? [String(row.category_code)]
          : row?.category_name
            ? [String(row.category_name)]
            : [];
    const rankNum = row?.rank ?? row?.position ?? null;
    return {
      ...row,
      result_id: String(row?.result_id || row?.id || `res-${idx}`),
      item_id: row?.item_id || row?.itemId || null,
      item_name: row?.item_name || row?.item_name_en || row?.itemName || 'Published item',
      item_name_ml: row?.item_name_ml || null,
      item_category_codes: categoryCodes,
      participant_category_code: row?.participant_category_code || row?.category_code || row?.category_name || null,
      participant_id: row?.participant_id || row?.participantId || null,
      participant_name: row?.participant_name || row?.participantName || row?.chest_number || 'Published participant',
      chest_number: row?.chest_number || row?.chest_no || null,
      organisation_id: row?.organisation_id || row?.unit_id || row?.team_id || null,
      organisation_name: row?.organisation_name || row?.unit_name || row?.team_name || 'Team',
      rank: rankNum === null || rankNum === undefined ? null : Number(rankNum),
      points_awarded: Number(row?.points_awarded ?? row?.points ?? 0) || 0,
      grade: row?.grade || null,
      is_group: Boolean(row?.is_group),
      published_at: row?.published_at || row?.created_at || generatedAt,
    };
  });

  const participantResults = Array.isArray(raw.participant_results)
    ? raw.participant_results.map((row: any, idx: number) => ({
        ...row,
        result_id: String(row?.result_id || row?.id || `pres-${idx}`),
        item_category_codes: Array.isArray(row?.item_category_codes) ? row.item_category_codes : [],
        organisation_name: row?.organisation_name || row?.unit_name || 'Team',
        points_awarded: Number(row?.points_awarded ?? row?.points ?? 0) || 0,
      }))
    : results;

  const individualRankings = Array.isArray(raw.individual_rankings)
    ? raw.individual_rankings
    : Array.isArray(raw.individualStandings)
      ? raw.individualStandings
      : [];

  const rawLeaderboard = Array.isArray(raw.leaderboard) ? raw.leaderboard : [];
  const leaderboard = rawLeaderboard.map((row: any, idx: number) => ({
    ...row,
    organisation_id: row?.organisation_id || row?.unit_id || row?.id || `org-${idx}`,
    organisation_name: row?.organisation_name || row?.unit_name || row?.name || `Team ${idx + 1}`,
    total_points: Number(row?.total_points ?? row?.points ?? 0) || 0,
    result_count: Number(row?.result_count ?? row?.results_count ?? ((Number(row?.gold_count ?? 0) + Number(row?.silver_count ?? 0) + Number(row?.bronze_count ?? 0)) || 0)) || 0,
    first_place_count: Number(row?.first_place_count ?? row?.gold_count ?? 0) || 0,
  }));

  const rawSchedules = Array.isArray(raw.schedules) ? raw.schedules : [];
  const schedules = rawSchedules.map((sch: any) => {
    const catCodes = Array.isArray(sch?.items?.category_codes)
      ? sch.items.category_codes
      : Array.isArray(sch?.category_codes)
        ? sch.category_codes
        : sch?.category_name
          ? [String(sch.category_name)]
          : [];
    return {
      ...sch,
      items: sch?.items ?? {
        item_name_en: sch?.item_name || sch?.item_name_en || 'Scheduled Event',
        item_name_ml: sch?.item_name_ml || null,
        item_code: sch?.item_code || '',
        category_codes: catCodes,
      },
      venues: sch?.venues ?? {
        name: sch?.stage_name || sch?.venue_name || 'Stage',
      },
    };
  });

  const normalizedSettings = raw.settings
    ? {
        ...raw.settings,
        tenant_id: raw.settings.tenant_id || tenantId,
        festival_id: raw.settings.festival_id || festivalId,
        public_festival_name:
          raw.settings.public_festival_name ||
          raw.settings.festival_name ||
          raw.festival?.name ||
          raw.tenant?.name ||
          'Festival',
        is_public_enabled:
          raw.settings.is_public_enabled ??
          raw.settings.public_leaderboard_enabled ??
          raw.settings.public_visibility ??
          true,
      }
    : null;

  return {
    tenant_id: tenantId,
    festival_id: festivalId ? String(festivalId) : null,
    revision,
    generated_at: generatedAt,
    expires_at: expiresAt,
    features,
    settings: normalizedSettings,
    leaderboard,
    results,
    participant_results: participantResults,
    individual_rankings: individualRankings,
    category_top_scorers: Array.isArray(raw.category_top_scorers) ? raw.category_top_scorers : [],
    schedules,
  };
}

