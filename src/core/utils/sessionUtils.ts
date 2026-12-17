export type StoredSessionLike = {
  access_token?: string | null;
  refresh_token?: string | null;
  expires_at?: number | null;
  user?: { id?: string | null } | null;
};

export type ApiLikeError = {
  code?: string | null;
  message?: string | null;
  status?: number | null;
};

/**
 * Decodes the `exp` claim (Unix seconds) from a JWT payload strictly for
 * client-side expiry detection (never for authorization decisions).
 */
export function decodeJwtExp(token: string | null | undefined): number | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    let jsonStr = '';
    if (typeof atob === 'function') {
      jsonStr = atob(padded);
    } else if (typeof Buffer !== 'undefined') {
      jsonStr = Buffer.from(padded, 'base64').toString('utf8');
    } else {
      return null;
    }
    const payload = JSON.parse(jsonStr) as { exp?: unknown };
    return typeof payload?.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp : null;
  } catch {
    return null;
  }
}

/**
 * Checks whether a locally cached session's access token is expired (or within
 * `skewSeconds` of expiring) using either `expires_at` or the JWT `exp` claim.
 */
export function isSessionAccessTokenExpired(
  session: StoredSessionLike | null | undefined,
  nowMs: number = Date.now(),
  skewSeconds = 30,
): boolean {
  if (!session?.access_token) return true;
  const nowSec = Math.floor(nowMs / 1000);
  const expFromSession =
    typeof session.expires_at === 'number' && Number.isFinite(session.expires_at)
      ? session.expires_at
      : null;
  const exp = expFromSession ?? decodeJwtExp(session.access_token);
  if (exp === null) return false;
  return exp <= nowSec + skewSeconds;
}

export function isAuthRejectedError(error: ApiLikeError | null | undefined): boolean {
  if (!error) return false;
  if (error.status === 401 || error.status === 403) return true;
  const code = String(error.code || '').toUpperCase();
  if (
    code === 'UNAUTHORIZED' ||
    code === 'INVALID_TOKEN' ||
    code === 'SESSION_REVOKED' ||
    code === 'USER_NOT_FOUND' ||
    code === 'INVALID_SESSION'
  ) {
    return true;
  }
  const msg = String(error.message || '').toLowerCase();
  return (
    msg.includes('authentication required') ||
    msg.includes('not authenticated') ||
    msg.includes('unauthorized') ||
    msg.includes('session has been revoked') ||
    msg.includes('invalid or expired')
  );
}

export function isNetworkFailureError(error: ApiLikeError | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  if (code === 'NETWORK_ERROR') return true;
  const msg = String(error.message || '').toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('load failed') ||
    msg.includes('networkerror')
  );
}
