import {
  DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
  getDeviceTimeZone,
  getLogicalTodayDate,
  isValidIanaTimeZone,
} from '../../../shared/utils/dateUtils';

const LOCK_KEY = 'bushido_open_logical_day';

export interface OpenLogicalDayLock {
  timeZone: string;
  logicalToday: string;
}

export interface TimeZoneShift {
  previousTimeZone: string;
  nextTimeZone: string;
  lockedToday: string;
  zoneToday: string;
}

export interface OpenLogicalTodayResult {
  logicalToday: string;
  timeZone: string;
  timezoneShift: TimeZoneShift | null;
}

let memoryLock: OpenLogicalDayLock | null = null;

function readLock(): OpenLogicalDayLock | null {
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(LOCK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<OpenLogicalDayLock>;
        if (
          typeof parsed.logicalToday === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(parsed.logicalToday) &&
          isValidIanaTimeZone(parsed.timeZone)
        ) {
          return { timeZone: parsed.timeZone, logicalToday: parsed.logicalToday };
        }
      }
    } catch {
      // Fall through to the in-memory lock.
    }
  }
  return memoryLock;
}

function writeLock(lock: OpenLogicalDayLock): void {
  memoryLock = lock;
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify(lock));
  } catch {
    // Memory lock still holds for this session.
  }
}

/** Test helper: clear the open-day lock between cases. */
export function resetOpenLogicalDayLock(): void {
  memoryLock = null;
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(LOCK_KEY);
  } catch {
    // Ignore.
  }
}

/**
 * Open logical today. Stored DailyLog.date values stay locked civil dates.
 * A device time-zone change keeps the previously open logical day until the user confirms.
 */
export function resolveOpenLogicalToday(
  cutoffHour = DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
  now: Date = new Date(),
  timeZone: string = getDeviceTimeZone()
): OpenLogicalTodayResult {
  const zone = isValidIanaTimeZone(timeZone) ? timeZone : getDeviceTimeZone();
  const zoneToday = getLogicalTodayDate(cutoffHour, now, zone);
  const stored = readLock();

  if (!stored) {
    writeLock({ timeZone: zone, logicalToday: zoneToday });
    return { logicalToday: zoneToday, timeZone: zone, timezoneShift: null };
  }

  if (stored.timeZone === zone) {
    if (stored.logicalToday !== zoneToday) {
      writeLock({ timeZone: zone, logicalToday: zoneToday });
    }
    return { logicalToday: zoneToday, timeZone: zone, timezoneShift: null };
  }

  if (stored.logicalToday === zoneToday) {
    writeLock({ timeZone: zone, logicalToday: zoneToday });
    return { logicalToday: zoneToday, timeZone: zone, timezoneShift: null };
  }

  return {
    logicalToday: stored.logicalToday,
    timeZone: stored.timeZone,
    timezoneShift: {
      previousTimeZone: stored.timeZone,
      nextTimeZone: zone,
      lockedToday: stored.logicalToday,
      zoneToday,
    },
  };
}

/** Live open logical today after the travel lock. */
export function openLogicalTodayDate(cutoffHour = DEFAULT_NIGHT_OWL_CUTOFF_HOUR, now: Date = new Date()): string {
  return resolveOpenLogicalToday(cutoffHour, now).logicalToday;
}

/** Adopt the new zone's logical today. Does not rewrite any stored civil date. */
export function confirmTimeZoneShift(
  cutoffHour = DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
  now: Date = new Date(),
  timeZone: string = getDeviceTimeZone()
): string {
  const zone = isValidIanaTimeZone(timeZone) ? timeZone : getDeviceTimeZone();
  const zoneToday = getLogicalTodayDate(cutoffHour, now, zone);
  writeLock({ timeZone: zone, logicalToday: zoneToday });
  return zoneToday;
}
