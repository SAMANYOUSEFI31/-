import React from 'react';
import type { GoalProgress } from '../../engine/goalsEngine';
import { toPersianDigits } from '../../shared/utils/numberUtils';

/**
 * ADR-030 §4: one line of goal progress — execution of what was expected so far, and
 * where today sits in the period. Neutral colour: emerald/amber stay reserved for the
 * home day states. Null execution shows no bar (silence, not a fake 0%).
 */
export function GoalProgressLine({ progress, className = '' }: { progress: GoalProgress; className?: string }) {
  const { executionPercent, dayIndex, totalDays } = progress;
  if (executionPercent === null && dayIndex === 0) return null;
  return (
    <div className={`space-y-1 ${className}`.trim()}>
      <div className="flex items-center justify-between gap-2 text-micro leading-none">
        {executionPercent !== null ? (
          <span className="text-role-secondary font-bold">اجرا {toPersianDigits(executionPercent)}٪</span>
        ) : (
          <span />
        )}
        {dayIndex > 0 ? (
          <span className="text-role-muted font-mono">
            روز {toPersianDigits(dayIndex)} از {toPersianDigits(totalDays)}
          </span>
        ) : null}
      </div>
      {executionPercent !== null ? (
        <div
          className="h-1.5 w-full radius-capsule surface-z2 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={executionPercent}
          aria-label="اجرای این هدف"
        >
          <div
            className="h-full radius-capsule"
            style={{
              inlineSize: `${executionPercent}%`,
              background: 'var(--color-text-secondary)',
              transition: 'inline-size var(--duration-normal) var(--ease-move)',
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
