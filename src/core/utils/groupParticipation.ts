import { matchesGeneralCategoryEligibility } from './generalCategory';

type GroupItem = { participation_type?: string | null; category_codes?: string[] | string | null };

export const isGroupCompetition = (item?: GroupItem | null) =>
  item?.participation_type?.trim().toLowerCase() === 'group';

export function matchesCompetitionCategory(
  participantCategory: string,
  itemCategory: string,
  postHsReligious = false,
  festivalCategories?: ReadonlyArray<{
    code?: string | null;
    is_general?: unknown;
    eligible_category_codes?: unknown;
  }> | null,
) {
  return matchesGeneralCategoryEligibility({
    participantCategoryCode: participantCategory,
    itemCategoryCode: itemCategory,
    festivalCategories,
    postHsReligious,
  });
}

export function groupEntryChest(entry: { leader?: { chest_number?: string | null } | null; entry_chest_number?: string | null }) {
  return entry.leader?.chest_number || entry.entry_chest_number || '';
}

export function programIntakeComplete(rows: { item_id: string; category_code: string; entry_kind: string; is_complete: boolean }[], itemId: string, itemCategory: string, kind: string) {
  const matching = rows.filter(row => row.item_id === itemId && row.category_code.toUpperCase() === itemCategory.toUpperCase());
  const current = matching.find(row => row.entry_kind === kind);
  if (current) return current.is_complete;
  return kind === 'general_team' && (matching.find(row => row.entry_kind === 'participant')?.is_complete ?? false);
}
