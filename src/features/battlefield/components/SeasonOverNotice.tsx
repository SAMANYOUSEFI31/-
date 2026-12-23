import React from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../../../shared/types';
import { seasonCoveringDate } from '../../../../shared/engine/cycleDayRange';
import { findLiveCycleOtherThan } from '../../../../shared/engine/cycleEnd';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import { Button } from '../../../design-system';
import { InlineNotice } from '../../../shared/components/feedback/InlineNotice';

/**
 * Where a day written now is counted, once the viewed season is over (ADR-046 §4). Nothing is
 * locked: the line only says which season owns the day, if any.
 */
export function seasonOverLine(cycle: Cycle, cycles: Cycle[], today: string): string {
  const owner = seasonCoveringDate(cycles, today);
  if (owner?.id === cycle.id) return 'امروز روز آخر این فصل است و ثبتش باز می‌ماند.';
  if (owner) return `ثبت امروز در فصل «${owner.title}» شمرده می‌شود.`;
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
  /** Ready content under «شروع فصل» between two seasons (src/app decides; ADR-042 §5). */
  seasonGapNotice?: React.ReactNode;
}

export const SeasonOverNotice: React.FC<SeasonOverNoticeProps> = ({
  cycle,
  cycles,
  today,
  onSelectCycle,
  onOpenCreateCycle,
  seasonGapNotice,
}) => {
  const other = findLiveCycleOtherThan(cycles, cycle.id, today);
  return (
    <InlineNotice
      id="battlefield-season-over-banner"
      icon={Flag}
      title={cycle.reportRead ? 'این فصل تکمیل شد' : 'دورهٔ این فصل تمام شد'}
      action={
        other && onSelectCycle ? (
          <Button variant="primary" id="battlefield-season-over-go-btn" onClick={() => onSelectCycle(other)}>
            {other.startDate <= today ? 'رفتن به فصل فعال' : 'دیدن فصل بعد'}
          </Button>
        ) : !other && onOpenCreateCycle ? (
          <div className="flex flex-col gap-4 sm:max-w-xs">
            <Button variant="primary" id="battlefield-season-over-start-btn" fullWidth onClick={onOpenCreateCycle}>
              شروع فصل
            </Button>
            {seasonGapNotice}
          </div>
        ) : null
      }
    >
      {seasonOverLine(cycle, cycles, today)}
    </InlineNotice>
  );
};
