import React from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../../shared/types';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { CYCLE_END_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';

import { Button, DueCard } from '../../design-system';
export interface CycleEndDueCardProps {
  cycle: Cycle;
  /** Logical today: says where today's log goes once the season's last day has passed. */
  today: string;
  onOpen: () => void;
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
 */
export const CycleEndDueCard: React.FC<CycleEndDueCardProps> = ({ cycle, today, onOpen }) => (
  <DueCard
    id="battlefield-cycle-end-card"
    titleId="cycle-end-due-title"
    icon={<Flag />}
    title={cycle.endedEarlyAt ? 'این فصل زودتر بسته شد' : 'دورهٔ این فصل تمام شد'}
    description={<p>{cycleEndDueLine(cycle, today)}</p>}
  >
    <div className="ds-due-card__actions">
      <Button variant="primary" onClick={onOpen}>
        {CYCLE_END_REVIEW_COPY.titleFa}
      </Button>
    </div>
  </DueCard>
);
