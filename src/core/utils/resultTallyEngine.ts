import type { FestivalResult } from '../../services/resultVisibilityService';

export type CanonicalWorkflowStage = 'waiting_list' | 'tally_staging' | 'published';
export type WorkflowStage = CanonicalWorkflowStage | 'vault' | 'active_tally';
export type ReconciliationStatus = 'pending' | 'verified' | 'flagged';
export type SourceType = 'manual' | 'bulk_import' | 'festival_results';

export function normalizeWorkflowStage(raw: unknown): CanonicalWorkflowStage {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'published') return 'published';
  if (val === 'tally_staging' || val === 'active_tally') return 'tally_staging';
  return 'waiting_list';
}

export function isWaitingStage(stage?: WorkflowStage | string | null): boolean {
  return normalizeWorkflowStage(stage) === 'waiting_list';
}

export function isStagingStage(stage?: WorkflowStage | string | null): boolean {
  return normalizeWorkflowStage(stage) === 'tally_staging';
}

export function isPublishedStage(stage?: WorkflowStage | string | null): boolean {
  return normalizeWorkflowStage(stage) === 'published';
}

export interface DbTallyTeamStandingRow {
  rank: number;
  organisation_id: string | null;
  organisation_name: string;
  published_points: number;
  staging_points: number;
  total_points: number;
  published_program_count: number;
  staging_program_count: number;
  first_count: number;
  second_count: number;
  third_count: number;
}

/**
 * Selects a 1-based inclusive range of program IDs (e.g., programs 1 through 5)
 * from a displayed Waiting List array for batch movement into Tally Staging.
 */
export function selectProgramRangeIds(
  programs: Pick<StagedProgramResult, 'id'>[],
  startOneBased: number,
  endOneBased: number,
): string[] {
  if (!Array.isArray(programs) || programs.length === 0) return [];
  const rawStart = Math.floor(sanitizeNumber(startOneBased, 1));
  const rawEnd = Math.floor(sanitizeNumber(endOneBased, programs.length));
  const lo = Math.max(1, Math.min(rawStart, rawEnd));
  const hi = Math.min(programs.length, Math.max(rawStart, rawEnd));
  if (lo > programs.length || hi < 1) return [];
  return programs.slice(lo - 1, hi).map((p) => p.id).filter(Boolean);
}

export interface StagedWinnerEntry {
  id: string;
  registration_id?: string | null;
  rank: number;
  participant_name: string;
  chest_number?: string;
  organisation_id?: string | null;
  organisation_name: string;
  grade: string;
  points: number;
  score?: number | null;
}

export interface StagedProgramResult {
  id: string;
  tenant_id: string;
  festival_id: string;
  item_id: string | null;
  item_code: string;
  item_name: string;
  item_name_ml: string;
  category_name: string;
  is_group: boolean;
  entries_json: StagedWinnerEntry[];
  total_points: number;
  winner_count: number;
  workflow_stage: WorkflowStage;
  tally_order: number;
  reconciliation_status: ReconciliationStatus;
  reconciliation_notes: string;
  source_type: SourceType;
  batch_label: string;
  created_by: string | null;
  moved_to_tally_at: string | null;
  reconciled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StagedProgramDraft {
  item_id?: string | null;
  item_code: string;
  item_name: string;
  item_name_ml?: string;
  category_name: string;
  is_group?: boolean;
  entries: StagedWinnerEntry[];
  source_type?: SourceType;
  batch_label?: string;
  reconciliation_notes?: string;
}

export interface ProgramAuditIssue {
  severity: 'warning' | 'error';
  code:
    | 'NO_ENTRIES'
    | 'MISSING_UNIT'
    | 'MISSING_PARTICIPANT'
    | 'DUPLICATE_RANK'
    | 'NON_POSITIVE_POINTS'
    | 'FLAGGED';
  message: string;
}

export interface UnitContributionItem {
  staged_id: string;
  item_code: string;
  item_name: string;
  category_name: string;
  rank: number;
  participant_name: string;
  grade: string;
  points: number;
  reconciliation_status: ReconciliationStatus;
}

export interface UnitTallyRow {
  rank: number;
  organisation_id: string | null;
  organisation_name: string;
  total_points: number;
  program_count: number;
  winner_count: number;
  first_count: number;
  second_count: number;
  third_count: number;
  grade_counts: Record<string, number>;
  contributions: UnitContributionItem[];
}

export interface ActiveTallySummary {
  active_programs: number;
  verified_programs: number;
  flagged_programs: number;
  pending_programs: number;
  total_points: number;
  total_winners: number;
  unit_count: number;
  total_issues: number;
}

export interface ActiveTallyComputation {
  unitStandings: UnitTallyRow[];
  summary: ActiveTallySummary;
  issuesByProgramId: Record<string, ProgramAuditIssue[]>;
}

export interface PublicBaselineTeam {
  organisation_id?: string | null;
  organisation_name: string;
  total_points: number;
  first_place_count?: number;
  second_place_count?: number;
  third_place_count?: number;
  result_count?: number;
}

export interface FestivalTeamOption {
  id?: string | null;
  name: string;
}

export interface ParticipantDirectoryEntry {
  id?: string | null;
  name?: string | null;
  chest_number?: string | null;
  organisation_id?: string | null;
  org_name?: string | null;
}

export interface TeamResolutionDirectory {
  organisations?: FestivalTeamOption[];
  baselineTeams?: PublicBaselineTeam[];
  festivalResults?: FestivalResult[];
  participants?: ParticipantDirectoryEntry[];
}

export interface PublishedTeamStandingRow {
  rank: number;
  organisation_id: string | null;
  organisation_name: string;
  total_points: number;
  first_count: number;
  second_count: number;
  third_count: number;
  result_count: number;
}

export interface ProjectedTeamRow {
  organisation_id: string | null;
  organisation_name: string;
  current_points: number;
  current_rank: number | null;
  added_points: number;
  projected_points: number;
  projected_rank: number;
  /** Positive means the team climbed ranks (e.g. +1 = #2 -> #1), negative means dropped */
  rank_delta: number;
  is_new_to_board: boolean;
  added_program_count: number;
  first_count: number;
  second_count: number;
  third_count: number;
  contributions: UnitContributionItem[];
}

export interface ProjectedScoreboardResult {
  rows: ProjectedTeamRow[];
  total_current_points: number;
  total_added_points: number;
  total_projected_points: number;
  programs_in_tally: number;
  teams_gaining_points: number;
  leader_changed: boolean;
  current_leader: ProjectedTeamRow | null;
  projected_leader: ProjectedTeamRow | null;
}

export interface StagedProgramFilterOptions {
  stage?: WorkflowStage;
  search?: string;
  category?: string;
  reconciliationStatus?: ReconciliationStatus | 'all';
}

export interface BulkParseResult {
  programs: StagedProgramDraft[];
  errors: string[];
  rowCount: number;
}

export const SAMPLE_BULK_CSV = [
  'Program Code,Program Name,Category,Rank,Participant,Chest No,Unit,Grade,Points',
  'SJ-01,Pencil Drawing,Sub Junior,1,Abdul Salam Yaseen,101,Isfahan,A+,11',
  'SJ-01,Pencil Drawing,Sub Junior,2,Sinan Pakara,104,Tibreez,A,7',
  'SJ-01,Pencil Drawing,Sub Junior,3,Faris Ezhur,109,Isfahan,B,4',
  'JR-04,Elocution Malayalam,Junior,1,Muhammed Nafih,205,Cordoba,A+,11',
  'JR-04,Elocution Malayalam,Junior,2,Ameen Rashad,212,Isfahan,A,7',
  'JR-04,Elocution Malayalam,Junior,3,Zayd Kareem,218,Tibreez,A,5',
  'SR-09,Mapilappattu,Senior,1,Hisham K,302,Tibreez,A+,11',
  'SR-09,Mapilappattu,Senior,2,Salman Faris,311,Cordoba,A,7',
  'SR-09,Mapilappattu,Senior,3,Nihad P,315,Baghdad,B,4',
  'GN-12,Duff Muttu,General,1,Baghdad Team A,401,Baghdad,A+,16',
  'GN-12,Duff Muttu,General,2,Isfahan Team A,402,Isfahan,A,10',
  'GN-12,Duff Muttu,General,3,Cordoba Team A,403,Cordoba,B,6',
].join('\n');

let localIdSeq = 0;

export function makeEntryId(prefix = 'entry'): string {
  localIdSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${localIdSeq.toString(36)}`;
}

export function sanitizeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/[^0-9.-]/g, '');
    if (!cleaned) return fallback;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function parseRankNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value));
  }
  const str = String(value ?? '').trim().toLowerCase();
  if (!str) return 0;
  const match = str.match(/\d+/);
  if (!match) return 0;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
}

export function normalizeWinnerEntries(
  rawEntries: Partial<StagedWinnerEntry>[] | null | undefined,
): StagedWinnerEntry[] {
  if (!Array.isArray(rawEntries)) return [];
  const normalized: StagedWinnerEntry[] = [];

  for (let i = 0; i < rawEntries.length; i++) {
    const item = rawEntries[i];
    if (!item || typeof item !== 'object') continue;
    const participantName = String(item.participant_name ?? '').trim();
    const orgName = String(item.organisation_name ?? '').trim();
    const grade = String(item.grade ?? '').trim().toUpperCase();
    const rank = parseRankNumber(item.rank);
    const points = Math.max(0, Math.round(sanitizeNumber(item.points, 0) * 100) / 100);
    const chestNumber = String(item.chest_number ?? '').trim();
    const score =
      item.score === null || item.score === undefined || item.score === ('' as unknown)
        ? null
        : sanitizeNumber(item.score, 0);

    // Skip blank or untouched starter rows that have no participant, unit, or chest identifier
    if (!participantName && !orgName && !chestNumber) {
      continue;
    }

    normalized.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : makeEntryId('w'),
      rank,
      participant_name: participantName,
      chest_number: chestNumber,
      organisation_id: typeof item.organisation_id === 'string' && item.organisation_id.trim() ? item.organisation_id.trim() : null,
      organisation_name: orgName,
      grade,
      points,
      score,
    });
  }

  return normalized.sort((a, b) => {
    const aRank = a.rank > 0 ? a.rank : 999;
    const bRank = b.rank > 0 ? b.rank : 999;
    if (aRank !== bRank) return aRank - bRank;
    if (b.points !== a.points) return b.points - a.points;
    return a.participant_name.localeCompare(b.participant_name);
  });
}

export function summarizeProgramEntries(entries: StagedWinnerEntry[]): {
  total_points: number;
  winner_count: number;
} {
  const total = entries.reduce((sum, entry) => sum + Math.max(0, sanitizeNumber(entry.points, 0)), 0);
  return {
    total_points: Math.round(total * 100) / 100,
    winner_count: entries.length,
  };
}

export function auditStagedProgram(program: Pick<StagedProgramResult, 'entries_json' | 'reconciliation_status' | 'is_group'>): ProgramAuditIssue[] {
  const issues: ProgramAuditIssue[] = [];
  const entries = Array.isArray(program.entries_json) ? program.entries_json : [];

  if (entries.length === 0) {
    issues.push({
      severity: 'error',
      code: 'NO_ENTRIES',
      message: 'No winner or grade entries recorded for this program.',
    });
    return issues;
  }

  const rankCounts = new Map<number, number>();
  let missingUnitCount = 0;
  let missingParticipantCount = 0;
  let zeroPointRankedCount = 0;

  for (const entry of entries) {
    if (isPlaceholderTeamName(entry.organisation_name)) {
      missingUnitCount += 1;
    }
    if (!program.is_group && (!entry.participant_name || !entry.participant_name.trim())) {
      missingParticipantCount += 1;
    }
    if (entry.rank > 0 && entry.rank <= 3) {
      rankCounts.set(entry.rank, (rankCounts.get(entry.rank) ?? 0) + 1);
      if (sanitizeNumber(entry.points, 0) <= 0) {
        zeroPointRankedCount += 1;
      }
    }
  }

  for (const [rank, count] of rankCounts.entries()) {
    if (count > 1) {
      issues.push({
        severity: 'warning',
        code: 'DUPLICATE_RANK',
        message: `Rank #${rank} appears ${count} times (confirm if intentional tie).`,
      });
    }
  }

  if (missingUnitCount > 0) {
    issues.push({
      severity: 'warning',
      code: 'MISSING_UNIT',
      message: `${missingUnitCount} ${missingUnitCount === 1 ? 'entry is' : 'entries are'} missing a Unit/Team name.`,
    });
  }

  if (missingParticipantCount > 0) {
    issues.push({
      severity: 'warning',
      code: 'MISSING_PARTICIPANT',
      message: `${missingParticipantCount} ${missingParticipantCount === 1 ? 'entry is' : 'entries are'} missing a participant name.`,
    });
  }

  if (zeroPointRankedCount > 0) {
    issues.push({
      severity: 'warning',
      code: 'NON_POSITIVE_POINTS',
      message: `${zeroPointRankedCount} top-ranked ${zeroPointRankedCount === 1 ? 'winner has' : 'winners have'} 0 points.`,
    });
  }

  if (program.reconciliation_status === 'flagged') {
    issues.push({
      severity: 'warning',
      code: 'FLAGGED',
      message: 'Flagged for reconciliation review.',
    });
  }

  return issues;
}

const PLACEHOLDER_TEAM_NAMES = new Set([
  '',
  'null',
  'undefined',
  'unassigned',
  'unassigned team',
  'unassigned unit',
  'unknown',
  'unknown team',
  'unknown unit',
  'n/a',
  'none',
  '-',
]);

export function isPlaceholderTeamName(name?: string | null): boolean {
  if (name === null || name === undefined) return true;
  return PLACEHOLDER_TEAM_NAMES.has(String(name).trim().toLowerCase());
}

function normalizeLookupKey(value?: string | null): string {
  return String(value ?? '').trim().toLowerCase();
}

function buildTeamNameById(
  allFestivalTeams?: FestivalTeamOption[],
  baselineTeams?: PublicBaselineTeam[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const team of allFestivalTeams ?? []) {
    const id = String(team?.id ?? '').trim();
    const name = String(team?.name ?? '').trim();
    if (id && name && !isPlaceholderTeamName(name)) {
      map.set(id, name);
    }
  }
  for (const team of baselineTeams ?? []) {
    const id = String(team?.organisation_id ?? '').trim();
    const name = String(team?.organisation_name ?? '').trim();
    if (id && name && !isPlaceholderTeamName(name) && !map.has(id)) {
      map.set(id, name);
    }
  }
  return map;
}

/**
 * Heals staged program entries whose `organisation_name` is missing or a placeholder
 * (such as `"Unassigned"`) by cross-referencing visible festival teams, baseline standings,
 * festival results, and participant records (including `org_name`).
 */
export function resolveStagedProgramsTeamNames(
  programs: StagedProgramResult[],
  directory: TeamResolutionDirectory,
): StagedProgramResult[] {
  if (!Array.isArray(programs) || programs.length === 0) return programs;

  const teamNameById = new Map<string, string>();
  const teamIdByName = new Map<string, string>();

  const registerTeam = (idRaw?: string | null, nameRaw?: string | null) => {
    const id = String(idRaw ?? '').trim();
    const name = String(nameRaw ?? '').trim();
    if (id && name && !isPlaceholderTeamName(name)) {
      if (!teamNameById.has(id)) teamNameById.set(id, name);
      const lower = name.toLowerCase();
      if (!teamIdByName.has(lower)) teamIdByName.set(lower, id);
    }
  };

  for (const org of directory.organisations ?? []) {
    registerTeam(org.id, org.name);
  }
  for (const base of directory.baselineTeams ?? []) {
    registerTeam(base.organisation_id, base.organisation_name);
  }
  for (const res of directory.festivalResults ?? []) {
    registerTeam(res.organisation_id, res.organisation_name);
  }
  for (const part of directory.participants ?? []) {
    registerTeam(part.organisation_id, part.org_name);
  }

  interface TeamCandidate {
    organisation_id: string | null;
    organisation_name: string | null;
  }

  const byResultId = new Map<string, TeamCandidate>();
  const byRegId = new Map<string, TeamCandidate>();
  const byItemChest = new Map<string, TeamCandidate>();
  const byChest = new Map<string, TeamCandidate>();
  const byItemName = new Map<string, TeamCandidate>();
  const byName = new Map<string, TeamCandidate>();

  const toCandidate = (idRaw?: string | null, nameRaw?: string | null): TeamCandidate | null => {
    const id = String(idRaw ?? '').trim() || null;
    const rawName = String(nameRaw ?? '').trim();
    const resolvedName = (id && teamNameById.get(id)) || (!isPlaceholderTeamName(rawName) ? rawName : '');
    if (!id && !resolvedName) return null;
    return { organisation_id: id, organisation_name: resolvedName || null };
  };

  const setCandidate = (map: Map<string, TeamCandidate>, key: string, cand: TeamCandidate | null) => {
    if (!key || !cand) return;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, cand);
      return;
    }
    const existingHasName = Boolean(existing.organisation_name && !isPlaceholderTeamName(existing.organisation_name));
    const candHasName = Boolean(cand.organisation_name && !isPlaceholderTeamName(cand.organisation_name));
    if (!existingHasName && candHasName) {
      map.set(key, {
        organisation_id: cand.organisation_id || existing.organisation_id,
        organisation_name: cand.organisation_name,
      });
    } else if (!existing.organisation_id && cand.organisation_id) {
      map.set(key, {
        organisation_id: cand.organisation_id,
        organisation_name: existing.organisation_name || cand.organisation_name,
      });
    }
  };

  for (const res of directory.festivalResults ?? []) {
    const cand = toCandidate(res.organisation_id, res.organisation_name);
    if (!cand) continue;
    const resultId = String(res.result_id ?? '').trim();
    const regId = String(res.registration_id ?? '').trim();
    const itemId = String(res.item_id ?? '').trim();
    const chestKey = normalizeLookupKey(res.chest_number);
    const nameKey = normalizeLookupKey(res.participant_name);

    if (resultId) setCandidate(byResultId, resultId, cand);
    if (regId) setCandidate(byRegId, regId, cand);
    if (itemId && chestKey) setCandidate(byItemChest, `${itemId}::${chestKey}`, cand);
    if (chestKey) setCandidate(byChest, chestKey, cand);
    if (itemId && nameKey && !isPlaceholderTeamName(res.participant_name)) {
      setCandidate(byItemName, `${itemId}::${nameKey}`, cand);
    }
    if (nameKey && !isPlaceholderTeamName(res.participant_name)) {
      setCandidate(byName, nameKey, cand);
    }
  }

  for (const part of directory.participants ?? []) {
    const cand = toCandidate(part.organisation_id, part.org_name);
    if (!cand) continue;
    const chestKey = normalizeLookupKey(part.chest_number);
    const nameKey = normalizeLookupKey(part.name);
    if (chestKey) setCandidate(byChest, chestKey, cand);
    if (nameKey && !isPlaceholderTeamName(part.name)) {
      setCandidate(byName, nameKey, cand);
    }
  }

  const pickBestName = (cand?: TeamCandidate | null): { id: string | null; name: string } | null => {
    if (!cand) return null;
    const id = cand.organisation_id ? String(cand.organisation_id).trim() || null : null;
    const mapped = id ? teamNameById.get(id) : undefined;
    const direct = cand.organisation_name && !isPlaceholderTeamName(cand.organisation_name)
      ? cand.organisation_name.trim()
      : '';
    const bestName = mapped || direct;
    if (!bestName) return null;
    return { id: id || teamIdByName.get(bestName.toLowerCase()) || null, name: bestName };
  };

  let anyProgramChanged = false;
  const resolvedPrograms = programs.map((program) => {
    const entries = Array.isArray(program.entries_json) ? program.entries_json : [];
    if (entries.length === 0) return program;

    const itemId = String(program.item_id ?? '').trim();
    let anyEntryChanged = false;

    const nextEntries = entries.map((entry) => {
      const currentOrgId = entry.organisation_id ? String(entry.organisation_id).trim() || null : null;
      const currentOrgName = String(entry.organisation_name ?? '').trim();
      const needsName = isPlaceholderTeamName(currentOrgName);

      if (!needsName) {
        if (!currentOrgId) {
          const matchedId = teamIdByName.get(currentOrgName.toLowerCase()) ?? null;
          if (matchedId) {
            anyEntryChanged = true;
            return { ...entry, organisation_id: matchedId };
          }
        }
        return entry;
      }

      const chestKey = normalizeLookupKey(entry.chest_number);
      const nameKey = normalizeLookupKey(entry.participant_name);
      const regId = entry.registration_id ? String(entry.registration_id).trim() : '';
      const entryId = entry.id ? String(entry.id).trim() : '';

      const resolved =
        (currentOrgId && teamNameById.get(currentOrgId)
          ? { id: currentOrgId, name: teamNameById.get(currentOrgId)! }
          : null) ||
        pickBestName(entryId ? byResultId.get(entryId) : null) ||
        pickBestName(regId ? byRegId.get(regId) : null) ||
        pickBestName(itemId && chestKey ? byItemChest.get(`${itemId}::${chestKey}`) : null) ||
        pickBestName(chestKey ? byChest.get(chestKey) : null) ||
        pickBestName(itemId && nameKey ? byItemName.get(`${itemId}::${nameKey}`) : null) ||
        pickBestName(nameKey ? byName.get(nameKey) : null);

      if (!resolved) return entry;

      anyEntryChanged = true;
      const nextParticipantName =
        program.is_group &&
        (isPlaceholderTeamName(entry.participant_name) ||
          entry.participant_name?.trim().toLowerCase() === 'group team')
          ? resolved.name
          : entry.participant_name;

      return {
        ...entry,
        organisation_id: currentOrgId || resolved.id,
        organisation_name: resolved.name,
        participant_name: nextParticipantName,
      };
    });

    if (!anyEntryChanged) return program;
    anyProgramChanged = true;
    return {
      ...program,
      entries_json: nextEntries,
    };
  });

  return anyProgramChanged ? resolvedPrograms : programs;
}

export function computeActiveTally(
  programs: StagedProgramResult[],
  allFestivalTeams?: FestivalTeamOption[],
): ActiveTallyComputation {
  const activePrograms = programs.filter((p) => isStagingStage(p.workflow_stage));
  const teamNameById = buildTeamNameById(allFestivalTeams);
  const unitMap = new Map<
    string,
    {
      organisation_id: string | null;
      organisation_name: string;
      total_points: number;
      programIds: Set<string>;
      winner_count: number;
      first_count: number;
      second_count: number;
      third_count: number;
      grade_counts: Record<string, number>;
      contributions: UnitContributionItem[];
    }
  >();
  const idToKey = new Map<string, string>();

  const issuesByProgramId: Record<string, ProgramAuditIssue[]> = {};
  let verifiedPrograms = 0;
  let flaggedPrograms = 0;
  let pendingPrograms = 0;
  let totalPoints = 0;
  let totalWinners = 0;
  let totalIssues = 0;

  for (const program of activePrograms) {
    if (program.reconciliation_status === 'verified') verifiedPrograms += 1;
    else if (program.reconciliation_status === 'flagged') flaggedPrograms += 1;
    else pendingPrograms += 1;

    const issues = auditStagedProgram(program);
    issuesByProgramId[program.id] = issues;
    totalIssues += issues.length;

    const entries = Array.isArray(program.entries_json) ? program.entries_json : [];
    for (const entry of entries) {
      const pts = Math.max(0, sanitizeNumber(entry.points, 0));
      totalPoints += pts;
      totalWinners += 1;

      const orgId = entry.organisation_id ? String(entry.organisation_id).trim() || null : null;
      const rawLabel = String(entry.organisation_name ?? '').trim();
      const unitLabel =
        (!isPlaceholderTeamName(rawLabel) ? rawLabel : '') ||
        (orgId ? teamNameById.get(orgId) || '' : '');
      if (!unitLabel || isPlaceholderTeamName(unitLabel)) {
        continue;
      }
      if (orgId && !teamNameById.has(orgId)) {
        teamNameById.set(orgId, unitLabel);
      }
      const existingKey = (orgId && idToKey.get(orgId)) || unitLabel.toLowerCase();
      let bucket = unitMap.get(existingKey);
      if (!bucket) {
        bucket = {
          organisation_id: orgId,
          organisation_name: unitLabel,
          total_points: 0,
          programIds: new Set<string>(),
          winner_count: 0,
          first_count: 0,
          second_count: 0,
          third_count: 0,
          grade_counts: {},
          contributions: [],
        };
        unitMap.set(existingKey, bucket);
        if (orgId) idToKey.set(orgId, existingKey);
      } else if (isPlaceholderTeamName(bucket.organisation_name) && !isPlaceholderTeamName(unitLabel)) {
        const nextKey = unitLabel.toLowerCase();
        unitMap.delete(existingKey);
        bucket.organisation_name = unitLabel;
        if (!bucket.organisation_id && orgId) bucket.organisation_id = orgId;
        unitMap.set(nextKey, bucket);
        if (bucket.organisation_id) idToKey.set(bucket.organisation_id, nextKey);
      }

      bucket.total_points = Math.round((bucket.total_points + pts) * 100) / 100;
      bucket.programIds.add(program.id);
      bucket.winner_count += 1;
      if (entry.rank === 1) bucket.first_count += 1;
      else if (entry.rank === 2) bucket.second_count += 1;
      else if (entry.rank === 3) bucket.third_count += 1;

      const grade = entry.grade?.trim().toUpperCase();
      if (grade) {
        bucket.grade_counts[grade] = (bucket.grade_counts[grade] ?? 0) + 1;
      }

      bucket.contributions.push({
        staged_id: program.id,
        item_code: program.item_code || '',
        item_name: program.item_name,
        category_name: program.category_name || 'General',
        rank: entry.rank,
        participant_name: entry.participant_name || bucket.organisation_name,
        grade: grade || '-',
        points: pts,
        reconciliation_status: program.reconciliation_status,
      });
    }
  }

  const sortedUnits = Array.from(unitMap.values()).sort((a, b) => {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.first_count !== a.first_count) return b.first_count - a.first_count;
    if (b.second_count !== a.second_count) return b.second_count - a.second_count;
    if (b.third_count !== a.third_count) return b.third_count - a.third_count;
    return a.organisation_name.localeCompare(b.organisation_name);
  });

  const unitStandings: UnitTallyRow[] = [];
  let prevPoints: number | null = null;
  let currentRank = 0;

  for (let i = 0; i < sortedUnits.length; i++) {
    const u = sortedUnits[i];
    if (prevPoints === null || u.total_points !== prevPoints) {
      currentRank = i + 1;
      prevPoints = u.total_points;
    }
    unitStandings.push({
      rank: currentRank,
      organisation_id: u.organisation_id,
      organisation_name: u.organisation_name,
      total_points: u.total_points,
      program_count: u.programIds.size,
      winner_count: u.winner_count,
      first_count: u.first_count,
      second_count: u.second_count,
      third_count: u.third_count,
      grade_counts: u.grade_counts,
      contributions: u.contributions.sort((a, b) => b.points - a.points || a.item_name.localeCompare(b.item_name)),
    });
  }

  return {
    unitStandings,
    summary: {
      active_programs: activePrograms.length,
      verified_programs: verifiedPrograms,
      flagged_programs: flaggedPrograms,
      pending_programs: pendingPrograms,
      total_points: Math.round(totalPoints * 100) / 100,
      total_winners: totalWinners,
      unit_count: unitStandings.length,
      total_issues: totalIssues,
    },
    issuesByProgramId,
  };
}

function roundPoints(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Merges already-published public team points with the programs currently selected
 * in the Tally Area so coordinators see each team's Current Points, +New Points,
 * Projected New Total, and Rank Movement in real time before publishing.
 */
export function computeProjectedTeamStandings(
  baselineTeams: PublicBaselineTeam[],
  programs: StagedProgramResult[],
  allFestivalTeams?: FestivalTeamOption[],
): ProjectedScoreboardResult {
  const activePrograms = programs.filter((p) => isStagingStage(p.workflow_stage));

  // Pre-seed known real team names BEFORE reading baseline/active entries so placeholder names
  // like "Unassigned" never shadow real festival teams matching the same organisation_id.
  const teamNameById = buildTeamNameById(allFestivalTeams, baselineTeams);

  // 1. Normalize & rank baseline published teams
  const normalizedBaseline = (baselineTeams ?? [])
    .filter((t) => String(t?.organisation_name ?? '').trim().length > 0 || String(t?.organisation_id ?? '').trim().length > 0)
    .map((t) => {
      const orgId = t.organisation_id ? String(t.organisation_id).trim() || null : null;
      const rawName = String(t.organisation_name ?? '').trim();
      const resolvedName =
        (!isPlaceholderTeamName(rawName) ? rawName : '') ||
        (orgId ? teamNameById.get(orgId) || '' : '');
      return {
        organisation_id: orgId,
        organisation_name: resolvedName,
        current_points: roundPoints(Math.max(0, sanitizeNumber(t.total_points, 0))),
        first_count: Math.max(0, Math.floor(sanitizeNumber(t.first_place_count, 0))),
        second_count: Math.max(0, Math.floor(sanitizeNumber(t.second_place_count, 0))),
        third_count: Math.max(0, Math.floor(sanitizeNumber(t.third_place_count, 0))),
      };
    })
    .filter((t) => t.organisation_name.length > 0 && !isPlaceholderTeamName(t.organisation_name))
    .sort((a, b) => {
      if (b.current_points !== a.current_points) return b.current_points - a.current_points;
      if (b.first_count !== a.first_count) return b.first_count - a.first_count;
      if (b.second_count !== a.second_count) return b.second_count - a.second_count;
      if (b.third_count !== a.third_count) return b.third_count - a.third_count;
      return a.organisation_name.localeCompare(b.organisation_name);
    });

  interface WorkingTeam {
    organisation_id: string | null;
    organisation_name: string;
    current_points: number;
    current_rank: number | null;
    added_points: number;
    programIds: Set<string>;
    first_count: number;
    second_count: number;
    third_count: number;
    contributions: UnitContributionItem[];
  }

  const byKey = new Map<string, WorkingTeam>();
  const idToKey = new Map<string, string>();

  let prevBasePts: number | null = null;
  let baseRank = 0;
  for (let i = 0; i < normalizedBaseline.length; i++) {
    const t = normalizedBaseline[i];
    if (prevBasePts === null || t.current_points !== prevBasePts) {
      baseRank = i + 1;
      prevBasePts = t.current_points;
    }
    const key = t.organisation_name.toLowerCase();
    const bucket: WorkingTeam = {
      organisation_id: t.organisation_id,
      organisation_name: t.organisation_name,
      current_points: t.current_points,
      current_rank: baseRank,
      added_points: 0,
      programIds: new Set<string>(),
      first_count: t.first_count,
      second_count: t.second_count,
      third_count: t.third_count,
      contributions: [],
    };
    byKey.set(key, bucket);
    if (t.organisation_id) {
      idToKey.set(t.organisation_id, key);
    }
  }

  // 2. Apply points from programs currently in the Tally Area
  let totalAddedPoints = 0;
  for (const program of activePrograms) {
    const entries = Array.isArray(program.entries_json) ? program.entries_json : [];
    for (const entry of entries) {
      const pts = roundPoints(Math.max(0, sanitizeNumber(entry.points, 0)));
      const orgId = entry.organisation_id ? String(entry.organisation_id).trim() || null : null;
      const rawOrgName = String(entry.organisation_name ?? '').trim();
      const orgName =
        (!isPlaceholderTeamName(rawOrgName) ? rawOrgName : '') ||
        (orgId ? teamNameById.get(orgId) || '' : '');
      if (!orgName || isPlaceholderTeamName(orgName)) {
        continue;
      }
      if (orgId && !teamNameById.has(orgId)) {
        teamNameById.set(orgId, orgName);
      }
      const existingKey = (orgId && idToKey.get(orgId)) || orgName.toLowerCase();

      let bucket = byKey.get(existingKey);
      if (!bucket) {
        bucket = {
          organisation_id: orgId,
          organisation_name: orgName,
          current_points: 0,
          current_rank: null,
          added_points: 0,
          programIds: new Set<string>(),
          first_count: 0,
          second_count: 0,
          third_count: 0,
          contributions: [],
        };
        byKey.set(existingKey, bucket);
        if (orgId) idToKey.set(orgId, existingKey);
      } else if (isPlaceholderTeamName(bucket.organisation_name) && !isPlaceholderTeamName(orgName)) {
        const nextKey = orgName.toLowerCase();
        byKey.delete(existingKey);
        bucket.organisation_name = orgName;
        if (!bucket.organisation_id && orgId) bucket.organisation_id = orgId;
        byKey.set(nextKey, bucket);
        if (bucket.organisation_id) idToKey.set(bucket.organisation_id, nextKey);
      }

      bucket.added_points = roundPoints(bucket.added_points + pts);
      totalAddedPoints = roundPoints(totalAddedPoints + pts);
      bucket.programIds.add(program.id);
      if (entry.rank === 1) bucket.first_count += 1;
      else if (entry.rank === 2) bucket.second_count += 1;
      else if (entry.rank === 3) bucket.third_count += 1;

      bucket.contributions.push({
        staged_id: program.id,
        item_code: program.item_code || '',
        item_name: program.item_name,
        category_name: program.category_name || 'General',
        rank: entry.rank,
        participant_name: entry.participant_name || bucket.organisation_name,
        grade: entry.grade?.trim().toUpperCase() || '-',
        points: pts,
        reconciliation_status: program.reconciliation_status,
      });
    }
  }

  // 2b. Ensure every registered festival team appears in the Active Tally standings (even at 0 marks)
  for (const team of allFestivalTeams ?? []) {
    const teamName = String(team?.name ?? '').trim();
    if (!teamName || isPlaceholderTeamName(teamName)) continue;
    const teamId = team?.id ? String(team.id) : null;
    const existingKey = (teamId && idToKey.get(teamId)) || teamName.toLowerCase();
    if (!byKey.has(existingKey)) {
      byKey.set(existingKey, {
        organisation_id: teamId,
        organisation_name: teamName,
        current_points: 0,
        current_rank: null,
        added_points: 0,
        programIds: new Set<string>(),
        first_count: 0,
        second_count: 0,
        third_count: 0,
        contributions: [],
      });
      if (teamId) idToKey.set(teamId, existingKey);
    }
  }

  // 3. Rank projected standings (strictly descending: highest total marks to lowest)
  const sorted = Array.from(byKey.values()).sort((a, b) => {
    const aProj = roundPoints(a.current_points + a.added_points);
    const bProj = roundPoints(b.current_points + b.added_points);
    if (bProj !== aProj) return bProj - aProj;
    if (b.first_count !== a.first_count) return b.first_count - a.first_count;
    if (b.second_count !== a.second_count) return b.second_count - a.second_count;
    if (b.third_count !== a.third_count) return b.third_count - a.third_count;
    return a.organisation_name.localeCompare(b.organisation_name);
  });

  const rows: ProjectedTeamRow[] = [];
  let prevProjPts: number | null = null;
  let projRank = 0;

  for (let i = 0; i < sorted.length; i++) {
    const team = sorted[i];
    const projectedPoints = roundPoints(team.current_points + team.added_points);
    if (prevProjPts === null || projectedPoints !== prevProjPts) {
      projRank = i + 1;
      prevProjPts = projectedPoints;
    }
    const rankDelta = team.current_rank !== null ? team.current_rank - projRank : 0;
    rows.push({
      organisation_id: team.organisation_id,
      organisation_name: team.organisation_name,
      current_points: team.current_points,
      current_rank: team.current_rank,
      added_points: team.added_points,
      projected_points: projectedPoints,
      projected_rank: projRank,
      rank_delta: rankDelta,
      is_new_to_board: team.current_rank === null,
      added_program_count: team.programIds.size,
      first_count: team.first_count,
      second_count: team.second_count,
      third_count: team.third_count,
      contributions: team.contributions.sort(
        (a, b) => b.points - a.points || a.item_name.localeCompare(b.item_name),
      ),
    });
  }

  const totalCurrentPoints = roundPoints(
    rows.reduce((sum, r) => sum + r.current_points, 0),
  );
  const totalProjectedPoints = roundPoints(totalCurrentPoints + totalAddedPoints);
  const currentLeader =
    rows.find((r) => r.current_rank === 1) ?? null;
  const projectedLeader = rows[0] ?? null;
  const leaderChanged = Boolean(
    activePrograms.length > 0 &&
      currentLeader &&
      projectedLeader &&
      currentLeader.organisation_name.toLowerCase() !==
        projectedLeader.organisation_name.toLowerCase(),
  );

  return {
    rows,
    total_current_points: totalCurrentPoints,
    total_added_points: totalAddedPoints,
    total_projected_points: totalProjectedPoints,
    programs_in_tally: activePrograms.length,
    teams_gaining_points: rows.filter((r) => r.added_points > 0).length,
    leader_changed: leaderChanged,
    current_leader: currentLeader,
    projected_leader: projectedLeader,
  };
}

/**
 * Generates a plain-English confirmation message showing coordinators the exact
 * scoreboard impact right before publishing one or multiple programs to the public.
 */
export function buildPublishConfirmationSummary(
  programsToPublish: StagedProgramResult[],
  baselineTeams: PublicBaselineTeam[],
): string {
  if (programsToPublish.length === 0) {
    return 'Select at least one program to publish to the public leaderboard.';
  }

  const simulated = computeProjectedTeamStandings(
    baselineTeams,
    programsToPublish.map((p) => ({ ...p, workflow_stage: 'tally_staging' })),
  );

  const label =
    programsToPublish.length === 1
      ? `"${programsToPublish[0].item_name}"`
      : `${programsToPublish.length} programs`;
  const ptsText = simulated.total_added_points > 0 ? ` (+${simulated.total_added_points} pts)` : '';
  const leader = simulated.projected_leader;

  if (leader) {
    if (simulated.leader_changed) {
      return `Publishing ${label}${ptsText} will move ${leader.organisation_name} into #1 with ${leader.projected_points} pts and make results live on the Public Leaderboard.`;
    }
    return `Publishing ${label}${ptsText} will update ${leader.organisation_name} at #1 (${leader.projected_points} pts) and make results live on the Public Leaderboard.`;
  }

  return `Publishing ${label}${ptsText} will make these results visible immediately on the Public Leaderboard.`;
}

export function filterStagedPrograms(
  programs: StagedProgramResult[],
  options: StagedProgramFilterOptions,
): StagedProgramResult[] {
  const search = (options.search ?? '').trim().toLowerCase();
  const category = (options.category ?? '').trim();
  const status = options.reconciliationStatus ?? 'all';

  return programs
    .filter((program) => {
      if (options.stage && normalizeWorkflowStage(program.workflow_stage) !== normalizeWorkflowStage(options.stage)) {
        return false;
      }
      if (category && category !== 'ALL' && program.category_name !== category) return false;
      if (status !== 'all' && program.reconciliation_status !== status) return false;
      if (search) {
        const haystack = [
          program.item_code,
          program.item_name,
          program.item_name_ml,
          program.category_name,
          program.batch_label,
          program.reconciliation_notes,
          ...(program.entries_json ?? []).flatMap((e) => [
            e.participant_name,
            e.organisation_name,
            e.chest_number ?? '',
            e.grade,
          ]),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (options.stage && isStagingStage(options.stage)) {
        if (a.tally_order !== b.tally_order) return a.tally_order - b.tally_order;
      }
      return String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at));
    });
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(headerLine: string): string {
  const tabs = (headerLine.match(/\t/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  const pipes = (headerLine.match(/\|/g) ?? []).length;
  if (tabs >= commas && tabs >= pipes && tabs > 0) return '\t';
  if (pipes > commas && pipes > 0) return '|';
  return ',';
}

type ColumnKey =
  | 'item_code'
  | 'item_name'
  | 'category_name'
  | 'rank'
  | 'participant_name'
  | 'chest_number'
  | 'organisation_name'
  | 'grade'
  | 'points'
  | 'score'
  | 'is_group';

function matchHeaderColumn(rawHeader: string): ColumnKey | null {
  const h = rawHeader.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
  if (/^(program |item )?code$/.test(h)) return 'item_code';
  if (/^(program|item|event|competition)( name| title)?$/.test(h)) return 'item_name';
  if (/^(category|section|division|cat)$/.test(h)) return 'category_name';
  if (/^(rank|pos|position|place|prize)$/.test(h)) return 'rank';
  if (/^(participant|student|winner|candidate|name)( name)?$/.test(h)) return 'participant_name';
  if (/^(chest|chest no|chest number|code no|reg no)$/.test(h)) return 'chest_number';
  if (/^(unit|team|org|organisation|organization|campus|school|college|house)( name)?$/.test(h)) return 'organisation_name';
  if (/^(grade|grp grade)$/.test(h)) return 'grade';
  if (/^(points|pts|point|awarded points)$/.test(h)) return 'points';
  if (/^(score|marks|mark|total marks)$/.test(h)) return 'score';
  if (/^(group|is group|type)$/.test(h)) return 'is_group';
  return null;
}

export function parseBulkResultsInput(rawText: string, batchLabel = ''): BulkParseResult {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    return { programs: [], errors: ['Paste CSV, spreadsheet rows, or JSON to preview.'], rowCount: 0 };
  }

  // JSON array support
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown[];
      if (!Array.isArray(parsed)) {
        return { programs: [], errors: ['JSON input must be an array of program results.'], rowCount: 0 };
      }
      const programs: StagedProgramDraft[] = [];
      const errors: string[] = [];
      for (let i = 0; i < parsed.length; i++) {
        const obj = parsed[i] as Record<string, unknown>;
        const itemName = String(obj?.item_name ?? obj?.program ?? obj?.name ?? '').trim();
        if (!itemName) {
          errors.push(`JSON item #${i + 1} is missing item_name.`);
          continue;
        }
        const entries = normalizeWinnerEntries(
          Array.isArray(obj.entries)
            ? (obj.entries as Partial<StagedWinnerEntry>[])
            : Array.isArray(obj.entries_json)
              ? (obj.entries_json as Partial<StagedWinnerEntry>[])
              : [],
        );
        programs.push({
          item_code: String(obj.item_code ?? obj.code ?? '').trim(),
          item_name: itemName,
          item_name_ml: String(obj.item_name_ml ?? '').trim(),
          category_name: String(obj.category_name ?? obj.category ?? 'General').trim() || 'General',
          is_group: Boolean(obj.is_group),
          entries,
          source_type: 'bulk_import',
          batch_label: batchLabel.trim(),
        });
      }
      return { programs, errors, rowCount: parsed.length };
    } catch {
      return { programs: [], errors: ['Invalid JSON syntax. Check brackets and quotes.'], rowCount: 0 };
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { programs: [], errors: ['No rows found.'], rowCount: 0 };
  }

  const delimiter = detectDelimiter(lines[0]);
  const firstRowCells = splitDelimitedLine(lines[0], delimiter);
  const matchedHeaders = firstRowCells.map(matchHeaderColumn);
  const hasHeaderRow = matchedHeaders.filter(Boolean).length >= 2;

  const colIndex: Partial<Record<ColumnKey, number>> = {};
  if (hasHeaderRow) {
    matchedHeaders.forEach((key, idx) => {
      if (key && colIndex[key] === undefined) {
        colIndex[key] = idx;
      }
    });
  } else {
    // Positional fallback: Code, Program, Category, Rank, Participant, Chest No, Unit, Grade, Points
    colIndex.item_code = 0;
    colIndex.item_name = 1;
    colIndex.category_name = 2;
    colIndex.rank = 3;
    colIndex.participant_name = 4;
    colIndex.chest_number = 5;
    colIndex.organisation_name = 6;
    colIndex.grade = 7;
    colIndex.points = 8;
  }

  const dataLines = hasHeaderRow ? lines.slice(1) : lines;
  const grouped = new Map<string, StagedProgramDraft>();
  const errors: string[] = [];

  for (let i = 0; i < dataLines.length; i++) {
    const rowNo = hasHeaderRow ? i + 2 : i + 1;
    const cells = splitDelimitedLine(dataLines[i], delimiter);
    const getCell = (key: ColumnKey): string => {
      const idx = colIndex[key];
      return idx !== undefined && idx < cells.length ? cells[idx].trim() : '';
    };

    const itemCode = getCell('item_code');
    const itemName = getCell('item_name');
    const categoryName = getCell('category_name') || 'General';
    const participantName = getCell('participant_name');
    const chestNumber = getCell('chest_number');
    const organisationName = getCell('organisation_name');
    const grade = getCell('grade').toUpperCase();
    const rank = parseRankNumber(getCell('rank'));
    const points = sanitizeNumber(getCell('points'), 0);
    const scoreRaw = getCell('score');
    const score = scoreRaw ? sanitizeNumber(scoreRaw, 0) : null;
    const groupCell = getCell('is_group').toLowerCase();
    const isGroup = groupCell === 'true' || groupCell === '1' || groupCell === 'yes' || groupCell === 'group';

    if (!itemName) {
      errors.push(`Row ${rowNo}: Program Name is required.`);
      continue;
    }

    const groupKey = `${itemCode.toLowerCase()}::${itemName.toLowerCase()}::${categoryName.toLowerCase()}`;
    let draft = grouped.get(groupKey);
    if (!draft) {
      draft = {
        item_code: itemCode,
        item_name: itemName,
        category_name: categoryName,
        is_group: isGroup,
        entries: [],
        source_type: 'bulk_import',
        batch_label: batchLabel.trim(),
      };
      grouped.set(groupKey, draft);
    } else if (isGroup) {
      draft.is_group = true;
    }

    draft.entries.push({
      id: makeEntryId(`r${rowNo}`),
      rank,
      participant_name: participantName,
      chest_number: chestNumber,
      organisation_id: null,
      organisation_name: organisationName,
      grade,
      points,
      score,
    });
  }

  const programs = Array.from(grouped.values()).map((draft) => ({
    ...draft,
    entries: normalizeWinnerEntries(draft.entries),
  }));

  return {
    programs,
    errors,
    rowCount: dataLines.length,
  };
}

export function groupFestivalResultsIntoDrafts(results: FestivalResult[]): StagedProgramDraft[] {
  const byItem = new Map<string, StagedProgramDraft>();

  for (const r of results) {
    const itemKey = r.item_id || `${r.item_code || ''}::${r.item_name || ''}`;
    if (!itemKey) continue;

    let draft = byItem.get(itemKey);
    if (!draft) {
      draft = {
        item_id: r.item_id || null,
        item_code: r.item_code || '',
        item_name: r.item_name || 'Untitled Program',
        item_name_ml: r.item_name_ml || '',
        category_name: r.category_code || 'General',
        is_group: Boolean(r.is_group),
        entries: [],
        source_type: 'festival_results',
        batch_label: 'Festival Results Snapshot',
      };
      byItem.set(itemKey, draft);
    }

    draft.entries.push({
      id: r.id || makeEntryId('fr'),
      rank: parseRankNumber(r.rank),
      participant_name: r.is_group
        ? r.organisation_name || r.participant_name || 'Group Team'
        : r.participant_name || (r.chest_number ? `Chest #${r.chest_number}` : 'Participant'),
      chest_number: r.chest_number || '',
      organisation_id: r.organisation_id || null,
      organisation_name: r.organisation_name || 'Unassigned',
      grade: (r.grade || '').toUpperCase(),
      points: sanitizeNumber(r.points_awarded, 0),
      score: r.total_score ?? null,
    });
  }

  return Array.from(byItem.values())
    .map((draft) => ({
      ...draft,
      entries: normalizeWinnerEntries(draft.entries),
    }))
    .sort((a, b) => a.item_name.localeCompare(b.item_name));
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, carriage return)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildReconciliationCsv(
  activePrograms: StagedProgramResult[],
  unitStandings: UnitTallyRow[],
): string {
  const lines: string[] = [];

  lines.push('SECTION,UNIT STANDINGS TALLY');
  lines.push(
    ['Rank', 'Unit / Team', 'Total Points', 'Programs Counted', 'Winners', '1st', '2nd', '3rd']
      .map(escapeCsvCell)
      .join(','),
  );
  for (const unit of unitStandings) {
    lines.push(
      [
        unit.rank,
        unit.organisation_name,
        unit.total_points,
        unit.program_count,
        unit.winner_count,
        unit.first_count,
        unit.second_count,
        unit.third_count,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  lines.push('');
  lines.push('SECTION,ACTIVE TALLY PROGRAM RECONCILIATION');
  lines.push(
    [
      'Order',
      'Program Code',
      'Program Name',
      'Category',
      'Reconciliation Status',
      'Rank',
      'Participant',
      'Chest No',
      'Unit / Team',
      'Grade',
      'Points',
      'Reconciliation Notes',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  for (let i = 0; i < activePrograms.length; i++) {
    const program = activePrograms[i];
    const entries = program.entries_json ?? [];
    if (entries.length === 0) {
      lines.push(
        [
          i + 1,
          program.item_code,
          program.item_name,
          program.category_name,
          program.reconciliation_status,
          '',
          '',
          '',
          '',
          '',
          0,
          program.reconciliation_notes,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
      continue;
    }
    for (const entry of entries) {
      lines.push(
        [
          i + 1,
          program.item_code,
          program.item_name,
          program.category_name,
          program.reconciliation_status,
          entry.rank > 0 ? entry.rank : '-',
          entry.participant_name,
          entry.chest_number || '',
          entry.organisation_name,
          entry.grade,
          entry.points,
          program.reconciliation_notes,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }

  return lines.join('\r\n');
}

/**
 * Computes the ranked overall team standings (highest to lowest total marks)
 * for all published tallied results, ensuring every festival team is represented.
 */
export function computePublishedTeamStandings(
  baselineTeams: PublicBaselineTeam[],
  publishedPrograms: StagedProgramResult[],
  allFestivalTeams?: FestivalTeamOption[],
): PublishedTeamStandingRow[] {
  const byKey = new Map<
    string,
    {
      organisation_id: string | null;
      organisation_name: string;
      total_points: number;
      first_count: number;
      second_count: number;
      third_count: number;
      result_count: number;
    }
  >();
  const teamNameById = buildTeamNameById(allFestivalTeams, baselineTeams);
  const idToKey = new Map<string, string>();

  const hasBaselinePoints = (baselineTeams ?? []).some(
    (t) => sanitizeNumber(t.total_points, 0) > 0 || sanitizeNumber(t.result_count, 0) > 0,
  );

  for (const t of baselineTeams ?? []) {
    const orgId = t.organisation_id ? String(t.organisation_id).trim() || null : null;
    const rawName = String(t?.organisation_name ?? '').trim();
    const name =
      (!isPlaceholderTeamName(rawName) ? rawName : '') ||
      (orgId ? teamNameById.get(orgId) || '' : '');
    if (!name || isPlaceholderTeamName(name)) continue;
    const key = name.toLowerCase();
    byKey.set(key, {
      organisation_id: orgId,
      organisation_name: name,
      total_points: roundPoints(Math.max(0, sanitizeNumber(t.total_points, 0))),
      first_count: Math.max(0, Math.floor(sanitizeNumber(t.first_place_count, 0))),
      second_count: Math.max(0, Math.floor(sanitizeNumber(t.second_place_count, 0))),
      third_count: Math.max(0, Math.floor(sanitizeNumber(t.third_place_count, 0))),
      result_count: Math.max(0, Math.floor(sanitizeNumber(t.result_count, 0))),
    });
    if (orgId) idToKey.set(orgId, key);
  }

  // Include published programs not already aggregated in D1 baseline (e.g. manual-only published programs or empty baseline)
  const publishedOnly = (publishedPrograms ?? []).filter((p) => p.workflow_stage === 'published');
  for (const program of publishedOnly) {
    if (hasBaselinePoints && program.item_id) continue;
    for (const entry of program.entries_json ?? []) {
      const orgId = entry.organisation_id ? String(entry.organisation_id).trim() || null : null;
      const rawOrgName = String(entry.organisation_name ?? '').trim();
      const orgName =
        (!isPlaceholderTeamName(rawOrgName) ? rawOrgName : '') ||
        (orgId ? teamNameById.get(orgId) || '' : '');
      if (!orgName || isPlaceholderTeamName(orgName)) {
        continue;
      }
      if (orgId && !teamNameById.has(orgId)) {
        teamNameById.set(orgId, orgName);
      }
      const key = (orgId && idToKey.get(orgId)) || orgName.toLowerCase();
      let bucket = byKey.get(key);
      if (!bucket) {
        bucket = {
          organisation_id: orgId,
          organisation_name: orgName,
          total_points: 0,
          first_count: 0,
          second_count: 0,
          third_count: 0,
          result_count: 0,
        };
        byKey.set(key, bucket);
        if (orgId) idToKey.set(orgId, key);
      } else if (isPlaceholderTeamName(bucket.organisation_name) && !isPlaceholderTeamName(orgName)) {
        const nextKey = orgName.toLowerCase();
        byKey.delete(key);
        bucket.organisation_name = orgName;
        if (!bucket.organisation_id && orgId) bucket.organisation_id = orgId;
        byKey.set(nextKey, bucket);
        if (bucket.organisation_id) idToKey.set(bucket.organisation_id, nextKey);
      }
      bucket.total_points = roundPoints(bucket.total_points + Math.max(0, sanitizeNumber(entry.points, 0)));
      bucket.result_count += 1;
      if (entry.rank === 1) bucket.first_count += 1;
      else if (entry.rank === 2) bucket.second_count += 1;
      else if (entry.rank === 3) bucket.third_count += 1;
    }
  }

  // Include any remaining registered festival teams with 0 marks
  for (const team of allFestivalTeams ?? []) {
    const name = String(team?.name ?? '').trim();
    if (!name || isPlaceholderTeamName(name)) continue;
    const orgId = team?.id ? String(team.id) : null;
    const key = (orgId && idToKey.get(orgId)) || name.toLowerCase();
    if (!byKey.has(key)) {
      byKey.set(key, {
        organisation_id: orgId,
        organisation_name: name,
        total_points: 0,
        first_count: 0,
        second_count: 0,
        third_count: 0,
        result_count: 0,
      });
      if (orgId) idToKey.set(orgId, key);
    }
  }

  const sorted = Array.from(byKey.values()).sort((a, b) => {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.first_count !== a.first_count) return b.first_count - a.first_count;
    if (b.second_count !== a.second_count) return b.second_count - a.second_count;
    if (b.third_count !== a.third_count) return b.third_count - a.third_count;
    return a.organisation_name.localeCompare(b.organisation_name);
  });

  const ranked: PublishedTeamStandingRow[] = [];
  let prevPts: number | null = null;
  let rank = 0;
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    if (prevPts === null || item.total_points !== prevPts) {
      rank = i + 1;
      prevPts = item.total_points;
    }
    ranked.push({
      rank,
      organisation_id: item.organisation_id,
      organisation_name: item.organisation_name,
      total_points: item.total_points,
      first_count: item.first_count,
      second_count: item.second_count,
      third_count: item.third_count,
      result_count: item.result_count,
    });
  }
  return ranked;
}

/**
 * Builds an Excel-friendly (UTF-8 BOM) CSV of published tallied results
 * containing:
 * 1) Overall Team Standings strictly sorted highest to lowest total marks, and
 * 2) Published Program Results with winners ordered strictly by rank (#1, #2, #3...).
 */
export function buildPublishedTalliedResultsCsv(input: {
  festivalName?: string;
  publishedPrograms: StagedProgramResult[];
  teamStandings: PublishedTeamStandingRow[];
  exportedAt?: string;
}): string {
  const lines: string[] = [];
  const exportedAt = input.exportedAt || new Date().toISOString();
  const orderedPrograms = [...(input.publishedPrograms ?? [])]
    .filter((p) => p.workflow_stage === 'published')
    .sort((a, b) => {
      const catCmp = (a.category_name || '').localeCompare(b.category_name || '');
      if (catCmp !== 0) return catCmp;
      const codeCmp = (a.item_code || '').localeCompare(b.item_code || '', undefined, { numeric: true });
      if (codeCmp !== 0) return codeCmp;
      return (a.item_name || '').localeCompare(b.item_name || '');
    });

  lines.push(['REPORT', 'PUBLISHED TALLIED RESULTS (RANKED ORDER)'].map(escapeCsvCell).join(','));
  if (input.festivalName) {
    lines.push(['Festival', input.festivalName].map(escapeCsvCell).join(','));
  }
  lines.push(['Exported At', exportedAt].map(escapeCsvCell).join(','));
  lines.push(['Published Programs', orderedPrograms.length].map(escapeCsvCell).join(','));
  lines.push(['Total Teams', input.teamStandings.length].map(escapeCsvCell).join(','));
  lines.push('');

  lines.push(['SECTION', 'OVERALL TEAM STANDINGS (HIGHEST TO LOWEST)'].map(escapeCsvCell).join(','));
  lines.push(
    ['Rank', 'Team / Unit', 'Total Marks / Points', '1st Places', '2nd Places', '3rd Places', 'Published Entries']
      .map(escapeCsvCell)
      .join(','),
  );
  for (const team of input.teamStandings) {
    lines.push(
      [
        team.rank,
        team.organisation_name,
        team.total_points,
        team.first_count,
        team.second_count,
        team.third_count,
        team.result_count,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  lines.push('');
  lines.push(['SECTION', 'PUBLISHED PROGRAM RESULTS (RANKED ORDER)'].map(escapeCsvCell).join(','));
  lines.push(
    [
      'Program #',
      'Program Code',
      'Program Name',
      'Category',
      'Rank',
      'Participant',
      'Chest No',
      'Team / Unit',
      'Grade',
      'Points',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  for (let i = 0; i < orderedPrograms.length; i++) {
    const program = orderedPrograms[i];
    const sortedEntries = normalizeWinnerEntries(program.entries_json);
    if (sortedEntries.length === 0) {
      lines.push(
        [i + 1, program.item_code, program.item_name, program.category_name, '-', '', '', '', '', 0]
          .map(escapeCsvCell)
          .join(','),
      );
      continue;
    }
    for (const entry of sortedEntries) {
      lines.push(
        [
          i + 1,
          program.item_code,
          program.item_name,
          program.category_name,
          entry.rank > 0 ? entry.rank : '-',
          entry.participant_name,
          entry.chest_number || '',
          isPlaceholderTeamName(entry.organisation_name) ? '' : entry.organisation_name,
          entry.grade || '-',
          entry.points,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }

  // Prefix UTF-8 BOM so Microsoft Excel / Google Sheets preserve Unicode/Malayalam text cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}

export type MilestoneExportFormat = 'grand_total' | 'detailed';

export interface MilestoneProgramItem {
  order: number;
  id: string;
  item_code: string;
  item_name: string;
  category_name: string;
  workflow_stage: WorkflowStage;
  total_points: number;
  winner_count: number;
  entries: StagedWinnerEntry[];
}

export interface MilestoneTeamStanding {
  rank: number;
  organisation_id: string | null;
  organisation_name: string;
  total_points: number;
  program_count: number;
  winner_count: number;
  first_count: number;
  second_count: number;
  third_count: number;
  contributions: {
    order: number;
    item_code: string;
    item_name: string;
    category_name: string;
    rank: number;
    participant_name: string;
    grade: string;
    points: number;
  }[];
}

export interface MilestoneReport {
  requested_count: number;
  included_count: number;
  total_available_programs: number;
  label: string;
  programs: MilestoneProgramItem[];
  standings: MilestoneTeamStanding[];
  total_points: number;
}

function toTimestampMs(value?: string | null): number {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
}

/**
 * Orders published and active tallied programs deterministically so "After X Programs"
 * always slices the first X programs in published/tallied order.
 * Published programs come first (oldest published -> newest published),
 * followed by active tally programs in tally_order.
 */
export function getOrderedTalliedAndPublishedPrograms(
  programs: StagedProgramResult[],
): StagedProgramResult[] {
  const published = (programs ?? [])
    .filter((p) => isPublishedStage(p.workflow_stage))
    .sort((a, b) => {
      const tA = toTimestampMs(a.reconciled_at || a.updated_at || a.created_at);
      const tB = toTimestampMs(b.reconciled_at || b.updated_at || b.created_at);
      if (tA !== tB) return tA - tB;
      const codeCmp = (a.item_code || '').localeCompare(b.item_code || '', undefined, { numeric: true });
      if (codeCmp !== 0) return codeCmp;
      return (a.item_name || '').localeCompare(b.item_name || '');
    });

  const active = (programs ?? [])
    .filter((p) => isStagingStage(p.workflow_stage))
    .sort((a, b) => {
      const oA = Number.isFinite(a.tally_order) && a.tally_order > 0 ? a.tally_order : Number.MAX_SAFE_INTEGER;
      const oB = Number.isFinite(b.tally_order) && b.tally_order > 0 ? b.tally_order : Number.MAX_SAFE_INTEGER;
      if (oA !== oB) return oA - oB;
      const tA = toTimestampMs(a.moved_to_tally_at || a.updated_at || a.created_at);
      const tB = toTimestampMs(b.moved_to_tally_at || b.updated_at || b.created_at);
      if (tA !== tB) return tA - tB;
      return (a.item_name || '').localeCompare(b.item_name || '');
    });

  return [...published, ...active];
}

/**
 * Reconciles database-derived (`SUM` of `published` + `tally_staging`) team
 * standings into the `ProjectedScoreboardResult` shape while keeping local
 * program contribution breakdowns for expandable rows.
 */
export function mergeDbTallyTeamStandings(
  dbRows: DbTallyTeamStandingRow[] | null | undefined,
  localProjected: ProjectedScoreboardResult,
): ProjectedScoreboardResult {
  if (!Array.isArray(dbRows) || dbRows.length === 0) {
    return localProjected;
  }

  const localById = new Map<string, ProjectedTeamRow>();
  const localByName = new Map<string, ProjectedTeamRow>();
  for (const row of localProjected.rows) {
    if (row.organisation_id) localById.set(row.organisation_id, row);
    localByName.set(row.organisation_name.trim().toLowerCase(), row);
  }

  const filteredDbRows = dbRows.filter(
    (r) => r.organisation_name && !isPlaceholderTeamName(r.organisation_name),
  );
  if (filteredDbRows.length === 0) {
    return localProjected;
  }

  // Rank published baseline to compute accurate rank_delta
  const baselineSorted = [...filteredDbRows]
    .filter((r) => r.published_points > 0)
    .sort((a, b) => b.published_points - a.published_points || a.organisation_name.localeCompare(b.organisation_name));
  const baselineRankByKey = new Map<string, number>();
  let prevBasePts: number | null = null;
  let baseRank = 0;
  for (let i = 0; i < baselineSorted.length; i++) {
    const r = baselineSorted[i];
    if (prevBasePts === null || r.published_points !== prevBasePts) {
      baseRank = i + 1;
      prevBasePts = r.published_points;
    }
    const key = r.organisation_id || r.organisation_name.trim().toLowerCase();
    baselineRankByKey.set(key, baseRank);
  }

  const sortedDb = [...filteredDbRows].sort((a, b) => {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.first_count !== a.first_count) return b.first_count - a.first_count;
    if (b.second_count !== a.second_count) return b.second_count - a.second_count;
    if (b.third_count !== a.third_count) return b.third_count - a.third_count;
    return a.organisation_name.localeCompare(b.organisation_name);
  });

  const rows: ProjectedTeamRow[] = [];
  let prevTotal: number | null = null;
  let projRank = 0;

  for (let i = 0; i < sortedDb.length; i++) {
    const dbRow = sortedDb[i];
    const totalPoints = roundPoints(Math.max(0, sanitizeNumber(dbRow.total_points, 0)));
    const currentPoints = roundPoints(Math.max(0, sanitizeNumber(dbRow.published_points, 0)));
    const addedPoints = roundPoints(Math.max(0, sanitizeNumber(dbRow.staging_points, 0)));

    if (prevTotal === null || totalPoints !== prevTotal) {
      projRank = i + 1;
      prevTotal = totalPoints;
    }

    const localMatch =
      (dbRow.organisation_id ? localById.get(dbRow.organisation_id) : undefined) ||
      localByName.get(dbRow.organisation_name.trim().toLowerCase());
    const key = dbRow.organisation_id || dbRow.organisation_name.trim().toLowerCase();
    const currentRank = baselineRankByKey.get(key) ?? null;
    const rankDelta = currentRank !== null ? currentRank - projRank : 0;

    rows.push({
      organisation_id: dbRow.organisation_id ?? localMatch?.organisation_id ?? null,
      organisation_name: dbRow.organisation_name,
      current_points: currentPoints,
      current_rank: currentRank,
      added_points: addedPoints,
      projected_points: totalPoints,
      projected_rank: projRank,
      rank_delta: rankDelta,
      is_new_to_board: currentRank === null,
      added_program_count: dbRow.staging_program_count || localMatch?.added_program_count || 0,
      first_count: dbRow.first_count,
      second_count: dbRow.second_count,
      third_count: dbRow.third_count,
      contributions: localMatch?.contributions ?? [],
    });
  }

  const totalCurrentPoints = roundPoints(rows.reduce((sum, r) => sum + r.current_points, 0));
  const totalAddedPoints = roundPoints(rows.reduce((sum, r) => sum + r.added_points, 0));
  const totalProjectedPoints = roundPoints(rows.reduce((sum, r) => sum + r.projected_points, 0));
  const currentLeader = rows.find((r) => r.current_rank === 1) ?? null;
  const projectedLeader = rows[0] ?? null;
  const leaderChanged = Boolean(
    totalAddedPoints > 0 &&
      currentLeader &&
      projectedLeader &&
      currentLeader.organisation_name.toLowerCase() !== projectedLeader.organisation_name.toLowerCase(),
  );

  return {
    rows,
    total_current_points: totalCurrentPoints,
    total_added_points: totalAddedPoints,
    total_projected_points: totalProjectedPoints,
    programs_in_tally: localProjected.programs_in_tally,
    teams_gaining_points: rows.filter((r) => r.added_points > 0).length,
    leader_changed: leaderChanged,
    current_leader: currentLeader,
    projected_leader: projectedLeader,
  };
}

/**
 * Generates milestone preset counts in increments of 5 (5, 10, 15, ...),
 * continuing automatically as the festival grows past 15 programs.
 */
export function getMilestonePresets(totalAvailablePrograms: number): number[] {
  const safeTotal = Math.max(0, Math.floor(sanitizeNumber(totalAvailablePrograms, 0)));
  const maxPreset = Math.max(15, Math.ceil(safeTotal / 5) * 5);
  const presets: number[] = [];
  for (let n = 5; n <= maxPreset; n += 5) {
    presets.push(n);
  }
  return presets;
}

/**
 * Computes ranked team standings cumulative up to the first `requestedCount`
 * programs in published/tallied order.
 */
export function computeMilestoneStandings(
  programs: StagedProgramResult[],
  requestedCount: number,
  allFestivalTeams?: FestivalTeamOption[],
): MilestoneReport {
  const ordered = getOrderedTalliedAndPublishedPrograms(programs);
  const safeCount = Math.max(1, Math.floor(sanitizeNumber(requestedCount, 5)));
  const sliced = ordered.slice(0, safeCount);
  const teamNameById = buildTeamNameById(allFestivalTeams);

  const byKey = new Map<
    string,
    {
      organisation_id: string | null;
      organisation_name: string;
      total_points: number;
      programOrders: Set<number>;
      winner_count: number;
      first_count: number;
      second_count: number;
      third_count: number;
      contributions: MilestoneTeamStanding['contributions'];
    }
  >();
  const idToKey = new Map<string, string>();

  // Pre-seed every registered festival team so 0-point teams appear in milestone standings
  for (const team of allFestivalTeams ?? []) {
    const name = String(team?.name ?? '').trim();
    if (!name || isPlaceholderTeamName(name)) continue;
    const orgId = team?.id ? String(team.id).trim() || null : null;
    const key = name.toLowerCase();
    if (!byKey.has(key)) {
      byKey.set(key, {
        organisation_id: orgId,
        organisation_name: name,
        total_points: 0,
        programOrders: new Set<number>(),
        winner_count: 0,
        first_count: 0,
        second_count: 0,
        third_count: 0,
        contributions: [],
      });
      if (orgId) idToKey.set(orgId, key);
    }
  }

  const reportPrograms: MilestoneProgramItem[] = [];
  let grandTotalPoints = 0;

  for (let i = 0; i < sliced.length; i++) {
    const program = sliced[i];
    const order = i + 1;
    const sortedEntries = normalizeWinnerEntries(program.entries_json);
    let programTotal = 0;

    const resolvedEntries: StagedWinnerEntry[] = sortedEntries.map((entry) => {
      const pts = roundPoints(Math.max(0, sanitizeNumber(entry.points, 0)));
      programTotal = roundPoints(programTotal + pts);
      grandTotalPoints = roundPoints(grandTotalPoints + pts);

      const orgId = entry.organisation_id ? String(entry.organisation_id).trim() || null : null;
      const rawOrgName = String(entry.organisation_name ?? '').trim();
      const orgName =
        (!isPlaceholderTeamName(rawOrgName) ? rawOrgName : '') ||
        (orgId ? teamNameById.get(orgId) || '' : '');
      if (orgId && orgName && !isPlaceholderTeamName(orgName) && !teamNameById.has(orgId)) {
        teamNameById.set(orgId, orgName);
      }

      let resolvedOrgName = orgName;
      if (orgName && !isPlaceholderTeamName(orgName)) {
        const existingKey = (orgId && idToKey.get(orgId)) || orgName.toLowerCase();
        let bucket = byKey.get(existingKey);
        if (!bucket) {
          bucket = {
            organisation_id: orgId,
            organisation_name: orgName,
            total_points: 0,
            programOrders: new Set<number>(),
            winner_count: 0,
            first_count: 0,
            second_count: 0,
            third_count: 0,
            contributions: [],
          };
          byKey.set(existingKey, bucket);
          if (orgId) idToKey.set(orgId, existingKey);
        }

        bucket.total_points = roundPoints(bucket.total_points + pts);
        bucket.programOrders.add(order);
        bucket.winner_count += 1;
        if (entry.rank === 1) bucket.first_count += 1;
        else if (entry.rank === 2) bucket.second_count += 1;
        else if (entry.rank === 3) bucket.third_count += 1;
        bucket.contributions.push({
          order,
          item_code: program.item_code || '',
          item_name: program.item_name,
          category_name: program.category_name || 'General',
          rank: entry.rank,
          participant_name: entry.participant_name || bucket.organisation_name,
          grade: entry.grade?.trim().toUpperCase() || '-',
          points: pts,
        });
        resolvedOrgName = bucket.organisation_name;
      }

      return {
        ...entry,
        organisation_id: orgId,
        organisation_name: resolvedOrgName,
        points: pts,
      };
    });

    reportPrograms.push({
      order,
      id: program.id,
      item_code: program.item_code || '',
      item_name: program.item_name,
      category_name: program.category_name || 'General',
      workflow_stage: program.workflow_stage,
      total_points: programTotal,
      winner_count: resolvedEntries.length,
      entries: resolvedEntries,
    });
  }

  const sortedTeams = Array.from(byKey.values()).sort((a, b) => {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.first_count !== a.first_count) return b.first_count - a.first_count;
    if (b.second_count !== a.second_count) return b.second_count - a.second_count;
    if (b.third_count !== a.third_count) return b.third_count - a.third_count;
    return a.organisation_name.localeCompare(b.organisation_name);
  });

  const standings: MilestoneTeamStanding[] = [];
  let prevPts: number | null = null;
  let currentRank = 0;
  for (let i = 0; i < sortedTeams.length; i++) {
    const team = sortedTeams[i];
    if (prevPts === null || team.total_points !== prevPts) {
      currentRank = i + 1;
      prevPts = team.total_points;
    }
    standings.push({
      rank: currentRank,
      organisation_id: team.organisation_id,
      organisation_name: team.organisation_name,
      total_points: team.total_points,
      program_count: team.programOrders.size,
      winner_count: team.winner_count,
      first_count: team.first_count,
      second_count: team.second_count,
      third_count: team.third_count,
      contributions: team.contributions,
    });
  }

  const label =
    sliced.length < safeCount
      ? `After ${safeCount} Programs (${sliced.length} available)`
      : `After ${safeCount} ${safeCount === 1 ? 'Program' : 'Programs'}`;

  return {
    requested_count: safeCount,
    included_count: sliced.length,
    total_available_programs: ordered.length,
    label,
    programs: reportPrograms,
    standings,
    total_points: grandTotalPoints,
  };
}

/**
 * Exports a milestone report as an Excel-friendly CSV (UTF-8 BOM + formula-injection safe)
 * in either `grand_total` (rankings & totals only) or `detailed` (totals + program breakdowns).
 */
export function buildMilestoneCsv(
  report: MilestoneReport,
  format: MilestoneExportFormat,
  festivalName?: string,
  exportedAt?: string,
): string {
  const lines: string[] = [];
  const timestamp = exportedAt || new Date().toISOString();
  const formatLabel = format === 'grand_total' ? 'GRAND TOTAL ONLY' : 'DETAILED PRINTOUT';

  lines.push(['REPORT', `MILESTONE TEAM STANDINGS - ${formatLabel}`].map(escapeCsvCell).join(','));
  if (festivalName) {
    lines.push(['Festival', festivalName].map(escapeCsvCell).join(','));
  }
  lines.push(['Milestone', report.label].map(escapeCsvCell).join(','));
  lines.push(['Programs Included', `${report.included_count} of ${report.total_available_programs}`].map(escapeCsvCell).join(','));
  lines.push(['Total Points Counted', report.total_points].map(escapeCsvCell).join(','));
  lines.push(['Exported At', timestamp].map(escapeCsvCell).join(','));
  lines.push('');

  lines.push(['SECTION', 'TEAM STANDINGS (HIGHEST TO LOWEST)'].map(escapeCsvCell).join(','));
  lines.push(
    ['Rank', 'Team / Unit', 'Total Marks / Points', 'Programs Counted', '1st Places', '2nd Places', '3rd Places']
      .map(escapeCsvCell)
      .join(','),
  );
  for (const team of report.standings) {
    lines.push(
      [
        team.rank,
        team.organisation_name,
        team.total_points,
        team.program_count,
        team.first_count,
        team.second_count,
        team.third_count,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  if (format === 'detailed') {
    lines.push('');
    lines.push(['SECTION', 'INCLUDED PROGRAMS & POINT BREAKDOWN'].map(escapeCsvCell).join(','));
    lines.push(
      [
        'Program #',
        'Program Code',
        'Program Name',
        'Category',
        'Status',
        'Rank',
        'Participant',
        'Chest No',
        'Team / Unit',
        'Grade',
        'Points',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    for (const program of report.programs) {
      const statusLabel = program.workflow_stage === 'published' ? 'Published' : 'In Tally';
      if (program.entries.length === 0) {
        lines.push(
          [
            program.order,
            program.item_code,
            program.item_name,
            program.category_name,
            statusLabel,
            '-',
            '',
            '',
            '',
            '-',
            0,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
        continue;
      }
      for (const entry of program.entries) {
        lines.push(
          [
            program.order,
            program.item_code,
            program.item_name,
            program.category_name,
            statusLabel,
            entry.rank > 0 ? entry.rank : '-',
            entry.participant_name,
            entry.chest_number || '',
            entry.organisation_name,
            entry.grade || '-',
            entry.points,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      }
    }
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates an XSS-safe, print-ready A4 HTML document for the selected milestone
 * in either `grand_total` or `detailed` format (suitable for iframe print / Save as PDF).
 */
export function buildMilestonePrintHtml(
  report: MilestoneReport,
  format: MilestoneExportFormat,
  festivalName?: string,
  exportedAt?: string,
): string {
  const title = festivalName?.trim() || 'Festival Leaderboard';
  const formatTitle = format === 'grand_total' ? 'Grand Total Standings' : 'Detailed Milestone Report';
  const dateLabel = exportedAt
    ? new Date(exportedAt).toLocaleString()
    : new Date().toLocaleString();

  const teamRowsHtml = report.standings
    .map(
      (team) => `
      <tr>
        <td class="num rank ${team.rank === 1 ? 'rank-first' : ''}">#${team.rank}</td>
        <td class="team">${escapeHtml(team.organisation_name)}</td>
        <td class="num">${team.program_count}</td>
        <td class="num">${team.first_count} / ${team.second_count} / ${team.third_count}</td>
        <td class="num total">${team.total_points}</td>
      </tr>`,
    )
    .join('');

  const programsSectionHtml =
    format === 'detailed'
      ? `
    <section class="section">
      <h2>Included Programs &amp; Point Breakdown (${report.included_count})</h2>
      ${
        report.programs.length === 0
          ? '<p class="empty">No published or tallied programs included in this milestone.</p>'
          : report.programs
              .map(
                (prog) => `
        <div class="program-block">
          <div class="program-head">
            <div>
              <strong>#${prog.order} · ${prog.item_code ? `${escapeHtml(prog.item_code)} · ` : ''}${escapeHtml(prog.item_name)}</strong>
              <span class="meta">${escapeHtml(prog.category_name)} · ${prog.total_points} pts</span>
            </div>
            <span class="badge ${prog.workflow_stage === 'published' ? 'badge-pub' : 'badge-tally'}">
              ${prog.workflow_stage === 'published' ? 'Published' : 'In Tally'}
            </span>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width:52px;">Rank</th>
                <th>Participant</th>
                <th>Team / Unit</th>
                <th style="width:64px;text-align:center;">Grade</th>
                <th style="width:72px;text-align:right;">Points</th>
              </tr>
            </thead>
            <tbody>
              ${
                prog.entries.length === 0
                  ? '<tr><td colspan="5" class="empty">No entries recorded.</td></tr>'
                  : prog.entries
                      .map(
                        (e) => `
                <tr>
                  <td class="num">${e.rank > 0 ? `#${e.rank}` : '—'}</td>
                  <td>${escapeHtml(e.participant_name)}${e.chest_number ? ` <span class="muted">(#${escapeHtml(e.chest_number)})</span>` : ''}</td>
                  <td>${escapeHtml(e.organisation_name)}</td>
                  <td style="text-align:center;">${escapeHtml(e.grade || '—')}</td>
                  <td class="num bold">${e.points}</td>
                </tr>`,
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>`,
              )
              .join('')
      }
    </section>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} — ${escapeHtml(report.label)} (${escapeHtml(formatTitle)})</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1e2433;
      margin: 0;
      padding: 20px;
      background: #ffffff;
    }
    .header {
      border-bottom: 2px solid #00854d;
      padding-bottom: 12px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
    }
    .kicker {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #00854d;
      margin-bottom: 4px;
    }
    h1 { margin: 0; font-size: 22px; line-height: 1.2; }
    .subtitle { margin: 4px 0 0; font-size: 13px; color: #5c667a; }
    .header-meta { text-align: right; font-size: 11px; color: #64748b; }
    .pill {
      display: inline-block;
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #a7f3d0;
      border-radius: 6px;
      padding: 3px 8px;
      font-weight: 700;
      font-size: 12px;
      margin-bottom: 4px;
    }
    h2 { font-size: 14px; margin: 0 0 8px; color: #1e2433; text-transform: uppercase; letter-spacing: 0.04em; }
    .section { margin-top: 22px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 7px 9px; border-bottom: 1px solid #e2e8f0; text-align: left; }
    th { background: #f8fafc; color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .rank { text-align: left; font-weight: 700; width: 54px; }
    .rank-first { color: #b45309; }
    .team { font-weight: 600; }
    .total { font-weight: 800; color: #065f46; font-size: 13px; }
    .bold { font-weight: 700; }
    .muted { color: #64748b; font-size: 11px; }
    .empty { color: #64748b; font-style: italic; font-size: 12px; }
    .program-block {
      margin-bottom: 14px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
      break-inside: avoid;
    }
    .program-head {
      background: #f8fafc;
      padding: 8px 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12.5px;
    }
    .program-head .meta { display: block; font-size: 11px; color: #64748b; margin-top: 2px; }
    .badge {
      font-size: 10px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 4px;
      text-transform: uppercase;
    }
    .badge-pub { background: #dcfce7; color: #166534; }
    .badge-tally { background: #dbeafe; color: #1d4ed8; }
    .footer {
      margin-top: 20px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      font-size: 10.5px;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <header class="header">
    <div>
      <div class="kicker">${escapeHtml(formatTitle)}</div>
      <h1>${escapeHtml(title)}</h1>
      <p class="subtitle">Programs counted: ${report.included_count} of ${report.total_available_programs} · Total points: ${report.total_points}</p>
    </div>
    <div class="header-meta">
      <div class="pill">${escapeHtml(report.label)}</div>
      <div>Generated ${escapeHtml(dateLabel)}</div>
    </div>
  </header>

  <section>
    <h2>Team Standings (Highest to Lowest)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:54px;">Rank</th>
          <th>Team / Unit</th>
          <th class="num" style="width:92px;">Programs</th>
          <th class="num" style="width:96px;">1st / 2nd / 3rd</th>
          <th class="num" style="width:100px;">Total Marks</th>
        </tr>
      </thead>
      <tbody>
        ${teamRowsHtml || '<tr><td colspan="5" class="empty">No teams available for this milestone.</td></tr>'}
      </tbody>
    </table>
  </section>

  ${programsSectionHtml}

  <footer class="footer">
    <span>${escapeHtml(title)} · ${escapeHtml(report.label)}</span>
    <span>${escapeHtml(formatTitle)}</span>
  </footer>
</body>
</html>`;
}

export interface ProgramTeamScoreSummary {
  organisation_id: string | null;
  organisation_name: string;
  points: number;
}

/**
 * Aggregates real team scores within a single program (sorted highest to lowest),
 * omitting any unresolved or "Unassigned" placeholder entries.
 */
export function computeProgramTeamScoreSummary(
  program: Pick<StagedProgramResult, 'entries_json'>,
  allFestivalTeams?: FestivalTeamOption[],
): ProgramTeamScoreSummary[] {
  const teamNameById = buildTeamNameById(allFestivalTeams);
  const byKey = new Map<string, ProgramTeamScoreSummary>();
  const idToKey = new Map<string, string>();

  for (const entry of program.entries_json ?? []) {
    const pts = roundPoints(Math.max(0, sanitizeNumber(entry.points, 0)));
    const orgId = entry.organisation_id ? String(entry.organisation_id).trim() || null : null;
    const rawName = String(entry.organisation_name ?? '').trim();
    const orgName =
      (!isPlaceholderTeamName(rawName) ? rawName : '') ||
      (orgId ? teamNameById.get(orgId) || '' : '');
    if (!orgName || isPlaceholderTeamName(orgName)) {
      continue;
    }
    const existingKey = (orgId && idToKey.get(orgId)) || orgName.toLowerCase();
    let bucket = byKey.get(existingKey);
    if (!bucket) {
      bucket = {
        organisation_id: orgId,
        organisation_name: orgName,
        points: 0,
      };
      byKey.set(existingKey, bucket);
      if (orgId) idToKey.set(orgId, existingKey);
    }
    bucket.points = roundPoints(bucket.points + pts);
  }

  return Array.from(byKey.values()).sort(
    (a, b) => b.points - a.points || a.organisation_name.localeCompare(b.organisation_name),
  );
}

export interface StageTeamTotalRow {
  rank: number;
  organisation_id: string | null;
  organisation_name: string;
  points: number;
  program_count: number;
}

/**
 * Computes ranked team standings (highest to lowest, excluding "Unassigned")
 * for any individual workflow stage (`waiting_list`, `tally_staging`, or `published`).
 */
export function computeStageTeamTotals(
  programs: StagedProgramResult[],
  stage: CanonicalWorkflowStage,
  allFestivalTeams?: FestivalTeamOption[],
): StageTeamTotalRow[] {
  const teamNameById = buildTeamNameById(allFestivalTeams);
  const stagePrograms = (programs ?? []).filter(
    (p) => normalizeWorkflowStage(p.workflow_stage) === stage,
  );
  const byKey = new Map<
    string,
    {
      organisation_id: string | null;
      organisation_name: string;
      points: number;
      programIds: Set<string>;
    }
  >();
  const idToKey = new Map<string, string>();

  for (const team of allFestivalTeams ?? []) {
    const name = String(team?.name ?? '').trim();
    if (!name || isPlaceholderTeamName(name)) continue;
    const orgId = team?.id ? String(team.id).trim() || null : null;
    const key = name.toLowerCase();
    if (!byKey.has(key)) {
      byKey.set(key, {
        organisation_id: orgId,
        organisation_name: name,
        points: 0,
        programIds: new Set<string>(),
      });
      if (orgId) idToKey.set(orgId, key);
    }
  }

  for (const program of stagePrograms) {
    for (const entry of program.entries_json ?? []) {
      const pts = roundPoints(Math.max(0, sanitizeNumber(entry.points, 0)));
      const orgId = entry.organisation_id ? String(entry.organisation_id).trim() || null : null;
      const rawName = String(entry.organisation_name ?? '').trim();
      const orgName =
        (!isPlaceholderTeamName(rawName) ? rawName : '') ||
        (orgId ? teamNameById.get(orgId) || '' : '');
      if (!orgName || isPlaceholderTeamName(orgName)) continue;

      const existingKey = (orgId && idToKey.get(orgId)) || orgName.toLowerCase();
      let bucket = byKey.get(existingKey);
      if (!bucket) {
        bucket = {
          organisation_id: orgId,
          organisation_name: orgName,
          points: 0,
          programIds: new Set<string>(),
        };
        byKey.set(existingKey, bucket);
        if (orgId) idToKey.set(orgId, existingKey);
      }
      bucket.points = roundPoints(bucket.points + pts);
      bucket.programIds.add(program.id);
    }
  }

  const sorted = Array.from(byKey.values()).sort(
    (a, b) => b.points - a.points || a.organisation_name.localeCompare(b.organisation_name),
  );

  const ranked: StageTeamTotalRow[] = [];
  let prevPts: number | null = null;
  let currentRank = 0;
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    if (prevPts === null || item.points !== prevPts) {
      currentRank = i + 1;
      prevPts = item.points;
    }
    ranked.push({
      rank: currentRank,
      organisation_id: item.organisation_id,
      organisation_name: item.organisation_name,
      points: item.points,
      program_count: item.programIds.size,
    });
  }
  return ranked;
}

/**
 * Dynamically calculates the Live Team Scoreboard strictly as `SUM(points)` across
 * all `published` + `tally_staging` program results (never mutating a stored running total).
 * Excludes `waiting_list` programs and omits any null, empty, or `"Unassigned"` team entries.
 * Always returns teams sorted from highest score to lowest score.
 */
export function computeLiveScoreboardStandings(
  programs: StagedProgramResult[],
  allFestivalTeams?: FestivalTeamOption[],
  fallbackBaselineTeams?: PublicBaselineTeam[],
  activeStagedIds?: ReadonlySet<string>,
): ProjectedScoreboardResult {
  const safePrograms = Array.isArray(programs) ? programs : [];
  const publishedPrograms = safePrograms.filter((p) => isPublishedStage(p.workflow_stage));
  const stagingPrograms = safePrograms.filter(
    (p) =>
      isStagingStage(p.workflow_stage) &&
      (activeStagedIds === undefined || activeStagedIds.has(p.id)),
  );

  const teamNameById = buildTeamNameById(allFestivalTeams, fallbackBaselineTeams);

  interface WorkingLiveTeam {
    organisation_id: string | null;
    organisation_name: string;
    current_points: number;
    current_rank: number | null;
    added_points: number;
    programIds: Set<string>;
    first_count: number;
    second_count: number;
    third_count: number;
    contributions: UnitContributionItem[];
  }

  const byKey = new Map<string, WorkingLiveTeam>();
  const idToKey = new Map<string, string>();

  const getOrCreateTeam = (
    orgIdRaw?: string | null,
    rawName?: string | null,
  ): WorkingLiveTeam | null => {
    const orgId = orgIdRaw ? String(orgIdRaw).trim() || null : null;
    const trimmedRaw = String(rawName ?? '').trim();
    const resolvedName =
      (!isPlaceholderTeamName(trimmedRaw) ? trimmedRaw : '') ||
      (orgId ? teamNameById.get(orgId) || '' : '');
    if (!resolvedName || isPlaceholderTeamName(resolvedName)) {
      return null;
    }
    if (orgId && !teamNameById.has(orgId)) {
      teamNameById.set(orgId, resolvedName);
    }
    const existingKey = (orgId && idToKey.get(orgId)) || resolvedName.toLowerCase();
    let bucket = byKey.get(existingKey);
    if (!bucket) {
      bucket = {
        organisation_id: orgId,
        organisation_name: resolvedName,
        current_points: 0,
        current_rank: null,
        added_points: 0,
        programIds: new Set<string>(),
        first_count: 0,
        second_count: 0,
        third_count: 0,
        contributions: [],
      };
      byKey.set(existingKey, bucket);
      if (orgId) idToKey.set(orgId, existingKey);
    } else if (!bucket.organisation_id && orgId) {
      bucket.organisation_id = orgId;
      idToKey.set(orgId, existingKey);
    }
    return bucket;
  };

  // 1. Dynamically sum all `published` results (falling back to non-overlapping baseline only when
  //    synced festival results are absent from `staged_program_results`).
  const hasSyncedPublishedPrograms = publishedPrograms.some(
    (p) => Boolean(p.item_id) || p.source_type === 'festival_results',
  );
  const hasBaselinePoints = (fallbackBaselineTeams ?? []).some(
    (t) => sanitizeNumber(t.total_points, 0) > 0,
  );

  if (!hasSyncedPublishedPrograms && hasBaselinePoints) {
    for (const base of fallbackBaselineTeams ?? []) {
      const bucket = getOrCreateTeam(base.organisation_id, base.organisation_name);
      if (!bucket) continue;
      bucket.current_points = roundPoints(
        bucket.current_points + Math.max(0, sanitizeNumber(base.total_points, 0)),
      );
      bucket.first_count += Math.max(0, Math.floor(sanitizeNumber(base.first_place_count, 0)));
      bucket.second_count += Math.max(0, Math.floor(sanitizeNumber(base.second_place_count, 0)));
      bucket.third_count += Math.max(0, Math.floor(sanitizeNumber(base.third_place_count, 0)));
    }
  }

  for (const program of publishedPrograms) {
    for (const entry of program.entries_json ?? []) {
      const bucket = getOrCreateTeam(entry.organisation_id, entry.organisation_name);
      if (!bucket) continue;
      const pts = roundPoints(Math.max(0, sanitizeNumber(entry.points, 0)));
      bucket.current_points = roundPoints(bucket.current_points + pts);
      if (entry.rank === 1) bucket.first_count += 1;
      else if (entry.rank === 2) bucket.second_count += 1;
      else if (entry.rank === 3) bucket.third_count += 1;
    }
  }

  // Assign published-only baseline ranks before adding `tally_staging` points
  const publishedRanked = Array.from(byKey.values())
    .filter((t) => t.current_points > 0)
    .sort((a, b) => {
      if (b.current_points !== a.current_points) return b.current_points - a.current_points;
      if (b.first_count !== a.first_count) return b.first_count - a.first_count;
      if (b.second_count !== a.second_count) return b.second_count - a.second_count;
      if (b.third_count !== a.third_count) return b.third_count - a.third_count;
      return a.organisation_name.localeCompare(b.organisation_name);
    });

  let prevPubPts: number | null = null;
  let pubRank = 0;
  for (let i = 0; i < publishedRanked.length; i++) {
    const t = publishedRanked[i];
    if (prevPubPts === null || t.current_points !== prevPubPts) {
      pubRank = i + 1;
      prevPubPts = t.current_points;
    }
    t.current_rank = pubRank;
  }

  // 2. Dynamically sum all `tally_staging` results
  let totalAddedPoints = 0;
  for (const program of stagingPrograms) {
    for (const entry of program.entries_json ?? []) {
      const bucket = getOrCreateTeam(entry.organisation_id, entry.organisation_name);
      if (!bucket) continue;
      const pts = roundPoints(Math.max(0, sanitizeNumber(entry.points, 0)));
      bucket.added_points = roundPoints(bucket.added_points + pts);
      totalAddedPoints = roundPoints(totalAddedPoints + pts);
      bucket.programIds.add(program.id);
      if (entry.rank === 1) bucket.first_count += 1;
      else if (entry.rank === 2) bucket.second_count += 1;
      else if (entry.rank === 3) bucket.third_count += 1;

      bucket.contributions.push({
        staged_id: program.id,
        item_code: program.item_code || '',
        item_name: program.item_name,
        category_name: program.category_name || 'General',
        rank: entry.rank,
        participant_name: entry.participant_name || bucket.organisation_name,
        grade: entry.grade?.trim().toUpperCase() || '-',
        points: pts,
        reconciliation_status: program.reconciliation_status,
      });
    }
  }

  // 3. Include all valid, assigned festival teams (excluding null/empty/Unassigned)
  for (const team of allFestivalTeams ?? []) {
    getOrCreateTeam(team?.id, team?.name);
  }

  // 4. Strictly sort highest total score to lowest score
  const sorted = Array.from(byKey.values()).sort((a, b) => {
    const aTotal = roundPoints(a.current_points + a.added_points);
    const bTotal = roundPoints(b.current_points + b.added_points);
    if (bTotal !== aTotal) return bTotal - aTotal;
    if (b.first_count !== a.first_count) return b.first_count - a.first_count;
    if (b.second_count !== a.second_count) return b.second_count - a.second_count;
    if (b.third_count !== a.third_count) return b.third_count - a.third_count;
    return a.organisation_name.localeCompare(b.organisation_name);
  });

  const rows: ProjectedTeamRow[] = [];
  let prevTotal: number | null = null;
  let projRank = 0;

  for (let i = 0; i < sorted.length; i++) {
    const team = sorted[i];
    const totalPoints = roundPoints(team.current_points + team.added_points);
    if (prevTotal === null || totalPoints !== prevTotal) {
      projRank = i + 1;
      prevTotal = totalPoints;
    }
    const rankDelta = team.current_rank !== null ? team.current_rank - projRank : 0;
    rows.push({
      organisation_id: team.organisation_id,
      organisation_name: team.organisation_name,
      current_points: team.current_points,
      current_rank: team.current_rank,
      added_points: team.added_points,
      projected_points: totalPoints,
      projected_rank: projRank,
      rank_delta: rankDelta,
      is_new_to_board: team.current_rank === null,
      added_program_count: team.programIds.size,
      first_count: team.first_count,
      second_count: team.second_count,
      third_count: team.third_count,
      contributions: team.contributions.sort(
        (a, b) => b.points - a.points || a.item_name.localeCompare(b.item_name),
      ),
    });
  }

  const totalCurrentPoints = roundPoints(rows.reduce((sum, r) => sum + r.current_points, 0));
  const totalProjectedPoints = roundPoints(totalCurrentPoints + totalAddedPoints);
  const currentLeader = rows.find((r) => r.current_rank === 1) ?? null;
  const projectedLeader = rows[0] ?? null;
  const leaderChanged = Boolean(
    stagingPrograms.length > 0 &&
      currentLeader &&
      projectedLeader &&
      currentLeader.organisation_name.toLowerCase() !==
        projectedLeader.organisation_name.toLowerCase(),
  );

  return {
    rows,
    total_current_points: totalCurrentPoints,
    total_added_points: totalAddedPoints,
    total_projected_points: totalProjectedPoints,
    programs_in_tally: stagingPrograms.length,
    teams_gaining_points: rows.filter((r) => r.added_points > 0).length,
    leader_changed: leaderChanged,
    current_leader: currentLeader,
    projected_leader: projectedLeader,
  };
}

export interface PublishedBatchRecord {
  id: string;
  published_at: string;
  program_ids: string[];
}

export interface PublishedBatchTeamRow {
  rank: number;
  organisation_id: string | null;
  organisation_name: string;
  total_points: number;
  batch_points_added: number;
  first_count: number;
  second_count: number;
  third_count: number;
  program_count: number;
}

export interface PublishedBatchSnapshot {
  batch_id: string;
  batch_index: number;
  heading: string;
  cumulative_program_count: number;
  batch_program_count: number;
  range_start: number;
  range_end: number;
  range_label: string;
  cumulative_program_ids: string[];
  published_at: string;
  total_points: number;
  batch_points_added: number;
  scoreboard: PublishedBatchTeamRow[];
  included_programs: StagedProgramResult[];
}

function parseIsoTimestampMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Groups finalized `published` programs into chronological publish batches and builds
 * cumulative scoreboard snapshots with dynamic headings like "After 5 Programs", "After 10 Programs".
 * Returns snapshots ordered newest-first so the latest publish event appears at the top.
 */
export function computePublishedBatchSnapshots(
  programs: StagedProgramResult[],
  allFestivalTeams?: FestivalTeamOption[],
  explicitBatches?: PublishedBatchRecord[],
): PublishedBatchSnapshot[] {
  const publishedOnly = (Array.isArray(programs) ? programs : []).filter((p) =>
    isPublishedStage(p.workflow_stage),
  );
  if (publishedOnly.length === 0) return [];

  const chronological = [...publishedOnly].sort((a, b) => {
    const aTime = String(a.reconciled_at || a.updated_at || a.created_at || '');
    const bTime = String(b.reconciled_at || b.updated_at || b.created_at || '');
    if (aTime !== bTime) return aTime.localeCompare(bTime);
    if (a.tally_order !== b.tally_order) return a.tally_order - b.tally_order;
    return a.item_name.localeCompare(b.item_name);
  });

  // Map program ID -> explicit batch metadata when tracked locally
  const explicitByProgId = new Map<string, PublishedBatchRecord>();
  for (const rec of explicitBatches ?? []) {
    if (!rec?.id || !Array.isArray(rec.program_ids)) continue;
    for (const pid of rec.program_ids) {
      if (pid) explicitByProgId.set(pid, rec);
    }
  }

  interface RawBatchGroup {
    id: string;
    published_at: string;
    anchor_ms: number | null;
    explicit_id: string | null;
    programs: StagedProgramResult[];
  }

  const BATCH_WINDOW_MS = 5000;
  const groups: RawBatchGroup[] = [];
  const explicitGroupIndex = new Map<string, number>();

  for (const prog of chronological) {
    const explicit = explicitByProgId.get(prog.id) ?? null;
    if (explicit) {
      const existingIdx = explicitGroupIndex.get(explicit.id);
      if (existingIdx !== undefined) {
        groups[existingIdx].programs.push(prog);
        continue;
      }
      const ts = explicit.published_at || prog.reconciled_at || prog.updated_at || prog.created_at || '';
      explicitGroupIndex.set(explicit.id, groups.length);
      groups.push({
        id: explicit.id,
        published_at: ts,
        anchor_ms: parseIsoTimestampMs(ts),
        explicit_id: explicit.id,
        programs: [prog],
      });
      continue;
    }

    const ts = prog.reconciled_at || prog.updated_at || prog.created_at || '';
    const tsMs = parseIsoTimestampMs(ts);
    const last = groups[groups.length - 1];

    const canMergeWithLast =
      Boolean(last) &&
      !last.explicit_id &&
      ((ts && ts === last.published_at) ||
        (tsMs !== null &&
          last.anchor_ms !== null &&
          Math.abs(tsMs - last.anchor_ms) <= BATCH_WINDOW_MS) ||
        (!ts && !last.published_at));

    if (canMergeWithLast) {
      last.programs.push(prog);
    } else {
      groups.push({
        id: `batch-${groups.length + 1}-${ts || prog.id}`,
        published_at: ts,
        anchor_ms: tsMs,
        explicit_id: null,
        programs: [prog],
      });
    }
  }

  const teamNameById = buildTeamNameById(allFestivalTeams);
  const cumulativePrograms: StagedProgramResult[] = [];
  const snapshots: PublishedBatchSnapshot[] = [];

  for (let idx = 0; idx < groups.length; idx++) {
    const group = groups[idx];
    const rangeStart = cumulativePrograms.length + 1;
    cumulativePrograms.push(...group.programs);
    const cumulativeCount = cumulativePrograms.length;
    const rangeEnd = cumulativeCount;
    const rangeLabel =
      rangeStart === rangeEnd ? `Program ${rangeStart}` : `Programs ${rangeStart}–${rangeEnd}`;

    interface WorkingBatchTeam {
      organisation_id: string | null;
      organisation_name: string;
      total_points: number;
      batch_points_added: number;
      first_count: number;
      second_count: number;
      third_count: number;
      programIds: Set<string>;
    }

    const byKey = new Map<string, WorkingBatchTeam>();
    const idToKey = new Map<string, string>();

    const getOrCreate = (
      orgIdRaw?: string | null,
      rawName?: string | null,
    ): WorkingBatchTeam | null => {
      const orgId = orgIdRaw ? String(orgIdRaw).trim() || null : null;
      const trimmedRaw = String(rawName ?? '').trim();
      const resolvedName =
        (!isPlaceholderTeamName(trimmedRaw) ? trimmedRaw : '') ||
        (orgId ? teamNameById.get(orgId) || '' : '');
      if (!resolvedName || isPlaceholderTeamName(resolvedName)) {
        return null;
      }
      if (orgId && !teamNameById.has(orgId)) {
        teamNameById.set(orgId, resolvedName);
      }
      const existingKey = (orgId && idToKey.get(orgId)) || resolvedName.toLowerCase();
      let bucket = byKey.get(existingKey);
      if (!bucket) {
        bucket = {
          organisation_id: orgId,
          organisation_name: resolvedName,
          total_points: 0,
          batch_points_added: 0,
          first_count: 0,
          second_count: 0,
          third_count: 0,
          programIds: new Set<string>(),
        };
        byKey.set(existingKey, bucket);
        if (orgId) idToKey.set(orgId, existingKey);
      } else if (!bucket.organisation_id && orgId) {
        bucket.organisation_id = orgId;
        idToKey.set(orgId, existingKey);
      }
      return bucket;
    };

    for (const team of allFestivalTeams ?? []) {
      getOrCreate(team?.id, team?.name);
    }

    const currentBatchIds = new Set(group.programs.map((p) => p.id));
    let totalPointsAll = 0;
    let batchPointsAll = 0;

    for (const program of cumulativePrograms) {
      const isInThisBatch = currentBatchIds.has(program.id);
      for (const entry of program.entries_json ?? []) {
        const bucket = getOrCreate(entry.organisation_id, entry.organisation_name);
        if (!bucket) continue;
        const pts = roundPoints(Math.max(0, sanitizeNumber(entry.points, 0)));
        bucket.total_points = roundPoints(bucket.total_points + pts);
        totalPointsAll = roundPoints(totalPointsAll + pts);
        if (isInThisBatch) {
          bucket.batch_points_added = roundPoints(bucket.batch_points_added + pts);
          batchPointsAll = roundPoints(batchPointsAll + pts);
        }
        bucket.programIds.add(program.id);
        if (entry.rank === 1) bucket.first_count += 1;
        else if (entry.rank === 2) bucket.second_count += 1;
        else if (entry.rank === 3) bucket.third_count += 1;
      }
    }

    const sortedTeams = Array.from(byKey.values()).sort((a, b) => {
      if (b.total_points !== a.total_points) return b.total_points - a.total_points;
      if (b.first_count !== a.first_count) return b.first_count - a.first_count;
      if (b.second_count !== a.second_count) return b.second_count - a.second_count;
      if (b.third_count !== a.third_count) return b.third_count - a.third_count;
      return a.organisation_name.localeCompare(b.organisation_name);
    });

    const scoreboard: PublishedBatchTeamRow[] = [];
    let prevPts: number | null = null;
    let rank = 0;
    for (let i = 0; i < sortedTeams.length; i++) {
      const t = sortedTeams[i];
      if (prevPts === null || t.total_points !== prevPts) {
        rank = i + 1;
        prevPts = t.total_points;
      }
      scoreboard.push({
        rank,
        organisation_id: t.organisation_id,
        organisation_name: t.organisation_name,
        total_points: t.total_points,
        batch_points_added: t.batch_points_added,
        first_count: t.first_count,
        second_count: t.second_count,
        third_count: t.third_count,
        program_count: t.programIds.size,
      });
    }

    snapshots.push({
      batch_id: group.id,
      batch_index: idx + 1,
      heading: `After ${cumulativeCount} ${cumulativeCount === 1 ? 'Program' : 'Programs'}`,
      cumulative_program_count: cumulativeCount,
      batch_program_count: group.programs.length,
      range_start: rangeStart,
      range_end: rangeEnd,
      range_label: rangeLabel,
      cumulative_program_ids: cumulativePrograms.map((p) => p.id),
      published_at: group.published_at,
      total_points: totalPointsAll,
      batch_points_added: batchPointsAll,
      scoreboard,
      included_programs: [...group.programs],
    });
  }

  return snapshots.reverse();
}

function sanitizeExcelCell(value: unknown): string | number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Exports a finalized Published Snapshot (its cumulative Published Scoreboard
 * + either the default batch-only programs or a manually selected program override)
 * as an Excel-friendly UTF-8 BOM CSV with formula-injection neutralization.
 */
export function buildPublishedSnapshotCsv(
  snapshot: PublishedBatchSnapshot,
  festivalName?: string,
  exportedAt?: string,
  overridePrograms?: StagedProgramResult[],
): string {
  const lines: string[] = [];
  const timestamp = exportedAt || snapshot.published_at || new Date().toISOString();
  const programsToExport = overridePrograms ?? snapshot.included_programs;
  const isCustomOverride = overridePrograms !== undefined;

  lines.push(['REPORT', `PUBLISHED SCOREBOARD SNAPSHOT - ${snapshot.heading.toUpperCase()}`].map(escapeCsvCell).join(','));
  if (festivalName) {
    lines.push(['Festival', festivalName].map(escapeCsvCell).join(','));
  }
  lines.push(['Milestone', snapshot.heading].map(escapeCsvCell).join(','));
  lines.push(['Batch Scope', isCustomOverride ? `Custom Selection (${programsToExport.length} programs)` : `${snapshot.range_label} (${snapshot.batch_program_count} new)`].map(escapeCsvCell).join(','));
  lines.push(['Cumulative Programs Published', snapshot.cumulative_program_count].map(escapeCsvCell).join(','));
  lines.push(['Total Published Points', snapshot.total_points].map(escapeCsvCell).join(','));
  lines.push(['Published At', timestamp].map(escapeCsvCell).join(','));
  lines.push('');

  lines.push(['SECTION', 'PUBLISHED SCOREBOARD (HIGHEST TO LOWEST)'].map(escapeCsvCell).join(','));
  lines.push(
    ['Rank', 'Team / Unit', 'Batch Points Added', 'Total Points', '1st Places', '2nd Places', '3rd Places', 'Programs']
      .map(escapeCsvCell)
      .join(','),
  );
  for (const team of snapshot.scoreboard) {
    lines.push(
      [
        team.rank,
        team.organisation_name,
        team.batch_points_added,
        team.total_points,
        team.first_count,
        team.second_count,
        team.third_count,
        team.program_count,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  lines.push('');
  lines.push(
    [
      'SECTION',
      isCustomOverride
        ? `SELECTED PUBLISHED PROGRAMS (${programsToExport.length})`
        : `NEW PROGRAMS IN THIS BATCH - ${snapshot.range_label.toUpperCase()} (${programsToExport.length})`,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  lines.push(
    ['Program Code', 'Competition', 'Category', 'Rank', 'Participant', 'Chest No', 'Team / Unit', 'Grade', 'Points']
      .map(escapeCsvCell)
      .join(','),
  );
  for (const program of programsToExport) {
    const sortedEntries = normalizeWinnerEntries(program.entries_json);
    if (sortedEntries.length === 0) {
      lines.push(
        [program.item_code, program.item_name, program.category_name, '-', '', '', '', '-', 0]
          .map(escapeCsvCell)
          .join(','),
      );
      continue;
    }
    for (const entry of sortedEntries) {
      lines.push(
        [
          program.item_code,
          program.item_name,
          program.category_name,
          entry.rank > 0 ? entry.rank : '-',
          entry.participant_name,
          entry.chest_number || '',
          isPlaceholderTeamName(entry.organisation_name) ? '' : entry.organisation_name,
          entry.grade || '-',
          entry.points,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Builds formula-safe Excel worksheet arrays (Scoreboard sheet + Programs sheet)
 * for a selected published milestone snapshot and selected programs.
 */
export function buildPublishedSnapshotExcelRows(
  snapshot: PublishedBatchSnapshot,
  festivalName?: string,
  exportedAt?: string,
  overridePrograms?: StagedProgramResult[],
): {
  scoreboardRows: (string | number)[][];
  programsRows: (string | number)[][];
} {
  const timestamp = exportedAt || snapshot.published_at || new Date().toISOString();
  const programsToExport = overridePrograms ?? snapshot.included_programs;
  const isCustomOverride = overridePrograms !== undefined;

  const scoreboardRows: (string | number)[][] = [
    [sanitizeExcelCell(festivalName || 'Festival Published Scoreboard'), sanitizeExcelCell(snapshot.heading)],
    ['Scope', sanitizeExcelCell(isCustomOverride ? `Custom Selection (${programsToExport.length} programs)` : `${snapshot.range_label} (${snapshot.batch_program_count} new)`)],
    ['Cumulative Published Programs', snapshot.cumulative_program_count],
    ['Total Published Points', snapshot.total_points],
    ['Published At', sanitizeExcelCell(timestamp)],
    [],
    ['Rank', 'Team / Unit', 'Batch Points Added', 'Total Points', '1st Places', '2nd Places', '3rd Places', 'Programs'],
    ...snapshot.scoreboard.map((team) => [
      team.rank,
      sanitizeExcelCell(team.organisation_name),
      team.batch_points_added,
      team.total_points,
      team.first_count,
      team.second_count,
      team.third_count,
      team.program_count,
    ]),
  ];

  const programsRows: (string | number)[][] = [
    ['Program Code', 'Competition', 'Category', 'Rank', 'Participant', 'Chest No', 'Team / Unit', 'Grade', 'Points'],
  ];

  for (const program of programsToExport) {
    const sortedEntries = normalizeWinnerEntries(program.entries_json);
    if (sortedEntries.length === 0) {
      programsRows.push([
        sanitizeExcelCell(program.item_code),
        sanitizeExcelCell(program.item_name),
        sanitizeExcelCell(program.category_name),
        '-',
        '',
        '',
        '',
        '-',
        0,
      ]);
      continue;
    }
    for (const entry of sortedEntries) {
      programsRows.push([
        sanitizeExcelCell(program.item_code),
        sanitizeExcelCell(program.item_name),
        sanitizeExcelCell(program.category_name),
        entry.rank > 0 ? entry.rank : '-',
        sanitizeExcelCell(entry.participant_name),
        sanitizeExcelCell(entry.chest_number || ''),
        sanitizeExcelCell(isPlaceholderTeamName(entry.organisation_name) ? '' : entry.organisation_name),
        sanitizeExcelCell(entry.grade || '-'),
        entry.points,
      ]);
    }
  }

  return { scoreboardRows, programsRows };
}

/**
 * Generates an XSS-safe, print-ready A4 HTML document for a Published Scoreboard
 * milestone snapshot + either batch-only programs or a manual program selection override.
 */
export function buildPublishedSnapshotPrintHtml(
  snapshot: PublishedBatchSnapshot,
  festivalName?: string,
  exportedAt?: string,
  overridePrograms?: StagedProgramResult[],
): string {
  const title = festivalName?.trim() || 'Published Scoreboard';
  const programsToExport = overridePrograms ?? snapshot.included_programs;
  const isCustomOverride = overridePrograms !== undefined;
  const scopeLabel = isCustomOverride
    ? `Custom Selection (${programsToExport.length} ${programsToExport.length === 1 ? 'program' : 'programs'})`
    : `${snapshot.range_label} (${programsToExport.length} new in this batch)`;
  const dateLabel = exportedAt
    ? new Date(exportedAt).toLocaleString()
    : snapshot.published_at
    ? new Date(snapshot.published_at).toLocaleString()
    : new Date().toLocaleString();

  const teamRowsHtml = snapshot.scoreboard
    .map(
      (team) => `
      <tr>
        <td class="num rank ${team.rank === 1 ? 'rank-first' : ''}">#${team.rank}</td>
        <td class="team">${escapeHtml(team.organisation_name)}</td>
        <td class="num">${team.batch_points_added > 0 ? `+${team.batch_points_added}` : '—'}</td>
        <td class="num">${team.first_count} / ${team.second_count} / ${team.third_count}</td>
        <td class="num total">${team.total_points}</td>
      </tr>`,
    )
    .join('');

  const programsHtml =
    programsToExport.length === 0
      ? '<p class="empty">No individual programs selected for this export.</p>'
      : programsToExport
          .map((prog) => {
            const entries = normalizeWinnerEntries(prog.entries_json);
            return `
        <div class="program-block">
          <div class="program-head">
            <div>
              <strong>${prog.item_code ? `${escapeHtml(prog.item_code)} · ` : ''}${escapeHtml(prog.item_name)}</strong>
              <span class="meta">${escapeHtml(prog.category_name)} · ${prog.total_points} pts</span>
            </div>
            <span class="badge">Published</span>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width:52px;">Rank</th>
                <th>Participant</th>
                <th>Team / Unit</th>
                <th style="width:64px;text-align:center;">Grade</th>
                <th style="width:72px;text-align:right;">Points</th>
              </tr>
            </thead>
            <tbody>
              ${
                entries.length === 0
                  ? '<tr><td colspan="5" class="empty">No entries recorded.</td></tr>'
                  : entries
                      .map(
                        (e) => `
                <tr>
                  <td class="num">${e.rank > 0 ? `#${e.rank}` : '—'}</td>
                  <td>${escapeHtml(e.participant_name)}${e.chest_number ? ` <span class="muted">(#${escapeHtml(e.chest_number)})</span>` : ''}</td>
                  <td>${escapeHtml(isPlaceholderTeamName(e.organisation_name) ? '—' : e.organisation_name)}</td>
                  <td style="text-align:center;">${escapeHtml(e.grade || '—')}</td>
                  <td class="num bold">${e.points}</td>
                </tr>`,
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>`;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} — ${escapeHtml(snapshot.heading)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #1e2433; margin: 0; padding: 20px; background: #fff; }
    .header { border-bottom: 2px solid #00854d; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
    .kicker { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #00854d; margin-bottom: 4px; }
    h1 { margin: 0; font-size: 22px; }
    .subtitle { margin: 4px 0 0; font-size: 12.5px; color: #5c667a; }
    .header-meta { text-align: right; font-size: 11px; color: #64748b; }
    .pill { display: inline-block; background: #00854d; color: #fff; border-radius: 6px; padding: 4px 10px; font-weight: 700; font-size: 13px; margin-bottom: 4px; }
    h2 { font-size: 13.5px; margin: 0 0 8px; color: #1e2433; text-transform: uppercase; letter-spacing: 0.04em; }
    .section { margin-top: 22px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 7px 9px; border-bottom: 1px solid #e2e8f0; text-align: left; }
    th { background: #f8fafc; color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .rank { text-align: left; font-weight: 700; width: 54px; }
    .rank-first { color: #b45309; }
    .team { font-weight: 600; }
    .total { font-weight: 800; color: #065f46; font-size: 13px; }
    .bold { font-weight: 700; }
    .muted { color: #64748b; font-size: 11px; }
    .empty { color: #64748b; font-style: italic; font-size: 12px; }
    .program-block { margin-bottom: 14px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; break-inside: avoid; }
    .program-head { background: #f8fafc; padding: 8px 10px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; font-size: 12.5px; }
    .program-head .meta { display: block; font-size: 11px; color: #64748b; margin-top: 2px; }
    .badge { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 4px; text-transform: uppercase; background: #dcfce7; color: #166534; }
  </style>
</head>
<body>
  <header class="header">
    <div>
      <div class="kicker">Published Scoreboard</div>
      <h1>${escapeHtml(title)}</h1>
      <p class="subtitle">${escapeHtml(scopeLabel)} · Total Published Points: ${snapshot.total_points}</p>
    </div>
    <div class="header-meta">
      <div class="pill">${escapeHtml(snapshot.heading)}</div>
      <div>${escapeHtml(dateLabel)}</div>
    </div>
  </header>

  <section>
    <h2>Published Team Standings (Highest to Lowest)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:54px;">Rank</th>
          <th>Team / Unit</th>
          <th class="num" style="width:86px;">Batch +</th>
          <th class="num" style="width:96px;">1st / 2nd / 3rd</th>
          <th class="num" style="width:100px;">Total Pts</th>
        </tr>
      </thead>
      <tbody>
        ${teamRowsHtml || '<tr><td colspan="5" class="empty">No assigned team scores in this snapshot.</td></tr>'}
      </tbody>
    </table>
  </section>

  <section class="section">
    <h2>Included Published Programs (${programsToExport.length})</h2>
    ${programsHtml}
  </section>
</body>
</html>`;
}





