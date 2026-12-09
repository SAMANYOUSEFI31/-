import React, { useEffect, useRef } from 'react';
import { DailyLog } from '../../types';
import { formatPersianDate } from '../../shared/utils/dateUtils';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { trackProductEvent } from '../../shared/analytics';
import { Compass, X } from 'lucide-react';

export type MissedDayReviewVariant = 'debt' | 'unlogged';

export interface MissedDayReviewCardProps {
  unresolvedLogs: DailyLog[];
  onReview: (log: DailyLog) => void;
  onDismiss: () => void;
  /** S2: unlogged = no real row; debt = real incomplete (بدهی wording kept until S2b). */
  variant?: MissedDayReviewVariant;
  /** Unlogged: mark day as absent without creating a failure row. */
  onMarkAbsent?: (log: DailyLog) => void;
}

/**
 * Calm, dismissible Confront/Return entry for optional missed-day / unlogged review.
 * Does not block today's habit toggles; debt contracts stay elsewhere until S2b.
 */
export const MissedDayReviewCard: React.FC<MissedDayReviewCardProps> = ({
  unresolvedLogs,
  onReview,
  onDismiss,
  variant = 'debt',
  onMarkAbsent,
}) => {
  const primaryLog = unresolvedLogs[0];
  const debtCount = unresolvedLogs.length;
  const isUnlogged = variant === 'unlogged';
  const shownRef = useRef(false);

  useEffect(() => {
    if (!isUnlogged || unresolvedLogs.length === 0 || shownRef.current) return;
    shownRef.current = true;
    trackProductEvent({
      name: 'unlogged_prompt_shown',
      props: {
        days_count: Math.min(debtCount, 99),
      },
    });
  }, [isUnlogged, debtCount, unresolvedLogs.length, primaryLog?.date]);

  if (unresolvedLogs.length === 0 || !primaryLog) return null;

  const countLabel = isUnlogged
    ? debtCount === 1
      ? 'یک روز ثبت‌نشده'
      : `${toPersianDigits(debtCount)} روز ثبت‌نشده`
    : debtCount === 1
      ? 'یک روز سوختهٔ باز'
      : `${toPersianDigits(debtCount)} روز سوختهٔ باز`;

  const resolveUnlogged = (resolution: 'did_it' | 'absent' | 'later') => {
    trackProductEvent({
      name: 'unlogged_resolved',
      props: {
        resolution,
      },
    });
  };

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
                  {isUnlogged ? 'روز ثبت‌نشده' : 'مرور دیروز (اختیاری)'}
                </h3>
                <span className="text-micro surface-z2 border-standard text-role-secondary px-2 py-0.5 radius-control font-medium cursor-default select-none pointer-events-none whitespace-nowrap">
                  {countLabel}
                </span>
              </div>
              <p
                id="missed-day-review-description"
                className="text-xs text-zinc-300 leading-relaxed text-right"
              >
                {isUnlogged
                  ? 'برای این روز هنوز ثبتی نیست. ثبت‌نشدن یعنی شکست نیست — فقط هنوز مشخص نکرده‌ای.'
                  : 'ثبت امروز باز است. اگر می‌خواهی، پروندهٔ روز سوخته را کوتاه مرور کن — دلیل اختیاری است.'}
              </p>
            </div>

            <button
              id="battlefield-missed-day-review-dismiss-btn"
              type="button"
              onClick={() => {
                if (isUnlogged) resolveUnlogged('later');
                onDismiss();
              }}
              className="btn-contract-ghost w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center radius-component shrink-0 touch-manipulation focus-ring-tactical"
              title="فعلاً نه"
              aria-label="فعلاً این مرور را پنهان کن"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isUnlogged ? (
              <>
                <button
                  id="battlefield-unlogged-did-it-btn"
                  type="button"
                  onClick={() => {
                    resolveUnlogged('did_it');
                    onReview(primaryLog);
                  }}
                  className="btn-contract-secondary min-h-[36px] text-xs font-bold px-3 py-1.5 radius-control inline-flex items-center justify-center gap-1.5 shadow-subtle focus-ring-tactical whitespace-nowrap"
                >
                  <span className="leading-none">انجام دادم، ثبت نکردم</span>
                </button>
                <button
                  id="battlefield-unlogged-absent-btn"
                  type="button"
                  onClick={() => {
                    resolveUnlogged('absent');
                    if (onMarkAbsent) onMarkAbsent(primaryLog);
                    else onDismiss();
                  }}
                  className="btn-contract-ghost min-h-[36px] text-xs font-medium px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
                >
                  نبودم
                </button>
                <button
                  id="battlefield-unlogged-later-btn"
                  type="button"
                  onClick={() => {
                    resolveUnlogged('later');
                    onDismiss();
                  }}
                  className="btn-contract-ghost min-h-[36px] text-xs font-medium px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
                >
                  بعداً
                </button>
              </>
            ) : (
              <>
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

                <button
                  id="battlefield-missed-day-review-later-btn"
                  type="button"
                  onClick={onDismiss}
                  className="btn-contract-ghost min-h-[36px] text-xs font-medium px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
                >
                  {debtCount > 1 ? 'بعداً' : 'فعلاً نه'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
