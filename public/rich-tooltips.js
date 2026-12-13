(() => {
  if (typeof window === 'undefined' || typeof document === 'undefined' || window.__festRichTooltipsInstalled) return;
  window.__festRichTooltipsInstalled = true;

  const CAT_COLORS = {
    Navigation: '#0B70B8',
    Action: '#007AFF',
    Tool: '#0C8B69',
    View: '#F2A723',
    Portal: '#E85A28',
    Filter: '#0C8B69',
    Search: '#0B70B8',
    Brand: '#F3B5C2',
    Help: '#F2A723',
    Contact: '#25D366',
  };

  const CATALOG = [
    ['explore live demo', 'Explore Live Demo', 'Open the live interactive Festevent demo festival microsite powered by Cloudflare D1.', 'View'],
    ['open demo workspace', 'Open Demo Workspace', 'Sign in to explore the Festevent Admin, Team Leader, or Judge portals live.', 'Portal'],
    ['start your festival', 'Launch Festival Workspace', 'Open the Festevent coordinator workspace to test festival workflows live.', 'Portal'],
    ['open workspace', 'Open Admin Workspace', 'Go to the Festevent dashboard for participants, schedules, judging, and results.', 'Portal'],
    ['sign in', 'Sign In to Festevent', 'Access Admin, Superadmin, Team Leader, or Judge portals with your credentials.', 'Portal'],
    ['portal sign in', 'Portal Sign In', 'Open the Festevent coordinator, team leader, or judge sign-in page.', 'Portal'],
    ['preview tenant template', 'Live Tenant Template', 'Inspect a working tenant festival microsite powered by your subdomain template.', 'View'],
    ['view demo festival', 'Live Tenant Template', 'Explore the live festival microsite showing standings, results, and stage schedules.', 'View'],
    ['open live template', 'Open Tenant Microsite', 'Launch this tenant’s public festival template page with live standings and results.', 'View'],
    ['find me', 'Candidate Lookup', 'Search participants by name or chest number to view schedules and scorecards.', 'Search'],
    ['results', 'Published Results', 'Browse verified competition winners, podium places, and grades in real time.', 'Navigation'],
    ['standings', 'Live Leaderboard', 'See live championship points across houses, teams, and units.', 'Navigation'],
    ['schedule', 'Stage Timetable', 'Check upcoming stage timings, halls, and live competition status.', 'Navigation'],
    ['schedules', 'Stage Timetable', 'Check upcoming stage timings, halls, and live competition status.', 'Navigation'],
    ['media', 'Festival Media', 'View generated result posters and photo highlights from the event.', 'Navigation'],
    ['individual', 'Individual Champions', 'Inspect top-scoring participants and category toppers.', 'Navigation'],
    ['refresh', 'Refresh Live Data', 'Fetch the latest published results, standings, and stage updates from Cloudflare D1.', 'Tool'],
    ['reload', 'Reload Gallery', 'Check for newly published posters and festival media assets.', 'Tool'],
    ['print', 'Print / Export PDF', 'Print this festival view or save a clean formatted PDF copy.', 'Tool'],
    ['copy', 'Copy to Clipboard', 'Copy this festival link or address so you can share it instantly.', 'Tool'],
    ['close', 'Close Panel', 'Dismiss the current drawer or dialog and return to the page.', 'Action'],
  ];

  const INTERACTIVE_SELECTOR = [
    '[data-tour-title]',
    'button',
    'a[href]',
    '[role="button"]',
    '[role="tab"]',
    'summary',
    'input[type="search"]',
    'select',
  ].join(',');

  const card = document.createElement('div');
  card.className = 'fest-tour-card';
  card.setAttribute('role', 'tooltip');
  card.setAttribute('aria-hidden', 'true');
  card.innerHTML = `
    <div class="fest-tour-surface">
      <div class="fest-tour-spectrum"></div>
      <div class="fest-tour-head">
        <span class="fest-tour-cat"><i class="fest-tour-dot"></i><span class="fest-tour-cat-text">Tool</span></span>
        <span class="fest-tour-kbd" hidden></span>
      </div>
      <p class="fest-tour-title"></p>
      <p class="fest-tour-desc"></p>
      <div class="fest-tour-hint" hidden><span>Inspect Mode</span><span>Tap again to activate</span></div>
    </div>
    <div class="fest-tour-arrow"></div>
  `;

  const banner = document.createElement('div');
  banner.className = 'fest-tour-banner';
  banner.innerHTML = `
    <span>Tool Guide Mode ON — Hover or tap any button to inspect</span>
    <button type="button">Done</button>
  `;

  const catDot = card.querySelector('.fest-tour-dot');
  const catText = card.querySelector('.fest-tour-cat-text');
  const kbdEl = card.querySelector('.fest-tour-kbd');
  const titleEl = card.querySelector('.fest-tour-title');
  const descEl = card.querySelector('.fest-tour-desc');
  const hintEl = card.querySelector('.fest-tour-hint');
  const arrowEl = card.querySelector('.fest-tour-arrow');

  let inspectMode = false;
  let activeTarget = null;
  let hoverTimer = 0;
  let longPressTimer = 0;
  let autoHideTimer = 0;
  let lastInspectedTarget = null;
  let stashedTitleEl = null;
  let stashedTitleVal = '';

  function attachOverlay() {
    if (!document.body) return;
    if (!card.isConnected) document.body.appendChild(card);
    if (!banner.isConnected) document.body.appendChild(banner);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachOverlay, { once: true });
  } else {
    attachOverlay();
  }

  function cleanLabel(el) {
    const raw =
      el.getAttribute('data-tour-title') ||
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      el.textContent ||
      '';
    return String(raw).replace(/\s+/g, ' ').replace(/[→←↓↑]/g, '').trim();
  }

  function resolveTour(el) {
    const explicitTitle = el.getAttribute('data-tour-title');
    const explicitDesc = el.getAttribute('data-tour-desc');
    const explicitCat = el.getAttribute('data-tour-category');
    const explicitShortcut = el.getAttribute('data-tour-shortcut');
    if (explicitTitle && explicitDesc) {
      return {
        title: explicitTitle,
        desc: explicitDesc,
        category: explicitCat || 'Tool',
        shortcut: explicitShortcut || '',
      };
    }

    const label = cleanLabel(el);
    const lower = label.toLowerCase();
    for (const [needle, title, desc, category] of CATALOG) {
      if (lower === needle || lower.includes(needle)) {
        return {
          title: explicitTitle || title,
          desc: explicitDesc || desc,
          category: explicitCat || category,
          shortcut: explicitShortcut || '',
        };
      }
    }

    if (el.tagName === 'INPUT') {
      return {
        title: explicitTitle || 'Search & Filter',
        desc: explicitDesc || (el.getAttribute('placeholder') || 'Type keywords to filter items instantly.'),
        category: explicitCat || 'Search',
        shortcut: '/',
      };
    }

    const fallbackTitle = explicitTitle || label || 'Interactive Control';
    const isLink = el.tagName === 'A';
    return {
      title: fallbackTitle,
      desc:
        explicitDesc ||
        (isLink
          ? `Navigate directly to ${fallbackTitle}.`
          : `Trigger the ${fallbackTitle} action on this page.`),
      category: explicitCat || (isLink ? 'Navigation' : 'Action'),
      shortcut: explicitShortcut || '',
    };
  }

  function stashNativeTitle(el) {
    restoreNativeTitle();
    if (el && el.hasAttribute('title')) {
      stashedTitleEl = el;
      stashedTitleVal = el.getAttribute('title') || '';
      el.removeAttribute('title');
    }
  }

  function restoreNativeTitle() {
    if (stashedTitleEl && stashedTitleVal) {
      stashedTitleEl.setAttribute('title', stashedTitleVal);
    }
    stashedTitleEl = null;
    stashedTitleVal = '';
  }

  function positionCard(target) {
    const rect = target.getBoundingClientRect();
    const cardWidth = card.offsetWidth || 272;
    const cardHeight = card.offsetHeight || 98;
    const margin = 12;
    const gap = 10;

    let placement = 'bottom';
    let top = rect.bottom + gap;
    if (top + cardHeight > window.innerHeight - margin && rect.top - gap - cardHeight >= margin) {
      placement = 'top';
      top = rect.top - gap - cardHeight;
    } else if (top + cardHeight > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - cardHeight - margin);
    }

    const centerX = rect.left + rect.width / 2;
    let left = centerX - cardWidth / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - cardWidth - margin));

    const arrowLeft = Math.max(18, Math.min(cardWidth - 28, centerX - left - 5));
    arrowEl.style.left = `${arrowLeft}px`;
    card.dataset.placement = placement;
    card.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }

  function showFor(el, showInspectHint) {
    if (!el || !el.isConnected) return;
    attachOverlay();
    stashNativeTitle(el);
    activeTarget = el;
    const info = resolveTour(el);
    catDot.style.background = CAT_COLORS[info.category] || '#007AFF';
    catText.textContent = info.category;
    if (info.shortcut) {
      kbdEl.hidden = false;
      kbdEl.textContent = info.shortcut;
    } else {
      kbdEl.hidden = true;
    }
    titleEl.textContent = info.title;
    descEl.textContent = info.desc;
    hintEl.hidden = !showInspectHint;
    card.setAttribute('aria-hidden', 'false');
    card.style.top = '0px';
    card.style.left = '0px';
    card.classList.add('is-visible');
    positionCard(el);
  }

  function hideCard() {
    clearTimeout(hoverTimer);
    clearTimeout(longPressTimer);
    clearTimeout(autoHideTimer);
    restoreNativeTitle();
    activeTarget = null;
    card.classList.remove('is-visible');
    card.setAttribute('aria-hidden', 'true');
  }

  function setInspectMode(next) {
    inspectMode = Boolean(next);
    lastInspectedTarget = null;
    document.querySelectorAll('[data-tour-toggle]').forEach((btn) => {
      btn.classList.toggle('is-tour-active', inspectMode);
      btn.setAttribute('aria-pressed', String(inspectMode));
    });
    banner.classList.toggle('is-active', inspectMode);
    if (!inspectMode) hideCard();
  }

  banner.querySelector('button').addEventListener('click', () => setInspectMode(false));

  function findInteractive(node) {
    if (!node || !node.closest) return null;
    const match = node.closest(INTERACTIVE_SELECTOR);
    if (!match || match.closest('.fest-tour-card') || match.closest('.fest-tour-banner')) return null;
    if (match.hasAttribute('disabled') && !match.hasAttribute('data-tour-title')) return null;
    return match;
  }

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const target = findInteractive(e.target);
    if (!target || target === activeTarget) return;
    clearTimeout(hoverTimer);
    hoverTimer = window.setTimeout(() => showFor(target, false), inspectMode ? 90 : 260);
  }, { passive: true });

  document.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    const leaving = findInteractive(e.target);
    const entering = findInteractive(e.relatedTarget);
    if (leaving && leaving !== entering) {
      clearTimeout(hoverTimer);
      if (leaving === activeTarget && !inspectMode) hideCard();
    }
  }, { passive: true });

  document.addEventListener('focusin', (e) => {
    const target = findInteractive(e.target);
    if (target) showFor(target, false);
  });

  document.addEventListener('focusout', () => {
    if (!inspectMode) hideCard();
  });

  document.addEventListener('touchstart', (e) => {
    const target = findInteractive(e.target);
    if (!target) return;
    clearTimeout(longPressTimer);
    longPressTimer = window.setTimeout(() => {
      showFor(target, false);
      clearTimeout(autoHideTimer);
      autoHideTimer = window.setTimeout(hideCard, 4200);
    }, 420);
  }, { passive: true });

  document.addEventListener('touchend', () => clearTimeout(longPressTimer), { passive: true });
  document.addEventListener('touchmove', () => clearTimeout(longPressTimer), { passive: true });

  document.addEventListener('click', (e) => {
    const toggleBtn = e.target.closest?.('[data-tour-toggle]');
    if (toggleBtn) {
      e.preventDefault();
      e.stopPropagation();
      setInspectMode(!inspectMode);
      if (inspectMode) showFor(toggleBtn, false);
      return;
    }

    if (inspectMode) {
      const target = findInteractive(e.target);
      if (target && target !== lastInspectedTarget && !target.closest('.fest-tour-banner')) {
        e.preventDefault();
        e.stopPropagation();
        lastInspectedTarget = target;
        showFor(target, true);
        return;
      }
      lastInspectedTarget = null;
    }

    hideCard();
  }, true);

  window.addEventListener('scroll', () => {
    if (activeTarget) positionCard(activeTarget);
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (activeTarget) positionCard(activeTarget);
  }, { passive: true });

  function mountFloatingWhatsApp() {
    if (document.getElementById('festevent-wa-float') || !document.body) return;
    const wa = document.createElement('a');
    wa.id = 'festevent-wa-float';
    wa.className = 'fest-wa-float';
    wa.href = 'https://wa.me/917994899497?text=Hi%20JAMEE%20Labs%2C%20I%27m%20exploring%20Festevent%20and%20would%20like%20a%20live%20demo.';
    wa.target = '_blank';
    wa.rel = 'noopener noreferrer';
    wa.setAttribute('aria-label', 'Contact JAMEE Labs on WhatsApp +91 7994899497');
    wa.dataset.tourTitle = 'Direct WhatsApp · JAMEE Labs';
    wa.dataset.tourDesc = 'Chat directly with JAMEE Labs on business WhatsApp (+91 7994899497) for festival setup or demo support.';
    wa.dataset.tourCategory = 'Contact';
    wa.innerHTML = `
      <span class="fest-wa-float__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false"><path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.98.58 3.9 1.68 5.55L2 22l4.57-1.64a9.97 9.97 0 0 0 5.47 1.61h.01c5.53 0 10.02-4.49 10.02-10.02S17.57 2 12.04 2Zm5.82 14.12c-.25.7-1.44 1.33-2 1.41-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07s.76-2.18 1.03-2.48c.27-.3.59-.38.79-.38.2 0 .39.01.56.01.18 0 .42-.07.66.5.25.6.84 2.05.91 2.2.07.15.12.33.02.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.16 1.36 2.46 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.08.12.08.7-.17 1.4Z"/></svg>
      </span>
      <span>WhatsApp</span>
      <span class="fest-wa-float__num">+91 7994899497</span>
    `;
    document.body.appendChild(wa);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountFloatingWhatsApp, { once: true });
  } else {
    mountFloatingWhatsApp();
  }

  window.__festTour = {
    toggle: () => setInspectMode(!inspectMode),
    show: showFor,
    hide: hideCard,
  };
})();
