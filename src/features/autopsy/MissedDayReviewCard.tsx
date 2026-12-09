import React from 'react';
import { DailyLog } from '../../types';
import { formatPersianDate } from '../../shared/utils/dateUtils';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { Compass, X } from 'lucide-react';

export interface MissedDayReviewCardProps {
  unresolvedLogs: DailyLog[];
  onReview: (log: DailyLog) => void;
  onDismiss: () => void;
}

/**
 * Calm, dismissible Confront/Return entry for optional missed-day review.
 * Does not block today's habit toggles; debt contracts stay elsewhere.
 */
export const MissedDayReviewCard: React.FC<MissedDayReviewCardProps> = ({
  unresolvedLogs,
  onReview,
  onDismiss,
}) => {
  if (unresolvedLogs.length === 0) return null;

  const primaryLog = unresolvedLogs[0];
  const debtCount = unresolvedLogs.length;
  const countLabel =
    debtCount === 1
      ? 'یک روز سوختهٔ باز'
      : `${toPersianDigits(debtCount)} روز سوختهٔ باز`;

  return (
    <div
      id="battlefield-missed-day-review-card"
      role="region"
      aria-labelledby="missed-day-review-title"
      aria-describedby="missed-day-review-description"
      className="surface-z1 border-standard radius-card p-3.5 sm:p-4 text-role-primary shadow-subtle"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 radius-component surface-z2 text-zinc-300 border-standard flex items-center justify-center shrink-0">
          <Compass className="w-4 h-4 text-zinc-300" aria-hidden="true" />
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  id="missed-day-review-title"
                  className="text-xs sm:text-sm font-bold text-role-primary"
                >
                  مرور دیروز (اختیاری)
                </h3>
                <span className="text-micro surface-z2 border-standard text-role-secondary px-2 py-0.5 radius-control font-medium cursor-default select-none pointer-events-none whitespace-nowrap">
                  {countLabel}
                </span>
              </div>
              <p
                id="missed-day-review-description"
                className="text-xs text-zinc-300 leading-relaxed text-right"
              >
                ثبت امروز باز است. اگر می‌خواهی، پروندهٔ روز سوخته را کوتاه مرور کن — دلیل اختیاری است.
              </p>
            </div>

            <button
              id="battlefield-missed-day-review-dismiss-btn"
              type="button"
              onClick={onDismiss}
              className="btn-contract-ghost w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center radius-component shrink-0 touch-manipulation focus-ring-tactical"
              title="فعلاً نه"
              aria-label="فعلاً این مرور را پنهان کن"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              id="battlefield-missed-day-review-open-btn"
              type="button"
              onClick={() => onReview(primaryLog)}
              className="btn-contract-secondary min-h-[36px] text-xs font-bold px-3 py-1.5 radius-control inline-flex items-center justify-center gap-1.5 shadow-subtle focus-ring-tactical whitespace-nowrap"
            >
              <span className="leading-none">
                {debtCount === 1
                  ? `مرور ${formatPersianDate(primaryLog.date, { short: true })}`
                  : 'مرور قدیمی‌ترین پرونده'}
              </span>
            </button>

            {debtCount > 1 && (
              <button
                id="battlefield-missed-day-review-later-btn"
                type="button"
                onClick={onDismiss}
                className="btn-contract-ghost min-h-[36px] text-xs font-medium px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
              >
                بعداً
              </button>
            )}

            {debtCount === 1 && (
              <button
                id="battlefield-missed-day-review-later-btn"
                type="button"
                onClick={onDismiss}
                className="btn-contract-ghost min-h-[36px] text-xs font-medium px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
              >
                فعلاً نه
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
