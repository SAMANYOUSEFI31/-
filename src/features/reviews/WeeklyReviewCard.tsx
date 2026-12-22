import React, { useEffect, useRef, useState } from 'react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { REVIEW_CONFIG, isReviewNoteTooLong } from '../../../shared/config/reviewConfig';
import { WEEKLY_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';
import { trackProductEvent } from '../../shared/analytics';
import { ClipboardList } from 'lucide-react';

import { Button, DueCard, RowButton } from '../../design-system';
import { ReviewNoteField, TooLongNotice } from './ReviewNoteField';
import { NoteConflictChoice } from '../battlefield/NoteConflictChoice';
import { clearNoteConflict, readNoteConflict } from '../../sync/conflictIntent';
import { markFormDirty, readNamespacedDraft, writeNamespacedDraft } from '../../shared/pwa/formDrafts';
export interface WeeklyReviewCounts {
  standard: number;
  incomplete: number;
  unlogged: number;
}

export interface WeeklyReviewCardProps {
  cycleId: string;
  ownerId?: string | null;
  periodStart: string;
  periodEnd: string;
  meaningLine: string;
  counts: WeeklyReviewCounts;
  onContinue: (note?: string) => void;
  onAdjust: (note?: string) => void;
  /** «پایان» — opens the early-end confirmation; nothing is stored until it is confirmed. */
  onEnd: (note?: string) => void;
  /** Today's guide lesson for a reader with access (ADR-041 §8); shown once the card is open. */
  guideLesson?: { title: string; onOpen: () => void } | null;
  /** Snooze only (X). Not a course decision. */
  onLater: () => void;
}

/**
 * Non-blocking weekly review card on Battlefield (rolling 7-day window).
 * Copy: strategic turn — ادامه / تنظیم مسیر / پایان (پایان → early-end confirmation, ADR-023 §4).
 */
export const WeeklyReviewCard: React.FC<WeeklyReviewCardProps> = ({
  cycleId,
  ownerId = null,
  periodStart,
  periodEnd,
  meaningLine,
  counts,
  onContinue,
  onAdjust,
  onEnd,
  onLater,
  guideLesson = null,
}) => {
  const draftId = `weekly-review:${cycleId}:${periodStart}`;
  const [note, setNote] = useState(() => readNamespacedDraft(ownerId, draftId) || '');
  const conflictId = `${cycleId}:${periodStart}`;
  const [noteConflict, setNoteConflict] = useState(() => readNoteConflict(ownerId, 'review-note', conflictId));
  const shownRef = useRef(false);
  // A due card stays calm (ADR-039 §2): summary + one action. The decision opens in place;
  // a saved draft or a conflict opens it at once so nothing the user wrote is hidden.
  const [isOpen, setIsOpen] = useState(() => note.trim().length > 0 || noteConflict !== null);

  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    trackProductEvent({
      name: 'review_shown',
      props: {
        scope: 'weekly',
        cycle_id_present: true,
        period_days: REVIEW_CONFIG.weeklyWindowDays,
      },
    });
  }, [cycleId, periodStart, periodEnd]);

  const trimmedNote = note.trim();
  const isTooLong = isReviewNoteTooLong(note);
  const copy = WEEKLY_REVIEW_COPY;

  return (
    <DueCard
      id="battlefield-weekly-review-card"
      titleId="weekly-review-title"
      descriptionId="weekly-review-description"
      icon={<ClipboardList />}
      title={copy.titleFa}
      meta={<>{formatPersianDate(periodStart, { short: true })} تا {formatPersianDate(periodEnd, { short: true })}</>}
      description={
        <>
          <p>
            استاندارد {toPersianDigits(counts.standard)}، ناقص {toPersianDigits(counts.incomplete)}،
            ثبت‌نشده {toPersianDigits(counts.unlogged)}.
          </p>
          {isOpen && meaningLine.trim() ? <p>معنا یا چرایی فصل: {meaningLine.trim()}</p> : null}
          {isOpen ? <p id="weekly-review-framing">{copy.framingFa}</p> : null}
        </>
      }
      dismiss={{ label: copy.later.dismissAriaFa, title: copy.later.dismissTitleFa, onDismiss: onLater }}
    >
      {!isOpen ? (
        <div className="ds-due-card__actions">
          <Button
            id="weekly-review-open"
            variant="secondary"
            aria-expanded={false}
            aria-controls="weekly-review-decision"
            onClick={() => setIsOpen(true)}
          >
            {copy.openFa}
          </Button>
        </div>
      ) : (
        <div id="weekly-review-decision" className="ds-due-card__content">
          {noteConflict ? (
            <NoteConflictChoice
              conflict={noteConflict}
              onKeepLocal={() => {
                setNote(noteConflict.localText);
                writeNamespacedDraft(ownerId, draftId, noteConflict.localText);
                clearNoteConflict(ownerId, 'review-note', conflictId);
                setNoteConflict(null);
              }}
              onKeepServer={() => {
                setNote(noteConflict.serverText);
                writeNamespacedDraft(ownerId, draftId, '');
                clearNoteConflict(ownerId, 'review-note', conflictId);
                setNoteConflict(null);
                markFormDirty(draftId, false);
              }}
            />
          ) : null}
          <ReviewNoteField
            id="weekly-review-note"
            value={note}
            onChange={(next) => {
              setNote(next);
              writeNamespacedDraft(ownerId, draftId, next);
              markFormDirty(draftId, next.trim().length > 0);
            }}
            label={copy.notePlaceholderFa}
          />
          <TooLongNotice id="weekly-review-too-long" labels={isTooLong ? [copy.notePlaceholderFa] : []} />

          <div className="ds-due-card__content" data-action-row="strategic-turn">
            <RowButton layout="detail"
              type="button"
              disabled={isTooLong}
              onClick={() => {
                markFormDirty(draftId, false);
                writeNamespacedDraft(ownerId, draftId, '');
                onContinue(trimmedNote || undefined);
              }}
            >
              <span>{copy.continue.labelFa}</span>
              <span>
                {copy.continue.explanationFa}
              </span>
            </RowButton>
            <RowButton layout="detail"
              type="button"
              disabled={isTooLong}
              onClick={() => {
                markFormDirty(draftId, false);
                writeNamespacedDraft(ownerId, draftId, '');
                onAdjust(trimmedNote || undefined);
              }}
            >
              <span>{copy.adjust.labelFa}</span>
              <span>
                {copy.adjust.explanationFa}
              </span>
            </RowButton>
            <RowButton layout="detail"
              type="button"
              disabled={isTooLong}
              onClick={() => {
                markFormDirty(draftId, false);
                onEnd(trimmedNote || undefined);
              }}
            >
              <span>{copy.end.labelFa}</span>
              <span>
                {copy.end.explanationFa}
              </span>
            </RowButton>
          </div>
          {guideLesson ? (
            <p className="text-sm text-role-secondary leading-relaxed text-start">
              درس امروز:{' '}
              <Button variant="link" type="button" id="weekly-review-guide-link" onClick={guideLesson.onOpen}>
                {guideLesson.title}
              </Button>
            </p>
          ) : null}
        </div>
      )}
    </DueCard>
  );
};
