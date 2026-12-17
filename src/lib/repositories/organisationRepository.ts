import { apiClient } from '../../core/config/apiClient';

export const organisationRepository = {
  async getOrganisation(tenantId: string) {
    const rootRes = await apiClient
      .from('organisations')
      .select('id, org_type, name, parent_id, tenant_id')
      .eq('tenant_id', tenantId)
      .is('parent_id', null)
      .limit(1)
      .maybeSingle();
    if (rootRes.data || rootRes.error) return rootRes;
    return await apiClient
      .from('organisations')
      .select('id, org_type, name, parent_id, tenant_id')
      .eq('tenant_id', tenantId)
      .limit(1)
      .maybeSingle();
  },

  async getChildOrganisations(parentId: string, archived = false) {
    let query = apiClient
      .from('organisations')
      .select('id, tenant_id, name, org_type, parent_id, admin_email, archived_at, created_at')
      .eq('parent_id', parentId)
      .order('created_at', { ascending: false });

    query = archived ? query.not('archived_at', 'is', null) : query.is('archived_at', null);
    return await query;
  },

  async archiveChildOrganisation(orgId: string) {
    return await apiClient.rpc('archive_child_organisation', {
      p_org_id: orgId,
      p_reason: 'Archived from organisation management',
    });
  },

  async restoreChildOrganisation(orgId: string) {
    return await apiClient.rpc('restore_child_organisation', {
      p_org_id: orgId,
      p_reason: 'Restored from organisation management',
    });
  },

  async deleteArchivedOrganisation(orgId: string) {
    return await apiClient.rpc('delete_archived_organisation', {
      p_org_id: orgId,
    });
  },
};
