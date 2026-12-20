import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isUnscheduledJudgeProgram,
  mergeJudgePrograms,
} from '../judgeProgramList';
import {
  computePaperResultRows,
  formatRankLabel,
  parseOptionalScore,
} from '../paperResultUtils';
import {
  countZeroLimitItems,
  formatItemLimitSummary,
  hasZeroTeamLimit,
  validateItemLimitsInput,
} from '../itemLimitUtils';
import { normalizePointsConfig } from '../flexiblePointsEngine';

test('mergeJudgePrograms combines scheduled and unscheduled active items without duplicating scheduled item_ids', () => {
  const schedules = [
    {
      id: 'sched-1',
      item_id: 'item-1',
      venue_id: 'venue-1',
      start_time: '2026-05-01T09:00:00Z',
      status: 'scheduled',
      expected_judge_count: 3,
      assigned_judge_ids: ['judge-1'],
      items: {
        id: 'item-1',
        item_code: 'P001',
        item_name_en: 'Mapilappattu',
        category_codes: '["SR"]',
      },
      venues: { id: 'venue-1', name: 'Stage 1' },
    },
  ];

  const items = [
    {
      id: 'item-1',
      item_code: 'P001',
      item_name_en: 'Mapilappattu',
      item_name_ml: 'മാപ്പിളപ്പാട്ട്',
      category_codes: ['SR'],
      is_active: true,
    },
    {
      id: 'item-3',
      item_code: 'P003',
      item_name_en: 'Duff Muttu',
      item_name_ml: 'ദഫ് മുട്ട്',
      category_codes: ['GN'],
      participation_type: 'group',
      is_active: true,
    },
    {
      id: 'item-2',
      item_code: 'P002',
      item_name_en: 'Elocution',
      item_name_ml: 'പ്രസംഗം',
      category_codes: 'JR,SR',
      is_active: 1,
    },
    {
      id: 'item-inactive',
      item_code: 'P099',
      item_name_en: 'Archived Program',
      is_active: false,
    },
  ];

  const merged = mergeJudgePrograms(schedules, items);

  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 'sched-1');
  assert.equal(isUnscheduledJudgeProgram(merged[0]), false);
  assert.deepEqual(merged[0].items.category_codes, ['SR']);

  // Unscheduled items should be sorted by item_code (P002 before P003) and skip inactive item-inactive
  assert.equal(merged[1].id, 'unscheduled:item-2');
  assert.equal(isUnscheduledJudgeProgram(merged[1]), true);
  assert.equal(merged[1].status, 'unscheduled');
  assert.deepEqual(merged[1].items.category_codes, ['JR', 'SR']);

  assert.equal(merged[2].id, 'unscheduled:item-3');
  assert.equal(merged[2].items.participation_type, 'group');
  assert.equal(merged[2].venues, null);
});

test('computePaperResultRows calculates tie-safe ranks, grades, points, and honors manual overrides', () => {
  const config = normalizePointsConfig({
    points_mode: 'custom',
    rank_1_points: 5,
    rank_2_points: 3,
    rank_3_points: 1,
    grade_thresholds: { a_plus: 80, a: 70, b: 60, c: 50 },
    point_brackets: [
      { key: 'default', label: 'Default', min: 1, max: null, points: [6, 4, 3, 1], enabled: true },
    ],
    less_than_3_teams_rule: false,
  });

  const rows = computePaperResultRows({
    entries: [
      { registration_id: 'reg-1', member_count: 1 },
      { registration_id: 'reg-2', member_count: 1 },
      { registration_id: 'reg-3', member_count: 1 },
      { registration_id: 'reg-4', member_count: 1 },
      { registration_id: 'reg-5', member_count: 1 },
    ],
    scoresByReg: {
      'reg-1': '88',
      'reg-2': '76',
      'reg-3': '76',
      'reg-4': '64',
      'reg-5': '',
    },
    overridesByReg: {
      'reg-5': { rank: null, grade: 'C' },
    },
    config,
    isGroup: false,
  });

  // reg-1: 88 -> 1st (5) + A+ (6) = 11
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[0].grade, 'A+');
  assert.equal(rows[0].points_awarded, 11);

  // reg-2 & reg-3: tied at 76 -> both 2nd (3) + A (4) = 7
  assert.equal(rows[1].rank, 2);
  assert.equal(rows[1].grade, 'A');
  assert.equal(rows[1].points_awarded, 7);
  assert.equal(rows[2].rank, 2);
  assert.equal(rows[2].grade, 'A');
  assert.equal(rows[2].points_awarded, 7);

  // reg-4: 64 -> next rank is 3rd (1) + B (3) = 4
  assert.equal(rows[3].rank, 3);
  assert.equal(rows[3].grade, 'B');
  assert.equal(rows[3].points_awarded, 4);

  // reg-5: no score, manual Grade C -> 0 rank + 1 grade = 1
  assert.equal(rows[4].total_score, null);
  assert.equal(rows[4].rank, null);
  assert.equal(rows[4].grade, 'C');
  assert.equal(rows[4].points_awarded, 1);
});

test('parseOptionalScore and formatRankLabel handle edge inputs safely', () => {
  assert.equal(parseOptionalScore(''), null);
  assert.equal(parseOptionalScore('  '), null);
  assert.equal(parseOptionalScore('87.456'), 87.46);
  assert.equal(parseOptionalScore('-1'), null);
  assert.equal(parseOptionalScore('105'), null);
  assert.equal(parseOptionalScore('abc'), null);

  assert.equal(formatRankLabel(1), '1st');
  assert.equal(formatRankLabel(2), '2nd');
  assert.equal(formatRankLabel(3), '3rd');
  assert.equal(formatRankLabel(null), '—');
});

test('itemLimitUtils detects zero limits, formats summaries, and validates min/max bounds', () => {
  const zeroItem = { participation_type: 'individual', max_participants_per_team: 0 };
  const validGroup = {
    participation_type: 'group',
    max_participants_per_team: 2,
    group_min_members: 3,
    group_max_members: 7,
  };
  const unlimitedItem = { participation_type: 'individual', max_participants_per_team: null };

  assert.equal(hasZeroTeamLimit(zeroItem), true);
  assert.equal(hasZeroTeamLimit(validGroup), false);
  assert.equal(hasZeroTeamLimit(unlimitedItem), false);
  assert.equal(countZeroLimitItems([zeroItem, validGroup, unlimitedItem, { max_participants_per_team: 0 }]), 2);

  assert.equal(formatItemLimitSummary(zeroItem), 'Blocked: Max 0/team');
  assert.equal(formatItemLimitSummary(validGroup), 'Max 2/team · Group 3–7');
  assert.equal(formatItemLimitSummary(unlimitedItem), 'No team limit');

  const badZero = validateItemLimitsInput({
    participationType: 'individual',
    participantLimitMode: 'limited',
    maxParticipantsPerTeamRaw: '0',
  });
  assert.equal(badZero.ok, false);

  const badMinMax = validateItemLimitsInput({
    participationType: 'group',
    participantLimitMode: 'limited',
    maxParticipantsPerTeamRaw: '2',
    groupMinRaw: '6',
    groupMaxRaw: '4',
  });
  assert.equal(badMinMax.ok, false);

  const valid = validateItemLimitsInput({
    participationType: 'group',
    participantLimitMode: 'limited',
    maxParticipantsPerTeamRaw: '2',
    groupMinRaw: '3',
    groupMaxRaw: '8',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.value, {
      maxParticipantsPerTeam: 2,
      groupMinMembers: 3,
      groupMaxMembers: 8,
    });
  }
});
