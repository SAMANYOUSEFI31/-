import { toPersianDigits } from './numberUtils';

// Persian Solar Hijri (Jalali) & Gregorian Date utilities

/**
 * Formats a Date object to YYYY-MM-DD using its LOCAL calendar parts.
 * Deterministic, no timezone offset skew.
 */
export function formatDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Default logical-day cutoff: the day ends at 03:00 (ADR-038). */
export const DEFAULT_NIGHT_OWL_CUTOFF_HOUR = 3;
/** Latest allowed cutoff hour; 0 = the day ends at midnight (ADR-038). */
export const MAX_NIGHT_OWL_CUTOFF_HOUR = 4;

/**
 * Clamp a night-owl cutoff hour to a valid 0..4 integer; anything else falls back to the default.
 */
export function clampNightOwlCutoffHour(
  hour: unknown,
  fallback = DEFAULT_NIGHT_OWL_CUTOFF_HOUR
): number {
  if (
    typeof hour === 'number' &&
    Number.isInteger(hour) &&
    hour >= 0 &&
    hour <= MAX_NIGHT_OWL_CUTOFF_HOUR
  ) {
    return hour;
  }
  return fallback;
}

/**
 * Resolve the effective night-owl cutoff from profile, then settings.
 * Profile preference wins; settings is the shared fallback; else the default (03:00).
 */
export function resolveNightOwlCutoffHour(
  profile?: { nightOwlCutoffHour?: number } | null,
  settings?: { nightOwlCutoffHour?: number } | null,
  fallback = DEFAULT_NIGHT_OWL_CUTOFF_HOUR
): number {
  const candidate = profile?.nightOwlCutoffHour ?? settings?.nightOwlCutoffHour;
  return clampNightOwlCutoffHour(candidate, fallback);
}

/** Device IANA time zone, or UTC when the runtime cannot resolve one. */
export function getDeviceTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone && isValidIanaTimeZone(zone) ? zone : 'UTC';
  } catch {
    return 'UTC';
  }
}

/** True when `timeZone` is an IANA identifier the runtime can format. */
export function isValidIanaTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || timeZone.length < 1 || timeZone.length > 80) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function zonedDateTimeParts(
  now: Date,
  timeZone: string
): { date: string; hour: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(now);
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
    const year = get('year');
    const month = get('month');
    const day = get('day');
    let hour = Number(get('hour'));
    if (!year || !month || !day || !Number.isFinite(hour)) return null;
    if (hour === 24) hour = 0;
    return { date: `${year}-${month}-${day}`, hour };
  } catch {
    return null;
  }
}

/** Civil YYYY-MM-DD of `now` in an IANA zone. DST follows the zone rules, not a 24-hour offset. */
export function civilDateInTimeZone(now: Date, timeZone: string): string {
  const parts = zonedDateTimeParts(now, timeZone);
  if (parts) return parts.date;
  return formatDateISO(now);
}

/** Hour 0–23 of `now` in an IANA zone. */
export function hourInTimeZone(now: Date, timeZone: string): number {
  const parts = zonedDateTimeParts(now, timeZone);
  if (parts) return parts.hour;
  return now.getHours();
}

/**
 * Returns the logical battle date string (YYYY-MM-DD).
 * For night owls: before cutoffHour (e.g. 03:00), it counts as the previous calendar day.
 * Uses IANA zone rules for the civil date and hour. Pass `now` and `timeZone` in tests.
 */
export function getLogicalTodayDate(
  cutoffHour = DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
  now: Date = new Date(),
  timeZone: string = getDeviceTimeZone()
): string {
  const hour = clampNightOwlCutoffHour(cutoffHour);
  const zone = isValidIanaTimeZone(timeZone) ? timeZone : getDeviceTimeZone();
  const civil = civilDateInTimeZone(now, zone);
  const currentHour = hourInTimeZone(now, zone);
  return currentHour < hour ? addDaysToDate(civil, -1) : civil;
}

/**
 * Adds integer days to a YYYY-MM-DD date string deterministically without Timezone DST or UTC jumps.
 */
export function addDaysToDate(dateStr: string, days: number): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  // Using Local Date at noon (12:00:00) prevents any Daylight Saving Time (DST) or midnight skew
  const date = new Date(y, m - 1, d, 12, 0, 0);
  date.setDate(date.getDate() + days);
  return formatDateISO(date);
}

/**
 * Returns difference in calendar days between two YYYY-MM-DD date strings (dateStr2 - dateStr1).
 */
export function daysBetween(dateStr1: string, dateStr2: string): number {
  if (!dateStr1 || !dateStr2) return 0;
  const [y1, m1, d1] = dateStr1.split('-').map(Number);
  const [y2, m2, d2] = dateStr2.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  const diffTime = t2 - t1;
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

// Convert Gregorian to Persian (Jalali) representation for friendly display
export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let gy2 = (gm > 2) ? (gy + 1) : gy;
  let days = 355666 + (365 * gy) + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd + g_d_m[gm - 1];
  let jy = -1595 + (33 * Math.floor(days / 12053));
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let jm: number;
  let jd: number;
  if (days < 186) {
    jm = 1 + Math.floor(days / 31);
    jd = 1 + (days % 31);
  } else {
    jm = 7 + Math.floor((days - 186) / 30);
    jd = 1 + ((days - 186) % 30);
  }
  return [jy, jm, jd];
}

// Inverse of gregorianToJalali (same 33-year arithmetic, jalaali-js style).
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  jy += 1595;
  let days = -355668 + (365 * jy) + (Math.floor(jy / 33) * 8) + Math.floor(((jy % 33) + 3) / 4) + jd +
    ((jm < 7) ? (jm - 1) * 31 : ((jm - 7) * 30) + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const monthDays = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || (gy % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (gm = 0; gm < 13 && gd > monthDays[gm]; gm++) gd -= monthDays[gm];
  return [gy, gm, gd];
}

/** ISO YYYY-MM-DD → [jy, jm, jd]. */
export function isoToJalali(iso: string): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number);
  return gregorianToJalali(y, m, d);
}

/** [jy, jm, jd] → ISO YYYY-MM-DD. */
export function jalaliToIso(jy: number, jm: number, jd: number): string {
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
  return `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

/** Days in a Jalali month (Esfand is 29 or 30 by the same arithmetic as the converter). */
export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  const nextNowruz = jalaliToIso(jy + 1, 1, 1);
  const esfand1 = jalaliToIso(jy, 12, 1);
  return daysBetween(esfand1, nextNowruz);
}

export const PERSIAN_MONTH_NAMES: readonly string[] = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];

const PERSIAN_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];

const PERSIAN_WEEKDAYS = [
  'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'
];

export function formatPersianDate(dateStr: string, options: { withWeekday?: boolean; short?: boolean } = {}): string {
  if (!dateStr) return '';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [jy, jm, jd] = gregorianToJalali(y, m, d);
    const dateObj = new Date(y, m - 1, d);
    const weekday = PERSIAN_WEEKDAYS[dateObj.getDay()];
    
    const persianDay = toPersianDigits(jd);
    const persianYear = toPersianDigits(jy);

    if (options.short) {
      return `${persianDay} ${PERSIAN_MONTHS[jm - 1]}`;
    }
    
    if (options.withWeekday) {
      return `${weekday}، ${persianDay} ${PERSIAN_MONTHS[jm - 1]} ${persianYear}`;
    }
    return `${persianDay} ${PERSIAN_MONTHS[jm - 1]} ${persianYear}`;
  } catch {
    return toPersianDigits(dateStr);
  }
}

/**
 * Returns exact relative temporal description in Persian
 * Correctly distinguishes between today, tomorrow (+1), 2 days ahead (+2), and future days
 */
export function getRelativeDateLabel(dateStr: string, baseDateStr: string = getLogicalTodayDate()): string {
  const diff = daysBetween(baseDateStr, dateStr);
  if (diff === 0) return 'روز جاری میدان';
  if (diff === 1) return '۱ روز بعد';
  if (diff > 1) return `${toPersianDigits(diff)} روز بعد`;
  return `${toPersianDigits(Math.abs(diff))} روز قبل`;
}
