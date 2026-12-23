/**
 * Weekly review and meaning-related tunables (Home loop).
 * source: working default (prompt §3 D6 / Saman confirmed rolling 7-day windows)
 */

export const REVIEW_CONFIG = {
  /** Rolling window length in days from cycle start or last weekly review. */
  weeklyWindowDays: 7,
  /** Snooze duration for «بعداً» on weekly review (hours). */
  weeklySnoozeHours: 24,
  /** Snooze duration for «بعداً» on the season-end card (hours, ADR-046 §5). */
  cycleEndSnoozeHours: 24,
  /** Ceiling of each review text field; never sent in analytics events. */
  noteMaxChars: 280,
  /** Ceiling of the stored season-end note: four fields, each under its question (cycleEndNote.ts). */
  cycleEndNoteMaxChars: 1500,
} as const;

export type ReviewScope = 'weekly' | 'goal_end' | 'cycle_end';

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

export const REVIEW_SCOPES = ['weekly', 'goal_end', 'cycle_end'] as const;
export const REVIEW_DECISIONS = [
  'continue',
  'adjust',
  'later',
  'complete',
  'stop',
  'reset',
] as const;
