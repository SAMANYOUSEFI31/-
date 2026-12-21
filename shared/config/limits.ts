/**
 * Soft product limits. `null` = unlimited (enforced only when a number is set).
 * Saman confirmed: no cap on goals/habits without evidence (product-decisions §ت #5).
 *
 * source: working default (prompt §2.2 / D6 adjacent)
 */

export interface ProductLimits {
  /** Max root+child goals per user. null = unlimited. */
  maxGoals: number | null;
  /** Max habits attached to a single goal. null = unlimited. */
  maxHabitsPerGoal: number | null;
  /** Max concurrent active root goals. null = unlimited. */
  maxActiveRootGoals: number | null;
}

export const PRODUCT_LIMITS: ProductLimits = {
  maxGoals: null,
  maxHabitsPerGoal: null,
  maxActiveRootGoals: null,
};

/** Returns true when `count` is within the limit (null limit always passes). */
export function isWithinLimit(limit: number | null | undefined, count: number): boolean {
  if (limit === null || limit === undefined) return true;
  if (!Number.isFinite(limit) || limit < 0) return true;
  return count <= limit;
}

export type LimitKey = keyof ProductLimits;

export interface LimitViolation {
  code: 'LIMIT_EXCEEDED';
  key: LimitKey;
  limit: number;
  count: number;
  messageFa: string;
}

const LIMIT_MESSAGES_FA: Record<LimitKey, string> = {
  maxGoals: 'سقف تعداد هدف‌ها پر شده است.',
  maxHabitsPerGoal: 'سقف عادت‌های این هدف پر شده است.',
  maxActiveRootGoals: 'سقف هدف‌های ریشهٔ فعال پر شده است.',
};

/**
 * Enforcement hook used by Goals API/db layer.
 * Pass an override limits bag in tests (production PRODUCT_LIMITS stays null/unlimited).
 */
export function assertWithinLimit(
  key: LimitKey,
  count: number,
  limits: ProductLimits = PRODUCT_LIMITS
): void {
  const limit = limits[key];
  if (isWithinLimit(limit, count)) return;
  const violation: LimitViolation = {
    code: 'LIMIT_EXCEEDED',
    key,
    limit: limit as number,
    count,
    messageFa: LIMIT_MESSAGES_FA[key],
  };
  const err = new Error(violation.messageFa) as Error & LimitViolation & { status?: number };
  err.code = violation.code;
  err.key = violation.key;
  err.limit = violation.limit;
  err.count = violation.count;
  err.messageFa = violation.messageFa;
  err.status = 403;
  throw err;
}

/** Would adding one more item exceed the limit? (`count` = current size before add). */
export function wouldExceedLimit(
  limit: number | null | undefined,
  currentCount: number
): boolean {
  if (limit === null || limit === undefined) return false;
  if (!Number.isFinite(limit) || limit < 0) return false;
  return currentCount + 1 > limit;
}

/**
 * PRD 3.2: above this many goals running at once, «اهداف» shows a calm, non-blocking note.
 * A note, not a limit: nothing is refused (see `maxActiveRootGoals` for a real cap, unset).
 */
export const GOAL_OVERLOAD_THRESHOLD = 3;
