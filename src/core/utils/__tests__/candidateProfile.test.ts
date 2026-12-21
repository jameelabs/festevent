import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildParticipantProfileSlug,
  normalizePublicCandidateProfile,
  resolveCandidateProfileSlug,
} from '../candidateProfile';

test('buildParticipantProfileSlug generates safe lowercase hyphenated slugs', () => {
  assert.equal(
    buildParticipantProfileSlug({
      name: 'Muhammed Ashiq K.P.',
      chestNumber: '104',
      id: 'ab12cd34-5678-90ef',
    }),
    'muhammed-ashiq-k-p-104-ab12',
  );
});

test('buildParticipantProfileSlug handles non-latin names and missing chest numbers safely', () => {
  assert.equal(
    buildParticipantProfileSlug({
      name: 'മലയാളം',
      chestNumber: null,
      id: '9f8e7d6c-1234',
    }),
    'participant-9f8e',
  );

  assert.equal(
    buildParticipantProfileSlug({
      name: '   ',
      chestNumber: '',
      id: '',
    }),
    'participant-profile',
  );
});

test('resolveCandidateProfileSlug prefers profileSlug and falls back to participantId', () => {
  assert.equal(
    resolveCandidateProfileSlug({ profileSlug: 'ashiq-104-ab12', participantId: 'part-1' }),
    'ashiq-104-ab12',
  );
  assert.equal(
    resolveCandidateProfileSlug({ profileSlug: '   ', participantId: 'part-1' }),
    'part-1',
  );
  assert.equal(
    resolveCandidateProfileSlug({ profileSlug: null, participantId: null }),
    null,
  );
});

test('normalizePublicCandidateProfile passes through canonical nested profile payloads', () => {
  const normalized = normalizePublicCandidateProfile({
    show_candidate_points_grades: true,
    profile: {
      id: 'p-1',
      slug: 'aysha-101-ab12',
      name: 'Aysha Noor',
      chest_number: '101',
      photo_url: null,
      category_code: 'HS',
      bio: 'Finalist',
      organisation_name: 'Unit Alpha',
      organisation_type: 'unit',
    },
    participated_items: [
      {
        registration_id: 'reg-1',
        item_id: 'item-1',
        item_name: 'Elocution',
        item_name_ml: 'പ്രസംഗം',
        category_codes: ['HS'],
        participation_type: 'individual',
        status: 'approved',
      },
    ],
    published_results: [
      {
        result_id: 'res-1',
        item_id: 'item-1',
        item_name: 'Elocution',
        item_name_ml: 'പ്രസംഗം',
        is_group: false,
        rank: 1,
        grade: 'A',
        points_awarded: 10,
        published_at: '2026-03-01T10:00:00.000Z',
      },
    ],
  });

  assert.ok(normalized);
  assert.equal(normalized.show_candidate_points_grades, true);
  assert.equal(normalized.profile.slug, 'aysha-101-ab12');
  assert.equal(normalized.profile.name, 'Aysha Noor');
  assert.equal(normalized.participated_items.length, 1);
  assert.equal(normalized.published_results.length, 1);
  assert.equal(normalized.published_results[0].points_awarded, 10);
});

test('normalizePublicCandidateProfile adapts legacy flat worker payloads without breaking', () => {
  const normalized = normalizePublicCandidateProfile({
    id: 'p-legacy-1',
    name: 'Fathima Hanna',
    chest_number: '205',
    category_code: 'HSS',
    profile_slug: null,
    profile_bio: 'District winner',
    organisation_name: 'Unit Crescent',
    organisation_type: 'unit',
    show_organisation_public: true,
    total_points: 15,
    registrations: [
      {
        registration_id: 'reg-9',
        item_id: 'item-9',
        item_name_en: 'Essay Writing',
        item_name_ml: 'ഉപന്യാസം',
        category_codes: '["HSS"]',
        participation_type: 'individual',
        status: 'approved',
      },
    ],
    results: [
      {
        result_id: 'res-9',
        item_id: 'item-9',
        item_name: 'Essay Writing',
        item_name_ml: 'ഉപന്യാസം',
        rank: 1,
        grade: 'A',
        points_awarded: 15,
        published_at: '2026-03-02T10:00:00.000Z',
      },
    ],
  });

  assert.ok(normalized);
  assert.equal(normalized.profile.id, 'p-legacy-1');
  assert.equal(normalized.profile.slug, 'p-legacy-1');
  assert.equal(normalized.profile.name, 'Fathima Hanna');
  assert.equal(normalized.profile.bio, 'District winner');
  assert.equal(normalized.profile.organisation_name, 'Unit Crescent');
  assert.deepEqual(normalized.participated_items[0].category_codes, ['HSS']);
  assert.equal(normalized.published_results[0].points_awarded, 15);
});
