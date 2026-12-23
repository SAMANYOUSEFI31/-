/**
 * M2 / ADR-024: what goal views need about links (one prop instead of eight).
 * Pure selectors only; every rule lives in shared/engine/goalsEngine.ts (One Base).
 */
import type {
  DailyLog,
  Goal,
  GoalCheckin,
  GoalHabit,
  GoalHabitLink,
  GoalPillarLink,
  HabitKey,
} from '../../../shared/types';
import {
  isLinkActive,
  type GoalLinkContext,
  type GoalHabitLinkLike,
  type GoalPillarLogLike,
} from '../../../shared/engine/goalsEngine';

export interface GoalLinksModel {
  links: GoalHabitLink[];
  pillarLinks: GoalPillarLink[];
  /** Home days, read only — a goal never writes them. */
  pillarLogs: ReadonlyArray<Pick<DailyLog, 'date'> & Partial<Record<HabitKey, boolean>>>;
  onLinkHabit: (goal: Goal, habitId: string) => void;
  onUnlinkHabit: (goal: Goal, habitId: string) => void;
  onLinkPillar: (goal: Goal, pillarKey: HabitKey) => void;
  onUnlinkPillar: (goal: Goal, pillarKey: HabitKey) => void;
  /** «بردن زیر هدف دیگر»: the step counts for `target` from today; returns the Undo. */
  onMoveStep: (source: Goal, habitId: string, target: Goal) => () => void;
}

const noop = () => undefined;

export const EMPTY_GOAL_LINKS: GoalLinksModel = {
  links: [],
  pillarLinks: [],
  pillarLogs: [],
  onLinkHabit: noop,
  onUnlinkHabit: noop,
  onLinkPillar: noop,
  onUnlinkPillar: noop,
  onMoveStep: () => noop,
};

export function goalLinkContext(
  habits: GoalHabit[],
  checkins: GoalCheckin[],
  model: Pick<GoalLinksModel, 'links' | 'pillarLinks' | 'pillarLogs'>
): GoalLinkContext {
  return {
    habits,
    checkins,
    links: model.links,
    pillarLinks: model.pillarLinks,
    pillarLogs: model.pillarLogs as ReadonlyArray<GoalPillarLogLike>,
  };
}

/** Goals this habit is actively linked to (running goals, not detached). */
export function activeGoalsOfHabit(habitId: string, links: GoalHabitLinkLike[], goals: Goal[]): Goal[] {
  const byId = new Map(goals.map((g) => [g.id, g]));
  const out: Goal[] = [];
  for (const l of links) {
    if (l.goalHabitId !== habitId) continue;
    const g = byId.get(l.goalId);
    if (g && isLinkActive(l, g) && !out.includes(g)) out.push(g);
  }
  return out;
}

/** Habits attached to this goal now (link not detached), archived habits excluded. */
export function attachedHabitsOfGoal(goalId: string, habits: GoalHabit[], links: GoalHabitLinkLike[]): GoalHabit[] {
  const ids = new Set(links.filter((l) => l.goalId === goalId && !l.unlinkedAt).map((l) => l.goalHabitId));
  return habits.filter((h) => ids.has(h.id) && !h.archivedAt);
}

export function attachedPillarsOfGoal(goalId: string, pillarLinks: GoalPillarLink[]): HabitKey[] {
  return pillarLinks.filter((l) => l.goalId === goalId && !l.unlinkedAt).map((l) => l.pillarKey);
}

/** «بدون هدف فعال»: live habits with no active link to any running goal. */
export function habitsWithoutActiveGoal(habits: GoalHabit[], links: GoalHabitLinkLike[], goals: Goal[]): GoalHabit[] {
  return habits.filter((h) => !h.archivedAt && activeGoalsOfHabit(h.id, links, goals).length === 0);
}
