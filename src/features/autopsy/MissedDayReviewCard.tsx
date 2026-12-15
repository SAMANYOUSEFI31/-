import React, { useEffect, useRef, useState } from 'react';
import { DailyLog } from '../../types';
import { formatPersianDate } from '../../shared/utils/dateUtils';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { trackProductEvent } from '../../shared/analytics';
import { ChevronDown, Compass, X } from 'lucide-react';

export type MissedDayReviewVariant = 'incomplete' | 'unlogged';

export interface MissedDayReviewCardProps {
  unresolvedLogs: DailyLog[];
  onReview: (log: DailyLog) => void;
  onDismiss: () => void;
  /** unlogged = no real row; incomplete = real incomplete (optional autopsy; no debt). */
  variant?: MissedDayReviewVariant;
  /** Unlogged: mark day as absent without creating a failure row. */
  onMarkAbsent?: (log: DailyLog) => void;
  /**
   * ADR-023 §2: the optional «حرکت بعدی» for today, folded inside this card (collapsed) so the
   * battlefield never shows two return cards at once.
   */
  nextMove?: React.ReactNode;
}

/**
 * Calm, dismissible Confront/Return entry for optional incomplete / unlogged review.
 * Does not block today's habit toggles; no debt count or pressure (S2b D9).
 */
export const MissedDayReviewCard: React.FC<MissedDayReviewCardProps> = ({
  unresolvedLogs,
  onReview,
  onDismiss,
  variant = 'incomplete',
  onMarkAbsent,
  nextMove,
}) => {
  const [nextMoveOpen, setNextMoveOpen] = useState(false);
  const primaryLog = unresolvedLogs[0];
  const dayCount = unresolvedLogs.length;
  const isUnlogged = variant === 'unlogged';
  const shownRef = useRef(false);

  useEffect(() => {
    if (!isUnlogged || unresolvedLogs.length === 0 || shownRef.current) return;
    shownRef.current = true;
    trackProductEvent({
      name: 'unlogged_prompt_shown',
      props: {
        days_count: Math.min(dayCount, 99),
      },
    });
  }, [isUnlogged, dayCount, unresolvedLogs.length, primaryLog?.date]);

  if (unresolvedLogs.length === 0 || !primaryLog) return null;

  // S2b: invitation without count pressure — soft labels only.
  const countLabel = isUnlogged
    ? dayCount === 1
      ? 'یک روز ثبت‌نشده'
      : `${toPersianDigits(dayCount)} روز ثبت‌نشده`
    : 'مرور اختیاری';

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
      className="surface-z1 border-standard radius-container p-3.5 sm:p-4 text-role-primary shadow-raised"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 radius-control surface-z2 text-role-secondary border-standard flex items-center justify-center shrink-0">
          <Compass className="w-4 h-4 text-role-secondary" aria-hidden="true" />
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  id="missed-day-review-title"
                  className="text-sm font-bold text-role-primary"
                >
                  {isUnlogged ? 'روز ثبت‌نشده' : 'مرور روز ناقص (اختیاری)'}
                </h3>
                <span className="text-xs surface-z2 border-standard text-role-secondary px-2 py-0.5 radius-control-sm font-semibold cursor-default select-none pointer-events-none whitespace-nowrap">
                  {countLabel}
                </span>
              </div>
              <p
                id="missed-day-review-description"
                className="text-xs text-role-secondary leading-relaxed text-right"
              >
                {isUnlogged
                  ? 'برای این روز هنوز ثبتی نیست. ثبت‌نشدن یعنی شکست نیست — فقط هنوز مشخص نکرده‌ای.'
                  : 'ثبت امروز باز است. اگر می‌خواهی، یک روز ناقص را کوتاه مرور کن — دلیل اختیاری است.'}
              </p>
            </div>

            <button
              id="battlefield-missed-day-review-dismiss-btn"
              type="button"
              onClick={() => {
                if (isUnlogged) resolveUnlogged('later');
                onDismiss();
              }}
              className="btn-contract-ghost w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center radius-control shrink-0 touch-manipulation focus-ring-tactical"
              title="بعداً"
              aria-label="بعداً این مرور را پنهان کن"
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
                  className="btn-contract-secondary min-h-[36px] text-xs font-bold px-3 py-1.5 radius-control-sm inline-flex items-center justify-center gap-1.5 shadow-raised focus-ring-tactical whitespace-nowrap"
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
                  className="btn-contract-ghost min-h-[36px] text-xs font-semibold px-3 py-1.5 radius-control-sm inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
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
                  className="btn-contract-ghost min-h-[36px] text-xs font-semibold px-3 py-1.5 radius-control-sm inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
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
                  className="btn-contract-secondary min-h-[36px] text-xs font-bold px-3 py-1.5 radius-control-sm inline-flex items-center justify-center gap-1.5 shadow-raised focus-ring-tactical whitespace-nowrap"
                >
                  <span className="leading-none">
                    {`مرور ${formatPersianDate(primaryLog.date, { short: true })}`}
                  </span>
                </button>

                <button
                  id="battlefield-missed-day-review-later-btn"
                  type="button"
                  onClick={onDismiss}
                  className="btn-contract-ghost min-h-[36px] text-xs font-semibold px-3 py-1.5 radius-control-sm inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
                >
                  بعداً
                </button>
              </>
            )}
          </div>

          {nextMove ? (
            <div className="surface-z2 radius-control" data-testid="missed-day-next-move">
              <button
                id="battlefield-missed-day-next-move-toggle"
                type="button"
                onClick={() => setNextMoveOpen((v) => !v)}
                aria-expanded={nextMoveOpen}
                aria-controls="battlefield-missed-day-next-move-panel"
                className="w-full min-h-11 px-3 inline-flex items-center justify-between gap-2 text-xs font-bold text-role-primary radius-control focus-ring-tactical cursor-pointer"
              >
                <span className="leading-none">یک حرکت کوتاه برای امروز (اختیاری)</span>
                <ChevronDown
                  className={`w-4 h-4 text-role-muted shrink-0 transition-transform ${nextMoveOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {nextMoveOpen ? (
                <div id="battlefield-missed-day-next-move-panel" className="px-3 pb-3">
                  {nextMove}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
