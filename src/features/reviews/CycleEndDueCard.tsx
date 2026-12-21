import React from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../../shared/types';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { CYCLE_END_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';

import { Button, DueCard } from '../../design-system';
export interface CycleEndDueCardProps {
  cycle: Cycle;
  onOpen: () => void;
}

/**
 * Battlefield due layer «پایان فصل» (ADR-025; PRD 2.3: first in the queue once the period is over).
 * An invitation, not a gate: today's pillars stay open next to it (five-wave plan ت۷).
 */
export const CycleEndDueCard: React.FC<CycleEndDueCardProps> = ({ cycle, onOpen }) => (
  <DueCard
    id="battlefield-cycle-end-card"
    titleId="cycle-end-due-title"
    icon={<Flag />}
    title={cycle.endedEarlyAt ? 'این چرخه زودتر بسته شد' : 'دورهٔ این چرخه تمام شد'}
    description={<p>«{cycle.title}» تا {formatPersianDate(cycle.endDate, { short: true })}. ثبت امروز باز است؛ مرور هر وقت آماده بودی.</p>}
  >
    <div className="ds-due-card__actions">
      <Button variant="primary" onClick={onOpen}>
        {CYCLE_END_REVIEW_COPY.titleFa}
      </Button>
    </div>
  </DueCard>
);
