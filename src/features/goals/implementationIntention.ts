/**
 * Optional implementation-intention helpers for GoalHabit (PR-W1).
 * Stored as four short nullable slots; never scored; never shown on Battlefield tick UI.
 */

export const INTENTION_FIELD_MAX = 120;

/** One-line calm example — original Bushido copy, not workbook paraphrase. */
export const INTENTION_EXAMPLE_FA =
  'مثال: اگر پشت میز نشستی آنگاه تایمر را بزن؛ و اگر حواس‌پرت شدی آنگاه یک دقیقه فقط فایل کار را باز کن.';

/** «If X, don't» plans can backfire; a replacement does not (ADR-052 §1). */
export const INTENTION_QUIT_HINT_FA = 'برای ترک، نشانه‌اش را از دم دست بردار و بنویس به‌جایش چه می‌کنی؛ «نکنم» کافی نیست.';

export const INTENTION_SECTION_LABEL_FA = 'قصد اجرا (اختیاری)';

export const INTENTION_SECTION_HINT_FA =
  'یک نقشهٔ کوتاه برای لحظهٔ شروع و وقتی مانع پیش آمد. خالی بماند؛ اجباری نیست.';

export interface ImplementationIntentionSlots {
  intentionCue?: string | null;
  intentionAction?: string | null;
  intentionObstacle?: string | null;
  intentionFallback?: string | null;
}

export function trimIntention(value: string | null | undefined): string | null {
  const t = (value ?? '').trim();
  return t ? t.slice(0, INTENTION_FIELD_MAX) : null;
}

export function normalizeIntentionSlots(
  slots: ImplementationIntentionSlots
): Required<{
  [K in keyof ImplementationIntentionSlots]: string | null;
}> {
  return {
    intentionCue: trimIntention(slots.intentionCue),
    intentionAction: trimIntention(slots.intentionAction),
    intentionObstacle: trimIntention(slots.intentionObstacle),
    intentionFallback: trimIntention(slots.intentionFallback),
  };
}

export function hasAnyIntention(slots: ImplementationIntentionSlots | null | undefined): boolean {
  if (!slots) return false;
  return Boolean(
    trimIntention(slots.intentionCue) ||
      trimIntention(slots.intentionAction) ||
      trimIntention(slots.intentionObstacle) ||
      trimIntention(slots.intentionFallback)
  );
}

/**
 * Formats filled slots into the product formula.
 * Partial pairs are allowed; empty → null (caller hides).
 */
export function formatImplementationIntention(
  slots: ImplementationIntentionSlots | null | undefined
): string | null {
  if (!slots) return null;
  const cue = trimIntention(slots.intentionCue);
  const action = trimIntention(slots.intentionAction);
  const obstacle = trimIntention(slots.intentionObstacle);
  const fallback = trimIntention(slots.intentionFallback);

  const parts: string[] = [];
  if (cue || action) {
    parts.push(`اگر ${cue || '…'} آنگاه ${action || '…'}`);
  }
  if (obstacle || fallback) {
    parts.push(`و اگر ${obstacle || '…'} آنگاه ${fallback || '…'}`);
  }
  if (parts.length === 0) return null;
  return parts.join('؛ ');
}
