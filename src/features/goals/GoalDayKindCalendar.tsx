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
      return 'bg-zinc-100 text-zinc-900 border-zinc-300';
    case 'missed':
      return 'bg-zinc-800 text-zinc-300 border-zinc-700';
    case 'unlogged':
      return 'bg-zinc-900 text-zinc-500 border-zinc-800 border-dashed';
    case 'off':
      return 'bg-transparent text-role-muted border-transparent opacity-60';
    case 'future':
      return 'bg-transparent text-role-muted border-zinc-800 opacity-60';
    default:
      return 'bg-zinc-900 text-zinc-500 border-zinc-800';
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
              className={`w-7 h-7 text-[10px] font-bold inline-flex items-center justify-center radius-control border cursor-default select-none pointer-events-none ${kindTone(kind)}`}
            >
              {dayNum}
            </span>
          );
        })}
      </div>
      <p className="text-micro text-role-muted leading-relaxed text-right">
        روشن = انجام · خط‌چین = ثبت‌نشده · تیره = نشد · کم‌رنگ = خارج از برنامه/آینده
      </p>
    </div>
  );
};
