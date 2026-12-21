import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatPersianDate, getRelativeDateLabel } from '../../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { Button } from '../../../design-system';

export interface BattlefieldDayNavigatorProps {
  selectedDate: string;
  logicalToday: string;
  nightOwlCutoffHour: number;
  /**
   * True between midnight and the cutoff hour: the calendar day has turned but the logical day
   * has not. Only then is the cutoff worth saying (PRD 2: «نمایش آرام کات‌آف»).
   */
  isBeforeCutoff?: boolean;
  onPrevDay: () => void;
  onNextDay: () => void;
  /** When set and selectedDate ≠ today, shows «پرش به روز جاری» at the start edge (AGENTS §3). */
  onJumpToToday?: () => void;
}

/**
 * Day navigator (PRD 2.1): the Battlefield's page title. Today reads «روز جاری میدان»; any other
 * day reads its relative label. Navigation is silent (AGENTS §2).
 */
export function BattlefieldDayNavigator({
  selectedDate,
  logicalToday,
  nightOwlCutoffHour,
  isBeforeCutoff = false,
  onPrevDay,
  onNextDay,
  onJumpToToday,
}: BattlefieldDayNavigatorProps) {
  const isToday = selectedDate === logicalToday;
  return (
    <nav id="battlefield-date-navigator" aria-label="انتخاب روز" className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <Button variant="secondary" id="battlefield-prev-day-btn" aria-label="روز قبل" onClick={onPrevDay}>
          <ChevronRight aria-hidden="true" />
          <span className="hidden @md:inline">روز قبل</span>
        </Button>
        <div id="battlefield-date-center-col" className="min-w-0 flex-1 text-center" aria-live="polite">
          <h1 id="battlefield-relative-date-label" className="ds-page-title">
            {getRelativeDateLabel(selectedDate, logicalToday)}
          </h1>
          <p id="battlefield-date-heading" className="text-sm text-role-secondary">
            {formatPersianDate(selectedDate, { withWeekday: true })}
          </p>
          {isToday && isBeforeCutoff && nightOwlCutoffHour > 0 ? (
            <p id="battlefield-cutoff-label" className="text-xs text-role-muted">
              تا {toPersianDigits(nightOwlCutoffHour)} بامداد روز قبل باز است
            </p>
          ) : null}
        </div>
        <Button variant="secondary" id="battlefield-next-day-btn" aria-label="روز بعد" onClick={onNextDay}>
          <span className="hidden @md:inline">روز بعد</span>
          <ChevronLeft aria-hidden="true" />
        </Button>
      </div>
      {onJumpToToday && !isToday ? (
        <div>
          <Button variant="link" id="battlefield-navigator-jump-today-btn" onClick={onJumpToToday}>
            پرش به روز جاری
          </Button>
        </div>
      ) : null}
    </nav>
  );
}
