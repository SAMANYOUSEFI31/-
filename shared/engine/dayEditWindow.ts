import { addDaysToDate } from '../utils/dateUtils';
import { isLiveSeasonRange } from './cycleDayRange';
import { isReservedSampleCycleId } from './sampleData';

/**
 * Late-log window (ADR-038): a day's facts — home pillar ticks, «مأموریت امروز» and goal
 * check-ins — can be logged for today and the two previous logical days (not a rolling 48h);
 * past days in the window are labelled «ثبت با تأخیر». Older days are closed for those facts.
 * A write is judged by the logical day the device had when the user made it, so an offline
 * tick that was valid then is never rejected later (server: logDateWindow.ts). Reflection
 * (day note, optional autopsy) stays open on every past day.
 */
export const LATE_LOG_WINDOW_DAYS = 2;

export const LATE_LOG_LABEL_FA = 'ثبت با تأخیر';

export type DayEditState = 'future' | 'today' | 'late' | 'closed';

/** Oldest date whose facts the user can still log on `logicalToday`. */
export function earliestEditableDate(logicalToday: string): string {
  return addDaysToDate(logicalToday, -LATE_LOG_WINDOW_DAYS);
}

export function dayEditState(date: string, logicalToday: string): DayEditState {
  if (date > logicalToday) return 'future';
  if (date === logicalToday) return 'today';
  return date >= earliestEditableDate(logicalToday) ? 'late' : 'closed';
}

/**
 * Earliest start of a new season (five-wave ت۶): the same floor as the late-log window. A season
 * that started on days whose facts can no longer be logged would carry closed, unloggable days
 * from its first day, so its start is never before `logicalToday − LATE_LOG_WINDOW_DAYS`.
 * Server: `createCycle` (server/db/cycles.ts), judged at the device's own logical today.
 */
export function earliestSeasonStartDate(logicalToday: string): string {
  return earliestEditableDate(logicalToday);
}

export const SEASON_START_TOO_EARLY_FA = 'شروع فصل حداکثر دو روز پیش می‌تواند باشد؛ روزهای قدیمی‌تر دیگر ثبت نمی‌شوند.';

/** How far ahead a new season may be planned: before it starts, or after the running season ends. */
export const SEASON_START_LEAD_DAYS = 30;

/**
 * Latest start of a new season (ADR-041). A season is planned for the near future: at most
 * SEASON_START_LEAD_DAYS after `logicalToday`, or after the end of the season that runs today (so
 * the next season can be chained to it). Seasons that have not started yet do not move the
 * ceiling; otherwise a chain of planned seasons would have no end.
 */
export function latestSeasonStartDate(
  logicalToday: string,
  seasons: ReadonlyArray<{ id: string; startDate: string; endDate: string; isArchived?: boolean | null; endedEarlyAt?: unknown }>
): string {
  const base = seasons
    .filter((c) => !isReservedSampleCycleId(c.id) && isLiveSeasonRange(c) && c.startDate <= logicalToday)
    .reduce((latest, c) => (c.endDate > latest ? c.endDate : latest), logicalToday);
  return addDaysToDate(base, SEASON_START_LEAD_DAYS);
}

export const SEASON_START_TOO_LATE_FA = 'شروع فصل حداکثر ۳۰ روز بعد از امروز یا بعد از پایان فصل جاری می‌تواند باشد.';
