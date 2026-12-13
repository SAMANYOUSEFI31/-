/**
 * Single due-layer queue on the Battlefield (ADR-023 §2).
 * At most one action layer at a time, fixed priority; never on sample data.
 */
import { addDaysToDate } from '../../shared/utils/dateUtils';

/**
 * Step 1 of the queue is about **yesterday** only (macro §3.5, F6): «دیروز: ۳ از ۵» or
 * «دیروز ثبت نشد». Older closed days are not queued (no backlog); they stay reviewable from
 * «سوابق». A user back after a long absence therefore meets the weekly review, not a week-old day.
 */
export function onlyYesterday<T extends { date: string }>(days: T[], logicalToday: string): T[] {
  const yesterday = addDaysToDate(logicalToday, -1);
  return days.filter((d) => d.date === yesterday);
}

export type DueLayer = 'missed_incomplete' | 'missed_unlogged' | 'cycle_end' | 'goal_end' | 'weekly';

export interface DueLayerInput {
  isToday: boolean;
  isSample: boolean;
  hasMissedIncomplete: boolean;
  hasMissedUnlogged: boolean;
  hasWeeklyDue: boolean;
  hasGoalEndDue: boolean;
  /** ADR-025: period over (or ended early) and no cycle-end review yet. */
  hasCycleEndDue?: boolean;
}

export function resolveDueLayer(input: DueLayerInput): DueLayer | null {
  if (!input.isToday || input.isSample) return null;
  if (input.hasMissedIncomplete) return 'missed_incomplete';
  if (input.hasMissedUnlogged) return 'missed_unlogged';
  if (input.hasCycleEndDue) return 'cycle_end';
  if (input.hasGoalEndDue) return 'goal_end';
  if (input.hasWeeklyDue) return 'weekly';
  return null;
}

export function isMissedDayLayer(layer: DueLayer | null): boolean {
  return layer === 'missed_incomplete' || layer === 'missed_unlogged';
}
