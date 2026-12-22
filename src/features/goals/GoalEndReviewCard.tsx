import React, { useEffect, useRef, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { trackProductEvent } from '../../shared/analytics';
import { isReviewNoteTooLong } from '../../../shared/config/reviewConfig';
import { GOAL_END_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';
import type { GoalSummaryCounts } from '../../../shared/engine/goalsEngine';

import { DueCard, RowButton } from '../../design-system';
import { ReviewNoteField, TooLongNotice } from '../reviews/ReviewNoteField';
export type GoalEndDecision = 'complete' | 'continue' | 'adjust' | 'stop';

export interface GoalEndReviewCardProps {
  /** Defaults to the battlefield id so the queue card stays addressable. */
  id?: string;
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
  id = 'battlefield-goal-end-review-card',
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

  const trimmedNote = note.trim();
  const isTooLong = isReviewNoteTooLong(note);
  const copy = GOAL_END_REVIEW_COPY;

  return (
    <DueCard
      id={id}
      titleId="goal-end-review-title"
      descriptionId="goal-end-review-framing"
      icon={<ClipboardList />}
      title={copy.titleFa}
      meta={<>{formatPersianDate(periodStart, { short: true })} تا {formatPersianDate(periodEnd, { short: true })}</>}
      description={
        <>
          <p>
            «{goalTitle}»: انجام {toPersianDigits(counts.done)}، نشد {toPersianDigits(counts.missed)}، ثبت‌نشده{' '}
            {toPersianDigits(counts.unlogged)} از {toPersianDigits(counts.expected)}.
          </p>
          {childOutcomes.length > 0 ? (
            <ul>
              {childOutcomes.map((c) => (
                <li key={c.title}>
                  فرزند «{c.title}»: انجام {toPersianDigits(c.counts.done)}، نشد{' '}
                  {toPersianDigits(c.counts.missed)}، ثبت‌نشده {toPersianDigits(c.counts.unlogged)}
                </li>
              ))}
            </ul>
          ) : null}
          <p>{copy.framingFa}</p>
        </>
      }
      dismiss={{ label: copy.later.dismissAriaFa, title: copy.later.dismissTitleFa, onDismiss: onDismissLater }}
    >
          <ReviewNoteField id={`${id}-note`} value={note} onChange={setNote} label={copy.notePlaceholderFa} />
          <TooLongNotice id={`${id}-too-long`} labels={isTooLong ? [copy.notePlaceholderFa] : []} />

          <div className="ds-due-card__content" data-action-row="strategic-turn">
            <RowButton layout="detail"
              type="button"
              disabled={isTooLong}
              onClick={() => onDecide('complete', trimmedNote || undefined)}
            >
              <span>{copy.complete.labelFa}</span>
              <span>
                {copy.complete.explanationFa}
              </span>
            </RowButton>
            <RowButton layout="detail"
              type="button"
              disabled={isTooLong}
              onClick={() => onDecide('continue', trimmedNote || undefined)}
            >
              <span>{copy.continue.labelFa}</span>
              <span>
                {copy.continue.explanationFa}
              </span>
            </RowButton>
            <RowButton layout="detail"
              type="button"
              disabled={isTooLong}
              onClick={() => onDecide('adjust', trimmedNote || undefined)}
            >
              <span>{copy.adjust.labelFa}</span>
              <span>
                {copy.adjust.explanationFa}
              </span>
            </RowButton>
            <RowButton layout="detail"
              type="button"
              disabled={isTooLong}
              onClick={() => onDecide('stop', trimmedNote || undefined)}
            >
              <span>{copy.end.labelFa}</span>
              <span>
                {copy.end.explanationFa}
              </span>
            </RowButton>
          </div>
    </DueCard>
  );
};
