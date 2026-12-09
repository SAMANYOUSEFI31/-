import React from 'react';
import { ChevronRight, ChevronLeft, Clock } from 'lucide-react';
import { formatPersianDate, getRelativeDateLabel } from '../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../shared/utils/numberUtils';

export interface BattlefieldDayNavigatorProps {
  selectedDate: string;
  logicalToday: string;
  nightOwlCutoffHour: number;
  onPrevDay: () => void;
  onNextDay: () => void;
}

/** Date hub: prev/next day controls, relative label, and nightly cutoff badge. */
export function BattlefieldDayNavigator({
  selectedDate,
  logicalToday,
  nightOwlCutoffHour,
  onPrevDay,
  onNextDay
}: BattlefieldDayNavigatorProps) {
  return (
    <div
      id="battlefield-date-navigator"
      className="w-full surface-z1 border-standard radius-card p-3 sm:p-4 shadow-subtle select-none space-y-2.5 sm:space-y-3"
    >
      <div id="battlefield-date-nav-main-row" className="flex items-center justify-between gap-2 sm:gap-4 w-full">
        <button
          id="battlefield-prev-day-btn"
          type="button"
          onClick={onPrevDay}
          className="btn-contract-secondary min-h-[44px] min-w-[44px] h-11 sm:h-10 px-2.5 sm:px-3.5 radius-component inline-flex items-center justify-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 shadow-subtle focus-ring-tactical touch-manipulation"
          title="رفتن به روز قبل"
          aria-label="روز قبل"
        >
          <span id="battlefield-prev-day-icon-wrap" className="inline-flex items-center justify-center shrink-0">
            <ChevronRight className="w-4 h-4 text-role-muted" />
          </span>
          <span id="battlefield-prev-day-label" className="hidden sm:inline whitespace-nowrap leading-none">
            روز قبل
          </span>
        </button>

        <div
          id="battlefield-date-center-col"
          className="flex-1 min-w-0 text-center px-1 flex flex-col items-center justify-center space-y-0.5"
        >
          <div
            id="battlefield-relative-date-badge"
            className="text-micro text-role-secondary font-semibold inline-flex items-center justify-center"
          >
            <span id="battlefield-relative-date-label" className="whitespace-nowrap">
              {getRelativeDateLabel(selectedDate, logicalToday)}
            </span>
          </div>

          <div id="battlefield-date-heading-container" className="inline-flex items-center justify-center">
            <h2
              id="battlefield-date-heading"
              className="text-xs sm:text-sm md:text-base font-black text-role-primary tracking-tight font-mono whitespace-nowrap leading-none"
            >
              {formatPersianDate(selectedDate, { withWeekday: true })}
            </h2>
          </div>
        </div>

        <button
          id="battlefield-next-day-btn"
          type="button"
          onClick={onNextDay}
          className="btn-contract-secondary min-h-[44px] min-w-[44px] h-11 sm:h-10 px-2.5 sm:px-3.5 radius-component inline-flex items-center justify-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 shadow-subtle focus-ring-tactical touch-manipulation"
          title="رفتن به روز بعد"
          aria-label="روز بعد"
        >
          <span id="battlefield-next-day-label" className="hidden sm:inline whitespace-nowrap leading-none">
            روز بعد
          </span>
          <span id="battlefield-next-day-icon-wrap" className="inline-flex items-center justify-center shrink-0">
            <ChevronLeft className="w-4 h-4 text-role-muted" />
          </span>
        </button>
      </div>

      <div id="battlefield-cutoff-sub-bar" className="pt-1 sm:pt-1.5 flex items-center justify-center text-micro">
        <div
          id="battlefield-cutoff-badge"
          className="entity-telemetry-badge inline-flex items-center gap-1.5 font-medium shadow-subtle leading-none"
        >
          <span id="battlefield-cutoff-icon-wrap" className="inline-flex items-center justify-center shrink-0">
            <Clock className="w-3.5 h-3.5 text-role-muted" />
          </span>
          <span id="battlefield-cutoff-text-group" className="inline-flex items-center gap-1">
            <span id="battlefield-cutoff-label" className="text-role-secondary">
              کات‌آف شبانه:
            </span>
            <span id="battlefield-cutoff-value" className="text-role-primary font-mono font-bold text-xs">
              {toPersianDigits(nightOwlCutoffHour)}:۰۰ بامداد
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
