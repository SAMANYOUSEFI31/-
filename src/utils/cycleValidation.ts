import { Cycle } from '../types';
import { addDaysToDate } from '../shared/utils/dateUtils';
import { cycleEndDateFromStart, resolveCycleLengthDays } from '../config/cycleConfig';
import { isSampleCycle } from '../engine/sampleData';

/**
 * Validates whether a proposed cycle date range overlaps with any existing
 * non-demo, non-archived cycle.
 * Non-negotiable inclusive overlap contract:
 * proposedStart <= existingEnd && proposedEnd >= existingStart
 *
 * Exclusion contracts:
 * - Demo: isSampleCycle (src/engine/sampleData.ts — One Base)
 * - Archived: isArchived === true (finished battles do not block a new active range),
 *   except a cycle that ended early (endedEarlyAt): its last day is the day it ended,
 *   whose log belongs to it, so a new cycle starts the day after (ADR-023 §4).
 */
export function findOverlappingCycle(
  proposedStart: string,
  proposedEnd: string,
  existingCycles: Cycle[]
): Cycle | undefined {
  const competingCycles = existingCycles.filter(
    c => !isSampleCycle(c) && (!c.isArchived || Boolean(c.endedEarlyAt))
  );

  return competingCycles.find(c => {
    const cStart = c.startDate;
    const cEnd = c.endDate || cycleEndDateFromStart(c.startDate, resolveCycleLengthDays(c));
    return proposedStart <= cEnd && proposedEnd >= cStart;
  });
}

/**
 * Default start date for a new cycle (ADR-026 §3): logical today, unless that range
 * collides with a non-archived real cycle — then the day after it ends (chained).
 * A pre-fill is an action (gate 3), so it must never produce an overlap error by itself.
 */
export function defaultCycleStartDate(
  existingCycles: Cycle[],
  logicalToday: string,
  lengthDays: number
): string {
  let start = logicalToday;
  for (let guard = 0; guard < existingCycles.length + 1; guard++) {
    const blocking = findOverlappingCycle(start, cycleEndDateFromStart(start, lengthDays), existingCycles);
    if (!blocking) return start;
    const blockingEnd =
      blocking.endDate || cycleEndDateFromStart(blocking.startDate, resolveCycleLengthDays(blocking));
    start = addDaysToDate(blockingEnd, 1);
  }
  return start;
}

export interface CycleValidationResult {
  isValid: boolean;
  error?: string;
  field?: 'startDate' | 'endDate';
  overlappingCycle?: Cycle;
}

export function validateCycleDates(
  proposedStart: string,
  proposedEnd: string,
  existingCycles: Cycle[]
): CycleValidationResult {
  if (!proposedStart || !proposedEnd) {
    return {
      isValid: false,
      error: 'لطفاً تاریخ شروع و پایان نبرد را مشخص کنید.',
      field: !proposedStart ? 'startDate' : 'endDate'
    };
  }

  if (proposedEnd < proposedStart) {
    return {
      isValid: false,
      error: 'تاریخ پایان نبرد نمی‌تواند قبل از تاریخ شروع باشد.',
      field: 'endDate'
    };
  }

  const overlappingCycle = findOverlappingCycle(proposedStart, proposedEnd, existingCycles);
  if (overlappingCycle) {
    return {
      isValid: false,
      error: `تداخل زمانی با نبرد "${overlappingCycle.title}". امکان ایجاد همزمان دو نبرد فعال وجود ندارد.`,
      field: 'startDate',
      overlappingCycle
    };
  }

  return { isValid: true };
}

