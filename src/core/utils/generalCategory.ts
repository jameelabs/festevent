export function isGeneralCategoryCode(value?: string | null): boolean {
  const code = String(value ?? '').trim().toUpperCase();
  return code === 'GN' || code === 'GENERAL';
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

const CATEGORY_CODE_PATTERN = /^[a-z][a-z0-9_]*$/;

export function validateCategoryDraft(params: {
  name: string;
  code: string;
  sortOrder: string;
  existing: { id: string; name: string; code: string }[];
  editingId?: string | null;
}): { valid: boolean; error: string | null; normalizedCode: string; parsedSortOrder: number } {
  const trimmedName = params.name.trim();
  const normalizedCode = params.code.trim().toLowerCase();
  const parsedSortOrder = Number(params.sortOrder.trim() === '' ? '0' : params.sortOrder);

  if (!trimmedName) {
    return { valid: false, error: 'Enter a category name.', normalizedCode, parsedSortOrder: 0 };
  }
  if (!normalizedCode) {
    return { valid: false, error: 'Enter a category code (e.g. hs, junior).', normalizedCode, parsedSortOrder: 0 };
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
