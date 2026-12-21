import { createContext, useContext } from 'react';
import { NO_GOAL_FOCUS, type GoalFocusLookup } from '../../../shared/engine/dayFocus';

/**
 * The day → «مأموریت امروز» facts lookup (ADR-038), built once in App from the loaded goal data.
 * Every view that shows a day's state (Battlefield, heatmap, archive, cycle-end review) reads the
 * same lookup, so «روز پیشرو» never differs between screens.
 */
const GoalFocusContext = createContext<GoalFocusLookup>(NO_GOAL_FOCUS);

export const GoalFocusProvider = GoalFocusContext.Provider;

export function useGoalFocus(): GoalFocusLookup {
  return useContext(GoalFocusContext);
}
