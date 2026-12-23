/**
 * «روز سخت» (ADR-052 §1): the least a goal step still counts as on a hard day (`minimumVersion`),
 * offered as today's return move. It is an offer only: accepting it writes `returnMove`, never a
 * check-in, so the mission, the day's state and every count stay as they are.
 */
import type { DayGoalFocus } from './dayFocus';
import { RETURN_MOVE_MAX_CHARS } from './returnMove';

export interface HardDayStep {
  title: string;
  minimum: string;
}

/**
 * Today's mission decides; without one, the first due step that has a «روز سخت». Nothing when the
 * deciding step has no such text or is already done today.
 */
export function hardDayStep(
  habits: ReadonlyArray<{ id: string; title: string; minimumVersion?: string | null }>,
  focus: DayGoalFocus,
  missionHabitId: string | null
): HardDayStep | null {
  const step = missionHabitId
    ? habits.find((h) => h.id === missionHabitId)
    : habits.find((h) => focus.dueGoalHabitIds.includes(h.id) && h.minimumVersion?.trim());
  const minimum = step?.minimumVersion?.trim();
  if (!step || !minimum || focus.doneGoalHabitIds.has(step.id)) return null;
  return { title: step.title.trim(), minimum };
}

/**
 * The move as it stands alone on today's tile: «۱۰ دقیقه» says nothing without its step's name.
 * When both do not fit, the user's own words go in whole and the name is left out.
 */
export function hardDayMove(step: HardDayStep): string {
  const named = `${step.title}: ${step.minimum}`;
  return named.length <= RETURN_MOVE_MAX_CHARS ? named : step.minimum;
}
