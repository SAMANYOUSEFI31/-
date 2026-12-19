import React, { useEffect, useRef, useState } from 'react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { REVIEW_CONFIG } from '../../../shared/config/reviewConfig';
import { WEEKLY_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';
import { trackProductEvent } from '../../shared/analytics';
import { ClipboardList, X } from 'lucide-react';

import { Button, TextArea } from '../../design-system';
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
}) => {
  const draftId = `weekly-review:${cycleId}:${periodStart}`;
  const [note, setNote] = useState(() => readNamespacedDraft(ownerId, draftId) || '');
  const conflictId = `${cycleId}:${periodStart}`;
  const [noteConflict, setNoteConflict] = useState(() => readNoteConflict(ownerId, 'review-note', conflictId));
  const shownRef = useRef(false);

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

  const trimmedNote = note.trim().slice(0, REVIEW_CONFIG.noteMaxChars);
  const copy = WEEKLY_REVIEW_COPY;

  return (
    <div
      id="battlefield-weekly-review-card"
      role="region"
      aria-labelledby="weekly-review-title"
      aria-describedby="weekly-review-description weekly-review-framing"
      className="surface-z1 border-standard radius-container p-4 text-role-primary shadow-raised"
      dir="rtl"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 radius-control surface-z2 text-role-secondary border-standard flex items-center justify-center shrink-0">
          <ClipboardList className="w-4 h-4 text-role-secondary" aria-hidden="true" />
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <h3 id="weekly-review-title" className="text-sm font-bold text-role-primary">
                {copy.titleFa}
              </h3>
              <p
                id="weekly-review-description"
                className="text-xs text-role-secondary leading-relaxed"
              >
                بازهٔ {formatPersianDate(periodStart, { short: true })} تا {formatPersianDate(periodEnd, { short: true })}: استاندارد{' '}
                {toPersianDigits(counts.standard)}، ناقص {toPersianDigits(counts.incomplete)}،
                ثبت‌نشده {toPersianDigits(counts.unlogged)}.
              </p>
              {meaningLine.trim() ? (
                <p className="text-xs text-role-secondary leading-relaxed">
                  معنا یا چرایی چرخه: {meaningLine.trim()}
                </p>
              ) : null}
              <p id="weekly-review-framing" className="text-xs text-role-secondary leading-relaxed">
                {copy.framingFa}
              </p>
            </div>
            <Button variant="ghost"
              type="button"
              onClick={onLater}
              className="w-11 h-11 min-w-11 min-h-11 flex items-center justify-center radius-control shrink-0 touch-manipulation focus-ring-tactical"
              title={copy.later.dismissTitleFa}
              aria-label={copy.later.dismissAriaFa}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>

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
          <TextArea
            id="weekly-review-note"
            value={note}
            onChange={(e) => {
              const next = e.target.value.slice(0, REVIEW_CONFIG.noteMaxChars);
              setNote(next);
              writeNamespacedDraft(ownerId, draftId, next);
              markFormDirty(draftId, next.trim().length > 0);
            }}
            rows={2}
            placeholder={copy.notePlaceholderFa}
          />

          <div className="flex flex-col gap-2" data-action-row="strategic-turn">
            <Button variant="secondary"
              type="button"
              onClick={() => {
                markFormDirty(draftId, false);
                writeNamespacedDraft(ownerId, draftId, '');
                onContinue(trimmedNote || undefined);
              }}
              className="min-h-11 w-full px-3 py-2 radius-control-sm inline-flex flex-col items-stretch justify-center gap-0.5 focus-ring-tactical"
            >
              <span className="text-xs font-bold whitespace-nowrap">{copy.continue.labelFa}</span>
              <span className="text-xs font-semibold text-role-secondary leading-relaxed">
                {copy.continue.explanationFa}
              </span>
            </Button>
            <Button variant="ghost"
              type="button"
              onClick={() => {
                markFormDirty(draftId, false);
                writeNamespacedDraft(ownerId, draftId, '');
                onAdjust(trimmedNote || undefined);
              }}
              className="min-h-11 w-full px-3 py-2 radius-control-sm inline-flex flex-col items-stretch justify-center gap-0.5 focus-ring-tactical"
            >
              <span className="text-xs font-semibold whitespace-nowrap">{copy.adjust.labelFa}</span>
              <span className="text-xs font-semibold text-role-secondary leading-relaxed">
                {copy.adjust.explanationFa}
              </span>
            </Button>
            <Button variant="ghost"
              type="button"
              onClick={() => {
                markFormDirty(draftId, false);
                onEnd(trimmedNote || undefined);
              }}
              className="min-h-11 w-full px-3 py-2 radius-control-sm inline-flex flex-col items-stretch justify-center gap-0.5 focus-ring-tactical"
            >
              <span className="text-xs font-semibold whitespace-nowrap">{copy.end.labelFa}</span>
              <span className="text-xs font-semibold text-role-secondary leading-relaxed">
                {copy.end.explanationFa}
              </span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
