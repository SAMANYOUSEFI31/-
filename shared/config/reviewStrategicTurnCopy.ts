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
 * «پایان» opens the early-end confirmation (ADR-023 §4, M3); the weekly stop is
 * stored only after the user confirms the early end.
 */
export const WEEKLY_REVIEW_COPY = {
  titleFa: 'مرور هفتگی فصل',
  /** The one action of the calm card; the decision opens in place. */
  openFa: 'مرور هفته',
  framingFa: STRATEGIC_TURN_FRAMING_FA,
  continue: STRATEGIC_TURN_OPTIONS.continue,
  adjust: STRATEGIC_TURN_OPTIONS.adjust,
  end: {
    id: 'end' as const,
    labelFa: STRATEGIC_TURN_OPTIONS.end.labelFa,
    explanationFa: 'فصل را زودتر می‌بندی و به مرور پایان فصل می‌روی.',
  },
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
  adjust: {
    id: 'adjust' as const,
    labelFa: STRATEGIC_TURN_OPTIONS.adjust.labelFa,
    explanationFa: 'بازهٔ تازه با همین هدف؛ عنوان، چرایی و عادت‌ها را پیش از ذخیره اصلاح می‌کنی.',
  },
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

/** Stored goal_end decision id → the label the user pressed (history must not show raw ids). */
export function goalEndDecisionLabelFa(decision: string | null | undefined): string {
  switch (decision) {
    case 'complete':
      return GOAL_END_REVIEW_COPY.complete.labelFa;
    case 'continue':
      return GOAL_END_REVIEW_COPY.continue.labelFa;
    case 'adjust':
      return GOAL_END_REVIEW_COPY.adjust.labelFa;
    case 'stop':
      return GOAL_END_REVIEW_COPY.end.labelFa;
    default:
      return '—';
  }
}

/**
 * Cycle-end review (scope=cycle_end, ADR-025). One name: «مرور پایان فصل».
 * Maps: continue → next cycle pre-filled, adjust → next cycle with the old meaning
 * as reference only, stop («فعلاً نه») → no next cycle now.
 */
export const CYCLE_END_REVIEW_COPY = {
  titleFa: 'مرور پایان فصل',
  continue: {
    id: 'continue' as const,
    labelFa: STRATEGIC_TURN_OPTIONS.continue.labelFa,
    explanationFa: 'فصل بعد با همین معنا.',
  },
  adjust: {
    id: 'adjust' as const,
    labelFa: STRATEGIC_TURN_OPTIONS.adjust.labelFa,
    explanationFa: 'فصل بعد با تنظیم؛ معنای قبلی فقط برای مرجع کنار فرم می‌ماند.',
  },
  stop: {
    id: 'stop' as const,
    labelFa: 'فعلاً نه',
    explanationFa: 'فعلاً فصل تازه‌ای نمی‌سازی؛ ثبت روز باز می‌ماند.',
  },
  later: {
    dismissAriaFa: 'بعداً مرور پایان فصل را پنهان کن',
    dismissTitleFa: 'بعداً',
  },
  notePlaceholderFa: 'یادداشت کوتاه (اختیاری)',
  questionHappenedFa: 'چه اتفاقی افتاد؟ (اختیاری)',
  questionControlFa: 'چه چیزی در اختیارم بود؟ (اختیاری)',
  questionChangeFa: 'یک تغییر مشخص برای فصل بعد چیست؟ (اختیاری)',
} as const;

/**
 * Month review (scope=monthly, ADR-046 §3). «بستن فصل» here is the season-end review itself, so no
 * second review follows. What going on opens, and with what, is said by src/app (`termsFa`).
 */
export const MONTH_REVIEW_COPY = {
  titleFa: 'مرور ماه',
  questionFa: 'ماه بعد چه یک چیزی را نگه می‌داری یا سبک‌تر می‌کنی؟ (اختیاری)',
  previousAnswerFa: 'ماه پیش نوشتی:',
  /** The next month is already open. */
  continue: {
    labelFa: STRATEGIC_TURN_OPTIONS.continue.labelFa,
    explanationFa: 'ماه بعد همین حالا باز است؛ با همین مسیر جلو می‌روی.',
  },
  /** The next month has to be opened. */
  goOnFa: 'ادامهٔ فصل',
  adjust: {
    labelFa: STRATEGIC_TURN_OPTIONS.adjust.labelFa,
    explanationFa: 'فصل ادامه پیدا می‌کند و معنا یا عنوانش را اصلاح می‌کنی.',
  },
  fresh: {
    labelFa: 'فصل تازه',
    explanationFa: 'این فصل بسته می‌شود و فصل بعد را با همین معنا از نو شروع می‌کنی.',
    needsPassFa: 'فصل تازه هم با گذرنامهٔ فصل باز می‌شود.',
  },
  close: {
    labelFa: 'بستن فصل',
    explanationFa: 'فصل همین‌جا کامل می‌شود. سوابقش می‌ماند و ثبت روز باز است.',
  },
  later: {
    dismissAriaFa: 'بعداً مرور ماه را پنهان کن',
    dismissTitleFa: 'بعداً',
  },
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
