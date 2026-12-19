/**
 * Server-side future-date guard for DailyLog and GoalCheckin writes (docs/current/api.md).
 *
 * The client's logical day is the device IANA civil date, moved one day back before the
 * night-owl cutoff (`getLogicalTodayDate`). When the write carries a valid IANA `timeZone`,
 * a date after that zone's civil today is rejected. Without a zone the server still does not
 * know the device, so the fallback bound is the civil date in Pacific/Kiritimati (UTC+14),
 * computed with IANA rules rather than a fixed 24-hour subtraction.
 *
 * Tightening with the client zone keeps an honest Iranian today: Asia/Tehran midnight is
 * accepted, and a later Tehran calendar day is not.
 */
import {
  civilDateInTimeZone,
  isValidIanaTimeZone,
} from '../../src/shared/utils/dateUtils.js';

export const EARTH_MAX_TIME_ZONE = 'Pacific/Kiritimati';
export const IRAN_TIME_ZONE = 'Asia/Tehran';

/** @deprecated Use EARTH_MAX_TIME_ZONE. Kept so older tests can still name the +14 bound. */
export const MAX_UTC_OFFSET_HOURS = 14;

export const FUTURE_LOG_DATE_MESSAGE_FA = 'ثبت برای روزی که هنوز نرسیده ممکن نیست.';

/** Latest YYYY-MM-DD that is "today" somewhere on Earth at `nowMs`. */
export function latestLoggableDate(nowMs: number = Date.now()): string {
  return civilDateInTimeZone(new Date(nowMs), EARTH_MAX_TIME_ZONE);
}

/** Latest civil YYYY-MM-DD in `timeZone` at `nowMs`. */
export function latestLoggableDateInTimeZone(timeZone: string, nowMs: number = Date.now()): string {
  const zone = isValidIanaTimeZone(timeZone) ? timeZone : EARTH_MAX_TIME_ZONE;
  return civilDateInTimeZone(new Date(nowMs), zone);
}

/** True when `date` (YYYY-MM-DD) has not started yet in the given zone, or anywhere if omitted. */
export function isFutureLogDate(
  date: string,
  nowMs: number = Date.now(),
  timeZone?: string
): boolean {
  if (timeZone && isValidIanaTimeZone(timeZone)) {
    return date > latestLoggableDateInTimeZone(timeZone, nowMs);
  }
  return date > latestLoggableDate(nowMs);
}
