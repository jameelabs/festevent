import { Hono } from 'hono';
import type { AppContext } from '../types';
import { generateUuid, sha256Hex } from '../utils/crypto';
import { decryptSecret, encryptSecret, maskApiKey } from '../utils/secretCrypto';
import {
  canManageTenantAiKeys,
  resolveTargetTenantId,
  validateTenantApiKeyInput,
  type AiProvider,
} from '../utils/aiPolicy';

export { SUPPORTED_AI_PROVIDERS, canManageTenantAiKeys, normalizeAiProvider, resolveTargetTenantId, validateTenantApiKeyInput } from '../utils/aiPolicy';
export type { AiProvider } from '../utils/aiPolicy';

export const aiRoutes = new Hono<AppContext>();

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-2.5-flash';

interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

function sanitizeHistory(raw: unknown): ChatHistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-16)
    .map((item: any) => {
      const role: 'user' | 'assistant' = item?.role === 'assistant' || item?.role === 'model' ? 'assistant' : 'user';
      const content = String(item?.content || '').trim().slice(0, 4000);
      return content ? { role, content } : null;
    })
    .filter((item): item is ChatHistoryMessage => Boolean(item));
}

async function callGeminiWithTenantKey(
  apiKey: string,
  message: string,
  history: ChatHistoryMessage[],
  systemInstruction: string,
  requestedModel?: string,
): Promise<string> {
  const safeRequested = String(requestedModel || '').trim();
  // Never allow deprecated 1.5/2.0 Gemini models
  const isDeprecated = /^gemini-(1\.5|2\.0|pro\b)/i.test(safeRequested);
  const candidateModels =
    safeRequested && !isDeprecated
      ? [safeRequested, FALLBACK_GEMINI_MODEL]
      : [PRIMARY_GEMINI_MODEL, FALLBACK_GEMINI_MODEL];

  const contents = [
    ...history.map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content }],
    })),
    {
      role: 'user',
      parts: [{ text: message }],
    },
  ];

  let lastErr = 'Gemini request failed.';
  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const payload: Record<string, unknown> = { contents };
    if (systemInstruction) {
      payload.systemInstruction = { parts: [{ text: systemInstruction }] };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const data = (await res.json()) as any;
      const parts = data?.candidates?.[0]?.content?.parts;
      const text = Array.isArray(parts)
        ? parts.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('').trim()
        : '';
      if (text) return text;
      lastErr = 'Gemini returned an empty response.';
      continue;
    }

    const errBody = (await res.json().catch(() => null)) as any;
    const errMsg = String(errBody?.error?.message || `HTTP ${res.status}`);
    lastErr = `Gemini API error (${res.status}): ${errMsg}`;

    // Only retry next candidate model if the model ID was not found / unsupported
    if (res.status !== 404 && !/not found|not supported/i.test(errMsg)) {
      break;
    }
  }

  throw new Error(lastErr);
}

async function callOpenAiWithTenantKey(
  apiKey: string,
  message: string,
  history: ChatHistoryMessage[],
  systemInstruction: string,
): Promise<string> {
  const messages: Array<{ role: string; content: string }> = [];
  if (systemInstruction) {
    messages.push({ role: 'system', content: systemInstruction });
  }
  for (const item of history) {
    messages.push({ role: item.role, content: item.content });
  }
  messages.push({ role: 'user', content: message });

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages,
    }),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as any;
    throw new Error(`OpenAI API error (${res.status}): ${errBody?.error?.message || res.statusText}`);
  }

  const data = (await res.json()) as any;
  const text = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('OpenAI returned an empty response.');
  return text;
}

async function callAnthropicWithTenantKey(
  apiKey: string,
  message: string,
  history: ChatHistoryMessage[],
  systemInstruction: string,
): Promise<string> {
  const messages = [
    ...history.map((item) => ({ role: item.role, content: item.content })),
    { role: 'user', content: message },
  ];

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-3-5-haiku-latest',
      max_tokens: 1024,
      ...(systemInstruction ? { system: systemInstruction } : {}),
      messages,
    }),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as any;
    throw new Error(`Anthropic API error (${res.status}): ${errBody?.error?.message || res.statusText}`);
  }

  const data = (await res.json()) as any;
  const text = Array.isArray(data?.content)
    ? data.content.map((c: any) => (c?.type === 'text' ? String(c.text || '') : '')).join('').trim()
    : '';
  if (!text) throw new Error('Anthropic returned an empty response.');
  return text;
}

async function formatMaskedKeyRow(
  row: {
    id: string;
    tenant_id: string | null;
    provider: string;
    key_name: string | null;
    key_value: string;
    is_active: number | boolean;
    created_at: string;
  },
  jwtSecret: string,
) {
  let masked = '••••••••';
  try {
    const raw = await decryptSecret(row.key_value, jwtSecret);
    masked = maskApiKey(raw);
  } catch {
    masked = '••••••••';
  }
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    provider: row.provider,
    label: row.key_name || null,
    masked_key: masked,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  };
}

// GET /api/ai/keys — list masked BYOK keys strictly for the authenticated tenant
aiRoutes.get('/keys', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  if (!canManageTenantAiKeys(user)) {
    return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Admin access required to manage AI keys' } }, 403);
  }

  const tenantId = resolveTargetTenantId(user, c.req.query('tenantId'));
  if (!tenantId) {
    return c.json({ data: null, error: { code: 'MISSING_TENANT', message: 'No tenant workspace associated with this account' } }, 400);
  }

  const res = await c.env.DB.prepare(
    `SELECT id, tenant_id, provider, key_name, key_value, is_active, created_at
     FROM system_api_keys
     WHERE tenant_id = ? AND provider IN ('gemini', 'openai', 'anthropic')
     ORDER BY created_at DESC`,
  )
    .bind(tenantId)
    .all<{
      id: string;
      tenant_id: string | null;
      provider: string;
      key_name: string | null;
      key_value: string;
      is_active: number;
      created_at: string;
    }>();

  const maskedRows = await Promise.all(
    (res.results ?? []).map((row) => formatMaskedKeyRow(row, c.env.JWT_SECRET)),
  );

  return c.json({ data: maskedRows, error: null });
});

// POST /api/ai/keys — attach a tenant's own AI provider key (encrypted at rest)
aiRoutes.post('/keys', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  if (!canManageTenantAiKeys(user)) {
    return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Admin access required to add AI keys' } }, 403);
  }

  const body = (await c.req.json().catch(() => ({}))) as {
    provider?: string;
    apiKey?: string;
    label?: string;
    tenantId?: string;
  };

  const tenantId = resolveTargetTenantId(user, body.tenantId);
  if (!tenantId) {
    return c.json({ data: null, error: { code: 'MISSING_TENANT', message: 'No tenant workspace associated with this account' } }, 400);
  }

  const validated = validateTenantApiKeyInput(body.provider, body.apiKey, body.label);
  if (!validated.ok) {
    return c.json({ data: null, error: { code: 'INVALID_INPUT', message: validated.error } }, 400);
  }

  const id = generateUuid();
  const now = new Date().toISOString();
  const encrypted = await encryptSecret(validated.apiKey, c.env.JWT_SECRET);

  await c.env.DB.prepare(
    `INSERT INTO system_api_keys (id, tenant_id, provider, key_name, key_value, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
  )
    .bind(id, tenantId, validated.provider, validated.label, encrypted, now)
    .run();

  return c.json(
    {
      data: {
        id,
        tenant_id: tenantId,
        provider: validated.provider,
        label: validated.label,
        masked_key: maskApiKey(validated.apiKey),
        is_active: true,
        created_at: now,
      },
      error: null,
    },
    201,
  );
});

// PATCH /api/ai/keys/:id — toggle active status or rename label strictly within caller's tenant
aiRoutes.patch('/keys/:id', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  if (!canManageTenantAiKeys(user)) {
    return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Admin access required' } }, 403);
  }

  const keyId = c.req.param('id');
  const body = (await c.req.json().catch(() => ({}))) as {
    is_active?: boolean;
    label?: string | null;
    tenantId?: string;
  };

  const tenantId = resolveTargetTenantId(user, body.tenantId);
  if (!tenantId) {
    return c.json({ data: null, error: { code: 'MISSING_TENANT', message: 'Missing tenant context' } }, 400);
  }

  const existing = await c.env.DB.prepare(
    `SELECT id, tenant_id, provider, key_name, key_value, is_active, created_at
     FROM system_api_keys
     WHERE id = ? AND tenant_id = ? AND provider IN ('gemini', 'openai', 'anthropic')
     LIMIT 1`,
  )
    .bind(keyId, tenantId)
    .first<{
      id: string;
      tenant_id: string | null;
      provider: string;
      key_name: string | null;
      key_value: string;
      is_active: number;
      created_at: string;
    }>();

  if (!existing) {
    return c.json({ data: null, error: { code: 'NOT_FOUND', message: 'API key not found in your workspace' } }, 404);
  }

  const nextActive = typeof body.is_active === 'boolean' ? (body.is_active ? 1 : 0) : existing.is_active;
  const nextLabel =
    body.label !== undefined
      ? String(body.label || '')
          .replace(/[\u0000-\u001f\u007f]/g, '')
          .trim()
          .slice(0, 80) || null
      : existing.key_name;

  await c.env.DB.prepare(
    `UPDATE system_api_keys SET is_active = ?, key_name = ? WHERE id = ? AND tenant_id = ?`,
  )
    .bind(nextActive, nextLabel, keyId, tenantId)
    .run();

  const formatted = await formatMaskedKeyRow(
    { ...existing, is_active: nextActive, key_name: nextLabel },
    c.env.JWT_SECRET,
  );
  return c.json({ data: formatted, error: null });
});

// DELETE /api/ai/keys/:id — delete key strictly within caller's tenant
aiRoutes.delete('/keys/:id', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  if (!canManageTenantAiKeys(user)) {
    return c.json({ data: null, error: { code: 'FORBIDDEN', message: 'Admin access required' } }, 403);
  }

  const keyId = c.req.param('id');
  const tenantId = resolveTargetTenantId(user, c.req.query('tenantId'));
  if (!tenantId) {
    return c.json({ data: null, error: { code: 'MISSING_TENANT', message: 'Missing tenant context' } }, 400);
  }

  const deleted = await c.env.DB.prepare(
    `DELETE FROM system_api_keys
     WHERE id = ? AND tenant_id = ? AND provider IN ('gemini', 'openai', 'anthropic')
     RETURNING id`,
  )
    .bind(keyId, tenantId)
    .first<{ id: string }>();

  if (!deleted) {
    return c.json({ data: null, error: { code: 'NOT_FOUND', message: 'API key not found in your workspace' } }, 404);
  }

  return c.json({ data: { id: deleted.id, deleted: true }, error: null });
});

// POST /api/ai/chat — strictly Tenant BYOK AI inference (ZERO platform/owner API key fallback)
aiRoutes.post('/chat', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    scope?: 'public' | 'admin';
    tenantId?: string;
    festivalId?: string;
    message?: string;
    history?: unknown;
    systemInstruction?: string;
    model?: string;
  };

  const scope = body.scope === 'admin' ? 'admin' : 'public';
  const message = String(body.message || '').trim().slice(0, 6000);
  if (!message) {
    return c.json({ ok: false, code: 'INVALID_INPUT', error: 'Message is required.' }, 400);
  }

  let resolvedTenantId: string | null = null;

  if (scope === 'admin') {
    const user = c.get('user');
    if (!user) {
      return c.json({ ok: false, code: 'UNAUTHORIZED', error: 'Authentication required for admin AI assistant.' }, 401);
    }
    if (!canManageTenantAiKeys(user)) {
      return c.json({ ok: false, code: 'FORBIDDEN', error: 'Admin access required.' }, 403);
    }
    resolvedTenantId = resolveTargetTenantId(user, body.tenantId);
  } else {
    const festivalId = String(body.festivalId || '').trim();
    if (festivalId) {
      const festival = await c.env.DB.prepare(
        `SELECT tenant_id FROM festival_calendar WHERE id = ? LIMIT 1`,
      )
        .bind(festivalId)
        .first<{ tenant_id: string | null }>();
      resolvedTenantId = festival?.tenant_id || null;
    }
    if (!resolvedTenantId && body.tenantId) {
      const tenant = await c.env.DB.prepare(`SELECT id FROM tenants WHERE id = ? LIMIT 1`)
        .bind(String(body.tenantId).trim())
        .first<{ id: string }>();
      resolvedTenantId = tenant?.id || null;
    }
    if (!resolvedTenantId) {
      const activeFestival = await c.env.DB.prepare(
        `SELECT tenant_id FROM festival_calendar WHERE is_active = 1 ORDER BY festival_year DESC LIMIT 1`,
      ).first<{ tenant_id: string | null }>();
      resolvedTenantId = activeFestival?.tenant_id || null;
    }
  }

  if (!resolvedTenantId) {
    return c.json({
      ok: false,
      code: 'TENANT_AI_KEY_REQUIRED',
      error: 'No workspace was found for this AI request. Attach a tenant API key in Admin → Settings → API Keys.',
    });
  }

  if (scope === 'public') {
    const now = Date.now();
    const windowStart = Math.floor(now / 600_000) * 600_000;
    const clientHash = await sha256Hex(`${resolvedTenantId}:${c.req.header('CF-Connecting-IP') || 'unknown'}`);
    const requestCount = await c.env.DB.prepare(
      `INSERT INTO tenant_ai_request_limits (tenant_id, client_hash, window_start, request_count)
       VALUES (?, ?, ?, 1)
       ON CONFLICT(tenant_id, client_hash, window_start) DO UPDATE SET
         request_count = tenant_ai_request_limits.request_count + 1
       WHERE tenant_ai_request_limits.request_count < 10
       RETURNING request_count`,
    )
      .bind(resolvedTenantId, clientHash, windowStart)
      .first<{ request_count: number }>();
    if (!requestCount) {
      return c.json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Public AI request limit reached. Try again later.',
      }, 429);
    }
    await c.env.DB.prepare(
      `DELETE FROM tenant_ai_request_limits WHERE window_start < ?`,
    )
      .bind(now - 86_400_000)
      .run();
  }

  const keyRes = await c.env.DB.prepare(
    `SELECT id, provider, key_value
     FROM system_api_keys
     WHERE tenant_id = ? AND is_active = 1 AND provider IN ('gemini', 'openai', 'anthropic')
     ORDER BY CASE provider WHEN 'gemini' THEN 0 WHEN 'openai' THEN 1 ELSE 2 END, created_at ASC`,
  )
    .bind(resolvedTenantId)
    .all<{ id: string; provider: AiProvider; key_value: string }>();

  const tenantKeys = keyRes.results ?? [];
  if (tenantKeys.length === 0) {
    return c.json({
      ok: false,
      code: 'TENANT_AI_KEY_REQUIRED',
      error:
        'AI features are not enabled for this workspace yet. Ask your workspace admin to attach their own Gemini, OpenAI, or Anthropic API key in Admin → Settings → API Keys.',
    });
  }

  const history = sanitizeHistory(body.history);
  const systemInstruction = String(body.systemInstruction || '').trim().slice(0, 12000);
  let lastError = 'The configured AI key could not complete this request.';

  for (const row of tenantKeys) {
    try {
      const rawKey = await decryptSecret(row.key_value, c.env.JWT_SECRET);
      if (!rawKey) continue;

      let responseText = '';
      if (row.provider === 'gemini') {
        responseText = await callGeminiWithTenantKey(
          rawKey,
          message,
          history,
          systemInstruction,
          body.model,
        );
      } else if (row.provider === 'openai') {
        responseText = await callOpenAiWithTenantKey(rawKey, message, history, systemInstruction);
      } else if (row.provider === 'anthropic') {
        responseText = await callAnthropicWithTenantKey(rawKey, message, history, systemInstruction);
      }

      if (responseText) {
        return c.json({
          ok: true,
          provider: row.provider,
          response: responseText,
        });
      }
    } catch (err: any) {
      const safeErr = String(err?.message || 'Provider error').replace(/AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}/g, '[redacted]');
      lastError = safeErr;
    }
  }

  return c.json({
    ok: false,
    code: 'TENANT_AI_PROVIDER_ERROR',
    error: `Your workspace API key returned an error. Please verify the key quota or replace it in Admin → Settings → API Keys. (${lastError})`,
  });
});
