import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Info } from 'lucide-react';
import { popoverMotion } from '../../motion/presets';

export interface InfoTipProps {
  /** Short, direct explanation (one or two sentences). */
  children: React.ReactNode;
  /** Accessible name of the trigger, e.g. «دربارهٔ روز استاندارد». */
  label: string;
  className?: string;
}

const PANEL_WIDTH = 256;
const EDGE = 12;

/**
 * Info icon that reveals a short explanation on demand (ADR-030 §8): the screen states
 * the fact; the reason lives one tap away instead of a permanent paragraph.
 * The panel grows out of the icon, stays inside the viewport, and closes on outside
 * press, Escape, scroll or a second tap.
 */
export function InfoTip({ children, label, className = '' }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; origin: string } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const reduced = Boolean(useReducedMotion());
  const panelId = useId();

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(PANEL_WIDTH, vw - EDGE * 2);
    // RTL: align the panel's right edge with the icon, then keep it on screen.
    const left = Math.min(Math.max(r.right - width, EDGE), vw - width - EDGE);
    const top = r.bottom + 8;
    const originX = Math.min(Math.max(r.left + r.width / 2 - left, 0), width);
    setPos({ top, left, origin: `${Math.round(originX)}px 0px` });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, { capture: true } as EventListenerOptions);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`relative inline-flex items-center justify-center w-6 h-6 radius-capsule text-role-muted hover:text-role-primary cursor-pointer focus-ring-tactical transition-colors hit-area-44 ${className}`}
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {open && pos ? (
                <motion.div
                  key="infotip"
                  ref={panelRef}
                  id={panelId}
                  role="note"
                  dir="rtl"
                  {...popoverMotion(reduced)}
                  style={{ position: 'fixed', top: pos.top, left: pos.left, width: Math.min(PANEL_WIDTH, window.innerWidth - EDGE * 2), transformOrigin: pos.origin, zIndex: 'var(--z-toast)' }}
                  className="surface-z3 border-subtle radius-component shadow-dropdown p-3 text-xs text-role-secondary leading-relaxed text-right"
                >
                  {children}
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
    </>
  );
}
