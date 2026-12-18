import { apiClient } from '../core/config/apiClient';
import { normalizePublicUnitProfilePayload } from '../core/utils/dataVisibility';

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
    item: {
      name: string;
      name_ml: string | null;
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
  stats: {
    totalParticipants: number;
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

export const unitProfileService = {
  async getUnitProfile(unitId: string): Promise<UnitProfileData | null> {
    const { data, error } = await apiClient.rpc('get_public_unit_profile', {
      p_unit_id: unitId,
      p_organisation_id: unitId,
    });

    if (error) {
      throwIfError(error);
    }

    if (!data) return null;

    const normalized = normalizePublicUnitProfilePayload(data);
    if (!normalized) return null;

    let totalMissedItems = 0;
    const participants: UnitParticipantRow[] = normalized.participants.map((p: any) => {
      const isParticipantRejected = p.status === 'rejected';
      const regs = (p.registrations || []).map((r: any) => {
        if (isParticipantRejected || r.status === 'rejected') {
          totalMissedItems++;
        }
        return {
          id: String(r.id ?? ''),
          status: String(r.status ?? 'approved'),
          item_id: String(r.item_id ?? ''),
          item: {
            name: String(r.item?.name ?? r.item?.item_name_en ?? r.item?.item_name_ml ?? 'Program'),
            name_ml: r.item?.name_ml ?? r.item?.item_name_ml ?? null,
          },
          results: Array.isArray(r.results) ? r.results : [],
        };
      });
      return {
        id: String(p.id ?? ''),
        name: String(p.name ?? ''),
        chest_number: String(p.chest_number ?? ''),
        category_code: String(p.category_code ?? ''),
        profile_slug: p.profile_slug || null,
        status: String(p.status ?? 'active'),
        photo_url: p.photo_url || null,
        registrations: regs,
      };
    });

    return {
      id: normalized.id,
      name: normalized.name,
      parent_id: normalized.parent_id,
      tenant_id: normalized.tenant_id,
      festival_id: normalized.festival_id,
      total_points: normalized.total_points,
      show_competition_points_grades: normalized.show_competition_points_grades,
      participants,
      stats: {
        totalParticipants: participants.length,
        totalRegistrations: normalized.stats.totalRegistrations,
        totalPresent: 0,
        totalAbsent: 0,
        totalPending: 0,
        totalMissedItems,
      },
    };
  },
};
