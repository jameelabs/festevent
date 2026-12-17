export type CompetitionCatalogItem = {
  id?: string;
  item_code: string;
  item_name_ml?: string | null;
  item_name_en?: string | null;
  category_codes?: string[] | null;
  participation_type?: 'individual' | 'group' | string | null;
  item_type?: 'stage' | 'offstage' | string | null;
  group_min_members?: number | null;
  group_max_members?: number | null;
  max_participants_per_team?: number | null;
  tenant_id?: string | null;
  festival_id?: string | null;
  source?: string | null;
  updated_at?: string | null;
};

export type AddedCompetitionEntry<T extends CompetitionCatalogItem = CompetitionCatalogItem> = {
  item: T;
  isDraftCustom: boolean;
  isSavedActive: boolean;
  isUnsavedAddition: boolean;
  primaryCategory: string;
};

export type CompetitionCategoryCount = {
  code: string;
  count: number;
};

export type AddedCompetitionsSummary = {
  totalAdded: number;
  individualCount: number;
  groupCount: number;
  stageCount: number;
  offstageCount: number;
  unsavedAdditions: number;
  unsavedRemovals: number;
};

export function mergeAvailableCompetitions<T extends CompetitionCatalogItem>({
  handbookItems,
  persistedItems,
  customItems,
  currentTenantId,
  showTenantItemsOnly,
}: {
  handbookItems: T[];
  persistedItems: T[];
  customItems: T[];
  currentTenantId?: string | null;
  showTenantItemsOnly?: boolean;
}): T[] {
  const combined = [
    ...handbookItems,
    ...(Array.isArray(persistedItems) ? persistedItems : []),
    ...customItems,
  ];
  const unique = new Map<string, T>();
  for (const item of combined) {
    if (!item?.item_code) continue;
    const existing = unique.get(item.item_code);
    const isCurrentTenantItem =
      (!!currentTenantId && item.tenant_id === currentTenantId) || item.source === 'custom';
    if (!existing || isCurrentTenantItem) {
      unique.set(item.item_code, item);
    }
  }
  return Array.from(unique.values()).filter(
    (item) =>
      !showTenantItemsOnly ||
      (!!currentTenantId && item.tenant_id === currentTenantId) ||
      item.source === 'custom',
  );
}

/**
 * Builds the list of all currently added competitions for the festival,
 * merging both saved active items and newly drafted/selected items so the
 * Competitions page immediately displays every added competition on open.
 */
export function getAddedCompetitions<T extends CompetitionCatalogItem>({
  allKnownItems,
  selectedCodes,
  selectionBase,
  customItems,
}: {
  allKnownItems: T[];
  selectedCodes: string[];
  selectionBase: string[];
  customItems: T[];
}): AddedCompetitionEntry<T>[] {
  const selectedSet = new Set(selectedCodes);
  const baseSet = new Set(selectionBase);
  const draftCodes = new Set(customItems.map((item) => item.item_code));
  const byCode = new Map<string, T>();

  for (const item of allKnownItems) {
    if (item?.item_code) {
      byCode.set(item.item_code, item);
    }
  }
  for (const draft of customItems) {
    if (draft?.item_code) {
      byCode.set(draft.item_code, draft);
    }
  }

  const added: AddedCompetitionEntry<T>[] = [];
  for (const code of selectedSet) {
    const found = byCode.get(code);
    const item: T =
      found ??
      ({
        item_code: code,
        item_name_ml: code,
        category_codes: ['GN'],
        participation_type: 'individual',
      } as T);
    const primaryCategory =
      Array.isArray(item.category_codes) && item.category_codes.length > 0
        ? String(item.category_codes[0]).trim().toUpperCase()
        : 'OTHER';
    const isDraftCustom = draftCodes.has(code);
    const isSavedActive = baseSet.has(code);
    added.push({
      item,
      isDraftCustom,
      isSavedActive,
      isUnsavedAddition: !isSavedActive,
      primaryCategory,
    });
  }

  return added.sort((a, b) => {
    // Unsaved custom drafts appear at the very top so newly added competitions are immediately visible.
    if (a.isDraftCustom !== b.isDraftCustom) return a.isDraftCustom ? -1 : 1;
    if (a.isUnsavedAddition !== b.isUnsavedAddition) return a.isUnsavedAddition ? -1 : 1;
    const catCmp = a.primaryCategory.localeCompare(b.primaryCategory);
    if (catCmp !== 0) return catCmp;
    return String(a.item.item_code).localeCompare(String(b.item.item_code));
  });
}

export function filterCompetitions<T extends CompetitionCatalogItem>(
  items: T[],
  options?: {
    query?: string;
    category?: string;
  },
): T[] {
  const normalizedQuery = (options?.query ?? '').trim().toLowerCase();
  const category = (options?.category ?? 'ALL').trim().toUpperCase();

  return items.filter((item) => {
    if (category && category !== 'ALL') {
      const codes = Array.isArray(item.category_codes)
        ? item.category_codes.map((code) => String(code).trim().toUpperCase())
        : [];
      if (!codes.includes(category)) {
        return false;
      }
    }
    if (!normalizedQuery) return true;
    const nameMl = String(item.item_name_ml ?? '').toLowerCase();
    const nameEn = String(item.item_name_en ?? '').toLowerCase();
    const code = String(item.item_code ?? '').toLowerCase();
    const cats = Array.isArray(item.category_codes)
      ? item.category_codes.join(' ').toLowerCase()
      : '';
    return (
      nameMl.includes(normalizedQuery) ||
      nameEn.includes(normalizedQuery) ||
      code.includes(normalizedQuery) ||
      cats.includes(normalizedQuery)
    );
  });
}

export function getCompetitionCategoryCounts(
  items: CompetitionCatalogItem[],
): CompetitionCategoryCount[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const codes =
      Array.isArray(item.category_codes) && item.category_codes.length > 0
        ? item.category_codes
        : ['OTHER'];
    const seenForItem = new Set<string>();
    for (const rawCode of codes) {
      const normalized = String(rawCode).trim().toUpperCase() || 'OTHER';
      if (seenForItem.has(normalized)) continue;
      seenForItem.add(normalized);
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

export function summarizeAddedCompetitions(
  selectedCodes: string[],
  selectionBase: string[],
  addedItems: CompetitionCatalogItem[],
): AddedCompetitionsSummary {
  const selectedSet = new Set(selectedCodes);
  const baseSet = new Set(selectionBase);

  let individualCount = 0;
  let groupCount = 0;
  let stageCount = 0;
  let offstageCount = 0;

  for (const item of addedItems) {
    if (item.participation_type === 'group') groupCount += 1;
    else individualCount += 1;

    if (item.item_type === 'stage') stageCount += 1;
    else if (item.item_type === 'offstage') offstageCount += 1;
  }

  let unsavedAdditions = 0;
  for (const code of selectedSet) {
    if (!baseSet.has(code)) unsavedAdditions += 1;
  }

  let unsavedRemovals = 0;
  for (const code of baseSet) {
    if (!selectedSet.has(code)) unsavedRemovals += 1;
  }

  return {
    totalAdded: selectedSet.size,
    individualCount,
    groupCount,
    stageCount,
    offstageCount,
    unsavedAdditions,
    unsavedRemovals,
  };
}
