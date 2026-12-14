import { apiClient } from '../../core/config/apiClient';
import { buildPublicFestivalContext, sanitizeResponse } from '../../services/publicAiService';

export async function POST(request: Request) {
  try {
    const body = await request.json() as {
      message?: unknown;
      chatHistory?: unknown;
      festivalId?: unknown;
    };
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) return Response.json({ error: 'Message field is required.' }, { status: 400 });

    let festivalId = typeof body.festivalId === 'string' ? body.festivalId : '';
    if (!festivalId) {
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
      festivalId = activeFestival.id;
    }

    const festivalContext = await buildPublicFestivalContext(festivalId);
    const { data, error } = await apiClient.functions.invoke<{ response?: string }>('tenant-ai', {
      body: {
        operation: 'chat',
        audience: 'public',
        festivalId,
        message,
        history: Array.isArray(body.chatHistory) ? body.chatHistory : [],
        context: festivalContext,
      },
      headers: request.headers.get('Authorization')
        ? { Authorization: request.headers.get('Authorization') as string }
        : undefined,
    });

    if (error) {
      return Response.json({ error: error.message }, { status: error.status || 502 });
    }
    if (!data?.response) return Response.json({ error: 'No response from the tenant AI service.' }, { status: 502 });
    return Response.json({ response: sanitizeResponse(data.response) });
  } catch (error) {
    console.error('Error in public-ai-chat API route:', error);
    return Response.json({ error: 'Unable to process the AI request.' }, { status: 500 });
  }
}
