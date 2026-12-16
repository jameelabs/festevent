(() => {
  if (typeof window === 'undefined' || typeof document === 'undefined' || window.__festRichTooltipsInstalled) return;
  window.__festRichTooltipsInstalled = true;

  const CAT_COLORS = {
    Navigation: '#0B70B8',
    Action: '#007AFF',
    Tool: '#0C8B69',
    View: '#F2A723',
    Portal: '#E85A28',
    Demo: '#0B70B8',
    Filter: '#0C8B69',
    Search: '#0B70B8',
    Brand: '#F3B5C2',
    Help: '#F2A723',
    Contact: '#25D366',
  };

  const CATALOG = [
    ['explore live demo', 'Explore Live Demo', 'Open the live interactive Festevent demo festival microsite powered by Cloudflare D1.', 'View'],
    ['open workspace', 'Open Workspace', 'Sign in to the Festevent Admin, Team Leader, or Judge workspace portals.', 'Portal'],
    ['start your festival', 'Launch Festival Workspace', 'Open the Festevent coordinator workspace to run festival workflows live.', 'Portal'],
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

  // Hover tooltip card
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
    </div>
    <div class="fest-tour-arrow"></div>
  `;

  // Opera / Chrome-style Spotlight Flow Tour overlay
  const flowBackdrop = document.createElement('div');
  flowBackdrop.className = 'fest-flow-backdrop';
  flowBackdrop.hidden = true;

  const flowSpot = document.createElement('div');
  flowSpot.className = 'fest-flow-spotlight';
  flowSpot.hidden = true;

  const flowCard = document.createElement('div');
  flowCard.className = 'fest-flow-card';
  flowCard.setAttribute('role', 'dialog');
  flowCard.setAttribute('aria-modal', 'true');
  flowCard.hidden = true;
  flowCard.innerHTML = `
    <div class="fest-flow-progress-track"><div class="fest-flow-progress-bar"></div></div>
    <div class="fest-flow-body">
      <div class="fest-flow-meta">
        <span class="fest-flow-cat"><i class="fest-tour-dot fest-flow-dot"></i><span class="fest-flow-cat-text">Tour</span></span>
        <span class="fest-flow-counter">Step 1 / 1</span>
      </div>
      <h3 class="fest-flow-title"></h3>
      <p class="fest-flow-desc"></p>
      <div class="fest-flow-dots"></div>
    </div>
    <div class="fest-flow-footer">
      <button type="button" class="fest-flow-btn-ghost" data-flow-skip>Skip</button>
      <div class="fest-flow-actions">
        <button type="button" class="fest-flow-btn-secondary" data-flow-prev>Back</button>
        <button type="button" class="fest-flow-btn-primary" data-flow-next>Next</button>
      </div>
    </div>
  `;

  const catDot = card.querySelector('.fest-tour-dot');
  const catText = card.querySelector('.fest-tour-cat-text');
  const kbdEl = card.querySelector('.fest-tour-kbd');
  const titleEl = card.querySelector('.fest-tour-title');
  const descEl = card.querySelector('.fest-tour-desc');
  const arrowEl = card.querySelector('.fest-tour-arrow');

  const flowProgressBar = flowCard.querySelector('.fest-flow-progress-bar');
  const flowDot = flowCard.querySelector('.fest-flow-dot');
  const flowCatText = flowCard.querySelector('.fest-flow-cat-text');
  const flowCounter = flowCard.querySelector('.fest-flow-counter');
  const flowTitle = flowCard.querySelector('.fest-flow-title');
  const flowDesc = flowCard.querySelector('.fest-flow-desc');
  const flowDots = flowCard.querySelector('.fest-flow-dots');
  const flowSkipBtn = flowCard.querySelector('[data-flow-skip]');
  const flowPrevBtn = flowCard.querySelector('[data-flow-prev]');
  const flowNextBtn = flowCard.querySelector('[data-flow-next]');

  let flowActive = false;
  let flowSteps = [];
  let flowIndex = 0;
  let activeTarget = null;
  let hoverTimer = 0;
  let stashedTitleEl = null;
  let stashedTitleVal = '';

  function attachOverlay() {
    if (!document.body) return;
    if (!card.isConnected) document.body.appendChild(card);
    if (!flowBackdrop.isConnected) document.body.appendChild(flowBackdrop);
    if (!flowSpot.isConnected) document.body.appendChild(flowSpot);
    if (!flowCard.isConnected) document.body.appendChild(flowCard);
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
    return String(raw).replace(/\s+/g, ' ').replace(/[→←↓↑↗]/g, '').trim();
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

  function showFor(el) {
    if (flowActive || !el || !el.isConnected || el.closest('[data-tour-ignore="true"]')) return;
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
    card.setAttribute('aria-hidden', 'false');
    card.style.top = '0px';
    card.style.left = '0px';
    card.classList.add('is-visible');
    positionCard(el);
  }

  function hideCard() {
    clearTimeout(hoverTimer);
    restoreNativeTitle();
    activeTarget = null;
    card.classList.remove('is-visible');
    card.setAttribute('aria-hidden', 'true');
  }

  function isVisibleElement(el) {
    if (!el || !el.isConnected) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width >= 10 && rect.height >= 10;
  }

  function collectPublicFlowSteps() {
    const nodes = Array.from(document.querySelectorAll('[data-tour-title]'));
    const seen = new Set();
    const list = [];
    for (const el of nodes) {
      if (el.id === 'festevent-wa-float' || el.hasAttribute('data-tour-toggle')) continue;
      if (!isVisibleElement(el)) continue;
      const info = resolveTour(el);
      const key = info.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ el, ...info });
      if (list.length >= 8) break;
    }
    return list;
  }

  function positionFlowOverlay() {
    if (!flowActive || !flowSteps[flowIndex]) return;
    const step = flowSteps[flowIndex];
    const rect = step.el.getBoundingClientRect();
    const pad = 6;
    const spotTop = Math.max(4, rect.top - pad);
    const spotLeft = Math.max(4, rect.left - pad);
    const spotWidth = Math.max(24, rect.width + pad * 2);
    const spotHeight = Math.max(24, rect.height + pad * 2);

    flowSpot.style.top = `${Math.round(spotTop)}px`;
    flowSpot.style.left = `${Math.round(spotLeft)}px`;
    flowSpot.style.width = `${Math.round(spotWidth)}px`;
    flowSpot.style.height = `${Math.round(spotHeight)}px`;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = flowCard.offsetWidth || Math.min(344, vw - 24);
    const cardH = flowCard.offsetHeight || 196;
    const margin = 14;
    const gap = 16;

    let top = spotTop + spotHeight + gap;
    let left = spotLeft + spotWidth / 2 - cardW / 2;
    if (top + cardH > vh - margin && spotTop - gap - cardH >= margin) {
      top = spotTop - gap - cardH;
    } else if (top + cardH > vh - margin) {
      top = Math.max(margin, vh - cardH - margin);
    }
    left = Math.max(margin, Math.min(vw - cardW - margin, left));
    flowCard.style.top = `${Math.round(top)}px`;
    flowCard.style.left = `${Math.round(left)}px`;
  }

  function renderFlowStep() {
    if (!flowActive || !flowSteps[flowIndex]) {
      stopFlowTour();
      return;
    }
    const step = flowSteps[flowIndex];
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try {
      step.el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center', inline: 'nearest' });
    } catch {}

    const pct = Math.round(((flowIndex + 1) / flowSteps.length) * 100);
    flowProgressBar.style.width = `${pct}%`;
    flowDot.style.background = CAT_COLORS[step.category] || '#0A84FF';
    flowCatText.textContent = step.category || 'Tour';
    flowCounter.textContent = `Step ${flowIndex + 1} / ${flowSteps.length}`;
    flowTitle.textContent = step.title;
    flowDesc.textContent = step.desc;
    flowPrevBtn.disabled = flowIndex === 0;
    flowNextBtn.textContent = flowIndex >= flowSteps.length - 1 ? 'Done' : 'Next';

    flowDots.innerHTML = '';
    flowSteps.forEach((s, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'fest-flow-dot-btn';
      dot.dataset.active = idx === flowIndex ? 'true' : 'false';
      dot.setAttribute('aria-label', `Go to step ${idx + 1}: ${s.title}`);
      dot.addEventListener('click', () => {
        flowIndex = idx;
        renderFlowStep();
      });
      flowDots.appendChild(dot);
    });

    positionFlowOverlay();
    window.setTimeout(positionFlowOverlay, 260);
  }

  function startFlowTour() {
    attachOverlay();
    hideCard();
    flowSteps = collectPublicFlowSteps();
    if (flowSteps.length === 0) return;
    flowActive = true;
    flowIndex = 0;
    flowBackdrop.hidden = false;
    flowSpot.hidden = false;
    flowCard.hidden = false;
    document.querySelectorAll('[data-tour-toggle]').forEach((btn) => {
      btn.classList.add('is-tour-active');
      btn.setAttribute('aria-pressed', 'true');
    });
    renderFlowStep();
  }

  function stopFlowTour() {
    flowActive = false;
    flowBackdrop.hidden = true;
    flowSpot.hidden = true;
    flowCard.hidden = true;
    document.querySelectorAll('[data-tour-toggle]').forEach((btn) => {
      btn.classList.remove('is-tour-active');
      btn.setAttribute('aria-pressed', 'false');
    });
  }

  flowBackdrop.addEventListener('click', stopFlowTour);
  flowSkipBtn.addEventListener('click', stopFlowTour);
  flowPrevBtn.addEventListener('click', () => {
    if (flowIndex > 0) {
      flowIndex -= 1;
      renderFlowStep();
    }
  });
  flowNextBtn.addEventListener('click', () => {
    if (flowIndex >= flowSteps.length - 1) {
      stopFlowTour();
    } else {
      flowIndex += 1;
      renderFlowStep();
    }
  });

  function findInteractive(node) {
    if (!node || !node.closest) return null;
    const match = node.closest(INTERACTIVE_SELECTOR);
    if (!match || match.closest('.fest-tour-card') || match.closest('.fest-flow-card')) return null;
    if (match.hasAttribute('disabled') && !match.hasAttribute('data-tour-title')) return null;
    return match;
  }

  document.addEventListener('pointerover', (e) => {
    if (flowActive || e.pointerType === 'touch') return;
    const target = findInteractive(e.target);
    if (!target || target === activeTarget) return;
    clearTimeout(hoverTimer);
    hoverTimer = window.setTimeout(() => showFor(target), 260);
  }, { passive: true });

  document.addEventListener('pointerout', (e) => {
    if (flowActive || e.pointerType === 'touch') return;
    const leaving = findInteractive(e.target);
    const entering = findInteractive(e.relatedTarget);
    if (leaving && leaving !== entering) {
      clearTimeout(hoverTimer);
      if (leaving === activeTarget) hideCard();
    }
  }, { passive: true });

  document.addEventListener('focusin', (e) => {
    if (flowActive) return;
    const target = findInteractive(e.target);
    if (target) showFor(target);
  });

  document.addEventListener('focusout', () => {
    if (!flowActive) hideCard();
  });

  document.addEventListener('click', (e) => {
    const toggleBtn = e.target.closest?.('[data-tour-toggle]');
    if (toggleBtn) {
      e.preventDefault();
      e.stopPropagation();
      if (flowActive) stopFlowTour();
      else startFlowTour();
      return;
    }
    if (!flowActive) hideCard();
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!flowActive) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      stopFlowTour();
    } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
      e.preventDefault();
      if (flowIndex >= flowSteps.length - 1) stopFlowTour();
      else {
        flowIndex += 1;
        renderFlowStep();
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (flowIndex > 0) {
        flowIndex -= 1;
        renderFlowStep();
      }
    }
  }, true);

  window.addEventListener('scroll', () => {
    if (flowActive) positionFlowOverlay();
    else if (activeTarget) positionCard(activeTarget);
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (flowActive) positionFlowOverlay();
    else if (activeTarget) positionCard(activeTarget);
  }, { passive: true });

  function isHomeLandingPath() {
    const cleanPath = String(window.location.pathname || '/').trim().replace(/\/+$/, '') || '/';
    return (
      cleanPath === '/' ||
      cleanPath === '/index.html' ||
      cleanPath === '/explore' ||
      cleanPath === '/explore.html' ||
      cleanPath === '/festevent' ||
      cleanPath === '/festevent.html'
    );
  }

  function mountFloatingWhatsApp() {
    const existing = document.getElementById('festevent-wa-float');
    if (!isHomeLandingPath()) {
      if (existing) existing.remove();
      return;
    }
    if (existing || !document.body) return;
    const wa = document.createElement('a');
    wa.id = 'festevent-wa-float';
    wa.className = 'fest-wa-float';
    wa.href = 'https://wa.me/917994899497?text=Hi%20JAMEE%20Labs%2C%20I%27m%20exploring%20Festevent%20and%20would%20like%20a%20live%20demo.';
    wa.target = '_blank';
    wa.rel = 'noopener noreferrer';
    wa.setAttribute('aria-label', 'Contact JAMEE Labs on WhatsApp');
    wa.dataset.tourTitle = 'Direct WhatsApp · JAMEE Labs';
    wa.dataset.tourDesc = 'Chat directly with JAMEE Labs on WhatsApp for festival setup or demo support.';
    wa.dataset.tourCategory = 'Contact';
    wa.innerHTML = `
      <span class="fest-wa-float__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false"><path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.98.58 3.9 1.68 5.55L2 22l4.57-1.64a9.97 9.97 0 0 0 5.47 1.61h.01c5.53 0 10.02-4.49 10.02-10.02S17.57 2 12.04 2Zm5.82 14.12c-.25.7-1.44 1.33-2 1.41-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07s.76-2.18 1.03-2.48c.27-.3.59-.38.79-.38.2 0 .39.01.56.01.18 0 .42-.07.66.5.25.6.84 2.05.91 2.2.07.15.12.33.02.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.16 1.36 2.46 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.08.12.08.7-.17 1.4Z"/></svg>
      </span>
      <span>WhatsApp</span>
    `;
    document.body.appendChild(wa);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountFloatingWhatsApp, { once: true });
  } else {
    mountFloatingWhatsApp();
  }

  window.__festTour = {
    toggle: () => (flowActive ? stopFlowTour() : startFlowTour()),
    start: startFlowTour,
    stop: stopFlowTour,
    show: showFor,
    hide: hideCard,
  };
})();
