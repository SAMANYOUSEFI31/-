import React from 'react';
import type { GoalProgress } from '../../../shared/engine/goalsEngine';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { Progress } from '../../design-system';

/**
 * ADR-030 §4: one line of goal progress — execution of what was expected so far, and
 * where today sits in the period. Neutral colour: emerald/amber stay reserved for the
 * home day states. Null execution shows no bar (silence, not a fake 0%). The bar is the
 * one progress form of the design system (ADR-039 §2), not a local copy.
 */
export function GoalProgressLine({ progress, className = '' }: { progress: GoalProgress; className?: string }) {
  const { executionPercent, dayIndex, totalDays } = progress;
  if (executionPercent === null && dayIndex === 0) return null;
  return (
    <span className={`flex flex-col gap-1 w-full ${className}`.trim()}>
      <span className="flex items-center justify-between gap-2 text-xs leading-none">
        {executionPercent !== null ? (
          <span className="text-role-secondary font-bold">اجرا {toPersianDigits(executionPercent)}٪</span>
        ) : (
          <span />
        )}
        {dayIndex > 0 ? (
          <span className="text-role-muted tabular-nums">
            روز {toPersianDigits(dayIndex)} از {toPersianDigits(totalDays)}
          </span>
        ) : null}
      </span>
      {executionPercent !== null ? (
        <Progress value={executionPercent} max={100} intent="neutral" aria-label="اجرای این هدف" />
      ) : null}
    </span>
  );
}
