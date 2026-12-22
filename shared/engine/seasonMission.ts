/**
 * «مأموریت این فصل» on «مسیر» (ADR-041 §7): per goal step, the days it was planned in the season
 * and the days it was done. Due days come from the same lookup «روز پیشرو» reads (dayFocus.ts);
 * the due rule is not repeated here. Today counts only once it is done.
 */
import { addDaysToDate } from '../utils/dateUtils';
import type { GoalFocusLookup } from './dayFocus';

export interface SeasonMissionRow {
  habitId: string;
  title: string;
  done: number;
  planned: number;
}

export function seasonMissionRows({
  season,
  goalFocus,
  habits,
  logicalToday,
}: {
  season: { startDate: string; endDate: string };
  goalFocus: GoalFocusLookup;
  habits: ReadonlyArray<{ id: string; title: string }>;
  logicalToday: string;
}): SeasonMissionRow[] {
  if (!season.startDate || !season.endDate) return [];
  const titles = new Map(habits.map((h) => [h.id, h.title]));
  const rows = new Map<string, SeasonMissionRow>();
  const last = season.endDate < logicalToday ? season.endDate : logicalToday;
  for (let date = season.startDate; date <= last; date = addDaysToDate(date, 1)) {
    const { dueGoalHabitIds, doneGoalHabitIds } = goalFocus(date);
    for (const habitId of dueGoalHabitIds) {
      const title = titles.get(habitId);
      if (title === undefined) continue;
      const done = doneGoalHabitIds.has(habitId);
      if (date === logicalToday && !done) continue;
      const row = rows.get(habitId) ?? { habitId, title, done: 0, planned: 0 };
      row.planned += 1;
      if (done) row.done += 1;
      rows.set(habitId, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.planned - a.planned || a.title.localeCompare(b.title, 'fa'));
}
