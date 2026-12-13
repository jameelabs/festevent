// Live public standings from /api/public-version & /api/public-snapshot
if (typeof window !== 'undefined') {
  window.__festeventSmoothScrollTo = (target, offset = 0) => {
    document.documentElement.classList.remove('is-locked');
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return;
    const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY + offset));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top, behavior: reduced ? 'instant' : 'smooth' });
  };
}

const DEFAULT_TENANT = '45a0c1a0-bda0-4806-8477-f3fd3d6dfbbe';
const LEGACY_TENANT_ALIAS = 'f87172d1-ed27-4db4-842c-cc00d3d56de2';
let cachedSnapshot = null;

function readStoredSnapshot(key) {
  try {
    const raw = localStorage.getItem(key) ?? sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStoredSnapshot(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }
}

function clearStoredSnapshot(key) {
  try { localStorage.removeItem(key); } catch {}
  try { sessionStorage.removeItem(key); } catch {}
}

function getScope() {
  const params = new URLSearchParams(location.search);
  const rawTenant = params.get('tenant_id');
  const isDefaultTenant = !rawTenant || rawTenant === DEFAULT_TENANT || rawTenant === LEGACY_TENANT_ALIAS;
  const tenant = isDefaultTenant ? DEFAULT_TENANT : rawTenant;
  const customTenant = isDefaultTenant ? null : rawTenant;
  const festivalId = params.get('festival_id');
  return { tenant, customTenant, festivalId };
}

const SNAP_VERSION_COOLDOWN_MS = 30_000;

async function fetchStandings(force = false) {
  const { tenant, festivalId } = getScope();
  const snapStorageKey = `festevent_pub_snap_v2:${tenant}:${festivalId || 'active'}`;
  const stored = readStoredSnapshot(snapStorageKey);
  if (!cachedSnapshot && stored?.data && stored.data.tenant_id === tenant) {
    cachedSnapshot = stored.data;
  }
  if (
    !force
    && cachedSnapshot
    && cachedSnapshot.tenant_id === tenant
    && cachedSnapshot.revision
    && stored?.checkedAt
    && (Date.now() - Number(stored.checkedAt)) < SNAP_VERSION_COOLDOWN_MS
  ) {
    return cachedSnapshot;
  }

  const verParams = new URLSearchParams({ tenant_id: tenant });
  const verRes = await fetch(`/api/public-version?${verParams}`, {
    cache: 'no-store',
    credentials: 'omit',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!verRes.ok) throw new Error('Version unavailable');
  const version = await verRes.json();
  const checkedAt = Date.parse(version.checked_at);
  if (
    version.tenant_id !== tenant
    || !(version.revision === null || (typeof version.revision === 'string' && /^(0|[1-9][0-9]*)$/.test(version.revision)))
    || !Number.isFinite(checkedAt)
    || checkedAt > Date.now() + 10000
    || checkedAt < Date.now() - 15000
  ) {
    throw new Error('Invalid version');
  }

  if (version.revision === null) {
    clearStoredSnapshot(snapStorageKey);
  } else if (!force && cachedSnapshot && cachedSnapshot.revision === version.revision) {
    writeStoredSnapshot(snapStorageKey, {
      etag: stored?.etag || null,
      checkedAt: Date.now(),
      data: cachedSnapshot,
    });
    return cachedSnapshot;
  }

  const snapParams = new URLSearchParams({ tenant_id: tenant });
  if (festivalId) snapParams.set('festival_id', festivalId);
  const snapRes = await fetch(`/api/public-snapshot?${snapParams}`, {
    cache: 'no-store',
    credentials: 'omit',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!snapRes.ok) throw new Error('Standings unavailable');
  const data = await snapRes.json();
  if (
    data.tenant_id !== tenant
    || data.revision !== version.revision
    || !Number.isFinite(Date.parse(data.generated_at))
  ) {
    throw new Error('Invalid snapshot');
  }
  const normalizedData = { _schema: 3, ...data };
  cachedSnapshot = normalizedData;
  if (normalizedData.revision && normalizedData.features?.public_page === true) {
    writeStoredSnapshot(snapStorageKey, {
      etag: snapRes.headers.get('ETag') || null,
      checkedAt: Date.now(),
      data: normalizedData,
    });
  } else {
    clearStoredSnapshot(snapStorageKey);
  }
  return normalizedData;
}

const TEAM_PALETTE = ['#0B70B8', '#0C8B69', '#F2A723', '#E85A28', '#F3B5C2'];
const TEAM_COLOR_RULES = [
  ['emerald', '#0C8B69'],
  ['royal', '#0B70B8'],
  ['amber', '#F2A723'],
  ['crimson', '#E85A28'],
];

function resolveTeamColor(team, stableIndex) {
  if (team?.color) return team.color;
  const name = String(team?.organisation_name || '').toLowerCase();
  for (const [needle, color] of TEAM_COLOR_RULES) {
    if (name.includes(needle)) return color;
  }
  return TEAM_PALETTE[stableIndex % TEAM_PALETTE.length];
}

async function install(section) {
  if (section.classList.contains('home-leaderboard')) return;
  section.classList.add('home-leaderboard');

  const actionHost = section.querySelector('.register__action') || section;
  let list = actionHost.querySelector('.home-leaderboard__list');
  if (!list) {
    list = document.createElement('ol');
    list.className = 'home-leaderboard__list';
    list.setAttribute('aria-label', 'Team points');
    actionHost.append(list);
  }

  const views = [];
  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function addView(kind, content) {
    views.push({ kind, content, limit: 5 });
  }
  addView('standings', list);

  let block = section.querySelector('#public-results');
  if (!block) {
    block = node('section', 'public-section');
    block.id = 'public-results';
    block.tabIndex = -1;
    block.setAttribute('aria-label', 'Festival sections');
    section.append(block);
  }

  let navList = block.querySelector('.public-section__nav-list');
  if (!navList) {
    navList = node('div', 'public-section__nav-list');
    block.append(navList);
  }

  let individualNavBtn = navList.querySelector('[data-individual-nav="1"]');
  if (!navList.children.length) {
    const NAV_META = [
      { label: 'Results', path: '/results', sub: 'Published winners & scores', accent: '#0B70B8', tour: 'Browse official item winners, grades, and scorecards.' },
      { label: 'Schedule', path: '/schedules', sub: 'Stages, times & live status', accent: '#0C8B69', tour: 'Check stage timings, venues, and live session status.' },
      { label: 'Standings', path: '/standings', sub: 'Full house points & trophies', accent: '#F2A723', tour: 'View the live championship standings across all units.' },
      { label: 'Individual', path: '/individual', sub: 'Top 3 category champions', accent: '#E85A28', isIndividual: true, tour: 'Inspect top 3 individual leaders per competition category.' },
      { label: 'Media', path: '/media', sub: 'Posters & visual moments', accent: '#F3B5C2', tour: 'Open generated result posters and festival highlights.' },
    ];
    NAV_META.forEach((item, idx) => {
      const btn = node('button', 'public-section__nav-btn fest-nav-pill');
      btn.type = 'button';
      btn.style.setProperty('--pill-c', item.accent);
      btn.dataset.tourTitle = item.label;
      btn.dataset.tourDesc = item.tour;
      btn.dataset.tourCategory = 'Navigation';
      if (item.isIndividual) {
        btn.hidden = true;
        btn.dataset.individualNav = '1';
        individualNavBtn = btn;
      }
      btn.innerHTML = `
        <span class="fest-nav-pill__idx">${String(idx + 1).padStart(2, '0')}</span>
        <span class="fest-nav-pill__body">
          <strong>${item.label}</strong>
          <small>${item.sub}</small>
        </span>
        <span class="fest-nav-pill__arrow" aria-hidden="true">→</span>
      `;
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        const url = new URL(item.path, location.origin);
        const { customTenant, festivalId } = getScope();
        if (customTenant) url.searchParams.set('tenant_id', customTenant);
        if (festivalId) url.searchParams.set('festival_id', festivalId);
        const nextUrl = url.pathname + url.search;
        if (window.__festeventTransition) window.__festeventTransition.go(nextUrl, item.label);
        else location.assign(nextUrl);
      });
      navList.append(btn);
    });
  }

  let snapshot = null;
  let loadError = false;
  let pending = false;
  const cardStore = new Map();
  const teamColorIndex = new Map();

  function getOrCreateCard(team) {
    const key = String(team.organisation_id || team.organisation_name || '');
    if (!teamColorIndex.has(key)) teamColorIndex.set(key, teamColorIndex.size);
    const color = resolveTeamColor(team, teamColorIndex.get(key));
    let entry = cardStore.get(key);
    if (!entry) {
      const item = document.createElement('li');
      item.className = 'home-leaderboard__card';
      const left = document.createElement('div');
      left.className = 'home-leaderboard__left';
      const rank = document.createElement('span');
      rank.className = 'home-leaderboard__rank';
      const name = document.createElement('span');
      name.className = 'home-leaderboard__name';
      left.append(rank, name);
      const points = document.createElement('strong');
      points.className = 'home-leaderboard__points';
      item.append(left, points);
      entry = { item, rank, name, points, lastPoints: null };
      cardStore.set(key, entry);
    }
    entry.item.style.setProperty('--team-c', color);
    entry.name.textContent = team.organisation_name;
    return entry;
  }

  function render(onlyView, animateFlip = false) {
    const showIndividualNav = snapshot?.features?.public_page === true
      && snapshot?.features?.public_leaderboard === true
      && snapshot?.features?.sections?.results === true
      && snapshot?.settings?.is_public_visible === true
      && (snapshot?.settings?.show_individual_rankings === true || snapshot?.settings?.show_category_top_scorers === true);

    if (individualNavBtn) {
      individualNavBtn.hidden = !showIndividualNav;
    }
    document.querySelectorAll('[data-individual-nav]').forEach((el) => {
      el.hidden = !showIndividualNav;
    });

    const metaEl = section.querySelector('#standings-updated');
    if (metaEl && snapshot?.generated_at) {
      try {
        metaEl.textContent = 'LIVE · ' + new Intl.DateTimeFormat('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
        }).format(new Date(snapshot.generated_at));
      } catch {}
    }

    for (const view of onlyView ? [onlyView] : views) {
      const { kind, content } = view;
      if (loadError || !snapshot) {
        content.replaceChildren(node('li', 'home-leaderboard__empty', loadError ? 'Live standings are temporarily unavailable.' : 'Loading live standings…'));
        continue;
      }
      const allowed = snapshot?.features?.public_page === true && (kind === 'schedule'
        ? snapshot.features.sections?.schedule === true
        : snapshot.features.sections?.results === true && (kind === 'standings'
          ? snapshot.features.public_leaderboard === true && snapshot.settings?.is_public_visible === true
          : snapshot.settings?.is_public_visible === true));
      if (!allowed) {
        content.replaceChildren(node('li', 'home-leaderboard__empty', 'Standings are currently unavailable.'));
        continue;
      }
      const sorted = [...(snapshot.leaderboard || [])]
        .sort((a, b) => Number(b.total_points || 0) - Number(a.total_points || 0));
      const filtered = sorted.slice(0, view.limit);

      const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const prevPositions = new Map();
      if (animateFlip && !reducedMotion) {
        for (const child of content.children) {
          if (child.classList.contains('home-leaderboard__card')) {
            prevPositions.set(child, child.getBoundingClientRect().top);
          }
        }
      }

      const nodes = [];
      filtered.forEach((team, idx) => {
        const entry = getOrCreateCard(team);
        const pts = Number(team.total_points || 0);
        entry.rank.textContent = `#${idx + 1}`;
        entry.points.textContent = `${pts} pts`;
        if (entry.lastPoints !== null && entry.lastPoints !== pts) {
          entry.item.classList.remove('is-updated');
          void entry.item.offsetWidth;
          entry.item.classList.add('is-updated');
          window.clearTimeout(entry.popTimer);
          entry.popTimer = window.setTimeout(() => entry.item.classList.remove('is-updated'), 650);
        }
        entry.lastPoints = pts;
        nodes.push(entry.item);
      });

      content.replaceChildren(...nodes);
      if (sorted.length > view.limit) {
        const more = node('button', 'public-section__more', 'Show all houses');
        more.type = 'button';
        more.addEventListener('click', () => { view.limit += 10; render(view); });
        content.append(more);
      }

      if (animateFlip && !reducedMotion && prevPositions.size) {
        for (const item of nodes) {
          const oldTop = prevPositions.get(item);
          if (oldTop == null) continue;
          const deltaY = oldTop - item.getBoundingClientRect().top;
          if (Math.abs(deltaY) < 1) continue;
          item.classList.toggle('is-rising', deltaY > 0);
          item.style.transition = 'none';
          item.style.transform = `translate3d(0, ${deltaY}px, 0)`;
        }
        content.getBoundingClientRect();
        requestAnimationFrame(() => {
          for (const item of nodes) {
            if (!item.style.transform) continue;
            item.style.transition = 'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)';
            item.style.transform = 'translate3d(0, 0, 0)';
            const cleanup = () => {
              item.style.transition = '';
              item.style.transform = '';
              item.classList.remove('is-rising');
              item.removeEventListener('transitionend', cleanup);
            };
            item.addEventListener('transitionend', cleanup);
          }
        });
      }

      if (!filtered.length) {
        content.replaceChildren(node('li', 'home-leaderboard__empty', 'No standings published yet.'));
      }
    }
  }

  async function refresh(force = false) {
    if (pending || !section.isConnected) return;
    pending = true;
    const { tenant, festivalId } = getScope();
    const initialStored = readStoredSnapshot(`festevent_pub_snap_v2:${tenant}:${festivalId || 'active'}`);
    if (!snapshot && initialStored?.data && initialStored.data.tenant_id === tenant) {
      cachedSnapshot = initialStored.data;
      snapshot = initialStored.data;
      loadError = false;
      if (section.isConnected) render(undefined, false);
    } else if (!snapshot && !loadError && views[0]) {
      views[0].content.replaceChildren(node('li', 'home-leaderboard__empty', 'Loading live standings…'));
    }
    try {
      const next = await fetchStandings(force);
      const changed = !snapshot || snapshot.revision !== next.revision;
      snapshot = next;
      loadError = false;
      if (section.isConnected && (changed || force)) render(undefined, changed);
    } catch {
      if (!snapshot) {
        loadError = true;
        if (section.isConnected) render(undefined, false);
      }
    } finally {
      pending = false;
    }
  }
  await refresh();
}

const initialSection = document.querySelector('section#register');
if (initialSection) {
  install(initialSection);
} else {
  const observer = new MutationObserver(() => {
    const section = document.querySelector('section#register');
    if (section) {
      observer.disconnect();
      install(section);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
