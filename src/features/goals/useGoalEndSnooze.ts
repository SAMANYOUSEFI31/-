import { useCallback, useState } from 'react';
import { safeGetLocalStorage, safeSetLocalStorage } from '../../sync/storageUtils';
import {
  GOAL_END_SNOOZE_KEY,
  parseGoalEndSnoozes,
  snoozeGoalEnd,
  type GoalEndSnoozes,
} from '../battlefield/dueQueue';

/** One device snooze for the goal-end card, shared by the Goals tab and the battlefield queue. */
export function useGoalEndSnooze(): {
  snoozes: GoalEndSnoozes;
  snooze: (goalId: string) => void;
} {
  const [snoozes, setSnoozes] = useState<GoalEndSnoozes>(() =>
    parseGoalEndSnoozes(safeGetLocalStorage(GOAL_END_SNOOZE_KEY))
  );

  const snooze = useCallback((goalId: string) => {
    setSnoozes((prev) => {
      const next = snoozeGoalEnd(prev, goalId, Date.now());
      safeSetLocalStorage(GOAL_END_SNOOZE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return { snoozes, snooze };
}
