/**
 * Cycle length and meaning helpers for Home loop closure (S2).
 * source: working default / decided (prompt §2.1, §5.1; Saman #4 heatmap = lengthDays cells)
 */

import { addDaysToDate, daysBetween } from '../shared/utils/dateUtils';

export const DEFAULT_CYCLE_LENGTH_DAYS = 90;
export const ALLOWED_CYCLE_LENGTH_DAYS = [30, 90] as const;
export type CycleLengthDays = (typeof ALLOWED_CYCLE_LENGTH_DAYS)[number];

export const MEANING_SOURCES = ['user', 'legacy_default'] as const;
export type MeaningSource = (typeof MEANING_SOURCES)[number];

/**
 * Exact historical auto-fill strings still present on some user rows.
 * Used only by `isLegacyDefaultMeaning` — do NOT modernize wording here or
 * legacy detection silently breaks. UX placeholders live in CreateCycleModal;
 * demo/seed copy should use `SAMPLE_MEANING_EXAMPLES` below.
 * source: verified in code + prisma S2 meaningSource migration
 */
export const LEGACY_DEFAULT_MEANINGS: readonly string[] = [
  'انضباط پایدار و تمرکز روی یک هدف واقعی',
  'تسلط بر سحرخیزی و دیسیپلین آهنین',
  'تسلط بر سحرخیزی، ۱۰۰ ساعت کار عمیق و ثبات در ورزش روزانه',
];

/**
 * Neutral on-brand example meanings for demos/seeds (not legacy fingerprints).
 * Prefer «تنظیم خواب» over legacy «سحرخیزی»; calm tone, no hype.
 */
export const SAMPLE_MEANING_EXAMPLES: readonly string[] = [
  'ثبات تنظیم خواب و کار عمیق روزانه',
  'پایبندی صادق به استاندارد روزانه و یک پروژه اصلی',
];

/** Minimum non-space characters required for cycle meaning (معنا یا چرایی چرخه). */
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

export function isLegacyDefaultMeaning(theme: string | null | undefined): boolean {
  if (!theme) return false;
  const trimmed = theme.trim();
  return LEGACY_DEFAULT_MEANINGS.some((m) => m === trimmed);
}

export function countNonSpaceChars(value: string): number {
  return value.replace(/\s/g, '').length;
}

export function isValidCycleMeaning(value: string | null | undefined): boolean {
  if (typeof value !== 'string') return false;
  return countNonSpaceChars(value) >= MEANING_MIN_NON_SPACE_CHARS;
}

/**
 * @deprecated S2b D9 — court/verdict no longer uses a minimum-log gate.
 * Kept as a pure helper for historical tests/docs that reference the old 85/90 ratio.
 */
export function courtMinLogsForLength(lengthDays: number): number {
  const days = isAllowedCycleLengthDays(lengthDays) ? lengthDays : DEFAULT_CYCLE_LENGTH_DAYS;
  return Math.ceil((days * 85) / 90);
}
