import React from 'react';
import { ChevronRight, ChevronLeft, Clock, Zap } from 'lucide-react';
import { formatPersianDate, getRelativeDateLabel } from '../../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';

import { Button } from '../../../design-system';
export interface BattlefieldDayNavigatorProps {
  selectedDate: string;
  logicalToday: string;
  nightOwlCutoffHour: number;
  onPrevDay: () => void;
  onNextDay: () => void;
  /** When set and selectedDate ≠ today, shows «پرش به روز جاری» at the start edge (AGENTS §3). */
  onJumpToToday?: () => void;
}

/** Date hub: prev/next day controls, relative label, and nightly cutoff badge. */
export function BattlefieldDayNavigator({
  selectedDate,
  logicalToday,
  nightOwlCutoffHour,
  onPrevDay,
  onNextDay,
  onJumpToToday,
}: BattlefieldDayNavigatorProps) {
  const showJumpToToday = Boolean(onJumpToToday) && selectedDate !== logicalToday;

  return (
    <div
      id="battlefield-date-navigator"
      className="w-full surface-z1 border-standard radius-container p-3 sm:p-4 shadow-raised select-none space-y-2 sm:space-y-3"
    >
      <div id="battlefield-date-nav-main-row" className="flex items-center justify-between gap-2 sm:gap-4 w-full">
        <Button variant="secondary"
          id="battlefield-prev-day-btn"
          type="button"
          onClick={onPrevDay}
          className="min-h-11 min-w-11 h-11 sm:h-10 px-3 sm:px-4 radius-control inline-flex items-center justify-center gap-2 text-xs font-bold whitespace-nowrap shrink-0 shadow-raised focus-ring-tactical touch-manipulation"
          title="رفتن به روز قبل"
          aria-label="روز قبل"
        >
          <span id="battlefield-prev-day-icon-wrap" className="inline-flex items-center justify-center shrink-0">
            <ChevronRight className="w-4 h-4 text-role-muted" />
          </span>
          <span id="battlefield-prev-day-label" className="hidden sm:inline whitespace-nowrap leading-none">
            روز قبل
          </span>
        </Button>

        <div
          id="battlefield-date-center-col"
          className="flex-1 min-w-0 text-center px-1 flex flex-col items-center justify-center space-y-0.5"
        >
          <div
            id="battlefield-relative-date-badge"
            className="text-xs text-role-secondary font-semibold inline-flex items-center justify-center"
          >
            <span id="battlefield-relative-date-label" className="whitespace-nowrap">
              {getRelativeDateLabel(selectedDate, logicalToday)}
            </span>
          </div>

          <div id="battlefield-date-heading-container" className="inline-flex items-center justify-center">
            <h2
              id="battlefield-date-heading"
              className="text-sm font-bold text-role-primary tracking-tight font-mono whitespace-nowrap leading-none"
            >
              {formatPersianDate(selectedDate, { withWeekday: true })}
            </h2>
          </div>
        </div>

        <Button variant="secondary"
          id="battlefield-next-day-btn"
          type="button"
          onClick={onNextDay}
          className="min-h-11 min-w-11 h-11 sm:h-10 px-3 sm:px-4 radius-control inline-flex items-center justify-center gap-2 text-xs font-bold whitespace-nowrap shrink-0 shadow-raised focus-ring-tactical touch-manipulation"
          title="رفتن به روز بعد"
          aria-label="روز بعد"
        >
          <span id="battlefield-next-day-label" className="hidden sm:inline whitespace-nowrap leading-none">
            روز بعد
          </span>
          <span id="battlefield-next-day-icon-wrap" className="inline-flex items-center justify-center shrink-0">
            <ChevronLeft className="w-4 h-4 text-role-muted" />
          </span>
        </Button>
      </div>

      <div
        id="battlefield-cutoff-sub-bar"
        className={`pt-1 sm:pt-2 flex items-center gap-2 text-xs ${
          showJumpToToday ? 'justify-between' : 'justify-center'
        }`}
      >
        {showJumpToToday ? (
          <Button
            variant="secondary"
            id="battlefield-navigator-jump-today-btn"
            type="button"
            onClick={onJumpToToday}
            className="min-h-11 px-3 radius-control inline-flex items-center justify-center gap-2 text-xs font-bold whitespace-nowrap shrink-0 shadow-raised focus-ring-tactical touch-manipulation"
          >
            <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="leading-none">پرش به روز جاری</span>
          </Button>
        ) : null}
        <div
          id="battlefield-cutoff-badge"
          className={`entity-telemetry-badge inline-flex items-center gap-2 font-semibold shadow-raised leading-none ${
            showJumpToToday ? 'ms-auto' : ''
          }`}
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
