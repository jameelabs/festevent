import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatParticipantTeamName,
  isTeamScopedFestival,
  resolveAssignableOrganisations,
  resolveRootOrganisation,
  type AssignableOrganisationCandidate,
} from '../src/core/utils/resolveAssignableOrganisations';

test('resolveRootOrganisation ignores child units that share the tenant_id', () => {
  const tenantId = 'tenant-1';
  const orgs: AssignableOrganisationCandidate[] = [
    // Alphabetically first child team sharing tenant_id!
    { id: 'team-alpha', name: 'Alpha Unit', org_type: 'unit', parent_id: 'root-sector', tenant_id: tenantId },
    { id: 'team-beta', name: 'Beta Unit', org_type: 'unit', parent_id: 'root-sector', tenant_id: tenantId },
    { id: 'root-sector', name: 'North Sector', org_type: 'sector', parent_id: null, tenant_id: tenantId },
  ];

  const root = resolveRootOrganisation(orgs, tenantId);
  assert.equal(root?.id, 'root-sector');

  const assignable = resolveAssignableOrganisations(orgs, tenantId, {
    chestNumberTemplate: 'team',
    festivalLevel: 'sector',
  });
  assert.deepEqual(
    assignable.map((o) => o.id),
    ['team-alpha', 'team-beta'],
  );
});

test('resolveAssignableOrganisations returns child teams with distinct or null tenant_id', () => {
  const tenantId = 'tenant-root';
  const orgs: AssignableOrganisationCandidate[] = [
    { id: 'root-div', name: 'West Division', org_type: 'division', parent_id: null, tenant_id: tenantId },
    { id: 'child-1', name: 'Unit One', org_type: 'unit', parent_id: 'root-div', tenant_id: 'tenant-child-1' },
    { id: 'child-2', name: 'Unit Two', org_type: 'unit', parent_id: 'root-div', tenant_id: null },
    { id: 'archived-1', name: 'Old Unit', org_type: 'unit', parent_id: 'root-div', tenant_id: null, archived_at: '2026-01-01T00:00:00Z' },
  ];

  const assignable = resolveAssignableOrganisations(orgs, tenantId, {
    festivalLevel: 'division',
  });
  assert.deepEqual(
    assignable.map((o) => o.id),
    ['child-1', 'child-2'],
  );
});

test('resolveAssignableOrganisations falls back to nested units when division has sector intermediaries', () => {
  const tenantId = 'tenant-div';
  const orgs: AssignableOrganisationCandidate[] = [
    { id: 'root-div', name: 'Central Division', org_type: 'division', parent_id: null, tenant_id: tenantId },
    { id: 'unit-a', name: 'Unit A', org_type: 'unit', parent_id: 'sector-x', tenant_id: 'tenant-a' },
    { id: 'unit-b', name: 'Unit B', org_type: 'unit', parent_id: 'sector-x', tenant_id: null },
  ];

  const assignable = resolveAssignableOrganisations(orgs, tenantId, {
    chestNumberTemplate: 'team',
  });
  assert.deepEqual(
    assignable.map((o) => o.id),
    ['unit-a', 'unit-b'],
  );
});

test('resolveAssignableOrganisations returns all active orgs for non-team-scoped festivals', () => {
  const orgs: AssignableOrganisationCandidate[] = [
    { id: 'campus-1', name: 'Main Campus', org_type: 'campus', parent_id: null, tenant_id: 't1' },
    { id: 'club-1', name: 'Arts Club', org_type: 'unit', parent_id: 'campus-1', tenant_id: 't1' },
  ];

  assert.equal(isTeamScopedFestival({ chestNumberTemplate: 'category', festivalLevel: 'campus' }), false);
  const assignable = resolveAssignableOrganisations(orgs, 't1', {
    chestNumberTemplate: 'category',
    festivalLevel: 'campus',
  });
  assert.deepEqual(assignable.map((o) => o.id), ['campus-1', 'club-1']);
});

test('resolveAssignableOrganisations returns empty array when scoped festival only has root org', () => {
  const orgs: AssignableOrganisationCandidate[] = [
    { id: 'root-sector', name: 'Solo Sector', org_type: 'sector', parent_id: null, tenant_id: 't1' },
  ];

  const assignable = resolveAssignableOrganisations(orgs, 't1', {
    festivalLevel: 'sector',
  });
  assert.deepEqual(assignable, []);
});

test('formatParticipantTeamName falls back from joined organisations.name to org_name', () => {
  assert.equal(formatParticipantTeamName({ organisations: { name: 'Team Alpha' }, org_name: 'Cached' }), 'Team Alpha');
  assert.equal(formatParticipantTeamName({ organisations: null, org_name: 'Team Beta' }), 'Team Beta');
  assert.equal(formatParticipantTeamName({ organisations: null, org_name: null }), '—');
});
