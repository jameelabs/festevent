import test from 'node:test';
import assert from 'node:assert/strict';

import {
  listFestivalAppeals,
  resolveFestivalAppeal,
  submitFestivalAppeal,
  verifyCredentialQr,
  type FestivalAppealRow,
} from '../../../../worker/src/utils/appealsAndVerify';

function createMockDb() {
  const appeals: FestivalAppealRow[] = [];
  const assignments = new Map<string, string>([['tl-user-1', 'org-alpha']]);
  const orgNames = new Map<string, string>([['org-alpha', 'Alpha Unit']]);
  const publishedResults = new Map<string, Record<string, unknown>>([
    [
      'res-uuid-1',
      {
        result_id: 'res-uuid-1',
        participant_name: 'Fathima N',
        chest_number: '112',
        category_code: 'sen',
        organisation_name: 'Alpha Unit',
        festival_name: 'Sahityotsav 2026',
        item_name: 'Malayalam Speech',
        rank: 1,
        grade: 'A',
        points_awarded: 10,
        published_at: '2026-06-15T10:00:00.000Z',
      },
    ],
  ]);
  const participants = new Map<string, Record<string, unknown>>([
    [
      'part-uuid-1',
      {
        participant_id: 'part-uuid-1',
        participant_name: 'Rashid K',
        chest_number: '209',
        category_code: 'jun',
        organisation_name: 'Beta Unit',
        festival_name: 'Sahityotsav 2026',
      },
    ],
  ]);

  const db: any = {
    prepare(query: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async run() {
          if (query.startsWith('INSERT INTO festival_appeals')) {
            appeals.push({
              id: String(bound[0]),
              appeal_code: String(bound[1]),
              tenant_id: String(bound[2]),
              festival_id: String(bound[3]),
              organisation_id: (bound[4] as string | null) ?? null,
              organisation_name: (bound[5] as string | null) ?? null,
              item_id: (bound[6] as string | null) ?? null,
              item_name: String(bound[7]),
              participant_id: (bound[8] as string | null) ?? null,
              participant_name: (bound[9] as string | null) ?? null,
              chest_number: (bound[10] as string | null) ?? null,
              reason: String(bound[11]),
              fee_receipt_ref: (bound[12] as string | null) ?? null,
              status: 'pending',
              resolution_note: null,
              submitted_by: (bound[13] as string | null) ?? null,
              submitted_by_role: (bound[14] as string | null) ?? null,
              resolved_by: null,
              resolved_at: null,
              created_at: String(bound[15]),
              updated_at: String(bound[16]),
            });
          } else if (query.startsWith('UPDATE festival_appeals')) {
            const targetId = String(bound[5]);
            const existing = appeals.find((a) => a.id === targetId);
            if (existing) {
              existing.status = bound[0] as FestivalAppealRow['status'];
              existing.resolution_note = (bound[1] as string | null) ?? null;
              existing.resolved_by = (bound[2] as string | null) ?? null;
              existing.resolved_at = (bound[3] as string | null) ?? null;
              existing.updated_at = String(bound[4]);
            }
          }
          return { success: true, meta: { changes: 1 } };
        },
        async first<T = Record<string, unknown>>() {
          if (query.includes('FROM team_leader_assignments')) {
            const orgId = assignments.get(String(bound[0]));
            return (orgId ? { organisation_id: orgId } : null) as T | null;
          }
          if (query.includes('FROM organisations')) {
            const name = orgNames.get(String(bound[0]));
            return (name ? { name } : null) as T | null;
          }
          if (query.includes('FROM festival_appeals WHERE id = ?')) {
            return (appeals.find((a) => a.id === String(bound[0])) ?? null) as T | null;
          }
          if (query.includes('FROM results r')) {
            return (publishedResults.get(String(bound[0])) ?? null) as T | null;
          }
          if (query.includes('FROM participants p')) {
            return (participants.get(String(bound[0])) ?? null) as T | null;
          }
          return null;
        },
        async all<T = Record<string, unknown>>() {
          if (query.includes('FROM festival_appeals WHERE')) {
            const tenantId = String(bound[0]);
            let rows = appeals.filter((a) => a.tenant_id === tenantId);
            if (query.includes('(organisation_id = ? OR submitted_by = ?)')) {
              const orgId = String(bound[bound.length - 2]);
              const userId = String(bound[bound.length - 1]);
              rows = rows.filter((a) => a.organisation_id === orgId || a.submitted_by === userId);
            }
            return { results: rows as unknown as T[] };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
    async batch(statements: { run: () => Promise<unknown> }[]) {
      return Promise.all(statements.map((s) => s.run()));
    },
    async exec() {
      return {};
    },
  };

  return { db, appeals };
}

test('Appeals workflow enforces authentication, tenant isolation, team-leader scoping, and admin-only decisions', async () => {
  const { db } = createMockDb();

  const teamLeader: any = {
    id: 'tl-user-1',
    email: 'leader@alpha.test',
    role: 'team_leader',
    tenant_id: 'tenant-1',
    is_superadmin: false,
  };
  const admin: any = {
    id: 'admin-1',
    email: 'admin@tenant1.test',
    role: 'admin',
    tenant_id: 'tenant-1',
    is_superadmin: false,
  };
  const otherTenantAdmin: any = {
    id: 'admin-2',
    email: 'admin@tenant2.test',
    role: 'admin',
    tenant_id: 'tenant-2',
    is_superadmin: false,
  };

  await assert.rejects(
    () => submitFestivalAppeal(db, null, { p_festival_id: 'fest-1', p_item_name: 'Speech', p_reason: 'Check score' }),
    /Authentication required/,
  );

  const created = await submitFestivalAppeal(db, teamLeader, {
    p_tenant_id: 'tenant-1',
    p_festival_id: 'fest-1',
    p_item_name: 'Malayalam Speech',
    p_participant_name: 'Fathima N',
    p_chest_number: '112',
    p_reason: 'Timer stopped early during the second minute.',
    p_fee_receipt_ref: 'REC-104',
  });
  assert.equal(created.status, 'pending');
  assert.equal(created.organisation_id, 'org-alpha');
  assert.equal(created.organisation_name, 'Alpha Unit');
  assert.ok(created.appeal_code.startsWith('APL-'));

  await assert.rejects(
    () =>
      submitFestivalAppeal(db, otherTenantAdmin, {
        p_tenant_id: 'tenant-1',
        p_festival_id: 'fest-1',
        p_item_name: 'Speech',
        p_reason: 'Unauthorized cross-tenant appeal attempt',
      }),
    /Not authorized/,
  );

  await assert.rejects(
    () =>
      resolveFestivalAppeal(db, teamLeader, {
        p_appeal_id: created.id,
        p_status: 'approved',
        p_resolution_note: 'Self approval should fail',
      }),
    /Only Festival Admins/,
  );

  await assert.rejects(
    () =>
      resolveFestivalAppeal(db, otherTenantAdmin, {
        p_appeal_id: created.id,
        p_status: 'rejected',
        p_resolution_note: 'Cross tenant decision should fail',
      }),
    /Not authorized/,
  );

  await assert.rejects(
    () =>
      resolveFestivalAppeal(db, admin, {
        p_appeal_id: created.id,
        p_status: 'approved',
        p_resolution_note: '',
      }),
    /resolution note/,
  );

  const resolved = await resolveFestivalAppeal(db, admin, {
    p_appeal_id: created.id,
    p_status: 'approved',
    p_resolution_note: 'Verified stage video; re-evaluation granted.',
  });
  assert.equal(resolved.status, 'approved');
  assert.equal(resolved.resolved_by, 'admin-1');
  assert.ok(resolved.resolved_at);

  const visibleToLeader = await listFestivalAppeals(db, teamLeader, { p_tenant_id: 'tenant-1' });
  assert.equal(visibleToLeader.length, 1);
  assert.equal(visibleToLeader[0].status, 'approved');
});

test('verifyCredentialQr verifies published certificates and participant ID cards without exposing private data', async () => {
  const { db } = createMockDb();

  const cert = await verifyCredentialQr(db, { p_type: 'certificate', p_id: 'res-uuid-1' });
  assert.equal(cert.verified, true);
  assert.equal(cert.type, 'certificate');
  assert.equal(cert.participant_name, 'Fathima N');
  assert.equal(cert.rank, 1);
  assert.equal(cert.grade, 'A');
  assert.ok(cert.code.startsWith('CERT-'));

  const idCard = await verifyCredentialQr(db, { p_type: 'id_card', p_id: 'part-uuid-1' });
  assert.equal(idCard.verified, true);
  assert.equal(idCard.type, 'id_card');
  assert.equal(idCard.participant_name, 'Rashid K');
  assert.equal(idCard.chest_number, '209');
  assert.ok(idCard.code.startsWith('ID-'));

  const unknown = await verifyCredentialQr(db, { p_type: 'certificate', p_id: 'non-existent-id' });
  assert.equal(unknown.verified, false);
  assert.equal(unknown.participant_name, null);
});
