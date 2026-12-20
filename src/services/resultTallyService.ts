import { apiClient } from '../core/config/apiClient';
import {
  normalizeWinnerEntries,
  summarizeProgramEntries,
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
  const stage: WorkflowStage =
    raw.workflow_stage === 'active_tally'
      ? 'active_tally'
      : raw.workflow_stage === 'published'
        ? 'published'
        : 'vault';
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
    return rows.map((row) => hydrateStagedProgram(row as Record<string, any>));
  },

  async syncFestivalResults(
    tenantId: string,
    festivalId: string,
  ): Promise<{ synced_count: number; programs: StagedProgramResult[] }> {
    const { data, error } = await apiClient.rpc('sync_festival_results_to_tally', {
      p_festival_id: festivalId,
    });

    if (error || !data) {
      // Graceful fallback if the worker endpoint is still deploying
      const fallback = await resultTallyService.listStagedResults(tenantId, festivalId);
      return { synced_count: 0, programs: fallback };
    }

    const rows = Array.isArray((data as any).programs) ? (data as any).programs : [];
    return {
      synced_count: Number((data as any).synced_count ?? 0),
      programs: rows.map((row: Record<string, any>) => hydrateStagedProgram(row)),
    };
  },

  async publishPrograms(
    festivalId: string,
    stagedIds: string[],
  ): Promise<{
    published_count: number;
    published_results_count: number;
    manual_only_count: number;
    programs: StagedProgramResult[];
  }> {
    const { data, error } = await apiClient.rpc('publish_tally_programs', {
      p_festival_id: festivalId,
      p_staged_ids: stagedIds,
    });

    if (error || !data) {
      throw new Error(error?.message || 'Could not publish tallied program results.');
    }

    const rows = Array.isArray((data as any).programs) ? (data as any).programs : [];
    return {
      published_count: Number((data as any).published_count ?? rows.length),
      published_results_count: Number((data as any).published_results_count ?? 0),
      manual_only_count: Number((data as any).manual_only_count ?? 0),
      programs: rows.map((row: Record<string, any>) => hydrateStagedProgram(row)),
    };
  },

  async unpublishProgram(
    festivalId: string,
    stagedId: string,
  ): Promise<StagedProgramResult | null> {
    const { data, error } = await apiClient.rpc('unpublish_tally_program', {
      p_festival_id: festivalId,
      p_staged_id: stagedId,
    });

    if (error || !data) {
      throw new Error(error?.message || 'Could not move program back to the Tally Area.');
    }

    const program = (data as any).program;
    return program ? hydrateStagedProgram(program as Record<string, any>) : null;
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
        workflow_stage: 'vault' as WorkflowStage,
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
        workflow_stage: 'active_tally',
        tally_order: nextTallyOrder,
        moved_to_tally_at: now,
        updated_at: now,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to move program result to Active Tally.');
    }
    return hydrateStagedProgram(data as Record<string, any>);
  },

  async returnToVault(id: string): Promise<StagedProgramResult> {
    const now = new Date().toISOString();
    const { data, error } = await apiClient
      .from('staged_program_results')
      .update({
        workflow_stage: 'vault',
        tally_order: 0,
        moved_to_tally_at: null,
        updated_at: now,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to return program result to Pre-Saved Vault.');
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
  ): Promise<StagedProgramResult> {
    const now = new Date().toISOString();
    const normalizedEntries = normalizeWinnerEntries(draft.entries);
    const summary = summarizeProgramEntries(normalizedEntries);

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
