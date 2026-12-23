/**
 * Weekly review and meaning-related tunables (Home loop).
 * The rhythm itself (which day has which review) is reviewEngine.ts (ADR-046 §2).
 */

export const REVIEW_CONFIG = {
  /** Days of one weekly review. */
  weeklyWindowDays: 7,
  /** Weekly reviews in a season month; the month review covers the rest of its 30 days. */
  weeklyReviewsPerMonth: 3,
  /** Snooze duration for «بعداً» on weekly review (hours). */
  weeklySnoozeHours: 24,
  /** Snooze duration for «بعداً» on the month and season-end cards (hours, ADR-046 §5). */
  cycleEndSnoozeHours: 24,
  /** Ceiling of each review text field; never sent in analytics events. */
  noteMaxChars: 280,
  /** Ceiling of the stored season-end note: four fields, each under its question (cycleEndNote.ts). */
  cycleEndNoteMaxChars: 1500,
} as const;

export type ReviewScope = (typeof REVIEW_SCOPES)[number];

/** Ceiling of the stored note per scope (server schema). */
export function reviewNoteCeiling(scope: ReviewScope): number {
  return scope === 'cycle_end' ? REVIEW_CONFIG.cycleEndNoteMaxChars : REVIEW_CONFIG.noteMaxChars;
}

/** Length as stored: the edges are trimmed on save, so they never count against the user. */
export function reviewNoteLength(text: string): number {
  return text.trim().length;
}

/** Over-long text is shown and counted, never cut (ADR-042 §4). */
export function isReviewNoteTooLong(text: string): boolean {
  return reviewNoteLength(text) > REVIEW_CONFIG.noteMaxChars;
}

/** Decisions stored on completed reviews (later/snooze is not a completed review). */
export type ReviewDecision =
  | 'continue'
  | 'adjust'
  | 'later'
  | 'complete'
  | 'stop'
  | 'reset';

export const REVIEW_SCOPES = ['weekly', 'monthly', 'goal_end', 'cycle_end'] as const;
export const REVIEW_DECISIONS = [
  'continue',
  'adjust',
  'later',
  'complete',
  'stop',
  'reset',
] as const;
