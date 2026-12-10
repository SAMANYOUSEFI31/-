/**
 * Strategic-turn review copy (PR-W2).
 * Single source for continue / recalibrate / end labels + one-line explanations.
 * Tone: calm course decision — never guilt, failure, or retreat shaming.
 * Decision keys and review_* events stay unchanged; this file is copy only.
 */

export type StrategicTurnOptionId = 'continue' | 'adjust' | 'end';

export interface StrategicTurnOptionCopy {
  /** Stable decision mapping for docs/tests; UI never shows this English id. */
  id: StrategicTurnOptionId;
  /** Short button label. */
  labelFa: string;
  /** One-line explanation under the label. */
  explanationFa: string;
}

/** Shared framing — intelligent course choice; calm, never guilt-shaming. */
export const STRATEGIC_TURN_FRAMING_FA =
  'این یک تصمیم مسیر است: ادامه، تنظیم، یا پایان. مسیر را آگاهانه انتخاب می‌کنی.';

export const STRATEGIC_TURN_OPTIONS = {
  continue: {
    id: 'continue',
    labelFa: 'ادامه',
    explanationFa: 'با همین تعهد و معنا جلو می‌روی.',
  },
  adjust: {
    id: 'adjust',
    labelFa: 'تنظیم مسیر',
    explanationFa: 'معنا یا عادت را برای ادامه اصلاح می‌کنی.',
  },
  end: {
    id: 'end',
    labelFa: 'پایان',
    explanationFa: 'این مسیر را آگاهانه می‌بندی و پرونده‌اش را می‌بندی.',
  },
} as const satisfies Record<StrategicTurnOptionId, StrategicTurnOptionCopy>;

/** Ordered triad for docs/tests and any surface that lists all three. */
export const STRATEGIC_TURN_OPTIONS_ORDERED: readonly StrategicTurnOptionCopy[] = [
  STRATEGIC_TURN_OPTIONS.continue,
  STRATEGIC_TURN_OPTIONS.adjust,
  STRATEGIC_TURN_OPTIONS.end,
];

/**
 * Weekly review surface titles / helpers (scope=weekly).
 * No «پایان» here: it only stored decision=stop while promising to close the cycle.
 * Owner decision 2026-12-10: hidden until the cycle-end review (ADR-025, M3)
 * ships a real early end with confirmation (ADR-023 §4). Then re-add `end`.
 */
export const WEEKLY_REVIEW_COPY = {
  titleFa: 'مرور هفتگی چرخه',
  framingFa: 'این یک تصمیم مسیر است: ادامه یا تنظیم. مسیر را آگاهانه انتخاب می‌کنی.',
  continue: STRATEGIC_TURN_OPTIONS.continue,
  adjust: STRATEGIC_TURN_OPTIONS.adjust,
  /** Deferral only via X — not a course decision; snooze keeps engine behavior. */
  later: {
    dismissAriaFa: 'بعداً این مرور را پنهان کن',
    dismissTitleFa: 'بعداً',
  },
  notePlaceholderFa: 'یادداشت کوتاه (اختیاری)',
} as const;

/**
 * Goal-end review (scope=goal_end).
 * Maps: continue → ادامه, adjust → تنظیم مسیر, stop → پایان.
 * «تمام شد» stays a separate honest completion claim (not guilt-framed end).
 */
export const GOAL_END_REVIEW_COPY = {
  titleFa: 'مرور پایان هدف',
  framingFa: STRATEGIC_TURN_FRAMING_FA,
  continue: {
    id: 'continue' as const,
    labelFa: STRATEGIC_TURN_OPTIONS.continue.labelFa,
    explanationFa: 'بازهٔ تازه می‌سازی و عنوان و معنا را دوباره می‌نویسی.',
  },
  adjust: STRATEGIC_TURN_OPTIONS.adjust,
  end: STRATEGIC_TURN_OPTIONS.end,
  complete: {
    labelFa: 'تمام شد',
    explanationFa: 'هدف را به‌عنوان انجام‌شده می‌بندی.',
  },
  later: {
    dismissAriaFa: 'بعداً این مرور را پنهان کن',
    dismissTitleFa: 'بعداً',
  },
  notePlaceholderFa: 'یادداشت کوتاه (اختیاری)',
} as const;

/** Guilt / shame fragments that must not appear in strategic-turn copy. */
export const STRATEGIC_TURN_BANNED_FRAGMENTS = [
  'شکست',
  'عقب‌نشینی',
  'بازنده',
  'تنبل',
  'خجالت',
  'گناه',
  'سرزنش',
] as const;
