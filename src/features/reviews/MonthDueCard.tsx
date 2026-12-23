import React from 'react';
import { CalendarRange } from 'lucide-react';
import type { Cycle } from '../../../shared/types';
import type { MonthStation } from '../../../shared/engine/reviewEngine';
import { seasonMonthEnd, seasonMonthNameFa } from '../../../shared/engine/seasonMonths';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { MONTH_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';
import { Button, DueCard } from '../../design-system';

/** «ماه اول تمام شد»; a free month cut short by its window did not end, its open days did. */
export function monthEndedTitleFa(cycle: Pick<Cycle, 'startDate'>, station: MonthStation): string {
  return station.periodEnd < seasonMonthEnd(cycle.startDate, station.month)
    ? 'روزهای باز این فصل تمام شد'
    : `${seasonMonthNameFa(station.month)} تمام شد`;
}

export interface MonthDueCardProps {
  cycle: Cycle;
  station: MonthStation;
  /** The season stops here until the user goes on or closes it. */
  atOpenEnd: boolean;
  onOpen: () => void;
  onLater: () => void;
}

/**
 * Battlefield due layer of a finished month (ADR-046 §3, ADR-047 §2). An invitation to the report;
 * a pass is never mentioned here, because the report comes before any word about buying.
 */
export const MonthDueCard: React.FC<MonthDueCardProps> = ({ cycle, station, atOpenEnd, onOpen, onLater }) => (
  <DueCard
    id="battlefield-month-review-card"
    titleId="month-review-due-title"
    icon={<CalendarRange />}
    title={monthEndedTitleFa(cycle, station)}
    meta={
      <>
        {formatPersianDate(station.periodStart, { short: true })} تا {formatPersianDate(station.periodEnd, { short: true })}
      </>
    }
    description={
      <p>
        {atOpenEnd
          ? 'اول ببین این ماه چطور گذشت، بعد تصمیم بگیر. ثبت امروز باز است و اگر فصل را ادامه بدهی، در همین فصل شمرده می‌شود.'
          : 'ببین این ماه چطور گذشت و برای ماه بعد تصمیم بگیر.'}
      </p>
    }
    dismiss={{
      label: MONTH_REVIEW_COPY.later.dismissAriaFa,
      title: MONTH_REVIEW_COPY.later.dismissTitleFa,
      onDismiss: onLater,
    }}
  >
    <div className="ds-due-card__actions">
      <Button variant="primary" id="month-review-open" onClick={onOpen}>
        {MONTH_REVIEW_COPY.titleFa}
      </Button>
    </div>
  </DueCard>
);
