/**
 * «مأموریت این فصل» as a plain goal (ADR-041 §3–§5). Pure rules only: one typed line and its
 * weekdays become a goal with one habit, so the season form, the Battlefield and the goal form
 * never keep a second kind of mission data.
 */
import type { Cycle, Goal, GoalHabit } from '../../../shared/types';
import type { GoalHabitLinkLike, GoalPillarLinkLike } from '../../../shared/engine/goalsEngine';
import { isGoalOpen } from '../../../shared/engine/goalsEngine';
import { isSampleCycle } from '../../../shared/engine/sampleData';
import { SEASON_MONTHS, seasonMonthEnd, seasonPlannedEnd } from '../../../shared/engine/seasonMonths';
import { addDaysToDate } from '../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import type { CreateGoalFlowResult } from './CreateGoalFlow';

export const MISSION_TEXT_MIN = 2;
/** Same limit as a goal and a goal-habit title on the server. */
export const MISSION_TEXT_MAX = 120;
export const EVERY_WEEKDAY: readonly number[] = [0, 1, 2, 3, 4, 5, 6];
/** Period of a mission or goal when no season is left to follow. */
export const DEFAULT_GOAL_DAYS = 30;

/** What `MissionField` edits. */
export interface MissionDraft {
  text: string;
  daysOfWeek: number[];
}

export function emptyMission(): MissionDraft {
  return { text: '', daysOfWeek: [...EVERY_WEEKDAY] };
}

/** null when the text is empty (the field is optional) or usable; else the sentence to show. */
export function missionTextIssue(text: string): string | null {
  const length = text.trim().length;
  if (length === 0) return null;
  if (length < MISSION_TEXT_MIN) return `دست‌کم ${toPersianDigits(MISSION_TEXT_MIN)} نویسه بنویس یا خالی بگذار.`;
  if (length > MISSION_TEXT_MAX) return `حداکثر ${toPersianDigits(MISSION_TEXT_MAX)} نویسه؛ کوتاه‌ترش کن.`;
  return null;
}

/** The previous season's one mission, offered again on «ادامه». */
export interface ContinuedMission extends MissionDraft {
  goalId: string;
  habitId: string;
  dimension: CreateGoalFlowResult['dimension'];
}

function sameDays(a: readonly number[], b: readonly number[]): boolean {
  return new Set(a).size === new Set(b).size && a.every((d) => b.includes(d));
}

export function buildMissionGoal(input: {
  text: string;
  daysOfWeek: number[];
  startDate: string;
  endDate: string;
  continues?: ContinuedMission | null;
}): CreateGoalFlowResult {
  const title = input.text.trim();
  const daysOfWeek = input.daysOfWeek.length ? [...input.daysOfWeek] : [...EVERY_WEEKDAY];
  const previous = input.continues ?? null;
  // ADR-024 rule 6: an unchanged step carries on as the same habit (its history stays in one place).
  const keepsHabit =
    previous !== null && title === previous.text.trim() && sameDays(daysOfWeek, previous.daysOfWeek);
  const dimension = previous?.dimension ?? null;
  return {
    title,
    meaning: null,
    dimension,
    startDate: input.startDate,
    endDate: input.endDate,
    parentId: null,
    habits: keepsHabit
      ? []
      : [{ key: 'mission', title, dimension, daysOfWeek, source: 'custom' }],
    linkHabitIds: keepsHabit ? [previous.habitId] : [],
    linkPillarKeys: [],
    continues: previous ? { goalId: previous.goalId, decision: 'continue' } : null,
  };
}

/**
 * Last planned day (day 90) of the real season running today, also while fewer months are open
 * (ADR-046 §6); null when none runs or today is that day.
 */
export function activeSeasonEnd(cycles: Cycle[], today: string): string | null {
  const season = cycles.find((c) => !isSampleCycle(c) && c.startDate <= today && today <= c.endDate);
  const end = season ? seasonPlannedEnd(season) : null;
  return end && end > today ? end : null;
}

/** Default end of a goal that starts today: the season's last day, else 30 days. */
export function defaultGoalEnd(today: string, seasonEnd: string | null | undefined): string {
  return seasonEnd && seasonEnd > today ? seasonEnd : addDaysToDate(today, DEFAULT_GOAL_DAYS - 1);
}

type LinksOfGoals = {
  habits: Pick<GoalHabit, 'id' | 'archivedAt'>[];
  links: GoalHabitLinkLike[];
  pillarLinks: GoalPillarLinkLike[];
};

function attachedHabitIds(goalId: string, ctx: LinksOfGoals): string[] {
  const live = new Set(ctx.habits.filter((h) => !h.archivedAt).map((h) => h.id));
  return ctx.links
    .filter((l) => l.goalId === goalId && !l.unlinkedAt && live.has(l.goalHabitId))
    .map((l) => l.goalHabitId);
}

function hasPillarLink(goalId: string, ctx: LinksOfGoals): boolean {
  return ctx.pillarLinks.some((l) => l.goalId === goalId && !l.unlinkedAt);
}

/**
 * «بردن زیر هدف دیگر» (ADR-046 §6): the step of a one-step goal and the goals it can move under.
 * Offered only for a goal running today that stands alone (no parent, no child) and is exactly one
 * live step without a linked pillar. null = not such a goal, or nowhere to go.
 */
export function stepMoveOf<H extends Pick<GoalHabit, 'id' | 'archivedAt'>>(
  goal: Goal,
  goals: Goal[],
  ctx: Omit<LinksOfGoals, 'habits'> & { habits: H[] },
  today: string
): { habit: H; targets: Goal[] } | null {
  const isRunning = (g: Goal) => isGoalOpen(g) && g.startDate <= today && today <= g.endDate;
  if (!isRunning(goal) || goal.parentId || goals.some((g) => g.parentId === goal.id)) return null;
  const ids = attachedHabitIds(goal.id, ctx);
  if (ids.length !== 1 || hasPillarLink(goal.id, ctx)) return null;
  const habit = ctx.habits.find((h) => h.id === ids[0]);
  const targets = goals.filter((g) => g.id !== goal.id && isRunning(g));
  return habit && targets.length > 0 ? { habit, targets } : null;
}

/**
 * Where a step written on the Battlefield goes: the one goal running today when it still has no
 * step at all, else null (= a new goal).
 */
export function quickMissionTarget(goals: Goal[], ctx: LinksOfGoals, today: string): Goal | null {
  const running = goals.filter((g) => isGoalOpen(g) && g.startDate <= today && today <= g.endDate);
  if (running.length !== 1) return null;
  const [goal] = running;
  return attachedHabitIds(goal.id, ctx).length === 0 && !hasPillarLink(goal.id, ctx) ? goal : null;
}

/**
 * «ادامه» into a new season: exactly one running root goal ends with the season (on its last open
 * day, or on day 90 of a season closed before it) and that goal is exactly one
 * step. Anything richer (two goals, two steps, a linked pillar) is left to its own goal-end review.
 */
export function continuedMissionOf(
  season: Pick<Cycle, 'startDate' | 'endDate'>,
  goals: Goal[],
  ctx: Omit<LinksOfGoals, 'habits'> & { habits: GoalHabit[] }
): ContinuedMission | null {
  const ends = [season.endDate, seasonMonthEnd(season.startDate, SEASON_MONTHS)];
  const ended = goals.filter((g) => !g.parentId && isGoalOpen(g) && ends.includes(g.endDate));
  if (ended.length !== 1) return null;
  const [goal] = ended;
  const ids = attachedHabitIds(goal.id, ctx);
  if (ids.length !== 1 || hasPillarLink(goal.id, ctx)) return null;
  const habit = ctx.habits.find((h) => h.id === ids[0]);
  if (!habit) return null;
  return {
    goalId: goal.id,
    habitId: habit.id,
    text: habit.title,
    daysOfWeek: habit.daysOfWeek?.length ? [...habit.daysOfWeek] : [...EVERY_WEEKDAY],
    dimension: (goal.dimension as CreateGoalFlowResult['dimension']) || null,
  };
}

/**
 * «ادامه» after a reload: the season form kept its text, not which goal it renews (a payment page in
 * between is enough). The same line written again for the season after is that renewal, so the
 * ended goal is closed by it instead of asking for its own review beside a copy of itself.
 */
export function renewedMissionOf(
  text: string,
  startDate: string,
  cycles: Cycle[],
  goals: Goal[],
  ctx: Omit<LinksOfGoals, 'habits'> & { habits: GoalHabit[] }
): ContinuedMission | null {
  const last = cycles
    .filter((c) => !isSampleCycle(c) && c.endDate < startDate)
    .sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
  const mission = last ? continuedMissionOf(last, goals, ctx) : null;
  return mission && mission.text.trim() === text.trim() ? mission : null;
}
