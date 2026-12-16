import test from 'node:test';
import assert from 'node:assert/strict';

import {
  autoMapColumns,
  buildTemplateCsv,
  parseCsvText,
  validateBulkRows,
} from '../bulkImportCore.ts';

test('generates valid CSV templates and round-trips through parseCsvText and autoMapColumns for all 4 datasets', () => {
  const datasets = ['participants', 'items', 'venues', 'schedules'] as const;
  for (const ds of datasets) {
    const csv = buildTemplateCsv(ds);
    const parsed = parseCsvText(csv);
    assert.equal(parsed.rows.length, 2);
    const mapping = autoMapColumns(ds, parsed.headers);
    assert.ok(Object.values(mapping).filter(Boolean).length >= 1);
  }
});

test('validates participants, matches organisations, and flags duplicates', () => {
  const csv = [
    'Full Name,Category,Chest No,Team,Phone',
    'Amina Rahman,SEN,101,Emerald House,9876543210',
    'Amina Rahman,SEN,102,Emerald House,9876543210',
    'Fasil,JUN,101,Emerald House,123',
  ].join('\n');

  const parsed = parseCsvText(csv);
  const mapping = autoMapColumns('participants', parsed.headers);
  const result = validateBulkRows('participants', parsed.rows, mapping, {
    tenantId: 't1',
    festivalId: 'f1',
    organisations: [{ id: 'org-1', name: 'Emerald House' }],
    existingParticipants: [],
  });

  assert.equal(result[0].errors.length, 0);
  assert.equal(result[0].payload?.organisation_id, 'org-1');
  assert.ok(result[1].errors.includes('Duplicate participant (matching name & DOB)'));
  assert.ok(result[2].errors.includes('Duplicate chest number "101"'));
  assert.ok(result[2].errors.includes('Phone must have at least 10 digits'));
});

test('validates schedules against existing item codes and venue names and rejects reversed times', () => {
  const csv = [
    'item_code,venue_name,start_time,end_time',
    'STG-01,Main Stage,2026-10-15 09:30,2026-10-15 10:30',
    'UNKNOWN-99,Main Stage,2026-10-15 11:00,2026-10-15 10:00',
  ].join('\n');

  const parsed = parseCsvText(csv);
  const mapping = autoMapColumns('schedules', parsed.headers);
  const result = validateBulkRows('schedules', parsed.rows, mapping, {
    tenantId: 't1',
    festivalId: 'f1',
    existingItems: [{ id: 'item-1', item_code: 'STG-01', item_name_en: 'Mappilappattu' }],
    existingVenues: [{ id: 'venue-1', name: 'Main Stage' }],
    existingSchedules: [],
  });

  assert.equal(result[0].errors.length, 0);
  assert.equal(result[0].payload?.item_id, 'item-1');
  assert.equal(result[0].payload?.venue_id, 'venue-1');
  assert.ok(result[1].errors.some((e) => e.includes('not found')));
  assert.ok(result[1].errors.includes('End Time must be later than Start Time'));
});
