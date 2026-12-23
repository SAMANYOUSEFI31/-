import React, { useEffect, useId, useState } from 'react';
import { CalendarRange, ImageIcon, X } from 'lucide-react';
import type { Cycle } from '../../../shared/types';
import { FOUNDATION_HABITS } from '../../../shared/engine/bushidoCalculations';
import type { MonthReport } from '../../../shared/engine/monthReport';
import type { MonthReviewTarget } from '../../../shared/engine/reviewEngine';
import { seasonStoryFileName, type SeasonStoryModel } from '../../../shared/engine/seasonStory';
import { SeasonStoryDialog } from '../story/SeasonStoryDialog';
import { seasonMonthNameFa } from '../../../shared/engine/seasonMonths';
import { isReviewNoteTooLong } from '../../../shared/config/reviewConfig';
import { MONTH_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { toPersianDigits as n } from '../../../shared/utils/numberUtils';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { trackProductEvent } from '../../shared/analytics';
import { Button, DialogBody, DialogHeader, List, ListRow, RowButton } from '../../design-system';
import { ReviewNoteField, TooLongNotice } from './ReviewNoteField';
import { PreviousMonthNote } from './PreviousMonthNote';
import { readMonthNote, writeMonthNote } from './monthReviewDraft';

export type MonthReviewDecision = 'continue' | 'adjust' | 'fresh' | 'close';

export interface MonthReviewProps {
  open: boolean;
  cycle: Cycle | null;
  target: MonthReviewTarget | null;
  report: MonthReport | null;
  /** The month before, for the two numbers side by side. */
  previousReport?: MonthReport | null;
  previousNote?: string | null;
  /** «کارت ماه»; null for a month with nothing logged. */
  story?: SeasonStoryModel | null;
  /** What going on opens, a finished sentence from src/app; null when the next month is open. */
  goOn?: { textFa: string; needsPass: boolean } | null;
  /** More than three days since the open end: what those days are; a fresh season is offered too. */
  gap?: { fromDay: number; toDay: number; logged: number; unlogged: number } | null;
  /** The season was closed here before; only going on is left to decide. */
  isClosed?: boolean;
  busy?: boolean;
  ownerId?: string | null;
  onDecide: (decision: MonthReviewDecision, note: string) => void;
  onClose: () => void;
}

const Section: React.FC<{ title: string; hint?: string; id: string; children: React.ReactNode }> = ({ title, hint, id, children }) => {
  const titleId = useId();
  return (
    <section id={id} aria-labelledby={titleId} className="space-y-2">
      <div className="space-y-1">
        <h3 id={titleId} className="text-sm font-bold text-role-primary">{title}</h3>
        {hint ? <p className="text-xs text-role-secondary leading-relaxed">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
};

const Row: React.FC<{ label: string; value: string; before?: string | null; child?: boolean }> = ({ label, value, before, child }) => (
  <ListRow className={`ds-row-item ds-row-static${child ? ' ds-list-row--child' : ''}`}>
    <span className={`${child ? 'ds-row-item__meta' : 'ds-row-item__title'} flex-1 text-start`}>{label}</span>
    {before ? <span className="ds-row-item__meta tabular-nums">{before}</span> : null}
    <span className={`${child ? 'ds-row-item__meta' : 'ds-row-item__value'} tabular-nums`}>{value}</span>
  </ListRow>
);

/**
 * «مرور ماه» (ADR-046 §3): what thirty days show and seven do not. Counts with their denominators,
 * never a grade or «بهتر شدی»; one optional question whose answer comes back next month; then the
 * decision. The report always comes before the way on, and going on and closing weigh the same
 * (ADR-047 §2).
 */
export const MonthReview: React.FC<MonthReviewProps> = ({
  open,
  cycle,
  target,
  report,
  previousReport = null,
  previousNote = null,
  story = null,
  goOn = null,
  gap = null,
  isClosed = false,
  busy = false,
  ownerId = null,
  onDecide,
  onClose,
}) => {
  const [note, setNote] = useState('');
  const [storyOpen, setStoryOpen] = useState(false);
  const cycleId = cycle?.id;
  const periodStart = target?.station.periodStart;

  useEffect(() => {
    setStoryOpen(false);
    if (!open || !cycleId || !periodStart) return;
    setNote(readMonthNote(ownerId, cycleId, periodStart));
    trackProductEvent({ name: 'review_shown', props: { scope: 'monthly', cycle_id_present: true } });
  }, [open, cycleId, periodStart, ownerId]);

  if (!cycle || !target || !report) return null;
  const { station, atOpenEnd } = target;
  const copy = MONTH_REVIEW_COPY;
  const tooLong = isReviewNoteTooLong(note);
  const { counts, mission } = report;
  const beforeName = seasonMonthNameFa(station.month - 1);
  const before = (value: number | undefined) => (previousReport && value !== undefined ? `${beforeName}: ${n(value)}` : null);
  const pillarTitle = (key: string) => FOUNDATION_HABITS.find((h) => h.key === key)?.titleFa ?? key;

  const goOnLabel = atOpenEnd ? copy.goOnFa : copy.continue.labelFa;
  const goOnText = goOn?.textFa ?? copy.continue.explanationFa;
  const gapText = gap
    ? ` روزهای ${n(gap.fromDay)} تا ${n(gap.toDay)} هم در این فصل می‌آیند: ${n(gap.logged)} ثبت‌شده، ${n(gap.unlogged)} ثبت‌نشده.`
    : '';
  const goOnChoice = { id: 'continue' as const, label: goOnLabel, text: goOnText + gapText };
  const freshChoice = { id: 'fresh' as const, label: copy.fresh.labelFa, text: goOn?.needsPass ? `${copy.fresh.explanationFa} ${copy.fresh.needsPassFa}` : copy.fresh.explanationFa };
  // Away for days: a fresh season comes first. Whoever kept logging sees their own season first.
  const forward = !gap || isClosed ? [goOnChoice] : gap.logged > gap.unlogged ? [goOnChoice, freshChoice] : [freshChoice, goOnChoice];
  const decisions: { id: MonthReviewDecision; label: string; text: string }[] = [
    ...forward,
    // Adjusting needs a season that goes on; with a purchase in between it would be a second errand.
    ...(!gap && !isClosed && !goOn?.needsPass ? [{ id: 'adjust' as const, label: copy.adjust.labelFa, text: copy.adjust.explanationFa }] : []),
    ...(isClosed ? [] : [{ id: 'close' as const, label: copy.close.labelFa, text: copy.close.explanationFa }]),
  ];

  return (
    <Dialog open={open} onClose={busy ? () => {} : onClose} isBusy={busy} size="md" titleId="month-review-title" descriptionId="month-review-period">
      <div className="flex flex-col min-h-0 flex-1" dir="rtl">
        <DialogHeader
          titleId="month-review-title"
          title={`مرور ${seasonMonthNameFa(station.month)}`}
          icon={<CalendarRange aria-hidden="true" />}
          descriptionId="month-review-period"
          description={
            <>
              فصل «{cycle.title}»، {formatPersianDate(station.periodStart, { short: true })} تا {formatPersianDate(station.periodEnd, { short: true })}
            </>
          }
          trailing={
            <Button variant="icon" id="month-review-close" onClick={onClose} disabled={busy} title="بستن" aria-label="بستن">
              <X aria-hidden="true" />
            </Button>
          }
        />
        <DialogBody className="overflow-y-auto overscroll-contain">
          <PreviousMonthNote note={previousNote} />

          {report.loggedDays === 0 ? (
            <p id="month-review-empty" className="text-sm text-role-secondary leading-relaxed">
              در این {n(report.totalDays)} روز، روزی ثبت نشد.
            </p>
          ) : (
            <>
              <Section id="month-review-days" title={`روزها، از ${n(report.totalDays)} روز`}>
                <List aria-label="روزهای ماه">
                  <Row label="روز استاندارد" value={n(counts.standard)} before={before(previousReport?.counts.standard)} />
                  {/* Without a mission no day could be one, so a zero would say nothing true. */}
                  {counts.mastery > 0 || mission.length > 0 ? (
                    <Row child label="روز پیشرو" value={n(counts.mastery)} before={before(previousReport?.counts.mastery)} />
                  ) : null}
                  <Row label="روز ناقص" value={n(counts.incomplete)} before={before(previousReport?.counts.incomplete)} />
                  <Row label="ثبت‌نشده" value={n(counts.unlogged)} before={before(previousReport?.counts.unlogged)} />
                </List>
              </Section>

              <Section id="month-review-pillars" title={`پایه‌ها، از ${n(report.totalDays)} روز`}>
                <List aria-label="پایه‌های ماه">
                  {report.pillars.map((p, i) => (
                    <Row key={p.key} label={pillarTitle(p.key)} value={n(p.done)} before={before(previousReport?.pillars[i]?.done)} />
                  ))}
                </List>
              </Section>

              {counts.incomplete > 0 ? (
                <Section
                  id="month-review-reasons"
                  title="علت‌ها"
                  hint={
                    report.daysWithReason > 0
                      ? `از ${n(counts.incomplete)} روز ناقص، ${n(report.daysWithReason)} روز علت دارد.`
                      : `برای ${n(counts.incomplete)} روز ناقص علتی ثبت نشده است.`
                  }
                >
                  {report.reasons.length > 0 ? (
                    <List aria-label="علت‌های ثبت‌شده">
                      {report.reasons.map((r) => (
                        <Row key={r.reason} label={r.reason} value={`${n(r.days)} روز`} />
                      ))}
                    </List>
                  ) : null}
                </Section>
              ) : null}
            </>
          )}

          {mission.length > 0 ? (
            <Section id="month-review-mission" title="مأموریت این فصل" hint="روزهای انجام‌شده از روزهای برنامه‌ریزی‌شدهٔ همین ماه.">
              <List aria-label="گام‌های مأموریت">
                {mission.map((row) => (
                  <Row key={row.habitId} label={row.title} value={`${n(row.done)} از ${n(row.planned)}`} />
                ))}
              </List>
            </Section>
          ) : null}

          {story ? (
            <Button variant="secondary" type="button" id="month-review-story-btn" className="self-start" onClick={() => setStoryOpen(true)}>
              <ImageIcon aria-hidden="true" />
              <span>کارت ماه</span>
            </Button>
          ) : null}

          {isClosed ? null : (
            <>
              <ReviewNoteField
                id="month-review-note"
                value={note}
                onChange={(value) => {
                  setNote(value);
                  writeMonthNote(ownerId, cycle.id, { periodStart: station.periodStart, note: value });
                }}
                label={copy.questionFa}
              />
              <TooLongNotice id="month-review-too-long" labels={tooLong ? [copy.questionFa] : []} />
            </>
          )}
          <div className="flex flex-col gap-2" data-action-row="month-review">
            {decisions.map((d) => (
              <RowButton
                layout="detail"
                key={d.id}
                id={`month-review-${d.id}-btn`}
                disabled={busy || tooLong}
                aria-busy={(busy && d.id === 'continue') || undefined}
                onClick={() => onDecide(d.id, note.trim())}
              >
                <span className="text-xs font-bold whitespace-nowrap">{d.label}</span>
                <span className="text-xs font-semibold leading-relaxed opacity-90">{d.text}</span>
              </RowButton>
            ))}
          </div>
        </DialogBody>
      </div>
      <SeasonStoryDialog
        open={open && storyOpen}
        model={story}
        titleFa="کارت ماه"
        fileName={seasonStoryFileName(cycle, station.month)}
        onClose={() => setStoryOpen(false)}
      />
    </Dialog>
  );
};
