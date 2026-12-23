/**
 * Which days a cycle's home pillars (DailyLog) may be written for — one base for the
 * battlefield lock and the server guard (owner wave 2026-12-15, item 5; Parse at Boundaries).
 *
 * A day before the cycle's start does not belong to it: the pillars stay locked there (the
 * UI says so) and the server refuses the write. Goal habits are not cycle data (ADR-024), so
 * they stay loggable on such a day.
 */
import type { Cycle } from '../types';
import { isReservedSampleCycleId } from './sampleData';

export const LOG_BEFORE_CYCLE_START = 'LOG_BEFORE_CYCLE_START' as const;

export function isDateBeforeCycleStart(
  cycle: Pick<Cycle, 'startDate'> | null | undefined,
  date: string
): boolean {
  return Boolean(cycle?.startDate) && date < cycle!.startDate;
}

/**
 * Between two seasons (five-wave plan ت۷, PRD 2.3): the season-end review never locks today, so a
 * day after a cycle's end is still written, onto that cycle's id. Which season a day counts for
 * is decided by its date: a log counts for the (never overlapping, server-enforced) cycle whose
 * range covers it, whatever cycle id it was written under. So days ticked while the review was
 * pending count for the next season as soon as that season covers them, with no row moved and
 * no sync rewrite; and they never count for the ended cycle. Sample rows never cross over.
 */
export interface CycleRange {
  id: string;
  startDate: string;
  endDate: string;
}

export function isDateInCycleRange(cycle: Pick<CycleRange, 'startDate' | 'endDate'>, date: string): boolean {
  return Boolean(cycle.startDate && cycle.endDate) && date >= cycle.startDate && date <= cycle.endDate;
}

export function logBelongsToCycle(
  log: { cycleId?: string | null; date: string },
  cycle: CycleRange
): boolean {
  if (!isDateInCycleRange(cycle, log.date)) return false;
  if (!log.cycleId || log.cycleId === cycle.id) return true;
  return !isReservedSampleCycleId(log.cycleId) && !isReservedSampleCycleId(cycle.id);
}

/**
 * The real season a date belongs to. Archiving only puts a season aside in the list (ADR-046 §4),
 * so an archived season still owns its days; at most one season covers a date (overlap is refused).
 */
export function seasonCoveringDate<T extends CycleRange>(cycles: readonly T[], date: string): T | undefined {
  return cycles.find((c) => !isReservedSampleCycleId(c.id) && isDateInCycleRange(c, date));
}

/** Orders a cycle's logs by date, its own row first when two rows share a date. */
export function compareCycleLogs(cycleId: string) {
  return (a: { cycleId?: string | null; date: string }, b: { cycleId?: string | null; date: string }) =>
    a.date.localeCompare(b.date) || Number(b.cycleId === cycleId) - Number(a.cycleId === cycleId);
}

/**
 * When a cycle is deleted, its rows written after its end that another cycle now covers are that
 * cycle's days in the user's eyes; they move there instead of being deleted. Returns the target
 * cycle id, or null to delete the row with its cycle. A date the target already has stays put.
 */
export function adoptionTargetOnCycleDelete(
  log: { cycleId?: string | null; date: string },
  deleted: CycleRange,
  others: CycleRange[],
  occupied: (cycleId: string, date: string) => boolean
): string | null {
  if (log.cycleId !== deleted.id || isDateInCycleRange(deleted, log.date) || log.date < deleted.startDate) return null;
  const target = others.find((c) => c.id !== deleted.id && logBelongsToCycle(log, c));
  if (!target || occupied(target.id, log.date)) return null;
  return target.id;
}
