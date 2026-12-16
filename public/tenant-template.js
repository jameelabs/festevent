(() => {
  const DEFAULT_ACCENT = '#F06A8A';
  const EDITORIAL_PHOTOS = {
    hero: '/images/editorial/festival-hero.jpg',
    stage: '/images/editorial/festival-stage.jpg',
    crowd: '/images/editorial/festival-crowd.jpg',
  };
  const RANK_SWATCHES = ['#FCD919', '#B1D577', '#9A7BB5', '#F48F6C', '#E8DDF4'];

  const RESERVED_ROOT_PATHS = new Set([
    '', 't', 'api', 'explore', 'festevent', 'campus', 'results', 'standings', 'individual',
    'schedules', 'schedule', 'news', 'media', 'brochure', 'gallery', 'fest', 'tenant-template',
    'login', 'admin', 'team', 'judge', 'announcer', 'candidate', 'candidate-search',
    'festival-view', 'leaderboard', 'participant-result', 'stage-topic-display', 'topic-display',
    'unavailable', 'notifications', 'settings', 'unit-profile', 'verify', 'appeals',
    'bulk-import', 'certificates', 'communication', 'festival-viewer', 'forms-exports',
    'grace-marks', 'how-to', 'id-cards', 'judges', 'organisations', 'participants', 'reports',
    'smart-announcer', 'stage-management', 'team-leaders', 'appearance', 'tenant-guide',
    'tenant-settings', 'tenants', 'brand', 'images', 'assets', 'videos', 'fonts', 'icons',
  ]);

  const metaSlug = document.querySelector('meta[name="festevent-tenant-slug"]')?.content?.trim() || '';
  const metaTab = document.querySelector('meta[name="festevent-tenant-tab"]')?.content?.trim() || '';
  const pathParts = location.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  let pathSlug = '';
  let pathTab = '';
  if (pathParts[0] === 't' && pathParts[1]) {
    pathSlug = decodeURIComponent(pathParts[1]);
    pathTab = pathParts[2] ? pathParts[2].toLowerCase() : '';
  } else if (
    pathParts[0] &&
    !pathParts[0].includes('.') &&
    !RESERVED_ROOT_PATHS.has(pathParts[0].toLowerCase())
  ) {
    pathSlug = decodeURIComponent(pathParts[0]);
    pathTab = pathParts[1] ? pathParts[1].toLowerCase() : '';
  }
  const params = new URLSearchParams(location.search);
  const querySlug = params.get('slug') || params.get('subdomain') || '';

  const slug = (metaSlug || pathSlug || querySlug).trim().toLowerCase();
  let activeTab = (metaTab || pathTab || 'standings').toLowerCase();
  if (!['standings', 'results', 'schedules', 'media'].includes(activeTab)) activeTab = 'standings';

  let siteData = null;
  let searchQuery = '';

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = String(text);
    return node;
  };

  function normalizeHex(raw) {
    if (typeof raw !== 'string') return DEFAULT_ACCENT;
    const cleaned = raw.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
      return `#${cleaned.split('').map((c) => c + c).join('').toUpperCase()}`;
    }
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      return `#${cleaned.toUpperCase()}`;
    }
    return DEFAULT_ACCENT;
  }

  function hexToRgb(hex) {
    const n = normalizeHex(hex).slice(1);
    return {
      r: parseInt(n.slice(0, 2), 16),
      g: parseInt(n.slice(2, 4), 16),
      b: parseInt(n.slice(4, 6), 16),
    };
  }

  function mixHex(a, b, ratio) {
    const t = Math.max(0, Math.min(1, ratio));
    const ca = hexToRgb(a);
    const cb = hexToRgb(b);
    const toHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(ca.r + (cb.r - ca.r) * t)}${toHex(ca.g + (cb.g - ca.g) * t)}${toHex(ca.b + (cb.b - ca.b) * t)}`;
  }

  function luminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const chan = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
  }

  function applyTenantEditorialPalette(rawAccent) {
    const brand = normalizeHex(rawAccent);
    const start = mixHex(brand, '#F06A8A', 0.28);
    const mid = mixHex(brand, '#F4A064', 0.48);
    const warmGold = mixHex(brand, '#F6C94E', 0.74);
    const limeEnd = mixHex(brand, '#B1D577', 0.8);
    const bandStart = mixHex(brand, '#E66D8A', 0.34);
    const bandMid = mixHex(brand, '#F29A6D', 0.56);
    const bandEnd = mixHex(brand, '#B3D16A', 0.76);
    const footerStart = mixHex(brand, '#F8D4D8', 0.68);
    const footerMid = mixHex(brand, '#FCE7BE', 0.78);
    const footerEnd = mixHex(brand, '#E3EAB2', 0.82);
    const plumEnd = mixHex(brand, '#9A7BB5', 0.55);

    const avgLum = (luminance(bandStart) + luminance(bandMid)) / 2;
    const inkOnBand = avgLum > 0.45 ? '#1B1A19' : '#FFFFFF';

    const root = document.documentElement.style;
    root.setProperty('--t-accent', brand);
    root.setProperty('--t-accent-ink', inkOnBand);
    root.setProperty('--t-hero-grad', `linear-gradient(128deg, ${start} 0%, ${mid} 36%, ${warmGold} 72%, ${limeEnd} 100%)`);
    root.setProperty('--t-band-grad', `linear-gradient(124deg, ${bandStart} 0%, ${bandMid} 48%, ${bandEnd} 100%)`);
    root.setProperty('--t-footer-grad', `linear-gradient(112deg, ${footerStart} 0%, ${footerMid} 52%, ${footerEnd} 100%)`);
    root.setProperty('--t-card-grad', `linear-gradient(160deg, ${start} 0%, ${mid} 55%, ${plumEnd} 100%)`);
  }

  function setActiveTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.t-seg').forEach((btn) => {
      const match = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-selected', String(match));
    });
    document.querySelectorAll('.t-nav-link, .t-mobile-nav-link').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.jumpTab === tab);
    });
    renderTab();
  }

  document.querySelectorAll('.t-seg').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });

  document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.jumpTab;
      if (targetTab) setActiveTab(targetTab);
      document.getElementById('t-explorer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.getElementById('t-filter-input')?.addEventListener('input', (e) => {
    searchQuery = String(e.target.value || '').trim().toLowerCase();
    renderTab();
  });

  document.getElementById('t-refresh')?.addEventListener('click', () => loadTenantSite());

  function renderNotFound(requested) {
    applyTenantEditorialPalette(DEFAULT_ACCENT);
    document.title = 'Festival Not Found · Festevent by JAMEE Labs';
    document.getElementById('t-nav-title').textContent = 'Festevent';
    document.getElementById('t-title').textContent = requested
      ? `No festival found for "${requested}"`
      : 'Festival workspace not found';
    document.getElementById('t-tagline').textContent =
      'This festival link has not been claimed yet. Launch your own festival website in minutes on Festevent by JAMEE Labs.';
    document.getElementById('t-meta-row').innerHTML = '';
    const panel = document.getElementById('t-panel');
    panel.innerHTML = '';
    const box = el('div', 't-empty');
    box.innerHTML = `
      <p style="margin:0 0 14px;font-weight:700;">Want to claim <code>festevent.com/${requested || 'yourfest'}</code>?</p>
      <a class="t-cta-btn" href="/login">Launch This Festival &rarr;</a>
    `;
    panel.appendChild(box);
  }

  function renderEditorialHighlights(data) {
    const leaderboard = data.leaderboard || [];
    const schedules = data.schedules || [];
    const media = (data.media || []).filter((m) => m && m.public_url);
    const fest = data.festival || {};
    const tenant = data.tenant || {};
    const festName = fest.custom_name || tenant.name || 'Festival';

    // Update hero and bento images using tenant published media when available, with editorial fallbacks
    const heroPhoto = document.getElementById('t-hero-photo');
    const bento1 = document.getElementById('t-bento-photo-1');
    const bento2 = document.getElementById('t-bento-photo-2');
    const bento3 = document.getElementById('t-bento-photo-3');
    if (heroPhoto) heroPhoto.src = media[0]?.public_url || EDITORIAL_PHOTOS.hero;
    if (bento1) bento1.src = media[1]?.public_url || EDITORIAL_PHOTOS.stage;
    if (bento2) bento2.src = media[2]?.public_url || EDITORIAL_PHOTOS.crowd;
    if (bento3) bento3.src = media[3]?.public_url || EDITORIAL_PHOTOS.hero;

    // Floating hero highlight card (leading team or live stage)
    const kickerEl = document.getElementById('t-highlight-kicker');
    const titleEl = document.getElementById('t-highlight-title');
    const subEl = document.getElementById('t-highlight-sub');
    const thumbEl = document.getElementById('t-highlight-thumb');
    const liveStage = schedules.find((s) => String(s.status || '').toLowerCase() === 'ongoing');
    if (leaderboard.length > 0) {
      const leader = leaderboard[0];
      if (kickerEl) kickerEl.textContent = 'Current #1 Leader';
      if (titleEl) titleEl.textContent = leader.organisation_name || 'Leading House';
      if (subEl) {
        subEl.textContent = `${Number(leader.total_points || 0)} pts · ${Number(leader.first_place_count || 0)} first places`;
      }
    } else if (liveStage) {
      if (kickerEl) kickerEl.textContent = 'Live On Stage';
      if (titleEl) titleEl.textContent = liveStage.item_name_en || liveStage.item_name_ml || 'Stage Session';
      if (subEl) subEl.textContent = liveStage.venue_name || 'Main Auditorium';
    } else {
      if (kickerEl) kickerEl.textContent = 'Live Scoreboard';
      if (titleEl) titleEl.textContent = festName;
      if (subEl) subEl.textContent = 'Scores & stage results update automatically';
    }
    if (thumbEl) thumbEl.src = media[0]?.public_url || EDITORIAL_PHOTOS.stage;

    // Wavy band: Top 4 Leading Teams Podium
    const podiumGrid = document.getElementById('t-podium-grid');
    if (podiumGrid) {
      podiumGrid.replaceChildren();
      const topTeams = leaderboard.slice(0, 4);
      if (!topTeams.length) {
        const emptyArch = el('div', 't-arch-card');
        emptyArch.style.gridColumn = '1 / -1';
        emptyArch.append(
          el('span', 't-arch-rank', '1st'),
          el('strong', '', 'Standings Coming Live'),
          el('span', 't-arch-meta', 'Top leading houses will appear here as soon as results are published.'),
        );
        podiumGrid.append(emptyArch);
      } else {
        topTeams.forEach((team, idx) => {
          const card = el('article', 't-arch-card');
          const rankLabel = idx === 0 ? '1st' : idx === 1 ? '2nd' : idx === 2 ? '3rd' : `#${idx + 1}`;
          card.append(
            el('span', 't-arch-rank', rankLabel),
            el('strong', '', team.organisation_name || 'Participating House'),
            el('span', 't-arch-points', `${Number(team.total_points || 0)}`),
            el(
              'span',
              't-arch-meta',
              `pts · ${Number(team.first_place_count || 0)} gold · ${Number(team.result_count || 0)} results`,
            ),
          );
          podiumGrid.append(card);
        });
      }
    }

    // 3-Column Vertical Moments & Gallery Strip
    const momentsGrid = document.getElementById('t-moments-grid');
    if (momentsGrid) {
      momentsGrid.replaceChildren();
      const firstPhoto = media[0]?.public_url || EDITORIAL_PHOTOS.stage;
      const firstCaption = media[0]?.title || 'Stage & Trophy Spotlight';
      const secondPhoto = media[1]?.public_url || EDITORIAL_PHOTOS.crowd;
      const secondCaption = media[1]?.title || 'Festival Amphitheater & Decor';

      const makePhotoCard = (src, tag, title) => {
        const card = el('article', 't-moment-card');
        const img = document.createElement('img');
        img.src = src;
        img.alt = title;
        img.referrerPolicy = 'no-referrer';
        const scrim = el('div', 't-moment-scrim');
        scrim.append(el('span', '', tag), el('strong', '', title));
        card.append(img, scrim);
        return card;
      };

      const quoteCard = el('article', 't-moment-card t-moment-quote');
      const latestResult = (data.publishedResults || [])[0];
      const quoteBody = latestResult
        ? `“${latestResult.participant_name || latestResult.organisation_name} claimed ${latestResult.rank ? `Rank #${latestResult.rank}` : latestResult.grade || 'top honors'} in ${latestResult.item_name_en || 'competition'}.”`
        : `“Experience ${festName} live — transparent judging, instant results, and clash-free schedules for every participant.”`;
      const quoteFoot = latestResult
        ? `${latestResult.organisation_name || festName} · Verified Result`
        : `${tenant.site_venue || festName} · Live Bulletin`;

      quoteCard.append(
        el('span', 't-moment-quote-kicker', 'Live Festival Bulletin'),
        el('blockquote', '', quoteBody),
        el('span', 't-moment-quote-foot', quoteFoot),
      );

      momentsGrid.append(
        makePhotoCard(firstPhoto, 'Festival Gallery', firstCaption),
        quoteCard,
        makePhotoCard(secondPhoto, 'Live Moments', secondCaption),
      );
    }
  }

  function renderHeaderAndStats(data) {
    const tenant = data.tenant || {};
    const fest = data.festival || {};
    const stats = data.stats || {};
    const accent = tenant.site_accent_color || DEFAULT_ACCENT;

    applyTenantEditorialPalette(accent);

    const festName = fest.custom_name || tenant.name || 'Festevent Festival';
    document.title = `${festName} · Festevent by JAMEE Labs`;
    document.getElementById('t-nav-title').textContent = tenant.name || festName;
    document.getElementById('t-subdomain-pill').textContent = `${data.baseDomain || 'festevent.com'}/${tenant.subdomain || slug}`;
    if (tenant.site_logo_url) document.getElementById('t-logo').src = tenant.site_logo_url;

    document.getElementById('t-title').textContent = festName;
    document.getElementById('t-tagline').textContent =
      tenant.site_tagline || 'Live standings, published competition results, and stage schedules.';
    const footerTitle = document.getElementById('t-footer-title');
    if (footerTitle) footerTitle.textContent = festName;
    document.getElementById('t-footer-brand').textContent =
      `${tenant.name || festName} · Powered by Festevent — A JAMEE Labs Service`;

    const metaRow = document.getElementById('t-meta-row');
    metaRow.replaceChildren();
    const metaParts = [];
    if (tenant.site_venue) metaParts.push(tenant.site_venue);
    if (fest.start_date) {
      metaParts.push(fest.end_date ? `${fest.start_date} – ${fest.end_date}` : fest.start_date);
    }
    metaParts.push('Verified Live Feed');
    metaRow.textContent = metaParts.join('  ·  ');

    document.getElementById('kpi-teams').textContent = String(stats.teams ?? (data.leaderboard || []).length ?? 0);
    document.getElementById('kpi-results').textContent = String(stats.publishedResults ?? (data.publishedResults || []).length ?? 0);
    document.getElementById('kpi-schedules').textContent = String(stats.schedules ?? (data.schedules || []).length ?? 0);
    document.getElementById('kpi-participants').textContent = String(stats.participants ?? 0);

    const candHref = tenant.id ? `/candidate-search?tenant_id=${encodeURIComponent(tenant.id)}` : '/candidate-search';
    const candLink = document.getElementById('t-candidate-link');
    const footerCandLink = document.getElementById('t-footer-candidate-link');
    if (candLink) candLink.href = candHref;
    if (footerCandLink) footerCandLink.href = candHref;

    document.getElementById('t-updated-at').textContent = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    renderEditorialHighlights(data);
  }

  function renderTab() {
    const panel = document.getElementById('t-panel');
    if (!siteData) return;
    panel.replaceChildren();

    if (activeTab === 'standings') {
      const rows = (siteData.leaderboard || []).filter((r) =>
        !searchQuery || String(r.organisation_name || '').toLowerCase().includes(searchQuery),
      );
      if (!rows.length) {
        panel.append(el('div', 't-empty', 'No team standings match your filter yet.'));
        return;
      }
      const grid = el('div', 't-panel-grid');
      rows.forEach((row, idx) => {
        const card = el('div', 't-rank-row');
        const left = el('div', '');
        left.style.cssText = 'display:flex;align-items:center;gap:14px;min-width:0;';
        const badge = el('span', 't-rank-badge', String(idx + 1));
        const swatch = RANK_SWATCHES[idx % RANK_SWATCHES.length];
        badge.style.background = swatch;
        badge.style.color = idx % RANK_SWATCHES.length === 2 ? '#FFFFFF' : '#1B1A19';
        const info = el('div', '');
        info.style.cssText = 'min-width:0;overflow:hidden;';
        const title = el('strong', '', row.organisation_name || 'Participating Unit');
        title.style.cssText = 'display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        const sub = el('small', '', `${Number(row.first_place_count || 0)} 1st · ${Number(row.second_place_count || 0)} 2nd · ${Number(row.third_place_count || 0)} 3rd (${Number(row.result_count || 0)} results)`);
        sub.style.cssText = 'display:block;color:var(--t-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        info.append(title, sub);
        left.append(badge, info);
        const pts = el('span', 't-points-pill', `${Number(row.total_points || 0)} pts`);
        card.append(left, pts);
        grid.append(card);
      });
      panel.append(grid);
      return;
    }

    if (activeTab === 'results') {
      const rows = (siteData.publishedResults || []).filter((r) => {
        if (!searchQuery) return true;
        const hay = `${r.item_name_en || ''} ${r.item_code || ''} ${r.participant_name || ''} ${r.organisation_name || ''} ${r.grade || ''}`.toLowerCase();
        return hay.includes(searchQuery);
      });
      if (!rows.length) {
        panel.append(el('div', 't-empty', 'No published results match your search.'));
        return;
      }
      const groups = new Map();
      rows.forEach((r) => {
        const key = r.item_id || r.item_code || r.item_name_en || 'item';
        if (!groups.has(key)) {
          groups.set(key, {
            title: r.item_name_en || r.item_name_ml || 'Competition Item',
            code: r.item_code || '',
            type: r.item_type || 'stage',
            rows: [],
          });
        }
        groups.get(key).rows.push(r);
      });
      const grid = el('div', 't-cards-grid');
      groups.forEach((grp) => {
        const card = el('article', 't-card');
        const head = el('div', '');
        head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
        head.append(
          el('span', 't-status-text is-done', grp.code || grp.type),
          el('span', 't-status-text', `${grp.rows.length} ranked`),
        );
        const title = el('h3', '', grp.title);
        title.style.margin = '0';
        const list = el('div', '');
        list.style.cssText = 'display:grid;gap:8px;';
        grp.rows.slice(0, 4).forEach((entry) => {
          const line = el('div', '');
          line.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 10px;padding:9px 12px;border-radius:14px;background:var(--t-cream);font-size:0.86rem;';
          const rankTxt = entry.rank ? `#${entry.rank}` : entry.grade || '•';
          const who = el('span', '', `${rankTxt}  ${entry.participant_name || entry.organisation_name || 'Participant'}`);
          who.style.cssText = 'font-weight:700;min-width:0;overflow-wrap:anywhere;';
          const right = el('span', '', `${entry.organisation_name || ''} ${entry.grade ? `(${entry.grade})` : ''}`.trim());
          right.style.cssText = 'color:var(--t-muted);font-size:0.8rem;';
          line.append(who, right);
          list.append(line);
        });
        card.append(head, title, list);
        grid.append(card);
      });
      panel.append(grid);
      return;
    }

    if (activeTab === 'schedules') {
      const rows = (siteData.schedules || []).filter((s) => {
        if (!searchQuery) return true;
        const hay = `${s.item_name_en || ''} ${s.venue_name || ''} ${s.status || ''}`.toLowerCase();
        return hay.includes(searchQuery);
      });
      if (!rows.length) {
        panel.append(el('div', 't-empty', 'No scheduled sessions match your filter.'));
        return;
      }
      const grid = el('div', 't-cards-grid');
      rows.forEach((s) => {
        const card = el('article', 't-card');
        const st = String(s.status || 'scheduled').toLowerCase();
        const badgeCls = st === 'ongoing' ? 't-status-text is-live' : st === 'completed' ? 't-status-text is-done' : 't-status-text';
        const head = el('div', '');
        head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
        head.append(el('span', badgeCls, st), el('span', 't-status-text', s.venue_name || 'Main Stage'));
        const title = el('h3', '', s.item_name_en || s.item_name_ml || 'Program Session');
        title.style.margin = '0';
        const timeTxt = s.start_time ? new Date(s.start_time).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Time TBA';
        const meta = el('p', '', `${timeTxt} · ${s.item_code || 'Event'}`);
        meta.style.cssText = 'margin:0;color:var(--t-muted);font-size:0.86rem;';
        card.append(head, title, meta);
        grid.append(card);
      });
      panel.append(grid);
      return;
    }

    const media = siteData.media || [];
    if (!media.length) {
      panel.append(el('div', 't-empty', 'Result posters and festival media will appear here once published.'));
      return;
    }
    const grid = el('div', 't-cards-grid');
    media.forEach((m) => {
      const card = el('article', 't-card');
      if (m.public_url) {
        const img = document.createElement('img');
        img.src = m.public_url;
        img.alt = m.title || 'Festival media';
        img.referrerPolicy = 'no-referrer';
        img.style.cssText = 'width:100%;border-radius:16px;aspect-ratio:16/10;object-fit:cover;';
        card.append(img);
      }
      card.append(el('strong', '', m.title || 'Published Asset'));
      grid.append(card);
    });
    panel.append(grid);
  }

  async function loadTenantSite() {
    try {
      const qs = new URLSearchParams();
      if (slug) qs.set('slug', slug);
      qs.set('host', location.hostname);
      const res = await fetch(`/api/public-tenant?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        renderNotFound(slug || location.hostname);
        return;
      }
      siteData = data;
      renderHeaderAndStats(data);
      setActiveTab(activeTab);
    } catch {
      applyTenantEditorialPalette(DEFAULT_ACCENT);
      document.getElementById('t-panel').replaceChildren(
        el('div', 't-empty', 'Unable to connect to the Festevent festival service right now. Please refresh.'),
      );
    }
  }

  loadTenantSite();
})();
