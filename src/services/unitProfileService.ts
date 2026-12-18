import { apiClient } from '../core/config/apiClient';
import {
  buildTeamProgramSummary,
  normalizePublicUnitProfilePayload,
  type UnitProgramSummary,
} from '../core/utils/dataVisibility';

export type { UnitProgramSummary };

export type UnitParticipantRow = {
  id: string;
  name: string;
  chest_number: string;
  category_code: string;
  profile_slug: string | null;
  status: string;
  photo_url: string | null;
  registrations: {
    id: string;
    status: string;
    item_id: string;
    is_group_registration?: boolean;
    item: {
      item_code?: string | null;
      name: string;
      name_ml: string | null;
      participation_type?: 'individual' | 'group';
    };
    results: {
      rank: number | null;
      grade: string | null;
      points_awarded: number | null;
    }[];
  }[];
};

export type UnitProfileData = {
  id: string;
  name: string;
  parent_id: string | null;
  tenant_id?: string | null;
  festival_id?: string | null;
  total_points?: number;
  show_competition_points_grades?: boolean;
  participants: UnitParticipantRow[];
  programs: UnitProgramSummary[];
  stats: {
    totalParticipants: number;
    totalPrograms: number;
    totalRegistrations: number;
    totalPresent: number;
    totalAbsent: number;
    totalPending: number;
    totalMissedItems?: number;
  };
};

const throwIfError = (error: { message: string } | null, dataError?: string) => {
  if (error) throw new Error(error.message);
  if (dataError) throw new Error(dataError);
};

async function hydrateDirectTeamRecords(params: {
  unitId: string;
  unitName: string | null;
  tenantId: string | null;
  festivalId: string | null;
}): Promise<{
  org?: Record<string, unknown> | null;
  participants: Record<string, unknown>[];
  registrations: Record<string, unknown>[];
  groupMembers: Record<string, unknown>[];
  items: Record<string, unknown>[];
  festivalId: string | null;
} | null> {
  try {
    const { data: sessionData } = await apiClient.auth.getSession();
    if (!sessionData?.session?.access_token) {
      return null;
    }

    let orgRecord: Record<string, unknown> | null = null;
    let tenantId = params.tenantId;
    let festivalId = params.festivalId;

    if (!tenantId || !params.unitName) {
      const { data: orgRow } = await apiClient
        .from('organisations')
        .select('id, name, parent_id, tenant_id, org_type')
        .eq('id', params.unitId)
        .maybeSingle();
      if (orgRow) {
        orgRecord = orgRow as Record<string, unknown>;
        tenantId = tenantId || (orgRow.tenant_id ? String(orgRow.tenant_id) : null);
      }
    }

    if (!festivalId && tenantId) {
      const { data: activeFest } = await apiClient
        .from('festival_calendar')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();
      if (activeFest?.id) {
        festivalId = String(activeFest.id);
      }
    }

    let partQuery = apiClient
      .from('participants')
      .select('id, tenant_id, festival_id, organisation_id, org_name, name, chest_number, category_code, profile_slug, photo_url, status, is_terminated')
      .eq('is_terminated', false)
      .limit(5000);
    if (festivalId) {
      partQuery = partQuery.eq('festival_id', festivalId);
    } else if (tenantId) {
      partQuery = partQuery.eq('tenant_id', tenantId);
    } else {
      partQuery = partQuery.eq('organisation_id', params.unitId);
    }

    let regQuery = apiClient
      .from('registrations')
      .select('id, festival_id, item_id, participant_id, group_leader_participant_id, organisation_id, status, is_group_registration, entry_kind, entry_chest_number')
      .limit(10000);
    if (festivalId) {
      regQuery = regQuery.eq('festival_id', festivalId);
    } else if (tenantId) {
      regQuery = regQuery.eq('tenant_id', tenantId);
    } else {
      regQuery = regQuery.eq('organisation_id', params.unitId);
    }

    let itemQuery = apiClient
      .from('items')
      .select('id, item_code, item_name_en, item_name_ml, category_codes, participation_type, is_active')
      .limit(5000);
    if (festivalId) {
      itemQuery = itemQuery.eq('festival_id', festivalId);
    } else if (tenantId) {
      itemQuery = itemQuery.eq('tenant_id', tenantId);
    }

    const [partsRes, regsRes, gmRes, itemsRes] = await Promise.all([
      partQuery,
      regQuery,
      apiClient.from('group_members').select('registration_id, participant_id').limit(10000),
      itemQuery,
    ]);

    if (partsRes.error && regsRes.error) {
      return null;
    }

    return {
      org: orgRecord,
      participants: Array.isArray(partsRes.data) ? (partsRes.data as Record<string, unknown>[]) : [],
      registrations: Array.isArray(regsRes.data) ? (regsRes.data as Record<string, unknown>[]) : [],
      groupMembers: Array.isArray(gmRes.data) ? (gmRes.data as Record<string, unknown>[]) : [],
      items: Array.isArray(itemsRes.data) ? (itemsRes.data as Record<string, unknown>[]) : [],
      festivalId,
    };
  } catch {
    // Direct table queries may be restricted for anonymous public visitors; RPC data remains authoritative.
    return null;
  }
}

export const unitProfileService = {
  async getUnitProfile(unitId: string): Promise<UnitProfileData | null> {
    const { data, error } = await apiClient.rpc('get_public_unit_profile', {
      p_unit_id: unitId,
      p_organisation_id: unitId,
    });

    if (error && !data) {
      // Allow fallback to direct organisation lookup for authenticated admin sessions if RPC fails
      const directFallback = await hydrateDirectTeamRecords({
        unitId,
        unitName: null,
        tenantId: null,
        festivalId: null,
      });
      if (!directFallback?.org) {
        throwIfError(error);
      }
      const org = directFallback!.org!;
      const summary = buildTeamProgramSummary({
        organisationId: unitId,
        organisationName: String(org.name ?? ''),
        participants: directFallback!.participants,
        registrations: directFallback!.registrations,
        groupMembers: directFallback!.groupMembers,
        items: directFallback!.items,
      });
      return {
        id: String(org.id ?? unitId),
        name: String(org.name ?? 'Team'),
        parent_id: org.parent_id ? String(org.parent_id) : null,
        tenant_id: org.tenant_id ? String(org.tenant_id) : null,
        festival_id: directFallback!.festivalId,
        total_points: 0,
        show_competition_points_grades: true,
        participants: summary.participants,
        programs: summary.programs,
        stats: {
          totalParticipants: summary.participants.length,
          totalPrograms: summary.programs.length,
          totalRegistrations: summary.totalRegistrations,
          totalPresent: 0,
          totalAbsent: 0,
          totalPending: 0,
          totalMissedItems: 0,
        },
      };
    }

    const normalized = data ? normalizePublicUnitProfilePayload(data) : null;
    if (!normalized) return null;

    // Supplement RPC data with direct table hydration so legacy Workers never drop
    // org_name-matched participants, participant-linked registrations, or general_team group programs.
    const direct = await hydrateDirectTeamRecords({
      unitId: normalized.id,
      unitName: normalized.name,
      tenantId: normalized.tenant_id,
      festivalId: normalized.festival_id,
    });

    const participantById = new Map<string, UnitParticipantRow>();
    for (const p of normalized.participants as any[]) {
      const pid = String(p.id ?? '');
      if (!pid) continue;
      participantById.set(pid, {
        id: pid,
        name: String(p.name ?? ''),
        chest_number: String(p.chest_number ?? ''),
        category_code: String(p.category_code ?? ''),
        profile_slug: p.profile_slug || null,
        status: String(p.status ?? 'active'),
        photo_url: p.photo_url || null,
        registrations: (p.registrations || []).map((r: any) => ({
          id: String(r.id ?? ''),
          status: String(r.status ?? 'approved'),
          item_id: String(r.item_id ?? ''),
          is_group_registration: Boolean(r.is_group_registration),
          item: {
            item_code: r.item?.item_code ?? null,
            name: String(r.item?.name ?? r.item?.item_name_en ?? r.item?.item_name_ml ?? 'Program'),
            name_ml: r.item?.name_ml ?? r.item?.item_name_ml ?? null,
            participation_type:
              r.is_group_registration || String(r.item?.participation_type ?? '').toLowerCase() === 'group'
                ? 'group'
                : 'individual',
          },
          results: Array.isArray(r.results) ? r.results : [],
        })),
      });
    }

    const programById = new Map<string, UnitProgramSummary>();
    for (const prog of normalized.programs) {
      programById.set(prog.item_id, {
        ...prog,
        category_codes: [...prog.category_codes],
        registration_ids: [...prog.registration_ids],
        participants: [...prog.participants],
        statuses: [...prog.statuses],
      });
    }

    let resolvedFestivalId = normalized.festival_id;
    let totalRegistrations = normalized.stats.totalRegistrations;

    if (direct) {
      resolvedFestivalId = resolvedFestivalId || direct.festivalId;
      const directSummary = buildTeamProgramSummary({
        organisationId: normalized.id,
        organisationName: normalized.name,
        participants: direct.participants,
        registrations: direct.registrations,
        groupMembers: direct.groupMembers,
        items: direct.items,
      });

      for (const dp of directSummary.participants) {
        const existing = participantById.get(dp.id);
        if (!existing) {
          participantById.set(dp.id, dp);
        } else {
          if (!existing.chest_number && dp.chest_number) existing.chest_number = dp.chest_number;
          if (!existing.category_code && dp.category_code) existing.category_code = dp.category_code;
          if (!existing.profile_slug && dp.profile_slug) existing.profile_slug = dp.profile_slug;
          if (!existing.photo_url && dp.photo_url) existing.photo_url = dp.photo_url;
          for (const dreg of dp.registrations) {
            const matchReg = existing.registrations.find(
              (er) => (dreg.id && er.id === dreg.id) || (dreg.item_id && er.item_id === dreg.item_id),
            );
            if (!matchReg) {
              existing.registrations.push(dreg);
            } else if (!matchReg.item.item_code && dreg.item.item_code) {
              matchReg.item.item_code = dreg.item.item_code;
            }
          }
        }
      }

      for (const dprog of directSummary.programs) {
        const existing = programById.get(dprog.item_id);
        if (!existing) {
          programById.set(dprog.item_id, dprog);
        } else {
          if (!existing.item_code && dprog.item_code) existing.item_code = dprog.item_code;
          if ((!existing.name || existing.name === 'Program') && dprog.name) existing.name = dprog.name;
          if (!existing.name_ml && dprog.name_ml) existing.name_ml = dprog.name_ml;
          if (dprog.participation_type === 'group') existing.participation_type = 'group';
          for (const code of dprog.category_codes) {
            if (!existing.category_codes.includes(code)) existing.category_codes.push(code);
          }
          for (const rid of dprog.registration_ids) {
            if (!existing.registration_ids.includes(rid)) existing.registration_ids.push(rid);
          }
          existing.registration_count = Math.max(
            existing.registration_count,
            existing.registration_ids.length,
            dprog.registration_count,
          );
          for (const pp of dprog.participants) {
            if (!existing.participants.some((x) => x.id === pp.id)) {
              existing.participants.push(pp);
            }
          }
          for (const st of dprog.statuses) {
            if (!existing.statuses.includes(st)) existing.statuses.push(st);
          }
        }
      }

      totalRegistrations = Math.max(totalRegistrations, directSummary.totalRegistrations);
    }

    const participants = Array.from(participantById.values()).sort((a, b) => {
      const chestA = a.chest_number || 'ZZZ';
      const chestB = b.chest_number || 'ZZZ';
      if (chestA !== chestB) return chestA.localeCompare(chestB, undefined, { numeric: true });
      return a.name.localeCompare(b.name);
    });

    const programs = Array.from(programById.values()).sort((a, b) => {
      const codeA = (a.item_code || '').toLowerCase();
      const codeB = (b.item_code || '').toLowerCase();
      if (codeA && codeB && codeA !== codeB) return codeA.localeCompare(codeB, undefined, { numeric: true });
      return a.name.localeCompare(b.name);
    });

    let totalMissedItems = 0;
    for (const p of participants) {
      const isParticipantRejected = p.status === 'rejected';
      for (const r of p.registrations) {
        if (isParticipantRejected || r.status === 'rejected') {
          totalMissedItems++;
        }
      }
    }

    return {
      id: normalized.id,
      name: normalized.name,
      parent_id: normalized.parent_id,
      tenant_id: normalized.tenant_id,
      festival_id: resolvedFestivalId,
      total_points: normalized.total_points,
      show_competition_points_grades: normalized.show_competition_points_grades,
      participants,
      programs,
      stats: {
        totalParticipants: participants.length,
        totalPrograms: programs.length,
        totalRegistrations: Math.max(totalRegistrations, programs.reduce((sum, p) => sum + p.registration_count, 0)),
        totalPresent: 0,
        totalAbsent: 0,
        totalPending: 0,
        totalMissedItems,
      },
    };
  },
};

