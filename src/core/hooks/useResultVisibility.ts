import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { resultVisibilityService, ResultStatus } from '../../services/resultVisibilityService';
import { LEADERBOARD_QUERY_KEYS } from '../../constants/leaderboard';

export const useResultVisibility = (
  tenantId?: string | null,
  festivalId?: string | null,
  options?: { enabled?: boolean },
) => {
  const queryClient = useQueryClient();
  const queryKey = LEADERBOARD_QUERY_KEYS.festivalResults(tenantId, festivalId);

  const results = useQuery({
    queryKey,
    queryFn: () => resultVisibilityService.listFestivalResults(tenantId, festivalId),
    enabled: options?.enabled !== false && (!!festivalId || !!tenantId),
  });

  const invalidateAll = () => {
    // Invalidate all festival-results caches (including core-item-count in Leaderboard Studio header)
    queryClient.invalidateQueries({ queryKey });
    queryClient.invalidateQueries({ queryKey: ['festival-results'] });
    queryClient.invalidateQueries({ queryKey: ['admin-item-results-filtered'] });
    queryClient.invalidateQueries({ queryKey: ['staged-program-results'] });
    queryClient.invalidateQueries({ queryKey: ['tally-live-team-standings'] });
    queryClient.invalidateQueries({ queryKey: ['smart-announcer-recommendations', tenantId, festivalId] });
    // Invalidate admin leaderboard and ALL variants of public-leaderboard (prefix match)
    // This covers: public page (no params), unit-rankings (tenant+festival), admin layout
    queryClient.invalidateQueries({ queryKey: ['admin-leaderboard'] });
    queryClient.invalidateQueries({ queryKey: ['category-trophy-admin-public', tenantId, festivalId] });
    queryClient.invalidateQueries({
      predicate: (query) =>
        Array.isArray(query.queryKey) &&
        (query.queryKey[0] === 'public-leaderboard' || query.queryKey[0] === 'public-published-results'),
    });
  };

  const updateVisibility = useMutation({
    mutationFn: ({ resultId, status }: { resultId: string; status: ResultStatus }) =>
      resultVisibilityService.updateResultVisibility(resultId, status),
    onSuccess: invalidateAll,
  });

  const bulkUpdateVisibility = useMutation({
    mutationFn: ({ resultIds, status }: { resultIds: string[]; status: ResultStatus }) =>
      resultVisibilityService.bulkUpdateResultVisibility(resultIds, status),
    onSuccess: invalidateAll,
  });

  return {
    results: results.data ?? [],
    error: results.error,
    isLoading: results.isLoading,
    isRefetching: results.isRefetching,
    refetch: results.refetch,
    updateVisibility,
    bulkUpdateVisibility,
  };
};
