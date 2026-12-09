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
