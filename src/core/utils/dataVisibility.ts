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
  JUN: 'JUNIOR',
  JUNIOR: 'JUNIOR',
  JNR: 'JUNIOR',
  SR: 'SENIOR',
  SEN: 'SENIOR',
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
  GEN_A: 'GEN_A',
  GENA: 'GEN_A',
  GENERAL_A: 'GEN_A',
  GENERAL_CATEGORY_A: 'GEN_A',
  GEN_B: 'GEN_B',
  GENB: 'GEN_B',
  GENERAL_B: 'GEN_B',
  GENERAL_CATEGORY_B: 'GEN_B',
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
 * Normalizes category codes across abbreviated and full forms (e.g. JR/JUN <-> JUNIOR).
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
  const norm = normalizeCategoryAlias(code);
  if (!norm) return false;
  return norm === 'GEN' || /^GEN(ERAL)?_[A-Z0-9_]+$/.test(norm);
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
 * Strict category filter matcher for programs/items/results.
 * Unlike participant eligibility matching (`categoriesMatch`), General Category programs
 * strictly match General Category only and never leak into subcategories (or vice versa).
 */
export function programCategoryMatchesFilter(
  programCategory: string | null | undefined,
  selectedCategory: string | null | undefined,
): boolean {
  const filterClean = normalizeRpcFilterParam(selectedCategory);
  if (!filterClean) return true;
  const programClean = String(programCategory ?? '').trim();
  if (!programClean) return false;
  if (programClean.toUpperCase() === filterClean.toUpperCase()) return true;
  const programNorm = normalizeCategoryAlias(programClean);
  const filterNorm = normalizeCategoryAlias(filterClean);
  if (!programNorm || !filterNorm) return false;
  return programNorm === filterNorm;
}

export function isPointsConfigSelectableItem(item: Record<string, unknown> | null | undefined): boolean {
  if (!item || typeof item !== 'object') return false;
  if (!item.id) return false;
  return isItemActiveFlag(item.is_active);
}

export interface TeamProgressRowShape {
  festival_team_id: string;
  organisation_id: string;
  team_name: string;
  participant_count: number | string;
  assigned_participant_count: number | string;
  item_id: string | null;
  item_code: string | null;
  item_name: string | null;
  assigned_count: number | string;
  is_completed: boolean;
}

export function buildAdminTeamProgramProgressRows(input: {
  festivalTeams?: Record<string, unknown>[];
  organisations?: Record<string, unknown>[];
  items?: Record<string, unknown>[];
  participants?: Record<string, unknown>[];
  registrations?: Record<string, unknown>[];
  completions?: Record<string, unknown>[];
  intakeStatuses?: Record<string, unknown>[];
}): TeamProgressRowShape[] {
  const str = (v: unknown): string | null => {
    if (typeof v !== 'string') return null;
    const trimmed = v.trim();
    return trimmed ? trimmed : null;
  };

  const mergedTeams = new Map<string, { festival_team_id: string; organisation_id: string; team_name: string }>();
  const orgIdByNameLower = new Map<string, string>();

  const registerTeam = (orgId: string, festivalTeamId: string, name: string) => {
    if (!mergedTeams.has(orgId)) {
      mergedTeams.set(orgId, {
        festival_team_id: festivalTeamId || orgId,
        organisation_id: orgId,
        team_name: name || 'Team',
      });
    }
    const lower = (name || '').trim().toLowerCase();
    if (lower && !orgIdByNameLower.has(lower)) {
      orgIdByNameLower.set(lower, orgId);
    }
  };

  for (const t of input.festivalTeams ?? []) {
    const orgId = str(t.organisation_id);
    if (!orgId) continue;
    const teamName = str(t.team_name) || str((t.organisations as any)?.name) || 'Team';
    registerTeam(orgId, str(t.festival_team_id) || str(t.id) || orgId, teamName);
  }

  const activeOrgs = (input.organisations ?? []).filter((o) => o && str(o.id) && !o.archived_at);
  const hasChildOrgs = activeOrgs.some((o) => Boolean(o.parent_id));
  for (const o of activeOrgs) {
    const orgId = str(o.id)!;
    const name = str(o.name) || 'Team';
    const lower = name.toLowerCase();
    if (!orgIdByNameLower.has(lower)) orgIdByNameLower.set(lower, orgId);
    const isTeamLike = !hasChildOrgs || Boolean(o.parent_id) || String(o.org_type || '').toLowerCase() === 'unit';
    if (isTeamLike) registerTeam(orgId, orgId, name);
  }

  const partCountByOrg = new Map<string, number>();
  const participantOrgById = new Map<string, string>();

  const resolveOrgKeyForParticipant = (p: Record<string, unknown>): string | null => {
    const directOrgId = str(p.organisation_id);
    if (directOrgId) {
      const orgName = str(p.org_name) || str((p.organisations as any)?.name) || 'Team';
      registerTeam(directOrgId, directOrgId, orgName);
      return directOrgId;
    }
    const orgName = str(p.org_name) || str((p.organisations as any)?.name);
    if (orgName) {
      const matched = orgIdByNameLower.get(orgName.toLowerCase());
      if (matched) return matched;
      const syntheticId = `org_name:${orgName.toLowerCase()}`;
      registerTeam(syntheticId, syntheticId, orgName);
      return syntheticId;
    }
    return null;
  };

  for (const p of input.participants ?? []) {
    if (p.is_terminated === true || Number(p.is_terminated ?? 0) === 1) continue;
    const pid = str(p.id);
    const orgKey = resolveOrgKeyForParticipant(p);
    if (!orgKey) continue;
    partCountByOrg.set(orgKey, (partCountByOrg.get(orgKey) ?? 0) + 1);
    if (pid) participantOrgById.set(pid, orgKey);
  }

  const assignedPartByOrg = new Map<string, Set<string>>();
  const countByOrgItem = new Map<string, number>();

  for (const r of input.registrations ?? []) {
    const status = String(r.status ?? '').trim().toLowerCase();
    if (status === 'rejected' || status === 'cancelled' || status === 'canceled') continue;
    const itemId = str(r.item_id);
    const pid = str(r.participant_id) || str(r.group_leader_participant_id);
    const nestedParticipant = (r.participants && typeof r.participants === 'object' ? r.participants : null) as Record<string, unknown> | null;
    let orgKey =
      str(r.organisation_id) ||
      (pid ? participantOrgById.get(pid) ?? null : null) ||
      (nestedParticipant ? resolveOrgKeyForParticipant(nestedParticipant) : null);

    if (!orgKey && itemId) {
      orgKey = '__unassigned_team__';
      registerTeam(orgKey, orgKey, 'Assigned Participants');
    }
    if (!orgKey) continue;
    if (!mergedTeams.has(orgKey)) {
      registerTeam(orgKey, orgKey, 'Team');
    }
    if (pid) {
      const set = assignedPartByOrg.get(orgKey) ?? new Set<string>();
      set.add(pid);
      assignedPartByOrg.set(orgKey, set);
    }
    if (itemId) {
      const k = `${orgKey}::${itemId}`;
      countByOrgItem.set(k, (countByOrgItem.get(k) ?? 0) + 1);
    }
  }

  const completedMap = new Map<string, boolean>();
  for (const c of input.completions ?? []) {
    if (c.is_completed === true || Number(c.is_completed ?? 0) === 1) {
      const fTeamId = str(c.festival_team_id);
      const itemId = str(c.item_id);
      if (fTeamId && itemId) {
        completedMap.set(`${fTeamId}::${itemId}`, true);
      }
    }
  }

  const intakeCompletedItems = new Set<string>();
  for (const row of input.intakeStatuses ?? []) {
    if (row.is_complete === true || Number(row.is_complete ?? 0) === 1) {
      const itemId = str(row.item_id);
      if (itemId) intakeCompletedItems.add(itemId);
    }
  }

  const activeItems = (input.items ?? []).filter((item) => Boolean(str(item.id)) && isItemActiveFlag(item.is_active));
  const individualItems = activeItems.filter((item) => !isGroupItem(item));
  const individualItemIds = new Set(individualItems.map((item) => str(item.id)!));
  const individualHasAnyAssignments = Array.from(countByOrgItem.entries()).some(([key, count]) => {
    if (count <= 0) return false;
    const itemId = key.split('::')[1] ?? '';
    return individualItemIds.has(itemId);
  });
  const itemsToReport = individualItems.length > 0 && individualHasAnyAssignments
    ? individualItems
    : activeItems;

  const teamList = Array.from(mergedTeams.values()).sort((a, b) => a.team_name.localeCompare(b.team_name));
  const out: TeamProgressRowShape[] = [];

  for (const t of teamList) {
    const teamId = t.festival_team_id;
    const orgId = t.organisation_id;
    const totalParts = partCountByOrg.get(orgId) ?? 0;
    const assignedParts = assignedPartByOrg.get(orgId)?.size ?? 0;
    if (itemsToReport.length === 0) {
      out.push({
        festival_team_id: teamId,
        organisation_id: orgId,
        team_name: t.team_name,
        participant_count: totalParts,
        assigned_participant_count: assignedParts,
        item_id: null,
        item_code: null,
        item_name: null,
        assigned_count: 0,
        is_completed: false,
      });
    } else {
      for (const item of itemsToReport) {
        const itemId = str(item.id)!;
        const assignedCount = countByOrgItem.get(`${orgId}::${itemId}`) ?? 0;
        const maxPerTeam = item.max_participants_per_team != null ? Number(item.max_participants_per_team) : null;
        const reachedLimit = maxPerTeam != null && Number.isFinite(maxPerTeam) && maxPerTeam > 0 && assignedCount >= maxPerTeam;
        const explicitlyCompleted =
          completedMap.get(`${teamId}::${itemId}`) === true ||
          completedMap.get(`${orgId}::${itemId}`) === true ||
          (assignedCount > 0 && intakeCompletedItems.has(itemId));

        out.push({
          festival_team_id: teamId,
          organisation_id: orgId,
          team_name: t.team_name,
          participant_count: totalParts,
          assigned_participant_count: assignedParts,
          item_id: itemId,
          item_code: str(item.item_code),
          item_name: str(item.item_name_en) || str(item.item_name_ml) || str(item.item_code) || 'Program',
          assigned_count: assignedCount,
          is_completed: explicitlyCompleted || reachedLimit,
        });
      }
    }
  }
  return out;
}

export function computeAdminTeamProgressSummary(rows: readonly TeamProgressRowShape[]): {
  total: number;
  completed: number;
  percentage: number;
} {
  const assignedPrograms = rows.filter((row) => row.item_id && Number(row.assigned_count) > 0);
  const total = assignedPrograms.length;
  const completed = assignedPrograms.reduce((count, row) => count + (row.is_completed ? 1 : 0), 0);
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, percentage };
}

/**
 * Parses category_codes reliably whether returned as string[], JSON string ('["JUN","SEN"]'),
 * or comma/semicolon-separated string ('JUN, SEN').
 */
export function parseCategoryCodes(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .flatMap((entry) => parseCategoryCodes(entry))
      .filter((code, idx, arr) => Boolean(code) && arr.indexOf(code) === idx);
  }
  if (typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((entry) => String(entry ?? '').trim())
          .filter((code, idx, arr) => Boolean(code) && arr.indexOf(code) === idx);
      }
    } catch {
      // Fall through to delimiter splitting below
    }
  }
  return trimmed
    .split(/[,;|/]+/)
    .map((part) => part.replace(/^["'\[\s]+|["'\]\s]+$/g, '').trim())
    .filter((code, idx, arr) => Boolean(code) && arr.indexOf(code) === idx);
}

/**
 * Normalizes gender values across forms and bulk imports:
 * boys/boy/male/m -> 'male', girls/girl/female/f -> 'female', all/both/any/'' -> 'all'.
 */
export function normalizeGenderToken(value: string | null | undefined): 'male' | 'female' | 'all' | string {
  const cleaned = String(value ?? '').trim().toLowerCase();
  if (!cleaned || cleaned === 'all' || cleaned === 'both' || cleaned === 'any' || cleaned === 'open' || cleaned === 'mixed') {
    return 'all';
  }
  if (cleaned === 'm' || cleaned === 'male' || cleaned === 'boy' || cleaned === 'boys' || cleaned === 'boys_only') {
    return 'male';
  }
  if (cleaned === 'f' || cleaned === 'female' || cleaned === 'girl' || cleaned === 'girls' || cleaned === 'girls_only') {
    return 'female';
  }
  return cleaned;
}

export function gendersMatch(
  itemGender: string | null | undefined,
  participantGender: string | null | undefined,
): boolean {
  const target = normalizeGenderToken(itemGender);
  if (target === 'all') return true;
  const person = normalizeGenderToken(participantGender);
  if (person === 'all') return true;
  return target === person;
}

export function isItemActiveFlag(raw: unknown): boolean {
  if (raw === undefined || raw === null) return true;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  const lower = String(raw).trim().toLowerCase();
  return lower !== 'false' && lower !== '0' && lower !== 'no' && lower !== 'inactive';
}

export interface ProgramPageCardShape {
  item: {
    id: string;
    item_code: string;
    item_name_en?: string;
    item_name_ml?: string;
    category_codes?: string[] | string | null;
    participation_type?: string;
    item_type?: string | null;
    max_participants_per_team?: number | null;
    gender?: string | null;
    is_active?: boolean;
    group_min_members?: number | null;
    group_max_members?: number | null;
  };
  category: string;
  kind: 'participant' | 'general_team';
  is_complete: boolean;
  has_result?: boolean;
  result_count?: number;
  assigned_count: number;
  over_limit_teams: number;
}

export interface ProgramPageShape {
  cards: ProgramPageCardShape[];
  total: number;
  section_total: number;
  completed: number;
  options: { type: string[]; stage: string[]; category: string[] };
}

function formatStageOptionLabel(itemType: string | null | undefined): string {
  const lower = String(itemType ?? '').trim().toLowerCase();
  if (lower === 'offstage' || lower === 'off_stage' || lower === 'off stage') return 'Off-stage';
  if (lower === 'stage' || lower === 'onstage' || lower === 'on_stage' || lower === 'on stage') return 'Stage';
  return 'Unset';
}

function matchesStageFilter(itemType: string | null | undefined, stageFilter: string | null): boolean {
  if (!stageFilter) return true;
  const target = stageFilter.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const actual = formatStageOptionLabel(itemType).toLowerCase().replace(/[\s_-]+/g, '');
  if (target === 'onstage' || target === 'stage') return actual === 'stage';
  if (target === 'offstage') return actual === 'offstage';
  return actual === target;
}

function isGroupItem(item: Record<string, unknown>): boolean {
  const ptype = String(item.participation_type ?? '').trim().toLowerCase();
  return ptype === 'group' || ptype === 'general_team' || ptype === 'team';
}

function formatTypeOptionLabel(item: Record<string, unknown>): string {
  return isGroupItem(item) ? 'Group' : 'Individual';
}

/**
 * Pure client-side builder for Programs & Entries cards and dropdown options.
 * Used as a resilient fallback when the remote RPC filters out 'all' section or omits options.
 */
export function buildProgramPageFromRows(input: {
  items: Record<string, unknown>[];
  registrations?: Record<string, unknown>[];
  intakeStatuses?: Record<string, unknown>[];
  results?: Record<string, unknown>[];
  section: string;
  search: string;
  type: string;
  stage: string;
  status: string;
  category: string;
  page: number;
  pageSize?: number;
}): ProgramPageShape {
  const pageSize = Math.max(1, input.pageSize ?? 20);
  const sectionFilter = normalizeRpcFilterParam(input.section)?.toLowerCase() ?? null;
  const typeFilter = normalizeRpcFilterParam(input.type)?.toLowerCase() ?? null;
  const stageFilter = normalizeRpcFilterParam(input.stage);
  const statusFilter = normalizeRpcFilterParam(input.status)?.toLowerCase() ?? null;
  const categoryFilter = normalizeRpcFilterParam(input.category);
  const searchLower = input.search.trim().toLowerCase();

  const regs = input.registrations ?? [];
  const activeRegs = regs.filter((r) => {
    const s = String(r.status ?? '').trim().toLowerCase();
    return s !== 'rejected' && s !== 'cancelled';
  });

  const regCategoryById = new Map<string, string>();
  for (const r of activeRegs) {
    const rid = r.id ? String(r.id) : '';
    if (!rid) continue;
    const pCat =
      (r.participants as { category_code?: string } | null)?.category_code ??
      (r.participant_category_code as string | undefined) ??
      '';
    if (pCat) regCategoryById.set(rid, normalizeCategoryAlias(String(pCat)));
  }

  const resultCountByItem = new Map<string, number>();
  const resultCountByItemCat = new Map<string, number>();
  const itemsWithCatResults = new Set<string>();
  for (const res of input.results ?? []) {
    const itemId = res?.item_id ? String(res.item_id) : '';
    if (!itemId) continue;
    resultCountByItem.set(itemId, (resultCountByItem.get(itemId) ?? 0) + 1);
    const regId = res?.registration_id ? String(res.registration_id) : '';
    const resCat =
      (res?.category_code ? normalizeCategoryAlias(String(res.category_code)) : '') ||
      (regId ? regCategoryById.get(regId) ?? '' : '');
    if (resCat) {
      itemsWithCatResults.add(itemId);
      const ck = `${itemId}::${resCat}`;
      resultCountByItemCat.set(ck, (resultCountByItemCat.get(ck) ?? 0) + 1);
    }
  }

  const completeMap = new Map<string, boolean>();
  for (const row of input.intakeStatuses ?? []) {
    const key = `${String(row.item_id ?? '')}::${String(row.category_code ?? '').trim().toUpperCase()}::${String(row.entry_kind ?? '')}`;
    completeMap.set(key, Boolean(row.is_complete));
  }

  const activeItems = (input.items ?? []).filter((item) => Boolean(item?.id) && isItemActiveFlag(item.is_active));

  const allSectionCards: ProgramPageCardShape[] = [];
  const typeSet = new Set<string>();
  const stageSet = new Set<string>();
  const categorySet = new Set<string>();

  for (const rawItem of activeItems) {
    const group = isGroupItem(rawItem);
    const kind: 'participant' | 'general_team' = group ? 'general_team' : 'participant';

    if (sectionFilter === 'individual' && group) continue;
    if (sectionFilter === 'group' && !group) continue;

    const codes = parseCategoryCodes(rawItem.category_codes);
    const cardCategories = group
      ? [codes[0] || 'GENERAL']
      : (codes.length > 0 ? codes : ['GENERAL']);

    const normalizedItem: ProgramPageCardShape['item'] = {
      id: String(rawItem.id),
      item_code: String(rawItem.item_code ?? ''),
      item_name_en: rawItem.item_name_en != null ? String(rawItem.item_name_en) : undefined,
      item_name_ml: rawItem.item_name_ml != null ? String(rawItem.item_name_ml) : undefined,
      category_codes: codes,
      participation_type: group ? 'group' : 'individual',
      item_type: rawItem.item_type != null ? String(rawItem.item_type) : null,
      max_participants_per_team:
        rawItem.max_participants_per_team != null ? Number(rawItem.max_participants_per_team) : null,
      gender: rawItem.gender != null ? String(rawItem.gender) : null,
      is_active: true,
      group_min_members: rawItem.group_min_members != null ? Number(rawItem.group_min_members) : null,
      group_max_members: rawItem.group_max_members != null ? Number(rawItem.group_max_members) : null,
    };

    const typeLabel = formatTypeOptionLabel(rawItem);
    const stageLabel = formatStageOptionLabel(normalizedItem.item_type);
    typeSet.add(typeLabel);
    stageSet.add(stageLabel);

    const itemRegs = activeRegs.filter((r) => String(r.item_id ?? '') === normalizedItem.id);
    const maxPerTeam = normalizedItem.max_participants_per_team;

    for (const cat of cardCategories) {
      categorySet.add(cat);
      const teamCounts = new Map<string, number>();
      let assignedCount = 0;

      for (const reg of itemRegs) {
        if (group) {
          if (reg.entry_kind === 'general_team' || !reg.participant_id) {
            assignedCount += 1;
          }
        } else if (reg.participant_id) {
          const pCat = (reg as any).participant_category_code ?? (reg as any).participants?.category_code ?? '';
          if (!pCat || categoriesMatch(String(pCat), cat) || cardCategories.length === 1) {
            assignedCount += 1;
            const orgId = String(reg.organisation_id ?? (reg as any).participants?.organisation_id ?? '');
            if (orgId) teamCounts.set(orgId, (teamCounts.get(orgId) ?? 0) + 1);
          }
        }
      }

      const overLimitTeams =
        !group && maxPerTeam != null && maxPerTeam > 0
          ? Array.from(teamCounts.values()).filter((count) => count > maxPerTeam).length
          : 0;

      const statusKey = `${normalizedItem.id}::${cat.trim().toUpperCase()}::${kind}`;
      const isComplete = completeMap.get(statusKey) ?? false;
      const catNorm = normalizeCategoryAlias(cat);
      const itemTotalResults = resultCountByItem.get(normalizedItem.id) ?? 0;
      const catResults = catNorm ? (resultCountByItemCat.get(`${normalizedItem.id}::${catNorm}`) ?? 0) : 0;
      const resultCount =
        cardCategories.length <= 1 || group || isGeneralCategoryCode(cat) || !itemsWithCatResults.has(normalizedItem.id)
          ? itemTotalResults
          : catResults;

      allSectionCards.push({
        item: normalizedItem,
        category: cat,
        kind,
        is_complete: isComplete,
        has_result: resultCount > 0,
        result_count: resultCount,
        assigned_count: assignedCount,
        over_limit_teams: overLimitTeams,
      });
    }
  }

  allSectionCards.sort((a, b) => {
    const codeCompare = (a.item.item_code || '').localeCompare(b.item.item_code || '');
    if (codeCompare !== 0) return codeCompare;
    const nameA = a.item.item_name_en || a.item.item_name_ml || '';
    const nameB = b.item.item_name_en || b.item.item_name_ml || '';
    const nameCompare = nameA.localeCompare(nameB);
    if (nameCompare !== 0) return nameCompare;
    return a.category.localeCompare(b.category);
  });

  const filtered = allSectionCards.filter((card) => {
    if (searchLower) {
      const hay = `${card.item.item_name_en ?? ''} ${card.item.item_name_ml ?? ''} ${card.item.item_code ?? ''} ${card.category}`.toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }
    if (typeFilter) {
      const cardType = card.kind === 'general_team' ? 'group' : 'individual';
      if (cardType !== typeFilter) return false;
    }
    if (!matchesStageFilter(card.item.item_type, stageFilter)) return false;
    if (statusFilter === 'result_uploaded' || statusFilter === 'result uploaded' || statusFilter === 'uploaded') {
      if (!card.has_result) return false;
    } else if (statusFilter === 'result_pending' || statusFilter === 'result pending' || statusFilter === 'pending') {
      if (card.has_result) return false;
    } else if (statusFilter === 'participants_assigned' || statusFilter === 'participants assigned' || statusFilter === 'assigned') {
      if (card.assigned_count <= 0) return false;
    } else if (statusFilter === 'no_participants_assigned' || statusFilter === 'no participants assigned' || statusFilter === 'unassigned') {
      if (card.assigned_count > 0) return false;
    } else if (
      statusFilter === 'registration_closed' ||
      statusFilter === 'registration closed' ||
      statusFilter === 'complete' ||
      statusFilter === 'completed' ||
      statusFilter === 'closed'
    ) {
      if (!card.is_complete) return false;
    } else if (
      statusFilter === 'registration_open' ||
      statusFilter === 'registration open' ||
      statusFilter === 'open' ||
      statusFilter === 'incomplete'
    ) {
      if (card.is_complete) return false;
    }
    if (categoryFilter && !programCategoryMatchesFilter(card.category, categoryFilter)) {
      return false;
    }
    return true;
  });

  const safePage = Math.max(1, Math.floor(input.page || 1));
  const start = (safePage - 1) * pageSize;
  const pagedCards = filtered.slice(start, start + pageSize);

  return {
    cards: pagedCards,
    total: filtered.length,
    section_total: allSectionCards.length,
    completed: allSectionCards.filter((c) => c.is_complete).length,
    options: {
      type: Array.from(typeSet).sort((a, b) => a.localeCompare(b)),
      stage: Array.from(stageSet).sort((a, b) => a.localeCompare(b)),
      category: Array.from(categorySet).sort((a, b) => a.localeCompare(b)),
    },
  };
}

/**
 * Ensures dropdown options on a ProgramPage always include values derived from its cards.
 */
export function mergeProgramPageOptions(page: ProgramPageShape): ProgramPageShape {
  const typeSet = new Set<string>((page.options?.type ?? []).filter(Boolean));
  const stageSet = new Set<string>((page.options?.stage ?? []).filter(Boolean));
  const categorySet = new Set<string>((page.options?.category ?? []).filter(Boolean));

  for (const card of page.cards ?? []) {
    typeSet.add(card.kind === 'general_team' ? 'Group' : 'Individual');
    stageSet.add(formatStageOptionLabel(card.item?.item_type));
    if (card.category) categorySet.add(card.category);
  }

  return {
    ...page,
    options: {
      type: Array.from(typeSet).sort((a, b) => a.localeCompare(b)),
      stage: Array.from(stageSet).sort((a, b) => a.localeCompare(b)),
      category: Array.from(categorySet).sort((a, b) => a.localeCompare(b)),
    },
  };
}

/**
 * Merges RPC participants with direct festival participants and hydrates `organisations`
 * so participants with `organisation_id = null` (e.g. bulk-imported) are never dropped.
 */
export function hydrateProgramParticipants(
  rpcParticipants: Record<string, unknown>[] | null | undefined,
  directParticipants: Record<string, unknown>[] | null | undefined,
  organisations: Record<string, unknown>[] | null | undefined,
): Record<string, unknown>[] {
  const orgById = new Map<string, { id: string; name: string; org_type: string }>();
  for (const org of organisations ?? []) {
    if (!org?.id) continue;
    orgById.set(String(org.id), {
      id: String(org.id),
      name: String(org.name ?? 'Team'),
      org_type: String(org.org_type ?? 'unit'),
    });
  }

  const merged = new Map<string, Record<string, unknown>>();
  const upsert = (raw: Record<string, unknown>) => {
    const id = String(raw?.id ?? '').trim();
    if (!id) return;
    if (raw.is_terminated === true || raw.is_terminated === 1) return;
    if (String(raw.status ?? '').trim().toLowerCase() === 'rejected') return;

    const existing = merged.get(id);
    const orgId = raw.organisation_id ? String(raw.organisation_id) : (existing?.organisation_id ? String(existing.organisation_id) : null);
    const existingOrg = existing?.organisations as { id?: string; name?: string; org_type?: string } | null | undefined;
    const rawOrg = raw.organisations as { id?: string; name?: string; org_type?: string } | null | undefined;
    const hydratedOrg =
      (rawOrg && rawOrg.name ? rawOrg : null) ||
      (existingOrg && existingOrg.name ? existingOrg : null) ||
      (orgId && orgById.has(orgId) ? orgById.get(orgId)! : null) ||
      (raw.org_name || existing?.org_name
        ? { id: orgId ?? '', name: String(raw.org_name ?? existing?.org_name), org_type: 'unit' }
        : null);

    merged.set(id, {
      ...(existing ?? {}),
      ...raw,
      id,
      organisation_id: orgId,
      organisations: hydratedOrg,
    });
  };

  for (const p of directParticipants ?? []) upsert(p);
  for (const p of rpcParticipants ?? []) upsert(p);

  return Array.from(merged.values()).sort((a, b) =>
    String(a.name ?? '').localeCompare(String(b.name ?? '')),
  );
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

  const rawPrograms = Array.isArray(data.programs) ? (data.programs as Record<string, unknown>[]) : [];
  const programMap = new Map<string, UnitProgramSummary>();

  const upsertProgram = (entry: {
    item_id: string;
    item_code?: string | null;
    name?: string | null;
    name_ml?: string | null;
    participation_type?: string | null;
    category_codes?: unknown;
    registration_id?: string | null;
    status?: string | null;
    participant?: UnitProgramParticipant | null;
  }) => {
    const itemId = String(entry.item_id || '').trim();
    if (!itemId) return;
    const existing = programMap.get(itemId);
    const parsedCategories = parseCategoryCodes(entry.category_codes);
    const isGroup = String(entry.participation_type ?? '').toLowerCase() === 'group';
    const nextStatus = String(entry.status ?? 'approved').trim() || 'approved';

    if (!existing) {
      programMap.set(itemId, {
        item_id: itemId,
        item_code: entry.item_code ? String(entry.item_code) : null,
        name: String(entry.name || entry.name_ml || 'Program'),
        name_ml: entry.name_ml ? String(entry.name_ml) : null,
        participation_type: isGroup ? 'group' : 'individual',
        category_codes: parsedCategories,
        registration_count: entry.registration_id ? 1 : 0,
        registration_ids: entry.registration_id ? [String(entry.registration_id)] : [],
        participants: entry.participant ? [entry.participant] : [],
        statuses: [nextStatus],
      });
      return;
    }

    if (!existing.item_code && entry.item_code) existing.item_code = String(entry.item_code);
    if ((!existing.name || existing.name === 'Program') && entry.name) existing.name = String(entry.name);
    if (!existing.name_ml && entry.name_ml) existing.name_ml = String(entry.name_ml);
    if (isGroup) existing.participation_type = 'group';
    for (const code of parsedCategories) {
      if (!existing.category_codes.includes(code)) existing.category_codes.push(code);
    }
    if (entry.registration_id && !existing.registration_ids.includes(String(entry.registration_id))) {
      existing.registration_ids.push(String(entry.registration_id));
      existing.registration_count = existing.registration_ids.length;
    }
    if (entry.participant && !existing.participants.some((p) => p.id === entry.participant!.id)) {
      existing.participants.push(entry.participant);
    }
    if (!existing.statuses.includes(nextStatus)) {
      existing.statuses.push(nextStatus);
    }
  };

  for (const rawProg of rawPrograms) {
    const itemId = String(rawProg.item_id ?? rawProg.id ?? '').trim();
    if (!itemId) continue;
    const rawProgParts = Array.isArray(rawProg.participants) ? (rawProg.participants as Record<string, unknown>[]) : [];
    const normalizedProgParts: UnitProgramParticipant[] = rawProgParts
      .map((pp) => ({
        id: String(pp.id ?? '').trim(),
        name: String(pp.name ?? '').trim(),
        chest_number: pp.chest_number != null ? String(pp.chest_number) : '',
        category_code: pp.category_code != null ? String(pp.category_code) : '',
        status: String(pp.status ?? 'active'),
      }))
      .filter((pp) => pp.id || pp.name);
    const regIds = Array.isArray(rawProg.registration_ids)
      ? (rawProg.registration_ids as unknown[]).map((rid) => String(rid)).filter(Boolean)
      : [];
    const regCount = Math.max(Number(rawProg.registration_count ?? 0) || 0, regIds.length);
    programMap.set(itemId, {
      item_id: itemId,
      item_code: rawProg.item_code ? String(rawProg.item_code) : null,
      name: String(rawProg.name ?? rawProg.item_name_en ?? rawProg.item_name_ml ?? 'Program'),
      name_ml: rawProg.name_ml ?? rawProg.item_name_ml ? String(rawProg.name_ml ?? rawProg.item_name_ml) : null,
      participation_type: String(rawProg.participation_type ?? '').toLowerCase() === 'group' ? 'group' : 'individual',
      category_codes: parseCategoryCodes(rawProg.category_codes),
      registration_count: regCount || (normalizedProgParts.length > 0 ? 1 : 0),
      registration_ids: regIds,
      participants: normalizedProgParts,
      statuses: Array.isArray(rawProg.statuses)
        ? (rawProg.statuses as unknown[]).map((s) => String(s)).filter(Boolean)
        : ['approved'],
    });
  }

  for (const p of participants) {
    for (const reg of p.registrations as any[]) {
      const itemId = String(reg.item_id ?? reg.item?.id ?? '').trim();
      if (!itemId) continue;
      upsertProgram({
        item_id: itemId,
        item_code: reg.item?.item_code ?? null,
        name: reg.item?.name ?? reg.item?.item_name_en ?? reg.item?.item_name_ml ?? 'Program',
        name_ml: reg.item?.name_ml ?? reg.item?.item_name_ml ?? null,
        participation_type: reg.is_group_registration ? 'group' : reg.item?.participation_type ?? 'individual',
        category_codes: reg.item?.category_codes ?? (p.category_code ? [p.category_code] : []),
        registration_id: reg.id ? String(reg.id) : null,
        status: reg.status ?? 'approved',
        participant: {
          id: p.id,
          name: p.name,
          chest_number: p.chest_number,
          category_code: p.category_code,
          status: String((p as any).status ?? 'active'),
        },
      });
    }
  }

  for (const res of rawResults) {
    const itemId = String(res.item_id ?? '').trim();
    if (!itemId) continue;
    upsertProgram({
      item_id: itemId,
      item_code: res.item_code ? String(res.item_code) : null,
      name: String(res.item_name ?? res.item_name_en ?? res.item_name_ml ?? 'Program'),
      name_ml: res.item_name_ml ? String(res.item_name_ml) : null,
      participation_type: res.is_group ? 'group' : 'individual',
      registration_id: res.registration_id ? String(res.registration_id) : null,
      status: 'approved',
    });
  }

  const programs = Array.from(programMap.values()).sort((a, b) => {
    const codeA = (a.item_code || '').toLowerCase();
    const codeB = (b.item_code || '').toLowerCase();
    if (codeA && codeB && codeA !== codeB) return codeA.localeCompare(codeB, undefined, { numeric: true });
    return a.name.localeCompare(b.name);
  });

  const uniqueRegistrationIds = new Set<string>();
  for (const prog of programs) {
    for (const rid of prog.registration_ids) {
      if (rid) uniqueRegistrationIds.add(rid);
    }
  }
  const resolvedTotalRegistrations = Math.max(totalRegistrations, uniqueRegistrationIds.size);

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
    programs,
    results: rawResults,
    stats: {
      totalParticipants: participants.length,
      totalPrograms: programs.length,
      totalRegistrations: resolvedTotalRegistrations,
      totalResults: Math.max(totalResults, rawResults.length),
      totalPoints,
      firstPlaces,
      secondPlaces,
      thirdPlaces,
      totalMissedItems: Number((data.stats as any)?.totalMissedItems ?? 0),
    },
  };
}

export interface UnitProgramParticipant {
  id: string;
  name: string;
  chest_number: string;
  category_code: string;
  status: string;
}

export interface UnitProgramSummary {
  item_id: string;
  item_code: string | null;
  name: string;
  name_ml: string | null;
  participation_type: 'individual' | 'group';
  category_codes: string[];
  registration_count: number;
  registration_ids: string[];
  participants: UnitProgramParticipant[];
  statuses: string[];
}

export interface TeamOrganisationStats {
  participantCount: number;
  programCount: number;
  registrationCount: number;
}

function normalizeTeamMatchName(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, ' ') : '';
}

function participantBelongsToTeam(
  participant: Record<string, unknown>,
  organisationId: string,
  normalizedOrgName: string,
): boolean {
  if (participant.is_terminated === true || participant.is_terminated === 1) return false;
  const partOrgId = typeof participant.organisation_id === 'string' ? participant.organisation_id.trim() : '';
  if (partOrgId && partOrgId === organisationId) return true;
  if (!partOrgId && normalizedOrgName) {
    const partOrgName = normalizeTeamMatchName(participant.org_name);
    if (partOrgName && partOrgName === normalizedOrgName) return true;
  }
  return false;
}

/**
 * Pure team aggregation helper used by both Team Detail (unit-profile) and Admin Teams board.
 * Matches participants by organisation_id or org_name fallback, and links individual,
 * group-leader, group_members, AND participant-less general_team registrations.
 */
export function buildTeamProgramSummary(params: {
  organisationId: string;
  organisationName?: string | null;
  participants: Record<string, unknown>[];
  registrations: Record<string, unknown>[];
  groupMembers?: Record<string, unknown>[];
  items?: Record<string, unknown>[];
}): {
  participants: Array<{
    id: string;
    name: string;
    chest_number: string;
    category_code: string;
    profile_slug: string | null;
    status: string;
    photo_url: string | null;
    festival_id: string | null;
    registrations: Array<{
      id: string;
      status: string;
      item_id: string;
      is_group_registration: boolean;
      entry_kind: string | null;
      item: {
        id: string;
        item_code: string | null;
        name: string;
        name_ml: string | null;
        category_codes: string[];
        participation_type: 'individual' | 'group';
      };
      results: Array<{
        rank: number | null;
        grade: string | null;
        points_awarded: number | null;
      }>;
    }>;
  }>;
  programs: UnitProgramSummary[];
  totalRegistrations: number;
} {
  const orgId = String(params.organisationId || '').trim();
  const normOrgName = normalizeTeamMatchName(params.organisationName);

  const itemById = new Map<string, Record<string, unknown>>();
  for (const item of params.items ?? []) {
    const iid = String(item.id ?? '').trim();
    if (iid) itemById.set(iid, item);
  }

  const teamParticipantsRaw = (params.participants ?? []).filter((p) =>
    participantBelongsToTeam(p, orgId, normOrgName),
  );
  const teamPartMap = new Map<string, Record<string, unknown>>();
  for (const p of teamParticipantsRaw) {
    const pid = String(p.id ?? '').trim();
    if (pid) teamPartMap.set(pid, p);
  }

  const groupMembersByRegId = new Map<string, string[]>();
  for (const gm of params.groupMembers ?? []) {
    const rid = String(gm.registration_id ?? '').trim();
    const pid = String(gm.participant_id ?? '').trim();
    if (!rid || !pid) continue;
    const list = groupMembersByRegId.get(rid) ?? [];
    if (!list.includes(pid)) list.push(pid);
    groupMembersByRegId.set(rid, list);
  }

  const regsByPartId = new Map<string, any[]>();
  const programMap = new Map<string, UnitProgramSummary>();
  const matchedRegistrationIds = new Set<string>();

  for (const reg of params.registrations ?? []) {
    const rid = String(reg.id ?? '').trim();
    const itemId = String(reg.item_id ?? '').trim();
    if (!itemId) continue;

    const regOrgId = typeof reg.organisation_id === 'string' ? reg.organisation_id.trim() : '';
    const linkedPartIds = new Set<string>();
    const pId = typeof reg.participant_id === 'string' ? reg.participant_id.trim() : '';
    const leaderId = typeof reg.group_leader_participant_id === 'string' ? reg.group_leader_participant_id.trim() : '';
    if (pId) linkedPartIds.add(pId);
    if (leaderId) linkedPartIds.add(leaderId);
    for (const memberId of groupMembersByRegId.get(rid) ?? []) {
      linkedPartIds.add(memberId);
    }

    const teamLinkedPartIds = Array.from(linkedPartIds).filter((pid) => teamPartMap.has(pid));
    const belongsToTeam = regOrgId === orgId || teamLinkedPartIds.length > 0;
    if (!belongsToTeam) continue;

    const status = String(reg.status ?? 'approved').trim() || 'approved';
    const isRejected = status.toLowerCase() === 'rejected';
    const itemRecord =
      itemById.get(itemId) ||
      (reg.item && typeof reg.item === 'object' ? (reg.item as Record<string, unknown>) : null);
    const itemNameEn = String(
      itemRecord?.item_name_en ?? itemRecord?.name ?? itemRecord?.item_name_ml ?? 'Program',
    );
    const itemNameMl = itemRecord?.item_name_ml ? String(itemRecord.item_name_ml) : null;
    const itemCode = itemRecord?.item_code ? String(itemRecord.item_code) : null;
    const entryKind = typeof reg.entry_kind === 'string' ? reg.entry_kind : null;
    const isGroup =
      Boolean(reg.is_group_registration) ||
      entryKind === 'general_team' ||
      String(itemRecord?.participation_type ?? '').toLowerCase() === 'group';
    const categoryCodes = parseCategoryCodes(itemRecord?.category_codes);

    const regEntry = {
      id: rid || `${itemId}-${teamLinkedPartIds[0] || orgId}`,
      status,
      item_id: itemId,
      is_group_registration: isGroup,
      entry_kind: entryKind,
      item: {
        id: itemId,
        item_code: itemCode,
        name: itemNameEn,
        name_ml: itemNameMl,
        category_codes: categoryCodes,
        participation_type: (isGroup ? 'group' : 'individual') as 'individual' | 'group',
      },
      results: Array.isArray(reg.results) ? (reg.results as any[]) : [],
    };

    for (const pid of teamLinkedPartIds) {
      const list = regsByPartId.get(pid) ?? [];
      if (!list.some((existing) => existing.id === regEntry.id && existing.item_id === regEntry.item_id)) {
        list.push(regEntry);
        regsByPartId.set(pid, list);
      }
    }

    if (isRejected) continue;
    matchedRegistrationIds.add(regEntry.id);

    const existingProg = programMap.get(itemId);
    const progParticipants: UnitProgramParticipant[] = teamLinkedPartIds.map((pid) => {
      const part = teamPartMap.get(pid)!;
      return {
        id: pid,
        name: String(part.name ?? ''),
        chest_number: part.chest_number != null ? String(part.chest_number) : '',
        category_code: part.category_code != null ? String(part.category_code) : '',
        status: String(part.status ?? 'active'),
      };
    });

    if (!existingProg) {
      programMap.set(itemId, {
        item_id: itemId,
        item_code: itemCode,
        name: itemNameEn,
        name_ml: itemNameMl,
        participation_type: isGroup ? 'group' : 'individual',
        category_codes: categoryCodes,
        registration_count: 1,
        registration_ids: [regEntry.id],
        participants: progParticipants,
        statuses: [status],
      });
    } else {
      if (!existingProg.registration_ids.includes(regEntry.id)) {
        existingProg.registration_ids.push(regEntry.id);
        existingProg.registration_count = existingProg.registration_ids.length;
      }
      for (const pp of progParticipants) {
        if (!existingProg.participants.some((x) => x.id === pp.id)) {
          existingProg.participants.push(pp);
        }
      }
      if (!existingProg.statuses.includes(status)) {
        existingProg.statuses.push(status);
      }
    }
  }

  const participants = teamParticipantsRaw
    .map((p) => {
      const pid = String(p.id ?? '');
      return {
        id: pid,
        name: String(p.name ?? ''),
        chest_number: p.chest_number != null ? String(p.chest_number) : '',
        category_code: p.category_code != null ? String(p.category_code) : '',
        profile_slug: p.profile_slug ? String(p.profile_slug) : null,
        status: String(p.status ?? 'active'),
        photo_url: p.photo_url ? String(p.photo_url) : null,
        festival_id: p.festival_id ? String(p.festival_id) : null,
        registrations: regsByPartId.get(pid) ?? [],
      };
    })
    .sort((a, b) => {
      const chestA = a.chest_number || 'ZZZ';
      const chestB = b.chest_number || 'ZZZ';
      if (chestA !== chestB) return chestA.localeCompare(chestB, undefined, { numeric: true });
      return a.name.localeCompare(b.name);
    });

  const programs = Array.from(programMap.values()).sort((a, b) => {
    const codeA = (a.item_code || '').toLowerCase();
    const codeB = (b.item_code || '').toLowerCase();
    if (codeA && codeB && codeA !== codeB) return codeA.localeCompare(codeB, undefined, { numeric: true });
    return a.name.localeCompare(b.name);
  });

  return {
    participants,
    programs,
    totalRegistrations: matchedRegistrationIds.size,
  };
}

/**
 * Computes participant count, distinct program count, and registration count for every team organisation.
 */
export function buildTeamStatsByOrganisation(params: {
  organisations: Array<{ id: string; name?: string | null }>;
  participants: Record<string, unknown>[];
  registrations: Record<string, unknown>[];
  groupMembers?: Record<string, unknown>[];
}): Record<string, TeamOrganisationStats> {
  const result: Record<string, TeamOrganisationStats> = {};
  for (const org of params.organisations ?? []) {
    const summary = buildTeamProgramSummary({
      organisationId: org.id,
      organisationName: org.name ?? null,
      participants: params.participants,
      registrations: params.registrations,
      groupMembers: params.groupMembers,
    });
    result[org.id] = {
      participantCount: summary.participants.length,
      programCount: summary.programs.length,
      registrationCount: summary.totalRegistrations,
    };
  }
  return result;
}

