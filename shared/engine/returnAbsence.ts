/**
 * Calm return after absence. History stays. Yesterday's status card stays.
 * Cycle-end review is never skipped. Archive is never cleared.
 */
import { logBelongsToCycle } from './cycleDayRange';
import { isSeasonOver, isSeasonSettled } from './cycleEnd';
import type { Cycle, DailyLog } from '../types';
import { NO_GOAL_FOCUS } from './dayFocus';
import { seasonDays } from './seasonDays';
import { addDaysToDate, daysBetween } from '../utils/dateUtils';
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

const LONE_SLIP_LOOKBACK_DAYS = 3;

/**
 * Yesterday is the only slip of late (ADR-052 §3): it is a day of this season that fell short, and
 * every season day before it (up to three, at least one) was standard. Only then is «one missed day
 * does not undo the habit» true; after an irregular week it would be false comfort.
 */
export function isLoneSlip(cycle: Cycle | null | undefined, logs: DailyLog[], logicalToday: string): boolean {
  if (!cycle || isSampleCycle(cycle)) return false;
  // Whether a day is standard does not depend on its mission, so no goal data is needed.
  const days = seasonDays(cycle, logs, logicalToday, NO_GOAL_FOCUS);
  const at = days.findIndex((d) => d.date === addDaysToDate(logicalToday, -1));
  if (at < 1 || days[at].state === 'standard') return false;
  return days.slice(Math.max(0, at - LONE_SLIP_LOOKBACK_DAYS), at).every((d) => d.state === 'standard');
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
