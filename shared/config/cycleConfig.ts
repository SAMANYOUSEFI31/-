/**
 * Cycle length and meaning helpers for Home loop closure (S2).
 * source: working default / decided (prompt §2.1, §5.1; Saman #4 heatmap = lengthDays cells)
 */

import { addDaysToDate, daysBetween } from '../utils/dateUtils';

export const DEFAULT_CYCLE_LENGTH_DAYS = 90;
export const ALLOWED_CYCLE_LENGTH_DAYS = [30, 90] as const;
export type CycleLengthDays = (typeof ALLOWED_CYCLE_LENGTH_DAYS)[number];

/** Authored cycle meaning only — no migrated/default fingerprint path. */
export const MEANING_SOURCES = ['user'] as const;
export type MeaningSource = (typeof MEANING_SOURCES)[number];

/**
 * Neutral on-brand example meanings for demos/seeds and create-cycle placeholders.
 * Prefer «تنظیم خواب» over «سحرخیزی»; calm tone, no hype.
 */
export const SAMPLE_MEANING_EXAMPLES: readonly string[] = [
  'ثبات تنظیم خواب و کار عمیق روزانه',
  'پایبندی صادق به استاندارد روزانه و یک پروژه اصلی',
];

/**
 * Meaning chips on the season form (PRD بخش ۲: «۳–۴ چیپ پیشنهادی یا متن دلخواه»). A chip only
 * fills the field; the user can edit it before starting, so it is a suggestion, never a default.
 */
export const MEANING_SUGGESTIONS: readonly string[] = [
  'خواب منظم و صبح‌های آرام',
  'بدن قوی‌تر با ورزش هر روز',
  'ذهن روشن با مطالعه و نوشتن',
  'یک کار اصلی، هر روز یک گام',
];

/** Minimum non-space characters required for cycle meaning (معنا یا چرایی فصل). */
export const MEANING_MIN_NON_SPACE_CHARS = 3;

export function isAllowedCycleLengthDays(value: unknown): value is CycleLengthDays {
  return value === 30 || value === 90;
}

export function resolveCycleLengthDays(cycle?: {
  lengthDays?: number | null;
  startDate?: string;
  endDate?: string;
} | null): CycleLengthDays {
  if (isAllowedCycleLengthDays(cycle?.lengthDays)) {
    return cycle.lengthDays;
  }
  if (cycle?.startDate && cycle?.endDate && cycle.endDate >= cycle.startDate) {
    const span = daysBetween(cycle.startDate, cycle.endDate) + 1;
    if (isAllowedCycleLengthDays(span)) return span;
  }
  return DEFAULT_CYCLE_LENGTH_DAYS;
}

/** endDate inclusive = start + (lengthDays - 1). */
export function cycleEndDateFromStart(
  startDate: string,
  lengthDays: number = DEFAULT_CYCLE_LENGTH_DAYS
): string {
  const days = isAllowedCycleLengthDays(lengthDays) ? lengthDays : DEFAULT_CYCLE_LENGTH_DAYS;
  return addDaysToDate(startDate, days - 1);
}

export function countNonSpaceChars(value: string): number {
  return value.replace(/\s/g, '').length;
}

export function isValidCycleMeaning(value: string | null | undefined): boolean {
  if (typeof value !== 'string') return false;
  return countNonSpaceChars(value) >= MEANING_MIN_NON_SPACE_CHARS;
}
