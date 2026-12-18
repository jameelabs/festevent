import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTeamProgramSummary,
  buildTeamStatsByOrganisation,
  normalizePublicUnitProfilePayload,
} from './dataVisibility';
import {
  normalizeUploadExtension,
  parseB2ErrorMessage,
  resolveUploadContentType,
} from './uploadHelpers';
import { isTransparentColor, normalizePickerHex } from './colorHex';

describe('Team participants and programs aggregation', () => {
  it('links org_id participants, org_name fallback participants, individual regs, group members, and general_team entries', () => {
    const participants = [
      { id: 'p1', organisation_id: 'team-a', name: 'Amina', chest_number: '101', category_code: 'HS', status: 'active' },
      { id: 'p2', organisation_id: null, org_name: 'Team Alpha', name: 'Bilal', chest_number: '102', category_code: 'HS', status: 'active' },
      { id: 'p3', organisation_id: 'team-b', name: 'Other Team', chest_number: '201', category_code: 'HS', status: 'active' },
      { id: 'p4', organisation_id: 'team-a', name: 'Terminated', chest_number: '109', category_code: 'HS', is_terminated: true },
    ];
    const items = [
      { id: 'item-1', item_code: 'HS01', item_name_en: 'Mapilappattu', item_name_ml: 'മാപ്പിളപ്പാട്ട്', category_codes: '["HS"]', participation_type: 'individual' },
      { id: 'item-2', item_code: 'HS02', item_name_en: 'Oppana', item_name_ml: 'ഒപ്പന', category_codes: ['HS'], participation_type: 'group' },
      { id: 'item-3', item_code: 'GN01', item_name_en: 'General Quiz', item_name_ml: 'ക്വിസ്', category_codes: '["GEN"]', participation_type: 'group' },
    ];
    const registrations = [
      // Individual reg where reg.organisation_id is null (linked via participant p1)
      { id: 'r1', item_id: 'item-1', participant_id: 'p1', organisation_id: null, status: 'approved' },
      // Group reg where p1 is leader and p2 (matched via org_name) is a group member
      { id: 'r2', item_id: 'item-2', group_leader_participant_id: 'p1', organisation_id: 'team-a', is_group_registration: true, status: 'approved' },
      // General team entry with NO participant_id (only organisation_id)
      { id: 'r3', item_id: 'item-3', participant_id: null, organisation_id: 'team-a', entry_kind: 'general_team', is_group_registration: true, status: 'approved' },
      // Rejected registration should not be counted in active programs
      { id: 'r4', item_id: 'item-1', participant_id: 'p2', organisation_id: 'team-a', status: 'rejected' },
    ];
    const groupMembers = [{ registration_id: 'r2', participant_id: 'p2' }];

    const summary = buildTeamProgramSummary({
      organisationId: 'team-a',
      organisationName: 'Team Alpha',
      participants,
      registrations,
      groupMembers,
      items,
    });

    assert.equal(summary.participants.length, 2);
    assert.deepEqual(summary.participants.map((p) => p.id), ['p1', 'p2']);
    assert.equal(summary.programs.length, 3);
    assert.equal(summary.totalRegistrations, 3);

    const oppana = summary.programs.find((pr) => pr.item_id === 'item-2');
    assert.ok(oppana);
    assert.equal(oppana.participation_type, 'group');
    assert.equal(oppana.participants.length, 2);

    const generalQuiz = summary.programs.find((pr) => pr.item_id === 'item-3');
    assert.ok(generalQuiz);
    assert.equal(generalQuiz.registration_count, 1);
    assert.equal(generalQuiz.participants.length, 0);

    const stats = buildTeamStatsByOrganisation({
      organisations: [
        { id: 'team-a', name: 'Team Alpha' },
        { id: 'team-b', name: 'Team Beta' },
      ],
      participants,
      registrations,
      groupMembers,
    });
    assert.deepEqual(stats['team-a'], { participantCount: 2, programCount: 3, registrationCount: 3 });
    assert.deepEqual(stats['team-b'], { participantCount: 1, programCount: 0, registrationCount: 0 });
  });

  it('derives programs list from legacy get_public_unit_profile payloads without top-level programs', () => {
    const normalized = normalizePublicUnitProfilePayload({
      id: 'unit-1',
      name: 'Makkaraparamba',
      participants: [
        {
          id: 'p1',
          name: 'Zaid',
          chest_number: '110',
          category_code: 'JR',
          registrations: [
            {
              id: 'r1',
              item_id: 'i1',
              status: 'approved',
              item: { id: 'i1', item_code: 'JR01', item_name_en: 'Elocution', category_codes: ['JR'] },
              results: [],
            },
          ],
        },
      ],
      results: [],
    });

    assert.ok(normalized);
    assert.equal(normalized.programs.length, 1);
    assert.equal(normalized.stats.totalPrograms, 1);
    assert.equal(normalized.programs[0].name, 'Elocution');
    assert.equal(normalized.programs[0].participants[0].name, 'Zaid');
  });
});

describe('Upload MIME normalization and B2 error parsing', () => {
  it('resolves canonical MIME types from alias types and filename extensions', () => {
    assert.equal(resolveUploadContentType('image/jpg', 'photo.jpg'), 'image/jpeg');
    assert.equal(resolveUploadContentType('image/pjpeg', 'photo.jpeg'), 'image/jpeg');
    assert.equal(resolveUploadContentType('', 'banner.PNG'), 'image/png');
    assert.equal(resolveUploadContentType('application/octet-stream', 'poster.webp'), 'image/webp');
    assert.equal(normalizeUploadExtension('card.JPEG', 'image/jpeg'), 'jpg');
    assert.equal(normalizeUploadExtension('photo', 'image/png'), 'png');
  });

  it('extracts concise code and message from Backblaze B2 XML error responses', () => {
    const xml = '<Error><Code>InvalidAccessKeyId</Code><Message>Malformed Access Key Id</Message></Error>';
    assert.equal(parseB2ErrorMessage(403, xml), 'HTTP 403 (InvalidAccessKeyId): Malformed Access Key Id');
    assert.equal(parseB2ErrorMessage(502, ''), 'HTTP 502');
  });
});

describe('Color hex normalization for circular color picker', () => {
  it('normalizes shorthand, bare, and 8-digit hex codes and detects transparency', () => {
    assert.equal(normalizePickerHex('#0af'), '#00AAFF');
    assert.equal(normalizePickerHex('16b8d9'), '#16B8D9');
    assert.equal(normalizePickerHex('#12345680'), '#123456');
    assert.equal(normalizePickerHex('transparent', '#FFFFFF'), '#FFFFFF');
    assert.equal(normalizePickerHex('invalid', '#1D1E20'), '#1D1E20');
    assert.equal(isTransparentColor('transparent'), true);
    assert.equal(isTransparentColor('#00000000'), true);
    assert.equal(isTransparentColor('#FFFFFF'), false);
  });
});
