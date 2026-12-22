import { apiClient } from '../core/config/apiClient';
import {
  buildProgramPageFromRows,
  hydrateProgramParticipants,
  isItemActiveFlag,
  mergeProgramPageOptions,
  normalizeRpcFilterParam,
  parseCategoryCodes,
} from '../core/utils/dataVisibility';

export type ProgramItem = { id: string; item_code: string; item_name_en?: string; item_name_ml?: string; category_codes?: string[] | string | null; participation_type?: string; item_type?: string | null; max_participants_per_team?: number | null; gender?: string | null; is_active?: boolean; group_min_members?: number | null; group_max_members?: number | null };
export type ProgramCard = { item: ProgramItem; category: string; kind: 'participant' | 'general_team'; is_complete: boolean; has_result?: boolean; result_count?: number; assigned_count: number; over_limit_teams: number };
export type ProgramPage = { cards: ProgramCard[]; total: number; section_total: number; completed: number; options: { type: string[]; stage: string[]; category: string[] } };
export type ProgramComparisonOption = { item_id: string; item_code: string; item_name: string; category: string; kind: 'individual' | 'group' };
export type ProgramParticipantComparison = {
  participant_id: string;
  participant_name: string;
  chest_number: string | null;
  program_count: number;
  programs: { item_id: string; item_code: string; item_name: string; category: string; kind: 'individual' | 'group'; group_member: boolean }[];
};
export const programCacheOptions = { staleTime: 10_000, refetchInterval: false as const, refetchOnWindowFocus: false, refetchOnReconnect: true, refetchOnMount: true };
// Details are still fetched only when opened; stale cached details refresh on that explicit open.
export const programDetailCacheOptions = { ...programCacheOptions, staleTime: 5_000, refetchOnMount: true };

async function loadDirectProgramPage(input: {
  tenantId: string;
  festivalId: string;
  section: string;
  search: string;
  type: string;
  stage: string;
  status: string;
  category: string;
  page: number;
}, signal?: AbortSignal): Promise<ProgramPage> {
  let itemsReq = apiClient.from('items').select('*').eq('festival_id', input.festivalId);
  let regsReq = apiClient
    .from('registrations')
    .select('id, item_id, participant_id, organisation_id, entry_kind, status, participants:participants!registrations_participant_id_fkey(category_code, organisation_id)')
    .eq('festival_id', input.festivalId);
  let intakeReq = apiClient
    .from('program_intake_status')
    .select('item_id, category_code, entry_kind, is_complete')
    .eq('festival_id', input.festivalId);

  let resultsReq = apiClient
    .from('results')
    .select('id, item_id, registration_id, published, result_status')
    .eq('festival_id', input.festivalId);

  if (signal) {
    itemsReq = itemsReq.abortSignal(signal);
    regsReq = regsReq.abortSignal(signal);
    intakeReq = intakeReq.abortSignal(signal);
    resultsReq = resultsReq.abortSignal(signal);
  }

  const [itemsRes, regsRes, intakeRes, resultsRes] = await Promise.all([
    itemsReq,
    regsReq.then((r) => r, () => ({ data: [], error: null })),
    intakeReq.then((r) => r, () => ({ data: [], error: null })),
    resultsReq.then((r) => r, () => ({ data: [], error: null })),
  ]);

  if (itemsRes.error) throw itemsRes.error;

  const fallbackRegs = regsRes.error
    ? (await apiClient.from('registrations').select('id, item_id, participant_id, organisation_id, entry_kind, status').eq('festival_id', input.festivalId)).data ?? []
    : (regsRes.data ?? []);

  return buildProgramPageFromRows({
    items: (itemsRes.data as Record<string, unknown>[]) ?? [],
    registrations: fallbackRegs as Record<string, unknown>[],
    intakeStatuses: intakeRes.error ? [] : ((intakeRes.data as Record<string, unknown>[]) ?? []),
    results: resultsRes.error ? [] : ((resultsRes.data as Record<string, unknown>[]) ?? []),
    section: input.section,
    search: input.search,
    type: input.type,
    stage: input.stage,
    status: input.status,
    category: input.category,
    page: input.page,
  });
}

function normalizeProgramPageCards(page: ProgramPage): ProgramPage {
  const normalizedCards = (page.cards ?? []).map((card) => ({
    ...card,
    item: {
      ...card.item,
      category_codes: parseCategoryCodes(card.item?.category_codes),
    },
  }));
  return mergeProgramPageOptions({
    ...page,
    cards: normalizedCards,
  });
}

export const programReadService = {
  async viewerProgramsPage(input: { linkId: string; pin: string; section: string; search: string; type: string; stage: string; status: string; category: string; page: number }): Promise<ProgramPage> {
    const { data, error } = await apiClient.rpc('festival_readonly_programs_page', {
      p_link_id: input.linkId,
      p_pin: input.pin,
      p_section: normalizeRpcFilterParam(input.section),
      p_search: input.search.trim(),
      p_type: normalizeRpcFilterParam(input.type),
      p_stage: normalizeRpcFilterParam(input.stage),
      p_status: normalizeRpcFilterParam(input.status),
      p_category: normalizeRpcFilterParam(input.category),
      p_page: input.page,
    });
    if (error) throw error;
    if (data?.status !== 'ok') throw new Error(data?.status === 'locked' ? 'Too many incorrect PIN attempts. Try again later.' : 'Viewer access is unavailable.');
    return normalizeProgramPageCards(data.page as ProgramPage);
  },
  async viewerProgramDetail(linkId: string, pin: string, itemId: string, category: string): Promise<any[]> {
    const { data, error } = await apiClient.rpc('festival_readonly_program_detail', {
      p_link_id: linkId, p_pin: pin, p_item_id: itemId, p_category: normalizeRpcFilterParam(category) ?? category,
    });
    if (error) throw error;
    if (data?.status !== 'ok') throw new Error(data?.status === 'locked' ? 'Too many incorrect PIN attempts. Try again later.' : 'Viewer access is unavailable.');
    return data.rows as any[];
  },
  async page(input: { tenantId: string; festivalId: string; section: string; search: string; type: string; stage: string; status: string; category: string; page: number }, signal?: AbortSignal): Promise<ProgramPage> {
    const normalizedSection = normalizeRpcFilterParam(input.section);
    let rpcPage: ProgramPage | null = null;
    let rpcError: any = null;

    try {
      let request = apiClient.rpc('admin_program_cards_page', {
        p_tenant_id: input.tenantId,
        p_festival_id: input.festivalId,
        p_section: normalizedSection,
        p_search: input.search.trim(),
        p_type: normalizeRpcFilterParam(input.type),
        p_stage: normalizeRpcFilterParam(input.stage),
        p_status: normalizeRpcFilterParam(input.status),
        p_category: normalizeRpcFilterParam(input.category),
        p_page: input.page,
      });
      if (signal) request = request.abortSignal(signal);
      const { data, error } = await request;
      if (error) rpcError = error;
      else if (data && typeof data === 'object') rpcPage = data as ProgramPage;
    } catch (err) {
      rpcError = err;
    }

    const rpcHasCards = (rpcPage?.cards?.length ?? 0) > 0;
    const rpcHasSectionItems = Number(rpcPage?.section_total ?? 0) > 0;
    const rpcMissingOptions =
      (rpcPage?.options?.category?.length ?? 0) === 0 ||
      (rpcPage?.options?.stage?.length ?? 0) === 0;
    const normalizedStatus = normalizeRpcFilterParam(input.status)?.toLowerCase() ?? null;
    const isExtendedStatusFilter =
      normalizedStatus === 'result_uploaded' ||
      normalizedStatus === 'result_pending' ||
      normalizedStatus === 'result uploaded' ||
      normalizedStatus === 'result pending' ||
      normalizedStatus === 'participants_assigned' ||
      normalizedStatus === 'no_participants_assigned' ||
      normalizedStatus === 'registration_open' ||
      normalizedStatus === 'registration_closed';
    const rpcMissingResultFlag =
      rpcHasCards && rpcPage!.cards.some((card) => typeof card.has_result !== 'boolean');

    // Self-heal when deployed Worker rejects null/'all' section, drops bulk-imported items,
    // omits filter dropdown options, omits result-upload flags, uses an older status filter
    // contract, or returns an RPC error.
    if (
      rpcError ||
      !rpcPage ||
      !rpcHasSectionItems ||
      (!rpcHasCards && !input.search.trim() && !isExtendedStatusFilter) ||
      rpcMissingOptions ||
      rpcMissingResultFlag ||
      isExtendedStatusFilter
    ) {
      try {
        const directPage = await loadDirectProgramPage(input, signal);
        if (
          rpcError ||
          !rpcPage ||
          rpcMissingResultFlag ||
          isExtendedStatusFilter ||
          (!rpcHasCards && directPage.cards.length > 0) ||
          (!rpcHasSectionItems && directPage.section_total > 0)
        ) {
          return directPage;
        }
        // RPC returned cards, but supplement any missing dropdown options from direct rows
        return normalizeProgramPageCards({
          ...rpcPage,
          options: {
            type: Array.from(new Set([...(rpcPage.options?.type ?? []), ...directPage.options.type])).sort((a, b) => a.localeCompare(b)),
            stage: Array.from(new Set([...(rpcPage.options?.stage ?? []), ...directPage.options.stage])).sort((a, b) => a.localeCompare(b)),
            category: Array.from(new Set([...(rpcPage.options?.category ?? []), ...directPage.options.category])).sort((a, b) => a.localeCompare(b)),
          },
        });
      } catch (directError) {
        if (rpcPage) return normalizeProgramPageCards(rpcPage);
        throw rpcError ?? directError;
      }
    }

    return normalizeProgramPageCards(rpcPage);
  },
  async detail(tenantId: string, festivalId: string, itemId: string, category: string, includeEligible: boolean, signal?: AbortSignal): Promise<{ participants: any[]; registrations: any[]; organisation_ids: string[] }> {
    let rpcData: { participants: any[]; registrations: any[]; organisation_ids: string[] } | null = null;
    let rpcError: any = null;

    try {
      let request = apiClient.rpc('admin_program_detail', {
        p_tenant_id: tenantId,
        p_festival_id: festivalId,
        p_item_id: itemId,
        p_category: normalizeRpcFilterParam(category) ?? category,
        p_include_eligible: includeEligible,
      });
      if (signal) request = request.abortSignal(signal);
      const { data, error } = await request;
      if (error) rpcError = error;
      else if (data && typeof data === 'object') rpcData = data as { participants: any[]; registrations: any[]; organisation_ids: string[] };
    } catch (err) {
      rpcError = err;
    }

    // Always supplement with direct festival participants & item registrations when assigning
    // or when RPC returns empty/errors so bulk-imported participants (organisation_id NULL,
    // JUN/SEN aliases, boys/male genders, GEN items) are never dropped.
    const shouldHydrateDirect =
      Boolean(rpcError) ||
      !rpcData ||
      includeEligible ||
      (rpcData.participants?.length ?? 0) === 0;

    if (!shouldHydrateDirect && rpcData) {
      return rpcData;
    }

    try {
      let participantsReq = apiClient
        .from('participants')
        .select('*')
        .eq('festival_id', festivalId);
      let regsReq = apiClient
        .from('registrations')
        .select('*')
        .eq('festival_id', festivalId)
        .eq('item_id', itemId);
      let orgsReq = apiClient
        .from('organisations')
        .select('id, name, org_type, archived_at')
        .eq('tenant_id', tenantId);

      if (signal) {
        participantsReq = participantsReq.abortSignal(signal);
        regsReq = regsReq.abortSignal(signal);
        orgsReq = orgsReq.abortSignal(signal);
      }

      const [participantsRes, regsRes, orgsRes] = await Promise.all([
        participantsReq,
        regsReq,
        orgsReq.then((r) => r, () => ({ data: [], error: null })),
      ]);

      if (participantsRes.error && rpcError) throw rpcError;

      const directParticipants = (participantsRes.data as Record<string, unknown>[]) ?? [];
      const directRegs = (regsRes.data as Record<string, unknown>[]) ?? [];
      const orgRows = ((orgsRes.data as Record<string, unknown>[]) ?? []).filter((o) => !o?.archived_at);

      const mergedParticipants = hydrateProgramParticipants(
        (rpcData?.participants as Record<string, unknown>[]) ?? [],
        directParticipants,
        orgRows,
      );

      const regMap = new Map<string, any>();
      for (const reg of directRegs) {
        if (reg?.id) regMap.set(String(reg.id), reg);
      }
      for (const reg of rpcData?.registrations ?? []) {
        if (reg?.id) regMap.set(String(reg.id), { ...(regMap.get(String(reg.id)) ?? {}), ...reg });
      }

      const orgIdSet = new Set<string>([
        ...(rpcData?.organisation_ids ?? []).map(String),
        ...orgRows.map((o) => String(o.id)).filter(Boolean),
        ...mergedParticipants.map((p) => (p.organisation_id ? String(p.organisation_id) : '')).filter(Boolean),
      ]);

      return {
        participants: mergedParticipants,
        registrations: Array.from(regMap.values()),
        organisation_ids: Array.from(orgIdSet),
      };
    } catch (directError) {
      if (rpcData) return rpcData;
      throw rpcError ?? directError;
    }
  },
  async comparisonOptions(tenantId: string, festivalId: string): Promise<ProgramComparisonOption[]> {
    let rpcRows: ProgramComparisonOption[] = [];
    let rpcError: any = null;
    try {
      const { data, error } = await apiClient.rpc('admin_program_comparison_options', {
        p_tenant_id: tenantId,
        p_festival_id: festivalId,
      });
      if (error) rpcError = error;
      else if (Array.isArray(data)) rpcRows = data as ProgramComparisonOption[];
    } catch (err) {
      rpcError = err;
    }

    if (!rpcError && rpcRows.length > 0) return rpcRows;

    const { data: items, error: itemsError } = await apiClient
      .from('items')
      .select('id, item_code, item_name_en, item_name_ml, category_codes, participation_type, is_active')
      .eq('festival_id', festivalId);
    if (itemsError) {
      if (rpcError) throw rpcError;
      return rpcRows;
    }

    const fallbackOptions: ProgramComparisonOption[] = [];
    for (const item of (items as any[]) ?? []) {
      if (!item?.id || !isItemActiveFlag(item.is_active)) continue;
      const ptype = String(item.participation_type ?? '').trim().toLowerCase();
      const kind: 'individual' | 'group' = ptype === 'group' || ptype === 'general_team' ? 'group' : 'individual';
      const codes = parseCategoryCodes(item.category_codes);
      const categories = kind === 'group' ? [codes[0] || 'GENERAL'] : (codes.length ? codes : ['GENERAL']);
      for (const category of categories) {
        fallbackOptions.push({
          item_id: String(item.id),
          item_code: String(item.item_code ?? ''),
          item_name: String(item.item_name_en || item.item_name_ml || item.item_code || 'Program'),
          category,
          kind,
        });
      }
    }
    return fallbackOptions.sort((a, b) => a.item_name.localeCompare(b.item_name));
  },
  async compareParticipants(tenantId: string, festivalId: string, programs: Pick<ProgramComparisonOption, 'item_id' | 'category'>[]): Promise<ProgramParticipantComparison[]> {
    const { data, error } = await apiClient.rpc('admin_program_participant_comparison', {
      p_tenant_id: tenantId,
      p_festival_id: festivalId,
      p_programs: programs,
    });
    if (error) throw error;
    return (data ?? []) as ProgramParticipantComparison[];
  },
  async viewerComparisonOptions(linkId: string, pin: string): Promise<ProgramComparisonOption[]> {
    const { data, error } = await apiClient.rpc('festival_readonly_program_comparison', {
      p_link_id: linkId, p_pin: pin, p_mode: 'options', p_programs: [],
    });
    if (error) throw error;
    if (data?.status !== 'ok') throw new Error(data?.status === 'locked' ? 'Too many incorrect PIN attempts. Try again later.' : 'Viewer access is unavailable.');
    return data.rows as ProgramComparisonOption[];
  },
  async viewerCompareParticipants(linkId: string, pin: string, programs: Pick<ProgramComparisonOption, 'item_id' | 'category'>[]): Promise<ProgramParticipantComparison[]> {
    const { data, error } = await apiClient.rpc('festival_readonly_program_comparison', {
      p_link_id: linkId, p_pin: pin, p_mode: 'compare', p_programs: programs,
    });
    if (error) throw error;
    if (data?.status !== 'ok') throw new Error(data?.status === 'locked' ? 'Too many incorrect PIN attempts. Try again later.' : 'Viewer access is unavailable.');
    return data.rows as ProgramParticipantComparison[];
  },
};
