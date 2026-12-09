/**
 * Weekly review and meaning-related tunables (Home loop).
 * source: working default (prompt §3 D6 / Saman confirmed rolling 7-day windows)
 */

export const REVIEW_CONFIG = {
  /** Rolling window length in days from cycle start or last weekly review. */
  weeklyWindowDays: 7,
  /** Snooze duration for «بعداً» on weekly review (hours). */
  weeklySnoozeHours: 24,
  /** Optional note max length; never sent in analytics events. */
  noteMaxChars: 280,
} as const;

export type ReviewScope = 'weekly' | 'goal_end' | 'cycle_end';

/** Decisions stored on completed reviews (later/snooze is not a completed review). */
export type ReviewDecision =
  | 'continue'
  | 'adjust'
  | 'later'
  | 'complete'
  | 'stop'
  | 'reset';

export const REVIEW_SCOPES = ['weekly', 'goal_end', 'cycle_end'] as const;
export const REVIEW_DECISIONS = [
  'continue',
  'adjust',
  'later',
  'complete',
  'stop',
  'reset',
] as const;
