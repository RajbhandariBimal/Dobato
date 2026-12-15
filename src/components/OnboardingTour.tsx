import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Compass, Sparkles, X } from 'lucide-react';
import { ROLE_DISPLAY_NAMES, TooltipPlacement, TourStep } from '../onboarding/tourSteps';
import { EASE_OUT_IOS } from './GlassUI';

interface OnboardingTourProps {
  open: boolean;
  step: TourStep | null;
  stepIndex: number;
  totalSteps: number;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

type ResolvedSide = 'top' | 'bottom' | 'left' | 'right' | 'center';

interface TooltipLayout {
  x: number;
  y: number;
  width: number;
  side: ResolvedSide;
  arrowOffset: number;
  showArrow: boolean;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function rectsOverlap(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
  margin = 4
): boolean {
  return !(
    a.right + margin <= b.left ||
    a.left - margin >= b.right ||
    a.bottom + margin <= b.top ||
    a.top - margin >= b.bottom
  );
}

function computeTooltipLayout(
  spotlight: RectBox | null,
  tipWidth: number,
  tipHeight: number,
  preferred: TooltipPlacement = 'auto'
): TooltipLayout {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const edgePad = 12;
  const gap = 14;
  const width = Math.min(tipWidth, vw - edgePad * 2);

  if (!spotlight) {
    return {
      x: Math.max(edgePad, (vw - width) / 2),
      y: Math.max(edgePad, (vh - tipHeight) / 2),
      width,
      side: 'center',
      arrowOffset: width / 2,
      showArrow: false,
    };
  }

  const targetCx = spotlight.left + spotlight.width / 2;
  const targetCy = spotlight.top + spotlight.height / 2;

  const baseOrder: Array<'bottom' | 'top' | 'right' | 'left'> = ['bottom', 'top', 'right', 'left'];
  const orderedSides =
    preferred !== 'auto'
      ? [preferred, ...baseOrder.filter((s) => s !== preferred)]
      : vw < 768
      ? (['bottom', 'top', 'right', 'left'] as const)
      : (['right', 'bottom', 'top', 'left'] as const);

  for (const side of orderedSides) {
    let x = 0;
    let y = 0;

    if (side === 'bottom') {
      x = clamp(targetCx - width / 2, edgePad, vw - width - edgePad);
      y = spotlight.bottom + gap;
    } else if (side === 'top') {
      x = clamp(targetCx - width / 2, edgePad, vw - width - edgePad);
      y = spotlight.top - tipHeight - gap;
    } else if (side === 'right') {
      x = spotlight.right + gap;
      y = clamp(targetCy - tipHeight / 2, edgePad, vh - tipHeight - edgePad);
    } else {
      x = spotlight.left - width - gap;
      y = clamp(targetCy - tipHeight / 2, edgePad, vh - tipHeight - edgePad);
    }

    const fitsViewport =
      x >= edgePad && y >= edgePad && x + width <= vw - edgePad && y + tipHeight <= vh - edgePad;

    const tipBox = { left: x, top: y, right: x + width, bottom: y + tipHeight };
    if (fitsViewport && !rectsOverlap(tipBox, spotlight, 6)) {
      const arrowOffset =
        side === 'top' || side === 'bottom'
          ? clamp(targetCx - x, 24, width - 24)
          : clamp(targetCy - y, 24, tipHeight - 24);
      return { x, y, width, side, arrowOffset, showArrow: true };
    }
  }

  // Fallback for tall/large elements: place cleanly opposite target's vertical midpoint so it doesn't cover focal top
  const placeBelow = spotlight.top + spotlight.height / 2 < vh / 2;
  const fallbackY = placeBelow
    ? clamp(spotlight.bottom + gap, edgePad, vh - tipHeight - edgePad)
    : clamp(spotlight.top - tipHeight - gap, edgePad, vh - tipHeight - edgePad);
  const fallbackX = clamp(targetCx - width / 2, edgePad, vw - width - edgePad);
  const overlapsFallback = rectsOverlap(
    { left: fallbackX, top: fallbackY, right: fallbackX + width, bottom: fallbackY + tipHeight },
    spotlight,
    4
  );

  // If element fills most of viewport, anchor to whichever edge leaves more visual room (bottom or top)
  const finalY = overlapsFallback
    ? targetCy < vh / 2
      ? vh - tipHeight - edgePad
      : edgePad
    : fallbackY;

  return {
    x: fallbackX,
    y: finalY,
    width,
    side: overlapsFallback ? 'center' : placeBelow ? 'bottom' : 'top',
    arrowOffset: clamp(targetCx - fallbackX, 24, width - 24),
    showArrow: !overlapsFallback,
  };
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  open,
  step,
  stepIndex,
  totalSteps,
  onNext,
  onPrev,
  onSkip,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const maskId = useId().replace(/:/g, '_');
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const scrolledStepIdRef = useRef<string | null>(null);

  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [tipHeight, setTipHeight] = useState<number>(220);

  const resolveTargetElement = useCallback((current: TourStep | null): HTMLElement | null => {
    if (!current || typeof document === 'undefined') return null;
    const primary = document.querySelector<HTMLElement>(current.targetSelector);
    if (primary) {
      const r = primary.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return primary;
    }
    if (current.fallbackSelector) {
      const fallback = document.querySelector<HTMLElement>(current.fallbackSelector);
      if (fallback) {
        const r = fallback.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return fallback;
      }
    }
    return null;
  }, []);

  const syncTargetRect = useCallback(() => {
    if (!open || !step) {
      setTargetRect(null);
      return false;
    }
    const el = resolveTargetElement(step);
    if (!el) {
      setTargetRect(null);
      return false;
    }

    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      setTargetRect(null);
      return false;
    }

    if (scrolledStepIdRef.current !== step.id) {
      scrolledStepIdRef.current = step.id;
      const vh = window.innerHeight;
      const needsScroll = r.top < 78 || r.bottom > vh - 36;
      if (needsScroll) {
        el.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: r.height > vh * 0.55 ? 'start' : 'center',
          inline: 'nearest',
        });
      }
    }

    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = clamp(r.left - pad, 4, vw - 8);
    const top = clamp(r.top - pad, 4, vh - 8);
    const right = clamp(r.right + pad, left + 8, vw - 4);
    const bottom = clamp(r.bottom + pad, top + 8, vh - 4);

    setTargetRect({
      top,
      left,
      right,
      bottom,
      width: right - left,
      height: bottom - top,
    });
    return true;
  }, [open, prefersReducedMotion, resolveTargetElement, step]);

  // Reset scroll tracker when step changes & retry locating element while views/data load
  useEffect(() => {
    if (!open || !step) {
      scrolledStepIdRef.current = null;
      setTargetRect(null);
      return;
    }

    scrolledStepIdRef.current = null;
    syncTargetRect();

    let attempts = 0;
    const maxAttempts = 30; // ~1.8s polling window for async view transitions & dashboard fetches
    const pollId = window.setInterval(() => {
      attempts += 1;
      const found = syncTargetRect();
      if (found && attempts >= 6) {
        // Keep syncing smoothly for first ~360ms in case smooth scroll/animation settles
      }
      if (attempts >= maxAttempts) {
        window.clearInterval(pollId);
      }
    }, 60);

    const onViewportChange = () => syncTargetRect();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);

    const el = resolveTargetElement(step);
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onViewportChange);
      ro.observe(el);
    }

    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
      ro?.disconnect();
    };
  }, [open, resolveTargetElement, step, syncTargetRect]);

  // Measure tooltip height for exact collision avoidance
  useLayoutEffect(() => {
    const node = tooltipRef.current;
    if (!node) return;
    const measure = () => {
      if (node.offsetHeight > 0) {
        setTipHeight(node.offsetHeight);
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [step?.id, open]);

  // Keyboard shortcuts (Escape to skip, ArrowRight / ArrowLeft to navigate)
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (!isTyping && e.key === 'ArrowRight') {
        e.preventDefault();
        onNext();
      } else if (!isTyping && e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrev();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onNext, onPrev, onSkip, open]);

  const layout = useMemo(
    () => computeTooltipLayout(targetRect, 352, tipHeight, step?.placement || 'auto'),
    [step?.placement, targetRect, tipHeight]
  );

  if (!open || !step) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex + 1 >= totalSteps;
  const roleLabel = ROLE_DISPLAY_NAMES[step.role] || step.role;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[45] pointer-events-none" aria-live="polite">
        {/* SVG Dark Spotlight Cutout Mask (non-blocking visual layer) */}
        <svg className="fixed inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width="100%" height="100%" fill="white" />
              {targetRect && (
                <rect
                  x={targetRect.left}
                  y={targetRect.top}
                  width={targetRect.width}
                  height={targetRect.height}
                  rx="4"
                  ry="4"
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="rgba(17, 26, 20, 0.74)"
            mask={`url(#${maskId})`}
          />
        </svg>

        {/* 4 Outer Click Shields so clicks pass cleanly INTO the highlighted element */}
        {targetRect ? (
          <>
            <div
              className="fixed left-0 right-0 top-0 pointer-events-auto"
              style={{ height: Math.max(0, targetRect.top) }}
            />
            <div
              className="fixed left-0 right-0 bottom-0 pointer-events-auto"
              style={{ top: Math.min(vh, targetRect.bottom) }}
            />
            <div
              className="fixed left-0 pointer-events-auto"
              style={{
                top: targetRect.top,
                height: targetRect.height,
                width: Math.max(0, targetRect.left),
              }}
            />
            <div
              className="fixed right-0 pointer-events-auto"
              style={{
                top: targetRect.top,
                height: targetRect.height,
                left: Math.min(vw, targetRect.right),
              }}
            />
          </>
        ) : (
          <div className="fixed inset-0 pointer-events-auto" />
        )}

        {/* Spotlight Focus Ring */}
        {targetRect && (
          <motion.div
            initial={false}
            animate={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
            }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.24, ease: EASE_OUT_IOS }}
            className="fixed rounded-[4px] border-2 border-[#D3DB9E] shadow-[0_0_0_4px_rgba(211,219,158,0.22)] pointer-events-none"
          />
        )}

        {/* Floating Contextual Tooltip */}
        <motion.div
          ref={tooltipRef}
          role="dialog"
          aria-label={`${roleLabel} onboarding step ${stepIndex + 1} of ${totalSteps}`}
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96 }}
          animate={{
            opacity: 1,
            scale: 1,
            x: layout.x,
            y: layout.y,
          }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.24, ease: EASE_OUT_IOS }}
          style={{ width: layout.width, top: 0, left: 0 }}
          className="fixed z-[48] pointer-events-auto surface-paper border border-[#1B2A1F]/30 dark:border-[#D3DB9E]/45 rounded-[4px] shadow-[0_24px_56px_-12px_rgba(17,26,20,0.62)] p-4 sm:p-5"
        >
          {/* Directional Pointer Arrow */}
          {layout.showArrow && layout.side !== 'center' && (
            <span
              aria-hidden="true"
              className={`absolute w-3 h-3 rotate-45 bg-[#EEF0E3] dark:bg-[#1C2A21] border-[#1B2A1F]/30 dark:border-[#D3DB9E]/45 ${
                layout.side === 'bottom'
                  ? '-top-[7px] border-l border-t'
                  : layout.side === 'top'
                  ? '-bottom-[7px] border-r border-b'
                  : layout.side === 'right'
                  ? '-left-[7px] border-l border-b'
                  : '-right-[7px] border-r border-t'
              }`}
              style={
                layout.side === 'top' || layout.side === 'bottom'
                  ? { left: layout.arrowOffset - 6 }
                  : { top: layout.arrowOffset - 6 }
              }
            />
          )}

          {/* Header Row: Role Tour Label + Step Counter + Skip X */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#3E5530] dark:text-[#D3DB9E]">
              <Compass className="w-4 h-4 shrink-0" />
              <span>{roleLabel} Tour</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] tabular-nums">
                {stepIndex + 1} / {totalSteps}
              </span>
              <button
                type="button"
                onClick={onSkip}
                aria-label="Skip tutorial"
                className="p-1 rounded-[2px] text-[#47584A] dark:text-[#C8D3B3] hover:bg-[#E2E7D3] dark:hover:bg-[#22332A] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Step Content */}
          <div className="mt-3 space-y-2">
            <h3 className="font-editorial text-xl text-[#1B2A1F] dark:text-[#EEF0E3] leading-snug">
              {step.title}
            </h3>
            <p className="text-sm text-[#47584A] dark:text-[#C8D3B3] leading-relaxed">
              {step.description}
            </p>
            {step.allowInteraction && (
              <div className="flex items-center gap-1.5 pt-0.5 text-xs font-semibold text-[#3E5530] dark:text-[#D3DB9E]">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{step.interactionHint || 'Try this control or click Next.'}</span>
              </div>
            )}
          </div>

          {/* Segmented Progress Indicator */}
          <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
            {Array.from({ length: totalSteps }).map((_, idx) => {
              const isDone = idx < stepIndex;
              const isCurrent = idx === stepIndex;
              return (
                <div
                  key={idx}
                  className={`h-1.5 flex-1 rounded-[1px] transition-all duration-200 ${
                    isCurrent
                      ? 'bg-[#22332A] dark:bg-[#D3DB9E]'
                      : isDone
                      ? 'bg-[#6A7F4B] dark:bg-[#A7BB8B]/75'
                      : 'bg-[#1B2A1F]/15 dark:bg-[#EEF0E3]/18'
                  }`}
                />
              );
            })}
          </div>

          {/* Controls: Skip, Back, Next / Finish */}
          <div className="mt-4 pt-3 border-t border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onSkip}
              className="px-2.5 py-2 text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3] rounded-[2px] min-h-[38px]"
            >
              Skip Tour
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isFirst}
                onClick={onPrev}
                className="px-3 py-2 glass-input rounded-[2px] text-xs font-semibold text-[#1B2A1F] dark:text-[#EEF0E3] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1 min-h-[38px]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={onNext}
                className="btn-framed-primary py-2 px-4 text-xs min-h-[38px] whitespace-nowrap"
              >
                <span>{isLast ? 'Finish Tour' : 'Next'}</span>
                {!isLast && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
