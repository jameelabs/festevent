import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { usePathname, useSegments } from 'expo-router';
import { resolveToolTour, type ToolTourEntry } from '@/core/utils/toolTourCatalog';

const WELCOME_SEEN_KEY = 'festevent-flow-tour-welcome-v1';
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

function markWelcomeSeen() {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, 'seen');
  } catch {
    // Ignore storage quota errors
  }
}

function hasSeenWelcome(): boolean {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return true;
  try {
    return localStorage.getItem(WELCOME_SEEN_KEY) === 'seen';
  } catch {
    return true;
  }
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

    /* Opera / Chrome-style Interactive Tool Flow Tour */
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
      .fest-flow-progress-bar,
      .fest-rich-tip {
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

function findTourTarget(rawTarget: EventTarget | null): HTMLElement | null {
  if (!(rawTarget instanceof Element)) return null;
  if (rawTarget.closest('[data-tour-ignore="true"]')) return null;

  const candidate = rawTarget.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
  if (!candidate) return null;
  if (candidate.getAttribute('aria-hidden') === 'true') return null;
  if ((candidate as HTMLButtonElement).disabled || candidate.getAttribute('aria-disabled') === 'true') {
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

  if (rect.left < 96 && rect.width < 110 && rect.right + gap + tipW < vw - margin) {
    left = rect.right + gap;
    top = rect.top + rect.height / 2 - tipH / 2;
  } else if (top + tipH > vh - margin) {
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
  const [showWelcome, setShowWelcome] = useState(false);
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
    markWelcomeSeen();
    setShowWelcome(false);
    setToolTourMode(false);
  }, []);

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

  // Show gentle first-visit welcome prompt once inside workspace portals
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof window === 'undefined') return;
    injectTooltipStyles();
    if (hasSeenWelcome() || tourActive) return;

    const timer = window.setTimeout(() => {
      if (hasSeenWelcome() || getToolTourMode()) return;
      const pathname = window.location.pathname || '';
      if (pathname === '/login' || pathname.startsWith('/login')) return;
      const hasWorkspaceTourButton = Boolean(document.querySelector('[data-tour-toggle]'));
      if (hasWorkspaceTourButton) {
        setShowWelcome(true);
      }
    }, 950);

    return () => window.clearTimeout(timer);
  }, [tourActive]);

  // Discover steps when Tool Flow Tour activates
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!tourActive) {
      setSteps([]);
      setStepIndex(0);
      setSpotlightRect(null);
      return;
    }

    setShowWelcome(false);
    markWelcomeSeen();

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

  // Lightweight hover tooltip when NOT in active step-by-step tour + `?` keyboard shortcut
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
    `;
    document.body.appendChild(tip);

    const dotEl = tip.querySelector('.fest-rich-tip-dot') as HTMLElement;
    const catEl = tip.querySelector('.fest-rich-tip-cat-label') as HTMLElement;
    const keyEl = tip.querySelector('.fest-rich-tip-key') as HTMLElement;
    const titleEl = tip.querySelector('.fest-rich-tip-title') as HTMLElement;
    const descEl = tip.querySelector('.fest-rich-tip-desc') as HTMLElement;

    let currentTarget: HTMLElement | null = null;
    let hoverTimer: number | null = null;
    let lastHideTimestamp = 0;

    const clearTimers = () => {
      if (hoverTimer !== null) {
        window.clearTimeout(hoverTimer);
        hoverTimer = null;
      }
    };

    const hideTooltip = () => {
      clearTimers();
      if (tip.getAttribute('data-visible') === 'true') {
        lastHideTimestamp = Date.now();
      }
      tip.setAttribute('data-visible', 'false');
      currentTarget = null;
    };

    const showTooltip = (target: HTMLElement) => {
      if (getToolTourMode()) return false;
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

      tip.style.left = '-9999px';
      tip.style.top = '-9999px';
      tip.setAttribute('data-visible', 'true');
      placePopoverNear(tip, target);
      return true;
    };

    const onMouseOver = (e: MouseEvent) => {
      if (getToolTourMode()) {
        hideTooltip();
        return;
      }
      const target = findTourTarget(e.target);
      if (!target) {
        hideTooltip();
        return;
      }
      if (target === currentTarget && tip.getAttribute('data-visible') === 'true') return;

      clearTimers();
      stashNativeTitle(target);
      const quickDelay = Date.now() - lastHideTimestamp < 420 || tip.getAttribute('data-visible') === 'true' ? 90 : 300;
      hoverTimer = window.setTimeout(() => {
        showTooltip(target);
      }, quickDelay);
    };

    const onMouseOut = (e: MouseEvent) => {
      if (!currentTarget && hoverTimer === null) return;
      const related = e.relatedTarget instanceof Element ? findTourTarget(e.relatedTarget) : null;
      if (related && related === currentTarget) return;
      hideTooltip();
    };

    const onFocusIn = (e: FocusEvent) => {
      if (getToolTourMode()) return;
      const target = findTourTarget(e.target);
      if (!target) return;
      try {
        if (!target.matches(':focus-visible')) return;
      } catch {
        // Fallback cleanly on older WebViews
      }
      showTooltip(target);
    };

    const onFocusOut = () => hideTooltip();
    const onPointerDown = () => hideTooltip();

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
        hideTooltip();
        toggleToolTourMode();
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
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      tip.remove();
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

      {/* First-visit non-blocking welcome card */}
      {showWelcome && !tourActive ? (
        <div
          className="fest-flow-welcome"
          data-tour-ignore="true"
          role="dialog"
          aria-label="Workspace Tool Flow Tour"
        >
          <div className="fest-flow-welcome-eyebrow">Quick Walkthrough</div>
          <p className="fest-flow-welcome-title">Take a 30-second Tool Flow Tour</p>
          <p className="fest-flow-welcome-desc">
            Step through the key tools on this screen with guided highlights — or relaunch anytime from the ? button.
          </p>
          <div className="fest-flow-welcome-actions">
            <button
              type="button"
              className="fest-flow-btn-ghost"
              onClick={() => {
                markWelcomeSeen();
                setShowWelcome(false);
              }}
            >
              Maybe Later
            </button>
            <button
              type="button"
              className="fest-flow-btn-primary"
              onClick={() => {
                markWelcomeSeen();
                setShowWelcome(false);
                setToolTourMode(true);
              }}
            >
              Start Tour
            </button>
          </div>
        </div>
      ) : null}

      {/* Opera / Chrome-style Spotlight + Step-by-Step Tour Flow */}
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
            aria-label={`Tool Flow Tour Step ${stepIndex + 1} of ${steps.length}`}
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
