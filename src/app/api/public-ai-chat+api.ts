import { apiClient, getApiBaseUrl } from '../../core/config/apiClient';
import { buildPublicFestivalContext, sanitizeResponse } from '../../services/publicAiService';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { message, chatHistory = [], festivalId, tenantId } = body;

    if (!message) {
      return Response.json({ error: 'Message field is required.' }, { status: 400 });
    }

    let activeFestivalId = festivalId;
    if (!activeFestivalId) {
      const { data: activeFestival, error: festivalError } = await apiClient
        .from('festival_calendar')
        .select('id')
        .eq('is_active', true)
        .order('festival_year', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (festivalError || !activeFestival) {
        return Response.json({
          response: 'Festival is currently not active. Standings and assistant will be online soon.',
        });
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
- You understand Malayalam, English, and Manglish and match the user's language style naturally.

FESTIVAL CONTEXT DATA:
[CONTEXT]
Current Date: ${currentKolkataDate}
Current Time: ${currentKolkataTime} (Asia/Kolkata)

${festivalContext}
[/CONTEXT]`;

    // Route strictly through Worker Tenant BYOK AI endpoint (never uses platform/owner env keys)
    const workerRes = await fetch(`${getApiBaseUrl()}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scope: 'public',
        festivalId: activeFestivalId,
        tenantId,
        message,
        history: Array.isArray(chatHistory) ? chatHistory : [],
        systemInstruction,
      }),
    });

    const aiPayload = (await workerRes.json().catch(() => null)) as any;
    if (!aiPayload?.ok || !aiPayload?.response) {
      return Response.json(
        {
          error:
            aiPayload?.error ||
            'AI Assistant is not enabled for this workspace. The workspace admin can attach their own API key in Admin → Settings → API Keys.',
          code: aiPayload?.code || 'TENANT_AI_KEY_REQUIRED',
        },
        { status: aiPayload?.code === 'TENANT_AI_KEY_REQUIRED' ? 422 : 502 },
      );
    }

    const aiText = String(aiPayload.response);
    const deduplicatedText = (() => {
      const paragraphs = aiText.split('\n').filter((p) => p.trim().length > 0);
      const seen = new Set<string>();
      const unique: string[] = [];
      for (const p of paragraphs) {
        const normalized = p.trim();
        if (!seen.has(normalized)) {
          seen.add(normalized);
          unique.push(p);
        }
      }
      return unique.join('\n');
    })();

    return Response.json({ response: sanitizeResponse(deduplicatedText) });
  } catch (error: any) {
    console.error('Error in public-ai-chat API route:', error);
    return Response.json(
      { error: 'Something went wrong while processing your request.' },
      { status: 500 },
    );
  }
}
