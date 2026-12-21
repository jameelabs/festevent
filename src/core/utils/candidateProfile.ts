import type { PublicCandidateProfile } from '../../services/participantService';

const cleanString = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  return value.trim();
};

const toSlugSegment = (value: unknown): string =>
  cleanString(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export function buildParticipantProfileSlug(input: {
  name?: string | null;
  chestNumber?: string | null;
  id?: string | null;
}): string {
  const namePart = toSlugSegment(input.name) || 'participant';
  const chestPart = toSlugSegment(input.chestNumber);
  const idClean = toSlugSegment(input.id);
  const shortId = idClean.slice(0, 4);

  const parts = [namePart];
  if (chestPart) {
    parts.push(chestPart);
  }
  if (shortId) {
    parts.push(shortId);
  } else if (!chestPart) {
    parts.push('profile');
  }

  return parts.join('-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
}

export function resolveCandidateProfileSlug(input: {
  profileSlug?: string | null;
  participantId?: string | null;
}): string | null {
  const slug = cleanString(input.profileSlug);
  if (slug) return slug;
  const participantId = cleanString(input.participantId);
  if (participantId) return participantId;
  return null;
}

const parseCategoryCodes = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map((item) => cleanString(item)).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => cleanString(item)).filter(Boolean);
      }
    } catch {
      return value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return [];
};

const toNullableNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const normalizeEntryKind = (value: unknown): 'participant' | 'general_team' =>
  value === 'general_team' ? 'general_team' : 'participant';

export function normalizePublicCandidateProfile(raw: unknown): PublicCandidateProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  // Canonical nested payload from `get_public_candidate_profile`
  if (record.profile && typeof record.profile === 'object') {
    const profileObj = record.profile as Record<string, unknown>;
    const id = cleanString(profileObj.id);
    const name = cleanString(profileObj.name);
    if (!id && !name) return null;

    const rawParticipated = Array.isArray(record.participated_items) ? record.participated_items : [];
    const rawResults = Array.isArray(record.published_results) ? record.published_results : [];

    return {
      show_candidate_points_grades:
        typeof record.show_candidate_points_grades === 'boolean'
          ? record.show_candidate_points_grades
          : Boolean(record.show_candidate_points_grades ?? true),
      profile: {
        id,
        slug: cleanString(profileObj.slug) || cleanString(profileObj.profile_slug) || id,
        name: name || 'Candidate',
        chest_number: cleanString(profileObj.chest_number) || null,
        photo_url: cleanString(profileObj.photo_url) || null,
        category_code: cleanString(profileObj.category_code) || null,
        bio: cleanString(profileObj.bio ?? profileObj.profile_bio),
        organisation_name: cleanString(profileObj.organisation_name) || null,
        organisation_type: cleanString(profileObj.organisation_type) || null,
      },
      participated_items: rawParticipated.map((item: any) => ({
        registration_id: cleanString(item?.registration_id || item?.id),
        entry_kind: normalizeEntryKind(item?.entry_kind),
        entry_chest_number: cleanString(item?.entry_chest_number) || null,
        item_id: cleanString(item?.item_id) || null,
        item_name: cleanString(item?.item_name || item?.item_name_en || item?.item_name_ml) || 'Item',
        item_name_ml: cleanString(item?.item_name_ml || item?.item_name || item?.item_name_en) || 'Item',
        category_codes: parseCategoryCodes(item?.category_codes),
        participation_type: cleanString(item?.participation_type) || 'individual',
        status: cleanString(item?.status) || 'approved',
        checkin_cancelled: Boolean(item?.checkin_cancelled),
      })),
      published_results: rawResults.map((res: any) => ({
        result_id: cleanString(res?.result_id || res?.id),
        item_id: cleanString(res?.item_id) || null,
        item_name: cleanString(res?.item_name || res?.item_name_en || res?.item_name_ml) || 'Item',
        item_name_ml: cleanString(res?.item_name_ml || res?.item_name || res?.item_name_en) || 'Item',
        is_group: Boolean(res?.is_group ?? res?.is_group_registration),
        entry_kind: normalizeEntryKind(res?.entry_kind),
        category_codes: parseCategoryCodes(res?.category_codes),
        rank: toNullableNumber(res?.rank),
        grade: cleanString(res?.grade) || null,
        points_awarded: toNullableNumber(res?.points_awarded),
        published_at: cleanString(res?.published_at) || null,
      })),
    };
  }

  // Legacy flat payload fallback: { id, name, profile_slug, results, registrations }
  const id = cleanString(record.id);
  const name = cleanString(record.name);
  if (!id && !name) return null;

  const showOrgPublic = record.show_organisation_public !== false && record.show_organisation_public !== 0;
  const legacyRegs = Array.isArray(record.registrations) ? record.registrations : [];
  const legacyResults = Array.isArray(record.results) ? record.results : [];

  return {
    show_candidate_points_grades:
      record.show_candidate_points_grades === undefined
        ? true
        : Boolean(record.show_candidate_points_grades),
    profile: {
      id,
      slug: cleanString(record.profile_slug) || id,
      name: name || 'Candidate',
      chest_number: cleanString(record.chest_number) || null,
      photo_url: cleanString(record.photo_url) || null,
      category_code: cleanString(record.category_code) || null,
      bio: cleanString(record.profile_bio ?? record.bio),
      organisation_name: showOrgPublic
        ? cleanString(record.organisation_name ?? record.org_name) || null
        : null,
      organisation_type: showOrgPublic ? cleanString(record.organisation_type) || null : null,
    },
    participated_items: legacyRegs.map((reg: any) => ({
      registration_id: cleanString(reg?.registration_id || reg?.id),
      entry_kind: normalizeEntryKind(reg?.entry_kind),
      entry_chest_number: cleanString(reg?.entry_chest_number) || null,
      item_id: cleanString(reg?.item_id) || null,
      item_name: cleanString(reg?.item_name || reg?.item_name_en || reg?.item_name_ml) || 'Item',
      item_name_ml: cleanString(reg?.item_name_ml || reg?.item_name || reg?.item_name_en) || 'Item',
      category_codes: parseCategoryCodes(reg?.category_codes),
      participation_type: cleanString(reg?.participation_type) || 'individual',
      status: cleanString(reg?.status) || 'approved',
      checkin_cancelled: Boolean(reg?.checkin_cancelled),
    })),
    published_results: legacyResults.map((res: any) => ({
      result_id: cleanString(res?.result_id || res?.id),
      item_id: cleanString(res?.item_id) || null,
      item_name: cleanString(res?.item_name || res?.item_name_en || res?.item_name_ml) || 'Item',
      item_name_ml: cleanString(res?.item_name_ml || res?.item_name || res?.item_name_en) || 'Item',
      is_group: Boolean(res?.is_group ?? res?.is_group_registration ?? res?.participation_type === 'group'),
      entry_kind: normalizeEntryKind(res?.entry_kind),
      category_codes: parseCategoryCodes(res?.category_codes),
      rank: toNullableNumber(res?.rank),
      grade: cleanString(res?.grade) || null,
      points_awarded: toNullableNumber(res?.points_awarded),
      published_at: cleanString(res?.published_at) || null,
    })),
  };
}

export function shouldBlockPublicRoute(input: {
  isPublicPath: boolean;
  isCandidateProfileRoute: boolean;
  publicTenantId: string | null;
  pathname: string;
  publicFeaturesLoading: boolean;
  publicFeaturesError: boolean;
  publicFeaturesResolved: boolean;
  isAuthenticatedAdminForTenant: boolean;
  publicPageEnabled: boolean;
  publicLeaderboardEnabled: boolean;
  publicBoardRoute: boolean;
  publicSection: 'schedule' | 'media' | 'participant_results' | 'results' | null;
  sections: {
    schedule: boolean;
    results: boolean;
    participant_results: boolean;
    media: boolean;
  };
}): boolean {
  if (!input.isPublicPath || !input.publicTenantId || input.pathname === '/unavailable') {
    return false;
  }
  if (input.isCandidateProfileRoute && input.isAuthenticatedAdminForTenant) {
    return false;
  }
  if (input.publicFeaturesLoading || input.publicFeaturesError || !input.publicFeaturesResolved) {
    return false;
  }
  if (!input.publicPageEnabled) return true;
  if (input.publicBoardRoute && !input.publicLeaderboardEnabled) return true;
  if (input.publicSection === 'schedule' && !input.sections.schedule) return true;
  if (input.publicSection === 'media' && !input.sections.media) return true;
  if (
    input.publicSection === 'participant_results' &&
    (!input.sections.results || !input.sections.participant_results)
  ) {
    return true;
  }
  if (input.publicSection === 'results' && !input.sections.results) return true;
  return false;
}
