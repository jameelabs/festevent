import { apiClient, getApiBaseUrl } from '../../core/config/apiClient';
import { buildPublicFestivalContext, sanitizeResponse } from '../../services/publicAiService';

type PublicAiRequest = {
  message?: unknown;
  chatHistory?: unknown;
  festivalId?: unknown;
  tenantId?: unknown;
};

type AiChatResponse = {
  ok?: boolean;
  response?: string;
  code?: string;
  error?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as PublicAiRequest;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) return Response.json({ error: 'Message field is required.' }, { status: 400 });

    let activeFestivalId = typeof body.festivalId === 'string' ? body.festivalId : '';
    if (!activeFestivalId) {
      const { data: activeFestival, error } = await apiClient
        .from('festival_calendar')
        .select('id')
        .eq('is_active', true)
        .order('festival_year', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !activeFestival) {
        return Response.json({ error: 'Festival AI is currently unavailable.' }, { status: 503 });
      }
      activeFestivalId = activeFestival.id;
    }

    const festivalContext = await buildPublicFestivalContext(activeFestivalId);
    const currentKolkataDate = new Date().toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const currentKolkataTime = new Date().toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
    });
    const systemInstruction = `You are the "Festevent AI Assistant", a friendly, public-facing virtual chatbot for festival results and schedules.

CRITICAL SAFETY RULES:
1. You are strictly READ-ONLY. You have no ability to write or modify data.
2. You only have access to published, public-safe leaderboard results, live status, and schedules.
3. NEVER access or talk about unpublished marks, raw judge scores, admin settings, judge names, private participant data, or internal API structures.
4. If the user asks for confidential, admin, or unpublished information, you MUST reply exactly: "That information is not publicly available yet."
5. Do not speculate on results. If a result is not in the context, say it is not available.

CANDIDATE SEARCH RULES:
- When a user asks for a candidate's profile by name or chest number, provide the details found in the context.
- ALWAYS include a clickable link to their full profile using this EXACT syntax: [LINK:/candidate/{Slug}|View Candidate Profile]
- If there are multiple candidates with the same or highly similar names, list ALL matching candidates with their respective links.
- Provide clickable options using this EXACT syntax: [OPTION:query_text|button_label]

MULTILINGUAL CAPABILITIES:
- Understand Malayalam, English, and Manglish and match the user's language style naturally.

FESTIVAL CONTEXT DATA:
[CONTEXT]
Current Date: ${currentKolkataDate}
Current Time: ${currentKolkataTime} (Asia/Kolkata)

${festivalContext}
[/CONTEXT]`;

    const workerRes = await fetch(`${getApiBaseUrl()}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scope: 'public',
        festivalId: activeFestivalId,
        tenantId: typeof body.tenantId === 'string' ? body.tenantId : undefined,
        message,
        history: Array.isArray(body.chatHistory) ? body.chatHistory : [],
        systemInstruction,
      }),
    });

    const aiPayload = (await workerRes.json().catch(() => null)) as AiChatResponse | null;
    if (!aiPayload?.ok || !aiPayload.response) {
      return Response.json(
        {
          error:
            aiPayload?.error ||
            'AI Assistant is not enabled for this workspace. The workspace admin can attach their own API key in Admin → Settings → API Keys.',
          code: aiPayload?.code || 'TENANT_AI_KEY_REQUIRED',
        },
        { status: aiPayload?.code === 'TENANT_AI_KEY_REQUIRED' ? 422 : workerRes.status || 502 },
      );
    }

    return Response.json({ response: sanitizeResponse(aiPayload.response) });
  } catch (error) {
    console.error('Error in public-ai-chat API route:', error);
    return Response.json({ error: 'Unable to process the AI request.' }, { status: 500 });
  }
}
