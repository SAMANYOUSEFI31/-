/**
 * Trigger origin (ADR-030 §5): an overlay grows out of the control that opened it and
 * returns into it on close, instead of appearing from nowhere in the middle of the screen.
 *
 * A capture-phase listener remembers the last pressed control (pointer or keyboard).
 * Overlays read it once when they open and turn it into a transform-origin relative to
 * their own panel. If nothing was pressed recently (opened by code, deep link), the
 * overlay falls back to its own centre.
 */

export interface TriggerPoint {
  x: number;
  y: number;
  at: number;
}

/** A press older than this did not open the overlay. */
export const TRIGGER_MAX_AGE_MS = 1200;

let lastTrigger: TriggerPoint | null = null;
let installed = false;

function centreOf(el: Element | null): { x: number; y: number } | null {
  if (!el || typeof (el as HTMLElement).getBoundingClientRect !== 'function') return null;
  const r = (el as HTMLElement).getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function pressable(target: EventTarget | null): Element | null {
  if (!target || !(target as Element).closest) return null;
  return (target as Element).closest('button, a, [role="button"], [role="tab"], [data-overlay-trigger]');
}

export function installTriggerOriginTracking(doc: Document | undefined = typeof document !== 'undefined' ? document : undefined): void {
  if (installed || !doc) return;
  installed = true;
  doc.addEventListener(
    'pointerdown',
    (e) => {
      const c = centreOf(pressable(e.target));
      lastTrigger = c ? { ...c, at: Date.now() } : { x: e.clientX, y: e.clientY, at: Date.now() };
    },
    true
  );
  doc.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const c = centreOf(pressable(e.target));
      if (c) lastTrigger = { ...c, at: Date.now() };
    },
    true
  );
}

export function recordTriggerPoint(point: TriggerPoint | null): void {
  lastTrigger = point;
}

export function readRecentTrigger(now = Date.now(), maxAgeMs = TRIGGER_MAX_AGE_MS): TriggerPoint | null {
  if (!lastTrigger) return null;
  return now - lastTrigger.at <= maxAgeMs ? lastTrigger : null;
}

/**
 * transform-origin for a panel whose final box is `panel`, so scaling starts at the
 * trigger. Clamped to the panel box: an origin far outside makes the motion swing.
 */
export function originWithin(
  panel: { left: number; top: number; width: number; height: number },
  trigger: { x: number; y: number } | null
): string {
  if (!trigger || panel.width <= 0 || panel.height <= 0) return '50% 50%';
  const x = Math.min(Math.max(trigger.x - panel.left, 0), panel.width);
  const y = Math.min(Math.max(trigger.y - panel.top, 0), panel.height);
  return `${Math.round(x)}px ${Math.round(y)}px`;
}
