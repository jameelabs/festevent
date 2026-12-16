type Environment = {
  ASSETS: {
    fetch: (input: RequestInfo | URL) => Promise<Response>;
  };
};

const RESERVED_ROOT_PATHS = new Set([
  'www',
  'api',
  'app',
  'admin',
  'portal',
  'cdn',
  'static',
  'main',
  'festevent',
  't',
  'explore',
  'campus',
  'results',
  'standings',
  'individual',
  'schedules',
  'schedule',
  'news',
  'media',
  'brochure',
  'gallery',
  'fest',
  'tenant-template',
  'login',
  'team',
  'judge',
  'announcer',
  'candidate',
  'candidate-search',
  'festival-view',
  'leaderboard',
  'participant-result',
  'stage-topic-display',
  'topic-display',
  'unavailable',
  'notifications',
  'settings',
  'unit-profile',
  'verify',
  'appeals',
  'bulk-import',
  'certificates',
  'communication',
  'festival-viewer',
  'forms-exports',
  'grace-marks',
  'how-to',
  'id-cards',
  'judges',
  'organisations',
  'participants',
  'reports',
  'smart-announcer',
  'stage-management',
  'team-leaders',
  'appearance',
  'tenant-guide',
  'tenant-settings',
  'tenants',
  'portal-manifest',
  'brand',
  'images',
  'assets',
  'videos',
  'fonts',
  'icons',
  'node_modules',
  '_expo',
]);

const VALID_TABS = new Set(['standings', 'results', 'schedules', 'schedule', 'media']);

function escapeAttr(value: string): string {
  return value.replace(/[&"<>]/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '"' ? '&quot;' : ch === '<' ? '&lt;' : '&gt;',
  );
}

export const onRequestGet: PagesFunction<Environment> = async ({ request, env, params, next }) => {
  const rawSlug = Array.isArray(params?.slug) ? params.slug[0] : params?.slug;
  const rawTab = Array.isArray(params?.tab) ? params.tab[0] : params?.tab;
  const slug = String(rawSlug || '').trim().toLowerCase();
  const tabKey = String(rawTab || '').trim().toLowerCase();

  if (
    !slug ||
    slug.includes('.') ||
    RESERVED_ROOT_PATHS.has(slug) ||
    !/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/i.test(slug) ||
    !VALID_TABS.has(tabKey)
  ) {
    return next();
  }

  const tab = tabKey === 'schedule' ? 'schedules' : tabKey;
  const tplUrl = new URL('/tenant-template.html', request.url);
  const assetResponse = await env.ASSETS.fetch(tplUrl);
  const html = await assetResponse.text();
  const metaTags = [
    `<meta name="festevent-tenant-slug" content="${escapeAttr(slug)}" />`,
    `<meta name="festevent-tenant-tab" content="${escapeAttr(tab)}" />`,
  ].join('\n    ');

  const injected = html.includes('</head>')
    ? html.replace('</head>', `    ${metaTags}\n  </head>`)
    : `${metaTags}\n${html}`;
  const headers = new Headers(assetResponse.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=0, must-revalidate');

  return new Response(injected, {
    status: assetResponse.status,
    statusText: assetResponse.statusText,
    headers,
  });
};
