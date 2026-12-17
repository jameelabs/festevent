import { festivalCategoryRepository } from '../lib/repositories/festivalCategoryRepository';
import {
  isGeneralCategoryCode,
  normalizeDbBoolean,
  normalizeEligibleCategoryCodes,
} from '../core/utils/generalCategory';
import type { FestivalCategory, FestivalCategoryInput } from '../types/festivalCategory';

const CODE_PATTERN = /^[a-z][a-z0-9_]*$/;

const normalizeCategoryRecord = (row: FestivalCategory): FestivalCategory => ({
  ...row,
  is_active: normalizeDbBoolean(row.is_active, true),
  is_general: normalizeDbBoolean(row.is_general, false) || isGeneralCategoryCode(row.code),
  eligible_category_codes: normalizeEligibleCategoryCodes(row.eligible_category_codes),
  sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
});

export const generateCategoryCode = (name: string) => name
  .trim()
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[^a-z0-9\s_]/g, '')
  .replace(/[\s_]+/g, '_')
  .replace(/^_+|_+$/g, '');

const friendlyError = (error: { code?: string; message: string } | null): never => {
  if (error?.code === '23505') throw new Error('A category with this name or code already exists.');
  if (error?.code === '23514') throw new Error('Category code must start with a letter and use lowercase letters, numbers, or underscores.');
  throw new Error(error?.message || 'Unable to save the category. Please try again.');
};

const validate = (input: FestivalCategoryInput): FestivalCategoryInput => {
  const code = input.code.trim().toLowerCase();
  const isGeneral = Boolean(input.is_general) || isGeneralCategoryCode(code);
  const eligible = isGeneral ? normalizeEligibleCategoryCodes(input.eligible_category_codes ?? []) : [];
  const normalized: FestivalCategoryInput = {
    ...input,
    name: input.name.trim(),
    code,
    is_general: isGeneral,
    eligible_category_codes: eligible,
  };
  if (!normalized.name) throw new Error('Category name is required.');
  if (!CODE_PATTERN.test(normalized.code)) {
    throw new Error('Category code must start with a letter and use lowercase letters, numbers, or underscores.');
  }
  if (!Number.isInteger(normalized.sort_order)) throw new Error('Sort order must be a whole number.');
  return normalized;
};

export const festivalCategoryService = {
  async list(festivalId: string, activeOnly = false) {
    const { data, error } = await festivalCategoryRepository.list(festivalId, activeOnly);
    if (error) friendlyError(error);
    return (data ?? []).map(normalizeCategoryRecord);
  },
  async create(tenantId: string, festivalId: string, input: FestivalCategoryInput) {
    const { data, error } = await festivalCategoryRepository.create(tenantId, festivalId, validate(input));
    if (error) friendlyError(error);
    if (!data) throw new Error('The category was not returned after creation.');
    return normalizeCategoryRecord(data);
  },
  async update(id: string, input: FestivalCategoryInput) {
    const { data, error } = await festivalCategoryRepository.update(id, validate(input));
    if (error) friendlyError(error);
    if (!data) throw new Error('The category was not returned after update.');
    return normalizeCategoryRecord(data);
  },
  async setActive(id: string, isActive: boolean) {
    const { data, error } = await festivalCategoryRepository.setActive(id, isActive);
    if (error) friendlyError(error);
    if (!data) throw new Error('The category status was not returned after update.');
    return normalizeCategoryRecord(data);
  },
  async remove(id: string) {
    const { data, error } = await festivalCategoryRepository.remove(id);
    if (error) friendlyError(error);
    if (data?.status === 'blocked') throw new Error(data.message || 'This category is in use and cannot be deleted.');
    return data;
  },
};
