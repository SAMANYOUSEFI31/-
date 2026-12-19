/**
 * Soft optional checks on goal create (PR-W3).
 * Calm reflective questions — never an exam, never a submit gate.
 * Goals create flow only; no Battlefield surface.
 * Session UI only; no schema / storage (ADR-022).
 */

export type GoalSoftCheckId = 'input_control' | 'cycle_meaning' | 'timeframe_clear';

export interface GoalSoftCheckCopy {
  /** Stable id for tests/analytics; UI never shows this English id. */
  id: GoalSoftCheckId;
  /** Question the fighter asks themself. */
  questionFa: string;
  /** One-line calm hint under the question. */
  hintFa: string;
}

/** Shared framing — soft pause, not a quiz. */
export const GOAL_SOFT_CHECKS_FRAMING_FA =
  'قبل از ثبت، سه پرسش کوتاه از خودت بپرس. پاسخ اجباری نیست.';

export const GOAL_SOFT_CHECKS_SECTION_LABEL_FA = 'سه پرسش کوتاه (اختیاری)';

export const GOAL_SOFT_CHECKS = {
  input_control: {
    id: 'input_control',
    questionFa:
      'آیا عادت‌های این هدف چیزهایی‌اند که خودم کنترل می‌کنم — ورودی من، نه نتیجهٔ بیرون؟',
    hintFa: 'نتیجهٔ بیرونی را عادت اصلی نکن؛ اقدام زیر کنترل خودت را نگه دار.',
  },
  cycle_meaning: {
    id: 'cycle_meaning',
    questionFa: 'آیا این هدف به معنای چرخه یا چرایی‌ات وصل است؟',
    hintFa: 'چرایی این بازه می‌تواند جدا بماند؛ فقط بپرس آیا وصل است یا نه.',
  },
  timeframe_clear: {
    id: 'timeframe_clear',
    questionFa: 'آیا بازهٔ زمانی‌اش برایم روشن است؟',
    hintFa: 'شروع و پایان را طوری ببین که بدانی کی می‌سنجی.',
  },
} as const satisfies Record<GoalSoftCheckId, GoalSoftCheckCopy>;

/** Ordered triad for UI and contract tests. */
export const GOAL_SOFT_CHECKS_ORDERED: readonly GoalSoftCheckCopy[] = [
  GOAL_SOFT_CHECKS.input_control,
  GOAL_SOFT_CHECKS.cycle_meaning,
  GOAL_SOFT_CHECKS.timeframe_clear,
];

/** Empty session state — all unchecked. */
export type GoalSoftChecksState = Record<GoalSoftCheckId, boolean>;

export function createEmptyGoalSoftChecksState(): GoalSoftChecksState {
  return {
    input_control: false,
    cycle_meaning: false,
    timeframe_clear: false,
  };
}

/** Fragments that must not appear in soft-check copy (exam / shame / workbook jargon). */
export const GOAL_SOFT_CHECKS_BANNED_FRAGMENTS = [
  'آزمون',
  'امتحان',
  'SMARTER',
  'SWOT',
  'شکست',
  'عقب‌نشینی',
  'باید حتماً',
  'اجباری است',
] as const;
