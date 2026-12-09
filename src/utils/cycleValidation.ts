import { Cycle } from '../types';
import { addDaysToDate } from '../shared/utils/dateUtils';
import { cycleEndDateFromStart, resolveCycleLengthDays } from '../config/cycleConfig';

/**
 * Validates whether a proposed cycle date range overlaps with any existing
 * non-demo, non-archived cycle.
 * Non-negotiable inclusive overlap contract:
 * proposedStart <= existingEnd && proposedEnd >= existingStart
 *
 * Exclusion contracts:
 * - Demo: id === 'cycle-1' or title containing '(نمونه)'
 * - Archived: isArchived === true (finished battles do not block a new active range)
 */
export function findOverlappingCycle(
  proposedStart: string,
  proposedEnd: string,
  existingCycles: Cycle[]
): Cycle | undefined {
  const competingCycles = existingCycles.filter(
    c => c.id !== 'cycle-1' && !c.title.includes('(نمونه)') && !c.isArchived
  );

  return competingCycles.find(c => {
    const cStart = c.startDate;
    const cEnd = c.endDate || cycleEndDateFromStart(c.startDate, resolveCycleLengthDays(c));
    return proposedStart <= cEnd && proposedEnd >= cStart;
  });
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

