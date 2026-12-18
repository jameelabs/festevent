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
} from './dataVisibility';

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

test('normalizeCategoryAlias and categoriesMatch handle abbreviated and full category codes', () => {
  assert.equal(normalizeCategoryAlias('jr'), 'JUNIOR');
  assert.equal(normalizeCategoryAlias('Junior'), 'JUNIOR');
  assert.equal(normalizeCategoryAlias('sr'), 'SENIOR');
  assert.equal(normalizeCategoryAlias('sub-junior'), 'SUB_JUNIOR');
  assert.equal(normalizeCategoryAlias('SBJ'), 'SUB_JUNIOR');
  assert.equal(normalizeCategoryAlias('General Single'), 'GEN');

  assert.equal(isGeneralCategoryCode('GEN'), true);
  assert.equal(isGeneralCategoryCode('general_group'), true);
  assert.equal(isGeneralCategoryCode('JR'), false);

  assert.equal(categoriesMatch('JR', 'JUNIOR'), true);
  assert.equal(categoriesMatch('JUNIOR', 'JR'), true);
  assert.equal(categoriesMatch('SUB', 'SUB_JUNIOR'), true);
  assert.equal(categoriesMatch('SR', 'GEN'), true);
  assert.equal(categoriesMatch('SR', 'JR'), false);
  assert.equal(categoriesMatch('', 'JR'), false);
  assert.equal(categoriesMatch('', 'GEN'), true);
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
