/**
 * The three months of a season (ADR-046 §1). Every season is SEASON_DAYS long on its own 30-day
 * grid; `endDate` is the last day of the part that is open. Opening the next month only moves
 * `endDate` along this grid. Pure dates: nothing here knows why a month is open.
 */
import type { Cycle } from '../types';
import { addDaysToDate, daysBetween, formatPersianDate } from '../utils/dateUtils';
import { toPersianDigits } from '../utils/numberUtils';
import { isSampleCycle } from './sampleData';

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

/** «ماه اول» … «ماه سوم». */
export function seasonMonthNameFa(month: number): string {
  return `ماه ${['اول', 'دوم', 'سوم'][month - 1] ?? toPersianDigits(month)}`;
}

/**
 * The next month of the grid, when the season can still go on (ADR-047 §2): it is not over itself
 * and no other season took its days. Dates only, so screens can ask it; what opens the month is the
 * offer layer's question, which agrees with this whenever there are months to open.
 */
export function nextSeasonMonth(
  cycle: Cycle,
  cycles: readonly Cycle[],
  today: string
): { month: number; endDate: string } | null {
  if (isSampleCycle(cycle) || !hasSeasonMonths(cycle)) return null;
  const month = seasonMonthOf(cycle.startDate, cycle.endDate) + 1;
  if (month > SEASON_MONTHS || cycle.endDate >= seasonMonthEnd(cycle.startDate, SEASON_MONTHS)) return null;
  const endDate = seasonMonthEnd(cycle.startDate, month);
  if (today > endDate) return null;
  const taken = cycles.some(
    (c) => c.id !== cycle.id && !isSampleCycle(c) && cycle.startDate <= c.endDate && endDate >= c.startDate
  );
  return taken ? null : { month, endDate };
}

/**
 * «روز ۴۲ از ۹۰، ماه دوم (تا ۱۰ بهمن)» (ADR-046 §1). The denominator is the open days; a season
 * month is not a calendar month, so its name never comes without its last day.
 */
export function seasonDayLabelFa(cycle: Pick<Cycle, 'startDate' | 'endDate' | 'lengthDays'>, day: number, openDays: number): string {
  const count = `روز ${toPersianDigits(day)} از ${toPersianDigits(openDays)}`;
  if (cycle.lengthDays !== SEASON_DAYS) return count;
  const month = seasonMonthOf(cycle.startDate, addDaysToDate(cycle.startDate, Math.max(0, day - 1)));
  const monthEnd = seasonMonthEnd(cycle.startDate, month);
  const last = monthEnd < cycle.endDate ? monthEnd : cycle.endDate;
  return `${count}، ${seasonMonthNameFa(month)} (تا ${formatPersianDate(last, { short: true })})`;
}
