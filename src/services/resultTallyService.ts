import { apiClient } from '../core/config/apiClient';
import {
  normalizeWinnerEntries,
  normalizeWorkflowStage,
  summarizeProgramEntries,
  type CanonicalWorkflowStage,
  type DbTallyTeamStandingRow,
  type ReconciliationStatus,
  type SourceType,
  type StagedProgramDraft,
  type StagedProgramResult,
  type StagedWinnerEntry,
  type WorkflowStage,
} from '../core/utils/resultTallyEngine';

function hydrateStagedProgram(raw: Record<string, any>): StagedProgramResult {
  let rawEntries: Partial<StagedWinnerEntry>[] = [];
  if (Array.isArray(raw.entries_json)) {
    rawEntries = raw.entries_json;
  } else if (typeof raw.entries_json === 'string' && raw.entries_json.trim()) {
    try {
      const parsed = JSON.parse(raw.entries_json);
      if (Array.isArray(parsed)) rawEntries = parsed;
    } catch {
      rawEntries = [];
    }
  }

  const entries = normalizeWinnerEntries(rawEntries);
  const summary = summarizeProgramEntries(entries);
  const stage: CanonicalWorkflowStage = normalizeWorkflowStage(raw.workflow_stage);
  const status: ReconciliationStatus =
    raw.reconciliation_status === 'verified' || raw.reconciliation_status === 'flagged'
      ? raw.reconciliation_status
      : 'pending';
  const source: SourceType =
    raw.source_type === 'bulk_import' || raw.source_type === 'festival_results'
      ? raw.source_type
      : 'manual';

  return {
    id: String(raw.id || ''),
    tenant_id: String(raw.tenant_id || ''),
    festival_id: String(raw.festival_id || ''),
    item_id: raw.item_id ? String(raw.item_id) : null,
    item_code: String(raw.item_code || ''),
    item_name: String(raw.item_name || 'Untitled Program'),
    item_name_ml: String(raw.item_name_ml || ''),
    category_name: String(raw.category_name || 'General'),
    is_group: Boolean(raw.is_group),
    entries_json: entries,
    total_points: typeof raw.total_points === 'number' ? raw.total_points : summary.total_points,
    winner_count: typeof raw.winner_count === 'number' ? raw.winner_count : summary.winner_count,
    workflow_stage: stage,
    tally_order: Number.isFinite(Number(raw.tally_order)) ? Number(raw.tally_order) : 0,
    reconciliation_status: status,
    reconciliation_notes: String(raw.reconciliation_notes || ''),
    source_type: source,
    batch_label: String(raw.batch_label || ''),
    created_by: raw.created_by ? String(raw.created_by) : null,
    moved_to_tally_at: raw.moved_to_tally_at ? String(raw.moved_to_tally_at) : null,
    reconciled_at: raw.reconciled_at ? String(raw.reconciled_at) : null,
    created_at: String(raw.created_at || ''),
    updated_at: String(raw.updated_at || ''),
  };
}

function stagePriority(stage: WorkflowStage): number {
  const normalized = normalizeWorkflowStage(stage);
  if (normalized === 'published') return 0;
  if (normalized === 'tally_staging') return 1;
  return 2;
}

function deduplicateProgramsByItemId(programs: StagedProgramResult[]): StagedProgramResult[] {
  const byItemId = new Map<string, StagedProgramResult>();
  const withoutItemId: StagedProgramResult[] = [];

  for (const prog of programs) {
    const itemId = prog.item_id ? prog.item_id.trim() : '';
    if (!itemId) {
      withoutItemId.push(prog);
      continue;
    }
    const existing = byItemId.get(itemId);
    if (!existing) {
      byItemId.set(itemId, prog);
      continue;
    }
    const existingPrio = stagePriority(existing.workflow_stage);
    const nextPrio = stagePriority(prog.workflow_stage);
    if (
      nextPrio < existingPrio ||
      (nextPrio === existingPrio && (prog.updated_at || '') > (existing.updated_at || ''))
    ) {
      byItemId.set(itemId, prog);
    }
  }

  return [...byItemId.values(), ...withoutItemId];
}

export const resultTallyService = {
  async listStagedResults(tenantId: string, festivalId: string): Promise<StagedProgramResult[]> {
    const { data, error } = await apiClient
      .from('staged_program_results')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('festival_id', festivalId)
      .order('updated_at', { ascending: false });

    if (error) {
      throw new Error(error.message || 'Failed to load pre-saved program results.');
    }

    const rows = Array.isArray(data) ? data : [];
    return deduplicateProgramsByItemId(
      rows.map((row) => hydrateStagedProgram(row as Record<string, any>)),
    );
  },

  async syncFestivalResults(
    tenantId: string,
    festivalId: string,
  ): Promise<{
    synced_count: number;
    programs: StagedProgramResult[];
    team_standings?: DbTallyTeamStandingRow[];
  }> {
    const { data, error } = await apiClient.rpc('sync_festival_results_to_tally', {
      p_festival_id: festivalId,
    });

    if (error || !data) {
      // Graceful fallback if the worker endpoint is still deploying
      const fallback = await resultTallyService.listStagedResults(tenantId, festivalId);
      return { synced_count: 0, programs: fallback };
    }

    const rows = Array.isArray((data as any).programs) ? (data as any).programs : [];
    const standings = Array.isArray((data as any).team_standings)
      ? ((data as any).team_standings as DbTallyTeamStandingRow[])
      : undefined;
    return {
      synced_count: Number((data as any).synced_count ?? 0),
      programs: deduplicateProgramsByItemId(
        rows.map((row: Record<string, any>) => hydrateStagedProgram(row)),
      ),
      team_standings: standings,
    };
  },

  async getLiveTeamStandings(
    festivalId: string,
  ): Promise<{
    team_standings: DbTallyTeamStandingRow[];
    waiting_count: number;
    staging_count: number;
    published_count: number;
  } | null> {
    try {
      const { data, error } = await apiClient.rpc('get_tally_live_team_standings', {
        p_festival_id: festivalId,
      });
      if (error || !data || !Array.isArray((data as any).team_standings)) {
        return null;
      }
      return {
        team_standings: (data as any).team_standings as DbTallyTeamStandingRow[],
        waiting_count: Number((data as any).waiting_count ?? 0),
        staging_count: Number((data as any).staging_count ?? 0),
        published_count: Number((data as any).published_count ?? 0),
      };
    } catch {
      return null;
    }
  },

  async transitionProgramsStage(
    festivalId: string,
    stagedIds: string[],
    targetStage: 'waiting_list' | 'tally_staging',
    nextTallyOrderStart = 1,
  ): Promise<{
    programs: StagedProgramResult[];
    team_standings?: DbTallyTeamStandingRow[];
  }> {
    if (stagedIds.length === 0) {
      return { programs: [] };
    }

    try {
      const { data, error } = await apiClient.rpc('transition_tally_program_stage', {
        p_festival_id: festivalId,
        p_staged_ids: stagedIds,
        p_target_stage: targetStage,
      });

      if (!error && data && Array.isArray((data as any).programs)) {
        const rows = (data as any).programs as Record<string, any>[];
        const standings = Array.isArray((data as any).team_standings)
          ? ((data as any).team_standings as DbTallyTeamStandingRow[])
          : undefined;
        return {
          programs: rows.map((row) => hydrateStagedProgram(row)),
          team_standings: standings,
        };
      }
    } catch {
      // Fall back to direct table update if worker RPC is not yet deployed
    }

    // Direct table fallback (also keeps order deterministic)
    const updated: StagedProgramResult[] = [];
    let orderCursor = nextTallyOrderStart;
    for (const id of stagedIds) {
      if (targetStage === 'tally_staging') {
        const row = await resultTallyService.moveToActiveTally(id, orderCursor);
        orderCursor += 1;
        updated.push(row);
      } else {
        const row = await resultTallyService.returnToVault(id);
        updated.push(row);
      }
    }
    return { programs: updated };
  },

  async publishPrograms(
    festivalId: string,
    stagedIds: string[],
  ): Promise<{
    published_count: number;
    published_results_count: number;
    manual_only_count: number;
    programs: StagedProgramResult[];
    team_standings?: DbTallyTeamStandingRow[];
  }> {
    const { data, error } = await apiClient.rpc('publish_tally_programs', {
      p_festival_id: festivalId,
      p_staged_ids: stagedIds,
    });

    if (error || !data) {
      throw new Error(error?.message || 'Could not publish tallied program results.');
    }

    const rows = Array.isArray((data as any).programs) ? (data as any).programs : [];
    const standings = Array.isArray((data as any).team_standings)
      ? ((data as any).team_standings as DbTallyTeamStandingRow[])
      : undefined;
    return {
      published_count: Number((data as any).published_count ?? rows.length),
      published_results_count: Number((data as any).published_results_count ?? 0),
      manual_only_count: Number((data as any).manual_only_count ?? 0),
      programs: rows.map((row: Record<string, any>) => hydrateStagedProgram(row)),
      team_standings: standings,
    };
  },

  async unpublishProgram(
    festivalId: string,
    stagedId: string,
    targetStage: 'tally_staging' | 'waiting_list' = 'tally_staging',
  ): Promise<{
    program: StagedProgramResult | null;
    team_standings?: DbTallyTeamStandingRow[];
  }> {
    const { data, error } = await apiClient.rpc('unpublish_tally_program', {
      p_festival_id: festivalId,
      p_staged_id: stagedId,
      p_target_stage: targetStage,
    });

    if (error || !data) {
      throw new Error(error?.message || 'Could not unpublish program result.');
    }

    const rawProgram = (data as any).program;
    let hydrated = rawProgram ? hydrateStagedProgram(rawProgram as Record<string, any>) : null;
    let standings = Array.isArray((data as any).team_standings)
      ? ((data as any).team_standings as DbTallyTeamStandingRow[])
      : undefined;

    // Backwards-compatible safeguard if an older worker always returns tally_staging
    if (targetStage === 'waiting_list' && hydrated && hydrated.workflow_stage !== 'waiting_list') {
      const moved = await resultTallyService.transitionProgramsStage(
        festivalId,
        [stagedId],
        'waiting_list',
      );
      if (moved.programs[0]) hydrated = moved.programs[0];
      if (moved.team_standings) standings = moved.team_standings;
    }

    return {
      program: hydrated,
      team_standings: standings,
    };
  },

  async preSaveBatch(
    tenantId: string,
    festivalId: string,
    drafts: StagedProgramDraft[],
    createdBy?: string | null,
  ): Promise<StagedProgramResult[]> {
    if (drafts.length === 0) return [];

    const now = new Date().toISOString();
    const payloadRows = drafts.map((draft) => {
      const normalizedEntries = normalizeWinnerEntries(draft.entries);
      const summary = summarizeProgramEntries(normalizedEntries);
      return {
        tenant_id: tenantId,
        festival_id: festivalId,
        item_id: draft.item_id || null,
        item_code: (draft.item_code || '').trim(),
        item_name: draft.item_name.trim(),
        item_name_ml: (draft.item_name_ml || '').trim(),
        category_name: (draft.category_name || 'General').trim() || 'General',
        is_group: Boolean(draft.is_group),
        entries_json: normalizedEntries,
        total_points: summary.total_points,
        winner_count: summary.winner_count,
        workflow_stage: 'waiting_list' as WorkflowStage,
        tally_order: 0,
        reconciliation_status: 'pending' as ReconciliationStatus,
        reconciliation_notes: (draft.reconciliation_notes || '').trim(),
        source_type: draft.source_type || 'manual',
        batch_label: (draft.batch_label || '').trim(),
        created_by: createdBy || null,
        created_at: now,
        updated_at: now,
      };
    });

    // Chunk writes to handle large pre-save batches cleanly (25 per batch)
    const inserted: StagedProgramResult[] = [];
    const chunkSize = 25;
    for (let i = 0; i < payloadRows.length; i += chunkSize) {
      const chunk = payloadRows.slice(i, i + chunkSize);
      const { data, error } = await apiClient
        .from('staged_program_results')
        .insert(chunk)
        .select('*');
      if (error) {
        throw new Error(error.message || 'Failed to pre-save program results.');
      }
      const chunkRows = Array.isArray(data) ? data : [];
      inserted.push(...chunkRows.map((row) => hydrateStagedProgram(row as Record<string, any>)));
    }
    return inserted;
  },

  async moveToActiveTally(
    id: string,
    nextTallyOrder: number,
  ): Promise<StagedProgramResult> {
    const now = new Date().toISOString();
    const { data, error } = await apiClient
      .from('staged_program_results')
      .update({
        workflow_stage: 'tally_staging',
        tally_order: nextTallyOrder,
        moved_to_tally_at: now,
        updated_at: now,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to move program result to Tally Staging.');
    }
    return hydrateStagedProgram(data as Record<string, any>);
  },

  async returnToVault(id: string): Promise<StagedProgramResult> {
    const now = new Date().toISOString();
    const { data, error } = await apiClient
      .from('staged_program_results')
      .update({
        workflow_stage: 'waiting_list',
        tally_order: 0,
        moved_to_tally_at: null,
        updated_at: now,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to move program result back to Waiting List.');
    }
    return hydrateStagedProgram(data as Record<string, any>);
  },

  async updateReconciliation(
    id: string,
    payload: {
      reconciliation_status?: ReconciliationStatus;
      reconciliation_notes?: string;
    },
  ): Promise<StagedProgramResult> {
    const now = new Date().toISOString();
    const updates: Record<string, unknown> = {
      updated_at: now,
    };
    if (payload.reconciliation_status !== undefined) {
      updates.reconciliation_status = payload.reconciliation_status;
      updates.reconciled_at = payload.reconciliation_status === 'verified' ? now : null;
    }
    if (payload.reconciliation_notes !== undefined) {
      updates.reconciliation_notes = payload.reconciliation_notes;
    }

    const { data, error } = await apiClient
      .from('staged_program_results')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to update reconciliation state.');
    }
    return hydrateStagedProgram(data as Record<string, any>);
  },

  async updateProgramResult(
    id: string,
    draft: StagedProgramDraft,
    festivalId?: string,
  ): Promise<StagedProgramResult> {
    const now = new Date().toISOString();
    const normalizedEntries = normalizeWinnerEntries(draft.entries);
    const summary = summarizeProgramEntries(normalizedEntries);

    try {
      const { data: rpcData, error: rpcError } = await apiClient.rpc(
        'update_tally_program_result',
        {
          p_staged_id: id,
          p_festival_id: festivalId || null,
          p_item_id: draft.item_id ?? null,
          p_item_code: (draft.item_code || '').trim(),
          p_item_name: draft.item_name.trim(),
          p_item_name_ml: (draft.item_name_ml || '').trim(),
          p_category_name: (draft.category_name || 'General').trim() || 'General',
          p_is_group: Boolean(draft.is_group),
          p_entries_json: normalizedEntries,
          p_batch_label: (draft.batch_label || '').trim(),
          p_reconciliation_notes: (draft.reconciliation_notes || '').trim(),
        },
      );
      if (!rpcError && rpcData && (rpcData as any).program) {
        return hydrateStagedProgram((rpcData as any).program as Record<string, any>);
      }
    } catch {
      // Fall back to direct table update if worker RPC is not yet deployed
    }

    const { data, error } = await apiClient
      .from('staged_program_results')
      .update({
        item_id: draft.item_id ?? null,
        item_code: (draft.item_code || '').trim(),
        item_name: draft.item_name.trim(),
        item_name_ml: (draft.item_name_ml || '').trim(),
        category_name: (draft.category_name || 'General').trim() || 'General',
        is_group: Boolean(draft.is_group),
        entries_json: normalizedEntries,
        total_points: summary.total_points,
        winner_count: summary.winner_count,
        batch_label: (draft.batch_label || '').trim(),
        reconciliation_notes: (draft.reconciliation_notes || '').trim(),
        updated_at: now,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to update staged program result.');
    }
    return hydrateStagedProgram(data as Record<string, any>);
  },

  async deleteStagedResult(id: string): Promise<void> {
    const { error } = await apiClient
      .from('staged_program_results')
      .delete()
      .eq('id', id);

    if (error) {
      throw new Error(error.message || 'Failed to delete staged program result.');
    }
  },
};
