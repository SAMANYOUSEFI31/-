import type { Goal, GoalCheckin, GoalHabit, GoalHabitLink, GoalPillarLink } from '../../shared/types';
import { fetchGoalsBundle } from '../features/goals';

export type GoalsLoadState = 'loading' | 'ready' | 'error' | 'offline';

export function resolveGoalsLoadStateAfterFetch(): 'ready' | 'offline' {
  return typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'ready';
}

export function resolveGoalsLoadStateAfterFailure(): 'error' | 'offline' {
  return typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error';
}

export type GoalsBundleSetters = {
  setGoals: (goals: Goal[]) => void;
  setGoalHabits: (habits: GoalHabit[]) => void;
  setGoalCheckins: (checkins: GoalCheckin[]) => void;
  setGoalHabitLinks: (links: GoalHabitLink[]) => void;
  setGoalPillarLinks: (links: GoalPillarLink[]) => void;
  setGoalsLoadState: (state: GoalsLoadState) => void;
};

/**
 * Shared Goals hydrate path for boot + retry.
 * Caller owns try/catch (and console.warn on boot). Throws when fetch fails.
 */
export async function hydrateGoalsBundle(
  token: string,
  setters: GoalsBundleSetters,
  options?: { isCancelled?: () => boolean; markLoading?: boolean }
): Promise<void> {
  const cancelled = () => Boolean(options?.isCancelled?.());
  if (options?.markLoading !== false && !cancelled()) {
    setters.setGoalsLoadState('loading');
  }
  const bundle = await fetchGoalsBundle(token);
  if (cancelled()) return;
  setters.setGoals(bundle.goals);
  setters.setGoalHabits(bundle.habits);
  setters.setGoalCheckins(bundle.checkins);
  setters.setGoalHabitLinks(bundle.links);
  setters.setGoalPillarLinks(bundle.pillarLinks);
  setters.setGoalsLoadState(resolveGoalsLoadStateAfterFetch());
}
