/**
 * The state of every day of a season, in order — one base for the «مسیر» day map, the season
 * trail in its hero, the season-end summary and (later) the story card. Counting follows the
 * same rules as the cycle metrics: a day belongs to the season whose date range covers it
 * (cycleDayRange.ts, ADR-039 §7), its own row first; no row (or an empty one) is «ثبت‌نشده»,
 * never «ناقص»; «روز پیشرو» is a standard day whose «مأموریت امروز» was done (ADR-038).
 */
import type { Cycle, DailyLog, HabitKey } from '../types';
import { toPersianDigits } from '../utils/numberUtils';
import { addDaysToDate } from '../utils/dateUtils';
import { computeCycleMetrics, computeDailyProperties, isUnloggedDayLog, PILLAR_KEYS } from './bushidoCalculations';
import { isSampleCycle } from './sampleData';
import type { GoalFocusLookup } from './dayFocus';
import { compareCycleLogs, logBelongsToCycle } from './cycleDayRange';
import { isVirtualIncompletePlaceholder } from './incompleteAutopsy';
import { isCapacityDropReason, normalizeFailureReason } from './capacityDrop';

/**
 * - `standard` / `mastery`: all four pillars (mastery = plus today's mission). Mastery is a
 *   subset of standard everywhere it is counted.
 * - `incomplete` / `reviewed`: a real row with fewer than four pillars (reviewed = autopsy closed).
 * - `unlogged`: a past day with no real row.
 * - `open`: today, not yet standard. `future`: after today.
 */
export type SeasonDayState = 'standard' | 'mastery' | 'incomplete' | 'reviewed' | 'unlogged' | 'open' | 'future';

export interface SeasonDay {
  /** 1-based day of the season. */
  day: number;
  date: string;
  state: SeasonDayState;
  isToday: boolean;
  pillarsDone: number;
  /** Pillars done on a real row (empty for unlogged and future days). */
  pillars: HabitKey[];
  /** A reviewed day whose reason is «افت ظرفیت» (ADR-042 §2). A label; the state never changes. */
  capacityDrop: boolean;
  /** The reason written in a reviewed day's autopsy; null when none was (it is optional). */
  reason: string | null;
}

export interface SeasonDayCounts {
  /** Days that reached all four pillars (includes mastery days and a standard today). */
  standard: number;
  /** Subset of `standard`. */
  mastery: number;
  /** Past real rows below four pillars (includes reviewed). */
  incomplete: number;
  /** Subset of `incomplete`. */
  reviewed: number;
  /** Subset of `reviewed` whose reason is «افت ظرفیت». */
  capacityDrop: number;
  /** Past days with no real row. */
  unlogged: number;
}

/** Days of a season from its start to its (possibly early) end. */
export function seasonDays(
  cycle: Pick<Cycle, 'id' | 'startDate' | 'endDate'>,
  logs: DailyLog[],
  logicalToday: string,
  goalFocus: GoalFocusLookup
): SeasonDay[] {
  if (!cycle.startDate || !cycle.endDate || cycle.endDate < cycle.startDate) return [];
  const range = { id: cycle.id, startDate: cycle.startDate, endDate: cycle.endDate };
  const byDate = new Map<string, DailyLog>();
  for (const log of [...logs].filter((l) => logBelongsToCycle(l, range)).sort(compareCycleLogs(cycle.id))) {
    if (isVirtualIncompletePlaceholder(log)) continue;
    if (!byDate.has(log.date)) byDate.set(log.date, log);
  }
  const out: SeasonDay[] = [];
  let day = 0;
  for (let date = cycle.startDate; date <= cycle.endDate; date = addDaysToDate(date, 1)) {
    day += 1;
    const isToday = date === logicalToday;
    const log = byDate.get(date);
    const computed = log && !isUnloggedDayLog(log) ? computeDailyProperties(log, logicalToday, goalFocus(date)) : null;
    const pillarsDone = computed?.pillarsDoneCount ?? 0;
    let state: SeasonDayState;
    if (date > logicalToday) state = 'future';
    else if (computed?.isMastery) state = 'mastery';
    else if (computed?.isStandard) state = 'standard';
    else if (isToday) state = 'open';
    else if (!computed) state = 'unlogged';
    else state = computed.statusType === 'reviewed' ? 'reviewed' : 'incomplete';
    const pillars = computed && log ? PILLAR_KEYS.filter((k) => Boolean(log[k])) : [];
    const capacityDrop = state === 'reviewed' && isCapacityDropReason(log?.failureReason);
    const written = state === 'reviewed' ? log?.failureReason?.trim() : '';
    const reason = written ? normalizeFailureReason(written) : null;
    out.push({ day, date, state, isToday, pillarsDone, pillars, capacityDrop, reason });
  }
  return out;
}

export function countSeasonDays(days: SeasonDay[]): SeasonDayCounts {
  const c: SeasonDayCounts = { standard: 0, mastery: 0, incomplete: 0, reviewed: 0, capacityDrop: 0, unlogged: 0 };
  for (const d of days) {
    if (d.state === 'standard' || d.state === 'mastery') c.standard += 1;
    if (d.state === 'mastery') c.mastery += 1;
    if (d.state === 'incomplete' || d.state === 'reviewed') c.incomplete += 1;
    if (d.state === 'reviewed') c.reviewed += 1;
    if (d.capacityDrop) c.capacityDrop += 1;
    if (d.state === 'unlogged') c.unlogged += 1;
  }
  return c;
}

/**
 * Goals that share days with a season, for the one-line summary on «مسیر» and in the season-end
 * review (PRD 3.2). Archived goals are left out (the user put them away); a goal counts once.
 */
export interface SeasonGoalSummary {
  /** Still running. */
  active: number;
  /** Ended (completed or stopped) inside or before the season's end. */
  ended: number;
}

export function summarizeSeasonGoals(
  goals: ReadonlyArray<{ startDate: string; endDate: string; status: string }>,
  season: { startDate: string; endDate: string }
): SeasonGoalSummary {
  const s: SeasonGoalSummary = { active: 0, ended: 0 };
  for (const g of goals) {
    if (!g.startDate || !g.endDate || g.endDate < season.startDate || g.startDate > season.endDate) continue;
    if (g.status === 'active') s.active += 1;
    else if (g.status === 'completed' || g.status === 'stopped') s.ended += 1;
  }
  return s;
}

/** One sentence for the season's goals, shared by «مسیر» and «مرور پایان فصل» (One Base). */
export function seasonGoalsSentenceFa(s: SeasonGoalSummary): string {
  if (s.active + s.ended === 0) return 'برای این فصل هدفی تعریف نشده است.';
  return (
    [
      s.active > 0 ? `${toPersianDigits(s.active)} هدف فعال` : null,
      s.ended > 0 ? `${toPersianDigits(s.ended)} هدف پایان‌یافته` : null,
    ]
      .filter(Boolean)
      .join('، ') + ' در بازهٔ این فصل.'
  );
}

/** Best season values across the user's real seasons (the sample never counts), for «رکوردها». */
export interface SeasonRecords {
  longestStreak: number;
  mostStandardDays: number;
  mostMasteryDays: number;
}

/**
 * Records computed from the data itself (الف۲). Before, «رکوردها» read stored all-time numbers
 * that nothing ever updated, so they showed the sample's values or only the current season.
 * The longest chain also counts the live chain carried across seasons (`globalLiveStreak`).
 */
export function seasonRecords(
  cycles: Cycle[],
  logs: DailyLog[],
  logicalToday: string,
  goalFocus: GoalFocusLookup
): SeasonRecords {
  const real = cycles.filter((c) => !isSampleCycle(c));
  const r: SeasonRecords = { longestStreak: 0, mostStandardDays: 0, mostMasteryDays: 0 };
  for (const c of real) {
    const m = computeCycleMetrics(c, logs, real, logicalToday, goalFocus);
    r.longestStreak = Math.max(r.longestStreak, m.maxPureStreak, m.globalLiveStreak);
    r.mostStandardDays = Math.max(r.mostStandardDays, m.standardDaysCount);
    r.mostMasteryDays = Math.max(r.mostMasteryDays, m.masteryDaysCount);
  }
  return r;
}
