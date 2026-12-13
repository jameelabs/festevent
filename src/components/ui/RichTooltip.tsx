import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { resolveToolTour, type ToolTourEntry } from '@/core/utils/toolTourCatalog';

const TOUR_STORAGE_KEY = 'festevent-tour-mode-v1';
const STYLE_ELEMENT_ID = 'festevent-rich-tooltip-styles';
const INTERACTIVE_SELECTOR = [
  'button',
  'a[href]',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[data-tour-title]',
  '[data-tour-desc]',
  'input[type="button"]',
  'input[type="submit"]',
  'summary',
].join(', ');

let tourModeEnabled = false;
if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
  try {
    tourModeEnabled = localStorage.getItem(TOUR_STORAGE_KEY) === '1';
  } catch {
    tourModeEnabled = false;
  }
}

const tourListeners = new Set<(enabled: boolean) => void>();

function syncTourBodyClass(enabled: boolean) {
  if (typeof document === 'undefined') return;
  document.body.classList.toggle('festevent-tour-active', enabled);
}

export function getToolTourMode(): boolean {
  return tourModeEnabled;
}

export function setToolTourMode(next: boolean): void {
  if (tourModeEnabled === next) return;
  tourModeEnabled = next;
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore private browsing quota errors
    }
  }
  syncTourBodyClass(next);
  tourListeners.forEach((cb) => cb(next));
}

export function toggleToolTourMode(force?: boolean): boolean {
  const next = typeof force === 'boolean' ? force : !tourModeEnabled;
  setToolTourMode(next);
  return next;
}

export function useToolTourMode(): boolean {
  const [enabled, setEnabled] = useState<boolean>(() => tourModeEnabled);

  useEffect(() => {
    setEnabled(tourModeEnabled);
    syncTourBodyClass(tourModeEnabled);
    const handler = (val: boolean) => setEnabled(val);
    tourListeners.add(handler);
    return () => {
      tourListeners.delete(handler);
    };
  }, []);

  return enabled;
}

export interface RichTooltipProps {
  title: string;
  description: string;
  category?: string;
  shortcut?: string;
  children: React.ReactElement;
}

/**
 * Lightweight declarative wrapper that annotates any React child on web
 * with Photoshop-style tool-tour attributes picked up by GlobalRichTooltipOverlay.
 */
export function RichTooltip({ title, description, category, shortcut, children }: RichTooltipProps) {
  if (Platform.OS !== 'web') return children;
  const childProps = (children.props || {}) as Record<string, any>;
  const existingDataSet = childProps.dataSet || {};
  return React.cloneElement(children, {
    ...childProps,
    dataSet: {
      ...existingDataSet,
      tourTitle: title,
      tourDesc: description,
      ...(category ? { tourCategory: category } : {}),
      ...(shortcut ? { tourShortcut: shortcut } : {}),
    },
  } as any);
}

const CATEGORY_DOT_COLORS: Record<string, string> = {
  workspace: '#0A84FF',
  navigation: '#0A84FF',
  website: '#30D158',
  operations: '#FF9F0A',
  'live stage': '#FF9F0A',
  jury: '#BF5AF2',
  results: '#30D158',
  create: '#30D158',
  edit: '#64D2FF',
  'danger action': '#FF453A',
  guide: '#BF5AF2',
  superadmin: '#FFD60A',
  preferences: '#64D2FF',
  export: '#5E5CE6',
  import: '#5E5CE6',
  media: '#FF375F',
};

function getCategoryColor(category?: string): string {
  if (!category) return '#0A84FF';
  return CATEGORY_DOT_COLORS[category.toLowerCase()] || '#0A84FF';
}

function injectTooltipStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
    .fest-rich-tip {
      position: fixed;
      z-index: 2147483600;
      width: min(304px, calc(100vw - 24px));
      padding: 12px 14px 11px;
      border-radius: 15px;
      background: rgba(20, 22, 28, 0.93);
      color: #F5F5F7;
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow:
        0 20px 44px rgba(0, 0, 0, 0.36),
        0 2px 8px rgba(0, 0, 0, 0.22),
        inset 0 1px 0 rgba(255, 255, 255, 0.12);
      backdrop-filter: blur(24px) saturate(185%);
      -webkit-backdrop-filter: blur(24px) saturate(185%);
      pointer-events: none;
      opacity: 0;
      transform: translateY(4px) scale(0.98);
      transition: opacity 160ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Plus Jakarta Sans", sans-serif;
    }
    .fest-rich-tip[data-visible="true"] {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
    .fest-rich-tip-spectrum {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      background: linear-gradient(90deg, #0A84FF 0%, #30D158 36%, #FF9F0A 70%, #BF5AF2 100%);
      opacity: 0.92;
    }
    .fest-rich-tip-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 5px;
    }
    .fest-rich-tip-cat {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: rgba(235, 235, 245, 0.68);
    }
    .fest-rich-tip-dot {
      width: 6px;
      height: 6px;
      border-radius: 99px;
      flex-shrink: 0;
    }
    .fest-rich-tip-key {
      font-size: 10px;
      font-weight: 700;
      color: #F5F5F7;
      background: rgba(255, 255, 255, 0.13);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 5px;
      padding: 1px 6px;
      letter-spacing: 0.04em;
    }
    .fest-rich-tip-title {
      font-size: 13.5px;
      font-weight: 700;
      letter-spacing: -0.015em;
      color: #FFFFFF;
      margin: 0 0 4px;
      line-height: 1.3;
    }
    .fest-rich-tip-desc {
      font-size: 12px;
      line-height: 1.46;
      color: rgba(235, 235, 245, 0.82);
      margin: 0;
    }
    .fest-rich-tip-foot {
      margin-top: 8px;
      padding-top: 6px;
      border-top: 1px solid rgba(255, 255, 255, 0.09);
      font-size: 10.5px;
      color: #64D2FF;
      font-weight: 600;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    body.festevent-tour-active :is(button, a[href], [role="button"], [role="tab"], [data-tour-title]):hover,
    body.festevent-tour-active :is(button, a[href], [role="button"], [role="tab"], [data-tour-title]):focus-visible {
      outline: 2px solid rgba(10, 132, 255, 0.72) !important;
      outline-offset: 2px !important;
      box-shadow: 0 0 0 4px rgba(10, 132, 255, 0.18) !important;
      transition: outline-color 140ms ease, box-shadow 140ms ease;
    }
    .fest-tour-banner {
      position: fixed;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 2147483590;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 6px 8px 6px 14px;
      border-radius: 999px;
      background: rgba(20, 22, 28, 0.90);
      color: #F5F5F7;
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
      backdrop-filter: blur(20px) saturate(180%);
      -webkit-backdrop-filter: blur(20px) saturate(180%);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Plus Jakarta Sans", sans-serif;
      font-size: 12px;
      font-weight: 600;
    }
    .fest-tour-banner-btn {
      appearance: none;
      border: 0;
      border-radius: 999px;
      background: #0A84FF;
      color: #FFFFFF;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 10px;
      cursor: pointer;
    }
    .fest-wa-float {
      position: fixed;
      right: 20px;
      bottom: calc(20px + env(safe-area-inset-bottom, 0px));
      z-index: 2147482800;
      height: 44px;
      padding: 0 15px 0 9px;
      border-radius: 999px;
      background: rgba(29, 30, 32, 0.94);
      color: #FFFFFF;
      border: 1px solid rgba(255, 255, 255, 0.16);
      -webkit-backdrop-filter: blur(18px) saturate(180%);
      backdrop-filter: blur(18px) saturate(180%);
      box-shadow: 0 14px 32px -10px rgba(29, 30, 32, 0.42), 0 0 0 1px rgba(0, 0, 0, 0.06);
      display: inline-flex;
      align-items: center;
      gap: 9px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Plus Jakarta Sans", sans-serif;
      font-size: 12.5px;
      font-weight: 700;
      text-decoration: none;
      letter-spacing: -0.01em;
      transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, background 180ms ease;
    }
    .fest-wa-float:hover {
      transform: translateY(-2px);
      background: #1D1E20;
      box-shadow: 0 18px 36px -10px rgba(29, 30, 32, 0.55);
    }
    .fest-wa-float__icon {
      width: 28px;
      height: 28px;
      border-radius: 999px;
      background: #25D366;
      color: #FFFFFF;
      display: grid;
      place-items: center;
      flex-shrink: 0;
    }
    .fest-wa-float__num {
      color: #86EFAC;
      font-weight: 700;
    }
    @media (max-width: 900px) {
      .fest-wa-float {
        right: 14px;
        bottom: calc(88px + env(safe-area-inset-bottom, 0px));
      }
    }
    @media (max-width: 480px) {
      .fest-wa-float {
        padding: 0 12px 0 8px;
      }
      .fest-wa-float__num {
        display: none;
      }
    }
    @media print {
      .fest-wa-float {
        display: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

function stashNativeTitle(el: Element) {
  const nativeTitle = el.getAttribute('title');
  if (nativeTitle) {
    el.setAttribute('data-stashed-title', nativeTitle);
    el.removeAttribute('title');
  }
}

function findTourTarget(rawTarget: EventTarget | null): HTMLElement | null {
  if (!(rawTarget instanceof Element)) return null;
  if (rawTarget.closest('[data-tour-ignore="true"]')) return null;

  const candidate = rawTarget.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
  if (!candidate) return null;
  if (candidate.getAttribute('aria-hidden') === 'true') return null;
  if ((candidate as HTMLButtonElement).disabled || candidate.getAttribute('aria-disabled') === 'true') {
    // Allow inspecting disabled buttons too if explicitly annotated
    if (!candidate.getAttribute('data-tour-title') && !candidate.getAttribute('aria-label')) {
      return null;
    }
  }

  const rect = candidate.getBoundingClientRect();
  if (rect.width < 6 || rect.height < 6) return null;

  const hasExplicitTour =
    candidate.hasAttribute('data-tour-title')
    || candidate.hasAttribute('data-tour-desc')
    || candidate.hasAttribute('aria-label')
    || candidate.hasAttribute('title')
    || candidate.hasAttribute('data-stashed-title');

  // Guard against full-screen backdrop/scrim Pressables that happen to carry role="button" without labels or with huge bounds
  if (!hasExplicitTour && rect.width > 420 && rect.height > 140) {
    return null;
  }

  return candidate;
}

function buildEntryForElement(el: HTMLElement): ToolTourEntry | null {
  stashNativeTitle(el);

  const explicitTitle = el.getAttribute('data-tour-title');
  const explicitDesc = el.getAttribute('data-tour-desc');
  const explicitCat = el.getAttribute('data-tour-category');
  const explicitShortcut = el.getAttribute('data-tour-shortcut');
  const stashedTitle = el.getAttribute('data-stashed-title');
  const ariaLabel = el.getAttribute('aria-label');

  const rawText = (el.textContent || '').replace(/\s+/g, ' ').trim();
  const compactText = rawText.length > 0 && rawText.length <= 56 ? rawText : '';

  if (explicitTitle && explicitDesc) {
    return {
      title: explicitTitle,
      description: explicitDesc,
      category: explicitCat || undefined,
      shortcut: explicitShortcut || undefined,
    };
  }

  const lookupLabel = explicitTitle || ariaLabel || stashedTitle || compactText;
  if (!lookupLabel && !explicitDesc) return null;

  const resolved = resolveToolTour(lookupLabel, explicitDesc || stashedTitle || ariaLabel);
  return {
    title: explicitTitle || resolved.title,
    description: explicitDesc || resolved.description,
    category: explicitCat || resolved.category,
    shortcut: explicitShortcut || resolved.shortcut,
  };
}

function placePopoverNear(tip: HTMLElement, target: HTMLElement) {
  const rect = target.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const tipRect = tip.getBoundingClientRect();
  const tipW = tipRect.width || 292;
  const tipH = tipRect.height || 104;
  const margin = 12;
  const gap = 10;

  let left = rect.left + rect.width / 2 - tipW / 2;
  let top = rect.bottom + gap;

  // Prefer side placement for narrow left-rail sidebar buttons
  if (rect.left < 96 && rect.width < 110 && rect.right + gap + tipW < vw - margin) {
    left = rect.right + gap;
    top = rect.top + rect.height / 2 - tipH / 2;
  } else if (top + tipH > vh - margin) {
    // Flip above bottom docks / bottom actions when space exists
    const aboveTop = rect.top - tipH - gap;
    if (aboveTop >= margin) {
      top = aboveTop;
    } else {
      top = vh - tipH - margin;
    }
  }

  left = Math.max(margin, Math.min(vw - tipW - margin, left));
  top = Math.max(margin, Math.min(vh - tipH - margin, top));

  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
}

export function GlobalRichTooltipOverlay() {
  const tourActive = useToolTourMode();

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    injectTooltipStyles();
    syncTourBodyClass(getToolTourMode());

    const tip = document.createElement('div');
    tip.className = 'fest-rich-tip';
    tip.setAttribute('role', 'tooltip');
    tip.setAttribute('data-tour-ignore', 'true');
    tip.setAttribute('data-visible', 'false');
    tip.innerHTML = `
      <div class="fest-rich-tip-spectrum"></div>
      <div class="fest-rich-tip-head">
        <span class="fest-rich-tip-cat"><span class="fest-rich-tip-dot"></span><span class="fest-rich-tip-cat-label">Tool</span></span>
        <span class="fest-rich-tip-key" style="display:none"></span>
      </div>
      <p class="fest-rich-tip-title"></p>
      <p class="fest-rich-tip-desc"></p>
      <div class="fest-rich-tip-foot" style="display:none">
        <span>Inspect Mode · Tap again to open</span>
      </div>
    `;
    document.body.appendChild(tip);

    const dotEl = tip.querySelector('.fest-rich-tip-dot') as HTMLElement;
    const catEl = tip.querySelector('.fest-rich-tip-cat-label') as HTMLElement;
    const keyEl = tip.querySelector('.fest-rich-tip-key') as HTMLElement;
    const titleEl = tip.querySelector('.fest-rich-tip-title') as HTMLElement;
    const descEl = tip.querySelector('.fest-rich-tip-desc') as HTMLElement;
    const footEl = tip.querySelector('.fest-rich-tip-foot') as HTMLElement;

    let currentTarget: HTMLElement | null = null;
    let inspectedTarget: HTMLElement | null = null;
    let hoverTimer: number | null = null;
    let touchTimer: number | null = null;
    let touchStartPos: { x: number; y: number } | null = null;
    let lastHideTimestamp = 0;

    const clearTimers = () => {
      if (hoverTimer !== null) {
        window.clearTimeout(hoverTimer);
        hoverTimer = null;
      }
      if (touchTimer !== null) {
        window.clearTimeout(touchTimer);
        touchTimer = null;
      }
    };

    const hideTooltip = () => {
      clearTimers();
      if (tip.getAttribute('data-visible') === 'true') {
        lastHideTimestamp = Date.now();
      }
      tip.setAttribute('data-visible', 'false');
      currentTarget = null;
      inspectedTarget = null;
    };

    const showTooltip = (target: HTMLElement, isInspectTap = false) => {
      const entry = buildEntryForElement(target);
      if (!entry) return false;

      currentTarget = target;
      dotEl.style.backgroundColor = getCategoryColor(entry.category);
      catEl.textContent = entry.category || 'Tool';
      if (entry.shortcut) {
        keyEl.style.display = 'inline-block';
        keyEl.textContent = entry.shortcut;
      } else {
        keyEl.style.display = 'none';
      }
      titleEl.textContent = entry.title;
      descEl.textContent = entry.description;
      footEl.style.display = isInspectTap ? 'flex' : 'none';

      tip.style.left = '-9999px';
      tip.style.top = '-9999px';
      tip.setAttribute('data-visible', 'true');
      placePopoverNear(tip, target);
      return true;
    };

    const onMouseOver = (e: MouseEvent) => {
      const target = findTourTarget(e.target);
      if (!target) {
        if (!inspectedTarget) hideTooltip();
        return;
      }
      if (target === currentTarget && tip.getAttribute('data-visible') === 'true') return;

      clearTimers();
      stashNativeTitle(target);
      // Photoshop quick-scrub: instant transition when moving directly from another active tool
      const quickDelay = Date.now() - lastHideTimestamp < 420 || tip.getAttribute('data-visible') === 'true' ? 75 : 260;
      hoverTimer = window.setTimeout(() => {
        showTooltip(target, false);
      }, quickDelay);
    };

    const onMouseOut = (e: MouseEvent) => {
      if (inspectedTarget) return;
      if (!currentTarget && hoverTimer === null) return;
      const related = e.relatedTarget instanceof Element ? findTourTarget(e.relatedTarget) : null;
      if (related && related === currentTarget) return;
      hideTooltip();
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = findTourTarget(e.target);
      if (!target) return;
      try {
        if (!target.matches(':focus-visible')) return;
      } catch {
        // Fallback cleanly on older WebViews
      }
      showTooltip(target, false);
    };

    const onFocusOut = () => {
      if (!inspectedTarget) hideTooltip();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      const target = findTourTarget(e.target);
      if (!target) {
        hideTooltip();
        return;
      }
      touchStartPos = { x: e.clientX, y: e.clientY };
      clearTimers();
      touchTimer = window.setTimeout(() => {
        inspectedTarget = target;
        showTooltip(target, true);
      }, 420);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!touchStartPos || touchTimer === null) return;
      if (Math.hypot(e.clientX - touchStartPos.x, e.clientY - touchStartPos.y) > 10) {
        window.clearTimeout(touchTimer);
        touchTimer = null;
        touchStartPos = null;
      }
    };

    const onPointerUp = () => {
      if (touchTimer !== null) {
        window.clearTimeout(touchTimer);
        touchTimer = null;
      }
      touchStartPos = null;
    };

    const onClickCapture = (e: MouseEvent) => {
      if (!getToolTourMode()) return;
      if (e.target instanceof Element && e.target.closest('[data-tour-toggle="true"], [data-tour-ignore="true"]')) {
        return;
      }
      const target = findTourTarget(e.target);
      if (!target) {
        hideTooltip();
        return;
      }
      // First click inspects and pins the tour description; clicking the same element again performs the action.
      if (inspectedTarget !== target) {
        e.preventDefault();
        e.stopPropagation();
        inspectedTarget = target;
        showTooltip(target, true);
      } else {
        hideTooltip();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const typing =
        !!activeEl
        && (activeEl.tagName === 'INPUT'
          || activeEl.tagName === 'TEXTAREA'
          || activeEl.tagName === 'SELECT'
          || activeEl.isContentEditable);

      if (e.key === 'Escape') {
        hideTooltip();
        if (getToolTourMode()) setToolTourMode(false);
        return;
      }

      if (!typing && e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        toggleToolTourMode();
        hideTooltip();
      }
    };

    const onScrollOrResize = () => {
      if (currentTarget && tip.getAttribute('data-visible') === 'true') {
        placePopoverNear(tip, currentTarget);
      }
    };

    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('mouseout', onMouseOut, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('click', onClickCapture, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);

    return () => {
      clearTimers();
      document.removeEventListener('mouseover', onMouseOver, true);
      document.removeEventListener('mouseout', onMouseOut, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('click', onClickCapture, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      tip.remove();
    };
  }, []);

  if (Platform.OS !== 'web') return null;

  return (
    <>
      <a
        id="festevent-app-wa-float"
        className="fest-wa-float"
        href="https://wa.me/917994899497?text=Hi%20JAMEE%20Labs%2C%20I%27m%20exploring%20Festevent%20and%20would%20like%20a%20live%20demo."
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Contact JAMEE Labs on WhatsApp +91 7994899497"
        data-tour-title="Direct WhatsApp · JAMEE Labs"
        data-tour-desc="Chat directly with JAMEE Labs on business WhatsApp (+91 7994899497) for festival setup or demo support."
        data-tour-category="Contact"
      >
        <span className="fest-wa-float__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" focusable="false">
            <path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.98.58 3.9 1.68 5.55L2 22l4.57-1.64a9.97 9.97 0 0 0 5.47 1.61h.01c5.53 0 10.02-4.49 10.02-10.02S17.57 2 12.04 2Zm5.82 14.12c-.25.7-1.44 1.33-2 1.41-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07s.76-2.18 1.03-2.48c.27-.3.59-.38.79-.38.2 0 .39.01.56.01.18 0 .42-.07.66.5.25.6.84 2.05.91 2.2.07.15.12.33.02.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.16 1.36 2.46 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.08.12.08.7-.17 1.4Z" />
          </svg>
        </span>
        <span>WhatsApp</span>
        <span className="fest-wa-float__num">+91 7994899497</span>
      </a>
      {tourActive ? (
        <div className="fest-tour-banner" data-tour-ignore="true" role="status" aria-live="polite">
          <span>Tool Tour Guide Active · Tap any button to inspect, tap twice to run</span>
          <button
            type="button"
            className="fest-tour-banner-btn"
            onClick={() => setToolTourMode(false)}
          >
            Done
          </button>
        </div>
      ) : null}
    </>
  );
}
