import React from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../../shared/types';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { CYCLE_END_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';

import { Button } from '../../design-system';
export interface CycleEndDueCardProps {
  cycle: Cycle;
  onOpen: () => void;
}

/** Battlefield due layer «پایان چرخه» (ADR-023 §2, priority 2). Opens the cycle-end review. */
export const CycleEndDueCard: React.FC<CycleEndDueCardProps> = ({ cycle, onOpen }) => (
  <div
    id="battlefield-cycle-end-card"
    role="region"
    aria-labelledby="cycle-end-due-title"
    className="surface-z1 border-standard radius-container p-4 text-role-primary shadow-raised"
    dir="rtl"
  >
    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <span className="w-9 h-9 radius-control surface-z2 border-standard flex items-center justify-center shrink-0">
          <Flag className="w-4 h-4 text-role-secondary" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <h3 id="cycle-end-due-title" className="text-sm font-bold text-role-primary leading-snug">
            {cycle.endedEarlyAt ? 'این چرخه زودتر بسته شد' : 'دورهٔ این چرخه تمام شد'}
          </h3>
          <p className="text-xs text-role-secondary leading-relaxed">
            «{cycle.title}» تا {formatPersianDate(cycle.endDate, { short: true })}
          </p>
        </div>
      </div>
      <Button variant="primary"
        type="button"
        onClick={onOpen}
        className="min-h-11 px-4 radius-control-sm text-xs font-bold whitespace-nowrap focus-ring-tactical"
      >
        {CYCLE_END_REVIEW_COPY.titleFa}
      </Button>
    </div>
  </div>
);
