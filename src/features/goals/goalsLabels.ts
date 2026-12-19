/**
 * Goals UI labels — neutral tokens only (no amber/emerald/orange/red/violet semantics).
 * «هدف» wording for Goals; never «معنا یا چرایی چرخه» (Home-only).
 *
 * Glossary (principle 18 / Saman خ.۳):
 * - Cycle Home field: «معنا یا چرایی چرخه»
 * - Goal optional reason: «چرایی این بازه (اختیاری)»
 */

/** Optional reason for a goal period — distinct from cycle «معنا». */
export const GOAL_WHY_LABEL_FA = 'چرایی این بازه (اختیاری)';

/** Home/cycle meaning label (documented here so Goals never reuse it). */
export const CYCLE_MEANING_LABEL_FA = 'معنا یا چرایی چرخه';

import type { HabitDimensionId } from '../../../shared/data/habitBank';
import { DIMENSIONS } from '../../../shared/data/habitBank';
import type { GoalHabitDayKind } from '../../../shared/engine/goalsEngine';

/** JS getDay() 0–6 → Persian short names (D3). */
export const PERSIAN_WEEKDAY_SHORT: readonly string[] = [
  'ی',
  'د',
  'س',
  'چ',
  'پ',
  'ج',
  'ش',
] as const;

export const PERSIAN_WEEKDAY_FULL: readonly string[] = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
  'شنبه',
] as const;

export const GOAL_PERIOD_PRESETS = [7, 30, 90] as const;
export type GoalPeriodPreset = (typeof GOAL_PERIOD_PRESETS)[number] | 'custom';

export function dimensionLabelFa(id: string | null | undefined): string | null {
  if (!id) return null;
  const found = DIMENSIONS.find((d) => d.id === id);
  return found?.labelFa ?? null;
}

export function dayKindLabelFa(kind: GoalHabitDayKind): string {
  switch (kind) {
    case 'done':
      return 'انجام شد';
    case 'missed':
      return 'نشد';
    case 'unlogged':
      return 'ثبت‌نشده';
    case 'off':
      return 'خارج از برنامه';
    case 'future':
      return 'آینده';
    default:
      return kind;
  }
}

export function goalStatusLabelFa(status: string | null | undefined): string {
  switch (status) {
    case 'active':
      return 'فعال';
    case 'completed':
      return 'تمام‌شده';
    case 'stopped':
      return 'متوقف';
    case 'archived':
      return 'بایگانی';
    default:
      return status || 'فعال';
  }
}

export type DimensionChipOption = { id: HabitDimensionId | ''; labelFa: string };

export const DIMENSION_CHIP_OPTIONS: DimensionChipOption[] = [
  { id: '', labelFa: 'بدون بُعد' },
  ...DIMENSIONS.map((d) => ({ id: d.id, labelFa: d.labelFa })),
];
