/**
 * Season end without a lost day (ADR-042 §3): the past days of a season that can still be logged
 * and are not settled. Saving the season-end review archives the season and closes them, so the
 * due card and the review name them first. Day states come from `seasonDays` (One Base) and the
 * window from `dayEditWindow`.
 */
import type { Cycle, DailyLog } from '../types';
import { earliestEditableDate } from './dayEditWindow';
import { NO_GOAL_FOCUS } from './dayFocus';
import { isSampleCycle } from './sampleData';
import { seasonDays } from './seasonDays';

export interface OpenSeasonDay {
  date: string;
  state: 'unlogged' | 'incomplete';
}

/** Newest first. Today is never here (it has its own screen); a reviewed day is settled. */
export function openSeasonDays(cycle: Cycle, logs: DailyLog[], logicalToday: string): OpenSeasonDay[] {
  if (cycle.isArchived || isSampleCycle(cycle)) return [];
  const floor = earliestEditableDate(logicalToday);
  // Goal focus only splits standard from mastery; neither is open, so no focus is needed.
  return seasonDays(cycle, logs, logicalToday, NO_GOAL_FOCUS)
    .filter((d) => d.date >= floor && d.date < logicalToday)
    .flatMap(({ date, state }) => (state === 'unlogged' || state === 'incomplete' ? [{ date, state }] : []))
    .reverse();
}
