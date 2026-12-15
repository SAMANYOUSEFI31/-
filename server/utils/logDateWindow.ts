/**
 * Server-side future-date guard for DailyLog and GoalCheckin writes (docs/current/api.md).
 *
 * The client's logical day is the device's LOCAL calendar date, moved one day back before the
 * night-owl cutoff (`getLogicalTodayDate`). The server does not know the device's time zone, so
 * the latest date any honest client can be on is the UTC date at the earliest time zone on Earth
 * (UTC+14). Anything after that is a future day on every device: rejected with 400.
 *
 * Structural bound, zero false positives (gate 6): an honest write is never refused. The cost is
 * that a client in a western time zone could still write up to ~1 day ahead of its own today;
 * the client itself blocks future days (BattlefieldView `isFuture`, goalsEngine 'future').
 */
export const MAX_UTC_OFFSET_HOURS = 14;

export const FUTURE_LOG_DATE_MESSAGE_FA = 'ثبت برای روزی که هنوز نرسیده ممکن نیست.';

/** Latest YYYY-MM-DD that is "today" somewhere on Earth at `nowMs`. */
export function latestLoggableDate(nowMs: number = Date.now()): string {
  return new Date(nowMs + MAX_UTC_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);
}

/** True when `date` (YYYY-MM-DD) has not started yet in any time zone. */
export function isFutureLogDate(date: string, nowMs: number = Date.now()): boolean {
  return date > latestLoggableDate(nowMs);
}
