/**
 * Calm return after absence. History stays. Yesterday's status card stays.
 * Cycle-end review is never skipped. Archive is never cleared.
 */
import { logBelongsToCycle } from './cycleDayRange';
import type { Cycle, DailyLog } from '../types';
import { daysBetween } from '../utils/dateUtils';
import { isUnloggedDayLog } from './bushidoCalculations';
import { isSampleCycle } from './sampleData';

export type AbsenceBand = 'none' | 'short' | 'week' | 'month';

export function absenceBandFromGapDays(gapDays: number): AbsenceBand {
  if (gapDays >= 30) return 'month';
  if (gapDays >= 7) return 'week';
  if (gapDays >= 3) return 'short';
  return 'none';
}

/** Days from the latest real log (or cycle start) to logical today. */
export function daysSinceLastHomeLog(
  cycle: Cycle | null | undefined,
  logs: DailyLog[],
  logicalToday: string
): number {
  if (!cycle || isSampleCycle(cycle) || logicalToday <= cycle.startDate) return 0;
  const realDates = logs
    .filter((log) => logBelongsToCycle(log, cycle) && !isUnloggedDayLog(log) && log.date < logicalToday)
    .map((log) => log.date)
    .sort();
  const last = realDates[realDates.length - 1] ?? cycle.startDate;
  if (last >= logicalToday) return 0;
  return Math.max(0, daysBetween(last, logicalToday));
}

export function returnNoticeFa(band: AbsenceBand, cycleEnded: boolean): string | null {
  // Nobody was away: an ended season is already said by its due card, once.
  if (band === 'none') return null;
  if (cycleEnded && band !== 'month') {
    return 'چند روز ثبت نشده. تاریخچه سر جایش است. مرور پایان فصل می‌ماند.';
  }
  if (band === 'short') {
    return 'چند روز ثبت نشده. تاریخچه پاک نشده. کارت دیروز می‌ماند و امروز از اجرا ادامه پیدا می‌کند.';
  }
  if (band === 'week') {
    return 'چند روز ثبت نشده. تاریخچه پاک نشده. اگر بار امروز سنگین است، تنظیم معنای فصل اختیاری است.';
  }
  return cycleEnded
    ? 'غیبت طولانی بوده. آرشیو می‌ماند و مرور پایان فصل حذف نمی‌شود. فصل تازه گذشته را پاک نمی‌کند.'
    : 'غیبت طولانی بوده. تاریخچه سر جایش است. می‌توانی از امروز ادامه بدهی؛ گذشته پاک نمی‌شود.';
}

/**
 * The line for today's screen. An archived season has no review waiting and no day to log, so the
 * gap until the next season (a paused pass included) is not an absence and gets no line.
 */
export function seasonReturnNoticeFa(cycle: Cycle, logs: DailyLog[], logicalToday: string): string | null {
  if (cycle.isArchived) return null;
  return returnNoticeFa(
    absenceBandFromGapDays(daysSinceLastHomeLog(cycle, logs, logicalToday)),
    Boolean(cycle.endedEarlyAt) || logicalToday > cycle.endDate
  );
}
