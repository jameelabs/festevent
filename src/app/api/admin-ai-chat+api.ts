import { apiClient } from '../../core/config/apiClient';

// Deep Analytics Functions (100% Read-Only via Festevent Cloudflare Worker API)
async function fetchDeepAnalytics(tenantId: string, festivalId: string | null) {
  const analytics: Record<string, any> = {};

  try {
    let baseQuerySchedules = apiClient
      .from('schedules')
      .select('id, item_id, status, items(item_name_en, item_name_ml)')
      .eq('tenant_id', tenantId);
    if (festivalId) baseQuerySchedules = baseQuerySchedules.eq('festival_id', festivalId);
    const { data: schedules } = await baseQuerySchedules;

    let baseQueryRegistrations = apiClient
      .from('registrations')
      .select('id, status, code_letter, item_id')
      .eq('tenant_id', tenantId);
    if (festivalId) baseQueryRegistrations = baseQueryRegistrations.eq('festival_id', festivalId);
    const { data: registrations } = await baseQueryRegistrations;

    const { data: marks } = await apiClient
      .from('mark_entries')
      .select('id, schedule_id, is_draft, is_final')
      .eq('tenant_id', tenantId);

    const { data: attendance } = await apiClient
      .from('attendance')
      .select('id, schedule_id, status')
      .eq('tenant_id', tenantId);

    analytics.total_schedules = schedules?.length || 0;
    analytics.completed_schedules = schedules?.filter((s: any) => s.status === 'completed').length || 0;
    analytics.live_schedules =
      schedules?.filter((s: any) => ['live', 'ongoing', 'in_progress'].includes(String(s.status || '').toLowerCase())).length || 0;

    const itemCounts: Record<string, number> = {};
    const duplicates: string[] = [];
    schedules?.forEach((s: any) => {
      if (s.item_id) {
        itemCounts[s.item_id] = (itemCounts[s.item_id] || 0) + 1;
        if (itemCounts[s.item_id] === 2) {
          duplicates.push(s.items?.item_name_en || 'Unknown Item');
        }
      }
    });
    analytics.duplicate_schedules_detected = duplicates;
    analytics.total_checkins = attendance?.filter((a: any) => a.status === 'present').length || 0;
    analytics.registrations_with_code_shuffle = registrations?.filter((r: any) => r.code_letter != null).length || 0;
    analytics.total_registrations = registrations?.length || 0;

    const incompleteMarkSchedules = new Set<string>();
    marks?.forEach((m: any) => {
      if (m.is_draft === true || m.is_final === false) {
        incompleteMarkSchedules.add(m.schedule_id);
      }
    });
    analytics.schedules_with_incomplete_marks = incompleteMarkSchedules.size;

    const anomalies: string[] = [];
    if (analytics.completed_schedules > 0 && analytics.schedules_with_incomplete_marks > 0) {
      schedules?.forEach((s: any) => {
        if (s.status === 'completed' && incompleteMarkSchedules.has(s.id)) {
          anomalies.push(`Schedule ${s.items?.item_name_en} is marked complete but has draft marks.`);
        }
      });
    }
    analytics.system_anomalies = anomalies;
  } catch (error) {
    console.error('Analytics Error:', error);
    analytics.error = 'Could not fetch full deep analytics.';
  }

  return analytics;
}

async function publishResultToPublic(tenantId: string, resultId: string) {
  const { data, error } = await apiClient
    .from('results')
    .update({ public_visible: true, published: true })
    .eq('id', resultId)
    .eq('tenant_id', tenantId)
    .select();

  if (error) throw error;
  return data;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { message, tenantId, festivalId, adminAction } = body;

    if (!tenantId) {
      return Response.json({ error: 'Tenant ID is required for Admin actions.' }, { status: 400 });
    }

    if (adminAction && adminAction.type === 'publish_result') {
      try {
        await publishResultToPublic(tenantId, adminAction.resultId);
        return Response.json({ response: 'Result successfully published to public.' });
      } catch (e: any) {
        return Response.json({ error: 'Failed to publish: ' + e.message }, { status: 500 });
      }
    }

    const deepAnalytics = await fetchDeepAnalytics(tenantId, festivalId);

    const { data, error } = await apiClient.functions.invoke<{ response?: string }>('tenant-ai', {
      body: {
        operation: 'chat',
        audience: 'admin',
        tenantId,
        festivalId,
        message,
        context: deepAnalytics,
      },
      headers: request.headers.get('Authorization')
        ? { Authorization: request.headers.get('Authorization') as string }
        : undefined,
    });
    if (error) return Response.json({ error: error.message }, { status: error.status || 502 });
    if (!data?.response) return Response.json({ error: 'No response from the tenant AI service.' }, { status: 502 });
    return Response.json({ response: data.response });
  } catch (error: any) {
    console.error('Admin AI API Error:', error);
    return Response.json({ error: 'Something went wrong: ' + error.message }, { status: 500 });
  }
}
