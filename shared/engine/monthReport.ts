/**
 * What «مرور ماه» shows (ADR-046 §3): the patterns seven days are too few for. Every number is
 * counted from the days on each opening; nothing is stored, so a day logged late is always in it.
 */
import type { Cycle, DailyLog, HabitKey } from '../types';
import { PILLAR_KEYS } from './bushidoCalculations';
import type { GoalFocusLookup } from './dayFocus';
import { countSeasonDays, seasonDays, type SeasonDayCounts } from './seasonDays';
import { seasonMissionRows, type SeasonMissionRow } from './seasonMission';

export interface MonthReport {
  totalDays: number;
  loggedDays: number;
  counts: SeasonDayCounts;
  /** Days of the month each pillar was done, in the pillars' fixed order. */
  pillars: { key: HabitKey; done: number }[];
  /** Incomplete days with a written reason: the denominator of `reasons`. */
  daysWithReason: number;
  reasons: { reason: string; days: number }[];
  mission: SeasonMissionRow[];
}

export function buildMonthReport({
  cycle,
  period,
  logs,
  logicalToday,
  goalFocus,
  habits,
}: {
  cycle: Pick<Cycle, 'id' | 'startDate' | 'endDate'>;
  period: { periodStart: string; periodEnd: string };
  logs: DailyLog[];
  logicalToday: string;
  goalFocus: GoalFocusLookup;
  habits: ReadonlyArray<{ id: string; title: string }>;
}): MonthReport {
  const days = seasonDays(cycle, logs, logicalToday, goalFocus).filter(
    (d) => d.date >= period.periodStart && d.date <= period.periodEnd
  );
  const counts = countSeasonDays(days);
  const byReason = new Map<string, number>();
  for (const { reason } of days) if (reason) byReason.set(reason, (byReason.get(reason) ?? 0) + 1);
  return {
    totalDays: days.length,
    loggedDays: counts.standard + counts.incomplete,
    counts,
    pillars: PILLAR_KEYS.map((key) => ({ key, done: days.filter((d) => d.pillars.includes(key)).length })),
    daysWithReason: [...byReason.values()].reduce((sum, n) => sum + n, 0),
    reasons: [...byReason]
      .map(([reason, n]) => ({ reason, days: n }))
      .sort((a, b) => b.days - a.days || a.reason.localeCompare(b.reason, 'fa')),
    mission: seasonMissionRows({
      season: { startDate: period.periodStart, endDate: period.periodEnd },
      goalFocus,
      habits,
      logicalToday,
    }),
  };
}
