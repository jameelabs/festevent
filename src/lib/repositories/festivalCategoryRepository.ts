import { apiClient } from '../../core/config/apiClient';
import type { FestivalCategory, FestivalCategoryInput } from '../../types/festivalCategory';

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

  create(tenantId: string, festivalId: string, input: FestivalCategoryInput) {
    return apiClient
      .from('festival_categories')
      .insert({ tenant_id: tenantId, festival_id: festivalId, ...input })
      .select('*')
      .single<FestivalCategory>();
  },

  update(id: string, input: Partial<FestivalCategoryInput>) {
    return apiClient.from('festival_categories').update(input).eq('id', id).select('*').single<FestivalCategory>();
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
