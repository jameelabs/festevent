export interface ItemLimitShape {
  participation_type?: string | null;
  max_participants_per_team?: number | null;
  group_min_members?: number | null;
  group_max_members?: number | null;
}

export function hasZeroTeamLimit(item: ItemLimitShape | null | undefined): boolean {
  if (!item) return false;
  if (item.max_participants_per_team === null || item.max_participants_per_team === undefined) {
    return false;
  }
  const n = Number(item.max_participants_per_team);
  return Number.isFinite(n) && n <= 0;
}

export function countZeroLimitItems(items: ItemLimitShape[] | null | undefined): number {
  if (!Array.isArray(items)) return 0;
  return items.filter((item) => hasZeroTeamLimit(item)).length;
}

export function formatItemLimitSummary(item: ItemLimitShape | null | undefined): string {
  if (!item) return '';
  const parts: string[] = [];
  if (hasZeroTeamLimit(item)) {
    parts.push('Blocked: Max 0/team');
  } else if (item.max_participants_per_team != null && Number(item.max_participants_per_team) > 0) {
    parts.push(`Max ${Number(item.max_participants_per_team)}/team`);
  } else {
    parts.push('No team limit');
  }

  if (String(item.participation_type ?? '').toLowerCase() === 'group') {
    const min = Number(item.group_min_members ?? 0);
    const max = Number(item.group_max_members ?? 0);
    if (min > 0 && max > min) {
      parts.push(`Group ${min}–${max}`);
    } else if (min > 0 && (max === min || max <= 0)) {
      parts.push(`Group ${min}`);
    }
  }
  return parts.join(' · ');
}

export interface ValidatedItemLimits {
  maxParticipantsPerTeam: number | null;
  groupMinMembers: number | null;
  groupMaxMembers: number | null;
}

export function validateItemLimitsInput(input: {
  participationType: 'individual' | 'group';
  participantLimitMode: 'unlimited' | 'limited';
  maxParticipantsPerTeamRaw: string;
  groupMinRaw?: string;
  groupMaxRaw?: string;
}): { ok: true; value: ValidatedItemLimits } | { ok: false; error: string } {
  let maxParticipantsPerTeam: number | null = null;
  if (input.participantLimitMode === 'limited') {
    const trimmed = input.maxParticipantsPerTeamRaw.trim();
    const parsed = Number(trimmed);
    if (!/^\d+$/.test(trimmed) || !Number.isSafeInteger(parsed) || parsed < 1 || parsed > 1000) {
      return { ok: false, error: 'Max participants per team must be a whole number between 1 and 1000.' };
    }
    maxParticipantsPerTeam = parsed;
  }

  let groupMinMembers: number | null = null;
  let groupMaxMembers: number | null = null;
  if (input.participationType === 'group') {
    const minStr = (input.groupMinRaw ?? '').trim();
    const maxStr = (input.groupMaxRaw ?? '').trim() || minStr;
    const minVal = Number(minStr);
    const maxVal = Number(maxStr);
    if (!/^\d+$/.test(minStr) || !Number.isSafeInteger(minVal) || minVal < 1 || minVal > 1000) {
      return { ok: false, error: 'Minimum group members must be a whole number between 1 and 1000.' };
    }
    if (!/^\d+$/.test(maxStr) || !Number.isSafeInteger(maxVal) || maxVal < 1 || maxVal > 1000) {
      return { ok: false, error: 'Maximum group members must be a whole number between 1 and 1000.' };
    }
    if (maxVal < minVal) {
      return { ok: false, error: 'Maximum group members must be greater than or equal to minimum group members.' };
    }
    groupMinMembers = minVal;
    groupMaxMembers = maxVal;
  }

  return {
    ok: true,
    value: {
      maxParticipantsPerTeam,
      groupMinMembers,
      groupMaxMembers,
    },
  };
}
