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
  /** The season that covers today, when it is another one. */
  todaySeason?: Pick<Cycle, 'id' | 'title'>;
  onOpen: () => void;
  /** «بعداً»: hides the card for REVIEW_CONFIG.cycleEndSnoozeHours. */
  onLater: () => void;
}

/**
 * The card's one line (Gemini audit item 10). Today is open either way; after the last day it is
 * no longer this season's (ADR-039 §7: a day belongs to the season whose range covers it), so the
 * line says where it goes. An early end makes today the last day, so today is still this season's.
 */
export function cycleEndDueLine(
  cycle: Pick<Cycle, 'id' | 'title' | 'endDate'>,
  today: string,
  todaySeason?: Pick<Cycle, 'id' | 'title'>
): string {
  const head = `«${cycle.title}» تا ${formatPersianDate(cycle.endDate, { short: true })}.`;
  if (todaySeason && todaySeason.id !== cycle.id) {
    return `${head} ثبت امروز در فصل «${todaySeason.title}» شمرده می‌شود.`;
  }
  if (today > cycle.endDate) {
    return `${head} امروز دیگر جزو این فصل نیست؛ ثبتش باز است و اگر فصل بعد را از امروز یا زودتر شروع کنی، در آن شمرده می‌شود.`;
  }
  return `${head} ثبت امروز باز است؛ مرور هر وقت آماده بودی.`;
}

/**
 * Battlefield due layer «پایان فصل» (ADR-025, ADR-046 §4–§5). An invitation, not a gate: the
 * review locks no day, so the season's last days need no button of their own here (yesterday has
 * its own card first in the queue), and the card can be put off like the other reviews.
 */
export const CycleEndDueCard: React.FC<CycleEndDueCardProps> = ({ cycle, today, todaySeason, onOpen, onLater }) => (
  <DueCard
    id="battlefield-cycle-end-card"
    titleId="cycle-end-due-title"
    icon={<Flag />}
    title={cycle.endedEarlyAt ? 'این فصل زودتر بسته شد' : 'دورهٔ این فصل تمام شد'}
    description={<p>{cycleEndDueLine(cycle, today, todaySeason)}</p>}
    dismiss={{
      label: CYCLE_END_REVIEW_COPY.later.dismissAriaFa,
      title: CYCLE_END_REVIEW_COPY.later.dismissTitleFa,
      onDismiss: onLater,
    }}
  >
    <div className="ds-due-card__actions">
      <Button variant="primary" onClick={onOpen}>
        {CYCLE_END_REVIEW_COPY.titleFa}
      </Button>
    </div>
  </DueCard>
);
