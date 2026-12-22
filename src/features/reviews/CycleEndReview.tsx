import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Flag, ImageIcon } from 'lucide-react';
import type { Cycle, DailyLog, Review } from '../../../shared/types';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { isReviewNoteTooLong } from '../../../shared/config/reviewConfig';
import { CYCLE_END_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';
import { summarizeCycleEnd, type CycleEndDecision } from '../../../shared/engine/cycleEnd';
import { composeCycleEndNote } from '../../../shared/engine/cycleEndNote';
import { openSeasonDays } from '../../../shared/engine/seasonLastDays';
import { useGoalFocus } from '../goals/GoalFocusContext';
import { seasonDays, seasonGoalsSentenceFa, summarizeSeasonGoals } from '../../../shared/engine/seasonDays';
import { SeasonTrail } from '../../shared/components/scene/SeasonTrail';
import { buildSeasonStory, seasonStoryFileName } from '../../../shared/engine/seasonStory';
import { SeasonStoryDialog } from '../story/SeasonStoryDialog';
import { trackProductEvent } from '../../shared/analytics';
import { InlineNotice, InlineNoticeAction } from '../../shared/components/feedback/InlineNotice';
import { ReviewNoteField, TooLongNotice } from './ReviewNoteField';
import {
  EMPTY_CYCLE_END_ANSWERS,
  clearCycleEndDraft,
  readCycleEndDraft,
  writeCycleEndDraft,
  type CycleEndAnswers,
} from './cycleEndDraft';

import { Button, RowButton, DialogHeader, DialogBody, List, ListRow } from '../../design-system';
export interface CycleEndReviewProps {
  open: boolean;
  cycle: Cycle | null;
  logs: DailyLog[];
  logicalToday: string;
  /** Saved review for this cycle: the dialog is read-only. */
  savedReview?: Review | null;
  onClose: () => void;
  onDecide: (cycle: Cycle, decision: CycleEndDecision, note?: string) => void;
  /** Goals for the one-line goal summary (PRD 3.2); same sentence as «مسیر». */
  goals?: ReadonlyArray<{ startDate: string; endDate: string; status: string }>;
  /** Owner of the unsent answers (cycleEndDraft.ts). */
  ownerId?: string | null;
  /** Leaves the review for a day of this season that can still be logged; the answers stay. */
  onLogDay?: (date: string) => void;
}

const DECISION_LABEL: Record<string, string> = {
  continue: CYCLE_END_REVIEW_COPY.continue.labelFa,
  adjust: CYCLE_END_REVIEW_COPY.adjust.labelFa,
  stop: CYCLE_END_REVIEW_COPY.stop.labelFa,
};

/**
 * «مرور پایان فصل» (ADR-025): honest counts, an optional note, three decisions.
 * Counts only; nothing here grades the user. Saving archives the cycle (App).
 */
export const CycleEndReview: React.FC<CycleEndReviewProps> = ({
  open,
  cycle,
  logs,
  logicalToday,
  savedReview = null,
  onClose,
  onDecide,
  goals = [],
  ownerId = null,
  onLogDay,
}) => {
  const [answers, setAnswers] = useState<CycleEndAnswers>(EMPTY_CYCLE_END_ANSWERS);
  const readOnly = Boolean(savedReview) || Boolean(cycle?.isArchived);

  useEffect(() => {
    if (!open) return;
    setAnswers(cycle && !readOnly ? readCycleEndDraft(ownerId, cycle.id) : EMPTY_CYCLE_END_ANSWERS);
    if (!readOnly) {
      trackProductEvent({ name: 'review_shown', props: { scope: 'cycle_end', cycle_id_present: true } });
    }
  }, [open, cycle?.id, readOnly, ownerId]);

  const goalFocus = useGoalFocus();
  const summary = useMemo(
    () => (cycle ? summarizeCycleEnd(cycle, logs, logicalToday, goalFocus) : null),
    [cycle, logs, logicalToday, goalFocus]
  );

  const trailDays = useMemo(
    () => (cycle ? seasonDays(cycle, logs, logicalToday, goalFocus) : []),
    [cycle, logs, logicalToday, goalFocus]
  );

  const story = useMemo(
    () => (cycle ? buildSeasonStory(cycle, logs, [cycle], logicalToday, goalFocus) : null),
    [cycle, logs, logicalToday, goalFocus]
  );
  const [storyOpen, setStoryOpen] = useState(false);

  if (!cycle || !summary) return null;
  const goalsLine = seasonGoalsSentenceFa(summarizeSeasonGoals(goals, cycle));
  const copy = CYCLE_END_REVIEW_COPY;
  const fields: { key: keyof CycleEndAnswers; label: string }[] = [
    { key: 'happened', label: copy.questionHappenedFa },
    { key: 'control', label: copy.questionControlFa },
    { key: 'change', label: copy.questionChangeFa },
    { key: 'note', label: copy.notePlaceholderFa },
  ];
  const composedNote = composeCycleEndNote(fields.map((f) => ({ question: f.label, answer: answers[f.key] })));
  const tooLong = fields.filter((f) => isReviewNoteTooLong(answers[f.key])).map((f) => f.label);
  const setAnswer = (key: keyof CycleEndAnswers, value: string) => {
    const next = { ...answers, [key]: value };
    setAnswers(next);
    writeCycleEndDraft(ownerId, cycle.id, next);
  };
  const decide = (decision: CycleEndDecision) => {
    onDecide(cycle, decision, composedNote || undefined);
    clearCycleEndDraft(ownerId, cycle.id);
  };
  const unloggedDay = onLogDay
    ? openSeasonDays(cycle, logs, logicalToday).find((d) => d.state === 'unlogged')
    : undefined;
  const n = (v: number) => toPersianDigits(v);

  const rows: { label: string; value: number; sub?: boolean }[] = [
    { label: 'روز استاندارد', value: summary.standard },
    { label: 'روز پیشرو', value: summary.mastery, sub: true },
    { label: 'روز ناقص', value: summary.incomplete },
    { label: 'مرورشده', value: summary.reviewed, sub: true },
    ...(summary.capacityDrop > 0 ? [{ label: 'با افت ظرفیت', value: summary.capacityDrop, sub: true }] : []),
    { label: 'ثبت‌نشده', value: summary.unlogged },
  ];

  return (
    <Dialog open={open} onClose={onClose} size="md" titleId="cycle-end-review-title" descriptionId="cycle-end-review-period">
      <div className="flex flex-col min-h-0 flex-1" dir="rtl">
        {/* Signature moment (ADR-039 §8, «غروب»): the whole trail walked, the sun low beyond the pass. */}
        <DialogHeader
          titleId="cycle-end-review-title"
          title={copy.titleFa}
          icon={<Flag aria-hidden="true" />}
          descriptionId="cycle-end-review-period"
          description={
            <>
              فصل «{cycle.title}»، {formatPersianDate(cycle.startDate, { short: true })} تا {formatPersianDate(cycle.endDate, { short: true })}
              {cycle.endedEarlyAt ? ' (پایان زودهنگام)' : ''}
            </>
          }
          visual={<SeasonTrail days={trailDays} moment="dusk" surface="nested" fadeStart={false} fit="band" />}
        />

        <DialogBody className="overflow-y-auto overscroll-contain">
          {summary.loggedDays === 0 ? (
            <p className="text-sm text-role-secondary leading-relaxed">
              در این {n(summary.totalDays)} روز، روزی ثبت نشد.
            </p>
          ) : (
            <List aria-label={`${n(summary.totalDays)} روز`} id="cycle-end-review-counts">
              <ListRow className="ds-row-item ds-row-static">
                <span className="ds-row-item__title flex-1 text-start">کل روزها</span>
                <span className="ds-row-item__value">{n(summary.totalDays)}</span>
              </ListRow>
              {rows.map((r) => (
                <ListRow key={r.label} className={`ds-row-item ds-row-static${r.sub ? ' ds-list-row--child' : ''}`}>
                  <span className={`${r.sub ? 'ds-row-item__meta' : 'ds-row-item__title'} flex-1 text-start`}>{r.label}</span>
                  <span className={r.sub ? 'ds-row-item__meta' : 'ds-row-item__value'}>{n(r.value)}</span>
                </ListRow>
              ))}
            </List>
          )}

          <p className="text-sm text-role-secondary leading-relaxed" id="cycle-end-review-goals">{goalsLine}</p>

          {story ? (
            <Button variant="secondary" type="button" id="cycle-end-review-story-btn" className="self-start" onClick={() => setStoryOpen(true)}>
              <ImageIcon aria-hidden="true" />
              <span>کارت فصل</span>
            </Button>
          ) : null}

          {readOnly ? (
            savedReview ? (
              <div className="space-y-2 text-xs text-role-secondary leading-relaxed">
                <p>
                  تصمیم: <span className="font-bold text-role-primary">{DECISION_LABEL[savedReview.decision] || savedReview.decision}</span>
                </p>
                {savedReview.note ? (
                  <p id="cycle-end-review-saved-note" className="whitespace-pre-line" style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}>
                    {savedReview.note}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-role-muted leading-relaxed">برای این فصل مروری ثبت نشده است.</p>
            )
          ) : (
            <>
              {fields.map((f) => (
                <ReviewNoteField
                  key={f.key}
                  id={`cycle-end-review-${f.key}`}
                  value={answers[f.key]}
                  onChange={(value) => setAnswer(f.key, value)}
                  label={f.label}
                />
              ))}
              {unloggedDay && onLogDay ? (
                <InlineNotice
                  id="cycle-end-review-open-day"
                  icon={CalendarClock}
                  title={<>{formatPersianDate(unloggedDay.date, { short: true })} هنوز ثبت نشده.</>}
                  action={
                    <InlineNoticeAction type="button" onClick={() => onLogDay(unloggedDay.date)}>
                      ثبت آن روز
                    </InlineNoticeAction>
                  }
                >
                  با ثبت این مرور، فصل بایگانی می‌شود و آن روز بسته می‌ماند.
                </InlineNotice>
              ) : null}
              <TooLongNotice id="cycle-end-review-too-long" labels={tooLong} />
              <div className="flex flex-col gap-2" data-action-row="cycle-end">
                {([copy.continue, copy.adjust, copy.stop] as const).map((opt) => (
                  <RowButton layout="detail"
                    key={opt.id}
                    disabled={tooLong.length > 0}
                    onClick={() => decide(opt.id)}
                  >
                    <span className="text-xs font-bold whitespace-nowrap">{opt.labelFa}</span>
                    <span className="text-xs font-semibold leading-relaxed opacity-90">{opt.explanationFa}</span>
                  </RowButton>
                ))}
              </div>
            </>
          )}
        </DialogBody>
      </div>
      <SeasonStoryDialog open={storyOpen} model={story} fileName={seasonStoryFileName(cycle)} onClose={() => setStoryOpen(false)} />
    </Dialog>
  );
};
