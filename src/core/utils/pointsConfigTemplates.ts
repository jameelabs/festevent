import {
  displayConfigurationNumber,
  FlexiblePointsConfig,
  GradePoints,
} from './flexiblePointsEngine';

export interface PointsConfigTemplate {
  id: string;
  name: string;
  badge: string;
  description: string;
  rankPoints: [number, number, number];
  gradePoints: GradePoints;
  thresholds: { aPlus: number; a: number; b: number; c: number };
}

export const COMMON_POINTS_TEMPLATES: PointsConfigTemplate[] = [
  {
    id: 'standard-arts-fest',
    name: 'Standard Arts Fest',
    badge: 'Recommended',
    description: 'Common school & campus arts festival scoring with 5-3-1 ranks and 6-4-3-1 grades.',
    rankPoints: [5, 3, 1],
    gradePoints: [6, 4, 3, 1],
    thresholds: { aPlus: 80, a: 70, b: 60, c: 50 },
  },
  {
    id: 'kalolsavam-classic',
    name: 'Kalolsavam Classic',
    badge: 'Classic',
    description: 'Traditional Kalolsavam scoring with 5-3-1 ranks and 5-3-1-0 grade points.',
    rankPoints: [5, 3, 1],
    gradePoints: [5, 3, 1, 0],
    thresholds: { aPlus: 80, a: 70, b: 60, c: 50 },
  },
  {
    id: 'championship-weighted',
    name: 'Championship High-Weight',
    badge: 'High Weight',
    description: 'Higher spread for competitive inter-house scoring (10-6-4 ranks, 8-5-3-1 grades).',
    rankPoints: [10, 6, 4],
    gradePoints: [8, 5, 3, 1],
    thresholds: { aPlus: 85, a: 72, b: 60, c: 45 },
  },
];

export interface SavedPointsSummary {
  hasSavedValues: boolean;
  rankEntries: { label: string; value: string }[];
  gradeEntries: { label: string; value: string; cutoff: string }[];
  rankCompactLine: string;
  gradeCompactLine: string;
  extras: string[];
}

export const applyPointsTemplate = (
  current: FlexiblePointsConfig,
  template: PointsConfigTemplate,
  fallbackBracketKey: string,
): FlexiblePointsConfig => {
  const existingBracket = current.brackets
    .filter(bracket => bracket.enabled)
    .slice()
    .sort((left, right) => left.min - right.min || left.key.localeCompare(right.key))[0];
  const bracketKey = existingBracket?.key || fallbackBracketKey;
  const nextBrackets = [
    {
      key: bracketKey,
      label: existingBracket?.label || 'Default grade points',
      min: 1,
      max: null,
      points: [...template.gradePoints] as GradePoints,
      enabled: true,
    },
  ];

  return {
    ...current,
    mode: 'custom',
    rankPoints: [...template.rankPoints] as [number, number, number],
    thresholds: { ...template.thresholds },
    brackets: nextBrackets,
    groupBrackets: current.separateGroupBrackets ? current.groupBrackets : nextBrackets,
  };
};

export const formatSavedPointsSummary = (config: FlexiblePointsConfig): SavedPointsSummary => {
  const rankLabels = ['1st', '2nd', '3rd'] as const;
  const gradeLabels = ['A+', 'A', 'B', 'C'] as const;
  const cutoffValues = [
    config.thresholds.aPlus,
    config.thresholds.a,
    config.thresholds.b,
    config.thresholds.c,
  ];
  const defaultBracket = config.brackets
    .filter(bracket => bracket.enabled)
    .slice()
    .sort((left, right) => left.min - right.min || left.key.localeCompare(right.key))[0] ?? null;

  const rankEntries = rankLabels.map((label, idx) => ({
    label,
    value: displayConfigurationNumber(config.rankPoints[idx]) || '—',
  }));
  const gradeEntries = gradeLabels.map((label, idx) => {
    const cutoffText = displayConfigurationNumber(cutoffValues[idx]);
    return {
      label,
      value: displayConfigurationNumber(defaultBracket?.points[idx] ?? Number.NaN) || '—',
      cutoff: cutoffText ? `≥ ${cutoffText}%` : '—',
    };
  });

  const hasSavedValues =
    config.version > 0 ||
    config.rankPoints.some(Number.isFinite) ||
    Boolean(defaultBracket?.points.some(Number.isFinite));

  const extras: string[] = [];
  const configuredGradeBoosts = config.gradeBoostSections.filter(section =>
    Object.values(section.points).some(pts => pts.some(Number.isFinite)) || section.itemIds.length > 0,
  );
  if (configuredGradeBoosts.length > 0) {
    const itemCount = configuredGradeBoosts.reduce((sum, s) => sum + s.itemIds.length, 0);
    extras.push(
      itemCount > 0
        ? `Grade Boost: ${configuredGradeBoosts.length} section${configuredGradeBoosts.length > 1 ? 's' : ''} (${itemCount} items)`
        : `Grade Boost configured`,
    );
  }
  const configuredRankBoosts = config.rankBoostSections.filter(
    section => section.points.some(Number.isFinite) || section.itemIds.length > 0,
  );
  if (configuredRankBoosts.length > 0) {
    const itemCount = configuredRankBoosts.reduce((sum, s) => sum + s.itemIds.length, 0);
    extras.push(
      itemCount > 0
        ? `Rank Boost: ${configuredRankBoosts.length} section${configuredRankBoosts.length > 1 ? 's' : ''} (${itemCount} items)`
        : `Rank Boost configured`,
    );
  }
  if (config.rule12Enabled && Number.isFinite(config.rule12MinTeams)) {
    const behaviorLabel = config.rule12Behavior ? config.rule12Behavior.replace(/_/g, ' ') : 'active';
    extras.push(`Min-team rule: < ${config.rule12MinTeams} teams (${behaviorLabel})`);
  }
  if (config.enableGraceMarks) {
    extras.push(
      config.graceFields.length > 0
        ? `Grace Marks: ${config.graceFields.length} field${config.graceFields.length > 1 ? 's' : ''}`
        : 'Grace Marks enabled',
    );
  }

  return {
    hasSavedValues,
    rankEntries,
    gradeEntries,
    rankCompactLine: rankEntries.map(entry => `${entry.label} - ${entry.value}`).join(' · '),
    gradeCompactLine: gradeEntries.map(entry => `${entry.label} - ${entry.value}`).join(' · '),
    extras,
  };
};
