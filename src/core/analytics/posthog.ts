const POSTHOG_PROJECT_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY?.trim() || '';
const POSTHOG_HOST = (process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com')
  .replace(/\/+$/, '');
const SESSION_ID_KEY = 'festevent_posthog_session_id';

function getSessionId(): string {
  try {
    const stored = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (stored) return stored;
    const generated = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.sessionStorage.setItem(SESSION_ID_KEY, generated);
    return generated;
  } catch {
    return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export function capturePageView(route: string): void {
  if (!POSTHOG_PROJECT_KEY || typeof window === 'undefined') return;

  const safeRoute = `/${route
    .split('/')
    .filter((segment) => segment && !segment.startsWith('('))
    .map((segment) => segment.startsWith('[') && segment.endsWith(']') ? ':param' : segment)
    .join('/')}`;
  const payload = {
    api_key: POSTHOG_PROJECT_KEY,
    event: '$pageview',
    properties: {
      distinct_id: getSessionId(),
      $current_url: `${window.location.origin}${safeRoute}`,
      $pathname: safeRoute,
      $host: window.location.host,
      $ip: 0,
    },
  };

  void fetch(`${POSTHOG_HOST}/i/v0/e/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch((error: unknown) => {
    console.warn('PostHog pageview could not be sent:', error);
  });
}
