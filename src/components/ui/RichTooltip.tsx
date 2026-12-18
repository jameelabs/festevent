import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { usePathname, useSegments } from 'expo-router';
import { resolveToolTour, type ToolTourEntry } from '@/core/utils/toolTourCatalog';

const STYLE_ELEMENT_ID = 'festevent-rich-tooltip-styles';

let tourModeEnabled = false;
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
 * with Tool Flow Tour attributes picked up by GlobalRichTooltipOverlay.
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
  layout: '#64D2FF',
  account: '#FF9F0A',
  portal: '#0A84FF',
  'team portal': '#0A84FF',
};

function getCategoryColor(category?: string): string {
  if (!category) return '#0A84FF';
  return CATEGORY_DOT_COLORS[category.toLowerCase()] || '#0A84FF';
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function injectTooltipStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
    .fest-rich-tip-dot {
      width: 6px;
      height: 6px;
      border-radius: 99px;
      flex-shrink: 0;
    }

    /* On-demand Spotlight Guided Tour */
    .fest-flow-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483580;
      background: transparent;
      pointer-events: auto;
    }
    .fest-flow-spotlight {
      position: fixed;
      z-index: 2147483585;
      border-radius: 12px;
      border: 2px solid #0A84FF;
      box-shadow:
        0 0 0 9999px rgba(15, 23, 42, 0.58),
        0 0 0 5px rgba(10, 132, 255, 0.24),
        0 12px 32px rgba(0, 0, 0, 0.28);
      pointer-events: none;
      transition:
        top 260ms cubic-bezier(0.22, 1, 0.36, 1),
        left 260ms cubic-bezier(0.22, 1, 0.36, 1),
        width 260ms cubic-bezier(0.22, 1, 0.36, 1),
        height 260ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .fest-flow-card {
      position: fixed;
      z-index: 2147483610;
      width: min(352px, calc(100vw - 24px));
      border-radius: 16px;
      background: #14171F;
      color: #F8FAFC;
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow:
        0 24px 60px rgba(0, 0, 0, 0.45),
        0 4px 16px rgba(0, 0, 0, 0.24),
        inset 0 1px 0 rgba(255, 255, 255, 0.1);
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Plus Jakarta Sans", sans-serif;
      transition:
        top 240ms cubic-bezier(0.22, 1, 0.36, 1),
        left 240ms cubic-bezier(0.22, 1, 0.36, 1),
        opacity 180ms ease;
    }
    .fest-flow-progress-track {
      height: 3px;
      width: 100%;
      background: rgba(255, 255, 255, 0.1);
    }
    .fest-flow-progress-bar {
      height: 100%;
      background: linear-gradient(90deg, #0A84FF 0%, #30D158 100%);
      transition: width 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .fest-flow-body {
      padding: 16px 18px 14px;
    }
    .fest-flow-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 8px;
    }
    .fest-flow-cat {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #94A3B8;
    }
    .fest-flow-counter {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      font-weight: 700;
      color: #CBD5E1;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 6px;
      padding: 2px 7px;
    }
    .fest-flow-title {
      margin: 0 0 6px;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #FFFFFF;
      line-height: 1.3;
    }
    .fest-flow-desc {
      margin: 0;
      font-size: 13px;
      line-height: 1.52;
      color: #CBD5E1;
    }
    .fest-flow-dots {
      display: flex;
      align-items: center;
      gap: 5px;
      margin-top: 14px;
    }
    .fest-flow-dot-btn {
      width: 7px;
      height: 7px;
      padding: 0;
      border: 0;
      border-radius: 99px;
      background: rgba(255, 255, 255, 0.22);
      cursor: pointer;
      transition: width 180ms ease, background 180ms ease;
    }
    .fest-flow-dot-btn[data-active="true"] {
      width: 20px;
      background: #0A84FF;
    }
    .fest-flow-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 11px 16px;
      background: rgba(255, 255, 255, 0.03);
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }
    .fest-flow-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .fest-flow-btn-ghost {
      appearance: none;
      border: 0;
      background: transparent;
      color: #94A3B8;
      font-size: 12.5px;
      font-weight: 600;
      padding: 6px 8px;
      border-radius: 8px;
      cursor: pointer;
    }
    .fest-flow-btn-ghost:hover {
      color: #FFFFFF;
      background: rgba(255, 255, 255, 0.08);
    }
    .fest-flow-btn-secondary {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.07);
      color: #F8FAFC;
      font-size: 12.5px;
      font-weight: 600;
      padding: 7px 12px;
      border-radius: 9px;
      cursor: pointer;
    }
    .fest-flow-btn-secondary:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.13);
    }
    .fest-flow-btn-secondary:disabled {
      opacity: 0.38;
      cursor: not-allowed;
    }
    .fest-flow-btn-primary {
      appearance: none;
      border: 0;
      background: #0A84FF;
      color: #FFFFFF;
      font-size: 12.5px;
      font-weight: 700;
      padding: 7px 14px;
      border-radius: 9px;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(10, 132, 255, 0.34);
    }
    .fest-flow-btn-primary:hover {
      background: #0070E0;
    }

    /* First-Visit Non-Blocking Tour Welcome Prompt */
    .fest-flow-welcome {
      position: fixed;
      right: 22px;
      bottom: 78px;
      z-index: 2147483575;
      width: min(336px, calc(100vw - 28px));
      border-radius: 16px;
      background: #14171F;
      color: #F8FAFC;
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.38);
      padding: 15px 16px 14px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Plus Jakarta Sans", sans-serif;
    }
    .fest-flow-welcome-eyebrow {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #38BDF8;
      margin-bottom: 5px;
    }
    .fest-flow-welcome-title {
      margin: 0 0 4px;
      font-size: 14.5px;
      font-weight: 700;
      color: #FFFFFF;
    }
    .fest-flow-welcome-desc {
      margin: 0 0 12px;
      font-size: 12.5px;
      line-height: 1.48;
      color: #CBD5E1;
    }
    .fest-flow-welcome-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
    }
    @media (max-width: 900px) {
      .fest-flow-welcome {
        left: 14px;
        bottom: calc(92px + env(safe-area-inset-bottom, 0px));
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .fest-flow-spotlight,
      .fest-flow-card,
      .fest-flow-progress-bar {
        transition: none !important;
      }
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
      .fest-wa-float,
      .fest-flow-backdrop,
      .fest-flow-spotlight,
      .fest-flow-card,
      .fest-flow-welcome {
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

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width >= 10 && rect.height >= 10;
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



interface FlowStep {
  element: HTMLElement;
  title: string;
  description: string;
  category: string;
}

interface BoxRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function collectFlowTourSteps(): FlowStep[] {
  if (typeof document === 'undefined') return [];

  const annotated = Array.from(document.querySelectorAll<HTMLElement>('[data-tour-title]'));
  const seenTitles = new Set<string>();
  const primarySteps: FlowStep[] = [];
  let toggleStep: FlowStep | null = null;

  const tryAdd = (el: HTMLElement) => {
    if (el.id === 'festevent-app-wa-float' || el.id === 'festevent-wa-float') return;
    if (el.closest('[data-tour-ignore="true"]')) return;
    if (!isElementVisible(el)) return;
    const entry = buildEntryForElement(el);
    if (!entry || !entry.title) return;
    const key = entry.title.trim().toLowerCase();
    if (seenTitles.has(key)) return;
    seenTitles.add(key);

    const step: FlowStep = {
      element: el,
      title: entry.title,
      description: entry.description,
      category: entry.category || 'Workspace',
    };

    if (el.getAttribute('data-tour-toggle') === 'true' || el.getAttribute('data-tour-toggle') === '1') {
      toggleStep = step;
    } else {
      primarySteps.push(step);
    }
  };

  for (const el of annotated) {
    tryAdd(el);
  }

  // Fallback to clearly labeled interactive controls if a view has fewer than 3 explicit annotations
  if (primarySteps.length < 3) {
    const fallbackNodes = Array.from(document.querySelectorAll<HTMLElement>('button, a[href], [role="button"], [role="tab"]'));
    for (const el of fallbackNodes) {
      if (primarySteps.length >= 8) break;
      tryAdd(el);
    }
  }

  const MAX_STEPS = 9;
  const curated = primarySteps.slice(0, toggleStep ? MAX_STEPS - 1 : MAX_STEPS);
  if (toggleStep) {
    curated.push(toggleStep);
  }
  return curated;
}

function computeTourCardPosition(spot: BoxRect, cardW: number, cardH: number): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 14;
  const gap = 16;

  // Prefer right side for left-rail navigation controls
  if (spot.left < 110 && spot.width < 120 && spot.left + spot.width + gap + cardW <= vw - margin) {
    const left = spot.left + spot.width + gap;
    const top = Math.max(margin, Math.min(vh - cardH - margin, spot.top + spot.height / 2 - cardH / 2));
    return { top: Math.round(top), left: Math.round(left) };
  }

  // Prefer below the spotlight if space permits
  if (spot.top + spot.height + gap + cardH <= vh - margin) {
    const top = spot.top + spot.height + gap;
    const left = Math.max(margin, Math.min(vw - cardW - margin, spot.left + spot.width / 2 - cardW / 2));
    return { top: Math.round(top), left: Math.round(left) };
  }

  // Otherwise try above
  if (spot.top - gap - cardH >= margin) {
    const top = spot.top - gap - cardH;
    const left = Math.max(margin, Math.min(vw - cardW - margin, spot.left + spot.width / 2 - cardW / 2));
    return { top: Math.round(top), left: Math.round(left) };
  }

  // Try right side
  if (spot.left + spot.width + gap + cardW <= vw - margin) {
    const left = spot.left + spot.width + gap;
    const top = Math.max(margin, Math.min(vh - cardH - margin, spot.top));
    return { top: Math.round(top), left: Math.round(left) };
  }

  // Try left side
  if (spot.left - gap - cardW >= margin) {
    const left = spot.left - gap - cardW;
    const top = Math.max(margin, Math.min(vh - cardH - margin, spot.top));
    return { top: Math.round(top), left: Math.round(left) };
  }

  // Centered fallback at bottom
  return {
    top: Math.max(margin, Math.round(vh - cardH - margin)),
    left: Math.max(margin, Math.round((vw - cardW) / 2)),
  };
}

export function GlobalRichTooltipOverlay() {
  const pathname = usePathname();
  const segments = useSegments();
  const tourActive = useToolTourMode();
  const [steps, setSteps] = useState<FlowStep[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState<BoxRect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number }>({ top: 96, left: 96 });
  const cardRef = useRef<HTMLDivElement | null>(null);

  const firstSegment = String(segments?.[0] || '');
  const isAppPortalSegment =
    firstSegment === '(admin)' ||
    firstSegment === '(super)' ||
    firstSegment === '(auth)' ||
    firstSegment === 'team' ||
    firstSegment === 'judge' ||
    firstSegment === 'announcer' ||
    firstSegment === 'stage-management';
  const normalizedPath = String(pathname || '').trim().replace(/\/+$/, '') || '/';
  const browserPath =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? String(window.location.pathname || '').trim().replace(/\/+$/, '') || '/'
      : normalizedPath;
  const isHomePage =
    !isAppPortalSegment &&
    (browserPath === '/explore' ||
      browserPath === '/explore.html' ||
      browserPath === '/festevent' ||
      browserPath === '/festevent.html');

  const closeTour = useCallback(() => {
    setToolTourMode(false);
  }, []);

  // Automatically close an active Guided Tour when navigating between routes
  useEffect(() => {
    setToolTourMode(false);
  }, [normalizedPath]);

  const syncSpotlightForStep = useCallback((targetStep: FlowStep | undefined) => {
    if (!targetStep || !targetStep.element.isConnected) return;
    const rect = targetStep.element.getBoundingClientRect();
    const pad = 6;
    const spot: BoxRect = {
      top: Math.max(4, rect.top - pad),
      left: Math.max(4, rect.left - pad),
      width: Math.max(24, rect.width + pad * 2),
      height: Math.max(24, rect.height + pad * 2),
    };
    setSpotlightRect(spot);
    const cardW = cardRef.current?.offsetWidth || Math.min(352, window.innerWidth - 24);
    const cardH = cardRef.current?.offsetHeight || 204;
    setCardPos(computeTourCardPosition(spot, cardW, cardH));
  }, []);

  // Discover steps when the on-demand Guided Tour is explicitly started
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    injectTooltipStyles();
    if (!tourActive) {
      setSteps([]);
      setStepIndex(0);
      setSpotlightRect(null);
      return;
    }

    const discovered = collectFlowTourSteps();
    if (discovered.length === 0) {
      setToolTourMode(false);
      return;
    }
    setSteps(discovered);
    setStepIndex(0);
  }, [tourActive]);

  // Scroll active target into view and track position on scroll/resize
  useEffect(() => {
    if (Platform.OS !== 'web' || !tourActive || steps.length === 0) return;
    const current = steps[stepIndex];
    if (!current || !current.element.isConnected) return;

    try {
      current.element.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
        inline: 'nearest',
      });
    } catch {
      // Fallback safely on older WebViews
    }

    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => syncSpotlightForStep(current));
    };

    scheduleUpdate();
    const settleTimer = window.setTimeout(scheduleUpdate, 280);

    window.addEventListener('scroll', scheduleUpdate, true);
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      window.clearTimeout(settleTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate, true);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [tourActive, steps, stepIndex, syncSpotlightForStep]);

  // Keyboard navigation while Tool Flow Tour is open
  useEffect(() => {
    if (Platform.OS !== 'web' || !tourActive || steps.length === 0) return;
    const onTourKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeTour();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (stepIndex >= steps.length - 1) {
          closeTour();
        } else {
          setStepIndex((i) => Math.min(steps.length - 1, i + 1));
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onTourKey, true);
    return () => window.removeEventListener('keydown', onTourKey, true);
  }, [tourActive, steps.length, stepIndex, closeTour]);

  // Inject Guided Tour styles and listen for the on-demand `?` keyboard shortcut only
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    injectTooltipStyles();
    syncTourBodyClass(getToolTourMode());

    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const typing =
        !!activeEl
        && (activeEl.tagName === 'INPUT'
          || activeEl.tagName === 'TEXTAREA'
          || activeEl.tagName === 'SELECT'
          || activeEl.isContentEditable);

      if (!typing && e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        toggleToolTourMode();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  if (Platform.OS !== 'web') return null;

  const activeStep = tourActive && steps.length > 0 ? steps[stepIndex] : null;
  const progressPct = activeStep ? Math.round(((stepIndex + 1) / steps.length) * 100) : 0;

  return (
    <>
      {isHomePage ? (
        <a
          id="festevent-app-wa-float"
          className="fest-wa-float"
          href="https://wa.me/917994899497?text=Hi%20JAMEE%20Labs%2C%20I%27m%20exploring%20Festevent%20and%20would%20like%20a%20live%20demo."
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Contact JAMEE Labs on WhatsApp"
          data-tour-title="Direct WhatsApp · JAMEE Labs"
          data-tour-desc="Chat directly with JAMEE Labs on WhatsApp for festival setup or demo support."
          data-tour-category="Contact"
        >
          <span className="fest-wa-float__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" focusable="false">
              <path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.98.58 3.9 1.68 5.55L2 22l4.57-1.64a9.97 9.97 0 0 0 5.47 1.61h.01c5.53 0 10.02-4.49 10.02-10.02S17.57 2 12.04 2Zm5.82 14.12c-.25.7-1.44 1.33-2 1.41-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07s.76-2.18 1.03-2.48c.27-.3.59-.38.79-.38.2 0 .39.01.56.01.18 0 .42-.07.66.5.25.6.84 2.05.91 2.2.07.15.12.33.02.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.16 1.36 2.46 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.08.12.08.7-.17 1.4Z" />
            </svg>
          </span>
          <span>WhatsApp</span>
        </a>
      ) : null}

      {/* On-demand Spotlight Guided Tour */}
      {activeStep && spotlightRect ? (
        <>
          <div
            className="fest-flow-backdrop"
            data-tour-ignore="true"
            onClick={closeTour}
            aria-hidden="true"
          />
          <div
            className="fest-flow-spotlight"
            data-tour-ignore="true"
            aria-hidden="true"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.left,
              width: spotlightRect.width,
              height: spotlightRect.height,
            }}
          />
          <div
            ref={cardRef}
            className="fest-flow-card"
            data-tour-ignore="true"
            role="dialog"
            aria-modal="true"
            aria-label={`Guided Tour Step ${stepIndex + 1} of ${steps.length}`}
            style={{
              top: cardPos.top,
              left: cardPos.left,
            }}
          >
            <div className="fest-flow-progress-track">
              <div className="fest-flow-progress-bar" style={{ width: `${progressPct}%` }} />
            </div>
            <div className="fest-flow-body">
              <div className="fest-flow-meta">
                <span className="fest-flow-cat">
                  <span
                    className="fest-rich-tip-dot"
                    style={{ backgroundColor: getCategoryColor(activeStep.category) }}
                  />
                  {activeStep.category}
                </span>
                <span className="fest-flow-counter">
                  Step {stepIndex + 1} / {steps.length}
                </span>
              </div>
              <h3 className="fest-flow-title">{activeStep.title}</h3>
              <p className="fest-flow-desc">{activeStep.description}</p>
              <div className="fest-flow-dots" aria-label="Tour progress">
                {steps.map((s, idx) => (
                  <button
                    key={`${s.title}-${idx}`}
                    type="button"
                    className="fest-flow-dot-btn"
                    data-active={idx === stepIndex ? 'true' : 'false'}
                    aria-label={`Go to step ${idx + 1}: ${s.title}`}
                    onClick={() => setStepIndex(idx)}
                  />
                ))}
              </div>
            </div>
            <div className="fest-flow-footer">
              <button type="button" className="fest-flow-btn-ghost" onClick={closeTour}>
                Skip
              </button>
              <div className="fest-flow-actions">
                <button
                  type="button"
                  className="fest-flow-btn-secondary"
                  disabled={stepIndex === 0}
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="fest-flow-btn-primary"
                  onClick={() => {
                    if (stepIndex >= steps.length - 1) {
                      closeTour();
                    } else {
                      setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                    }
                  }}
                >
                  {stepIndex >= steps.length - 1 ? 'Done' : 'Next'}
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
