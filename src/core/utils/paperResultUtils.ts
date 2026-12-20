import {
  calculateFlexiblePoints,
  calculateGradeFromConfig,
  type FlexiblePointsConfig,
} from './flexiblePointsEngine';

export interface PaperEntryInput {
  registration_id: string;
  member_count?: number;
}

export interface PaperEntryManualOverride {
  rank?: number | null;
  grade?: string | null;
}

export interface ComputedPaperResultRow {
  registration_id: string;
  total_score: number | null;
  rank: number | null;
  grade: string | null;
  rank_points: number;
  grade_points: number;
  points_awarded: number;
}

export function parseOptionalScore(raw: string | number | null | undefined, maxScore = 100): number | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > maxScore) return null;
  return Math.round(n * 100) / 100;
}

export function formatRankLabel(rank: number | null | undefined): string {
  if (!rank || !Number.isInteger(rank) || rank < 1) return '—';
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

/**
 * Computes tie-safe ranks, grades, and points for direct paper-judged entries.
 * - If a mark is entered, rank & grade are automatically derived from marks and
 *   the festival's active Points Configuration.
 * - Admin can also manually set or override Rank (1/2/3) or Grade (A+/A/B/C)
 *   when judges only recorded ranks/grades on paper.
 */
export function computePaperResultRows(params: {
  entries: PaperEntryInput[];
  scoresByReg: Record<string, string | number | null | undefined>;
  overridesByReg: Record<string, PaperEntryManualOverride | undefined>;
  config: FlexiblePointsConfig;
  isGroup: boolean;
  itemId?: string;
  maxScore?: number;
}): ComputedPaperResultRow[] {
  const { entries, scoresByReg, overridesByReg, config, isGroup, itemId, maxScore = 100 } = params;

  const parsedScores = entries.map((entry) => ({
    registration_id: entry.registration_id,
    member_count: Math.max(1, Number(entry.member_count ?? 1)),
    score: parseOptionalScore(scoresByReg[entry.registration_id], maxScore),
  }));

  // Compute tie-safe consecutive ranks (1, 2, 2, 3) for entries with positive marks
  const rankedByScore = new Map<string, number>();
  const scoredEntries = parsedScores
    .filter((item) => item.score !== null && item.score > 0)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  let currentRank = 0;
  let previousScore: number | null = null;
  for (const item of scoredEntries) {
    if (previousScore === null || item.score !== previousScore) {
      currentRank += 1;
      previousScore = item.score;
    }
    if (currentRank <= 3) {
      rankedByScore.set(item.registration_id, currentRank);
    }
  }

  const competingCount = entries.length;

  return parsedScores.map((item) => {
    const override = overridesByReg[item.registration_id];
    const autoRank = rankedByScore.get(item.registration_id) ?? null;
    const autoGrade = item.score !== null
      ? calculateGradeFromConfig(item.score, maxScore, config)
      : null;

    const finalRank = override && override.rank !== undefined ? override.rank : autoRank;
    const finalGrade = override && override.grade !== undefined ? override.grade : autoGrade;

    if (item.score === null && finalRank === null && finalGrade === null) {
      return {
        registration_id: item.registration_id,
        total_score: null,
        rank: null,
        grade: null,
        rank_points: 0,
        grade_points: 0,
        points_awarded: 0,
      };
    }

    const calc = calculateFlexiblePoints({
      grade: finalGrade,
      rank: finalRank,
      groupSize: item.member_count,
      competingTeamsCount: competingCount,
      isGroup,
      config,
      itemId,
    });

    return {
      registration_id: item.registration_id,
      total_score: item.score,
      rank: finalRank,
      grade: finalGrade,
      rank_points: calc.rankPoints,
      grade_points: calc.gradePoints,
      points_awarded: calc.total,
    };
  });
}
