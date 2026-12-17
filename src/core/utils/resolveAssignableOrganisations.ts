export interface AssignableOrganisationCandidate {
  id: string;
  name?: string | null;
  org_type?: string | null;
  parent_id?: string | null;
  tenant_id?: string | null;
  archived_at?: string | null;
}

export function isTeamScopedFestival(options?: {
  chestNumberTemplate?: string | null;
  festivalLevel?: string | null;
}): boolean {
  const festivalLevel = String(options?.festivalLevel || '').trim().toLowerCase();
  return (
    options?.chestNumberTemplate === 'team' ||
    festivalLevel === 'sector' ||
    festivalLevel === 'division'
  );
}

export function resolveRootOrganisation<T extends AssignableOrganisationCandidate>(
  organisations: readonly T[],
  tenantId?: string | null,
): T | null {
  const active = organisations.filter((organisation) => !organisation.archived_at);
  if (active.length === 0) return null;

  const isNotUnit = (organisation: T) =>
    String(organisation.org_type || '').trim().toLowerCase() !== 'unit';

  if (tenantId) {
    const exactRoot = active.find(
      (organisation) =>
        organisation.tenant_id === tenantId && !organisation.parent_id && isNotUnit(organisation),
    );
    if (exactRoot) return exactRoot;

    const tenantTopLevel = active.find(
      (organisation) => organisation.tenant_id === tenantId && !organisation.parent_id,
    );
    if (tenantTopLevel) return tenantTopLevel;
  }

  const anyTopLevelNonUnit = active.find(
    (organisation) => !organisation.parent_id && isNotUnit(organisation),
  );
  if (anyTopLevelNonUnit) return anyTopLevelNonUnit;

  const anyTopLevel = active.find((organisation) => !organisation.parent_id);
  if (anyTopLevel) return anyTopLevel;

  if (tenantId) {
    const tenantNonUnit = active.find(
      (organisation) => organisation.tenant_id === tenantId && isNotUnit(organisation),
    );
    if (tenantNonUnit) return tenantNonUnit;

    const tenantFallback = active.find((organisation) => organisation.tenant_id === tenantId);
    if (tenantFallback) return tenantFallback;
  }

  return active[0] ?? null;
}

export function resolveAssignableOrganisations<T extends AssignableOrganisationCandidate>(
  organisations: readonly T[],
  tenantId?: string | null,
  options?: {
    chestNumberTemplate?: string | null;
    festivalLevel?: string | null;
    scopedToTeamsOnly?: boolean;
  },
): T[] {
  const active = organisations.filter((organisation) => !organisation.archived_at);
  if (active.length === 0) return [];

  const scoped = options?.scopedToTeamsOnly ?? isTeamScopedFestival(options);
  if (!scoped) return active;

  const rootOrganisation = resolveRootOrganisation(active, tenantId);
  if (rootOrganisation) {
    const directChildren = active.filter(
      (organisation) => organisation.parent_id === rootOrganisation.id,
    );
    if (directChildren.length > 0) return directChildren;
  }

  const childOrUnitOrganisations = active.filter(
    (organisation) =>
      organisation.id !== rootOrganisation?.id &&
      (Boolean(organisation.parent_id) ||
        String(organisation.org_type || '').trim().toLowerCase() === 'unit'),
  );
  if (childOrUnitOrganisations.length > 0) return childOrUnitOrganisations;

  if (rootOrganisation) {
    const nonRootOrganisations = active.filter(
      (organisation) => organisation.id !== rootOrganisation.id,
    );
    if (nonRootOrganisations.length > 0) return nonRootOrganisations;
  }

  return [];
}

export function formatParticipantTeamName(participant: {
  organisations?: { name?: string | null } | null;
  org_name?: string | null;
} | null | undefined, fallback = '—'): string {
  const joinedName = String(participant?.organisations?.name || '').trim();
  if (joinedName) return joinedName;
  const cachedName = String(participant?.org_name || '').trim();
  if (cachedName) return cachedName;
  return fallback;
}
