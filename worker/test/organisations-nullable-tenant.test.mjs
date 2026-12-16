import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ORGANISATIONS_NULLABLE_TENANT_MIGRATION_STATEMENTS,
  ensureOrganisationsTenantIdNullable,
  generateTemporaryPassword,
  isOrganisationsTenantNotNullError,
  resolveOrganisationInsertTenantId,
  slugifyTenantSubdomain,
} from '../src/utils/organisations.ts';

test('isOrganisationsTenantNotNullError detects D1 NOT NULL constraint failures on organisations.tenant_id', () => {
  assert.equal(
    isOrganisationsTenantNotNullError(
      new Error('D1_ERROR: NOT NULL constraint failed: organisations.tenant_id: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_NOTNULL)'),
    ),
    true,
  );
  assert.equal(
    isOrganisationsTenantNotNullError(new Error('NOT NULL constraint failed: organisations.name')),
    false,
  );
  assert.equal(isOrganisationsTenantNotNullError(null), false);
});

test('resolveOrganisationInsertTenantId keeps global superadmin organisations unlinked (null) unless explicit', () => {
  const superAdmin = { tenant_id: 'fe-tenant-0001', is_superadmin: true };

  assert.equal(
    resolveOrganisationInsertTenantId({
      row: { name: 'Kerala State', org_type: 'state', parent_id: null },
      authUser: superAdmin,
    }),
    null,
  );

  assert.equal(
    resolveOrganisationInsertTenantId({
      row: { name: 'Explicit Tenant Org', org_type: 'unit', tenant_id: 'tenant-xyz' },
      authUser: superAdmin,
    }),
    'tenant-xyz',
  );
});

test('resolveOrganisationInsertTenantId inherits parent or user tenant_id for non-superadmin users', () => {
  const tenantAdmin = { tenant_id: 'tenant-alpha', is_superadmin: false };

  assert.equal(
    resolveOrganisationInsertTenantId({
      row: { name: 'Emerald Unit', org_type: 'unit', parent_id: 'parent-1' },
      authUser: tenantAdmin,
      parentTenantId: 'tenant-parent',
    }),
    'tenant-parent',
  );

  assert.equal(
    resolveOrganisationInsertTenantId({
      row: { name: 'Emerald Unit', org_type: 'unit' },
      authUser: tenantAdmin,
      parentTenantId: null,
    }),
    'tenant-alpha',
  );
});

test('ensureOrganisationsTenantIdNullable runs table rebuild only when tenant_id has notnull=1', async () => {
  const executedBatches = [];
  const makeMockDb = (notnull) => ({
    prepare(sql) {
      return {
        sql,
        bind() {
          return this;
        },
        async all() {
          if (sql.includes('PRAGMA table_info')) {
            return { results: [{ name: 'id', notnull: 1 }, { name: 'tenant_id', notnull }] };
          }
          return { results: [] };
        },
        async first() {
          return null;
        },
        async run() {
          return { success: true };
        },
      };
    },
    async batch(stmts) {
      executedBatches.push(stmts.map((s) => s.sql));
      return stmts.map(() => ({ results: [], success: true }));
    },
  });

  const migrated = await ensureOrganisationsTenantIdNullable(makeMockDb(1));
  assert.equal(migrated, true);
  assert.equal(executedBatches.length, 1);
  assert.equal(executedBatches[0].length, ORGANISATIONS_NULLABLE_TENANT_MIGRATION_STATEMENTS.length);
  assert.ok(executedBatches[0][0].includes('PRAGMA defer_foreign_keys = ON'));

  const alreadyNullable = await ensureOrganisationsTenantIdNullable(makeMockDb(0));
  assert.equal(alreadyNullable, false);
  assert.equal(executedBatches.length, 1, 'Should not rebuild when tenant_id is already nullable');
});

test('generateTemporaryPassword produces strong mixed-character passwords', () => {
  const p1 = generateTemporaryPassword();
  const p2 = generateTemporaryPassword();
  assert.equal(p1.length, 14);
  assert.notEqual(p1, p2);
  assert.match(p1, /[A-Z]/);
  assert.match(p1, /[a-z]/);
  assert.match(p1, /[2-9]/);
  assert.match(p1, /[@#$%&*!]/);
});

test('slugifyTenantSubdomain produces clean URL-safe slugs', () => {
  assert.equal(slugifyTenantSubdomain('Malabar Arts & Fest 2026!', 'a1b2c3d4'), 'malabar-arts-fest-2026-a1b2c3');
  assert.equal(slugifyTenantSubdomain('   ', '99ff00'), 'festival-99ff00');
});
