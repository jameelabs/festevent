import type { AuthUser } from '../types';

export const SUPPORTED_AI_PROVIDERS = ['gemini', 'openai', 'anthropic'] as const;
export type AiProvider = (typeof SUPPORTED_AI_PROVIDERS)[number];

const ADMIN_ROLES = new Set(['admin', 'superadmin', 'super_admin', 'tenant_admin']);

export function normalizeAiProvider(raw: unknown): AiProvider | null {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'gemini' || clean === 'openai' || clean === 'anthropic') {
    return clean;
  }
  return null;
}

export function canManageTenantAiKeys(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.is_superadmin) return true;
  return ADMIN_ROLES.has(String(user.role || '').trim().toLowerCase());
}

export function resolveTargetTenantId(
  user: AuthUser | null | undefined,
  requestedTenantId?: string | null,
): string | null {
  if (!user) return null;
  const cleanRequested = String(requestedTenantId || '').trim();
  if (user.is_superadmin && cleanRequested) {
    return cleanRequested;
  }
  return user.tenant_id ? String(user.tenant_id).trim() : null;
}

export function validateTenantApiKeyInput(
  providerRaw: unknown,
  apiKeyRaw: unknown,
  labelRaw?: unknown,
):
  | { ok: true; provider: AiProvider; apiKey: string; label: string | null }
  | { ok: false; error: string } {
  const provider = normalizeAiProvider(providerRaw);
  if (!provider) {
    return { ok: false, error: 'Provider must be one of: gemini, openai, anthropic.' };
  }
  const apiKey = String(apiKeyRaw || '').trim();
  if (apiKey.length < 10 || apiKey.length > 512) {
    return { ok: false, error: 'Please enter a valid API key (10 to 512 characters).' };
  }
  if (/\s/.test(apiKey)) {
    return { ok: false, error: 'API key cannot contain spaces or line breaks.' };
  }
  const cleanLabel = String(labelRaw || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 80);
  return {
    ok: true,
    provider,
    apiKey,
    label: cleanLabel || null,
  };
}
