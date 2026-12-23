/**
 * When a season is reviewed (ADR-046 §2): twelve stations on the season's own month grid. Each month
 * has three weeks and then its month review, which covers the days left over; the last day of the
 * season has the season-end review instead.
 *
 *   7 · 14 · 21 · [30]   37 · 44 · 51 · [60]   67 · 74 · 81 · [90 season end]
 *
 * A station is due from the day after its last day, and only the latest finished one can be due.
 */

import { addDaysToDate, daysBetween } from '../utils/dateUtils';
import { REVIEW_CONFIG } from '../config/reviewConfig';
import { resolveCycleLengthDays, cycleEndDateFromStart } from '../config/cycleConfig';
import type { Cycle, Review } from '../types';
import { findCycleEndReview, isSeasonOver } from './cycleEnd';
import { isSampleCycle } from './sampleData';
import {
  hasSeasonMonths,
  nextSeasonMonth,
  SEASON_MONTHS,
  seasonMonthEnd,
  seasonMonthOf,
  seasonMonthStart,
} from './seasonMonths';

type SeasonRange = Pick<Cycle, 'startDate' | 'endDate' | 'lengthDays'> & Partial<Pick<Cycle, 'endedEarlyAt'>>;

export interface SeasonStation {
  kind: 'weekly' | 'monthly' | 'cycle_end';
  /** Season month (1..3) the station belongs to. */
  month: number;
  periodStart: string;
  periodEnd: string;
}

export type WeeklyReviewWindow = SeasonStation & { kind: 'weekly' };
export type MonthStation = SeasonStation & { kind: 'monthly' };

function cycleEndOf(cycle: SeasonRange): string {
  return cycle.endDate || cycleEndDateFromStart(cycle.startDate, resolveCycleLengthDays(cycle));
}

/**
 * The stations of the open part. The last open day is a month review while the season can grow, and
 * the season end once it cannot (day 90, an early end, an old 30-day season).
 */
export function seasonStations(cycle: SeasonRange): SeasonStation[] {
  const end = cycleEndOf(cycle);
  const grows = hasSeasonMonths({ lengthDays: resolveCycleLengthDays(cycle), endedEarlyAt: cycle.endedEarlyAt });
  const week = REVIEW_CONFIG.weeklyWindowDays;
  const stations: SeasonStation[] = [];
  for (let month = 1; month <= SEASON_MONTHS; month++) {
    const start = seasonMonthStart(cycle.startDate, month);
    if (start > end) break;
    const monthEnd = seasonMonthEnd(cycle.startDate, month);
    const last = monthEnd < end ? monthEnd : end;
    for (let i = 0; i < REVIEW_CONFIG.weeklyReviewsPerMonth; i++) {
      const periodStart = addDaysToDate(start, week * i);
      const periodEnd = addDaysToDate(periodStart, week - 1);
      if (periodEnd >= last) break;
      stations.push({ kind: 'weekly', month, periodStart, periodEnd });
    }
    if (last === end && (month === SEASON_MONTHS || !grows)) {
      stations.push({ kind: 'cycle_end', month, periodStart: cycle.startDate, periodEnd: end });
    } else {
      stations.push({ kind: 'monthly', month, periodStart: start, periodEnd: last });
    }
  }
  return stations;
}

/** The latest station whose last day has passed (macro §3.5: no backlog). */
function latestFinishedStation(cycle: SeasonRange, logicalToday: string): SeasonStation | null {
  return seasonStations(cycle).filter((s) => logicalToday > s.periodEnd).at(-1) ?? null;
}

type ReviewRow = Pick<Review, 'scope' | 'cycleId' | 'periodStart' | 'periodEnd' | 'decision'>;

export function findDueWeeklyWindow(
  cycle: Pick<Cycle, 'id' | 'startDate' | 'endDate' | 'lengthDays' | 'endedEarlyAt'>,
  reviews: ReviewRow[],
  logicalToday: string,
  snoozedUntilIso?: string | null
): WeeklyReviewWindow | null {
  if (!cycle?.startDate) return null;
  // Past the last open day the month or season review covers everything (ADR-046 §2, §4).
  if (isSeasonOver({ ...cycle, endDate: cycleEndOf(cycle) }, logicalToday)) return null;

  if (snoozedUntilIso) {
    const snoozeMs = Date.parse(snoozedUntilIso);
    if (Number.isFinite(snoozeMs) && Date.now() < snoozeMs) {
      return null;
    }
  }

  const latest = latestFinishedStation(cycle, logicalToday);
  if (latest?.kind !== 'weekly') return null;
  const done = reviews.some(
    (r) =>
      r.scope === 'weekly' &&
      r.cycleId === cycle.id &&
      r.decision !== 'later' &&
      r.periodStart === latest.periodStart &&
      r.periodEnd === latest.periodEnd
  );
  return done ? null : (latest as WeeklyReviewWindow);
}

export interface MonthReviewTarget {
  station: MonthStation;
  /** The month was the last open one: the season goes on only by opening the next. */
  atOpenEnd: boolean;
}

/**
 * The month a month review would be about today, reviewed or not. Null while a week is the latest
 * station, and once the season is really over (its end review takes over).
 */
export function monthReviewTarget(
  cycle: Cycle,
  cycles: readonly Cycle[],
  logicalToday: string
): MonthReviewTarget | null {
  if (isSampleCycle(cycle)) return null;
  const atOpenEnd = isSeasonOver(cycle, logicalToday);
  if (atOpenEnd && !nextSeasonMonth(cycle, cycles, logicalToday)) return null;
  const latest = latestFinishedStation(cycle, logicalToday);
  return latest?.kind === 'monthly' ? { station: latest as MonthStation, atOpenEnd } : null;
}

/** A month is reviewed once, by its own review or by a season-end review that covered all of it. */
export function isMonthReviewed(cycleId: string, station: MonthStation, reviews: ReviewRow[]): boolean {
  return reviews.some(
    (r) =>
      r.cycleId === cycleId &&
      r.decision !== 'later' &&
      ((r.scope === 'monthly' && r.periodStart === station.periodStart) ||
        (r.scope === 'cycle_end' && r.periodEnd >= station.periodEnd))
  );
}

/**
 * The month review waiting for an answer. At the open end it waits until the season goes on or is
 * closed, whatever was answered before: the season has no other way forward.
 */
export function findDueMonthReview(
  cycle: Cycle,
  cycles: readonly Cycle[],
  reviews: Review[],
  logicalToday: string
): MonthReviewTarget | null {
  if (cycle.isArchived) return null;
  const target = monthReviewTarget(cycle, cycles, logicalToday);
  if (!target) return null;
  const answered = target.atOpenEnd
    ? Boolean(findCycleEndReview(cycle, reviews))
    : isMonthReviewed(cycle.id, target.station, reviews);
  return answered ? null : target;
}

/** What the user wrote in the review of the month before the one `date` falls in. */
export function previousMonthNote(cycle: Pick<Cycle, 'id' | 'startDate'>, date: string, reviews: Review[]): string | null {
  const month = seasonMonthOf(cycle.startDate, date) - 1;
  if (month < 1) return null;
  const periodStart = seasonMonthStart(cycle.startDate, month);
  const review = reviews.find((r) => r.scope === 'monthly' && r.cycleId === cycle.id && r.periodStart === periodStart);
  return review?.note?.trim() || null;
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
