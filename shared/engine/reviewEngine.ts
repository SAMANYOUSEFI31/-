/**
 * Pure review helpers for Home weekly review (S2).
 * Rolling 7-day windows from cycle start — not Persian week-aligned.
 * source: decided (Saman #6 / prompt §5.3)
 */

import { addDaysToDate, daysBetween } from '../utils/dateUtils';
import { REVIEW_CONFIG } from '../config/reviewConfig';
import { resolveCycleLengthDays, cycleEndDateFromStart } from '../config/cycleConfig';
import type { Cycle, Review } from '../types';
import { isSeasonOver } from './cycleEnd';

export interface WeeklyReviewWindow {
  periodStart: string;
  periodEnd: string;
  windowIndex: number;
}

function cycleEndOf(cycle: Pick<Cycle, 'startDate' | 'endDate' | 'lengthDays'>): string {
  return cycle.endDate || cycleEndDateFromStart(cycle.startDate, resolveCycleLengthDays(cycle));
}

/**
 * Windows are [start + 7k, start + 7k + 6] capped to cycle end.
 * A window becomes due when logicalToday > periodEnd (full 7 days of cycle data
 * accumulated since cycle start or since the previous window).
 */
export function listWeeklyWindowsForCycle(
  cycle: Pick<Cycle, 'startDate' | 'endDate' | 'lengthDays'>,
  windowDays: number = REVIEW_CONFIG.weeklyWindowDays
): WeeklyReviewWindow[] {
  const cycleEnd = cycleEndOf(cycle);
  const windows: WeeklyReviewWindow[] = [];
  let index = 0;
  let cursor = cycle.startDate;

  while (cursor <= cycleEnd) {
    const periodStart = cursor;
    let periodEnd = addDaysToDate(periodStart, windowDays - 1);
    if (periodEnd > cycleEnd) periodEnd = cycleEnd;
    windows.push({ periodStart, periodEnd, windowIndex: index });
    if (periodEnd >= cycleEnd) break;
    cursor = addDaysToDate(periodEnd, 1);
    index += 1;
  }

  return windows;
}

export function findDueWeeklyWindow(
  cycle: Pick<Cycle, 'id' | 'startDate' | 'endDate' | 'lengthDays' | 'endedEarlyAt'>,
  reviews: Pick<Review, 'scope' | 'cycleId' | 'periodStart' | 'periodEnd' | 'decision'>[],
  logicalToday: string,
  snoozedUntilIso?: string | null
): WeeklyReviewWindow | null {
  if (!cycle?.startDate) return null;
  // Once the season is over its own end review covers every day of it, the short last window
  // (day 85–90, 29–30) included; no weekly card may follow it (ADR-046 §2, §4).
  if (isSeasonOver({ ...cycle, endDate: cycleEndOf(cycle) }, logicalToday)) return null;
  if (logicalToday < cycle.startDate) return null;

  if (snoozedUntilIso) {
    const snoozeMs = Date.parse(snoozedUntilIso);
    if (Number.isFinite(snoozeMs) && Date.now() < snoozeMs) {
      return null;
    }
  }

  const windows = listWeeklyWindowsForCycle(cycle);
  const completed = new Set(
    reviews
      .filter(
        (r) =>
          r.scope === 'weekly' &&
          r.cycleId === cycle.id &&
          r.decision !== 'later'
      )
      .map((r) => `${r.periodStart}|${r.periodEnd}`)
  );

  // Only the most recent finished window can be due (macro §3.5: no backlog). A user back after
  // weeks away reviews the last week, not the oldest one; older unreviewed weeks are not queued.
  let latest: WeeklyReviewWindow | null = null;
  for (const window of windows) {
    // Due only after the window's last day has passed (full window of data).
    if (logicalToday > window.periodEnd) latest = window;
  }
  if (!latest) return null;
  return completed.has(`${latest.periodStart}|${latest.periodEnd}`) ? null : latest;
}

export function weeklyReviewDue(
  cycle: Pick<Cycle, 'id' | 'startDate' | 'endDate' | 'lengthDays' | 'endedEarlyAt'>,
  reviews: Pick<Review, 'scope' | 'cycleId' | 'periodStart' | 'periodEnd' | 'decision'>[],
  logicalToday: string,
  snoozedUntilIso?: string | null
): boolean {
  return findDueWeeklyWindow(cycle, reviews, logicalToday, snoozedUntilIso) !== null;
}

/** Days elapsed in cycle inclusive of today, for analytics props only. */
export function cycleElapsedInclusive(
  cycleStart: string,
  logicalToday: string
): number {
  if (logicalToday < cycleStart) return 0;
  return daysBetween(cycleStart, logicalToday) + 1;
}
