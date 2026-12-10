/**
 * Single due-layer queue on the Battlefield (ADR-023 §2).
 * At most one action layer at a time, fixed priority; never on sample data.
 */
export type DueLayer = 'missed_incomplete' | 'missed_unlogged' | 'cycle_end' | 'goal_end' | 'weekly';

export interface DueLayerInput {
  isToday: boolean;
  isSample: boolean;
  hasMissedIncomplete: boolean;
  hasMissedUnlogged: boolean;
  hasWeeklyDue: boolean;
  hasGoalEndDue: boolean;
  /** ADR-025: period over (or ended early) and no cycle-end review yet. */
  hasCycleEndDue?: boolean;
}

export function resolveDueLayer(input: DueLayerInput): DueLayer | null {
  if (!input.isToday || input.isSample) return null;
  if (input.hasMissedIncomplete) return 'missed_incomplete';
  if (input.hasMissedUnlogged) return 'missed_unlogged';
  if (input.hasCycleEndDue) return 'cycle_end';
  if (input.hasGoalEndDue) return 'goal_end';
  if (input.hasWeeklyDue) return 'weekly';
  return null;
}

export function isMissedDayLayer(layer: DueLayer | null): boolean {
  return layer === 'missed_incomplete' || layer === 'missed_unlogged';
}
