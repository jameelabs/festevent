import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePointsConfig,
  serializePointsConfig,
  setDefaultGradePoint,
  validateFlexiblePointsConfig,
} from './flexiblePointsEngine';
import {
  extractPointsConfigColumns,
  hydratePointsConfigRow,
} from '../../../worker/src/utils/pointsConfig';
import {
  applyPointsTemplate,
  COMMON_POINTS_TEMPLATES,
  formatSavedPointsSummary,
} from './pointsConfigTemplates';

test('points config round-trips through Worker extraction, D1 storage, hydration, and frontend normalization', () => {
  let cfg = normalizePointsConfig(null);
  cfg = {
    ...cfg,
    rankPoints: [10, 6, 4],
    thresholds: { aPlus: 85, a: 72, b: 60, c: 45 },
    rule12Enabled: true,
    rule12MinTeams: 3,
    rule12Behavior: 'grade_only',
    enableGraceMarks: true,
    graceFields: [
      { id: 'gf-1', name: 'Discipline Bonus', maxMarks: 15 },
      { id: 'gf-2', name: 'Stage Setup', maxMarks: 5 },
    ],
  };
  cfg = setDefaultGradePoint(cfg, false, 0, 8, 'default-bkt');
  cfg = setDefaultGradePoint(cfg, false, 1, 5, 'default-bkt');
  cfg = setDefaultGradePoint(cfg, false, 2, 3, 'default-bkt');
  cfg = setDefaultGradePoint(cfg, false, 3, 1, 'default-bkt');
  cfg = {
    ...cfg,
    gradeBoostSections: [
      {
        id: 'gb-1',
        itemIds: ['item-101', 'item-102'],
        points: { 'default-bkt': [12, 8, 5, 2] },
        groupPoints: {},
      },
    ],
    rankBoostSections: [
      {
        id: 'rb-1',
        itemIds: ['item-102', 'item-103'],
        points: [15, 10, 5],
      },
    ],
  };

  assert.deepEqual(validateFlexiblePointsConfig(cfg), []);

  const payload = {
    ...serializePointsConfig(cfg),
    festival_id: 'fest-2026',
    expected_version: 0,
    change_reason: 'Initial festival scoring rules',
  };

  // Simulate Worker save_scoring_configuration
  const extracted = extractPointsConfigColumns(payload);
  assert.equal(extracted.individual_first, 10);
  assert.equal(extracted.individual_second, 6);
  assert.equal(extracted.individual_third, 4);
  assert.equal(extracted.grade_a_plus, 8);
  assert.equal(extracted.grade_a, 5);
  assert.equal(extracted.grade_b, 3);
  assert.equal(extracted.grade_c, 1);
  assert.equal(extracted.thresholds.a_plus, 85);
  assert.equal(extracted.thresholds['A+'], 85);

  const simulatedDbRow = {
    id: 'pc-row-1',
    tenant_id: 'tenant-1',
    festival_id: 'fest-2026',
    config_version: 1,
    individual_first: extracted.individual_first,
    individual_second: extracted.individual_second,
    individual_third: extracted.individual_third,
    group_first: extracted.group_first,
    group_second: extracted.group_second,
    group_third: extracted.group_third,
    grade_a_plus: extracted.grade_a_plus,
    grade_a: extracted.grade_a,
    grade_b: extracted.grade_b,
    grade_c: extracted.grade_c,
    thresholds: extracted.thresholds,
    config_json: JSON.stringify(extracted.config_json),
    change_reason: 'Initial festival scoring rules',
  };

  const apiReturned = hydratePointsConfigRow(simulatedDbRow);
  const reloaded = normalizePointsConfig(apiReturned);

  assert.equal(reloaded.version, 1);
  assert.deepEqual(reloaded.rankPoints, [10, 6, 4]);
  assert.deepEqual(reloaded.thresholds, { aPlus: 85, a: 72, b: 60, c: 45 });
  assert.deepEqual(reloaded.brackets[0].points, [8, 5, 3, 1]);
  assert.equal(reloaded.rule12Enabled, true);
  assert.equal(reloaded.rule12MinTeams, 3);
  assert.equal(reloaded.rule12Behavior, 'grade_only');
  assert.equal(reloaded.enableGraceMarks, true);
  assert.deepEqual(reloaded.graceFields, [
    { id: 'gf-1', name: 'Discipline Bonus', maxMarks: 15 },
    { id: 'gf-2', name: 'Stage Setup', maxMarks: 5 },
  ]);
  assert.deepEqual(reloaded.gradeBoostSections[0].itemIds, ['item-101', 'item-102']);
  assert.deepEqual(reloaded.gradeBoostSections[0].points['default-bkt'], [12, 8, 5, 2]);
  assert.deepEqual(reloaded.rankBoostSections[0].itemIds, ['item-102', 'item-103']);
  assert.deepEqual(reloaded.rankBoostSections[0].points, [15, 10, 5]);
});

test('normalizePointsConfig unwraps unflattened legacy Worker response where saved fields live only in config_json', () => {
  const legacyWorkerRow = {
    id: 'pc-row-2',
    tenant_id: 'tenant-1',
    festival_id: 'fest-2026',
    config_version: 4,
    // Legacy Worker wrote hardcoded fallback columns while real values lived in config_json
    individual_first: 5,
    individual_second: 3,
    individual_third: 1,
    grade_a_plus: 5,
    grade_a: 3,
    grade_b: 1,
    grade_c: 0,
    thresholds: { 'A+': 80, A: 70, B: 60, C: 50 },
    config_json: {
      points_mode: 'custom',
      rank_1_points: 12,
      rank_2_points: 8,
      rank_3_points: 4,
      grade_thresholds: { a_plus: 90, a: 75, b: 60, c: 40 },
      point_brackets: [
        { key: 'b1', label: 'Default grade points', min: 1, max: null, points: [7, 5, 3, 1], enabled: true },
      ],
      enable_grace_marks: true,
      grace_fields: [{ id: 'g1', name: 'Fair Play', max_marks: 10 }],
    },
  };

  const normalized = normalizePointsConfig(legacyWorkerRow);
  assert.equal(normalized.version, 4);
  assert.deepEqual(normalized.rankPoints, [12, 8, 4]);
  assert.deepEqual(normalized.thresholds, { aPlus: 90, a: 75, b: 60, c: 40 });
  assert.deepEqual(normalized.brackets[0].points, [7, 5, 3, 1]);
  assert.equal(normalized.enableGraceMarks, true);
  assert.deepEqual(normalized.graceFields, [{ id: 'g1', name: 'Fair Play', maxMarks: 10 }]);
});

test('normalizePointsConfig falls back to legacy SQL columns when config_json is empty and stays blank for null', () => {
  const seededRow = {
    id: 'seed-1',
    festival_id: 'fest-2026',
    config_version: 1,
    individual_first: 5,
    individual_second: 3,
    individual_third: 1,
    grade_a_plus: 5,
    grade_a: 3,
    grade_b: 1,
    grade_c: 0,
    thresholds: { 'A+': 80, A: 70, B: 60, C: 50 },
    config_json: {},
  };

  const fromSeeded = normalizePointsConfig(seededRow);
  assert.deepEqual(fromSeeded.rankPoints, [5, 3, 1]);
  assert.deepEqual(fromSeeded.thresholds, { aPlus: 80, a: 70, b: 60, c: 50 });
  assert.deepEqual(fromSeeded.brackets[0].points, [5, 3, 1, 0]);

  const unconfigured = normalizePointsConfig(null);
  assert.equal(unconfigured.version, 0);
  assert.ok(Number.isNaN(unconfigured.rankPoints[0]));
  assert.ok(Number.isNaN(unconfigured.thresholds.aPlus));
  assert.equal(unconfigured.brackets.length, 0);
});

test('normalizePointsConfig and serializePointsConfig preserve array-wrapped rows, mismatched boost keys, partial rank boosts, and stringified JSON arrays', () => {
  const arrayWrappedRow = [
    {
      id: 'pc-edge-1',
      festival_id: 'fest-2026',
      config_version: 3,
      config_json: JSON.stringify({
        points_mode: 'custom',
        rank_1_points: 11,
        rank_2_points: 7,
        rank_3_points: 3,
        grade_thresholds: { a_plus: 88, a: 74, b: 60, c: 45 },
        point_brackets: JSON.stringify([
          { key: 'primary-bkt', label: 'Default grade points', min: 1, max: null, points: [9, 6, 3, 1], enabled: true },
        ]),
        grade_boost_sections: [
          {
            id: 'gb-edge',
            itemIds: ['item-a'],
            // Saved under an older bracket key that differs from primary-bkt
            points: { 'legacy-bkt': [14, 10, 6, 2] },
            groupPoints: {},
          },
        ],
        grace_fields: JSON.stringify([{ id: 'gf-edge', name: 'Punctuality', maxMarks: 4 }]),
        enable_grace_marks: true,
      }),
    },
  ];

  const normalized = normalizePointsConfig(arrayWrappedRow);
  assert.equal(normalized.version, 3);
  assert.deepEqual(normalized.rankPoints, [11, 7, 3]);
  assert.deepEqual(normalized.brackets[0].points, [9, 6, 3, 1]);
  assert.deepEqual(normalized.gradeBoostSections[0].points['primary-bkt'], [14, 10, 6, 2]);
  assert.deepEqual(normalized.graceFields, [{ id: 'gf-edge', name: 'Punctuality', maxMarks: 4 }]);

  // Partial rank boost draft values ([15, 10, NaN]) must survive serialization
  const withPartialRankBoost = {
    ...normalized,
    rankBoostSections: [
      {
        id: 'rb-partial',
        itemIds: ['item-a'],
        points: [15, 10, Number.NaN] as [number, number, number],
      },
    ],
  };
  const serialized = serializePointsConfig(withPartialRankBoost);
  const rehydrated = normalizePointsConfig({
    config_version: 4,
    config_json: serialized,
  });
  assert.equal(rehydrated.rankBoostSections.length, 1);
  assert.equal(rehydrated.rankBoostSections[0].points[0], 15);
  assert.equal(rehydrated.rankBoostSections[0].points[1], 10);
  assert.ok(Number.isNaN(rehydrated.rankBoostSections[0].points[2]));
});

test('common points templates include Standard Arts Fest (5-3-1 / 6-4-3-1) and apply + summarize cleanly', () => {
  const standard = COMMON_POINTS_TEMPLATES[0];
  assert.equal(standard.id, 'standard-arts-fest');
  assert.deepEqual(standard.rankPoints, [5, 3, 1]);
  assert.deepEqual(standard.gradePoints, [6, 4, 3, 1]);

  const applied = applyPointsTemplate(normalizePointsConfig(null), standard, 'default-bkt');
  assert.deepEqual(validateFlexiblePointsConfig(applied), []);
  assert.deepEqual(applied.rankPoints, [5, 3, 1]);
  assert.deepEqual(applied.brackets[0].points, [6, 4, 3, 1]);
  assert.deepEqual(applied.thresholds, { aPlus: 80, a: 70, b: 60, c: 50 });

  const summary = formatSavedPointsSummary({ ...applied, version: 1 });
  assert.equal(summary.hasSavedValues, true);
  assert.equal(summary.rankCompactLine, '1st - 5 · 2nd - 3 · 3rd - 1');
  assert.equal(summary.gradeCompactLine, 'A+ - 6 · A - 4 · B - 3 · C - 1');
  assert.deepEqual(summary.gradeEntries.map(g => g.cutoff), ['≥ 80%', '≥ 70%', '≥ 60%', '≥ 50%']);
});


