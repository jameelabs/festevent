type Environment = {
  ASSETS: {
    fetch: (input: RequestInfo | URL) => Promise<Response>;
  };
};

function escapeAttr(value: string): string {
  return value.replace(/[&"<>]/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '"' ? '&quot;' : ch === '<' ? '&lt;' : '&gt;',
  );
}

const VALID_TABS = new Set(['standings', 'results', 'schedules', 'schedule', 'media']);

export const onRequestGet: PagesFunction<Environment> = async ({ request, env, params }) => {
  const rawPath = (params as { path?: string | string[] })?.path;
  const segments = Array.isArray(rawPath)
    ? rawPath
    : typeof rawPath === 'string'
      ? rawPath.split('/').filter(Boolean)
      : new URL(request.url).pathname.replace(/^\/t\/?/, '').split('/').filter(Boolean);

  const slug = String(segments[0] || '').trim().toLowerCase();
  const rawTab = String(segments[1] || 'standings').trim().toLowerCase();
  const tab = VALID_TABS.has(rawTab) ? (rawTab === 'schedule' ? 'schedules' : rawTab) : 'standings';

  if (!slug) {
    return Response.redirect(new URL('/', request.url).toString(), 302);
  }

  const tplUrl = new URL('/tenant-template.html', request.url);
  const assetResponse = await env.ASSETS.fetch(tplUrl);
  const html = await assetResponse.text();
  const metaTags = [
    `<meta name="festevent-tenant-slug" content="${escapeAttr(slug)}" />`,
    `<meta name="festevent-tenant-tab" content="${escapeAttr(tab)}" />`,
  ].join('\n    ');

  const injected = html.includes('</head>') ? html.replace('</head>', `    ${metaTags}\n  </head>`) : `${metaTags}\n${html}`;
  const headers = new Headers(assetResponse.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=0, must-revalidate');

  return new Response(injected, {
    status: assetResponse.status,
    statusText: assetResponse.statusText,
    headers,
  });
};
