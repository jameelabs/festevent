import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORY_PRESET_PACKS,
  GENERAL_CATEGORY_PRESETS,
  getGeneralCategoryCoverageLabel,
  isFestivalGeneralCategory,
  isGeneralCategoryCode,
  isGeneralCategoryEnabled,
  isLegacyGeneralCategoryCode,
  matchesGeneralCategoryEligibility,
  normalizeDbBoolean,
  normalizeEligibleCategoryCodes,
  validateCategoryDraft,
} from '../generalCategory';
import { matchesCompetitionCategory } from '../groupParticipation';
import { parseSafeVideoEmbed } from '../videoEmbed';
import { USER_MANUAL_CHAPTERS, filterManualChapters } from '../../../data/userManualContent';

test('normalizeDbBoolean and isGeneralCategoryEnabled handle SQLite D1 integer and boolean values', () => {
  assert.equal(normalizeDbBoolean(1), true);
  assert.equal(normalizeDbBoolean(0), false);
  assert.equal(normalizeDbBoolean(true), true);
  assert.equal(normalizeDbBoolean(false), false);
  assert.equal(normalizeDbBoolean('1'), true);
  assert.equal(normalizeDbBoolean('0'), false);
  assert.equal(normalizeDbBoolean('true'), true);
  assert.equal(normalizeDbBoolean('false'), false);
  assert.equal(normalizeDbBoolean(null, false), false);
  assert.equal(normalizeDbBoolean(undefined, true), true);

  assert.equal(isGeneralCategoryEnabled({ general_category_enabled: 1 }), true);
  assert.equal(isGeneralCategoryEnabled({ general_category_enabled: 0 }), false);
  assert.equal(isGeneralCategoryEnabled({ general_category_enabled: true }), true);
  assert.equal(isGeneralCategoryEnabled({ general_category_enabled: false }), false);
  assert.equal(isGeneralCategoryEnabled(null), false);
  assert.equal(isGeneralCategoryCode('gn'), true);
  assert.equal(isGeneralCategoryCode('General'), true);
  assert.equal(isGeneralCategoryCode('gen_a'), true);
  assert.equal(isLegacyGeneralCategoryCode('gn'), true);
  assert.equal(isLegacyGeneralCategoryCode('gen_a'), false);
  assert.equal(isGeneralCategoryCode('hs'), false);
  assert.equal(
    isGeneralCategoryCode('open_ab', [{ code: 'open_ab', is_general: 1 }]),
    true,
  );
  assert.equal(isFestivalGeneralCategory({ code: 'open_ab', is_general: true }), true);
  assert.equal(isFestivalGeneralCategory({ code: 'hs', is_general: false }), false);
});

test('multiple general categories enforce division eligibility and coverage labels accurately', () => {
  const festivalCategories = [
    { id: 'c1', code: 'lp', name: 'Lower Primary (LP)', is_general: false, eligible_category_codes: [] },
    { id: 'c2', code: 'up', name: 'Upper Primary (UP)', is_general: false, eligible_category_codes: [] },
    { id: 'c3', code: 'hs', name: 'High School (HS)', is_general: false, eligible_category_codes: [] },
    { id: 'c4', code: 'hss', name: 'Higher Secondary (HSS)', is_general: false, eligible_category_codes: [] },
    { id: 'c5', code: 'junior', name: 'Junior', is_general: false, eligible_category_codes: [] },
    { id: 'c6', code: 'senior', name: 'Senior', is_general: false, eligible_category_codes: [] },
    {
      id: 'g1',
      code: 'gen_a',
      name: 'General Category A',
      is_general: true,
      eligible_category_codes: ['hs', 'hss'],
    },
    {
      id: 'g2',
      code: 'gen_b',
      name: 'General Category B',
      is_general: true,
      eligible_category_codes: ['junior', 'senior'],
    },
    {
      id: 'g3',
      code: 'gn',
      name: 'General (Open)',
      is_general: true,
      eligible_category_codes: [],
    },
  ];

  // General Category A: only HS & HSS
  assert.equal(matchesGeneralCategoryEligibility({
    participantCategoryCode: 'hs',
    itemCategoryCode: 'gen_a',
    festivalCategories,
  }), true);
  assert.equal(matchesGeneralCategoryEligibility({
    participantCategoryCode: 'HSS',
    itemCategoryCode: 'gen_a',
    festivalCategories,
  }), true);
  assert.equal(matchesGeneralCategoryEligibility({
    participantCategoryCode: 'lp',
    itemCategoryCode: 'gen_a',
    festivalCategories,
  }), false);
  assert.equal(matchesGeneralCategoryEligibility({
    participantCategoryCode: 'junior',
    itemCategoryCode: 'gen_a',
    festivalCategories,
  }), false);

  // General Category B: only Junior (jr) & Senior (sr)
  assert.equal(matchesCompetitionCategory('jr', 'gen_b', false, festivalCategories), true);
  assert.equal(matchesCompetitionCategory('senior', 'gen_b', false, festivalCategories), true);
  assert.equal(matchesCompetitionCategory('hs', 'gen_b', false, festivalCategories), false);
  assert.equal(matchesCompetitionCategory('hss', 'gen_b', false, festivalCategories), false);

  // Classic GN open to all divisions
  assert.equal(matchesCompetitionCategory('lp', 'GN', false, festivalCategories), true);
  assert.equal(matchesCompetitionCategory('senior', 'gn', false, festivalCategories), true);

  // Post-HS religious students cannot enter HS, even via General A? Actually HS exclusion applies on item HS directly,
  // and post-HS religious maps to JR/SR so matches General B.
  assert.equal(matchesCompetitionCategory('hs', 'gen_b', true, festivalCategories), true);

  assert.equal(getGeneralCategoryCoverageLabel(festivalCategories[6], festivalCategories), 'Combines: HS + HSS');
  assert.equal(getGeneralCategoryCoverageLabel(festivalCategories[8], festivalCategories), 'All Categories (Open)');
  assert.deepEqual(normalizeEligibleCategoryCodes('["HS", "hss", "hs"]'), ['hs', 'hss']);
  assert.ok(GENERAL_CATEGORY_PRESETS.some((p) => p.item.code === 'gen_a'));
  assert.ok(GENERAL_CATEGORY_PRESETS.some((p) => p.item.code === 'gen_b'));
});

test('validateCategoryDraft catches invalid codes, duplicates, missing general selections, and accepts multiple general categories', () => {
  const existing = [
    { id: '1', name: 'High School', code: 'hs' },
    { id: '2', name: 'General', code: 'gn' },
  ];

  const dup = validateCategoryDraft({
    name: 'High School Division',
    code: 'HS',
    sortOrder: '2',
    existing,
  });
  assert.equal(dup.valid, false);
  assert.match(dup.error || '', /already exists/i);

  const badCode = validateCategoryDraft({
    name: '10th Grade',
    code: '10th',
    sortOrder: '1',
    existing,
  });
  assert.equal(badCode.valid, false);

  const missingSelection = validateCategoryDraft({
    name: 'General Category A',
    code: 'gen_a',
    sortOrder: '0',
    existing,
    isGeneral: true,
    coverageMode: 'selected',
    eligibleCategoryCodes: [],
  });
  assert.equal(missingSelection.valid, false);
  assert.match(missingSelection.error || '', /at least one division/i);

  const validGenA = validateCategoryDraft({
    name: 'General Category A',
    code: 'gen_a',
    sortOrder: '0',
    existing,
    isGeneral: true,
    coverageMode: 'selected',
    eligibleCategoryCodes: ['hs', 'hss'],
  });
  assert.equal(validGenA.valid, true);
  assert.equal(validGenA.normalizedCode, 'gen_a');

  const validGenB = validateCategoryDraft({
    name: 'General Category B',
    code: 'gen_b',
    sortOrder: '1',
    existing: [...existing, { id: '3', name: 'General Category A', code: 'gen_a' }],
    isGeneral: true,
    coverageMode: 'selected',
    eligibleCategoryCodes: ['junior', 'senior'],
  });
  assert.equal(validGenB.valid, true);
  assert.equal(validGenB.normalizedCode, 'gen_b');

  const validNew = validateCategoryDraft({
    name: 'Upper Primary',
    code: 'UP',
    sortOrder: '2',
    existing,
  });
  assert.equal(validNew.valid, true);
  assert.equal(validNew.normalizedCode, 'up');
  assert.equal(validNew.parsedSortOrder, 2);

  // Editing an existing category should allow keeping its own code
  const validEdit = validateCategoryDraft({
    name: 'High School (HS)',
    code: 'hs',
    sortOrder: '3',
    existing,
    editingId: '1',
  });
  assert.equal(validEdit.valid, true);

  assert.ok(CATEGORY_PRESET_PACKS.length >= 3);
});

test('parseSafeVideoEmbed accepts YouTube, Vimeo, and HTTPS MP4 while rejecting unsafe URLs', () => {
  const ytWatch = parseSafeVideoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(ytWatch.ok, true);
  if (ytWatch.ok) {
    assert.equal(ytWatch.provider, 'youtube');
    assert.equal(ytWatch.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');
  }

  const ytShort = parseSafeVideoEmbed('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(ytShort.ok, true);

  const vimeo = parseSafeVideoEmbed('https://vimeo.com/123456789');
  assert.equal(vimeo.ok, true);
  if (vimeo.ok) {
    assert.equal(vimeo.provider, 'vimeo');
    assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/123456789');
  }

  const mp4 = parseSafeVideoEmbed('https://cdn.example.com/tutorials/setup.mp4');
  assert.equal(mp4.ok, true);

  assert.equal(parseSafeVideoEmbed('javascript:alert(1)').ok, false);
  assert.equal(parseSafeVideoEmbed('http://www.youtube.com/watch?v=dQw4w9WgXcQ').ok, false);
  assert.equal(parseSafeVideoEmbed('https://evil.example.com/embed/123').ok, false);
});

test('bilingual manual chapters support both English and Malayalam search', () => {
  assert.ok(USER_MANUAL_CHAPTERS.every((c) => c.title.en.length > 0 && c.title.ml.length > 0));

  const enSearch = filterManualChapters(USER_MANUAL_CHAPTERS, 'General Category', 'all');
  assert.ok(enSearch.some((c) => c.id === 'categories'));

  const mlSearch = filterManualChapters(USER_MANUAL_CHAPTERS, 'കാറ്റഗറി', 'all');
  assert.ok(mlSearch.some((c) => c.id === 'categories'));

  const teamOnly = filterManualChapters(USER_MANUAL_CHAPTERS, '', 'team');
  assert.ok(teamOnly.every((c) => c.role === 'team'));
});
