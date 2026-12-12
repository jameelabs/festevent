(() => {
  const STORAGE_KEY = 'festevent_curtain';
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const UNITS = [
    {
      c: '#0B70B8',
      svg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#0B70B8"/><polygon points="50,14 61,39 86,50 61,61 50,86 39,61 14,50 39,39" fill="#ECE7E8"/><circle cx="50" cy="50" r="10" fill="#0B70B8"/></svg>',
    },
    {
      c: '#0C8B69',
      svg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="41.76" fill="#ECE7E8" stroke="#0C8B69" stroke-width="12.48"/><path d="M2 50A48 48 0 0 0 98 50Z" fill="#0C8B69"/></svg>',
    },
    {
      c: '#F2A723',
      svg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="30" fill="#F2A723"/><circle cx="50" cy="18" r="14" fill="#F2A723"/><circle cx="82" cy="50" r="14" fill="#F2A723"/><circle cx="50" cy="82" r="14" fill="#F2A723"/><circle cx="18" cy="50" r="14" fill="#F2A723"/><circle cx="72.6" cy="27.4" r="14" fill="#F2A723"/><circle cx="72.6" cy="72.6" r="14" fill="#F2A723"/><circle cx="27.4" cy="72.6" r="14" fill="#F2A723"/><circle cx="27.4" cy="27.4" r="14" fill="#F2A723"/><circle cx="50" cy="50" r="14" fill="#ECE7E8"/></svg>',
    },
    {
      c: '#E85A28',
      svg: '<svg viewBox="0 0 100 100"><rect x="4.4" y="41.34" width="91.2" height="17.33" rx="8.66" fill="#E85A28"/><rect x="4.4" y="41.34" width="91.2" height="17.33" rx="8.66" fill="#E85A28" transform="rotate(60 50 50)"/><rect x="4.4" y="41.34" width="91.2" height="17.33" rx="8.66" fill="#E85A28" transform="rotate(120 50 50)"/></svg>',
    },
    {
      c: '#F3B5C2',
      svg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#F3B5C2"/><circle cx="50" cy="50" r="22" fill="#1D1E20"/></svg>',
    },
  ];

  let pendingEnter = null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      sessionStorage.removeItem(STORAGE_KEY);
      const parsed = JSON.parse(raw);
      if (parsed && Date.now() - Number(parsed.ts || 0) < 5500) {
        pendingEnter = parsed;
      }
    }
  } catch {}

  const style = document.createElement('style');
  style.textContent = `
    .festevent-curtain {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: grid;
      grid-template-rows: repeat(5, 1fr);
      overflow: hidden;
      pointer-events: none;
      visibility: hidden;
      background: transparent;
    }
    .festevent-curtain.is-active,
    html.is-curtain-covered .festevent-curtain {
      visibility: visible;
      pointer-events: auto;
    }
    .festevent-curtain__band {
      position: relative;
      width: 200vw;
      will-change: transform;
      transform: translate3d(-200vw, 0, 0);
    }
    .festevent-curtain__band::before {
      content: "";
      position: absolute;
      inset: 0 12vh 0 0;
      background: linear-gradient(90deg, transparent 0, var(--c) 22%, var(--c) 100%);
    }
    .festevent-curtain__head {
      position: absolute;
      top: 50%;
      right: 0;
      width: 20vh;
      max-width: 22vw;
      height: 20vh;
      max-height: 22vw;
      transform: translate(-2%, -50%);
      border-radius: 50%;
      background: #ECE7E8;
      display: grid;
      place-items: center;
      box-shadow: 0 8px 28px rgba(29, 30, 32, 0.28);
    }
    .festevent-curtain__head svg {
      width: 84%;
      height: 84%;
      display: block;
    }
    html.is-curtain-covered .festevent-curtain__band {
      transform: translate3d(-70vw, 0, 0);
    }
  `;
  document.head.append(style);

  let rootEl = null;
  let bands = [];
  let navigating = false;

  function ensureDOM(parent) {
    if (rootEl && rootEl.isConnected) return rootEl;
    rootEl = document.createElement('div');
    rootEl.className = 'festevent-curtain';
    rootEl.setAttribute('aria-hidden', 'true');
    rootEl.innerHTML = UNITS.map((u, idx) => `
      <div class="festevent-curtain__band" style="--c:${u.c};--i:${idx}">
        <span class="festevent-curtain__head">${u.svg}</span>
      </div>
    `).join('');
    bands = [...rootEl.querySelectorAll('.festevent-curtain__band')];
    (parent || document.body || document.documentElement).append(rootEl);
    return rootEl;
  }

  let loaderGuard = null;
  if (pendingEnter) {
    document.documentElement.classList.add('is-curtain-covered', 'no-loader');
    ensureDOM(document.documentElement);
    rootEl.classList.add('is-active');
    loaderGuard = new MutationObserver(() => {
      const loaderEl = document.getElementById('loader');
      if (loaderEl) {
        loaderEl.remove();
        loaderGuard.disconnect();
      }
    });
    loaderGuard.observe(document.documentElement, { childList: true, subtree: true });
  }

  function uncoverOnReady() {
    if (!pendingEnter) return;
    pendingEnter = null;

    const run = () => {
      loaderGuard?.disconnect();
      const loaderEl = document.getElementById('loader');
      if (loaderEl && document.documentElement.classList.contains('no-loader')) {
        loaderEl.remove();
      }
      ensureDOM(document.documentElement);
      rootEl.classList.add('is-active');
      bands.forEach((b) => { b.style.transform = 'translate3d(-70vw, 0, 0)'; });

      if (REDUCED || !bands[0].animate) {
        document.documentElement.classList.remove('is-curtain-covered');
        rootEl.classList.remove('is-active');
        return;
      }

      const heroWait = location.pathname.startsWith('/candidate') && !document.querySelector('[data-public-portal-ready="1"]')
        ? new Promise((resolve) => {
            let settled = false;
            let obs = null;
            const finish = () => {
              if (settled) return;
              settled = true;
              obs?.disconnect();
              resolve();
            };
            obs = new MutationObserver(() => {
              if (document.querySelector('[data-public-portal-ready="1"]')) finish();
            });
            obs.observe(document.documentElement, { childList: true, subtree: true });
            setTimeout(finish, 1800);
          })
        : Promise.resolve();

      Promise.resolve(heroWait).then(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            document.documentElement.classList.remove('is-curtain-covered');
            const anims = bands.map((b, i) => b.animate(
              [
                { transform: 'translate3d(-70vw, 0, 0)' },
                { transform: 'translate3d(110vw, 0, 0)' },
              ],
              {
                duration: 620,
                delay: 16 + i * 42,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'both',
              },
            ));
            Promise.all(anims.map((a) => a.finished)).then(() => {
              rootEl.classList.remove('is-active');
              bands.forEach((b) => {
                b.getAnimations().forEach((a) => a.cancel());
                b.style.transform = '';
              });
            }).catch(() => {
              rootEl.classList.remove('is-active');
            });
          });
        });
      });
    };

    if (document.readyState !== 'loading') run();
    else document.addEventListener('DOMContentLoaded', run, { once: true });
  }

  uncoverOnReady();

  function go(url, _explicitLabel) {
    if (navigating) return;
    try {
      const dest = new URL(url, location.origin);
      if (dest.origin === location.origin && dest.pathname === location.pathname && dest.search === location.search) {
        if (dest.hash) {
          const hashTarget = document.getElementById(dest.hash.slice(1));
          if (hashTarget) {
            hashTarget.scrollIntoView({ behavior: REDUCED ? 'instant' : 'smooth' });
          }
        }
        return;
      }
    } catch {}
    navigating = true;

    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ts: Date.now() }));
    } catch {}

    if (REDUCED || !document.body || !Element.prototype.animate) {
      location.assign(url);
      return;
    }

    ensureDOM();
    rootEl.classList.add('is-active');
    rootEl.style.pointerEvents = 'auto';

    const bandAnims = bands.map((b, i) => b.animate(
      [
        { transform: 'translate3d(-200vw, 0, 0)' },
        { transform: 'translate3d(-70vw, 0, 0)' },
      ],
      {
        duration: 460,
        delay: i * 40,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'both',
      },
    ));

    Promise.all(bandAnims.map((a) => a.finished))
      .finally(() => location.assign(url));
  }

  window.addEventListener('pageshow', (e) => {
    navigating = false;
    if (e.persisted && rootEl) {
      rootEl.classList.remove('is-active');
      bands.forEach((b) => b.getAnimations().forEach((a) => a.cancel()));
    }
  });

  window.__festeventTransition = { go };
})();
