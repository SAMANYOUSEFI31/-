import React, { useEffect, useMemo, useState } from 'react';
import { Flag } from 'lucide-react';
import type { Cycle, DailyLog, Review } from '../../types';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { formatPersianDate } from '../../shared/utils/dateUtils';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { REVIEW_CONFIG } from '../../config/reviewConfig';
import { CYCLE_END_REVIEW_COPY } from '../../config/reviewStrategicTurnCopy';
import { summarizeCycleEnd, type CycleEndDecision } from '../../engine/cycleEnd';
import { trackProductEvent } from '../../shared/analytics';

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
  const readOnly = Boolean(savedReview) || Boolean(cycle?.isArchived);

  useEffect(() => {
    if (!open) return;
    setNote('');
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
  const trimmedNote = note.trim().slice(0, REVIEW_CONFIG.noteMaxChars);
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
            <dl className="surface-z0 border-standard radius-container p-3.5 space-y-1.5 text-sm" aria-label={`${n(summary.totalDays)} روز`}>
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
              <div className="space-y-1.5 text-xs text-role-secondary leading-relaxed">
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
              <textarea
                id="cycle-end-review-note"
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, REVIEW_CONFIG.noteMaxChars))}
                rows={2}
                placeholder={copy.notePlaceholderFa}
                aria-label={copy.notePlaceholderFa}
                className="w-full surface-z2 border-standard focus:border-standard focus-ring-neutral radius-control p-2.5 text-xs text-role-primary focus:outline-none resize-none leading-relaxed"
                style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
              />
              <div className="flex flex-col gap-1.5" data-action-row="cycle-end">
                {([copy.continue, copy.adjust, copy.stop] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onDecide(cycle, opt.id, trimmedNote || undefined)}
                    className={`${opt.id === 'continue' ? 'btn-contract-primary' : opt.id === 'adjust' ? 'btn-contract-secondary' : 'btn-contract-ghost'} min-h-11 w-full px-3 py-2 radius-control-sm inline-flex flex-col items-stretch justify-center gap-0.5 focus-ring-tactical`}
                  >
                    <span className="text-xs font-bold whitespace-nowrap">{opt.labelFa}</span>
                    <span className="text-xs font-semibold leading-relaxed opacity-90">{opt.explanationFa}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
};
