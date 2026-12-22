/**
 * Evening reminder in the user's own calendar (ADR-042 §7 stage 1). Pure: the app stores
 * nothing and sends nothing. The event carries a fixed title and the app address only, never
 * a season name, goal, number or any other user data.
 */
import type { Cycle } from '../types';
import { isSampleCycle } from '../engine/sampleData';
import { cycleEndDateFromStart, resolveCycleLengthDays } from '../config/cycleConfig';

export const REMINDER_TITLE = 'بوشیدو: ثبت امروز';
export const REMINDER_DEFAULT_TIME = '21:30';
export const REMINDER_MAX_SPAN_DAYS = 90;
export const REMINDER_DURATION_MINUTES = 5;
export const REMINDER_ICS_PATH = '/api/calendar/evening.ics';

export interface EveningReminderInput {
  /** HH:MM, 24h. */
  time: string;
  /** YYYY-MM-DD, first and last occurrence (both included). */
  from: string;
  until: string;
  appUrl: string | null;
}

/** Today through the last day of the season that covers today; none otherwise. */
export function reminderRange(
  cycles: readonly Cycle[],
  logicalToday: string
): { from: string; until: string } | null {
  for (const cycle of cycles) {
    if (isSampleCycle(cycle) || cycle.isArchived) continue;
    const end = cycle.endDate || cycleEndDateFromStart(cycle.startDate, resolveCycleLengthDays(cycle));
    if (cycle.startDate <= logicalToday && logicalToday <= end) return { from: logicalToday, until: end };
  }
  return null;
}

/** `YYYYMMDDTHHMMSS` with no zone: a floating local time that follows the user when travelling. */
function localStamp(date: string, time: string): string {
  return `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
}

function utcStamp(instant: Date): string {
  return instant.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** RFC 5545 §3.1: at most 75 octets per line; never split a multi-byte character. */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      parts.push(current);
      current = ' ';
      size = 1;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join('\r\n');
}

export function buildEveningReminderIcs(input: EveningReminderInput & { now: Date }): string {
  const { time, from, until, appUrl, now } = input;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bushido//Evening reminder//FA',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:evening-${localStamp(from, time)}-${until.replace(/-/g, '')}@bushido`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${localStamp(from, time)}`,
    `DURATION:PT${REMINDER_DURATION_MINUTES}M`,
    `RRULE:FREQ=DAILY;UNTIL=${localStamp(until, time)}`,
    `SUMMARY:${escapeText(REMINDER_TITLE)}`,
    ...(appUrl ? [`DESCRIPTION:${escapeText(appUrl)}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(REMINDER_TITLE)}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

function addMinutes(date: string, time: string, minutes: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm + minutes)).toISOString().replace(/[-:]/g, '').slice(0, 15);
}

/**
 * Google Calendar template link. `dates` are wall-clock times in `ctz`; RFC 5545 then wants
 * UNTIL in UTC, so the caller passes the instant of the last occurrence on this device.
 */
export function buildGoogleCalendarUrl(
  input: EveningReminderInput & { timeZone: string | null; untilUtc: Date }
): string {
  const { time, from, appUrl, timeZone, untilUtc } = input;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: REMINDER_TITLE,
    dates: `${localStamp(from, time)}/${addMinutes(from, time, REMINDER_DURATION_MINUTES)}`,
    recur: `RRULE:FREQ=DAILY;UNTIL=${utcStamp(untilUtc)}`,
  });
  if (timeZone) params.set('ctz', timeZone);
  if (appUrl) params.set('details', appUrl);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
