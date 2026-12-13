(() => {
  const TEAM_COLORS = ['#0B70B8', '#0C8B69', '#F2A723', '#E85A28', '#F3B5C2'];
  const metaSlug = document.querySelector('meta[name="festevent-tenant-slug"]')?.content?.trim() || '';
  const metaTab = document.querySelector('meta[name="festevent-tenant-tab"]')?.content?.trim() || '';
  const pathParts = location.pathname.replace(/^\/+|\/+$/g, '').split('/');
  const pathSlug = pathParts[0] === 't' && pathParts[1] ? decodeURIComponent(pathParts[1]) : '';
  const pathTab = pathParts[0] === 't' && pathParts[2] ? pathParts[2].toLowerCase() : '';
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

  function setActiveTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.t-seg').forEach((btn) => {
      const match = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-selected', String(match));
    });
    renderTab();
  }

  document.querySelectorAll('.t-seg').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });

  document.getElementById('t-filter-input')?.addEventListener('input', (e) => {
    searchQuery = String(e.target.value || '').trim().toLowerCase();
    renderTab();
  });

  document.getElementById('t-refresh')?.addEventListener('click', () => loadTenantSite());

  function renderNotFound(requested) {
    document.title = 'Festival Not Found · Festevent by JAMEE Labs';
    document.getElementById('t-nav-title').textContent = 'Festevent';
    document.getElementById('t-title').textContent = requested
      ? `No festival found for "${requested}"`
      : 'Festival workspace not found';
    document.getElementById('t-tagline').textContent =
      'This subdomain has not been claimed yet. Launch your own festival website in minutes on Festevent by JAMEE Labs.';
    document.getElementById('t-meta-row').innerHTML = '';
    const panel = document.getElementById('t-panel');
    panel.innerHTML = '';
    const box = el('div', 't-empty');
    box.innerHTML = `
      <p style="margin:0 0 14px;font-weight:700;">Want to claim <code>${requested || 'yourfest'}.ourdomain.com</code>?</p>
      <a class="t-pill-btn t-pill-btn--primary" href="/login">Launch This Festival →</a>
    `;
    panel.appendChild(box);
  }

  function renderHeaderAndStats(data) {
    const tenant = data.tenant || {};
    const fest = data.festival || {};
    const stats = data.stats || {};
    const theme = tenant.template_theme || 'apple-editorial';
    const accent = tenant.site_accent_color || '#007AFF';

    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.setProperty('--t-accent', accent);

    const festName = fest.custom_name || tenant.name || 'Festevent Festival';
    document.title = `${festName} · Festevent by JAMEE Labs`;
    document.getElementById('t-nav-title').textContent = tenant.name || festName;
    document.getElementById('t-subdomain-pill').textContent = `${tenant.subdomain || slug}.${data.baseDomain || 'ourdomain.com'}`;
    if (tenant.site_logo_url) document.getElementById('t-logo').src = tenant.site_logo_url;

    document.getElementById('t-title').textContent = festName;
    document.getElementById('t-tagline').textContent =
      tenant.site_tagline || 'Live standings, published competition results, and stage schedules.';
    document.getElementById('t-footer-brand').textContent =
      `${tenant.name || festName} · Powered by Festevent — A JAMEE Labs Service`;

    const metaRow = document.getElementById('t-meta-row');
    metaRow.replaceChildren();
    if (tenant.site_venue) metaRow.append(el('span', 't-meta-chip', `Venue: ${tenant.site_venue}`));
    if (fest.start_date) {
      const range = fest.end_date ? `${fest.start_date} – ${fest.end_date}` : fest.start_date;
      metaRow.append(el('span', 't-meta-chip', `Dates: ${range}`));
    }
    metaRow.append(el('span', 't-meta-chip', `Template: ${theme.replace('-', ' ')}`));

    document.getElementById('kpi-teams').textContent = String(stats.teams ?? (data.leaderboard || []).length ?? 0);
    document.getElementById('kpi-results').textContent = String(stats.publishedResults ?? (data.publishedResults || []).length ?? 0);
    document.getElementById('kpi-schedules').textContent = String(stats.schedules ?? (data.schedules || []).length ?? 0);
    document.getElementById('kpi-participants').textContent = String(stats.participants ?? 0);

    const candLink = document.getElementById('t-candidate-link');
    if (candLink && tenant.id) {
      candLink.href = `/candidate-search?tenant_id=${encodeURIComponent(tenant.id)}`;
    }
    document.getElementById('t-updated-at').textContent = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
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
        badge.style.background = TEAM_COLORS[idx % TEAM_COLORS.length];
        badge.style.color = idx % TEAM_COLORS.length === 4 || idx % TEAM_COLORS.length === 2 ? '#1D1E20' : '#FFFFFF';
        const info = el('div', '');
        const title = el('strong', '', row.organisation_name || 'Participating Unit');
        title.style.display = 'block';
        const sub = el('small', '', `${Number(row.first_place_count || 0)} 1st · ${Number(row.second_place_count || 0)} 2nd · ${Number(row.third_place_count || 0)} 3rd (${Number(row.result_count || 0)} results)`);
        sub.style.color = 'var(--t-muted)';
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
        head.append(el('span', 't-status-pill is-done', grp.code || grp.type), el('span', 't-meta-chip', `${grp.rows.length} ranked`));
        const title = el('h3', '', grp.title);
        title.style.margin = '0';
        const list = el('div', '');
        list.style.cssText = 'display:grid;gap:8px;';
        grp.rows.slice(0, 4).forEach((entry) => {
          const line = el('div', '');
          line.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:12px;background:var(--t-muted-surface);font-size:0.86rem;';
          const rankTxt = entry.rank ? `#${entry.rank}` : entry.grade || '•';
          const who = el('span', '', `${rankTxt}  ${entry.participant_name || entry.organisation_name || 'Participant'}`);
          who.style.fontWeight = '700';
          const right = el('span', '', `${entry.organisation_name || ''} ${entry.grade ? `(${entry.grade})` : ''}`.trim());
          right.style.color = 'var(--t-muted)';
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
        const badgeCls = st === 'ongoing' ? 't-status-pill is-live' : st === 'completed' ? 't-status-pill is-done' : 't-status-pill';
        const head = el('div', '');
        head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
        head.append(el('span', badgeCls, st), el('span', 't-meta-chip', s.venue_name || 'Main Stage'));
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
        img.style.cssText = 'width:100%;border-radius:14px;aspect-ratio:16/10;object-fit:cover;';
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
      document.getElementById('t-panel').replaceChildren(
        el('div', 't-empty', 'Unable to connect to the Festevent festival service right now. Please refresh.'),
      );
    }
  }

  loadTenantSite();
})();
