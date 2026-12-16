import React, { useMemo } from 'react';
import type { Goal } from '../../types';
import { addDaysToDate } from '../../shared/utils/dateUtils';
import type { GoalHabitDayKind, GoalTrack } from '../../engine/goalsEngine';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { dayKindLabelFa } from './goalsLabels';

export interface GoalDayKindCalendarProps {
  goal: Pick<Goal, 'startDate' | 'endDate'>;
  /** M2: what this goal counts (linked habits + pillars, each inside its link periods). */
  tracks: GoalTrack[];
  today: string;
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
    default:
      return 'surface-z2 text-role-muted border-subtle';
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

  return (
    <div className="space-y-2" id="goal-day-kind-calendar">
      <div className="flex flex-wrap gap-1">
        {days.map(({ date, kind }) => {
          const dayNum = toPersianDigits(Number(date.slice(-2)));
          return (
            <span
              key={date}
              title={`${date} — ${dayKindLabelFa(kind)}`}
              className={`w-7 h-7 text-xs font-bold inline-flex items-center justify-center radius-control-sm border cursor-default select-none pointer-events-none ${kindTone(kind)}`}
            >
              {dayNum}
            </span>
          );
        })}
      </div>
      <p className="text-xs text-role-muted leading-relaxed text-start">
        روشن = انجام · خط‌چین = ثبت‌نشده · تیره = نشد · کم‌رنگ = خارج از برنامه/آینده
      </p>
      <p className="text-xs text-role-muted leading-relaxed text-start">
        این خانه‌ها روزهای بازهٔ همین هدف‌اند.
      </p>
    </div>
  );
};
