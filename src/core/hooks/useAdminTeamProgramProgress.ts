import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/core/config/apiClient';
import { buildAdminTeamProgramProgressRows, type TeamProgressRowShape } from '@/core/utils/dataVisibility';

export type AdminTeamProgramProgressRow = TeamProgressRowShape;

export const adminTeamProgramProgressQueryKey = (
  festivalId: string | null | undefined,
  tenantId?: string | null,
  actorId?: string | null,
) => ['admin-team-program-progress', festivalId, tenantId, actorId] as const;

async function loadDirectTeamProgramProgress(
  festivalId: string,
  tenantId?: string | null,
): Promise<AdminTeamProgramProgressRow[]> {
  const [teamsRes, orgsRes, itemsRes, partsRes, regsRes, compRes, intakeRes] = await Promise.all([
    apiClient.from('festival_teams').select('*').eq('festival_id', festivalId).then((r) => (r.error ? { data: [], error: r.error } : r), () => ({ data: [], error: null })),
    tenantId
      ? apiClient.from('organisations').select('*').eq('tenant_id', tenantId).then((r) => (r.error ? { data: [], error: r.error } : r), () => ({ data: [], error: null }))
      : Promise.resolve({ data: [], error: null }),
    apiClient.from('items').select('*').eq('festival_id', festivalId).then((r) => (r.error ? { data: [], error: r.error } : r), () => ({ data: [], error: null })),
    apiClient.from('participants').select('*').eq('festival_id', festivalId).then((r) => (r.error ? { data: [], error: r.error } : r), () => ({ data: [], error: null })),
    apiClient.from('registrations').select('*').eq('festival_id', festivalId).then((r) => (r.error ? { data: [], error: r.error } : r), () => ({ data: [], error: null })),
    apiClient.from('team_leader_program_completions').select('*').eq('festival_id', festivalId).then((r) => (r.error ? { data: [], error: r.error } : r), () => ({ data: [], error: null })),
    apiClient.from('program_intake_status').select('*').eq('festival_id', festivalId).then((r) => (r.error ? { data: [], error: r.error } : r), () => ({ data: [], error: null })),
  ]);

  const activeTeams = ((teamsRes.data as Record<string, unknown>[]) ?? []).filter(
    (t) => t.is_active === undefined || t.is_active === null || t.is_active === true || Number(t.is_active) === 1,
  );

  return buildAdminTeamProgramProgressRows({
    festivalTeams: activeTeams,
    organisations: (orgsRes.data as Record<string, unknown>[]) ?? [],
    items: (itemsRes.data as Record<string, unknown>[]) ?? [],
    participants: (partsRes.data as Record<string, unknown>[]) ?? [],
    registrations: (regsRes.data as Record<string, unknown>[]) ?? [],
    completions: (compRes.data as Record<string, unknown>[]) ?? [],
    intakeStatuses: (intakeRes.data as Record<string, unknown>[]) ?? [],
  });
}

export function useAdminTeamProgramProgress(
  festivalId: string | null | undefined,
  tenantId?: string | null,
  actorId?: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: adminTeamProgramProgressQueryKey(festivalId, tenantId, actorId),
    enabled: enabled && !!festivalId,
    staleTime: 0,
    refetchOnMount: true,
    queryFn: async () => {
      let rpcRows: AdminTeamProgramProgressRow[] | null = null;
      let rpcError: Error | null = null;
      try {
        const { data, error } = await apiClient.rpc('get_admin_team_program_progress', {
          p_festival_id: festivalId!,
        });
        if (error) rpcError = new Error(error.message);
        else if (Array.isArray(data)) rpcRows = data as AdminTeamProgramProgressRow[];
      } catch (err) {
        rpcError = err instanceof Error ? err : new Error('Failed to load team progress');
      }

      const rpcHasAssigned = (rpcRows ?? []).some((row) => row.item_id && Number(row.assigned_count) > 0);
      if (!rpcError && rpcRows && rpcHasAssigned) {
        return rpcRows;
      }

      // Self-heal if RPC returned 0 assigned counts (e.g., registrations with NULL organisation_id
      // or group-only assignments on an older deployed Worker) or encountered an error.
      try {
        const directRows = await loadDirectTeamProgramProgress(festivalId!, tenantId);
        const directHasAssigned = directRows.some((row) => row.item_id && Number(row.assigned_count) > 0);
        if (directHasAssigned || !rpcRows || rpcRows.length === 0) {
          return directRows;
        }
        return rpcRows;
      } catch {
        if (rpcRows) return rpcRows;
        throw rpcError ?? new Error('Failed to load team progress');
      }
    },
  });
}
