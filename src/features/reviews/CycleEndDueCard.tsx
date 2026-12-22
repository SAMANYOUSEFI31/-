import React from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../../shared/types';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { CYCLE_END_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';
import type { OpenSeasonDay } from '../../../shared/engine/seasonLastDays';

import { Button, DueCard } from '../../design-system';
export interface CycleEndDueCardProps {
  cycle: Cycle;
  /** Logical today: says where today's log goes once the season's last day has passed. */
  today: string;
  /** Newest past day of the season still open for logging (`openSeasonDays`), if any. */
  openDay?: OpenSeasonDay;
  onOpen: () => void;
  onSelectDate: (date: string) => void;
}

/**
 * The card's one line (Gemini audit item 10). Today is open either way; after the last day it is
 * no longer this season's (ADR-039 §7: a day belongs to the season whose range covers it), so the
 * line says where it goes. An early end makes today the last day, so today is still this season's.
 */
export function cycleEndDueLine(cycle: Pick<Cycle, 'title' | 'endDate'>, today: string): string {
  const head = `«${cycle.title}» تا ${formatPersianDate(cycle.endDate, { short: true })}.`;
  if (today > cycle.endDate) {
    return `${head} امروز دیگر جزو این فصل نیست؛ ثبتش باز است و اگر فصل بعد را از امروز یا زودتر شروع کنی، در آن شمرده می‌شود.`;
  }
  return `${head} ثبت امروز باز است؛ مرور هر وقت آماده بودی.`;
}

/**
 * Battlefield due layer «پایان فصل» (ADR-025; PRD 2.3: first in the queue once the period is over).
 * An invitation, not a gate: today's pillars stay open next to it (five-wave plan ت۷).
 * ADR-042 §3: saving the review closes the season's days, so an unlogged day still in the window
 * leads and an incomplete one is one tap away. The day's own view has the tiles; none here.
 */
export const CycleEndDueCard: React.FC<CycleEndDueCardProps> = ({ cycle, today, openDay, onOpen, onSelectDate }) => {
  const isLogFirst = openDay?.state === 'unlogged';
  const review = (
    <Button variant={isLogFirst ? 'secondary' : 'primary'} onClick={onOpen}>
      {CYCLE_END_REVIEW_COPY.titleFa}
    </Button>
  );
  const day = openDay ? (
    <Button
      id="cycle-end-open-day-btn"
      variant={isLogFirst ? 'primary' : 'secondary'}
      onClick={() => onSelectDate(openDay.date)}
    >
      {isLogFirst ? 'ثبت' : 'دیدن'}{' '}
      {openDay.date === cycle.endDate ? 'روز آخر' : formatPersianDate(openDay.date, { short: true })}
    </Button>
  ) : null;
  return (
    <DueCard
      id="battlefield-cycle-end-card"
      titleId="cycle-end-due-title"
      icon={<Flag />}
      title={cycle.endedEarlyAt ? 'این فصل زودتر بسته شد' : 'دورهٔ این فصل تمام شد'}
      description={<p>{cycleEndDueLine(cycle, today)}</p>}
    >
      <div className="ds-due-card__actions">
        {isLogFirst ? <>{day}{review}</> : <>{review}{day}</>}
      </div>
    </DueCard>
  );
};
