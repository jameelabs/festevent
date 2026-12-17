import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ADMIN_MENU_TOOLS,
  filterAdminMenuTools,
  getCanvaQuickLaunchTools,
  getVisibleAdminMenuTools,
  groupAdminToolsByCategory,
  resolveInitialSidebarExpanded,
} from '../src/core/utils/adminMenuCatalog';
import {
  filterCompetitions,
  getAddedCompetitions,
  getCompetitionCategoryCounts,
  mergeAvailableCompetitions,
  summarizeAddedCompetitions,
  type CompetitionCatalogItem,
} from '../src/core/utils/competitionsList';

test('adminMenuCatalog filters tools by tenant feature modules and communication flag', () => {
  const defaultTools = getVisibleAdminMenuTools({
    modules: {
      stage_management: true,
      judge_portal: true,
      poster_studio: true,
      media_center: true,
      team_leader_management: true,
      smart_announcer: true,
    },
    communicationEnabled: false,
  });

  assert.ok(defaultTools.some((t) => t.id === 'competitions' && t.path === '/(admin)/settings/items'));
  assert.ok(!defaultTools.some((t) => t.id === 'communication'));

  const restrictedTools = getVisibleAdminMenuTools({
    modules: {
      stage_management: false,
      judge_portal: false,
      poster_studio: false,
    },
    communicationEnabled: true,
  });

  assert.ok(!restrictedTools.some((t) => t.id === 'stage-management'));
  assert.ok(!restrictedTools.some((t) => t.id === 'judges'));
  assert.ok(!restrictedTools.some((t) => t.id === 'judge-portal'));
  assert.ok(!restrictedTools.some((t) => t.id === 'poster-studio'));
  assert.ok(restrictedTools.some((t) => t.id === 'communication'));
});

test('adminMenuCatalog supports Canva category tabs, quick launch row, and keyword search', () => {
  const quickLaunch = getCanvaQuickLaunchTools(ADMIN_MENU_TOOLS);
  assert.ok(quickLaunch.length >= 8);
  assert.ok(quickLaunch.some((t) => t.id === 'participants'));
  assert.ok(quickLaunch.some((t) => t.id === 'competitions'));
  assert.ok(quickLaunch.some((t) => t.id === 'poster-studio'));

  const byKeyword = filterAdminMenuTools(ADMIN_MENU_TOOLS, { query: 'item activation' });
  assert.equal(byKeyword.length, 1);
  assert.equal(byKeyword[0].id, 'competitions');

  const stageTools = filterAdminMenuTools(ADMIN_MENU_TOOLS, { category: 'stage' });
  assert.ok(stageTools.every((t) => t.category === 'stage'));
  assert.ok(stageTools.some((t) => t.id === 'schedule-venues'));

  const grouped = groupAdminToolsByCategory(ADMIN_MENU_TOOLS);
  assert.equal(grouped.length, 5);
  assert.equal(grouped[0].category, 'core');
});

test('resolveInitialSidebarExpanded respects saved preference and viewport breakpoint', () => {
  assert.equal(resolveInitialSidebarExpanded('true', 960), true);
  assert.equal(resolveInitialSidebarExpanded('false', 1440), false);
  assert.equal(resolveInitialSidebarExpanded(null, 1440), true);
  assert.equal(resolveInitialSidebarExpanded(null, 1024), false);
});

test('competitionsList builds All Added Competitions with drafts first and accurate summary', () => {
  const handbook: CompetitionCatalogItem[] = [
    { item_code: 'HS-01', item_name_ml: 'Elocution', category_codes: ['HS'], participation_type: 'individual', item_type: 'stage' },
    { item_code: 'HS-02', item_name_ml: 'Essay Writing', category_codes: ['HS'], participation_type: 'individual', item_type: 'offstage' },
    { item_code: 'GN-01', item_name_ml: 'Group Song', category_codes: ['GN'], participation_type: 'group', item_type: 'stage', group_min_members: 5, group_max_members: 5 },
  ];
  const persisted: CompetitionCatalogItem[] = [
    { id: 'p1', item_code: 'HS-01', item_name_ml: 'Elocution (Updated)', category_codes: ['HS'], participation_type: 'individual', item_type: 'stage', tenant_id: 't1', festival_id: 'f1' },
  ];
  const customDrafts: CompetitionCatalogItem[] = [
    { id: 'c1', item_code: 'GEN_A-C1234', item_name_ml: 'Debate', category_codes: ['GEN_A'], participation_type: 'group', item_type: 'stage', source: 'custom', group_min_members: 2, group_max_members: 2 },
  ];

  const merged = mergeAvailableCompetitions({
    handbookItems: handbook,
    persistedItems: persisted,
    customItems: customDrafts,
    currentTenantId: 't1',
    showTenantItemsOnly: false,
  });

  // Tenant persisted item overrides handbook duplicate
  const hs01 = merged.find((i) => i.item_code === 'HS-01');
  assert.equal(hs01?.item_name_ml, 'Elocution (Updated)');

  const added = getAddedCompetitions({
    allKnownItems: merged,
    selectedCodes: ['HS-01', 'GN-01', 'GEN_A-C1234'],
    selectionBase: ['HS-01', 'HS-02'],
    customItems: customDrafts,
  });

  assert.equal(added.length, 3);
  assert.equal(added[0].item.item_code, 'GEN_A-C1234');
  assert.equal(added[0].isDraftCustom, true);
  assert.equal(added[1].item.item_code, 'GN-01');
  assert.equal(added[1].isUnsavedAddition, true);
  assert.equal(added[2].item.item_code, 'HS-01');
  assert.equal(added[2].isSavedActive, true);

  const counts = getCompetitionCategoryCounts(added.map((entry) => entry.item));
  assert.deepEqual(counts, [
    { code: 'GEN_A', count: 1 },
    { code: 'GN', count: 1 },
    { code: 'HS', count: 1 },
  ]);

  const filtered = filterCompetitions(
    added.map((entry) => entry.item),
    { category: 'GEN_A', query: 'debate' },
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].item_code, 'GEN_A-C1234');

  const summary = summarizeAddedCompetitions(
    ['HS-01', 'GN-01', 'GEN_A-C1234'],
    ['HS-01', 'HS-02'],
    added.map((entry) => entry.item),
  );
  assert.deepEqual(summary, {
    totalAdded: 3,
    individualCount: 1,
    groupCount: 2,
    stageCount: 3,
    offstageCount: 0,
    unsavedAdditions: 2,
    unsavedRemovals: 1,
  });
});
