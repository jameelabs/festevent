import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_BULK_CSV,
  auditStagedProgram,
  buildMilestoneCsv,
  buildMilestonePrintHtml,
  buildPublishConfirmationSummary,
  buildPublishedTalliedResultsCsv,
  buildReconciliationCsv,
  computeActiveTally,
  computeLiveScoreboardStandings,
  computeMilestoneStandings,
  computeProgramTeamScoreSummary,
  computeProjectedTeamStandings,
  computePublishedBatchSnapshots,
  computePublishedTeamStandings,
  computeStageTeamTotals,
  filterStagedPrograms,
  getMilestonePresets,
  getOrderedTalliedAndPublishedPrograms,
  groupFestivalResultsIntoDrafts,
  isPlaceholderTeamName,
  isPublishedStage,
  isStagingStage,
  isWaitingStage,
  mergeDbTallyTeamStandings,
  normalizeWinnerEntries,
  normalizeWorkflowStage,
  parseBulkResultsInput,
  resolveStagedProgramsTeamNames,
  selectProgramRangeIds,
  summarizeProgramEntries,
  type DbTallyTeamStandingRow,
  type PublicBaselineTeam,
  type StagedProgramResult,
} from '../resultTallyEngine';
import type { FestivalResult } from '../../../services/resultVisibilityService';

function makeProgram(overrides: Partial<StagedProgramResult> = {}): StagedProgramResult {
  const entries = overrides.entries_json ?? [
    {
      id: 'w1',
      rank: 1,
      participant_name: 'Abdul Salam',
      chest_number: '101',
      organisation_id: 'org-1',
      organisation_name: 'Isfahan',
      grade: 'A+',
      points: 11,
      score: 92,
    },
    {
      id: 'w2',
      rank: 2,
      participant_name: 'Sinan Pakara',
      chest_number: '104',
      organisation_id: 'org-2',
      organisation_name: 'Tibreez',
      grade: 'A',
      points: 7,
      score: 84,
    },
  ];
  const summary = summarizeProgramEntries(entries);
  return {
    id: overrides.id ?? 'prog-1',
    tenant_id: 'tenant-1',
    festival_id: 'fest-1',
    item_id: 'item-1',
    item_code: 'SJ-01',
    item_name: 'Pencil Drawing',
    item_name_ml: '',
    category_name: 'Sub Junior',
    is_group: false,
    entries_json: entries,
    total_points: summary.total_points,
    winner_count: summary.winner_count,
    workflow_stage: 'vault',
    tally_order: 0,
    reconciliation_status: 'pending',
    reconciliation_notes: '',
    source_type: 'manual',
    batch_label: 'Batch A',
    created_by: 'admin-1',
    moved_to_tally_at: null,
    reconciled_at: null,
    created_at: '2026-12-20T08:00:00.000Z',
    updated_at: '2026-12-20T08:00:00.000Z',
    ...overrides,
  };
}

test('parseBulkResultsInput groups multi-row CSV into distinct programs cleanly', () => {
  const result = parseBulkResultsInput(SAMPLE_BULK_CSV, 'Day 1 Batch');
  assert.equal(result.errors.length, 0);
  assert.equal(result.programs.length, 4);
  assert.equal(result.rowCount, 12);

  const pencil = result.programs.find((p) => p.item_code === 'SJ-01');
  assert.ok(pencil);
  assert.equal(pencil.item_name, 'Pencil Drawing');
  assert.equal(pencil.category_name, 'Sub Junior');
  assert.equal(pencil.batch_label, 'Day 1 Batch');
  assert.equal(pencil.entries.length, 3);
  assert.equal(pencil.entries[0].rank, 1);
  assert.equal(pencil.entries[0].organisation_name, 'Isfahan');
  assert.equal(pencil.entries[0].points, 11);
});

test('parseBulkResultsInput supports TSV paste and JSON array import', () => {
  const tsv = [
    'Code\tProgram\tCategory\tRank\tParticipant\tUnit\tGrade\tPoints',
    'SR-10\tEssay Writing\tSenior\t1st\tAmeen\tCordoba\tA+\t11',
    'SR-10\tEssay Writing\tSenior\t2nd\tFaris\tIsfahan\tA\t7',
  ].join('\n');

  const tsvRes = parseBulkResultsInput(tsv);
  assert.equal(tsvRes.errors.length, 0);
  assert.equal(tsvRes.programs.length, 1);
  assert.equal(tsvRes.programs[0].entries[0].rank, 1);
  assert.equal(tsvRes.programs[0].entries[1].rank, 2);

  const jsonRes = parseBulkResultsInput(
    JSON.stringify([
      {
        item_code: 'JR-02',
        item_name: 'Quiz',
        category_name: 'Junior',
        entries: [{ rank: 1, participant_name: 'Nafih', organisation_name: 'Tibreez', grade: 'A+', points: 11 }],
      },
    ]),
  );
  assert.equal(jsonRes.errors.length, 0);
  assert.equal(jsonRes.programs.length, 1);
  assert.equal(jsonRes.programs[0].entries[0].points, 11);
});

test('computeActiveTally tallies strictly active_tally programs and ignores vaulted programs', () => {
  const vaulted = makeProgram({ id: 'p-vault', workflow_stage: 'vault', item_name: 'Vaulted Item' });
  const active1 = makeProgram({
    id: 'p-act-1',
    workflow_stage: 'active_tally',
    tally_order: 1,
    reconciliation_status: 'verified',
  });
  const active2 = makeProgram({
    id: 'p-act-2',
    workflow_stage: 'active_tally',
    tally_order: 2,
    item_code: 'JR-04',
    item_name: 'Elocution',
    category_name: 'Junior',
    reconciliation_status: 'flagged',
    entries_json: [
      {
        id: 'w3',
        rank: 1,
        participant_name: 'Zayd',
        organisation_id: 'org-2',
        organisation_name: 'Tibreez',
        grade: 'A+',
        points: 11,
      },
      {
        id: 'w4',
        rank: 2,
        participant_name: 'Nihad',
        organisation_id: 'org-3',
        organisation_name: 'Cordoba',
        grade: 'A',
        points: 7,
      },
    ],
  });

  const tally = computeActiveTally([vaulted, active1, active2]);
  assert.equal(tally.summary.active_programs, 2);
  assert.equal(tally.summary.verified_programs, 1);
  assert.equal(tally.summary.flagged_programs, 1);
  assert.equal(tally.summary.pending_programs, 0);
  assert.equal(tally.summary.total_points, 36);

  // Tibreez: 7 (from active1) + 11 (from active2) = 18
  // Isfahan: 11 (from active1 only; vaulted must NOT be counted!)
  // Cordoba: 7 (from active2)
  assert.equal(tally.unitStandings.length, 3);
  assert.equal(tally.unitStandings[0].organisation_name, 'Tibreez');
  assert.equal(tally.unitStandings[0].total_points, 18);
  assert.equal(tally.unitStandings[0].rank, 1);
  assert.equal(tally.unitStandings[0].program_count, 2);
  assert.equal(tally.unitStandings[1].organisation_name, 'Isfahan');
  assert.equal(tally.unitStandings[1].total_points, 11);
  assert.equal(tally.unitStandings[1].rank, 2);
  assert.equal(tally.unitStandings[2].organisation_name, 'Cordoba');
  assert.equal(tally.unitStandings[2].total_points, 7);
});

test('auditStagedProgram detects duplicate ranks, missing unit, and zero-point top winners', () => {
  const issues = auditStagedProgram({
    is_group: false,
    reconciliation_status: 'flagged',
    entries_json: [
      { id: '1', rank: 1, participant_name: 'A', organisation_name: 'Isfahan', grade: 'A+', points: 11 },
      { id: '2', rank: 1, participant_name: '', organisation_name: '', grade: 'A', points: 0 },
    ],
  });

  const codes = new Set(issues.map((i) => i.code));
  assert.ok(codes.has('DUPLICATE_RANK'));
  assert.ok(codes.has('MISSING_UNIT'));
  assert.ok(codes.has('MISSING_PARTICIPANT'));
  assert.ok(codes.has('NON_POSITIVE_POINTS'));
  assert.ok(codes.has('FLAGGED'));
});

test('filterStagedPrograms searches across program name, code, winner, and unit', () => {
  const p1 = makeProgram({ id: '1', workflow_stage: 'vault', item_name: 'Pencil Drawing', category_name: 'Sub Junior' });
  const p2 = makeProgram({
    id: '2',
    workflow_stage: 'vault',
    item_code: 'SR-09',
    item_name: 'Mapilappattu',
    category_name: 'Senior',
    entries_json: [{ id: 'x', rank: 1, participant_name: 'Hisham', organisation_name: 'Cordoba', grade: 'A+', points: 11 }],
  });

  assert.equal(filterStagedPrograms([p1, p2], { stage: 'vault', search: 'cordoba' }).length, 1);
  assert.equal(filterStagedPrograms([p1, p2], { stage: 'vault', category: 'Sub Junior' }).length, 1);
  assert.equal(filterStagedPrograms([p1, p2], { stage: 'active_tally' }).length, 0);
});

test('groupFestivalResultsIntoDrafts groups flat FestivalResult rows by item_id', () => {
  const rows: FestivalResult[] = [
    {
      id: 'r1',
      festival_id: 'f1',
      item_id: 'i1',
      item_name: 'Speech',
      item_code: 'SP-01',
      category_code: 'Senior',
      participant_name: 'Salman',
      chest_number: '301',
      organisation_id: 'o1',
      organisation_name: 'Baghdad',
      rank: 1,
      grade: 'A+',
      points_awarded: 11,
      total_score: 90,
      result_status: 'ready',
      public_visible: false,
      is_group: false,
    },
    {
      id: 'r2',
      festival_id: 'f1',
      item_id: 'i1',
      item_name: 'Speech',
      item_code: 'SP-01',
      category_code: 'Senior',
      participant_name: 'Fayis',
      chest_number: '302',
      organisation_id: 'o2',
      organisation_name: 'Isfahan',
      rank: 2,
      grade: 'A',
      points_awarded: 7,
      total_score: 82,
      result_status: 'ready',
      public_visible: false,
      is_group: false,
    },
  ];

  const drafts = groupFestivalResultsIntoDrafts(rows);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].entries.length, 2);
  assert.equal(drafts[0].entries[0].participant_name, 'Salman');
});

test('buildReconciliationCsv neutralizes formula injection and includes standings + programs', () => {
  const active = makeProgram({
    id: 'p1',
    workflow_stage: 'active_tally',
    tally_order: 1,
    reconciliation_notes: '=SUM(A1:A5)',
    entries_json: [
      { id: '1', rank: 1, participant_name: '+Dangerous', organisation_name: 'Isfahan', grade: 'A+', points: 11 },
    ],
  });
  const tally = computeActiveTally([active]);
  const csv = buildReconciliationCsv([active], tally.unitStandings);

  assert.ok(csv.includes('UNIT STANDINGS TALLY'));
  assert.ok(csv.includes('ACTIVE TALLY PROGRAM RECONCILIATION'));
  assert.ok(csv.includes("'=SUM(A1:A5)"));
  assert.ok(csv.includes("'+Dangerous"));
});

test('normalizeWinnerEntries filters blank or untouched starter rows and clamps negative points', () => {
  const entries = normalizeWinnerEntries([
    { rank: 2, participant_name: 'B', organisation_name: 'U2', grade: 'a', points: -5 },
    { rank: 0, participant_name: '', organisation_name: '', grade: '', points: 0 },
    { rank: 3, participant_name: '', organisation_name: '', grade: 'B', points: 4 },
    { rank: 1, participant_name: 'A', organisation_name: 'U1', grade: 'a+', points: 11 },
  ]);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].rank, 1);
  assert.equal(entries[0].grade, 'A+');
  assert.equal(entries[1].points, 0);
});

test('computeProjectedTeamStandings calculates live deltas, rank climbs/drops, new teams, and leader takeover', () => {
  const baseline: PublicBaselineTeam[] = [
    { organisation_id: 'org-1', organisation_name: 'Isfahan', total_points: 40, first_place_count: 2 },
    { organisation_id: 'org-2', organisation_name: 'Tibreez', total_points: 35, first_place_count: 1 },
    { organisation_id: 'org-3', organisation_name: 'Cordoba', total_points: 20, first_place_count: 0 },
  ];

  const talliedProgram = makeProgram({
    id: 'p-tally-1',
    workflow_stage: 'active_tally',
    item_name: 'Elocution',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Sinan', organisation_id: 'org-2', organisation_name: 'Tibreez', grade: 'A+', points: 11 },
      { id: 'e2', rank: 2, participant_name: 'Fayis', organisation_id: 'org-4', organisation_name: 'Baghdad', grade: 'A', points: 7 },
    ],
  });

  const vaultedProgram = makeProgram({
    id: 'p-vault-1',
    workflow_stage: 'vault',
    item_name: 'Ignored Draft',
  });

  const publishedProgram = makeProgram({
    id: 'p-pub-1',
    workflow_stage: 'published',
    item_name: 'Already Published',
  });

  const projected = computeProjectedTeamStandings(baseline, [talliedProgram, vaultedProgram, publishedProgram]);

  assert.equal(projected.programs_in_tally, 1);
  assert.equal(projected.total_current_points, 95);
  assert.equal(projected.total_added_points, 18);
  assert.equal(projected.total_projected_points, 113);
  assert.equal(projected.teams_gaining_points, 2);
  assert.equal(projected.leader_changed, true);

  // Tibreez: 35 + 11 = 46 -> climbs from #2 to #1 (rank_delta = +1)
  const tibreez = projected.rows[0];
  assert.equal(tibreez.organisation_name, 'Tibreez');
  assert.equal(tibreez.current_points, 35);
  assert.equal(tibreez.added_points, 11);
  assert.equal(tibreez.projected_points, 46);
  assert.equal(tibreez.current_rank, 2);
  assert.equal(tibreez.projected_rank, 1);
  assert.equal(tibreez.rank_delta, 1);
  assert.equal(tibreez.contributions.length, 1);

  // Isfahan: 40 + 0 = 40 -> drops from #1 to #2 (rank_delta = -1)
  const isfahan = projected.rows[1];
  assert.equal(isfahan.organisation_name, 'Isfahan');
  assert.equal(isfahan.current_rank, 1);
  assert.equal(isfahan.projected_rank, 2);
  assert.equal(isfahan.rank_delta, -1);

  // Baghdad: new to board with 7 pts (#4)
  const baghdad = projected.rows.find((r) => r.organisation_name === 'Baghdad');
  assert.ok(baghdad);
  assert.equal(baghdad.is_new_to_board, true);
  assert.equal(baghdad.current_rank, null);
  assert.equal(baghdad.projected_rank, 4);
  assert.equal(baghdad.added_points, 7);
});

test('buildPublishConfirmationSummary explains single and bulk publishing in plain English', () => {
  const baseline: PublicBaselineTeam[] = [
    { organisation_id: 'org-1', organisation_name: 'Isfahan', total_points: 20 },
    { organisation_id: 'org-2', organisation_name: 'Tibreez', total_points: 18 },
  ];
  const prog = makeProgram({
    id: 'p1',
    item_name: 'Pencil Drawing',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Sinan', organisation_id: 'org-2', organisation_name: 'Tibreez', grade: 'A+', points: 11 },
    ],
  });

  const singleSummary = buildPublishConfirmationSummary([prog], baseline);
  assert.ok(singleSummary.includes('"Pencil Drawing"'));
  assert.ok(singleSummary.includes('+11 pts'));
  assert.ok(singleSummary.includes('Tibreez'));
  assert.ok(singleSummary.includes('#1'));
  assert.ok(singleSummary.includes('29 pts'));
});

test('computeProjectedTeamStandings includes all festival teams (even 0-point teams) sorted descending highest to lowest', () => {
  const baseline: PublicBaselineTeam[] = [
    { organisation_id: 'org-1', organisation_name: 'Isfahan', total_points: 15, first_place_count: 1 },
  ];
  const allFestivalTeams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Tibreez' },
    { id: 'org-3', name: 'Cordoba' },
    { id: 'org-4', name: 'Baghdad' },
  ];
  const activeProg = makeProgram({
    id: 'p-1',
    workflow_stage: 'active_tally',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Sinan', organisation_id: 'org-2', organisation_name: 'Tibreez', grade: 'A+', points: 25 },
    ],
  });

  const projected = computeProjectedTeamStandings(baseline, [activeProg], allFestivalTeams);
  assert.equal(projected.rows.length, 4);
  assert.deepEqual(
    projected.rows.map((r) => [r.organisation_name, r.projected_points]),
    [
      ['Tibreez', 25],
      ['Isfahan', 15],
      ['Baghdad', 0],
      ['Cordoba', 0],
    ],
  );
  assert.equal(projected.rows[0].projected_rank, 1);
  assert.equal(projected.rows[1].projected_rank, 2);
  assert.equal(projected.rows[2].projected_rank, 3);
  assert.equal(projected.rows[3].projected_rank, 3);
});

test('computePublishedTeamStandings and buildPublishedTalliedResultsCsv export strictly ranked teams and winners safely', () => {
  const baseline: PublicBaselineTeam[] = [
    { organisation_id: 'org-2', organisation_name: 'Tibreez', total_points: 45, first_place_count: 3, result_count: 4 },
    { organisation_id: 'org-1', organisation_name: 'Isfahan', total_points: 60, first_place_count: 4, result_count: 5 },
  ];
  const allTeams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Tibreez' },
    { id: 'org-3', name: 'Cordoba' },
  ];
  const publishedProgram = makeProgram({
    id: 'pub-1',
    workflow_stage: 'published',
    item_code: 'SJ-02',
    item_name: 'Story Telling',
    category_name: 'Sub Junior',
    entries_json: [
      { id: 'w2', rank: 2, participant_name: '=EvilFormula', organisation_id: 'org-2', organisation_name: 'Tibreez', grade: 'A', points: 7 },
      { id: 'w1', rank: 1, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Isfahan', grade: 'A+', points: 11 },
    ],
  });

  const standings = computePublishedTeamStandings(baseline, [publishedProgram], allTeams);
  assert.deepEqual(
    standings.map((s) => [s.rank, s.organisation_name, s.total_points]),
    [
      [1, 'Isfahan', 60],
      [2, 'Tibreez', 45],
      [3, 'Cordoba', 0],
    ],
  );

  const csv = buildPublishedTalliedResultsCsv({
    festivalName: 'Zhelanie Arts Fest',
    publishedPrograms: [publishedProgram],
    teamStandings: standings,
    exportedAt: '2026-12-20T10:00:00.000Z',
  });

  assert.ok(csv.startsWith('\uFEFF'), 'CSV should start with UTF-8 BOM for Excel');
  assert.ok(csv.includes('OVERALL TEAM STANDINGS (HIGHEST TO LOWEST)'));
  assert.ok(csv.includes('PUBLISHED PROGRAM RESULTS (RANKED ORDER)'));
  assert.ok(csv.includes("'=EvilFormula"), 'Formula injection must be neutralized');
  // Rank 1 (Ameen) must appear before Rank 2 (=EvilFormula)
  assert.ok(csv.indexOf('1,Ameen') < csv.indexOf("2,'=EvilFormula"));
  // Rank 1 team (Isfahan) must appear before Rank 2 team (Tibreez)
  assert.ok(csv.indexOf('1,Isfahan,60') < csv.indexOf('2,Tibreez,45'));
});

test('isPlaceholderTeamName identifies placeholder strings without flagging real team names', () => {
  assert.equal(isPlaceholderTeamName(''), true);
  assert.equal(isPlaceholderTeamName('  Unassigned  '), true);
  assert.equal(isPlaceholderTeamName('Unassigned Team'), true);
  assert.equal(isPlaceholderTeamName('Unassigned Unit'), true);
  assert.equal(isPlaceholderTeamName('Unknown'), true);
  assert.equal(isPlaceholderTeamName('-'), true);
  assert.equal(isPlaceholderTeamName('Isfahan'), false);
  assert.equal(isPlaceholderTeamName('Tibreez'), false);
  assert.equal(isPlaceholderTeamName('Independent'), false);
});

test('resolveStagedProgramsTeamNames heals stale Unassigned entries via org id, registration id, chest number, and participant org_name', () => {
  const programs: StagedProgramResult[] = [
    makeProgram({
      id: 'p-heal-1',
      item_id: 'item-10',
      is_group: false,
      entries_json: [
        // 1. Has real organisation_id, placeholder organisation_name
        { id: 'r1', rank: 1, participant_name: 'Ameen', chest_number: '101', organisation_id: 'org-1', organisation_name: 'Unassigned', grade: 'A+', points: 11 },
        // 2. Missing org_id and placeholder name, matched via registration_id in festivalResults
        { id: 'r2', registration_id: 'reg-202', rank: 2, participant_name: 'Salman', chest_number: '202', organisation_id: null, organisation_name: 'Unassigned', grade: 'A', points: 7 },
        // 3. Missing org_id and placeholder name, matched via chest_number in participants.org_name
        { id: 'r3', rank: 3, participant_name: 'Fayas', chest_number: '303', organisation_id: null, organisation_name: 'Unassigned', grade: 'B', points: 3 },
      ],
    }),
    makeProgram({
      id: 'p-heal-group',
      item_id: 'item-20',
      is_group: true,
      entries_json: [
        { id: 'r4', rank: 1, participant_name: 'Unassigned', chest_number: '404', organisation_id: 'org-4', organisation_name: 'Unassigned', grade: 'A+', points: 15 },
      ],
    }),
  ];

  const festivalResults: FestivalResult[] = [
    {
      result_id: 'other-id',
      registration_id: 'reg-202',
      schedule_id: null,
      item_id: 'item-10',
      item_name: 'Essay Writing',
      item_name_ml: '',
      is_group: false,
      organisation_id: 'org-2',
      organisation_name: 'Tibreez',
      participant_id: 'pt-2',
      participant_name: 'Salman',
      chest_number: '202',
      rank: 2,
      grade: 'A',
      points_awarded: 7,
      total_score: 82,
      published: false,
      result_status: 'ready',
      public_visible: false,
      collection_method: 'manual',
      published_at: null,
      festival_id: 'fest-1',
      tenant_id: 'tenant-1',
    },
  ];

  const healed = resolveStagedProgramsTeamNames(programs, {
    organisations: [
      { id: 'org-1', name: 'Isfahan' },
      { id: 'org-4', name: 'Cordoba' },
    ],
    festivalResults,
    participants: [
      { id: 'pt-3', name: 'Fayas', chest_number: '303', organisation_id: 'org-3', org_name: 'Baghdad' },
    ],
  });

  assert.deepEqual(
    healed[0].entries_json.map((e) => [e.participant_name, e.organisation_id, e.organisation_name]),
    [
      ['Ameen', 'org-1', 'Isfahan'],
      ['Salman', 'org-2', 'Tibreez'],
      ['Fayas', 'org-3', 'Baghdad'],
    ],
  );
  assert.equal(healed[1].entries_json[0].organisation_name, 'Cordoba');
  assert.equal(healed[1].entries_json[0].participant_name, 'Cordoba');
  assert.equal(auditStagedProgram(healed[0]).some((i) => i.code === 'MISSING_UNIT'), false);
});

test('computeProjectedTeamStandings, computePublishedTeamStandings, and computeActiveTally resolve placeholder names using allFestivalTeams', () => {
  const allFestivalTeams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Tibreez' },
    { id: 'org-3', name: 'Baghdad' },
  ];

  const activeProg = makeProgram({
    id: 'p-unassigned-active',
    workflow_stage: 'active_tally',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Sinan', organisation_id: 'org-2', organisation_name: 'Unassigned', grade: 'A+', points: 25 },
      { id: 'e2', rank: 2, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Unassigned', grade: 'A', points: 11 },
    ],
  });

  const projected = computeProjectedTeamStandings([], [activeProg], allFestivalTeams);
  assert.equal(projected.rows.some((r) => r.organisation_name.toLowerCase().includes('unassigned')), false);
  assert.deepEqual(
    projected.rows.map((r) => [r.projected_rank, r.organisation_name, r.projected_points]),
    [
      [1, 'Tibreez', 25],
      [2, 'Isfahan', 11],
      [3, 'Baghdad', 0],
    ],
  );

  const active = computeActiveTally([activeProg], allFestivalTeams);
  assert.deepEqual(
    active.unitStandings.map((u) => [u.organisation_name, u.total_points]),
    [
      ['Tibreez', 25],
      ['Isfahan', 11],
    ],
  );

  const publishedProg = makeProgram({
    id: 'p-unassigned-pub',
    workflow_stage: 'published',
    entries_json: [
      { id: 'ep1', rank: 1, participant_name: 'Sinan', organisation_id: 'org-2', organisation_name: 'Unassigned', grade: 'A+', points: 25 },
    ],
  });
  const pubStandings = computePublishedTeamStandings([], [publishedProg], allFestivalTeams);
  assert.equal(pubStandings.some((r) => r.organisation_name.toLowerCase().includes('unassigned')), false);
  assert.deepEqual(
    pubStandings.map((r) => [r.rank, r.organisation_name, r.total_points]),
    [
      [1, 'Tibreez', 25],
      [2, 'Baghdad', 0],
      [2, 'Isfahan', 0],
    ],
  );
});

test('getMilestonePresets returns increments of 5 starting with 5, 10, 15 and scaling dynamically', () => {
  assert.deepEqual(getMilestonePresets(0), [5, 10, 15]);
  assert.deepEqual(getMilestonePresets(5), [5, 10, 15]);
  assert.deepEqual(getMilestonePresets(15), [5, 10, 15]);
  assert.deepEqual(getMilestonePresets(18), [5, 10, 15, 20]);
  assert.deepEqual(getMilestonePresets(26), [5, 10, 15, 20, 25, 30]);
});

test('getOrderedTalliedAndPublishedPrograms orders published chronologically then active tally by tally_order', () => {
  const waiting = makeProgram({ id: 'wait', workflow_stage: 'vault', item_name: 'Waiting Item' });
  const pubNew = makeProgram({
    id: 'pub-2',
    workflow_stage: 'published',
    item_name: 'Published Second',
    reconciled_at: '2026-12-20T11:00:00.000Z',
  });
  const pubOld = makeProgram({
    id: 'pub-1',
    workflow_stage: 'published',
    item_name: 'Published First',
    reconciled_at: '2026-12-20T09:00:00.000Z',
  });
  const active2 = makeProgram({
    id: 'act-2',
    workflow_stage: 'active_tally',
    tally_order: 2,
    item_name: 'Active Second',
  });
  const active1 = makeProgram({
    id: 'act-1',
    workflow_stage: 'active_tally',
    tally_order: 1,
    item_name: 'Active First',
  });

  const ordered = getOrderedTalliedAndPublishedPrograms([waiting, active2, pubNew, active1, pubOld]);
  assert.deepEqual(
    ordered.map((p) => p.id),
    ['pub-1', 'pub-2', 'act-1', 'act-2'],
  );
});

test('computeMilestoneStandings slices first X programs, resolves real team names, and includes 0-point teams', () => {
  const allFestivalTeams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Tibreez' },
    { id: 'org-3', name: 'Cordoba' },
    { id: 'org-4', name: 'Baghdad' },
  ];
  const p1 = makeProgram({
    id: 'p1',
    workflow_stage: 'published',
    reconciled_at: '2026-12-20T08:00:00.000Z',
    item_name: 'Program One',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Unassigned', grade: 'A+', points: 10 },
    ],
  });
  const p2 = makeProgram({
    id: 'p2',
    workflow_stage: 'published',
    reconciled_at: '2026-12-20T09:00:00.000Z',
    item_name: 'Program Two',
    entries_json: [
      { id: 'e2', rank: 1, participant_name: 'Sinan', organisation_id: 'org-2', organisation_name: 'Tibreez', grade: 'A+', points: 15 },
    ],
  });
  const p3 = makeProgram({
    id: 'p3',
    workflow_stage: 'active_tally',
    tally_order: 1,
    item_name: 'Program Three',
    entries_json: [
      { id: 'e3', rank: 1, participant_name: 'Faris', organisation_id: 'org-3', organisation_name: 'Cordoba', grade: 'A+', points: 25 },
    ],
  });
  const p4 = makeProgram({
    id: 'p4',
    workflow_stage: 'vault',
    item_name: 'Vault Ignored',
    entries_json: [
      { id: 'e4', rank: 1, participant_name: 'Zayd', organisation_id: 'org-4', organisation_name: 'Baghdad', grade: 'A+', points: 50 },
    ],
  });

  // First 2 programs: Tibreez 15, Isfahan 10, Baghdad 0, Cordoba 0
  const after2 = computeMilestoneStandings([p1, p2, p3, p4], 2, allFestivalTeams);
  assert.equal(after2.included_count, 2);
  assert.equal(after2.total_available_programs, 3);
  assert.equal(after2.total_points, 25);
  assert.equal(after2.label, 'After 2 Programs');
  assert.deepEqual(
    after2.standings.map((s) => [s.rank, s.organisation_name, s.total_points]),
    [
      [1, 'Tibreez', 15],
      [2, 'Isfahan', 10],
      [3, 'Baghdad', 0],
      [3, 'Cordoba', 0],
    ],
  );
  assert.equal(after2.standings.some((s) => s.organisation_name.toLowerCase().includes('unassigned')), false);

  // Custom X=3 pulls in active_tally Program Three (Cordoba jumps to #1 with 25)
  const after3 = computeMilestoneStandings([p1, p2, p3, p4], 3, allFestivalTeams);
  assert.equal(after3.included_count, 3);
  assert.equal(after3.standings[0].organisation_name, 'Cordoba');
  assert.equal(after3.standings[0].total_points, 25);
  assert.equal(after3.standings[0].contributions.length, 1);

  // Requesting more than available reports "(3 available)"
  const after5 = computeMilestoneStandings([p1, p2, p3, p4], 5, allFestivalTeams);
  assert.equal(after5.included_count, 3);
  assert.equal(after5.label, 'After 5 Programs (3 available)');
});

test('buildMilestoneCsv separates grand_total from detailed and neutralizes formula injection', () => {
  const prog = makeProgram({
    id: 'm1',
    workflow_stage: 'published',
    reconciled_at: '2026-12-20T09:00:00.000Z',
    item_code: 'SJ-05',
    item_name: 'Speech',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: '=EVIL()', organisation_id: 'org-1', organisation_name: 'Isfahan', grade: 'A+', points: 11 },
    ],
  });
  const report = computeMilestoneStandings([prog], 5, [{ id: 'org-1', name: 'Isfahan' }]);

  const grandCsv = buildMilestoneCsv(report, 'grand_total', 'Zhelanie Fest', '2026-12-20T12:00:00.000Z');
  assert.ok(grandCsv.startsWith('\uFEFF'));
  assert.ok(grandCsv.includes('GRAND TOTAL ONLY'));
  assert.ok(grandCsv.includes('1,Isfahan,11,1,1,0,0'));
  assert.equal(grandCsv.includes('INCLUDED PROGRAMS & POINT BREAKDOWN'), false);
  assert.equal(grandCsv.includes('Speech'), false);

  const detailedCsv = buildMilestoneCsv(report, 'detailed', 'Zhelanie Fest', '2026-12-20T12:00:00.000Z');
  assert.ok(detailedCsv.startsWith('\uFEFF'));
  assert.ok(detailedCsv.includes('DETAILED PRINTOUT'));
  assert.ok(detailedCsv.includes('INCLUDED PROGRAMS & POINT BREAKDOWN'));
  assert.ok(detailedCsv.includes('Speech'));
  assert.ok(detailedCsv.includes("'=EVIL()"));
});

test('buildMilestonePrintHtml renders grand_total vs detailed formats and escapes XSS payloads', () => {
  const prog = makeProgram({
    id: 'h1',
    workflow_stage: 'published',
    reconciled_at: '2026-12-20T09:00:00.000Z',
    item_code: 'JR-09',
    item_name: 'Quiz <img src=x onerror=alert(1)>',
    entries_json: [
      {
        id: 'e1',
        rank: 1,
        participant_name: '<script>alert(1)</script>',
        organisation_id: 'org-1',
        organisation_name: 'Isfahan & Co',
        grade: 'A+',
        points: 11,
      },
    ],
  });
  const report = computeMilestoneStandings([prog], 5);

  const grandHtml = buildMilestonePrintHtml(report, 'grand_total', 'Fest 2026', '2026-12-20T12:00:00.000Z');
  assert.ok(grandHtml.includes('Grand Total Standings'));
  assert.ok(grandHtml.includes('Isfahan &amp; Co'));
  assert.equal(grandHtml.includes('Included Programs &amp; Point Breakdown'), false);

  const detailedHtml = buildMilestonePrintHtml(report, 'detailed', 'Fest 2026', '2026-12-20T12:00:00.000Z');
  assert.ok(detailedHtml.includes('Detailed Milestone Report'));
  assert.ok(detailedHtml.includes('Included Programs &amp; Point Breakdown (1)'));
  assert.ok(detailedHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(detailedHtml.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.equal(detailedHtml.includes('<script>alert(1)</script>'), false);
});

test('normalizeWorkflowStage and predicates map both canonical and legacy stages consistently', () => {
  assert.equal(normalizeWorkflowStage('waiting_list'), 'waiting_list');
  assert.equal(normalizeWorkflowStage('vault'), 'waiting_list');
  assert.equal(normalizeWorkflowStage('tally_staging'), 'tally_staging');
  assert.equal(normalizeWorkflowStage('active_tally'), 'tally_staging');
  assert.equal(normalizeWorkflowStage('published'), 'published');

  assert.equal(isWaitingStage('waiting_list'), true);
  assert.equal(isWaitingStage('vault'), true);
  assert.equal(isStagingStage('tally_staging'), true);
  assert.equal(isStagingStage('active_tally'), true);
  assert.equal(isPublishedStage('published'), true);
  assert.equal(isStagingStage('waiting_list'), false);
});

test('selectProgramRangeIds slices 1-based inclusive ranges safely including reversed and out-of-bounds inputs', () => {
  const progs = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => makeProgram({ id, workflow_stage: 'waiting_list' }));
  assert.deepEqual(selectProgramRangeIds(progs, 1, 3), ['a', 'b', 'c']);
  assert.deepEqual(selectProgramRangeIds(progs, 4, 2), ['b', 'c', 'd']);
  assert.deepEqual(selectProgramRangeIds(progs, 5, 20), ['e', 'f']);
  assert.deepEqual(selectProgramRangeIds([], 1, 5), []);
});

test('moving programs between waiting_list and tally_staging calculates and deducts points with zero drift', () => {
  const baseline: PublicBaselineTeam[] = [
    { organisation_id: 'org-1', organisation_name: 'Isfahan', total_points: 20 },
    { organisation_id: 'org-2', organisation_name: 'Cordoba', total_points: 18 },
  ];
  const p1 = makeProgram({
    id: 'p1',
    workflow_stage: 'waiting_list',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'A', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 11 },
      { id: 'e2', rank: 2, participant_name: 'B', organisation_id: 'org-1', organisation_name: 'Isfahan', grade: 'A', points: 7 },
    ],
  });
  const p2 = makeProgram({
    id: 'p2',
    workflow_stage: 'waiting_list',
    entries_json: [
      { id: 'e3', rank: 1, participant_name: 'C', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 10 },
    ],
  });

  // Step 1: waiting_list items do NOT affect totals
  const initial = computeProjectedTeamStandings(baseline, [p1, p2]);
  assert.equal(initial.rows[0].organisation_name, 'Isfahan');
  assert.equal(initial.rows[0].projected_points, 20);
  assert.equal(initial.rows[1].organisation_name, 'Cordoba');
  assert.equal(initial.rows[1].projected_points, 18);

  // Step 2: move both to tally_staging -> Cordoba overtakes Isfahan (18+21=39 vs 20+7=27)
  const staged = computeProjectedTeamStandings(baseline, [
    { ...p1, workflow_stage: 'tally_staging' },
    { ...p2, workflow_stage: 'tally_staging' },
  ]);
  assert.equal(staged.rows[0].organisation_name, 'Cordoba');
  assert.equal(staged.rows[0].projected_points, 39);
  assert.equal(staged.rows[1].organisation_name, 'Isfahan');
  assert.equal(staged.rows[1].projected_points, 27);

  // Step 3: rollback p2 to waiting_list -> Cordoba immediately drops to 29 (zero drift)
  const afterRollback = computeProjectedTeamStandings(baseline, [
    { ...p1, workflow_stage: 'tally_staging' },
    { ...p2, workflow_stage: 'waiting_list' },
  ]);
  assert.equal(afterRollback.rows[0].organisation_name, 'Cordoba');
  assert.equal(afterRollback.rows[0].projected_points, 29);
  assert.equal(afterRollback.rows[1].organisation_name, 'Isfahan');
  assert.equal(afterRollback.rows[1].projected_points, 27);

  // Rollback p1 as well -> exact original baseline totals restored
  const allBack = computeProjectedTeamStandings(baseline, [p1, p2]);
  assert.equal(allBack.rows[0].organisation_name, 'Isfahan');
  assert.equal(allBack.rows[0].projected_points, 20);
  assert.equal(allBack.rows[1].organisation_name, 'Cordoba');
  assert.equal(allBack.rows[1].projected_points, 18);
});

test('mergeDbTallyTeamStandings uses authoritative SQL SUM points while preserving local contribution details', () => {
  const baseline: PublicBaselineTeam[] = [
    { organisation_id: 'org-1', organisation_name: 'Isfahan', total_points: 20 },
    { organisation_id: 'org-2', organisation_name: 'Cordoba', total_points: 18 },
  ];
  const p1 = makeProgram({
    id: 'p1',
    workflow_stage: 'tally_staging',
    item_name: 'Elocution',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Nafih', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 11 },
    ],
  });
  const local = computeProjectedTeamStandings(baseline, [p1]);
  const dbRows: DbTallyTeamStandingRow[] = [
    {
      rank: 1,
      organisation_id: 'org-2',
      organisation_name: 'Cordoba',
      published_points: 18,
      staging_points: 11,
      total_points: 29,
      published_program_count: 2,
      staging_program_count: 1,
      first_count: 2,
      second_count: 0,
      third_count: 0,
    },
    {
      rank: 2,
      organisation_id: 'org-1',
      organisation_name: 'Isfahan',
      published_points: 20,
      staging_points: 0,
      total_points: 20,
      published_program_count: 2,
      staging_program_count: 0,
      first_count: 1,
      second_count: 1,
      third_count: 0,
    },
  ];

  const merged = mergeDbTallyTeamStandings(dbRows, local);
  assert.equal(merged.rows[0].organisation_name, 'Cordoba');
  assert.equal(merged.rows[0].projected_points, 29);
  assert.equal(merged.rows[0].current_points, 18);
  assert.equal(merged.rows[0].added_points, 11);
  assert.equal(merged.rows[0].rank_delta, 1);
  assert.equal(merged.rows[0].contributions.length, 1);
  assert.equal(merged.leader_changed, true);
  assert.equal(merged.rows[1].organisation_name, 'Isfahan');
  assert.equal(merged.rows[1].projected_points, 20);
});

test('computeProgramTeamScoreSummary aggregates per-program team points highest to lowest and excludes Unassigned', () => {
  const allFestivalTeams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Cordoba' },
  ];
  const prog = makeProgram({
    id: 'p-prog-summary',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Nafih', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 15 },
      { id: 'e2', rank: 2, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Unassigned', grade: 'A', points: 10 },
      { id: 'e3', rank: 3, participant_name: 'Salman', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'B', points: 5 },
      { id: 'e4', rank: 3, participant_name: 'Guest', organisation_id: null, organisation_name: 'Unassigned', grade: 'C', points: 4 },
    ],
  });

  const summary = computeProgramTeamScoreSummary(prog, allFestivalTeams);
  assert.deepEqual(
    summary.map((s) => [s.organisation_name, s.points]),
    [
      ['Cordoba', 20],
      ['Isfahan', 10],
    ],
  );
  assert.equal(summary.some((s) => s.organisation_name.toLowerCase().includes('unassigned')), false);
});

test('computeStageTeamTotals computes ranked totals per stage and rearranges order as programs move', () => {
  const allFestivalTeams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Cordoba' },
    { id: 'org-3', name: 'Baghdad' },
  ];

  const p1 = makeProgram({
    id: 'p1',
    workflow_stage: 'waiting_list',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Isfahan', grade: 'A+', points: 12 },
    ],
  });
  const p2 = makeProgram({
    id: 'p2',
    workflow_stage: 'tally_staging',
    entries_json: [
      { id: 'e2', rank: 1, participant_name: 'Nafih', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 18 },
      { id: 'e3', rank: 2, participant_name: 'Guest', organisation_id: null, organisation_name: 'Unassigned', grade: 'A', points: 9 },
    ],
  });
  const p3 = makeProgram({
    id: 'p3',
    workflow_stage: 'published',
    entries_json: [
      { id: 'e4', rank: 1, participant_name: 'Fayas', organisation_id: 'org-3', organisation_name: 'Baghdad', grade: 'A+', points: 30 },
    ],
  });

  const waitingBefore = computeStageTeamTotals([p1, p2, p3], 'waiting_list', allFestivalTeams);
  assert.deepEqual(
    waitingBefore.map((r) => [r.rank, r.organisation_name, r.points]),
    [
      [1, 'Isfahan', 12],
      [2, 'Baghdad', 0],
      [2, 'Cordoba', 0],
    ],
  );

  const stagingBefore = computeStageTeamTotals([p1, p2, p3], 'tally_staging', allFestivalTeams);
  assert.deepEqual(
    stagingBefore.map((r) => [r.rank, r.organisation_name, r.points]),
    [
      [1, 'Cordoba', 18],
      [2, 'Baghdad', 0],
      [2, 'Isfahan', 0],
    ],
  );
  assert.equal(stagingBefore.some((r) => r.organisation_name.toLowerCase().includes('unassigned')), false);

  // Move p1 to tally_staging -> Cordoba (18) #1, Isfahan (12) #2, Baghdad (0) #3
  const p1Staged = { ...p1, workflow_stage: 'tally_staging' as const };
  const stagingAfter = computeStageTeamTotals([p1Staged, p2, p3], 'tally_staging', allFestivalTeams);
  assert.deepEqual(
    stagingAfter.map((r) => [r.rank, r.organisation_name, r.points]),
    [
      [1, 'Cordoba', 18],
      [2, 'Isfahan', 12],
      [3, 'Baghdad', 0],
    ],
  );

  const publishedTotals = computeStageTeamTotals([p1Staged, p2, p3], 'published', allFestivalTeams);
  assert.deepEqual(
    publishedTotals.map((r) => [r.rank, r.organisation_name, r.points]),
    [
      [1, 'Baghdad', 30],
      [2, 'Cordoba', 0],
      [2, 'Isfahan', 0],
    ],
  );
});

test('unresolved Unassigned entries never create Unassigned rows across standings, milestones, CSV, or DB merge', () => {
  const prog = makeProgram({
    id: 'p-unresolved',
    workflow_stage: 'tally_staging',
    entries_json: [
      { id: 'u1', rank: 1, participant_name: 'Solo', organisation_id: null, organisation_name: 'Unassigned', grade: 'A+', points: 25 },
      { id: 'r1', rank: 2, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Isfahan', grade: 'A', points: 10 },
    ],
  });

  const active = computeActiveTally([prog]);
  assert.deepEqual(
    active.unitStandings.map((u) => [u.organisation_name, u.total_points]),
    [['Isfahan', 10]],
  );

  const projected = computeProjectedTeamStandings([], [prog]);
  assert.deepEqual(
    projected.rows.map((r) => [r.organisation_name, r.projected_points]),
    [['Isfahan', 10]],
  );

  const milestone = computeMilestoneStandings([prog], 5);
  assert.deepEqual(
    milestone.standings.map((s) => [s.organisation_name, s.total_points]),
    [['Isfahan', 10]],
  );

  const merged = mergeDbTallyTeamStandings(
    [
      {
        rank: 1,
        organisation_id: null,
        organisation_name: 'Unassigned',
        published_points: 0,
        staging_points: 25,
        total_points: 25,
        published_program_count: 0,
        staging_program_count: 1,
        first_count: 1,
        second_count: 0,
        third_count: 0,
      },
      {
        rank: 2,
        organisation_id: 'org-1',
        organisation_name: 'Isfahan',
        published_points: 0,
        staging_points: 10,
        total_points: 10,
        published_program_count: 0,
        staging_program_count: 1,
        first_count: 0,
        second_count: 1,
        third_count: 0,
      },
    ],
    projected,
  );
  assert.deepEqual(
    merged.rows.map((r) => [r.organisation_name, r.projected_points]),
    [['Isfahan', 10]],
  );

  const pubProg = { ...prog, workflow_stage: 'published' as const };
  const pubStandings = computePublishedTeamStandings([], [pubProg]);
  const csv = buildPublishedTalliedResultsCsv({
    publishedPrograms: [pubProg],
    teamStandings: pubStandings,
  });
  assert.equal(csv.toLowerCase().includes('unassigned'), false);
});

test('computeLiveScoreboardStandings dynamically sums published + tally_staging, auto-sorts on stage/unstage/publish, and excludes null/empty/Unassigned', () => {
  const teams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Cordoba' },
    { id: 'org-3', name: 'Baghdad' },
    { id: 'org-bad', name: 'Unassigned' },
    { id: 'org-empty', name: '   ' },
  ];

  const publishedProg = makeProgram({
    id: 'p-pub',
    item_id: 'item-pub',
    workflow_stage: 'published',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Isfahan', grade: 'A+', points: 20 },
      { id: 'e2', rank: 2, participant_name: 'Nafih', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A', points: 15 },
      { id: 'e-null', rank: 3, participant_name: 'Ghost', organisation_id: null, organisation_name: '', grade: 'B', points: 50 },
    ],
  });

  const waitingProg = makeProgram({
    id: 'p-wait',
    item_id: 'item-wait',
    workflow_stage: 'waiting_list',
    entries_json: [
      { id: 'e3', rank: 1, participant_name: 'Salman', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 12 },
      { id: 'e4', rank: 2, participant_name: 'Guest', organisation_id: null, organisation_name: 'Unassigned', grade: 'A', points: 99 },
    ],
  });

  // 1. Initial: only publishedProg counted; waitingProg ignored; Unassigned/empty excluded
  const step1 = computeLiveScoreboardStandings([publishedProg, waitingProg], teams);
  assert.deepEqual(
    step1.rows.map((r) => [r.projected_rank, r.organisation_name, r.current_points, r.added_points, r.projected_points]),
    [
      [1, 'Isfahan', 20, 0, 20],
      [2, 'Cordoba', 15, 0, 15],
      [3, 'Baghdad', 0, 0, 0],
    ],
  );
  assert.equal(step1.rows.some((r) => isPlaceholderTeamName(r.organisation_name)), false);

  // 2. Stage waitingProg -> Cordoba becomes 15 + 12 = 27 and immediately overtakes Isfahan (20)
  const step2 = computeLiveScoreboardStandings(
    [publishedProg, { ...waitingProg, workflow_stage: 'tally_staging' }],
    teams,
  );
  assert.equal(step2.leader_changed, true);
  assert.deepEqual(
    step2.rows.map((r) => [r.projected_rank, r.organisation_name, r.current_points, r.added_points, r.projected_points]),
    [
      [1, 'Cordoba', 15, 12, 27],
      [2, 'Isfahan', 20, 0, 20],
      [3, 'Baghdad', 0, 0, 0],
    ],
  );

  // 3. Unstage back to waiting_list -> Cordoba drops back to 15 and Isfahan returns to #1
  const step3 = computeLiveScoreboardStandings([publishedProg, waitingProg], teams);
  assert.deepEqual(
    step3.rows.map((r) => [r.projected_rank, r.organisation_name, r.projected_points]),
    [
      [1, 'Isfahan', 20],
      [2, 'Cordoba', 15],
      [3, 'Baghdad', 0],
    ],
  );

  // 4. Atomic Publish Scoreboard (tally_staging -> published) -> points move cleanly from staged to published with exact totals
  const step4 = computeLiveScoreboardStandings(
    [publishedProg, { ...waitingProg, workflow_stage: 'published' }],
    teams,
  );
  assert.equal(step4.programs_in_tally, 0);
  assert.equal(step4.total_added_points, 0);
  assert.deepEqual(
    step4.rows.map((r) => [r.projected_rank, r.organisation_name, r.current_points, r.added_points, r.projected_points]),
    [
      [1, 'Cordoba', 27, 0, 27],
      [2, 'Isfahan', 20, 0, 20],
      [3, 'Baghdad', 0, 0, 0],
    ],
  );
});

test('computeLiveScoreboardStandings respects activeStagedIds so unstaged tally programs wait until toggled Staged', () => {
  const teams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Cordoba' },
  ];
  const pub = makeProgram({
    id: 'p-pub',
    item_id: 'i-pub',
    workflow_stage: 'published',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Isfahan', grade: 'A+', points: 10 },
    ],
  });
  const inTallyUnstaged = makeProgram({
    id: 'p-tally-1',
    item_id: 'i-t1',
    workflow_stage: 'tally_staging',
    entries_json: [
      { id: 'e2', rank: 1, participant_name: 'Nafih', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 25 },
    ],
  });

  // Moved to Tallying workspace, NOT toggled Staged yet -> points NOT counted
  const beforeToggle = computeLiveScoreboardStandings([pub, inTallyUnstaged], teams, [], new Set());
  assert.deepEqual(
    beforeToggle.rows.map((r) => [r.projected_rank, r.organisation_name, r.projected_points]),
    [
      [1, 'Isfahan', 10],
      [2, 'Cordoba', 0],
    ],
  );

  // Toggled Stage -> Staged -> Cordoba climbs to #1 immediately
  const afterToggle = computeLiveScoreboardStandings(
    [pub, inTallyUnstaged],
    teams,
    [],
    new Set(['p-tally-1']),
  );
  assert.deepEqual(
    afterToggle.rows.map((r) => [r.projected_rank, r.organisation_name, r.projected_points]),
    [
      [1, 'Cordoba', 25],
      [2, 'Isfahan', 10],
    ],
  );
});

test('computePublishedBatchSnapshots builds cumulative After N headings with finalized scoreboards and included batch programs', () => {
  const teams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Cordoba' },
    { id: 'org-3', name: 'Baghdad' },
  ];

  // Batch 1: 2 programs published at 10:00:00Z
  const b1p1 = makeProgram({
    id: 'b1-p1',
    item_name: 'Arabic Speech',
    workflow_stage: 'published',
    reconciled_at: '2026-12-20T10:00:00.000Z',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Isfahan', grade: 'A+', points: 15 },
    ],
  });
  const b1p2 = makeProgram({
    id: 'b1-p2',
    item_name: 'Essay Writing',
    workflow_stage: 'published',
    reconciled_at: '2026-12-20T10:00:00.000Z',
    entries_json: [
      { id: 'e2', rank: 1, participant_name: 'Nafih', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 10 },
    ],
  });

  // Batch 2: 1 program published at 10:15:00Z (Cordoba overtakes Isfahan!)
  const b2p1 = makeProgram({
    id: 'b2-p1',
    item_name: 'Group Song',
    workflow_stage: 'published',
    reconciled_at: '2026-12-20T10:15:00.000Z',
    entries_json: [
      { id: 'e3', rank: 1, participant_name: 'Cordoba Choir', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 20 },
    ],
  });

  const snapshots = computePublishedBatchSnapshots([b1p1, b1p2, b2p1], teams);
  assert.equal(snapshots.length, 2);

  // Newest first: "After 3 Programs" (Program 3)
  assert.equal(snapshots[0].heading, 'After 3 Programs');
  assert.equal(snapshots[0].cumulative_program_count, 3);
  assert.equal(snapshots[0].batch_program_count, 1);
  assert.equal(snapshots[0].range_start, 3);
  assert.equal(snapshots[0].range_end, 3);
  assert.equal(snapshots[0].range_label, 'Program 3');
  assert.deepEqual(
    snapshots[0].included_programs.map((p) => p.item_name),
    ['Group Song'],
  );
  assert.deepEqual(
    snapshots[0].scoreboard.map((r) => [r.rank, r.organisation_name, r.total_points, r.batch_points_added]),
    [
      [1, 'Cordoba', 30, 20],
      [2, 'Isfahan', 15, 0],
      [3, 'Baghdad', 0, 0],
    ],
  );

  // Earlier snapshot: "After 2 Programs" (Programs 1–2)
  assert.equal(snapshots[1].heading, 'After 2 Programs');
  assert.equal(snapshots[1].cumulative_program_count, 2);
  assert.equal(snapshots[1].batch_program_count, 2);
  assert.equal(snapshots[1].range_start, 1);
  assert.equal(snapshots[1].range_end, 2);
  assert.equal(snapshots[1].range_label, 'Programs 1–2');
  assert.deepEqual(
    snapshots[1].included_programs.map((p) => p.item_name),
    ['Arabic Speech', 'Essay Writing'],
  );
  assert.deepEqual(
    snapshots[1].scoreboard.map((r) => [r.rank, r.organisation_name, r.total_points]),
    [
      [1, 'Isfahan', 15],
      [2, 'Cordoba', 10],
      [3, 'Baghdad', 0],
    ],
  );
});

test('buildPublishedSnapshotCsv, Excel rows, and Print HTML support default batch scope and manual selection override safely', async () => {
  const {
    buildPublishedSnapshotCsv,
    buildPublishedSnapshotExcelRows,
    buildPublishedSnapshotPrintHtml,
  } = await import('../resultTallyEngine');
  const teams = [
    { id: 'org-1', name: 'Isfahan' },
    { id: 'org-2', name: 'Cordoba' },
  ];
  const prog1 = makeProgram({
    id: 'pub-snap-1',
    item_code: 'AR-12',
    item_name: 'Arabic Speech',
    workflow_stage: 'published',
    reconciled_at: '2026-12-20T10:00:00.000Z',
    entries_json: [
      { id: 'e1', rank: 1, participant_name: '=HACK()', organisation_id: 'org-2', organisation_name: 'Cordoba', grade: 'A+', points: 18 },
      { id: 'e2', rank: 2, participant_name: 'Guest', organisation_id: null, organisation_name: 'Unassigned', grade: 'A', points: 5 },
    ],
  });
  const prog2 = makeProgram({
    id: 'pub-snap-2',
    item_code: 'ES-04',
    item_name: '<script>alert(1)</script>Essay',
    workflow_stage: 'published',
    reconciled_at: '2026-12-20T10:30:00.000Z',
    entries_json: [
      { id: 'e3', rank: 1, participant_name: 'Ameen', organisation_id: 'org-1', organisation_name: 'Isfahan', grade: 'A+', points: 25 },
    ],
  });

  const [latestSnap] = computePublishedBatchSnapshots([prog1, prog2], teams);
  assert.equal(latestSnap.heading, 'After 2 Programs');
  // Default export includes only batch-2 program (prog2)
  const defaultCsv = buildPublishedSnapshotCsv(latestSnap, 'Fest 2026', '2026-12-20T10:31:00.000Z');
  assert.ok(defaultCsv.startsWith('\uFEFF'));
  assert.ok(defaultCsv.includes('PUBLISHED SCOREBOARD SNAPSHOT - AFTER 2 PROGRAMS'));
  assert.ok(defaultCsv.includes('ES-04'));
  assert.equal(defaultCsv.includes('AR-12'), false);

  // Manual selection override includes both prog1 and prog2
  const customCsv = buildPublishedSnapshotCsv(latestSnap, 'Fest 2026', '2026-12-20T10:31:00.000Z', [prog1, prog2]);
  assert.ok(customCsv.includes('AR-12,Arabic Speech'));
  assert.ok(customCsv.includes("'=HACK()"));
  assert.equal(customCsv.toLowerCase().includes('unassigned'), false);

  // Excel workbook rows neutralize formula injection
  const excel = buildPublishedSnapshotExcelRows(latestSnap, 'Fest 2026', '2026-12-20T10:31:00.000Z', [prog1]);
  assert.equal(excel.scoreboardRows[0][1], 'After 2 Programs');
  assert.equal(excel.programsRows[1][4], "'=HACK()");

  // Print HTML escapes script tags safely
  const html = buildPublishedSnapshotPrintHtml(latestSnap, 'Fest 2026', '2026-12-20T10:31:00.000Z', [prog2]);
  assert.ok(html.includes('After 2 Programs'));
  assert.equal(html.includes('<script>'), false);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;Essay'));
});




