export interface NormalizedTeamLeaderAssignment {
  id: string;
  assignment_id: string;
  festival_team_id: string | null;
  organisation_id: string | null;
  user_id: string | null;
  team_name: string;
  organisation_name: string;
  leader_name: string;
  full_name: string;
  leader_code: string | null;
  team_leader_code: string | null;
  leader_email: string | null;
  username: string | null;
  password_state: string;
  status: string;
  is_active: boolean;
  created_at?: string | null;
  [key: string]: unknown;
}

export interface NormalizedStageContext {
  tenant_id: string;
  festival_id: string;
  festival_name: string;
  festival_level: string | null;
}

const CATEGORY_ALIAS_MAP: Record<string, string> = {
  LP: 'LP',
  LOWER_PRIMARY: 'LP',
  LOWERPRIMARY: 'LP',
  UP: 'UP',
  UPPER_PRIMARY: 'UP',
  UPPERPRIMARY: 'UP',
  SBJ: 'SUB_JUNIOR',
  SUB: 'SUB_JUNIOR',
  SUB_JUNIOR: 'SUB_JUNIOR',
  SUBJUNIOR: 'SUB_JUNIOR',
  KIDS: 'KIDS',
  KID: 'KIDS',
  JR: 'JUNIOR',
  JUNIOR: 'JUNIOR',
  JNR: 'JUNIOR',
  SR: 'SENIOR',
  SENIOR: 'SENIOR',
  SNR: 'SENIOR',
  HS: 'HS',
  HIGH_SCHOOL: 'HS',
  HIGHSCHOOL: 'HS',
  HSS: 'HSS',
  HIGHER_SECONDARY: 'HSS',
  HIGHERSECONDARY: 'HSS',
  GEN: 'GEN',
  GN: 'GEN',
  GENERAL: 'GEN',
  GENERAL_SINGLE: 'GEN',
  GENERAL_GROUP: 'GEN',
  GEN_SINGLE: 'GEN',
  GEN_GROUP: 'GEN',
  GS: 'GEN',
  GG: 'GEN',
  OPEN: 'GEN',
  ALL: 'GEN',
};

/**
 * Strips UI display sentinel strings like "All categories", "All types",
 * "All stages", "All statuses", "all", or blank strings so RPC endpoints never
 * filter out every row when no user filter is selected.
 */
export function normalizeRpcFilterParam(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'all' || lower.startsWith('all ') || lower === 'any' || lower === 'none') {
    return null;
  }
  return trimmed;
}

/**
 * Normalizes category codes across abbreviated and full forms (e.g. JR <-> JUNIOR).
 */
export function normalizeCategoryAlias(code: string | null | undefined): string {
  const cleaned = String(code ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (!cleaned) return '';
  return CATEGORY_ALIAS_MAP[cleaned] ?? cleaned;
}

export function isGeneralCategoryCode(code: string | null | undefined): boolean {
  return normalizeCategoryAlias(code) === 'GEN';
}

export function categoriesMatch(
  participantCategory: string | null | undefined,
  targetCategory: string | null | undefined,
): boolean {
  const targetNorm = normalizeCategoryAlias(targetCategory);
  if (!targetNorm || targetNorm === 'GEN') return true;
  const participantNorm = normalizeCategoryAlias(participantCategory);
  if (!participantNorm) return false;
  return participantNorm === targetNorm;
}

/**
 * Selects team-level organisations inclusively instead of requiring org_type === 'unit'.
 * Supports hierarchies using units, teams, houses, departments, colleges, campuses,
 * or single-tier organisations, plus any org explicitly referenced by festival participants.
 */
export function selectEligibleTeamOrganisations<
  T extends { id?: string | null; name?: string | null; parent_id?: string | null; org_type?: string | null; archived_at?: string | null },
>(organisations: T[] | null | undefined, participantOrgIds?: Iterable<string>): T[] {
  const active = (organisations ?? []).filter((org) => Boolean(org?.id) && !org?.archived_at);
  if (active.length === 0) return [];

  const participantSet = new Set<string>();
  if (participantOrgIds) {
    for (const id of participantOrgIds) {
      if (id) participantSet.add(String(id));
    }
  }

  const hasChildNodes = active.some((org) => Boolean(org.parent_id));
  const filtered = active.filter((org) => {
    const id = String(org.id);
    const orgType = String(org.org_type || '').trim().toLowerCase();
    if (participantSet.has(id)) return true;
    if (!hasChildNodes) return true;
    if (org.parent_id) return true;
    return orgType === 'unit' || orgType === 'team' || orgType === 'house' || orgType === 'department' || orgType === 'campus';
  });

  return filtered.length > 0 ? filtered : active;
}

/**
 * Normalizes Team Leader assignment records from either legacy Worker aliases
 * (organisation_name, full_name, team_leader_code, username) or canonical fields
 * (team_name, leader_name, leader_code, leader_email, password_state).
 */
export function normalizeTeamLeaderAssignmentRow(raw: Record<string, unknown>): NormalizedTeamLeaderAssignment {
  const id = String(raw.id ?? raw.assignment_id ?? '');
  const teamName = String(raw.team_name ?? raw.organisation_name ?? 'Team').trim() || 'Team';
  const leaderName = String(raw.leader_name ?? raw.full_name ?? raw.username ?? 'Team Leader').trim() || 'Team Leader';
  const leaderCodeRaw = raw.leader_code ?? raw.team_leader_code ?? raw.username ?? null;
  const leaderCode = leaderCodeRaw ? String(leaderCodeRaw).trim() : null;
  const leaderEmailRaw = raw.leader_email ?? raw.team_leader_email ?? raw.user_email ?? raw.profile_email ?? raw.username ?? null;
  const leaderEmail = leaderEmailRaw ? String(leaderEmailRaw).trim() : null;
  const status = String(raw.status ?? 'active').trim() || 'active';
  const isActive =
    typeof raw.is_active === 'boolean' ? raw.is_active : status.toLowerCase() === 'active';
  const passwordState = String(raw.password_state ?? (leaderEmail || leaderCode ? 'active' : 'not_set'));

  return {
    ...raw,
    id,
    assignment_id: String(raw.assignment_id ?? id),
    festival_team_id: raw.festival_team_id ? String(raw.festival_team_id) : null,
    organisation_id: raw.organisation_id ? String(raw.organisation_id) : null,
    user_id: raw.user_id ? String(raw.user_id) : null,
    team_name: teamName,
    organisation_name: teamName,
    leader_name: leaderName,
    full_name: leaderName,
    leader_code: leaderCode,
    team_leader_code: leaderCode,
    leader_email: leaderEmail,
    username: raw.username ? String(raw.username) : leaderCode,
    password_state: passwordState,
    status,
    is_active: isActive,
    created_at: raw.created_at ? String(raw.created_at) : null,
  };
}

/**
 * Normalizes get_stage_management_context responses whether the API returns
 * a single-element array or a plain object.
 */
export function normalizeStageManagementContext(raw: unknown): NormalizedStageContext | null {
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (!candidate || typeof candidate !== 'object') return null;
  const record = candidate as Record<string, unknown>;
  const tenantId = typeof record.tenant_id === 'string' ? record.tenant_id.trim() : '';
  const festivalId = typeof record.festival_id === 'string' ? record.festival_id.trim() : '';
  if (!tenantId || !festivalId) return null;

  const level = typeof record.festival_level === 'string' && record.festival_level.trim()
    ? record.festival_level.trim()
    : null;
  const rawName = typeof record.festival_name === 'string' ? record.festival_name.trim() : '';
  const festivalName =
    rawName ||
    (level ? `${level.charAt(0).toUpperCase()}${level.slice(1)} Festival` : 'Active Festival');

  return {
    tenant_id: tenantId,
    festival_id: festivalId,
    festival_name: festivalName,
    festival_level: level,
  };
}

/**
 * Normalizes get_public_unit_profile payloads from either the legacy nested shape
 * ({ organisation, participants, results, total_points }) or the canonical flat+nested shape.
 */
export function normalizePublicUnitProfilePayload(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const nestedOrg =
    data.organisation && typeof data.organisation === 'object'
      ? (data.organisation as Record<string, unknown>)
      : null;

  const id = String(data.id ?? nestedOrg?.id ?? '').trim();
  const name = String(data.name ?? nestedOrg?.name ?? '').trim();
  if (!id && !name) return null;

  const rawResults = Array.isArray(data.results) ? (data.results as Record<string, unknown>[]) : [];
  const resultsByParticipantId = new Map<string, Record<string, unknown>[]>();
  for (const res of rawResults) {
    const pid = typeof res.participant_id === 'string' ? res.participant_id : '';
    if (!pid) continue;
    const list = resultsByParticipantId.get(pid) ?? [];
    list.push(res);
    resultsByParticipantId.set(pid, list);
  }

  const rawParticipants = Array.isArray(data.participants) ? (data.participants as Record<string, unknown>[]) : [];
  const participants = rawParticipants.map((p) => {
    const pid = String(p.id ?? '');
    let registrations: Record<string, unknown>[] = Array.isArray(p.registrations)
      ? (p.registrations as Record<string, unknown>[]).map((reg) => ({
          ...reg,
          results: Array.isArray(reg.results) ? reg.results : [],
        }))
      : [];

    // Fallback: synthesize registration entries from top-level published results when an older Worker omits registrations
    if (registrations.length === 0 && pid && resultsByParticipantId.has(pid)) {
      const partResults = resultsByParticipantId.get(pid) ?? [];
      registrations = partResults.map((res, idx) => ({
        id: String(res.registration_id ?? `${pid}-res-${idx}`),
        item_id: res.item_id ?? null,
        status: 'approved',
        item: {
          id: res.item_id ?? null,
          item_code: res.item_code ?? null,
          item_name_en: res.item_name ?? res.item_name_en ?? res.item_name_ml ?? 'Program',
          item_name_ml: res.item_name_ml ?? null,
          participation_type: res.is_group ? 'group' : 'individual',
        },
        results: [res],
      }));
    }

    return {
      ...p,
      id: pid,
      name: String(p.name ?? ''),
      chest_number: p.chest_number != null ? String(p.chest_number) : '',
      category_code: p.category_code != null ? String(p.category_code) : '',
      profile_slug: p.profile_slug != null ? String(p.profile_slug) : '',
      photo_url: p.photo_url ? String(p.photo_url) : undefined,
      registrations,
    };
  });

  let totalResults = 0;
  let totalPointsFromParticipants = 0;
  let firstPlaces = 0;
  let secondPlaces = 0;
  let thirdPlaces = 0;
  let totalRegistrations = 0;

  for (const p of participants) {
    totalRegistrations += p.registrations.length;
    for (const reg of p.registrations as any[]) {
      for (const res of reg.results ?? []) {
        totalResults++;
        totalPointsFromParticipants += Number(res.points_awarded || 0);
        if (res.rank === 1) firstPlaces++;
        if (res.rank === 2) secondPlaces++;
        if (res.rank === 3) thirdPlaces++;
      }
    }
  }

  const explicitTotalPoints =
    typeof data.total_points === 'number' && Number.isFinite(data.total_points)
      ? data.total_points
      : rawResults.reduce((sum, r) => sum + Number(r.points_awarded || 0), 0);

  const totalPoints = Math.max(totalPointsFromParticipants, explicitTotalPoints);
  const festivalId =
    (typeof data.festival_id === 'string' && data.festival_id) ||
    (participants.find((p: any) => typeof p.festival_id === 'string' && p.festival_id) as any)?.festival_id ||
    (rawResults.find((r) => typeof r.festival_id === 'string' && r.festival_id)?.festival_id as string | undefined) ||
    null;

  return {
    id,
    name: name || 'Team',
    parent_id: (data.parent_id ?? nestedOrg?.parent_id ?? null) as string | null,
    tenant_id: (data.tenant_id ?? nestedOrg?.tenant_id ?? null) as string | null,
    festival_id: festivalId,
    org_type: String(data.org_type ?? nestedOrg?.org_type ?? 'unit'),
    show_competition_points_grades: data.show_competition_points_grades !== false,
    total_points: totalPoints,
    participants,
    results: rawResults,
    stats: {
      totalParticipants: participants.length,
      totalRegistrations,
      totalResults: Math.max(totalResults, rawResults.length),
      totalPoints,
      firstPlaces,
      secondPlaces,
      thirdPlaces,
      totalMissedItems: Number((data.stats as any)?.totalMissedItems ?? 0),
    },
  };
}
