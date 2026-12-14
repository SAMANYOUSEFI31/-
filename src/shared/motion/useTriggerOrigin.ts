import { useLayoutEffect, useRef, type RefObject } from 'react';
import { originWithin, readRecentTrigger, type TriggerPoint } from './triggerOrigin';

/**
 * Sets the panel's transform-origin to the control that opened it (ADR-030 §5).
 * The trigger is read once per opening, so the exit returns to the same place.
 * `anchor` overrides the last press (e.g. a popover anchored to a known button).
 */
export function useTriggerOrigin(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  anchor?: RefObject<HTMLElement | null>
): void {
  const triggerRef = useRef<TriggerPoint | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const anchorEl = anchor?.current;
    if (anchorEl) {
      const r = anchorEl.getBoundingClientRect();
      triggerRef.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, at: Date.now() };
    } else {
      triggerRef.current = readRecentTrigger();
    }
    const el = panelRef.current;
    if (!el) return;
    el.style.transformOrigin = originWithin(el.getBoundingClientRect(), triggerRef.current);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}
