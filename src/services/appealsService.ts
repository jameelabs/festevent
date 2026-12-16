import { apiClient } from '@/core/config/apiClient';

export type AppealStatus = 'pending' | 'under_review' | 'approved' | 'rejected';

export interface FestivalAppeal {
  id: string;
  appeal_code: string;
  tenant_id: string;
  festival_id: string;
  organisation_id: string | null;
  organisation_name: string | null;
  item_id: string | null;
  item_name: string;
  participant_id: string | null;
  participant_name: string | null;
  chest_number: string | null;
  reason: string;
  fee_receipt_ref: string | null;
  status: AppealStatus;
  resolution_note: string | null;
  submitted_by: string | null;
  submitted_by_role: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export const appealsService = {
  async list(params: {
    tenantId?: string | null;
    festivalId?: string | null;
    organisationId?: string | null;
    status?: AppealStatus | 'all';
  }): Promise<FestivalAppeal[]> {
    const { data, error } = await apiClient.rpc('list_festival_appeals', {
      p_tenant_id: params.tenantId ?? null,
      p_festival_id: params.festivalId ?? null,
      p_organisation_id: params.organisationId ?? null,
      p_status: params.status && params.status !== 'all' ? params.status : null,
    });
    if (error) throw new Error(error.message || 'Unable to load appeals.');
    return Array.isArray(data) ? (data as FestivalAppeal[]) : [];
  },

  async submit(params: {
    tenantId?: string | null;
    festivalId: string;
    organisationId?: string | null;
    organisationName?: string | null;
    itemId?: string | null;
    itemName: string;
    participantId?: string | null;
    participantName?: string | null;
    chestNumber?: string | null;
    reason: string;
    feeReceiptRef?: string | null;
  }): Promise<FestivalAppeal> {
    const { data, error } = await apiClient.rpc('submit_festival_appeal', {
      p_tenant_id: params.tenantId ?? null,
      p_festival_id: params.festivalId,
      p_organisation_id: params.organisationId ?? null,
      p_organisation_name: params.organisationName ?? null,
      p_item_id: params.itemId ?? null,
      p_item_name: params.itemName,
      p_participant_id: params.participantId ?? null,
      p_participant_name: params.participantName ?? null,
      p_chest_number: params.chestNumber ?? null,
      p_reason: params.reason,
      p_fee_receipt_ref: params.feeReceiptRef ?? null,
    });
    if (error) throw new Error(error.message || 'Unable to submit appeal.');
    return data as FestivalAppeal;
  },

  async resolve(params: {
    appealId: string;
    status: AppealStatus;
    resolutionNote: string;
  }): Promise<FestivalAppeal> {
    const { data, error } = await apiClient.rpc('resolve_festival_appeal', {
      p_appeal_id: params.appealId,
      p_status: params.status,
      p_resolution_note: params.resolutionNote,
    });
    if (error) throw new Error(error.message || 'Unable to update appeal.');
    return data as FestivalAppeal;
  },

  async delete(appealId: string): Promise<void> {
    const { error } = await apiClient.rpc('delete_festival_appeal', {
      p_appeal_id: appealId,
    });
    if (error) throw new Error(error.message || 'Unable to delete appeal.');
  },
};
