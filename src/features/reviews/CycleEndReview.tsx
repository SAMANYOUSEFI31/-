import React, { useEffect, useMemo, useState } from 'react';
import { Flag } from 'lucide-react';
import type { Cycle, DailyLog, Review } from '../../../shared/types';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { REVIEW_CONFIG } from '../../../shared/config/reviewConfig';
import { CYCLE_END_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';
import { summarizeCycleEnd, type CycleEndDecision } from '../../../shared/engine/cycleEnd';
import { trackProductEvent } from '../../shared/analytics';

import { Button, TextArea } from '../../design-system';
export interface CycleEndReviewProps {
  open: boolean;
  cycle: Cycle | null;
  logs: DailyLog[];
  logicalToday: string;
  /** Saved review for this cycle: the dialog is read-only. */
  savedReview?: Review | null;
  onClose: () => void;
  onDecide: (cycle: Cycle, decision: CycleEndDecision, note?: string) => void;
}

const DECISION_LABEL: Record<string, string> = {
  continue: CYCLE_END_REVIEW_COPY.continue.labelFa,
  adjust: CYCLE_END_REVIEW_COPY.adjust.labelFa,
  stop: CYCLE_END_REVIEW_COPY.stop.labelFa,
};

/**
 * «مرور پایان چرخه» (ADR-025): honest counts, an optional note, three decisions.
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
}) => {
  const [note, setNote] = useState('');
  const [happened, setHappened] = useState('');
  const [control, setControl] = useState('');
  const [change, setChange] = useState('');
  const readOnly = Boolean(savedReview) || Boolean(cycle?.isArchived);

  useEffect(() => {
    if (!open) return;
    setNote('');
    setHappened('');
    setControl('');
    setChange('');
    if (!readOnly) {
      trackProductEvent({ name: 'review_shown', props: { scope: 'cycle_end', cycle_id_present: true } });
    }
  }, [open, cycle?.id, readOnly]);

  const summary = useMemo(
    () => (cycle ? summarizeCycleEnd(cycle, logs, logicalToday) : null),
    [cycle, logs, logicalToday]
  );

  if (!cycle || !summary) return null;
  const copy = CYCLE_END_REVIEW_COPY;
  const composedNote = [happened.trim(), control.trim(), change.trim(), note.trim()]
    .filter(Boolean)
    .join('\n')
    .slice(0, REVIEW_CONFIG.noteMaxChars);
  const trimmedNote = composedNote;
  const n = (v: number) => toPersianDigits(v);

  const rows: { label: string; value: number; sub?: boolean }[] = [
    { label: 'روز استاندارد', value: summary.standard },
    { label: 'با کمال تعهد', value: summary.perfect, sub: true },
    { label: 'روز ناقص', value: summary.incomplete },
    { label: 'مرورشده', value: summary.reviewed, sub: true },
    { label: 'ثبت‌نشده', value: summary.unlogged },
  ];

  return (
    <Dialog open={open} onClose={onClose} size="md" titleId="cycle-end-review-title" descriptionId="cycle-end-review-period">
      <div className="flex flex-col min-h-0 flex-1" dir="rtl">
        <div className="px-5 pt-5 pb-3 flex items-start gap-3 border-b border-subtle shrink-0">
          <span className="inline-flex h-[1lh] w-[1lh] shrink-0 items-center justify-center">
            <Flag className="w-5 h-5 text-role-secondary" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <h2 id="cycle-end-review-title" className="text-base font-bold text-role-primary leading-snug">
              {copy.titleFa}
            </h2>
            <p id="cycle-end-review-period" className="text-xs text-role-secondary leading-relaxed" style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}>
              «{cycle.title}»، {formatPersianDate(cycle.startDate, { short: true })} تا {formatPersianDate(cycle.endDate, { short: true })}
              {cycle.endedEarlyAt ? ' (پایان زودهنگام)' : ''}
            </p>
          </div>
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto overscroll-contain">
          {summary.loggedDays === 0 ? (
            <p className="text-sm text-role-secondary leading-relaxed">
              در این {n(summary.totalDays)} روز، روزی ثبت نشد.
            </p>
          ) : (
            <dl className="surface-z0 border-standard radius-container p-4 space-y-2 text-sm" aria-label={`${n(summary.totalDays)} روز`}>
              <div className="flex items-baseline justify-between gap-3 text-role-primary font-bold">
                <dt>کل روزها</dt>
                <dd className="tabular-nums">{n(summary.totalDays)}</dd>
              </div>
              {rows.map((r) => (
                <div
                  key={r.label}
                  className={`flex items-baseline justify-between gap-3 ${r.sub ? 'ps-4 text-xs text-role-muted' : 'text-role-secondary'}`}
                >
                  <dt>{r.label}</dt>
                  <dd className="tabular-nums">{n(r.value)}</dd>
                </div>
              ))}
            </dl>
          )}

          {readOnly ? (
            savedReview ? (
              <div className="space-y-2 text-xs text-role-secondary leading-relaxed">
                <p>
                  تصمیم: <span className="font-bold text-role-primary">{DECISION_LABEL[savedReview.decision] || savedReview.decision}</span>
                </p>
                {savedReview.note ? (
                  <p style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}>{savedReview.note}</p>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-role-muted leading-relaxed">برای این چرخه مروری ثبت نشده است.</p>
            )
          ) : (
            <>
              <TextArea
                id="cycle-end-review-happened"
                value={happened}
                onChange={(e) => setHappened(e.target.value.slice(0, REVIEW_CONFIG.noteMaxChars))}
                rows={2}
                placeholder={copy.questionHappenedFa}
                aria-label={copy.questionHappenedFa}
                style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
              />
              <TextArea
                id="cycle-end-review-control"
                value={control}
                onChange={(e) => setControl(e.target.value.slice(0, REVIEW_CONFIG.noteMaxChars))}
                rows={2}
                placeholder={copy.questionControlFa}
                aria-label={copy.questionControlFa}
                style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
              />
              <TextArea
                id="cycle-end-review-change"
                value={change}
                onChange={(e) => setChange(e.target.value.slice(0, REVIEW_CONFIG.noteMaxChars))}
                rows={2}
                placeholder={copy.questionChangeFa}
                aria-label={copy.questionChangeFa}
                style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
              />
              <TextArea
                id="cycle-end-review-note"
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, REVIEW_CONFIG.noteMaxChars))}
                rows={2}
                placeholder={copy.notePlaceholderFa}
                aria-label={copy.notePlaceholderFa}
                
                style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
              />
              <div className="flex flex-col gap-2" data-action-row="cycle-end">
                {([copy.continue, copy.adjust, copy.stop] as const).map((opt) => (
                  <Button
                    key={opt.id}
                    variant={opt.id === 'continue' ? 'primary' : opt.id === 'adjust' ? 'secondary' : 'ghost'}
                    onClick={() => onDecide(cycle, opt.id, trimmedNote || undefined)}
                    className={`min-h-11 w-full px-3 py-2 radius-control-sm inline-flex flex-col items-stretch justify-center gap-0.5 focus-ring-tactical`}
                  >
                    <span className="text-xs font-bold whitespace-nowrap">{opt.labelFa}</span>
                    <span className="text-xs font-semibold leading-relaxed opacity-90">{opt.explanationFa}</span>
                  </Button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
};
