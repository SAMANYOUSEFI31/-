/**
 * Cycle end (ADR-025) and early end (ADR-023 §4) — one base for client and server.
 *
 * Rules:
 * - The cycle-end review opens only when the period is over (logicalToday > endDate)
 *   or the user confirmed an early end. Never mid-cycle, never on sample or archived cycles.
 * - Early end: today becomes the last day (today's logs stay inside the range; the user
 *   closes knowingly). The planned end is kept so «بازگشت به فصل» can restore it.
 * - Completed ≠ archived (ADR-046 §4): saving the review completes the season (`reportRead`) and
 *   locks nothing. `isArchived` is a manual choice that only puts a finished season aside in lists.
 * - «بازگشت به فصل» undoes an early end, while the planned range is not over and still free.
 */
import type { Cycle, DailyLog, Review } from '../types';
import { addDaysToDate } from '../utils/dateUtils';
import { computeDailyProperties, isUnloggedDayLog } from './bushidoCalculations';
import type { GoalFocusLookup } from './dayFocus';
import { isSampleCycle } from './sampleData';
import { isVirtualIncompletePlaceholder } from './incompleteAutopsy';
import { isCapacityDropReason } from './capacityDrop';
import { findOverlappingCycle } from './cycleValidation';
import { compareCycleLogs, logBelongsToCycle } from './cycleDayRange';

type CycleRange = Pick<Cycle, 'startDate' | 'endDate'> & { plannedEndDate?: string | null };

export function isCyclePeriodOver(cycle: Pick<Cycle, 'endDate'>, logicalToday: string): boolean {
  return logicalToday > cycle.endDate;
}

/** The season's days are behind us: its last day passed, or the user ended it early. */
export function isSeasonOver(cycle: Pick<Cycle, 'endDate' | 'endedEarlyAt'>, logicalToday: string): boolean {
  return isCyclePeriodOver(cycle, logicalToday) || Boolean(cycle.endedEarlyAt);
}

/** Over, and nothing is waiting on it: the season-end review is saved, or the user archived it. */
export function isSeasonSettled(
  cycle: Pick<Cycle, 'endDate' | 'endedEarlyAt' | 'reportRead' | 'isArchived'>,
  logicalToday: string
): boolean {
  return isSeasonOver(cycle, logicalToday) && Boolean(cycle.reportRead || cycle.isArchived);
}

export function canEndCycleEarly(cycle: Cycle, logicalToday: string): boolean {
  if (isSampleCycle(cycle) || cycle.isArchived || cycle.endedEarlyAt) return false;
  return cycle.startDate <= logicalToday && logicalToday <= cycle.endDate;
}

/** Pure: returns the ended cycle; the input is untouched (cancel changes nothing). */
export function applyEarlyEnd(cycle: Cycle, logicalToday: string, nowIso: string): Cycle {
  const plannedEndDate = cycle.plannedEndDate || cycle.endDate;
  const endDate = logicalToday < cycle.endDate ? logicalToday : cycle.endDate;
  return { ...cycle, endDate, plannedEndDate, endedEarlyAt: nowIso };
}

export function isCycleEndReviewAvailable(cycle: Cycle | null | undefined, logicalToday: string): boolean {
  if (!cycle || isSampleCycle(cycle) || cycle.isArchived) return false;
  return isSeasonOver(cycle, logicalToday);
}

/** The cycle-end review that covers the cycle's current end date (latest wins). */
export function findCycleEndReview(cycle: Pick<Cycle, 'id' | 'endDate'>, reviews: Review[]): Review | undefined {
  return reviews
    .filter((r) => r.scope === 'cycle_end' && r.cycleId === cycle.id && r.periodEnd >= cycle.endDate)
    .sort((a, b) => (b.createdAt || b.id).localeCompare(a.createdAt || a.id))[0];
}

export function isCycleEndReviewDue(cycle: Cycle | null | undefined, reviews: Review[], logicalToday: string): boolean {
  if (!cycle || !isCycleEndReviewAvailable(cycle, logicalToday)) return false;
  return !findCycleEndReview(cycle, reviews);
}

export interface CycleEndSummary {
  /** Days from start to the last day of the cycle (or today, if earlier). */
  totalDays: number;
  /** All four pillars done. */
  standard: number;
  /** Subset of `standard` whose «مأموریت امروز» was done («روز پیشرو»). */
  mastery: number;
  /** Logged but not all four pillars. */
  incomplete: number;
  /** Subset of `incomplete` with an autopsy. */
  reviewed: number;
  /** Subset of `reviewed` whose reason is «افت ظرفیت» (ADR-042 §2). */
  capacityDrop: number;
  /** No real log row. */
  unlogged: number;
  loggedDays: number;
}

export function summarizeCycleEnd(
  cycle: Cycle,
  logs: DailyLog[],
  logicalToday: string,
  goalFocus: GoalFocusLookup
): CycleEndSummary {
  const last = logicalToday < cycle.endDate ? logicalToday : cycle.endDate;
  const byDate = new Map<string, DailyLog>();
  // A day counts for the season whose range covers it, its own row first (ADR-039 §7), the same
  // rule as the cycle metrics and the «مسیر» day map (seasonDays.ts).
  const range = { id: cycle.id, startDate: cycle.startDate, endDate: cycle.endDate };
  for (const log of logs.filter((l) => logBelongsToCycle(l, range)).sort(compareCycleLogs(cycle.id))) {
    if (isVirtualIncompletePlaceholder(log)) continue;
    if (!byDate.has(log.date)) byDate.set(log.date, log);
  }
  const s: CycleEndSummary = { totalDays: 0, standard: 0, mastery: 0, incomplete: 0, reviewed: 0, capacityDrop: 0, unlogged: 0, loggedDays: 0 };
  for (let d = cycle.startDate; d <= last; d = addDaysToDate(d, 1)) {
    s.totalDays += 1;
    const log = byDate.get(d);
    if (!log || isUnloggedDayLog(log)) {
      s.unlogged += 1;
      continue;
    }
    const c = computeDailyProperties(log, logicalToday, goalFocus(d));
    s.loggedDays += 1;
    if (c.isStandard) {
      s.standard += 1;
      if (c.isMastery) s.mastery += 1;
    } else {
      s.incomplete += 1;
      if (c.statusType === 'reviewed') {
        s.reviewed += 1;
        if (isCapacityDropReason(log.failureReason)) s.capacityDrop += 1;
      }
    }
  }
  return s;
}

export type ReturnToSeasonResult = { ok: true; next: Cycle } | { ok: false; conflict: Cycle };

/**
 * «بازگشت به فصل»: undoes an early end. Null when there is nothing to return to (not ended early,
 * or the planned range has passed); refused when another season took part of that range.
 */
export function resolveReturnToSeason(
  cycle: Cycle,
  allCycles: Cycle[],
  logicalToday: string
): ReturnToSeasonResult | null {
  if (isSampleCycle(cycle) || !cycle.endedEarlyAt || !cycle.plannedEndDate) return null;
  if (cycle.plannedEndDate < logicalToday) return null;
  const others = allCycles.filter((c) => c.id !== cycle.id);
  const conflict = findOverlappingCycle(cycle.startDate, cycle.plannedEndDate, others);
  if (conflict) return { ok: false, conflict };
  return {
    ok: true,
    next: {
      ...cycle,
      endDate: cycle.plannedEndDate,
      plannedEndDate: null,
      endedEarlyAt: null,
      isArchived: false,
      reportRead: false,
    },
  };
}

/** Server guard: an end date may only shorten the cycle or restore its planned end. */
export function isAllowedCycleEndDate(current: CycleRange, nextEnd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextEnd)) return false;
  if (nextEnd < current.startDate) return false;
  const ceiling = current.plannedEndDate && current.plannedEndDate > current.endDate ? current.plannedEndDate : current.endDate;
  return nextEnd <= ceiling;
}

export type CycleEndDecision = 'continue' | 'adjust' | 'stop';
export type CycleEndDestination = 'create_prefilled' | 'create_with_reference' | 'battlefield';

export function cycleEndDestination(decision: CycleEndDecision): CycleEndDestination {
  if (decision === 'continue') return 'create_prefilled';
  if (decision === 'adjust') return 'create_with_reference';
  return 'battlefield';
}

export interface CreateCyclePrefill {
  targetTheme: string;
}

/** «ادامه»: same meaning. Dates and title stay the form's own defaults. */
export function continuePrefillFromCycle(cycle: Cycle): CreateCyclePrefill {
  return {
    targetTheme: cycle.targetTheme || '',
  };
}

/** A request to confirm an early end; `weekly` is set when it came from the weekly «پایان». */
export interface EarlyEndRequest {
  cycleId: string;
  weekly?: { periodStart: string; periodEnd: string; note?: string };
  /** «بستن فصل» of a month review: `endDate` is the season's last day; the answer is its end review. */
  month?: { endDate: string; note?: string };
}

/**
 * The season to offer from a finished season's banner: a real (non-sample) cycle other than
 * `viewedId` that is running or upcoming. When one exists, the banner offers «go to it», never
 * «start a cycle» (which would silently chain a third cycle after it).
 */
export function findLiveCycleOtherThan(
  cycles: Cycle[],
  viewedId: string | null | undefined,
  logicalToday: string
): Cycle | undefined {
  return cycles
    .filter((c) => c.id !== viewedId && !isSampleCycle(c) && !isSeasonOver(c, logicalToday))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
}
