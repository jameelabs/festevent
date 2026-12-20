import React, { useEffect, useState, useCallback, useLayoutEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { POSTER_STUDIO_TOUR_STEPS, type AdminTourStep } from './tourConfig';

interface PosterStudioTourProps {
  isOpen: boolean;
  isDesktop: boolean;
  onPrepareStep: (step: AdminTourStep) => void;
  onComplete: () => void;
  onSkip: () => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const SPOTLIGHT_PADDING = 6;
const VIEWPORT_MARGIN = 12;

function isElementVisible(el: HTMLElement | null): el is HTMLElement {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findVisibleTourElement(target: string, fallbackTarget?: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  const queryVisible = (key: string): HTMLElement | null => {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${key}"]`));
    for (const candidate of candidates) {
      if (isElementVisible(candidate)) return candidate;
    }
    return null;
  };

  return queryVisible(target) || (fallbackTarget ? queryVisible(fallbackTarget) : null);
}

function clampRectToViewport(rect: DOMRect, vw: number, vh: number): TargetRect {
  const left = Math.max(4, rect.left - SPOTLIGHT_PADDING);
  const top = Math.max(4, rect.top - SPOTLIGHT_PADDING);
  const right = Math.min(vw - 4, rect.right + SPOTLIGHT_PADDING);
  const bottom = Math.min(vh - 4, rect.bottom + SPOTLIGHT_PADDING);
  return {
    left,
    top,
    width: Math.max(24, right - left),
    height: Math.max(24, bottom - top),
  };
}

export default function PosterStudioTour({
  isOpen,
  isDesktop,
  onPrepareStep,
  onComplete,
  onSkip,
}: PosterStudioTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const currentStep = POSTER_STUDIO_TOUR_STEPS[stepIndex] ?? POSTER_STUDIO_TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === POSTER_STUDIO_TOUR_STEPS.length - 1;

  // Reset to step 0 whenever tour is opened
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  // Ask parent workspace to open/switch sidebar or mobile bottom sheet for the active step
  useEffect(() => {
    if (!isOpen || !currentStep) return;
    onPrepareStep(currentStep);
  }, [isOpen, currentStep, onPrepareStep]);

  const measureTarget = useCallback(() => {
    if (!isOpen || !currentStep || typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ w: vw, h: vh });

    const el = findVisibleTourElement(currentStep.target, currentStep.fallbackTarget);
    if (!el) {
      setTargetRect(null);
      return;
    }

    // Bring target into view if it lives inside a scrollable drawer
    try {
      const rawRect = el.getBoundingClientRect();
      if (rawRect.top < 0 || rawRect.bottom > vh) {
        el.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
      }
    } catch {
      // ignore
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }
    setTargetRect(clampRectToViewport(rect, vw, vh));
  }, [isOpen, currentStep]);

  // Measure after surface transition settles (mobile sheet / desktop sidebar mount)
  useLayoutEffect(() => {
    if (!isOpen) return;
    let raf1 = 0;
    let raf2 = 0;
    const timer1 = window.setTimeout(measureTarget, 80);
    const timer2 = window.setTimeout(measureTarget, 280);

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(measureTarget);
    });

    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [isOpen, stepIndex, isDesktop, measureTarget]);

  const handleNext = useCallback(() => {
    if (isLast) {
      onComplete();
    } else {
      setStepIndex((idx) => Math.min(POSTER_STUDIO_TOUR_STEPS.length - 1, idx + 1));
    }
  }, [isLast, onComplete]);

  const handleBack = useCallback(() => {
    setStepIndex((idx) => Math.max(0, idx - 1));
  }, []);

  // Keyboard navigation (Escape to skip, Left/Right arrows)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onSkip();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onSkip, handleNext, handleBack]);

  if (!isOpen || !currentStep) return null;

  const cardWidth = Math.min(isDesktop ? 360 : viewport.w - VIEWPORT_MARGIN * 2, 380);
  const estimatedCardHeight = currentStep.locations ? 300 : 225;

  const computeCardPosition = (): React.CSSProperties => {
    // Centered fallback when target is unavailable
    if (!targetRect) {
      return {
        top: Math.max(VIEWPORT_MARGIN, Math.round((viewport.h - estimatedCardHeight) / 2)),
        left: Math.max(VIEWPORT_MARGIN, Math.round((viewport.w - cardWidth) / 2)),
        width: cardWidth,
      };
    }

    // Mobile-safe positioning: keep card in the unobstructed viewport region (top when highlighting bottom sheet, bottom when highlighting header/canvas)
    if (!isDesktop) {
      const targetCenterY = targetRect.top + targetRect.height / 2;
      const targetIsInLowerHalf = targetCenterY > viewport.h * 0.45;
      const left = Math.max(VIEWPORT_MARGIN, Math.round((viewport.w - cardWidth) / 2));

      if (targetIsInLowerHalf) {
        // Place card cleanly near the top (above the mobile bottom sheet)
        const maxTop = Math.max(VIEWPORT_MARGIN, targetRect.top - estimatedCardHeight - 10);
        return {
          top: Math.min(Math.max(VIEWPORT_MARGIN, 16), maxTop),
          left,
          width: cardWidth,
        };
      }

      // Target is in upper half (top bar or canvas): place card cleanly below target or near bottom
      const belowTop = targetRect.top + targetRect.height + 12;
      if (belowTop + estimatedCardHeight + VIEWPORT_MARGIN <= viewport.h) {
        return { top: belowTop, left, width: cardWidth };
      }
      return {
        bottom: VIEWPORT_MARGIN + 12,
        left,
        width: cardWidth,
      };
    }

    // Desktop smart positioning: prefer right of left sidebar, else below, else left, else above
    const spaceRight = viewport.w - (targetRect.left + targetRect.width);
    const spaceLeft = targetRect.left;
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;

    if (spaceRight >= cardWidth + 24) {
      const top = Math.min(
        Math.max(VIEWPORT_MARGIN, targetRect.top),
        viewport.h - estimatedCardHeight - VIEWPORT_MARGIN,
      );
      return {
        top,
        left: targetRect.left + targetRect.width + 16,
        width: cardWidth,
      };
    }

    if (spaceBelow >= estimatedCardHeight + 24) {
      const left = Math.min(
        Math.max(VIEWPORT_MARGIN, targetRect.left),
        viewport.w - cardWidth - VIEWPORT_MARGIN,
      );
      return {
        top: targetRect.top + targetRect.height + 14,
        left,
        width: cardWidth,
      };
    }

    if (spaceLeft >= cardWidth + 24) {
      const top = Math.min(
        Math.max(VIEWPORT_MARGIN, targetRect.top),
        viewport.h - estimatedCardHeight - VIEWPORT_MARGIN,
      );
      return {
        top,
        left: Math.max(VIEWPORT_MARGIN, targetRect.left - cardWidth - 16),
        width: cardWidth,
      };
    }

    if (spaceAbove >= estimatedCardHeight + 24) {
      const left = Math.min(
        Math.max(VIEWPORT_MARGIN, targetRect.left),
        viewport.w - cardWidth - VIEWPORT_MARGIN,
      );
      return {
        top: Math.max(VIEWPORT_MARGIN, targetRect.top - estimatedCardHeight - 14),
        left,
        width: cardWidth,
      };
    }

    return {
      top: Math.max(VIEWPORT_MARGIN, Math.round((viewport.h - estimatedCardHeight) / 2)),
      left: Math.max(VIEWPORT_MARGIN, Math.round((viewport.w - cardWidth) / 2)),
      width: cardWidth,
    };
  };

  const cardPosition = computeCardPosition();

  return (
    <div style={styles.root} aria-live="polite">
      {/* 4-panel dimmed scrim around spotlight cutout (blocks stray clicks while keeping highlighted element crisp) */}
      {targetRect ? (
        <>
          <div
            style={{
              ...styles.scrimPanel,
              top: 0,
              left: 0,
              right: 0,
              height: targetRect.top,
            }}
          />
          <div
            style={{
              ...styles.scrimPanel,
              top: targetRect.top,
              left: 0,
              width: targetRect.left,
              height: targetRect.height,
            }}
          />
          <div
            style={{
              ...styles.scrimPanel,
              top: targetRect.top,
              left: targetRect.left + targetRect.width,
              right: 0,
              height: targetRect.height,
            }}
          />
          <div
            style={{
              ...styles.scrimPanel,
              top: targetRect.top + targetRect.height,
              left: 0,
              right: 0,
              bottom: 0,
            }}
          />
          {/* Spotlight Focus Ring */}
          <div
            aria-hidden="true"
            style={{
              ...styles.spotlightRing,
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
            }}
          />
        </>
      ) : (
        <div style={{ ...styles.scrimPanel, inset: 0 }} />
      )}

      {/* Floating Tour Popover Card */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="poster-studio-tour-title"
        style={{
          ...styles.card,
          ...cardPosition,
        }}
      >
        {/* Step Group Kicker & Close */}
        <div style={styles.cardHeader}>
          <div style={styles.kickerRow}>
            <span style={styles.groupKicker}>{currentStep.groupLabel}</span>
            <span aria-hidden="true" style={styles.kickerSep}>·</span>
            <span style={styles.stepCounter}>
              Step {stepIndex + 1} of {POSTER_STUDIO_TOUR_STEPS.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onSkip}
            style={styles.closeBtn}
            aria-label="Skip tour"
            title="Skip tour"
          >
            <X size={17} />
          </button>
        </div>

        {/* Clean Progress Bar */}
        <div style={styles.progressTrack} aria-hidden="true">
          <div
            style={{
              ...styles.progressFill,
              width: `${((stepIndex + 1) / POSTER_STUDIO_TOUR_STEPS.length) * 100}%`,
            }}
          />
        </div>

        {/* Step Content */}
        <h3 id="poster-studio-tour-title" style={styles.title}>
          {currentStep.title}
        </h3>
        <p style={styles.description}>{currentStep.description}</p>

        {currentStep.locations && currentStep.locations.length > 0 && (
          <ul style={styles.locationList}>
            {currentStep.locations.map((loc) => (
              <li key={loc} style={styles.locationItem}>
                {loc}
              </li>
            ))}
          </ul>
        )}

        {/* Footer Actions (44px+ touch targets) */}
        <div style={styles.footer}>
          <button type="button" onClick={onSkip} style={styles.skipBtn}>
            Skip tour
          </button>
          <div style={styles.navBtns}>
            {!isFirst && (
              <button type="button" onClick={handleBack} style={styles.backBtn}>
                <ChevronLeft size={16} /> Back
              </button>
            )}
            <button type="button" onClick={handleNext} style={styles.nextBtn}>
              {isLast ? 'Finish' : 'Next'}
              {!isLast && <ChevronRight size={16} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    position: 'fixed',
    inset: 0,
    zIndex: 10500,
    pointerEvents: 'none',
  },
  scrimPanel: {
    position: 'fixed',
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    pointerEvents: 'auto',
    transition: 'opacity 0.16s ease',
  },
  spotlightRing: {
    position: 'fixed',
    borderRadius: 10,
    border: '2px solid #4F46E5',
    boxShadow: '0 0 0 4px rgba(79, 70, 229, 0.28)',
    pointerEvents: 'none',
    boxSizing: 'border-box',
    zIndex: 10501,
  },
  card: {
    position: 'fixed',
    zIndex: 10502,
    pointerEvents: 'auto',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    border: '1px solid #E2E8F0',
    boxShadow: '0 20px 50px rgba(15, 23, 42, 0.28)',
    padding: 16,
    boxSizing: 'border-box',
    maxHeight: 'calc(100dvh - 28px)',
    overflowY: 'auto',
    fontFamily: 'Outfit_400Regular',
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  kickerRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 12,
    lineHeight: 1.2,
  },
  groupKicker: {
    fontWeight: 700,
    color: '#4F46E5',
  },
  kickerSep: {
    color: '#94A3B8',
  },
  stepCounter: {
    color: '#64748B',
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
  },
  closeBtn: {
    minWidth: 36,
    minHeight: 36,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    border: 'none',
    backgroundColor: 'transparent',
    color: '#64748B',
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  progressTrack: {
    height: 3,
    width: '100%',
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#4F46E5',
    transition: 'width 0.18s ease',
  },
  title: {
    margin: '0 0 6px',
    fontSize: 16,
    fontWeight: 800,
    color: '#0F172A',
    lineHeight: 1.3,
  },
  description: {
    margin: 0,
    fontSize: 13,
    color: '#334155',
    lineHeight: 1.5,
  },
  locationList: {
    margin: '10px 0 0',
    paddingLeft: 18,
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  locationItem: {
    fontSize: 12,
    color: '#1E293B',
    lineHeight: 1.45,
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 16,
    paddingTop: 12,
    borderTop: '1px solid #F1F5F9',
  },
  skipBtn: {
    minHeight: 44,
    padding: '0 10px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: 'transparent',
    color: '#64748B',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    touchAction: 'manipulation',
    whiteSpace: 'nowrap',
  },
  navBtns: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
    padding: '0 12px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
    whiteSpace: 'nowrap',
  },
  nextBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
    padding: '0 16px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
    whiteSpace: 'nowrap',
  },
};
