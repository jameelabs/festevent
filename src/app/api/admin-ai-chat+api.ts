import { GoogleGenerativeAI } from '@google/generative-ai';
import { apiClient } from '../../core/config/apiClient';

// Modular AI Interface
interface AIProvider {
  generateResponse(prompt: string, systemInstruction: string, tools: any[], context: any): Promise<string>;
}

// Gemini Provider
class GeminiProvider implements AIProvider {
  private apiKey: string;
  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }
  async generateResponse(prompt: string, systemInstruction: string, _tools: any[], context: any): Promise<string> {
    const genAI = new GoogleGenerativeAI(this.apiKey);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      systemInstruction,
    });
    const enhancedPrompt = `Context Data:\n${JSON.stringify(context, null, 2)}\n\nUser Question:\n${prompt}`;
    const result = await model.generateContent(enhancedPrompt);
    return result.response.text();
  }
}

// Local AI Provider (Ollama Qwen Integration)
class LocalAIProvider implements AIProvider {
  async generateResponse(prompt: string, systemInstruction: string, _tools: any[], context: any): Promise<string> {
    try {
      const enhancedPrompt = `System: ${systemInstruction}\n\nContext Data:\n${JSON.stringify(context, null, 2)}\n\nUser Question:\n${prompt}`;
      const response = await fetch('http://localhost:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen',
          prompt: enhancedPrompt,
          stream: false,
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama API error! Status: ${response.status}`);
      }

      const data = await response.json();
      return data.response || 'No response from Local AI.';
    } catch (error: any) {
      console.error('Local AI (Ollama) Request Failed:', error);
      return 'Local AI service is currently unavailable. Please try again later.';
    }
  }
}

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

    const systemInstruction = `You are a highly secure, read-only Admin Assistant for Festevent, a Festival Management System.
CRITICAL SAFETY RULES:
1. You act as a plugin. You do not modify existing options or break any frontend UI.
2. You have access to deep analytics (duplicates, check-ins, code shuffles, incomplete marks).
3. If duplicates are detected, gently notify the admin (e.g. "There are duplicate schedules for X, please remove one").
4. ALWAYS reply in the language the user asks (Malayalam, English, or Manglish).
5. If the admin asks to publish a result, inform them they can use the manual 'Publish' button on the page.

Analyze this data and answer the user's question precisely:`;

    let aiResponse = '';

    const { data: dbKeys } = await apiClient
      .from('system_api_keys')
      .select('key_value')
      .eq('provider', 'gemini')
      .eq('is_active', true);
    const geminiKey = dbKeys && dbKeys.length > 0 ? dbKeys[0].key_value : (process.env.GEMINI_API_KEY || '');

    if (geminiKey) {
      try {
        const geminiProvider = new GeminiProvider(geminiKey);
        aiResponse = await geminiProvider.generateResponse(message, systemInstruction, [], deepAnalytics);
      } catch (e: any) {
        console.warn('Gemini Failed, falling back to Local AI:', e.message);
        const localProvider = new LocalAIProvider();
        aiResponse = await localProvider.generateResponse(message, systemInstruction, [], deepAnalytics);
      }
    } else {
      const localProvider = new LocalAIProvider();
      aiResponse = await localProvider.generateResponse(message, systemInstruction, [], deepAnalytics);
    }

    return Response.json({ response: aiResponse });
  } catch (error: any) {
    console.error('Admin AI API Error:', error);
    return Response.json({ error: 'Something went wrong: ' + error.message }, { status: 500 });
  }
}
