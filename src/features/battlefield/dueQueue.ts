/**
 * Single due-layer queue on the Battlefield (ADR-023 §2, owner ذ۳).
 * At most one action layer at a time, never on sample data.
 * Order (ADR-046 §5): yesterday (incomplete, then unlogged) → season end, or the end of its last
 * open month → goal end → month review → weekly.
 * Yesterday leads even on the day after the season: its last day is settled first, then summed up.
 */
import { addDaysToDate } from '../../../shared/utils/dateUtils';

/**
 * Step 1 of the queue is about **yesterday** only (macro §3.5, F6): «دیروز: ۳ از ۵» or
 * «دیروز ثبت نشد». Older closed days are not queued (no backlog); they stay reviewable from
 * «سوابق». A user back after a long absence therefore meets the weekly review, not a week-old day.
 */
export function onlyYesterday<T extends { date: string }>(days: T[], logicalToday: string): T[] {
  const yesterday = addDaysToDate(logicalToday, -1);
  return days.filter((d) => d.date === yesterday);
}

export type DueLayer = 'missed_incomplete' | 'missed_unlogged' | 'cycle_end' | 'goal_end' | 'monthly' | 'weekly';

export interface DueLayerInput {
  isToday: boolean;
  isSample: boolean;
  hasMissedIncomplete: boolean;
  hasMissedUnlogged: boolean;
  hasWeeklyDue: boolean;
  /** A month ended and the season already goes on. */
  hasMonthDue?: boolean;
  hasGoalEndDue: boolean;
  /** ADR-025: period over (or ended early), no cycle-end review yet, and not snoozed («بعداً»). */
  hasCycleEndDue?: boolean;
}

export function resolveDueLayer(input: DueLayerInput): DueLayer | null {
  if (!input.isToday || input.isSample) return null;
  if (input.hasMissedIncomplete) return 'missed_incomplete';
  if (input.hasMissedUnlogged) return 'missed_unlogged';
  if (input.hasCycleEndDue) return 'cycle_end';
  if (input.hasGoalEndDue) return 'goal_end';
  if (input.hasMonthDue) return 'monthly';
  if (input.hasWeeklyDue) return 'weekly';
  return null;
}

export function isMissedDayLayer(layer: DueLayer | null): boolean {
  return layer === 'missed_incomplete' || layer === 'missed_unlogged';
}

// ---------------------------------------------------------------------------
// Goal-end «بعداً» (docs/reference/09 D3): a 24-hour snooze per goal, like the weekly review.
// The old key `bushido_goal_end_snooze_ids` stored ids forever; it is no longer read.
// ---------------------------------------------------------------------------

export const GOAL_END_SNOOZE_KEY = 'bushido_goal_end_snooze_until';
export const GOAL_END_SNOOZE_HOURS = 24;

/** goalId → ISO time until which the goal-end review stays hidden. */
export type GoalEndSnoozes = Record<string, string>;

export function parseGoalEndSnoozes(raw: string | null | undefined): GoalEndSnoozes {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: GoalEndSnoozes = {};
    for (const [id, until] of Object.entries(parsed)) {
      if (typeof until === 'string' && Number.isFinite(Date.parse(until))) out[id] = until;
    }
    return out;
  } catch {
    return {};
  }
}

export function isGoalEndSnoozed(snoozes: GoalEndSnoozes, goalId: string, nowMs: number): boolean {
  const until = snoozes[goalId];
  return Boolean(until) && nowMs < Date.parse(until);
}

/** Adds a snooze for `goalId` and drops expired entries. */
export function snoozeGoalEnd(snoozes: GoalEndSnoozes, goalId: string, nowMs: number): GoalEndSnoozes {
  const next: GoalEndSnoozes = {};
  for (const [id, until] of Object.entries(snoozes)) {
    if (nowMs < Date.parse(until)) next[id] = until;
  }
  next[goalId] = new Date(nowMs + GOAL_END_SNOOZE_HOURS * 3600 * 1000).toISOString();
  return next;
}
