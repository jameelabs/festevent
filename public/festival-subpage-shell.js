(() => {
  const page = document.body.dataset.page || '';
  const searchParams = new URLSearchParams(location.search);
  const DEFAULT_TENANT = '45a0c1a0-bda0-4806-8477-f3fd3d6dfbbe';
  const LEGACY_TENANT_ALIAS = 'f87172d1-ed27-4db4-842c-cc00d3d56de2';
  const CAMPUS_TENANT = '73ee92f3-d795-43eb-997e-380e52856424';
  const rawTenant = searchParams.get('tenant_id') || document.body.dataset.tenantId || '';
  const isDefaultTenant = !rawTenant || rawTenant === DEFAULT_TENANT || rawTenant === LEGACY_TENANT_ALIAS;
  const customTenant = isDefaultTenant ? null : rawTenant;
  const isCampus = customTenant === CAMPUS_TENANT;
  const homePath = isCampus ? '/campus' : '/explore';
  const festivalId = searchParams.get('festival_id');

  if (searchParams.has('tenant_id') && isDefaultTenant) {
    searchParams.delete('tenant_id');
    const cleanedSearch = searchParams.toString();
    history.replaceState(history.state, '', location.pathname + (cleanedSearch ? '?' + cleanedSearch : '') + location.hash);
  }

  function withTenant(path) {
    if (!path.startsWith('/')) return path;
    const url = new URL(path, location.origin);
    if (customTenant && path !== '/campus') url.searchParams.set('tenant_id', customTenant);
    if (festivalId) url.searchParams.set('festival_id', festivalId);
    return url.pathname + url.search + url.hash;
  }

  const activeTenantId = customTenant || DEFAULT_TENANT;
  let initialIndividualVisible = page === 'individual';
  if (!initialIndividualVisible) {
    try {
      const cacheKey = `festevent_pub_snap_v2:${activeTenantId}:${festivalId || 'active'}`;
      const raw = localStorage.getItem(cacheKey) ?? sessionStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw)?.data;
        if (
          parsed?.settings?.is_public_visible === true
          && (parsed?.settings?.show_individual_rankings === true || parsed?.settings?.show_category_top_scorers === true)
        ) {
          initialIndividualVisible = true;
        }
      }
    } catch {}
  }

  const NAV_ITEMS = [
    { id: 'home', label: 'Home', to: homePath, c: '#0B70B8' },
    { id: 'results', label: 'Results', to: '/results', c: '#0C8B69' },
    { id: 'standings', label: 'Standings', to: '/standings', c: '#F2A723' },
    { id: 'individual', label: 'Individual', to: '/individual', c: '#E85A28', dynamicIndividual: true },
    { id: 'schedule', label: 'Schedule', to: '/schedules', c: '#F3B5C2' },
    { id: 'media', label: 'Media', to: '/media', c: '#0B70B8' },
    { id: 'find-me', label: 'Find Me', to: '/candidate-search', c: '#0C8B69', menuOnly: true },
  ].filter((item) => !isCampus || ['home', 'results', 'standings', 'individual', 'find-me'].includes(item.id));

  const GLYPH_LIST = [
    '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#0B70B8"/><polygon points="50,14 61,39 86,50 61,61 50,86 39,61 14,50 39,39" fill="#ECE7E8"/><circle cx="50" cy="50" r="10" fill="#0B70B8"/></svg>',
    '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="41.76" fill="#ECE7E8" stroke="#0C8B69" stroke-width="12.48"/><path d="M2 50A48 48 0 0 0 98 50Z" fill="#0C8B69"/></svg>',
    '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="30" fill="#F2A723"/><circle cx="50" cy="18" r="14" fill="#F2A723"/><circle cx="82" cy="50" r="14" fill="#F2A723"/><circle cx="50" cy="82" r="14" fill="#F2A723"/><circle cx="18" cy="50" r="14" fill="#F2A723"/><circle cx="50" cy="50" r="14" fill="#ECE7E8"/></svg>',
    '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="4.4" y="41.34" width="91.2" height="17.33" rx="8.66" fill="#E85A28"/><rect x="4.4" y="41.34" width="91.2" height="17.33" rx="8.66" fill="#E85A28" transform="rotate(60 50 50)"/><rect x="4.4" y="41.34" width="91.2" height="17.33" rx="8.66" fill="#E85A28" transform="rotate(120 50 50)"/></svg>',
    '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#F3B5C2"/><circle cx="50" cy="50" r="20" fill="#1D1E20"/></svg>',
  ];

  // Load on-demand guided tour script across all public subpages
  if (!document.querySelector('link[href^="/rich-tooltips.css"]')) {
    const tipCss = document.createElement('link');
    tipCss.rel = 'stylesheet';
    tipCss.href = '/rich-tooltips.css?v=20261213a';
    document.head.appendChild(tipCss);
  }
  if (!document.querySelector('script[src^="/rich-tooltips.js"]')) {
    const tipJs = document.createElement('script');
    tipJs.src = '/rich-tooltips.js?v=20261213a';
    tipJs.defer = true;
    document.head.appendChild(tipJs);
  }

  // Warm Paper atmospheric layer
  const atmosphere = document.createElement('div');
  atmosphere.className = 'sub-atmosphere';
  atmosphere.setAttribute('aria-hidden', 'true');
  atmosphere.innerHTML = `
    <svg class="sub-atmosphere__svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none">
      <circle cx="720" cy="360" r="340" stroke="rgba(29,30,32,0.05)" stroke-width="1"/>
      <circle cx="720" cy="360" r="220" stroke="rgba(11,112,184,0.08)" stroke-dasharray="6 6" stroke-width="1"/>
      <rect x="520" y="160" width="400" height="400" transform="rotate(45 720 360)" stroke="rgba(232,90,40,0.07)" stroke-width="1"/>
    </svg>
    <div class="sub-atmosphere__horizon"></div>
  `;
  document.body.prepend(atmosphere);

  // Floating Apple Liquid Glass Pill Navbar
  const nav = document.createElement('header');
  nav.className = 'sub-nav';
  const TOUR_MAP = {
    home: ['Home', 'Return to the main Festevent showcase by JAMEE Labs.'],
    results: ['Published Results', 'Browse verified competition winners, ranks, and grades.'],
    standings: ['Live Standings', 'Check total house and unit championship points.'],
    individual: ['Individual Leaders', 'View top 3 scoring participants in each category.'],
    schedule: ['Stage Schedule', 'Explore stage timings, venues, and live status.'],
    media: ['Media Gallery', 'Open published result posters and festival photos.'],
    'find-me': ['Candidate Lookup', 'Search any participant by name or chest number.'],
  };
  const linksHtml = NAV_ITEMS.filter((item) => !item.menuOnly).map((item) => {
    const active = item.id === page ? ' aria-current="page"' : '';
    const extraCls = item.extra ? ' sub-nav__link--extra' : '';
    const dynAttr = item.dynamicIndividual ? ` data-individual-nav="1"${initialIndividualVisible ? '' : ' hidden'}` : '';
    const [tTitle, tDesc] = TOUR_MAP[item.id] || [item.label, `Open ${item.label}.`];
    return `<a class="sub-nav__link${extraCls}" href="${withTenant(item.to)}"${active}${dynAttr} data-tour-title="${tTitle}" data-tour-desc="${tDesc}" data-tour-category="Navigation">${item.label}</a>`;
  }).join('');

  nav.innerHTML = `
    <div class="sub-nav__shell">
      <a class="sub-nav__brand" href="${withTenant(homePath)}" aria-label="${isCampus ? 'Campus' : 'Festevent by JAMEE Labs'} home" data-nav-label="Home" data-tour-title="Festevent Home" data-tour-desc="Go back to the Festevent landing page powered by JAMEE Labs." data-tour-category="Brand">
        <img class="sub-nav__logo" src="/brand/festevent-icon-192.png" alt="" width="30" height="30" decoding="async">
        <span class="sub-nav__brand-text">${isCampus ? 'campus' : 'festevent'}</span>
        <span class="sub-nav__brand-badge">JAMEE</span>
      </a>
      <nav class="sub-nav__links" aria-label="Festival navigation">${linksHtml}</nav>
      <div style="display:flex;align-items:center;gap:8px;">
        <button type="button" class="sub-nav__link" id="sub-tour-toggle" data-tour-toggle="1" data-tour-title="Guided Tour" data-tour-desc="Launch an on-demand step-by-step spotlight walkthrough of this festival page." data-tour-category="Help" style="border:1px solid rgba(29,30,32,0.12);background:rgba(255,255,255,0.65);border-radius:999px;padding:6px 11px;font-weight:700;" aria-pressed="false" aria-label="Start guided tour">?</button>
        <a class="sub-nav__cta" href="${withTenant('/candidate-search')}" id="sub-portal-btn" data-nav-label="Find Me" data-tour-title="Find Candidate" data-tour-desc="Look up any participant profile, chest number, and results." data-tour-category="Search">
          <span>Find Me</span>
          <span class="sub-nav__cta-arrow" aria-hidden="true">→</span>
        </a>
      </div>
    </div>
    <button class="sub-nav__menu-btn" type="button" id="sub-menu-open" aria-expanded="false" aria-controls="sub-drawer" aria-label="Open menu" data-tour-title="Navigation Menu" data-tour-desc="Open the full-screen navigation drawer with all festival views." data-tour-category="Navigation">
      <span class="sub-menu-dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
    </button>
  `;
  document.body.append(nav);

  // Mobile Fullscreen Drawer with 5-band spectrum sweep animation
  const BAND_COLORS = ['#0B70B8', '#0C8B69', '#F2A723', '#E85A28', '#F3B5C2'];
  const drawer = document.createElement('div');
  drawer.className = 'sub-drawer';
  drawer.id = 'sub-drawer';
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-modal', 'true');
  drawer.setAttribute('aria-hidden', 'true');
  drawer.setAttribute('aria-label', 'Festival navigation menu');

  const bandsHtml = `<div class="sub-drawer__bands" aria-hidden="true">${BAND_COLORS.map((c) => `<i class="sub-drawer__band" style="--c:${c}"></i>`).join('')}</div>`;
  const drawerItems = NAV_ITEMS.map((item, idx) => {
    const isHere = item.id === page;
    const here = isHere ? '<span class="sub-drawer__here" data-menu-fade>Here</span>' : '';
    const glyphSvg = GLYPH_LIST[idx % GLYPH_LIST.length];
    const dynAttr = item.dynamicIndividual ? ` data-individual-nav="1"${initialIndividualVisible ? '' : ' hidden'}` : '';
    const [tTitle, tDesc] = TOUR_MAP[item.id] || [item.label, `Open ${item.label}.`];
    return `
      <li class="sub-drawer__item${isHere ? ' is-here' : ''}" style="--c:${item.c}"${dynAttr}>
        <a class="sub-drawer__link" href="${withTenant(item.to)}" data-nav-label="${item.label}" data-tour-title="${tTitle}" data-tour-desc="${tDesc}" data-tour-category="Navigation">
          <span class="sub-drawer__no" data-menu-fade>${String(idx + 1).padStart(2, '0')}</span>
          <span class="sub-drawer__label">
            <span class="sub-drawer__mask">
              <span class="sub-drawer__text">
                ${item.label}
                <span class="sub-drawer__trail" aria-hidden="true"></span>
                <span class="sub-drawer__head" aria-hidden="true">${glyphSvg}</span>
              </span>
            </span>
          </span>
          ${here}
        </a>
      </li>
    `;
  }).join('');

  const quickChipsHtml = [
    ['Results', '/results', false],
    ['Standings', '/standings', false],
    ['Individual', '/individual', true],
    ['Schedule', '/schedules', false],
    ['Media', '/media', false],
    ['Find Me', '/candidate-search', false],
  ].filter(([label]) => !isCampus || ['Results', 'Standings', 'Individual', 'Find Me'].includes(label))
    .map(([label, path, dyn]) => `<a class="sub-drawer__chip" href="${withTenant(path)}" data-nav-label="${label}"${dyn ? ` data-individual-nav="1"${initialIndividualVisible ? '' : ' hidden'}` : ''}>${label}</a>`).join('');

  drawer.innerHTML = `
    ${bandsHtml}
    <div class="sub-drawer__sheet">
      <div class="sub-drawer__inner">
        ${isCampus ? '' : '<div class="sub-drawer__brand-banner" data-menu-fade aria-hidden="true" style="display:flex;align-items:center;gap:12px;"><img src="/brand/festevent-icon-192.png" alt="Festevent" width="44" height="44" style="border-radius:12px;" decoding="async" /><div style="display:grid;"><strong style="font-size:1.15rem;color:#F4F0F0;">festevent</strong><span style="font-size:0.75rem;letter-spacing:0.1em;text-transform:uppercase;color:#F3B5C2;">by JAMEE Labs</span></div></div>'}
        <div class="sub-drawer__pages">
          <div class="sub-drawer__top" data-menu-fade>
            <span class="sub-drawer__eyebrow">${isCampus ? 'Campus' : 'Festevent · A JAMEE Labs Service'}</span>
            <button class="sub-drawer__close" type="button" id="sub-menu-close" data-tour-title="Close Menu" data-tour-desc="Dismiss the navigation drawer and return to the page.">Close</button>
          </div>
          <ul class="sub-drawer__list">${drawerItems}</ul>
        </div>
        <aside class="sub-drawer__aside" data-menu-fade>
          <div class="sub-drawer__group">
            <span class="sub-drawer__eyebrow">Quick Sections</span>
            <div class="sub-drawer__chips">${quickChipsHtml}</div>
          </div>
          ${isCampus ? '' : `<div class="sub-drawer__event">
            <span class="sub-drawer__eyebrow">Powered by JAMEE Labs</span>
            <strong class="sub-drawer__date">Festival Operating System</strong>
            <span class="sub-drawer__venue">Live Results · Schedules · Subdomains</span>
          </div>`}
          <a class="sub-drawer__portal" href="${withTenant('/candidate-search')}" id="sub-drawer-portal" data-nav-label="Find Me" data-tour-title="Find Candidate" data-tour-desc="Search candidate chest numbers, scores, and profiles.">
            <span>Find Me</span>
            <span aria-hidden="true">→</span>
          </a>
        </aside>
      </div>
    </div>
  `;
  document.body.append(drawer);

  const openBtn = nav.querySelector('#sub-menu-open');
  const closeBtn = drawer.querySelector('#sub-menu-close');
  const drawerBands = [...drawer.querySelectorAll('.sub-drawer__band')];
  const drawerSheet = drawer.querySelector('.sub-drawer__sheet');
  const drawerTexts = [...drawer.querySelectorAll('.sub-drawer__text')];
  const drawerFades = [...drawer.querySelectorAll('[data-menu-fade]')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let drawerSeq = 0;

  function cancelDrawerAnims() {
    [drawerSheet, ...drawerBands, ...drawerTexts, ...drawerFades].forEach((el) => {
      if (el && el.getAnimations) el.getAnimations().forEach((a) => a.cancel());
    });
  }

  function setDrawer(open) {
    const seq = ++drawerSeq;
    cancelDrawerAnims();
    drawer.setAttribute('aria-hidden', String(!open));
    openBtn.setAttribute('aria-expanded', String(open));
    openBtn.classList.toggle('is-open', open);

    if (open) {
      drawer.classList.add('is-open', 'is-animating');
      if (reducedMotion || !drawerSheet.animate) {
        drawerSheet.style.clipPath = 'inset(0% 0% 0% 0%)';
        drawer.classList.remove('is-animating');
        closeBtn.focus();
        return;
      }

      drawerSheet.style.clipPath = 'inset(0% 0% 100% 0%)';
      const inAnims = drawerBands.map((b, i) => b.animate(
        [{ transform: 'translate3d(-101%, 0, 0)' }, { transform: 'translate3d(0, 0, 0)' }],
        { duration: 360, delay: i * 38, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
      ));

      Promise.all(inAnims.map((a) => a.finished)).then(() => {
        if (seq !== drawerSeq) return;
        drawerSheet.style.clipPath = 'inset(0% 0% 0% 0%)';
        const outAnims = drawerBands.map((b, i) => b.animate(
          [{ transform: 'translate3d(0, 0, 0)' }, { transform: 'translate3d(101%, 0, 0)' }],
          { duration: 460, delay: i * 38, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
        ));
        drawerTexts.forEach((t, i) => t.animate(
          [{ transform: 'translateY(115%)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
          { duration: 640, delay: 25 + i * 36, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' },
        ));
        drawerFades.forEach((f, i) => f.animate(
          [{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
          { duration: 500, delay: 80 + i * 24, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' },
        ));
        Promise.all(outAnims.map((a) => a.finished)).then(() => {
          if (seq !== drawerSeq) return;
          drawer.classList.remove('is-animating');
          closeBtn.focus({ preventScroll: true });
        });
      }).catch(() => {});
    } else if (drawer.classList.contains('is-open')) {
      drawer.classList.remove('is-open');
      drawer.classList.add('is-animating');
      if (reducedMotion || !drawerSheet.animate) {
        drawerSheet.style.clipPath = 'inset(0% 0% 100% 0%)';
        drawer.classList.remove('is-animating');
        return;
      }

      drawerTexts.forEach((t, i) => t.animate(
        [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-60%)', opacity: 0 }],
        { duration: 220, delay: i * 16, easing: 'cubic-bezier(0.55, 0.055, 0.675, 0.19)', fill: 'forwards' },
      ));
      drawerFades.forEach((f) => f.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: 160, fill: 'forwards' },
      ));
      const wipe = drawerSheet.animate(
        [{ clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 100% 0%)' }],
        { duration: 400, delay: 80, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
      );
      wipe.finished.then(() => {
        if (seq !== drawerSeq) return;
        cancelDrawerAnims();
        drawerSheet.style.clipPath = 'inset(0% 0% 100% 0%)';
        drawerBands.forEach((b) => { b.style.transform = 'translate3d(-101%, 0, 0)'; });
        drawer.classList.remove('is-animating');
      }).catch(() => {
        drawer.classList.remove('is-animating');
      });
    }
  }

  openBtn?.addEventListener('click', () => setDrawer(!drawer.classList.contains('is-open')));
  closeBtn?.addEventListener('click', () => setDrawer(false));
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer || e.target === drawerSheet) setDrawer(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) setDrawer(false);
  });

  document.addEventListener('click', (e) => {
    const link = e.target.closest?.('a[href]');
    if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (link.hasAttribute('download') || link.target === '_blank') return;
    const rawHref = link.getAttribute('href');
    if (!rawHref || rawHref.startsWith('#')) return;
    const url = new URL(link.href, location.origin);
    if (url.origin !== location.origin) return;
    if (url.pathname === '/candidate-search') {
      if (drawer.classList.contains('is-open')) setDrawer(false);
    }
    e.preventDefault();
    if (url.pathname === location.pathname && !url.hash) {
      if (drawer.classList.contains('is-open')) setDrawer(false);
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
      return;
    }
    const label = link.dataset.navLabel || link.querySelector('.sub-drawer__text')?.firstChild?.textContent?.trim() || link.textContent.trim();
    if (window.__festeventTransition) {
      window.__festeventTransition.go(url.pathname + url.search + url.hash, label);
    } else {
      location.assign(url.pathname + url.search + url.hash);
    }
  });

  // Compact Editorial Footer
  const footer = document.createElement('footer');
  footer.className = 'footer footer--compact';
  const footerLinks = [
    ['Home', homePath, 'home', false],
    ['Results', '/results', 'results', false],
    ['Standings', '/standings', 'standings', false],
    ['Individual', '/individual', 'individual', true],
    ['Schedule', '/schedules', 'schedule', false],
    ['Media', '/media', 'media', false],
    ['Find Me', '/candidate-search', 'find-me', false],
  ].filter(([, , id]) => !isCampus || ['home', 'results', 'standings', 'individual', 'find-me'].includes(id)).map(([label, path, id, dyn]) => {
    const active = id === page ? ' aria-current="page"' : '';
    const dynAttr = dyn ? ` data-individual-nav="1"${initialIndividualVisible ? '' : ' hidden'}` : '';
    return `<a href="${withTenant(path)}"${active}${dynAttr}>${label}</a>`;
  }).join('');

  footer.innerHTML = `
    <div class="footer__spectrum" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <div class="footer__top-row">
      <div class="footer__brand-slot">
        <span class="footer__logo-box" aria-hidden="true">
          <img src="/brand/festevent-logo-footer.png" alt="" width="36" height="36" loading="lazy" decoding="async">
        </span>
        <div class="footer__brand-meta">
          <strong class="footer__wordmark">${isCampus ? 'Campus Hub' : 'festevent'}</strong>
          <span class="footer__sub">${isCampus ? 'Published festival updates' : 'A JAMEE Labs Service · Festival Operating System'}</span>
        </div>
      </div>
      <nav class="footer__links footer__links--compact" aria-label="Footer">${footerLinks}</nav>
      <div class="footer__social-slot" aria-label="Portal access">
        <a class="footer__social-btn" href="/login" aria-label="Portal Sign In" data-tour-title="Portal Sign In" data-tour-desc="Open the Festevent coordinator, team leader, or judge workspace." data-tour-category="Portal">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
        </a>
      </div>
    </div>
  `;

  const pageWrap = document.querySelector('.sub-page') || document.body;
  pageWrap.append(footer);

  window.__festeventSetIndividualNavVisible = (visible) => {
    const show = Boolean(visible) || page === 'individual';
    document.querySelectorAll('[data-individual-nav]').forEach((node) => {
      node.hidden = !show;
    });
  };
})();
