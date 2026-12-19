import React, { useMemo } from 'react';
import type { Goal } from '../../../shared/types';
import { addDaysToDate, formatPersianDate, isoToJalali } from '../../../shared/utils/dateUtils';
import type { GoalHabitDayKind, GoalTrack } from '../../../shared/engine/goalsEngine';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { dayKindLabelFa, PERSIAN_WEEKDAY_SHORT } from './goalsLabels';

export interface GoalDayKindCalendarProps {
  goal: Pick<Goal, 'startDate' | 'endDate'>;
  /** M2: what this goal counts (linked habits + pillars, each inside its link periods). */
  tracks: GoalTrack[];
  today: string;
}

/** Saturday-first Persian week (CLDR IR): Sat=6 … Fri=5. */
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5] as const;

function weekdayIndex(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function kindTone(kind: GoalHabitDayKind): string {
  // Neutral zinc tones only — no semantic amber/emerald/orange/red/violet.
  switch (kind) {
    case 'done':
      return 'bg-neutral-bold text-canvas-root border-transparent';
    case 'missed':
      return 'bg-neutral-subtle text-role-secondary border-control';
    case 'unlogged':
      return 'surface-z2 text-role-muted border-subtle border-dashed';
    case 'off':
      return 'bg-transparent text-role-muted border-transparent opacity-60';
    case 'future':
      return 'bg-transparent text-role-disabled border-subtle';
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

function kindMark(kind: GoalHabitDayKind): string {
  switch (kind) {
    case 'done':
      return '✓';
    case 'missed':
      return '×';
    case 'unlogged':
      return '·';
    case 'off':
      return '–';
    case 'future':
      return '';
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

/**
 * Small count-based calendar of day kinds for a goal (aggregate across its tracks).
 */
export const GoalDayKindCalendar: React.FC<GoalDayKindCalendarProps> = ({ goal, tracks, today }) => {
  const days = useMemo(() => {
    const out: Array<{ date: string; kind: GoalHabitDayKind }> = [];
    if (!goal.startDate || !goal.endDate) return out;
    let cursor = goal.startDate;
    const last = goal.endDate;
    while (cursor <= last) {
      let kind: GoalHabitDayKind = 'off';
      if (cursor > today) {
        kind = 'future';
      } else {
        const kinds = tracks.filter((t) => t.covers(cursor)).map((t) => t.kindOn(cursor));
        if (kinds.length === 0) kind = 'off';
        else if (kinds.some((k) => k === 'missed')) kind = 'missed';
        else if (kinds.some((k) => k === 'unlogged')) kind = 'unlogged';
        else kind = 'done';
      }
      out.push({ date: cursor, kind });
      cursor = addDaysToDate(cursor, 1);
    }
    return out;
  }, [goal.startDate, goal.endDate, tracks, today]);

  const leadingPad = days.length === 0 ? 0 : (weekdayIndex(days[0].date) + 1) % 7;

  return (
    <div className="space-y-2" id="goal-day-kind-calendar">
      <div className="grid grid-cols-7 gap-1" role="row">
        {WEEK_ORDER.map((day) => (
          <span
            key={`head-${day}`}
            className="text-xs text-role-muted text-center leading-none py-1"
          >
            {PERSIAN_WEEKDAY_SHORT[day]}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: leadingPad }, (_, i) => (
          <span key={`pad-${i}`} className="w-7 h-7" aria-hidden="true" />
        ))}
        {days.map(({ date, kind }) => {
          const dayNum = toPersianDigits(isoToJalali(date)[2]);
          const shamsi = formatPersianDate(date, { short: true });
          const mark = kindMark(kind);
          return (
            <span
              key={date}
              title={`${shamsi} — ${dayKindLabelFa(kind)}`}
              aria-label={`${shamsi} — ${dayKindLabelFa(kind)}`}
              className={`min-h-7 text-xs font-bold inline-flex flex-col items-center justify-center radius-control-sm border cursor-default select-none pointer-events-none ${kindTone(kind)}`}
            >
              <span className="leading-none">{dayNum}</span>
              {mark ? <span className="leading-none text-xs" aria-hidden="true">{mark}</span> : null}
            </span>
          );
        })}
      </div>
      <p className="text-xs text-role-muted leading-relaxed text-start">
        ✓ انجام · خط‌چین و نقطه = ثبت‌نشده · × نشد · – خارج از برنامه · خانهٔ خالی آینده
      </p>
      <p className="text-xs text-role-muted leading-relaxed text-start">
        هفته از شنبه شروع می‌شود. این خانه‌ها روزهای بازهٔ همین هدف‌اند.
      </p>
    </div>
  );
};
