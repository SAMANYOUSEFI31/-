/**
 * Which days a cycle's home pillars (DailyLog) may be written for — one base for the
 * battlefield lock and the server guard (owner wave 2026-12-15, item 5; Parse at Boundaries).
 *
 * A day before the cycle's start does not belong to it: the pillars stay locked there (the
 * UI says so) and the server refuses the write. Goal habits are not cycle data (ADR-024), so
 * they stay loggable on such a day.
 */
import type { Cycle } from '../types';

export const LOG_BEFORE_CYCLE_START = 'LOG_BEFORE_CYCLE_START' as const;

export function isDateBeforeCycleStart(
  cycle: Pick<Cycle, 'startDate'> | null | undefined,
  date: string
): boolean {
  return Boolean(cycle?.startDate) && date < cycle!.startDate;
}
