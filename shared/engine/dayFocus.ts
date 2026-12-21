/**
 * «مأموریت امروز» (ADR-038, PRD 1.2): which goal habit is a day's mission, and whether it was
 * done. Pure; the day's mission choice is `DailyLog.focusGoalHabitId`, everything else is derived.
 *
 *  - 0 due goal habits → no mission (a standard day stays standard; no «روز پیشرو»).
 *  - 1 due goal habit  → that habit is the mission without a pick.
 *  - many due          → the user's pick (`focusGoalHabitId`) decides; no pick, or a pick that
 *                        is not due that day, means no mission.
 *
 * Due on the open day (logicalToday and later) is the live due rule (ADR-024 rule 3, the same
 * list «اهداف امروز» shows). A closed day keeps what its goals counted as expected that day
 * (link period, schedule, archive, goal range), so ending a goal later never rewrites an
 * earlier «روز پیشرو».
 */
import {
  dueGoalsForHabitOn,
  isHabitArchivedOn,
  isHabitScheduledOn,
  linkCoversDate,
  type GoalCheckinLike,
  type GoalHabitLike,
  type GoalHabitLinkLike,
  type GoalLike,
} from './goalsEngine';

/** Goal-side facts of one day that decide its mission. */
export interface DayGoalFocus {
  /** Goal habits due on the day, each once. */
  dueGoalHabitIds: readonly string[];
  /** Goal habits with a «done» check-in on the day. */
  doneGoalHabitIds: ReadonlySet<string>;
}

export const NO_DAY_GOAL_FOCUS: DayGoalFocus = Object.freeze({
  dueGoalHabitIds: Object.freeze([]) as readonly string[],
  doneGoalHabitIds: new Set<string>(),
});

export type GoalFocusLookup = (date: string) => DayGoalFocus;

/** For callers with no goal data (sample cycle, goals off): no day has a mission. */
export const NO_GOAL_FOCUS: GoalFocusLookup = () => NO_DAY_GOAL_FOCUS;

export interface GoalFocusSource {
  goals: GoalLike[];
  habits: Array<GoalHabitLike & { id: string }>;
  links: GoalHabitLinkLike[];
  checkins: Pick<GoalCheckinLike, 'goalHabitId' | 'date' | 'state'>[];
}

function countedOnClosedDay(
  habit: GoalHabitLike & { id: string },
  links: GoalHabitLinkLike[],
  goalById: Map<string, GoalLike>,
  date: string
): boolean {
  if (isHabitArchivedOn(habit, date) || !isHabitScheduledOn(habit, date)) return false;
  return links.some((l) => {
    if (l.goalHabitId !== habit.id) return false;
    const goal = goalById.get(l.goalId);
    if (!goal || date < goal.startDate || date > goal.endDate) return false;
    return linkCoversDate(l, date);
  });
}

/** Goal habits due on `date` (see the module note for open vs closed days). */
export function dueGoalHabitIdsOn(
  source: GoalFocusSource,
  date: string,
  logicalToday: string
): string[] {
  const out: string[] = [];
  if (date >= logicalToday) {
    for (const habit of source.habits) {
      if (dueGoalsForHabitOn(habit, source.links, source.goals, date).length > 0) out.push(habit.id);
    }
    return out;
  }
  const goalById = new Map(source.goals.map((g) => [g.id, g]));
  for (const habit of source.habits) {
    if (countedOnClosedDay(habit, source.links, goalById, date)) out.push(habit.id);
  }
  return out;
}

/** One lookup per goal-data snapshot; each date is computed once. */
export function buildGoalFocusLookup(source: GoalFocusSource, logicalToday: string): GoalFocusLookup {
  if (source.habits.length === 0) return NO_GOAL_FOCUS;
  const doneByDate = new Map<string, Set<string>>();
  for (const c of source.checkins) {
    if (c.state !== 'done') continue;
    const set = doneByDate.get(c.date) ?? new Set<string>();
    set.add(c.goalHabitId);
    doneByDate.set(c.date, set);
  }
  const cache = new Map<string, DayGoalFocus>();
  return (date: string) => {
    const hit = cache.get(date);
    if (hit) return hit;
    const focus: DayGoalFocus = {
      dueGoalHabitIds: dueGoalHabitIdsOn(source, date, logicalToday),
      doneGoalHabitIds: doneByDate.get(date) ?? NO_DAY_GOAL_FOCUS.doneGoalHabitIds,
    };
    cache.set(date, focus);
    return focus;
  };
}

/** The day's mission: the single due habit, else the user's pick when it is due; else null. */
export function resolveEffectiveFocusHabitId(
  dueGoalHabitIds: readonly string[],
  focusGoalHabitId: string | null | undefined
): string | null {
  if (dueGoalHabitIds.length === 0) return null;
  if (dueGoalHabitIds.length === 1) return dueGoalHabitIds[0];
  return focusGoalHabitId && dueGoalHabitIds.includes(focusGoalHabitId) ? focusGoalHabitId : null;
}

/** «روز پیشرو»: a standard day whose mission has a «done» check-in. */
export function isMasteryDay(
  isStandard: boolean,
  effectiveFocusHabitId: string | null,
  focus: DayGoalFocus
): boolean {
  return isStandard && effectiveFocusHabitId !== null && focus.doneGoalHabitIds.has(effectiveFocusHabitId);
}
