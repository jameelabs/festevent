import type { QueryClient } from '@tanstack/react-query';

export type SyncDatasetKind =
  | 'participants'
  | 'items'
  | 'venues'
  | 'schedules'
  | 'registrations'
  | 'organisations'
  | 'all';

const DATASET_QUERY_PREFIXES: Record<Exclude<SyncDatasetKind, 'all'>, readonly string[]> = {
  participants: [
    'participants',
    'participant',
    'participantRegistrations',
    'festivalRegistrations',
    'program-cards',
    'program-detail',
    'program-comparison-options',
    'admin-team-program-progress',
    'team-leader-participants',
    'team-leader-programs',
    'team-leader-assignments',
    'reports',
    'adminDashboard',
  ],
  items: [
    'items',
    'active-items',
    'selectable-items',
    'festival-categories',
    'program-cards',
    'program-detail',
    'program-intake-statuses',
    'program-comparison-options',
    'admin-team-program-progress',
    'team-leader-programs',
    'schedules',
    'chance-sheet-active-schedules',
    'stage-management-schedules',
    'reports',
    'adminDashboard',
  ],
  venues: [
    'venues',
    'schedules',
    'stage-management-venues',
    'stage-management-schedules',
    'stage-management-context',
    'public-schedules',
    'reports',
    'adminDashboard',
  ],
  schedules: [
    'schedules',
    'schedule-available-dates',
    'chance-sheet-active-schedules',
    'scheduleRegistrations',
    'stage-management-schedules',
    'stage-management-venues',
    'stage-management-context',
    'public-schedules',
    'reports',
    'adminDashboard',
  ],
  registrations: [
    'festivalRegistrations',
    'participantRegistrations',
    'itemRegistrations',
    'scheduleRegistrations',
    'participants',
    'program-cards',
    'program-detail',
    'program-intake-statuses',
    'program-comparison-options',
    'admin-team-program-progress',
    'team-leader-programs',
    'team-leader-participants',
    'reports',
    'adminDashboard',
  ],
  organisations: [
    'organisations',
    'childOrganisations',
    'participants',
    'program-detail',
    'admin-team-program-progress',
    'team-leader-assignments',
    'team-leader-programs',
    'team-leader-participants',
    'reports',
    'adminDashboard',
  ],
};

/**
 * Invalidates every React Query cache that reads or renders dropdowns / lists
 * derived from the mutated dataset(s), ensuring bulk imports and single-item
 * mutations sync immediately across Programs & Entries, Participants, Schedules,
 * Stage Management, Reports, Team Leader Portal, and Dashboard.
 */
export async function invalidateFestivalCaches(
  queryClient: QueryClient,
  datasets: SyncDatasetKind[] = ['all'],
): Promise<void> {
  const prefixes = new Set<string>();
  const expanded: Exclude<SyncDatasetKind, 'all'>[] = datasets.includes('all')
    ? ['participants', 'items', 'venues', 'schedules', 'registrations', 'organisations']
    : (datasets as Exclude<SyncDatasetKind, 'all'>[]);

  for (const dataset of expanded) {
    const keys = DATASET_QUERY_PREFIXES[dataset];
    if (!keys) continue;
    for (const key of keys) prefixes.add(key);
  }

  await Promise.all(
    Array.from(prefixes).map((prefix) =>
      queryClient.invalidateQueries({ queryKey: [prefix] }),
    ),
  );
}
