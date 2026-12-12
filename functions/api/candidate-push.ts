type Environment = {
  FESTEVENT_API_URL?: string;
  EXPO_PUBLIC_API_URL?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

type PagesContext = {
  request: Request;
  env: Environment;
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function onRequestGet({ env }: PagesContext): Promise<Response> {
  return jsonResponse({
    ok: true,
    service: 'festevent-candidate-push',
    vapidPublicKey: env.VAPID_PUBLIC_KEY || null,
    subject: env.VAPID_SUBJECT || 'mailto:admin@festevent.app',
  });
}

const DEFAULT_API_BASE = 'https://festevent-api.rahawebcompany.workers.dev';

export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, any>;
  const apiBase = (env.FESTEVENT_API_URL || env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
  const action = String(body.action || 'subscribe');

  if (action === 'subscribe' && body.subscription?.endpoint) {
    if (apiBase) {
      await fetch(`${apiBase}/api/db/admin_web_push_subscriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upsert: true,
          onConflict: 'endpoint',
          rows: {
            tenant_id: body.tenant_id || 'fe-tenant-0001',
            endpoint: body.subscription.endpoint,
            p256dh: body.subscription.keys?.p256dh || null,
            auth: body.subscription.keys?.auth || null,
          },
        }),
      }).catch(() => null);
    }
    return jsonResponse({
      ok: true,
      title: 'Festevent 2026 Alerts Enabled',
      body: 'You will receive alerts here when your Festevent 2026 results are published.',
    });
  }

  if (action === 'notify') {
    const title = String(body.title || 'Festevent 2026 Result Update').trim().slice(0, 100);
    const message = String(body.body || 'New Festevent results have been published.').trim();
    if (apiBase) {
      await fetch(`${apiBase}/api/functions/send-notification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: body.tenant_id || 'fe-tenant-0001',
          title,
          body: message,
        }),
      }).catch(() => null);
    }
    return jsonResponse({ ok: true, title, body: message });
  }

  return jsonResponse({ ok: true, action });
}
