export function isLegacyGeneralCategoryCode(value?: string | null): boolean {
  const code = String(value ?? '').trim().toUpperCase();
  return code === 'GN' || code === 'GENERAL';
}

export function isGeneralCategoryCode(
  value?: string | null,
  festivalCategories?: ReadonlyArray<{ code?: string | null; is_general?: unknown }> | null,
): boolean {
  const code = String(value ?? '').trim().toUpperCase();
  if (!code) return false;
  if (isLegacyGeneralCategoryCode(code) || /^GEN(ERAL)?_[A-Z0-9_]+$/.test(code)) {
    return true;
  }
  if (Array.isArray(festivalCategories)) {
    const matched = festivalCategories.find(
      (cat) => String(cat?.code ?? '').trim().toUpperCase() === code,
    );
    if (matched && normalizeDbBoolean(matched.is_general, false)) {
      return true;
    }
  }
  return false;
}

export function normalizeDbBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === '') return false;
  }
  return fallback;
}

export function normalizeEligibleCategoryCodes(value: unknown): string[] {
  let rawList: unknown[] = [];
  if (Array.isArray(value)) {
    rawList = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) rawList = parsed;
      } catch {
        rawList = [];
      }
    } else if (trimmed) {
      rawList = trimmed.split(',');
    }
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of rawList) {
    const normalized = String(entry ?? '').trim().toLowerCase();
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
  }
  return out;
}

export function isFestivalGeneralCategory(
  category?: { code?: string | null; is_general?: unknown } | null,
): boolean {
  if (!category) return false;
  return normalizeDbBoolean(category.is_general, false) || isGeneralCategoryCode(category.code);
}

const CATEGORY_ALIASES: Record<string, string> = {
  LOWER_PRIMARY: 'LP',
  LOWERPRIMARY: 'LP',
  UPPER_PRIMARY: 'UP',
  UPPERPRIMARY: 'UP',
  HIGH_SCHOOL: 'HS',
  HIGHSCHOOL: 'HS',
  HIGHER_SECONDARY: 'HSS',
  HIGHERSECONDARY: 'HSS',
  JUNIOR: 'JR',
  JUN: 'JR',
  JNR: 'JR',
  SENIOR: 'SR',
  SEN: 'SR',
  SNR: 'SR',
  SUB: 'SBJ',
  SUB_JUNIOR: 'SBJ',
  SUBJUNIOR: 'SBJ',
  KID: 'KIDS',
  CAMPUS: 'CA',
  GENERAL: 'GN',
  GEN: 'GN',
  GENERAL_A: 'GEN_A',
  GENERAL_CATEGORY_A: 'GEN_A',
  GENA: 'GEN_A',
  GENERAL_B: 'GEN_B',
  GENERAL_CATEGORY_B: 'GEN_B',
  GENB: 'GEN_B',
};

export function normalizeCategoryCodeAlias(value?: string | null): string {
  const upper = String(value ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (!upper) return '';
  return CATEGORY_ALIASES[upper] || upper;
}

export function matchesGeneralCategoryEligibility(params: {
  participantCategoryCode: string;
  itemCategoryCode: string;
  festivalCategories?: ReadonlyArray<{
    code?: string | null;
    is_general?: unknown;
    eligible_category_codes?: unknown;
  }> | null;
  postHsReligious?: boolean;
}): boolean {
  const participantAlias = normalizeCategoryCodeAlias(params.participantCategoryCode);
  const itemUpper = String(params.itemCategoryCode ?? '').trim().toUpperCase();
  const itemAlias = normalizeCategoryCodeAlias(itemUpper);

  if (params.postHsReligious && itemAlias === 'HS') return false;
  if (!itemUpper) return false;

  const matchedCategory = Array.isArray(params.festivalCategories)
    ? params.festivalCategories.find((cat) => {
        const catUpper = String(cat?.code ?? '').trim().toUpperCase();
        return catUpper === itemUpper || (Boolean(itemAlias) && normalizeCategoryCodeAlias(catUpper) === itemAlias);
      })
    : undefined;

  if (matchedCategory && isFestivalGeneralCategory(matchedCategory)) {
    const eligibleCodes = normalizeEligibleCategoryCodes(matchedCategory.eligible_category_codes);
    if (eligibleCodes.length === 0) return true; // Open to all divisions
    const eligibleAliases = new Set(eligibleCodes.map((c) => normalizeCategoryCodeAlias(c)));
    if (eligibleAliases.has(participantAlias)) return true;
    if (params.postHsReligious && (eligibleAliases.has('JR') || eligibleAliases.has('SR'))) {
      return true;
    }
    return false;
  }

  if (isGeneralCategoryCode(itemUpper)) {
    return true;
  }

  if (participantAlias && participantAlias === itemAlias) return true;
  if (params.postHsReligious && (itemAlias === 'JR' || itemAlias === 'SR')) return true;
  return false;
}

export function getGeneralCategoryCoverageLabel(
  category: { is_general?: unknown; code?: string | null; eligible_category_codes?: unknown },
  allCategories: ReadonlyArray<{ code: string; name: string }> = [],
): string {
  const eligible = normalizeEligibleCategoryCodes(category.eligible_category_codes);
  if (eligible.length === 0) return 'All Categories (Open)';
  const nameByCode = new Map(
    allCategories.map((c) => [c.code.trim().toLowerCase(), c.code.trim().toUpperCase()]),
  );
  const labels = eligible.map((code) => nameByCode.get(code) || code.toUpperCase());
  return `Combines: ${labels.join(' + ')}`;
}

export function isGeneralCategoryEnabled(
  festival?: { general_category_enabled?: unknown } | null,
): boolean {
  if (!festival) return false;
  return normalizeDbBoolean(festival.general_category_enabled, false);
}

export interface CategoryPresetItem {
  name: string;
  code: string;
  sort_order: number;
  is_general?: boolean;
  eligible_category_codes?: string[];
}

export interface CategoryPresetPack {
  id: string;
  title: string;
  subtitle: string;
  items: CategoryPresetItem[];
}

export const CATEGORY_PRESET_PACKS: CategoryPresetPack[] = [
  {
    id: 'school_sahithyolsav',
    title: 'School / Sahithyolsav',
    subtitle: 'LP, UP, HS, HSS',
    items: [
      { name: 'Lower Primary (LP)', code: 'lp', sort_order: 1 },
      { name: 'Upper Primary (UP)', code: 'up', sort_order: 2 },
      { name: 'High School (HS)', code: 'hs', sort_order: 3 },
      { name: 'Higher Secondary (HSS)', code: 'hss', sort_order: 4 },
    ],
  },
  {
    id: 'arts_youth',
    title: 'Youth / Arts Fest',
    subtitle: 'Sub-Junior, Junior, Senior',
    items: [
      { name: 'Sub-Junior', code: 'sub_junior', sort_order: 1 },
      { name: 'Junior', code: 'junior', sort_order: 2 },
      { name: 'Senior', code: 'senior', sort_order: 3 },
      { name: 'Super Senior', code: 'super_senior', sort_order: 4 },
    ],
  },
  {
    id: 'campus_college',
    title: 'Campus / College',
    subtitle: 'UG, PG, Open',
    items: [
      { name: 'Undergraduate (UG)', code: 'ug', sort_order: 1 },
      { name: 'Postgraduate (PG)', code: 'pg', sort_order: 2 },
      { name: 'Campus Open', code: 'campus_open', sort_order: 3 },
    ],
  },
];

export const GENERAL_CATEGORY_PRESETS: Array<{
  id: string;
  title: string;
  subtitle: string;
  item: CategoryPresetItem;
}> = [
  {
    id: 'gen_a_hs_hss',
    title: 'General Category A',
    subtitle: 'Combines High School (HS) + Higher Secondary (HSS)',
    item: {
      name: 'General Category A',
      code: 'gen_a',
      sort_order: 0,
      is_general: true,
      eligible_category_codes: ['hs', 'hss'],
    },
  },
  {
    id: 'gen_b_jr_sr',
    title: 'General Category B',
    subtitle: 'Combines Junior + Senior',
    item: {
      name: 'General Category B',
      code: 'gen_b',
      sort_order: 0,
      is_general: true,
      eligible_category_codes: ['junior', 'senior'],
    },
  },
  {
    id: 'gen_c_lp_up',
    title: 'General Category (LP + UP)',
    subtitle: 'Combines Lower Primary (LP) + Upper Primary (UP)',
    item: {
      name: 'General (LP + UP)',
      code: 'gen_lp_up',
      sort_order: 0,
      is_general: true,
      eligible_category_codes: ['lp', 'up'],
    },
  },
];

const CATEGORY_CODE_PATTERN = /^[a-z][a-z0-9_]*$/;

export function validateCategoryDraft(params: {
  name: string;
  code: string;
  sortOrder: string;
  existing: { id: string; name: string; code: string }[];
  editingId?: string | null;
  isGeneral?: boolean;
  coverageMode?: 'all' | 'selected';
  eligibleCategoryCodes?: string[];
}): { valid: boolean; error: string | null; normalizedCode: string; parsedSortOrder: number } {
  const trimmedName = params.name.trim();
  const normalizedCode = params.code.trim().toLowerCase();
  const parsedSortOrder = Number(params.sortOrder.trim() === '' ? '0' : params.sortOrder);

  if (!trimmedName) {
    return { valid: false, error: 'Enter a category name.', normalizedCode, parsedSortOrder: 0 };
  }
  if (!normalizedCode) {
    return { valid: false, error: 'Enter a category code (e.g. hs, junior, gen_a).', normalizedCode, parsedSortOrder: 0 };
  }
  if (!CATEGORY_CODE_PATTERN.test(normalizedCode)) {
    return {
      valid: false,
      error: 'Code must start with a letter and use lowercase letters, numbers, or underscores.',
      normalizedCode,
      parsedSortOrder: 0,
    };
  }
  if (!Number.isInteger(parsedSortOrder) || parsedSortOrder < 0) {
    return { valid: false, error: 'Sort order must be a whole number (0 or higher).', normalizedCode, parsedSortOrder: 0 };
  }
  if (
    params.isGeneral &&
    params.coverageMode === 'selected' &&
    normalizeEligibleCategoryCodes(params.eligibleCategoryCodes ?? []).length === 0
  ) {
    return {
      valid: false,
      error: 'Select at least one division for this General Category, or switch coverage to "All Categories (Open)".',
      normalizedCode,
      parsedSortOrder,
    };
  }
  const duplicate = params.existing.find(
    (item) =>
      item.id !== params.editingId &&
      (item.code.trim().toLowerCase() === normalizedCode ||
        item.name.trim().toLowerCase() === trimmedName.toLowerCase()),
  );
  if (duplicate) {
    return {
      valid: false,
      error: `Category "${duplicate.name}" (${duplicate.code.toUpperCase()}) already exists.`,
      normalizedCode,
      parsedSortOrder,
    };
  }

  return { valid: true, error: null, normalizedCode, parsedSortOrder };
}
