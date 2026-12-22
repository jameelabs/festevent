import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRpcFilterParam,
  normalizeCategoryAlias,
  isGeneralCategoryCode,
  categoriesMatch,
  selectEligibleTeamOrganisations,
  normalizeTeamLeaderAssignmentRow,
  normalizeStageManagementContext,
  normalizePublicUnitProfilePayload,
  parseCategoryCodes,
  gendersMatch,
  buildProgramPageFromRows,
  mergeProgramPageOptions,
  hydrateProgramParticipants,
  programCategoryMatchesFilter,
  isPointsConfigSelectableItem,
  buildAdminTeamProgramProgressRows,
  computeAdminTeamProgressSummary,
} from './dataVisibility';
import { matchesCompetitionCategory } from './groupParticipation';

test('normalizeRpcFilterParam strips sentinel UI labels and empty strings', () => {
  assert.equal(normalizeRpcFilterParam(null), null);
  assert.equal(normalizeRpcFilterParam(undefined), null);
  assert.equal(normalizeRpcFilterParam(''), null);
  assert.equal(normalizeRpcFilterParam('   '), null);
  assert.equal(normalizeRpcFilterParam('all'), null);
  assert.equal(normalizeRpcFilterParam('ALL'), null);
  assert.equal(normalizeRpcFilterParam('All categories'), null);
  assert.equal(normalizeRpcFilterParam('All types'), null);
  assert.equal(normalizeRpcFilterParam('All stages'), null);
  assert.equal(normalizeRpcFilterParam('All statuses'), null);
  assert.equal(normalizeRpcFilterParam('any'), null);
  assert.equal(normalizeRpcFilterParam('none'), null);

  assert.equal(normalizeRpcFilterParam('JR'), 'JR');
  assert.equal(normalizeRpcFilterParam('  stage  '), 'stage');
  assert.equal(normalizeRpcFilterParam('individual'), 'individual');
});

test('normalizeCategoryAlias and categoriesMatch handle abbreviated and full category codes including JUN/SEN', () => {
  assert.equal(normalizeCategoryAlias('jr'), 'JUNIOR');
  assert.equal(normalizeCategoryAlias('jun'), 'JUNIOR');
  assert.equal(normalizeCategoryAlias('Junior'), 'JUNIOR');
  assert.equal(normalizeCategoryAlias('sr'), 'SENIOR');
  assert.equal(normalizeCategoryAlias('sen'), 'SENIOR');
  assert.equal(normalizeCategoryAlias('sub-junior'), 'SUB_JUNIOR');
  assert.equal(normalizeCategoryAlias('SBJ'), 'SUB_JUNIOR');
  assert.equal(normalizeCategoryAlias('General Single'), 'GEN');

  assert.equal(isGeneralCategoryCode('GEN'), true);
  assert.equal(isGeneralCategoryCode('general_group'), true);
  assert.equal(isGeneralCategoryCode('JR'), false);

  assert.equal(categoriesMatch('JUN', 'JUNIOR'), true);
  assert.equal(categoriesMatch('JUNIOR', 'JUN'), true);
  assert.equal(categoriesMatch('SEN', 'SR'), true);
  assert.equal(categoriesMatch('JR', 'JUNIOR'), true);
  assert.equal(categoriesMatch('JUNIOR', 'JR'), true);
  assert.equal(categoriesMatch('SUB', 'SUB_JUNIOR'), true);
  assert.equal(categoriesMatch('SR', 'GEN'), true);
  assert.equal(categoriesMatch('SR', 'JR'), false);
  assert.equal(categoriesMatch('', 'JR'), false);
  assert.equal(categoriesMatch('', 'GEN'), true);
});

test('parseCategoryCodes handles arrays, JSON strings, and comma-separated values', () => {
  assert.deepEqual(parseCategoryCodes(['JUN', 'SEN']), ['JUN', 'SEN']);
  assert.deepEqual(parseCategoryCodes('["JUN","SEN"]'), ['JUN', 'SEN']);
  assert.deepEqual(parseCategoryCodes('JUN, SEN; GEN'), ['JUN', 'SEN', 'GEN']);
  assert.deepEqual(parseCategoryCodes(''), []);
  assert.deepEqual(parseCategoryCodes(null), []);
});

test('gendersMatch bridges boys/girls and male/female values cleanly', () => {
  assert.equal(gendersMatch('boys', 'male'), true);
  assert.equal(gendersMatch('male', 'boys'), true);
  assert.equal(gendersMatch('girls', 'female'), true);
  assert.equal(gendersMatch('female', 'girls'), true);
  assert.equal(gendersMatch('boys', 'female'), false);
  assert.equal(gendersMatch('all', 'female'), true);
  assert.equal(gendersMatch('', 'male'), true);
  assert.equal(gendersMatch('male', ''), true);
});

test('buildProgramPageFromRows lists all uploaded individual and group competitions when section and filters are All', () => {
  const uploadedItems = [
    {
      id: 'item-1',
      item_code: 'IT-001',
      item_name_en: 'Elocution',
      category_codes: '["JUN","SEN"]',
      participation_type: 'individual',
      item_type: 'stage',
      is_active: 1,
    },
    {
      id: 'item-2',
      item_code: 'IT-002',
      item_name_en: 'Quiz Bowl',
      category_codes: '["GEN"]',
      participation_type: 'group',
      item_type: 'offstage',
      is_active: 1,
      group_min_members: 2,
      group_max_members: 3,
    },
    {
      id: 'item-3',
      item_code: 'IT-003',
      item_name_en: 'Inactive Draft',
      category_codes: '["JUN"]',
      participation_type: 'individual',
      item_type: 'stage',
      is_active: 0,
    },
  ];

  const allPage = buildProgramPageFromRows({
    items: uploadedItems,
    registrations: [{ id: 'reg-1', item_id: 'item-1', participant_id: 'p-1', participant_category_code: 'JUN', status: 'approved' }],
    section: 'all',
    search: '',
    type: 'All types',
    stage: 'All stages',
    status: 'All statuses',
    category: 'All categories',
    page: 1,
  });

  // 2 cards for Elocution (JUN, SEN) + 1 card for Quiz Bowl (GEN); inactive item excluded
  assert.equal(allPage.total, 3);
  assert.equal(allPage.section_total, 3);
  assert.equal(allPage.cards.length, 3);
  assert.deepEqual(allPage.options.type, ['Group', 'Individual']);
  assert.deepEqual(allPage.options.stage, ['Off-stage', 'Stage']);
  assert.deepEqual(allPage.options.category, ['GEN', 'JUN', 'SEN']);
  assert.equal(allPage.cards[0].assigned_count, 1);

  const indPage = buildProgramPageFromRows({
    items: uploadedItems,
    section: 'individual',
    search: '',
    type: 'All types',
    stage: 'All stages',
    status: 'All statuses',
    category: 'All categories',
    page: 1,
  });
  assert.equal(indPage.total, 2);

  const stageFiltered = buildProgramPageFromRows({
    items: uploadedItems,
    section: 'all',
    search: '',
    type: 'All types',
    stage: 'Off-stage',
    status: 'All statuses',
    category: 'All categories',
    page: 1,
  });
  assert.equal(stageFiltered.total, 1);
  assert.equal(stageFiltered.cards[0].item.item_code, 'IT-002');

  const mergedOpts = mergeProgramPageOptions({
    cards: allPage.cards,
    total: 3,
    section_total: 3,
    completed: 0,
    options: { type: [], stage: [], category: [] },
  });
  assert.deepEqual(mergedOpts.options.category, ['GEN', 'JUN', 'SEN']);
  assert.deepEqual(mergedOpts.options.stage, ['Off-stage', 'Stage']);
});

test('hydrateProgramParticipants retains bulk-imported participants without organisation_id and hydrates organisations', () => {
  const hydrated = hydrateProgramParticipants(
    [],
    [
      { id: 'p-1', name: 'Aisha', category_code: 'JUN', organisation_id: null, org_name: 'Emerald House', status: 'approved', is_terminated: 0 },
      { id: 'p-2', name: 'Bilal', category_code: 'SEN', organisation_id: 'org-1', status: 'approved', is_terminated: 0 },
      { id: 'p-3', name: 'Terminated', category_code: 'JUN', organisation_id: 'org-1', status: 'approved', is_terminated: 1 },
    ],
    [{ id: 'org-1', name: 'Sapphire Team', org_type: 'unit' }],
  );

  assert.equal(hydrated.length, 2);
  assert.equal((hydrated[0].organisations as any)?.name, 'Emerald House');
  assert.equal((hydrated[1].organisations as any)?.name, 'Sapphire Team');
});

test('selectEligibleTeamOrganisations includes teams, houses, departments, single-tier orgs, and participant orgs while excluding archived', () => {
  const orgs = [
    { id: 'zone-1', name: 'North Zone', parent_id: null, org_type: 'zone', archived_at: null },
    { id: 'house-1', name: 'Blue House', parent_id: null, org_type: 'house', archived_at: null },
    { id: 'unit-1', name: 'Unit Alpha', parent_id: 'zone-1', org_type: 'unit', archived_at: null },
    { id: 'dept-1', name: 'CS Dept', parent_id: 'zone-1', org_type: 'department', archived_at: null },
    { id: 'archived-1', name: 'Old Team', parent_id: 'zone-1', org_type: 'unit', archived_at: '2025-01-01T00:00:00Z' },
    { id: 'custom-root', name: 'Special Squad', parent_id: null, org_type: 'division', archived_at: null },
  ];

  const selected = selectEligibleTeamOrganisations(orgs, ['custom-root']);
  const ids = selected.map((o) => o.id);
  assert.deepEqual(ids, ['house-1', 'unit-1', 'dept-1', 'custom-root']);

  // Single-tier fallback when no child nodes exist
  const flatOrgs = [
    { id: 'club-a', name: 'Club A', parent_id: null, org_type: 'club', archived_at: null },
    { id: 'club-b', name: 'Club B', parent_id: null, org_type: 'club', archived_at: null },
  ];
  assert.deepEqual(
    selectEligibleTeamOrganisations(flatOrgs).map((o) => o.id),
    ['club-a', 'club-b'],
  );
});

test('normalizeTeamLeaderAssignmentRow supports both legacy Worker aliases and canonical fields', () => {
  const legacy = normalizeTeamLeaderAssignmentRow({
    id: 'assign-1',
    organisation_id: 'org-1',
    organisation_name: 'Emerald House',
    full_name: 'Amina K',
    team_leader_code: 'TL-001',
    username: 'amina@team.festevent',
    status: 'active',
  });
  assert.equal(legacy.assignment_id, 'assign-1');
  assert.equal(legacy.team_name, 'Emerald House');
  assert.equal(legacy.organisation_name, 'Emerald House');
  assert.equal(legacy.leader_name, 'Amina K');
  assert.equal(legacy.leader_code, 'TL-001');
  assert.equal(legacy.leader_email, 'amina@team.festevent');
  assert.equal(legacy.is_active, true);
  assert.equal(legacy.password_state, 'active');

  const canonical = normalizeTeamLeaderAssignmentRow({
    assignment_id: 'assign-2',
    team_name: 'Sapphire Team',
    leader_name: 'Bilal M',
    leader_code: 'TL-002',
    leader_email: 'bilal@team.festevent',
    password_state: 'not_set',
    is_active: false,
    status: 'inactive',
  });
  assert.equal(canonical.id, 'assign-2');
  assert.equal(canonical.team_name, 'Sapphire Team');
  assert.equal(canonical.leader_name, 'Bilal M');
  assert.equal(canonical.password_state, 'not_set');
  assert.equal(canonical.is_active, false);
});

test('normalizeStageManagementContext accepts both single-element arrays and plain objects', () => {
  const fromArray = normalizeStageManagementContext([
    { tenant_id: 't-1', festival_id: 'f-1', festival_name: 'Kalolsavam 2026', festival_level: 'sector' },
  ]);
  assert.deepEqual(fromArray, {
    tenant_id: 't-1',
    festival_id: 'f-1',
    festival_name: 'Kalolsavam 2026',
    festival_level: 'sector',
  });

  const fromObject = normalizeStageManagementContext({
    tenant_id: 't-2',
    festival_id: 'f-2',
    festival_level: 'division',
  });
  assert.deepEqual(fromObject, {
    tenant_id: 't-2',
    festival_id: 'f-2',
    festival_name: 'Division Festival',
    festival_level: 'division',
  });

  assert.equal(normalizeStageManagementContext(null), null);
  assert.equal(normalizeStageManagementContext({ tenant_id: 'only-tenant' }), null);
});

test('normalizePublicUnitProfilePayload hydrates both legacy nested and canonical flat+nested shapes', () => {
  const legacyPayload = {
    organisation: {
      id: 'org-10',
      name: 'Crescent Unit',
      tenant_id: 'tenant-1',
      org_type: 'unit',
      parent_id: 'zone-1',
    },
    participants: [
      { id: 'p-1', name: 'Nadia', chest_number: '101', category_code: 'JR', festival_id: 'fest-1' },
    ],
    results: [
      {
        registration_id: 'reg-1',
        participant_id: 'p-1',
        item_id: 'item-1',
        item_code: 'A01',
        item_name: 'Elocution',
        rank: 1,
        points_awarded: 10,
      },
    ],
    total_points: 10,
  };

  const normalizedLegacy = normalizePublicUnitProfilePayload(legacyPayload);
  assert.ok(normalizedLegacy);
  assert.equal(normalizedLegacy.id, 'org-10');
  assert.equal(normalizedLegacy.name, 'Crescent Unit');
  assert.equal(normalizedLegacy.tenant_id, 'tenant-1');
  assert.equal(normalizedLegacy.festival_id, 'fest-1');
  assert.equal(normalizedLegacy.total_points, 10);
  assert.equal(normalizedLegacy.participants.length, 1);
  assert.equal(normalizedLegacy.participants[0].registrations.length, 1);
  assert.equal(normalizedLegacy.stats.firstPlaces, 1);
  assert.equal(normalizedLegacy.stats.totalPoints, 10);

  const canonicalPayload = {
    id: 'org-20',
    name: 'Beacon House',
    tenant_id: 'tenant-2',
    festival_id: 'fest-2',
    org_type: 'house',
    show_competition_points_grades: false,
    participants: [
      {
        id: 'p-2',
        name: 'Tariq',
        chest_number: '202',
        category_code: 'SR',
        registrations: [
          {
            id: 'reg-2',
            item_id: 'item-2',
            item: { id: 'item-2', item_name_en: 'Quiz', participation_type: 'group' },
            results: [{ rank: 2, points_awarded: 6 }],
          },
        ],
      },
    ],
    results: [],
  };

  const normalizedCanonical = normalizePublicUnitProfilePayload(canonicalPayload);
  assert.ok(normalizedCanonical);
  assert.equal(normalizedCanonical.name, 'Beacon House');
  assert.equal(normalizedCanonical.show_competition_points_grades, false);
  assert.equal(normalizedCanonical.stats.secondPlaces, 1);
  assert.equal(normalizedCanonical.stats.totalPoints, 6);
});

test('programCategoryMatchesFilter isolates General Category strictly and prevents duplication into subcategories', () => {
  // General matches General aliases only
  assert.equal(programCategoryMatchesFilter('GEN', 'GENERAL'), true);
  assert.equal(programCategoryMatchesFilter('GN', 'GEN'), true);
  assert.equal(programCategoryMatchesFilter('GENERAL', 'GEN'), true);
  assert.equal(programCategoryMatchesFilter('General Group', 'GEN'), true);

  // General MUST NOT match subcategories in either direction
  assert.equal(programCategoryMatchesFilter('GEN', 'JUN'), false);
  assert.equal(programCategoryMatchesFilter('GENERAL', 'JR'), false);
  assert.equal(programCategoryMatchesFilter('GN', 'SR'), false);
  assert.equal(programCategoryMatchesFilter('GEN', 'HS'), false);
  assert.equal(programCategoryMatchesFilter('JUN', 'GEN'), false);
  assert.equal(programCategoryMatchesFilter('SR', 'GENERAL'), false);

  // Subcategory aliases match each other strictly
  assert.equal(programCategoryMatchesFilter('JUN', 'JR'), true);
  assert.equal(programCategoryMatchesFilter('JUNIOR', 'JUN'), true);
  assert.equal(programCategoryMatchesFilter('SEN', 'SR'), true);
  assert.equal(programCategoryMatchesFilter('HS', 'HSS'), false);
});

test('buildProgramPageFromRows filters Result Uploaded vs Result Pending and isolates General Category cards', () => {
  const items = [
    {
      id: 'item-gen',
      item_code: 'G01',
      item_name_en: 'General Quiz',
      category_codes: ['GEN'],
      participation_type: 'individual',
      item_type: 'stage',
      is_active: 1,
    },
    {
      id: 'item-jr',
      item_code: 'J01',
      item_name_en: 'Junior Essay',
      category_codes: ['JR'],
      participation_type: 'individual',
      item_type: 'offstage',
      is_active: 1,
    },
    {
      id: 'item-sr',
      item_code: 'S01',
      item_name_en: 'Senior Speech',
      category_codes: ['SR'],
      participation_type: 'individual',
      item_type: 'stage',
      is_active: 1,
    },
  ];
  const results = [
    { id: 'res-1', item_id: 'item-jr', registration_id: 'reg-1', published: 0, result_status: 'waiting_list' },
  ];

  // Filtering by JR must NOT include General Quiz
  const jrOnly = buildProgramPageFromRows({
    items,
    results,
    section: 'all',
    search: '',
    type: 'all',
    stage: 'all',
    status: 'all',
    category: 'JR',
    page: 1,
  });
  assert.deepEqual(jrOnly.cards.map((c) => c.item.id), ['item-jr']);
  assert.equal(jrOnly.cards[0].has_result, true);
  assert.equal(jrOnly.cards[0].result_count, 1);

  // Filtering by GEN includes ONLY General Quiz
  const genOnly = buildProgramPageFromRows({
    items,
    results,
    section: 'all',
    search: '',
    type: 'all',
    stage: 'all',
    status: 'all',
    category: 'GENERAL',
    page: 1,
  });
  assert.deepEqual(genOnly.cards.map((c) => c.item.id), ['item-gen']);
  assert.equal(genOnly.cards[0].has_result, false);

  // Status filter: result_uploaded vs result_pending
  const uploaded = buildProgramPageFromRows({
    items,
    results,
    section: 'all',
    search: '',
    type: 'all',
    stage: 'all',
    status: 'result_uploaded',
    category: 'All categories',
    page: 1,
  });
  assert.deepEqual(uploaded.cards.map((c) => c.item.id), ['item-jr']);

  const pending = buildProgramPageFromRows({
    items,
    results,
    section: 'all',
    search: '',
    type: 'all',
    stage: 'all',
    status: 'result_pending',
    category: 'All categories',
    page: 1,
  });
  assert.deepEqual(pending.cards.map((c) => c.item.id).sort(), ['item-gen', 'item-sr']);
});

test('isPointsConfigSelectableItem includes single-category, multi-category, General, and uncategorized active programs', () => {
  assert.equal(isPointsConfigSelectableItem({ id: 'i1', category_codes: ['JR'], is_active: true }), true);
  assert.equal(isPointsConfigSelectableItem({ id: 'i2', category_codes: ['JR', 'SR'], is_active: 1 }), true);
  assert.equal(isPointsConfigSelectableItem({ id: 'i3', category_codes: ['GEN'], is_active: true }), true);
  assert.equal(isPointsConfigSelectableItem({ id: 'i4', category_codes: [], is_active: true }), true);
  assert.equal(isPointsConfigSelectableItem({ id: 'i5', category_codes: '["HS","HSS"]' }), true);
  assert.equal(isPointsConfigSelectableItem({ id: 'i6', category_codes: ['JR'], is_active: false }), false);
  assert.equal(isPointsConfigSelectableItem({ id: '', category_codes: ['JR'], is_active: true }), false);
});

test('buildAdminTeamProgramProgressRows and computeAdminTeamProgressSummary resolve registrations with null organisation_id', () => {
  const rows = buildAdminTeamProgramProgressRows({
    festivalTeams: [
      { id: 'ft-1', organisation_id: 'org-1', organisations: { name: 'Alpha Team' } },
    ],
    organisations: [
      { id: 'org-1', name: 'Alpha Team', org_type: 'unit', parent_id: 'zone-1' },
      { id: 'org-2', name: 'Beta Team', org_type: 'unit', parent_id: 'zone-1' },
    ],
    items: [
      { id: 'item-1', item_code: 'A01', item_name_en: 'Poem Recitation', participation_type: 'individual', max_participants_per_team: 2, is_active: 1 },
      { id: 'item-2', item_code: 'A02', item_name_en: 'Essay Writing', participation_type: 'individual', max_participants_per_team: 2, is_active: 1 },
    ],
    participants: [
      { id: 'p-1', organisation_id: 'org-1', org_name: 'Alpha Team', is_terminated: 0 },
      { id: 'p-2', organisation_id: 'org-1', org_name: 'Alpha Team', is_terminated: 0 },
      { id: 'p-3', organisation_id: null, org_name: 'Beta Team', is_terminated: 0 },
    ],
    // Registrations intentionally omit organisation_id (admin direct assignment)
    registrations: [
      { id: 'r-1', item_id: 'item-1', participant_id: 'p-1', organisation_id: null, status: 'approved' },
      { id: 'r-2', item_id: 'item-1', participant_id: 'p-2', organisation_id: null, status: 'approved' },
      { id: 'r-3', item_id: 'item-2', participant_id: 'p-3', organisation_id: null, status: 'approved' },
    ],
    completions: [],
  });

  const summary = computeAdminTeamProgressSummary(rows);
  // Alpha Team has 2/2 on item-1 (complete via max_participants_per_team); Beta Team has 1/2 on item-2 (incomplete)
  assert.equal(summary.total, 2);
  assert.equal(summary.completed, 1);
  assert.equal(summary.percentage, 50);
});

test('General Category A and B stay isolated from subcategories and from each other', () => {
  assert.equal(normalizeCategoryAlias('General Category A'), 'GEN_A');
  assert.equal(normalizeCategoryAlias('GEN_A'), 'GEN_A');
  assert.equal(normalizeCategoryAlias('General Category B'), 'GEN_B');
  assert.equal(normalizeCategoryAlias('GEN_B'), 'GEN_B');
  assert.equal(isGeneralCategoryCode('GEN_A'), true);
  assert.equal(isGeneralCategoryCode('GEN_B'), true);
  assert.equal(isGeneralCategoryCode('HSS'), false);

  // GEN_A matches only GEN_A aliases, never GEN, GEN_B, HS, or HSS
  assert.equal(programCategoryMatchesFilter('GEN_A', 'GEN_A'), true);
  assert.equal(programCategoryMatchesFilter('General Category A', 'GEN_A'), true);
  assert.equal(programCategoryMatchesFilter('GEN_A', 'GEN_B'), false);
  assert.equal(programCategoryMatchesFilter('GEN_A', 'GEN'), false);
  assert.equal(programCategoryMatchesFilter('GEN_A', 'HSS'), false);
  assert.equal(programCategoryMatchesFilter('GEN_A', 'HS'), false);
  assert.equal(programCategoryMatchesFilter('HSS', 'GEN_A'), false);

  // GEN_B matches only GEN_B aliases, never GEN, GEN_A, LP, or UP
  assert.equal(programCategoryMatchesFilter('GEN_B', 'GEN_B'), true);
  assert.equal(programCategoryMatchesFilter('GEN_B', 'GEN_A'), false);
  assert.equal(programCategoryMatchesFilter('GEN_B', 'GEN'), false);
  assert.equal(programCategoryMatchesFilter('GEN_B', 'UP'), false);
  assert.equal(programCategoryMatchesFilter('LP', 'GEN_B'), false);

  // Participant eligibility respects GEN_A / GEN_B eligible_category_codes without bleeding into subcategories
  const festivalCategories = [
    { code: 'LP', is_general: false, eligible_category_codes: [] },
    { code: 'UP', is_general: false, eligible_category_codes: [] },
    { code: 'HS', is_general: false, eligible_category_codes: [] },
    { code: 'HSS', is_general: false, eligible_category_codes: [] },
    { code: 'GEN_A', is_general: true, eligible_category_codes: ['HS', 'HSS'] },
    { code: 'GEN_B', is_general: true, eligible_category_codes: ['LP', 'UP'] },
  ];
  assert.equal(matchesCompetitionCategory('HSS', 'GEN_A', false, festivalCategories), true);
  assert.equal(matchesCompetitionCategory('HS', 'GEN_A', false, festivalCategories), true);
  assert.equal(matchesCompetitionCategory('LP', 'GEN_A', false, festivalCategories), false);
  assert.equal(matchesCompetitionCategory('LP', 'General Category A', false, festivalCategories), false);
  assert.equal(matchesCompetitionCategory('LP', 'GEN_B', false, festivalCategories), true);
  assert.equal(matchesCompetitionCategory('HSS', 'GEN_B', false, festivalCategories), false);
  // Subcategory program accepts ONLY that subcategory
  assert.equal(matchesCompetitionCategory('HSS', 'HSS', false, festivalCategories), true);
  assert.equal(matchesCompetitionCategory('HS', 'HSS', false, festivalCategories), false);
});

test('buildProgramPageFromRows supports all 6 status filters and isolates GEN_A/GEN_B cards', () => {
  const items = [
    {
      id: 'item-hss',
      item_code: 'H01',
      item_name_en: 'HSS Debate',
      category_codes: ['HSS'],
      participation_type: 'individual',
      item_type: 'stage',
      is_active: 1,
    },
    {
      id: 'item-gen-a',
      item_code: 'GA01',
      item_name_en: 'General A Quiz',
      category_codes: ['GEN_A'],
      participation_type: 'individual',
      item_type: 'stage',
      is_active: 1,
    },
    {
      id: 'item-gen-b',
      item_code: 'GB01',
      item_name_en: 'General B Song',
      category_codes: ['GEN_B'],
      participation_type: 'group',
      item_type: 'offstage',
      is_active: 1,
    },
  ];
  const registrations = [
    { id: 'reg-1', item_id: 'item-hss', participant_id: 'p-1', status: 'approved' },
    { id: 'reg-2', item_id: 'item-gen-a', participant_id: 'p-2', status: 'approved' },
  ];
  const results = [
    { id: 'res-1', item_id: 'item-hss', registration_id: 'reg-1', published: 1, result_status: 'published' },
  ];
  const intakeStatuses = [
    { item_id: 'item-gen-a', category_code: 'GEN_A', entry_kind: 'participant', is_complete: true },
  ];

  // Filtering by HSS must exclude GEN_A and GEN_B
  const hssPage = buildProgramPageFromRows({
    items,
    registrations,
    results,
    intakeStatuses,
    section: 'all',
    search: '',
    type: 'all',
    stage: 'all',
    status: 'all',
    category: 'HSS',
    page: 1,
  });
  assert.deepEqual(hssPage.cards.map((c) => c.item.id), ['item-hss']);

  // Filtering by GEN_A must include only GEN_A
  const genAPage = buildProgramPageFromRows({
    items,
    registrations,
    results,
    intakeStatuses,
    section: 'all',
    search: '',
    type: 'all',
    stage: 'all',
    status: 'all',
    category: 'GEN_A',
    page: 1,
  });
  assert.deepEqual(genAPage.cards.map((c) => c.item.id), ['item-gen-a']);

  // All 6 status filters
  const baseArgs = {
    items,
    registrations,
    results,
    intakeStatuses,
    section: 'all',
    search: '',
    type: 'all',
    stage: 'all',
    category: 'all',
    page: 1,
  };
  assert.deepEqual(
    buildProgramPageFromRows({ ...baseArgs, status: 'result_uploaded' }).cards.map((c) => c.item.id),
    ['item-hss'],
  );
  assert.deepEqual(
    buildProgramPageFromRows({ ...baseArgs, status: 'result_pending' }).cards.map((c) => c.item.id).sort(),
    ['item-gen-a', 'item-gen-b'],
  );
  assert.deepEqual(
    buildProgramPageFromRows({ ...baseArgs, status: 'participants_assigned' }).cards.map((c) => c.item.id).sort(),
    ['item-gen-a', 'item-hss'],
  );
  assert.deepEqual(
    buildProgramPageFromRows({ ...baseArgs, status: 'no_participants_assigned' }).cards.map((c) => c.item.id),
    ['item-gen-b'],
  );
  assert.deepEqual(
    buildProgramPageFromRows({ ...baseArgs, status: 'registration_closed' }).cards.map((c) => c.item.id),
    ['item-gen-a'],
  );
  assert.deepEqual(
    buildProgramPageFromRows({ ...baseArgs, status: 'registration_open' }).cards.map((c) => c.item.id).sort(),
    ['item-gen-b', 'item-hss'],
  );
});

test('buildAdminTeamProgramProgressRows falls back to group assignments and honors intakeStatuses', () => {
  const rows = buildAdminTeamProgramProgressRows({
    festivalTeams: [{ id: 'ft-1', organisation_id: 'org-1', organisations: { name: 'Alpha Team' } }],
    organisations: [{ id: 'org-1', name: 'Alpha Team', org_type: 'unit', parent_id: 'zone-1' }],
    items: [
      { id: 'ind-1', item_code: 'I01', item_name_en: 'Solo Song', participation_type: 'individual', max_participants_per_team: 2, is_active: 1 },
      { id: 'grp-1', item_code: 'G01', item_name_en: 'Group Dance', participation_type: 'group', max_participants_per_team: 1, is_active: 1 },
    ],
    participants: [{ id: 'p-1', organisation_id: 'org-1', org_name: 'Alpha Team', is_terminated: 0 }],
    // Only the group item has a registration so far; individual items have 0 assignments
    registrations: [{ id: 'r-1', item_id: 'grp-1', participant_id: null, group_leader_participant_id: 'p-1', organisation_id: 'org-1', status: 'approved' }],
    completions: [],
    intakeStatuses: [{ item_id: 'grp-1', is_complete: true }],
  });

  const summary = computeAdminTeamProgressSummary(rows);
  assert.equal(summary.total, 1);
  assert.equal(summary.completed, 1);
  assert.equal(summary.percentage, 100);
});
