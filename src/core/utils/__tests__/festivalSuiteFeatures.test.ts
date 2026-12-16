import test from 'node:test';
import assert from 'node:assert/strict';

import { REVISED_PRICING_PLANS } from '../../../constants/pricingPlans';
import {
  detectScheduleConflicts,
  findNextFreeSlotForSchedule,
  generateClashFreePlan,
  overlapDurationMinutes,
  type ScheduleSlotInput,
} from '../autoScheduleEngine';
import {
  buildCertificatePrintHtml,
  buildIdCardsPrintHtml,
  buildReadyFestivalFormHtml,
  buildVerifyUrl,
  escapeHtml,
  READY_FESTIVAL_FORMS,
  renderInlineQrSvg,
} from '../credentialHtmlTemplates';

test('REVISED_PRICING_PLANS reflects exact ₹500 reduced pricing across all 4 tiers', () => {
  assert.equal(REVISED_PRICING_PLANS.length, 4);
  const byId = new Map(REVISED_PRICING_PLANS.map((p) => [p.id, p]));

  assert.equal(byId.get('trial')?.offerPrice, 'Free');
  assert.equal(byId.get('basic')?.offerPrice, '₹2,500');
  assert.equal(byId.get('basic')?.previousOfferPrice, '₹3,000');
  assert.equal(byId.get('basic')?.regularPrice, '₹4,000');
  assert.equal(byId.get('basic')?.previousRegularPrice, '₹4,500');

  assert.equal(byId.get('pro')?.offerPrice, '₹5,998');
  assert.equal(byId.get('pro')?.previousOfferPrice, '₹6,498');
  assert.equal(byId.get('pro')?.regularPrice, '₹10,000');
  assert.equal(byId.get('pro')?.previousRegularPrice, '₹10,500');
  assert.equal(byId.get('pro')?.highlighted, true);
  assert.equal(byId.get('pro')?.badge, 'Popular');

  assert.equal(byId.get('ultra')?.offerPrice, 'Custom Pricing');
});

test('detectScheduleConflicts identifies both venue overlaps and participant double-bookings', () => {
  assert.equal(
    overlapDurationMinutes(
      '2026-06-10T09:00:00.000Z',
      '2026-06-10T10:00:00.000Z',
      '2026-06-10T09:30:00.000Z',
      '2026-06-10T10:30:00.000Z',
    ),
    30,
  );

  const schedules: ScheduleSlotInput[] = [
    {
      id: 's1',
      item_id: 'item-1',
      item_name: 'Speech English',
      venue_id: 'v1',
      venue_name: 'Stage 1',
      scheduled_start: '2026-06-10T09:00:00.000Z',
      scheduled_end: '2026-06-10T10:00:00.000Z',
      status: 'scheduled',
    },
    {
      id: 's2',
      item_id: 'item-2',
      item_name: 'Essay Writing',
      venue_id: 'v1',
      venue_name: 'Stage 1',
      scheduled_start: '2026-06-10T09:30:00.000Z',
      scheduled_end: '2026-06-10T10:30:00.000Z',
      status: 'scheduled',
    },
    {
      id: 's3',
      item_id: 'item-3',
      item_name: 'Quiz Final',
      venue_id: 'v2',
      venue_name: 'Stage 2',
      scheduled_start: '2026-06-10T09:15:00.000Z',
      scheduled_end: '2026-06-10T10:15:00.000Z',
      status: 'scheduled',
    },
  ];

  const participantsByItem = new Map<string, { id: string; name: string }[]>([
    ['item-1', [{ id: 'p1', name: 'Amina K' }]],
    ['item-2', [{ id: 'p2', name: 'Bilal M' }]],
    ['item-3', [{ id: 'p1', name: 'Amina K' }]],
  ]);

  const conflicts = detectScheduleConflicts(schedules, participantsByItem);
  assert.equal(conflicts.length, 2);
  assert.ok(conflicts.some((c) => c.kind === 'venue' && c.overlapMinutes === 30));
  assert.ok(conflicts.some((c) => c.kind === 'participant' && c.affectedParticipants.includes('Amina K')));

  const shifted = findNextFreeSlotForSchedule(schedules[1], schedules, participantsByItem, 10);
  const afterShift = schedules.map((s) => (s.id === 's2' ? { ...s, ...shifted } : s));
  const remainingVenueConflicts = detectScheduleConflicts(afterShift, participantsByItem).filter(
    (c) => c.kind === 'venue',
  );
  assert.equal(remainingVenueConflicts.length, 0);
});

test('generateClashFreePlan assigns non-overlapping venues and respects shared participants', () => {
  const participantsByItem = new Map<string, { id: string; name: string }[]>([
    ['i1', [{ id: 'p1', name: 'Shared Candidate' }]],
    ['i2', [{ id: 'p1', name: 'Shared Candidate' }]],
    ['i3', [{ id: 'p2', name: 'Other Candidate' }]],
  ]);

  const proposals = generateClashFreePlan({
    unscheduledItems: [
      { id: 'i1', name: 'Item One', duration_minutes: 45 },
      { id: 'i2', name: 'Item Two', duration_minutes: 45 },
      { id: 'i3', name: 'Item Three', duration_minutes: 45 },
    ],
    venues: [
      { id: 'v1', name: 'Main Stage' },
      { id: 'v2', name: 'Auditorium' },
    ],
    existingSchedules: [],
    participantsByItem,
    startDateIso: '2026-07-01',
    startHour: 9,
    endHour: 18,
    slotDurationMinutes: 45,
    bufferMinutes: 15,
  });

  assert.equal(proposals.length, 3);
  assert.ok(proposals.every((p) => p.clashFree));

  const asSlots: ScheduleSlotInput[] = proposals.map((p, idx) => ({
    id: `gen-${idx}`,
    item_id: p.item.id,
    item_name: p.item.name,
    venue_id: p.venue.id,
    venue_name: p.venue.name,
    scheduled_start: p.scheduled_start,
    scheduled_end: p.scheduled_end,
    status: 'scheduled',
  }));
  const postConflicts = detectScheduleConflicts(asSlots, participantsByItem);
  assert.equal(postConflicts.length, 0);
});

test('QR certificate, ID card, and ready-to-go form HTML builders embed inline SVG QR and escape untrusted XSS payloads', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  const url = buildVerifyUrl('certificate', 'res-1234', 'https://festevent.pages.dev/');
  assert.equal(url, 'https://festevent.pages.dev/verify?type=certificate&id=res-1234');

  const qrSvg = renderInlineQrSvg(url, 80);
  assert.ok(qrSvg.startsWith('<svg ') && qrSvg.includes('<path d="M'));

  const certHtml = buildCertificatePrintHtml(
    [
      {
        id: '12345678-aaaa-bbbb-cccc-1234567890ab',
        participantName: 'Zara <img src=x onerror=alert(1)>',
        chestNumber: '104',
        organisationName: 'Unit "Alpha"',
        categoryCode: 'sen',
        itemName: 'Elocution',
        awardKind: 'achievement',
        rank: 1,
        grade: 'A',
      },
    ],
    {
      festivalName: 'Sahityotsav <script>evil()</script>',
      subtitle: 'Official Award',
      template: 'classic_gold',
      signatoryLeft: 'Director',
      signatoryRight: 'Convener',
      issueDate: '2026-07-01',
      origin: 'https://festevent.pages.dev',
    },
  );
  assert.ok(certHtml.includes('<svg '));
  assert.ok(certHtml.includes('1st Place'));
  assert.ok(!certHtml.includes('<script>evil()</script>'));
  assert.ok(!certHtml.includes('<img src=x onerror=alert(1)>'));

  const idHtml = buildIdCardsPrintHtml(
    [
      {
        id: 'part-9999',
        fullName: 'Omar <b>Bold</b>',
        codeNumber: '205',
        roleLabel: 'Participant',
        organisationName: 'North Zone',
        categoryCode: 'jun',
        accentColor: 'red;background:url(javascript:alert(1))',
      },
    ],
    {
      festivalName: 'District Fest',
      subtitle: 'PASS',
      origin: 'https://festevent.pages.dev',
    },
  );
  assert.ok(idHtml.includes('<svg '));
  assert.ok(!idHtml.includes('<b>Bold</b>'));
  assert.ok(!idHtml.includes('javascript:alert'));

  assert.equal(READY_FESTIVAL_FORMS.length, 5);
  const formHtml = buildReadyFestivalFormHtml('appeal_form', 'Fest <script>x</script>');
  assert.ok(formHtml.includes('FORMAL JURY APPEAL APPLICATION'));
  assert.ok(!formHtml.includes('<script>x</script>'));
});
