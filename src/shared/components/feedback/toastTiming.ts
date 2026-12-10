/**
 * Toast timing (product rule, core-rules §4): ≥5s; with Undo ≥10s;
 * paused while hovered / focused / touched / tab hidden.
 */
export const TOAST_MIN_MS = 5_000;
export const TOAST_WITH_ACTION_MIN_MS = 10_000;

export function resolveToastDuration(requested: number | undefined, hasAction: boolean): number {
  const floor = hasAction ? TOAST_WITH_ACTION_MIN_MS : TOAST_MIN_MS;
  return Math.max(requested ?? 0, floor);
}

/** Remaining time after a pause: never negative, never more than the full duration. */
export function remainingAfterPause(remainingMs: number, startedAt: number, now: number): number {
  return Math.max(0, remainingMs - Math.max(0, now - startedAt));
}
