import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORY_PRESET_PACKS,
  isGeneralCategoryCode,
  isGeneralCategoryEnabled,
  normalizeDbBoolean,
  validateCategoryDraft,
} from '../generalCategory';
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
  assert.equal(isGeneralCategoryCode('hs'), false);
});

test('validateCategoryDraft catches invalid codes, duplicates, and accepts valid categories', () => {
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
