/**
 * The three months of a season (ADR-046 §1). Every season is SEASON_DAYS long on its own 30-day
 * grid; `endDate` is the last day of the part that is open. Opening the next month only moves
 * `endDate` along this grid. Pure dates: nothing here knows why a month is open.
 */
import type { Cycle } from '../types';
import { addDaysToDate, daysBetween } from '../utils/dateUtils';

export const SEASON_MONTH_DAYS = 30;
export const SEASON_MONTHS = 3;
export const SEASON_DAYS = SEASON_MONTH_DAYS * SEASON_MONTHS;

/** First day of month `n` (1..SEASON_MONTHS). */
export function seasonMonthStart(startDate: string, n: number): string {
  return addDaysToDate(startDate, SEASON_MONTH_DAYS * (n - 1));
}

/** Last day of month `n` (1..SEASON_MONTHS). */
export function seasonMonthEnd(startDate: string, n: number): string {
  return addDaysToDate(startDate, SEASON_MONTH_DAYS * n - 1);
}

/** The month a day falls in, counted from the season's start (1..SEASON_MONTHS). */
export function seasonMonthOf(startDate: string, date: string): number {
  const month = Math.floor(daysBetween(startDate, date) / SEASON_MONTH_DAYS) + 1;
  return Math.min(SEASON_MONTHS, Math.max(1, month));
}

const MONTH_ORDINALS_FA = ['اول', 'دوم', 'سوم'] as const;

/** «ماه اول», «ماه دوم», «ماه سوم». */
export function seasonMonthNameFa(month: number): string {
  return `ماه ${MONTH_ORDINALS_FA[month - 1]}`;
}

/** Months `from`..`to` in one phrase: «ماه دوم», «ماه دوم و سوم». */
export function seasonMonthRangeFa(from: number, to: number): string {
  return `ماه ${MONTH_ORDINALS_FA.slice(from - 1, to).join(' و ')}`;
}

/** A season that can still grow: not one of the old 30-day seasons, and not ended early. */
export function hasSeasonMonths(cycle: Pick<Cycle, 'lengthDays' | 'endedEarlyAt'>): boolean {
  return cycle.lengthDays === SEASON_DAYS && !cycle.endedEarlyAt;
}

/**
 * Last day the season is meant to reach (day 90), also while only its first month is open. «مأموریت
 * این فصل» is planned to here (ADR-046 §6), so it never ends at the moment the user goes on.
 */
export function seasonPlannedEnd(cycle: Pick<Cycle, 'startDate' | 'endDate' | 'lengthDays' | 'endedEarlyAt'>): string {
  if (!hasSeasonMonths(cycle)) return cycle.endDate;
  const full = seasonMonthEnd(cycle.startDate, SEASON_MONTHS);
  return full > cycle.endDate ? full : cycle.endDate;
}
