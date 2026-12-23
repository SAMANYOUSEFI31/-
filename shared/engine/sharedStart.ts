/**
 * The start link «/?start=YYYY-MM-DD» (ADR-052 §۷): people who follow one page start their season on
 * the same day. A link carries a date and nothing else, so nobody can put words in the form under
 * the product's name. The server has no new rule; it judges the date like any other (ADR-044).
 */
import type { Cycle } from '../types';
import { addDaysToDate } from '../utils/dateUtils';
import { defaultCycleStartDate, findOverlappingCycle } from './cycleValidation';
import { isSeasonOver } from './cycleEnd';
import { earliestSeasonStartDate, latestSeasonStartDate } from './dayEditWindow';
import { isSampleCycle } from './sampleData';
import { SEASON_MONTH_DAYS } from './seasonMonths';

export const SHARED_START_PARAM = 'start';
export const SHARED_START_PAST_FA = 'آن شروع گذشته؛ فصل تو از امروز شروع می‌شود.';

/** The date of a link's query, or null: exactly one «start», and a day that exists. */
export function parseSharedStart(search: string): string | null {
  const values = new URLSearchParams(search).getAll(SHARED_START_PARAM);
  const [date] = values;
  if (values.length !== 1 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return addDaysToDate(date, 0) === date ? date : null;
}

/** A season that runs or is planned: the link then does nothing, and that season opens as usual. */
export function hasOwnSeason(cycles: readonly Cycle[], logicalToday: string): boolean {
  return cycles.some((c) => !isSampleCycle(c) && !isSeasonOver(c, logicalToday));
}

/**
 * What the season form does with a link's date: that date, or today with a line saying the shared
 * start passed; null when the link changes nothing.
 */
export function judgeSharedStart(
  date: string | null,
  logicalToday: string,
  cycles: Cycle[]
): { startDate: string; passed: boolean } | null {
  if (!date || hasOwnSeason(cycles, logicalToday)) return null;
  if (date < earliestSeasonStartDate(logicalToday)) {
    const fallback = defaultCycleStartDate(cycles, logicalToday, SEASON_MONTH_DAYS);
    // «از امروز» is said only when the form really starts today.
    return fallback === logicalToday ? { startDate: fallback, passed: true } : null;
  }
  if (date > latestSeasonStartDate(logicalToday, cycles)) return null;
  return findOverlappingCycle(date, addDaysToDate(date, SEASON_MONTH_DAYS - 1), cycles) ? null : { startDate: date, passed: false };
}
