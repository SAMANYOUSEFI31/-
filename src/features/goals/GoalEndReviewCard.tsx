import React, { useEffect, useRef, useState } from 'react';
import { ClipboardList, X } from 'lucide-react';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { formatPersianDate } from '../../shared/utils/dateUtils';
import { trackProductEvent } from '../../shared/analytics';
import { REVIEW_CONFIG } from '../../config/reviewConfig';
import { GOAL_END_REVIEW_COPY } from '../../config/reviewStrategicTurnCopy';
import type { GoalSummaryCounts } from '../../engine/goalsEngine';

export type GoalEndDecision = 'complete' | 'continue' | 'adjust' | 'stop';

export interface GoalEndReviewCardProps {
  goalId: string;
  goalTitle: string;
  periodStart: string;
  periodEnd: string;
  counts: GoalSummaryCounts;
  childOutcomes?: Array<{ title: string; counts: GoalSummaryCounts }>;
  onDecide: (decision: GoalEndDecision, note?: string) => void;
  onDismissLater: () => void;
}

/**
 * Non-blocking goal-end review card (Battlefield + Goals badge drives visibility).
 * Strategic-turn copy: ادامه / تنظیم مسیر / پایان (+ تمام شد for honest completion).
 */
export const GoalEndReviewCard: React.FC<GoalEndReviewCardProps> = ({
  goalId,
  goalTitle,
  periodStart,
  periodEnd,
  counts,
  childOutcomes = [],
  onDecide,
  onDismissLater,
}) => {
  const [note, setNote] = useState('');
  const shownRef = useRef(false);

  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    trackProductEvent({
      name: 'review_shown',
      props: {
        scope: 'goal_end',
        goal_id_present: true,
      },
    });
  }, [goalId]);

  const trimmedNote = note.trim().slice(0, REVIEW_CONFIG.noteMaxChars);
  const copy = GOAL_END_REVIEW_COPY;

  return (
    <div
      id="battlefield-goal-end-review-card"
      role="region"
      aria-labelledby="goal-end-review-title"
      aria-describedby="goal-end-review-framing"
      className="surface-z1 border-standard radius-container p-4 sm:p-4 text-role-primary shadow-raised"
      dir="rtl"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 radius-control surface-z2 text-role-secondary border-standard flex items-center justify-center shrink-0">
          <ClipboardList className="w-4 h-4 text-role-secondary" aria-hidden="true" />
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <h3 id="goal-end-review-title" className="text-sm font-bold text-role-primary">
                {copy.titleFa}
              </h3>
              <p className="text-xs text-role-secondary leading-relaxed">
                «{goalTitle}» — بازهٔ {formatPersianDate(periodStart, { short: true })} تا{' '}
                {formatPersianDate(periodEnd, { short: true })}.
                انجام {toPersianDigits(counts.done)}، نشد {toPersianDigits(counts.missed)}، ثبت‌نشده{' '}
                {toPersianDigits(counts.unlogged)} از {toPersianDigits(counts.expected)}.
              </p>
              {childOutcomes.length > 0 ? (
                <ul className="text-xs text-role-secondary leading-relaxed space-y-0.5">
                  {childOutcomes.map((c) => (
                    <li key={c.title}>
                      فرزند «{c.title}»: انجام {toPersianDigits(c.counts.done)} / نشد{' '}
                      {toPersianDigits(c.counts.missed)} / ثبت‌نشده {toPersianDigits(c.counts.unlogged)}
                    </li>
                  ))}
                </ul>
              ) : null}
              <p id="goal-end-review-framing" className="text-xs text-role-secondary leading-relaxed">
                {copy.framingFa}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissLater}
              className="btn-contract-ghost w-11 h-11 min-w-11 min-h-11 flex items-center justify-center radius-control shrink-0 touch-manipulation focus-ring-tactical"
              title={copy.later.dismissTitleFa}
              aria-label={copy.later.dismissAriaFa}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, REVIEW_CONFIG.noteMaxChars))}
            rows={2}
            placeholder={copy.notePlaceholderFa}
            className="w-full surface-z2 border-standard focus:border-standard focus-ring-neutral radius-control p-3 text-xs text-role-primary focus:outline-none transition-colors resize-none leading-relaxed"
          />

          <div className="flex flex-col gap-2" data-action-row="strategic-turn">
            <button
              type="button"
              onClick={() => onDecide('complete', trimmedNote || undefined)}
              className="btn-contract-secondary min-h-11 w-full px-3 py-2 radius-control-sm inline-flex flex-col items-stretch justify-center gap-0.5 focus-ring-tactical"
            >
              <span className="text-xs font-bold whitespace-nowrap">{copy.complete.labelFa}</span>
              <span className="text-xs font-semibold text-role-secondary leading-relaxed">
                {copy.complete.explanationFa}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onDecide('continue', trimmedNote || undefined)}
              className="btn-contract-ghost min-h-11 w-full px-3 py-2 radius-control-sm inline-flex flex-col items-stretch justify-center gap-0.5 focus-ring-tactical"
            >
              <span className="text-xs font-semibold whitespace-nowrap">{copy.continue.labelFa}</span>
              <span className="text-xs font-semibold text-role-secondary leading-relaxed">
                {copy.continue.explanationFa}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onDecide('adjust', trimmedNote || undefined)}
              className="btn-contract-ghost min-h-11 w-full px-3 py-2 radius-control-sm inline-flex flex-col items-stretch justify-center gap-0.5 focus-ring-tactical"
            >
              <span className="text-xs font-semibold whitespace-nowrap">{copy.adjust.labelFa}</span>
              <span className="text-xs font-semibold text-role-secondary leading-relaxed">
                {copy.adjust.explanationFa}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onDecide('stop', trimmedNote || undefined)}
              className="btn-contract-ghost min-h-11 w-full px-3 py-2 radius-control-sm inline-flex flex-col items-stretch justify-center gap-0.5 focus-ring-tactical"
            >
              <span className="text-xs font-semibold whitespace-nowrap">{copy.end.labelFa}</span>
              <span className="text-xs font-semibold text-role-secondary leading-relaxed">
                {copy.end.explanationFa}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
