import React from 'react';
import { ChevronLeft, ChevronRight, Clock, Zap } from 'lucide-react';
import { Button } from '../../../design-system';
import { daysBetween, formatPersianDate } from '../../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';

export interface PrototypeDayNavigatorProps {
  selectedDate: string;
  logicalToday: string;
  cutoffHour: number;
  showCutoffNotice: boolean;
  onPrevDay: () => void;
  onNextDay: () => void;
  onJumpToToday?: () => void;
}

function getBattlefieldRelativeLabel(selectedDate: string, logicalToday: string): string {
  const diff = daysBetween(logicalToday, selectedDate);
  if (diff === 0) return 'روز جاری میدان';
  if (diff === 1) return '۱ روز بعد';
  if (diff > 1) return `${toPersianDigits(diff)} روز بعد`;
  return `${toPersianDigits(Math.abs(diff))} روز قبل`;
}

export const PrototypeDayNavigator: React.FC<PrototypeDayNavigatorProps> = ({
  selectedDate,
  logicalToday,
  cutoffHour,
  showCutoffNotice,
  onPrevDay,
  onNextDay,
  onJumpToToday,
}) => {
  const isToday = selectedDate === logicalToday;
  const showJumpToToday = Boolean(onJumpToToday) && !isToday;
  const showSubRow = showJumpToToday || showCutoffNotice;

  return (
    <section
      id="prototype-day-navigator"
      aria-label="ناوبر روز میدان"
      className="w-full surface-z1 border-standard radius-container p-3 sm:p-4 shadow-raised select-none space-y-2"
    >
      <div className="flex items-center justify-between gap-2 sm:gap-4 w-full">
        <Button
          variant="secondary"
          id="prototype-prev-day-btn"
          type="button"
          onClick={onPrevDay}
          className="min-h-11 min-w-11 px-3 sm:px-4 text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-ring-tactical"
          aria-label="روز قبل"
          title="رفتن به روز قبل"
        >
          <ChevronRight className="w-4 h-4 text-role-muted shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline leading-none">روز قبل</span>
        </Button>

        <div className="flex-1 min-w-0 text-center flex flex-col items-center justify-center gap-1 px-1">
          <span
            id="prototype-relative-day-label"
            className="text-xs font-semibold text-role-secondary leading-none whitespace-nowrap"
          >
            {getBattlefieldRelativeLabel(selectedDate, logicalToday)}
          </span>
          <h1
            id="prototype-date-heading"
            className="text-sm font-bold text-role-primary font-mono leading-none whitespace-nowrap"
          >
            {formatPersianDate(selectedDate, { withWeekday: true })}
          </h1>
        </div>

        <Button
          variant="secondary"
          id="prototype-next-day-btn"
          type="button"
          onClick={onNextDay}
          className="min-h-11 min-w-11 px-3 sm:px-4 text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-ring-tactical"
          aria-label="روز بعد"
          title="رفتن به روز بعد"
        >
          <span className="hidden sm:inline leading-none">روز بعد</span>
          <ChevronLeft className="w-4 h-4 text-role-muted shrink-0" aria-hidden="true" />
        </Button>
      </div>

      {showSubRow ? (
        <div
          id="prototype-day-navigator-meta"
          className={`pt-1 flex flex-wrap items-center gap-2 ${
            showJumpToToday ? 'justify-between' : 'justify-center'
          }`}
        >
          {showJumpToToday ? (
            <Button
              variant="secondary"
              id="prototype-jump-today-btn"
              type="button"
              onClick={onJumpToToday}
              className="min-h-11 px-3 text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-ring-tactical"
            >
              <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="leading-none">پرش به روز جاری</span>
            </Button>
          ) : null}

          {showCutoffNotice ? (
            <p
              id="prototype-cutoff-label"
              className={`text-xs text-role-muted inline-flex items-center gap-1 leading-none whitespace-nowrap cursor-default select-none pointer-events-none ${
                showJumpToToday ? 'ms-auto' : ''
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-role-muted shrink-0" aria-hidden="true" />
              <span>تا {toPersianDigits(cutoffHour)} بامداد روز قبل باز است</span>
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};
