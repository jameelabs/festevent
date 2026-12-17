import { apiClient } from '../../core/config/apiClient';
import type { FestivalCategory, FestivalCategoryInput } from '../../types/festivalCategory';

const isMissingGeneralColumnError = (message?: string | null) => {
  const msg = String(message || '').toLowerCase();
  return (
    msg.includes('no such column') ||
    msg.includes('does not exist') ||
    msg.includes('is_general') ||
    msg.includes('eligible_category_codes')
  );
};

export const festivalCategoryRepository = {
  async list(festivalId: string, activeOnly = false) {
    let query = apiClient
      .from('festival_categories')
      .select('*')
      .eq('festival_id', festivalId)
      .order('sort_order')
      .order('name');
    if (activeOnly) query = query.eq('is_active', true);
    return query.returns<FestivalCategory[]>();
  },

  async create(tenantId: string, festivalId: string, input: FestivalCategoryInput) {
    const res = await apiClient
      .from('festival_categories')
      .insert({ tenant_id: tenantId, festival_id: festivalId, ...input })
      .select('*')
      .single<FestivalCategory>();
    if (res.error && isMissingGeneralColumnError(res.error.message)) {
      const { name, code, sort_order } = input;
      return apiClient
        .from('festival_categories')
        .insert({ tenant_id: tenantId, festival_id: festivalId, name, code, sort_order })
        .select('*')
        .single<FestivalCategory>();
    }
    return res;
  },

  async update(id: string, input: Partial<FestivalCategoryInput>) {
    const res = await apiClient
      .from('festival_categories')
      .update(input)
      .eq('id', id)
      .select('*')
      .single<FestivalCategory>();
    if (res.error && isMissingGeneralColumnError(res.error.message)) {
      const { name, code, sort_order } = input;
      return apiClient
        .from('festival_categories')
        .update({
          ...(name !== undefined ? { name } : {}),
          ...(code !== undefined ? { code } : {}),
          ...(sort_order !== undefined ? { sort_order } : {}),
        })
        .eq('id', id)
        .select('*')
        .single<FestivalCategory>();
    }
    return res;
  },

  setActive(id: string, isActive: boolean) {
    return apiClient
      .from('festival_categories')
      .update({ is_active: isActive, archived_at: isActive ? null : new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .single<FestivalCategory>();
  },

  remove(id: string) {
    return apiClient.rpc('delete_festival_category_safely', { p_category_id: id });
  },
};
