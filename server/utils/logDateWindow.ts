/**
 * Server-side date guards for DailyLog and GoalCheckin writes (docs/current/api.md).
 *
 * Future guard: the client's logical day is the device IANA civil date, moved one day back
 * before the night-owl cutoff (`getLogicalTodayDate`). When the write carries a valid IANA
 * `timeZone`, a date after that zone's civil today is rejected. Without a zone the server still
 * does not know the device, so the fallback bound is the civil date in Pacific/Kiritimati
 * (UTC+14), computed with IANA rules rather than a fixed 24-hour subtraction.
 * Tightening with the client zone keeps an honest Iranian today: Asia/Tehran midnight is
 * accepted, and a later Tehran calendar day is not.
 *
 * Late-log window (ADR-038): a day's facts (pillar ticks, «مأموریت امروز», goal check-ins) can
 * be written for today and the two previous logical days. A write is judged by the logical day
 * the device had when the user made it (`clientLogicalToday`), not by when it reaches the
 * server, so a valid offline tick is never rejected later. Without that field the server
 * cannot see the device's logical today (cutoff, travel lock) and judges leniently: the
 * earliest logical today anywhere on Earth (westernmost zone, latest allowed cutoff).
 */
import {
  civilDateInTimeZone,
  isValidIanaTimeZone,
  MAX_NIGHT_OWL_CUTOFF_HOUR,
} from '../../shared/utils/dateUtils.js';
import { earliestEditableDate, earliestSeasonStartDate } from '../../shared/engine/dayEditWindow.js';

export const EARTH_MAX_TIME_ZONE = 'Pacific/Kiritimati';
export const EARTH_MIN_TIME_ZONE = 'Etc/GMT+12';
export const IRAN_TIME_ZONE = 'Asia/Tehran';

/** @deprecated Use EARTH_MAX_TIME_ZONE. Kept so older tests can still name the +14 bound. */
export const MAX_UTC_OFFSET_HOURS = 14;

export const FUTURE_LOG_DATE_MESSAGE_FA = 'ثبت برای روزی که هنوز نرسیده ممکن نیست.';

export const LATE_LOG_WINDOW_CLOSED = 'LATE_LOG_WINDOW_CLOSED';
export const LATE_LOG_WINDOW_MESSAGE_FA =
  'ثبت این روز بسته شده است؛ پایه‌ها، مأموریت و عادت‌های هدف فقط تا دو روز گذشته ثبت می‌شوند.';

const HOUR_MS = 3_600_000;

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

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The logical today a write is judged at: the device's own (`clientLogicalToday`) when it is a
 * date that has started somewhere on Earth; else the earliest logical today on Earth now.
 */
export function lateWindowLogicalToday(clientLogicalToday: unknown, nowMs: number = Date.now()): string {
  if (
    typeof clientLogicalToday === 'string' &&
    YMD.test(clientLogicalToday) &&
    clientLogicalToday <= latestLoggableDate(nowMs)
  ) {
    return clientLogicalToday;
  }
  return civilDateInTimeZone(
    new Date(nowMs - MAX_NIGHT_OWL_CUTOFF_HOUR * HOUR_MS),
    EARTH_MIN_TIME_ZONE
  );
}

/**
 * The device's logical day when the user made a write, kept on the row's first write
 * (`loggedOnDay`) so analytics can tell an on-time tick that synced late (offline) from a real
 * backfill. Only a date that has started somewhere on Earth; anything else = unknown (null).
 */
export function deviceLoggedOnDay(clientLogicalToday: unknown, nowMs: number = Date.now()): string | null {
  if (typeof clientLogicalToday !== 'string' || !YMD.test(clientLogicalToday)) return null;
  return clientLogicalToday <= latestLoggableDate(nowMs) ? clientLogicalToday : null;
}

/** Oldest date whose facts the server accepts for a write made on `clientLogicalToday`. */
export function earliestLoggableDate(nowMs: number = Date.now(), clientLogicalToday?: unknown): string {
  return earliestEditableDate(lateWindowLogicalToday(clientLogicalToday, nowMs));
}

export function isBeforeLateLogWindow(
  date: string,
  nowMs: number = Date.now(),
  clientLogicalToday?: unknown
): boolean {
  return date < earliestLoggableDate(nowMs, clientLogicalToday);
}

export class LateLogWindowClosedError extends Error {
  readonly code = LATE_LOG_WINDOW_CLOSED;
  readonly messageFa = LATE_LOG_WINDOW_MESSAGE_FA;
  constructor(readonly date: string) {
    super(`Day facts for ${date} are outside the late-log window`);
  }
}

/** Oldest start date the server accepts for a season created on `clientLogicalToday` (ت۶). */
export function earliestSeasonStart(nowMs: number = Date.now(), clientLogicalToday?: unknown): string {
  return earliestSeasonStartDate(lateWindowLogicalToday(clientLogicalToday, nowMs));
}

/** A create that did not say its device day: judged at the most lenient day on each side. */
export const UNKNOWN_DEVICE_DAY = 'unknown';

/** The logical day a new season's latest start is measured from (ADR-043, latestSeasonStartDate). */
export function seasonStartCeilingDay(clientLogicalToday: unknown, nowMs: number = Date.now()): string {
  return deviceLoggedOnDay(clientLogicalToday, nowMs) ?? latestLoggableDate(nowMs);
}
