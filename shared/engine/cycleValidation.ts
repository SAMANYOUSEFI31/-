import { Cycle } from '../types';
import { addDaysToDate } from '../utils/dateUtils';
import { cycleEndDateFromStart, resolveCycleLengthDays } from '../config/cycleConfig';
import { isSampleCycle } from './sampleData';

/**
 * Validates whether a proposed cycle date range overlaps with any existing
 * real cycle.
 * Non-negotiable inclusive overlap contract:
 * proposedStart <= existingEnd && proposedEnd >= existingStart
 *
 * The only exclusion is the sample (isSampleCycle, One Base). Archiving never frees a season's
 * days (ADR-046 §4): a new season may start two days back, so an archived peer that did not count
 * here had its last days counted in both seasons. An early-ended season's last day is the day it
 * ended, so a new one starts the day after (ADR-023 §4).
 */
export function findOverlappingCycle(
  proposedStart: string,
  proposedEnd: string,
  existingCycles: Cycle[]
): Cycle | undefined {
  const competingCycles = existingCycles.filter(c => !isSampleCycle(c));

  return competingCycles.find(c => {
    const cStart = c.startDate;
    const cEnd = c.endDate || cycleEndDateFromStart(c.startDate, resolveCycleLengthDays(c));
    return proposedStart <= cEnd && proposedEnd >= cStart;
  });
}

/**
 * Default start date for a new cycle (ADR-026 §3): logical today, unless that range
 * collides with a real cycle — then the day after it ends (chained).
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
      error: 'تاریخ شروع و پایان فصل را مشخص کن.',
      field: !proposedStart ? 'startDate' : 'endDate'
    };
  }

  if (proposedEnd < proposedStart) {
    return {
      isValid: false,
      error: 'پایان فصل نمی‌تواند پیش از شروعش باشد.',
      field: 'endDate'
    };
  }

  const overlappingCycle = findOverlappingCycle(proposedStart, proposedEnd, existingCycles);
  if (overlappingCycle) {
    return {
      isValid: false,
      error: `این بازه با فصل «${overlappingCycle.title}» هم‌پوشانی دارد؛ هر روز فقط به یک فصل تعلق دارد.`,
      field: 'startDate',
      overlappingCycle
    };
  }

  return { isValid: true };
}

