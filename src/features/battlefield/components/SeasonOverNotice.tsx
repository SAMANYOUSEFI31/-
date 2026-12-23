import React from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../../../shared/types';
import { seasonCoveringDate } from '../../../../shared/engine/cycleDayRange';
import { findLiveCycleOtherThan } from '../../../../shared/engine/cycleEnd';
import { seasonMonthNameFa, seasonMonthOf } from '../../../../shared/engine/seasonMonths';
import { MONTH_REVIEW_COPY } from '../../../../shared/config/reviewStrategicTurnCopy';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import { Button } from '../../../design-system';
import { InlineNotice } from '../../../shared/components/feedback/InlineNotice';

/**
 * Where a day written now is counted, once the viewed season is over (ADR-046 §4). Nothing is
 * locked: the line only says which season owns the day, if any.
 */
export function seasonOverLine(cycle: Cycle, cycles: Cycle[], today: string, canGoOn = false): string {
  const owner = seasonCoveringDate(cycles, today);
  if (owner?.id === cycle.id) return 'امروز روز آخر این فصل است و ثبتش باز می‌ماند.';
  if (owner) return `ثبت امروز در فصل «${owner.title}» شمرده می‌شود.`;
  if (canGoOn) return 'ثبت امروز باز است و اگر فصل را ادامه بدهی، در همین فصل شمرده می‌شود.';
  const next = findLiveCycleOtherThan(cycles, cycle.id, today);
  return next
    ? `ثبت امروز باز است، ولی تا شروع فصل «${next.title}» در ${formatPersianDate(next.startDate, { short: true })} در هیچ فصلی شمرده نمی‌شود.`
    : 'ثبت امروز باز است، ولی این روزها فعلاً در هیچ فصلی شمرده نمی‌شوند.';
}

export interface SeasonOverNoticeProps {
  cycle: Cycle;
  cycles: Cycle[];
  today: string;
  onSelectCycle?: (cycle: Cycle) => void;
  onOpenCreateCycle?: () => void;
  /** Set while the season's next month can still be opened (ADR-047 §2). */
  onOpenMonthReview?: () => void;
}

export const SeasonOverNotice: React.FC<SeasonOverNoticeProps> = ({
  cycle,
  cycles,
  today,
  onSelectCycle,
  onOpenCreateCycle,
  onOpenMonthReview,
}) => {
  const other = findLiveCycleOtherThan(cycles, cycle.id, today);
  return (
    <InlineNotice
      id="battlefield-season-over-banner"
      icon={Flag}
      title={
        cycle.reportRead
          ? 'این فصل تکمیل شد'
          : onOpenMonthReview
            ? `${seasonMonthNameFa(seasonMonthOf(cycle.startDate, cycle.endDate))} تمام شد`
            : 'دورهٔ این فصل تمام شد'
      }
      action={
        onOpenMonthReview && !cycle.reportRead ? (
          <Button variant="primary" id="battlefield-season-over-month-btn" onClick={onOpenMonthReview}>
            {MONTH_REVIEW_COPY.titleFa}
          </Button>
        ) : other && onSelectCycle ? (
          <Button variant="primary" id="battlefield-season-over-go-btn" onClick={() => onSelectCycle(other)}>
            {other.startDate <= today ? 'رفتن به فصل فعال' : 'دیدن فصل بعد'}
          </Button>
        ) : !other && onOpenCreateCycle ? (
          <div className="flex flex-col gap-4 sm:max-w-xs">
            <Button variant="primary" id="battlefield-season-over-start-btn" fullWidth onClick={onOpenCreateCycle}>
              شروع فصل
            </Button>
            {onOpenMonthReview ? (
              <Button variant="secondary" id="battlefield-season-over-go-on-btn" fullWidth onClick={onOpenMonthReview}>
                {MONTH_REVIEW_COPY.goOnFa}
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      {seasonOverLine(cycle, cycles, today, Boolean(onOpenMonthReview))}
    </InlineNotice>
  );
};
