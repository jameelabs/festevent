import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRegistrationMarkSummary,
  deriveEffectiveJudgeSummary,
  filterEligibleResultRegistrations,
  filterPublicSchedulesByQuery,
  isMarkFinalized,
  normalizePublicSnapshotPayload,
  resolveEffectivePublicTenantId,
} from '../resultEntryHelpers';

test('isMarkFinalized normalizes boolean, numeric, and string SQLite flags', () => {
  assert.equal(isMarkFinalized({ is_final: true }), true);
  assert.equal(isMarkFinalized({ is_final: 1 }), true);
  assert.equal(isMarkFinalized({ is_final: '1' }), true);
  assert.equal(isMarkFinalized({ is_final: 'true' }), true);
  assert.equal(isMarkFinalized({ is_final: 0 }), false);
  assert.equal(isMarkFinalized({ is_final: false }), false);
  assert.equal(isMarkFinalized(null), false);
});

test('filterEligibleResultRegistrations retains scored unverified participants while excluding rejected ones', () => {
  const regs = [
    { id: 'r1', status: 'approved', is_verified: true, code_letter: 'A' },
    { id: 'r2', status: 'approved', is_verified: false, code_letter: null },
    { id: 'r3', status: 'approved', is_verified: false, code_letter: 'C' },
    { id: 'r4', status: 'rejected', is_verified: true, code_letter: 'D' },
    { id: 'r5', status: 'pending', is_verified: false, code_letter: null },
  ];
  const marks = [{ registration_id: 'r2', judge_id: 'j1', total_mark: 88, is_final: 1 }];

  const eligible = filterEligibleResultRegistrations(regs, marks);
  assert.deepEqual(
    eligible.map((r) => r.id),
    ['r1', 'r2', 'r3'],
  );
});

test('deriveEffectiveJudgeSummary unions assigned judges and token-submitted mark judges', () => {
  const summary = [{ judge_id: 'j1', judge_name: 'Judge Alpha', total_entries: 0, final_entries: 0 }];
  const marks = [
    { judge_id: 'j1', registration_id: 'r1', total_mark: 90, is_final: 1, judges: { name: 'Judge Alpha' } },
    { judge_id: 'j2', registration_id: 'r1', total_mark: 84, is_final: 1, judges: { name: 'Judge Beta' } },
  ];
  const merged = deriveEffectiveJudgeSummary(summary, marks);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].judge_name, 'Judge Alpha');
  assert.equal(merged[0].final_entries, 1);
  assert.equal(merged[1].judge_name, 'Judge Beta');
  assert.equal(merged[1].final_entries, 1);
});

test('computeRegistrationMarkSummary averages finalized marks and falls back to drafts when none final', () => {
  const mixed = computeRegistrationMarkSummary([
    { total_mark: 80, max_mark_snapshot: 100, is_final: 1 },
    { total_mark: 90, max_mark_snapshot: 100, is_final: true },
    { total_mark: 50, max_mark_snapshot: 100, is_final: 0 },
  ]);
  assert.ok(mixed);
  assert.equal(mixed.rawAverage, 85);
  assert.equal(mixed.isDraftOnly, false);
  assert.equal(mixed.count, 2);

  const draftOnly = computeRegistrationMarkSummary([
    { total_mark: 72, max_mark_snapshot: 100, is_final: 0 },
  ]);
  assert.ok(draftOnly);
  assert.equal(draftOnly.rawAverage, 72);
  assert.equal(draftOnly.isDraftOnly, true);
});

test('resolveEffectivePublicTenantId falls back to public settings tenant for anonymous visitors', () => {
  assert.equal(resolveEffectivePublicTenantId(null, 'tenant-from-settings', null), 'tenant-from-settings');
  assert.equal(resolveEffectivePublicTenantId('tenant-from-url', 'tenant-from-settings', 'tenant-auth'), 'tenant-from-url');
  assert.equal(resolveEffectivePublicTenantId(undefined, null, 'tenant-auth'), 'tenant-auth');
});

test('filterPublicSchedulesByQuery shows schedules from any festival date (no Nov 2026 lock)', () => {
  const schedules = [
    {
      id: 's1',
      start_time: '2026-12-20T09:00:00.000Z',
      items: { item_name_en: 'Pencil Drawing', item_code: 'SJ-01', category_codes: ['SJ'] },
      venues: { name: 'Main Hall' },
    },
    {
      id: 's2',
      start_time: '2026-12-21T14:00:00.000Z',
      items: { item_name_en: 'Duffmuttu', item_code: 'GN-02', category_codes: ['GENERAL'] },
      venues: { name: 'Stage 2' },
    },
  ];

  const all = filterPublicSchedulesByQuery(schedules, '', 'All');
  assert.equal(all.length, 2);

  const bySearch = filterPublicSchedulesByQuery(schedules, 'pencil', 'All');
  assert.equal(bySearch.length, 1);
  assert.equal(bySearch[0].id, 's1');

  const byCat = filterPublicSchedulesByQuery(schedules, '', 'GENERAL');
  assert.equal(byCat.length, 1);
  assert.equal(byCat[0].id, 's2');
});

test('normalizePublicSnapshotPayload normalizes Worker camelCase and numeric revision payloads', () => {
  const workerPayload = {
    ok: true,
    revision: 7,
    generatedAt: '2026-12-20T10:00:00.000Z',
    tenant: { id: 'tenant-1' },
    festival: { id: 'fest-1' },
    settings: { public_festival_name: 'Zhelanie 26', is_public_visible: true },
    leaderboard: [{ organisation_name: 'Isfahan', total_points: 120 }],
    publishedResults: [{ result_id: 'res-1', item_name: 'Pencil Drawing' }],
    individualStandings: [{ participant_name: 'Abdul Salam', total_points: 15 }],
    schedules: [{ id: 'sch-1', start_time: '2026-12-20T09:00:00.000Z' }],
  };
  const normalized = normalizePublicSnapshotPayload(workerPayload);
  assert.ok(normalized);
  assert.equal(normalized.tenant_id, 'tenant-1');
  assert.equal(normalized.festival_id, 'fest-1');
  assert.equal(normalized.revision, '7');
  assert.equal(normalized.features.public_page, true);
  assert.equal(normalized.results.length, 1);
  assert.equal(normalized.individual_rankings.length, 1);
  assert.equal(normalized.settings.tenant_id, 'tenant-1');
  assert.equal(normalized.settings.festival_id, 'fest-1');
});

