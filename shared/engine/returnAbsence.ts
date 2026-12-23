/**
 * Calm return after absence. History stays. Yesterday's status card stays.
 * Cycle-end review is never skipped. Archive is never cleared.
 */
import { logBelongsToCycle } from './cycleDayRange';
import { isSeasonOver, isSeasonSettled } from './cycleEnd';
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

/**
 * Days from the latest real log (or cycle start) to logical today. Days logged after the last open day
 * count too: whoever kept logging while the season waited for its next month was not away.
 */
export function daysSinceLastHomeLog(
  cycle: Cycle | null | undefined,
  logs: DailyLog[],
  logicalToday: string
): number {
  if (!cycle || isSampleCycle(cycle) || logicalToday <= cycle.startDate) return 0;
  const realDates = logs
    .filter((log) => (logBelongsToCycle(log, cycle) || log.date > cycle.endDate) && !isUnloggedDayLog(log) && log.date < logicalToday)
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
    return 'چند روز ثبت نشده. تاریخچه سر جایش است. مرورش می‌ماند.';
  }
  if (band === 'short') {
    return 'چند روز ثبت نشده. تاریخچه پاک نشده. کارت دیروز می‌ماند و امروز از اجرا ادامه پیدا می‌کند.';
  }
  if (band === 'week') {
    return 'چند روز ثبت نشده. تاریخچه پاک نشده. اگر بار امروز سنگین است، تنظیم معنای فصل اختیاری است.';
  }
  return cycleEnded
    ? 'غیبت طولانی بوده. آرشیو و مرور این فصل می‌ماند. فصل تازه گذشته را پاک نمی‌کند.'
    : 'غیبت طولانی بوده. تاریخچه سر جایش است. می‌توانی از امروز ادامه بدهی؛ گذشته پاک نمی‌شود.';
}

/**
 * The line for today's screen. A completed or archived season has no review waiting and no day of
 * its own left, so the gap until the next season is not an absence.
 */
export function seasonReturnNoticeFa(cycle: Cycle, logs: DailyLog[], logicalToday: string): string | null {
  if (isSeasonSettled(cycle, logicalToday)) return null;
  return returnNoticeFa(
    absenceBandFromGapDays(daysSinceLastHomeLog(cycle, logs, logicalToday)),
    isSeasonOver(cycle, logicalToday)
  );
}
