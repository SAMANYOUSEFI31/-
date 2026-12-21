import React from 'react';
import type { Goal, Review } from '../../../shared/types';
import type { GoalLinkContext } from '../../../shared/engine/goalsEngine';
import { goalReviewDue } from '../../../shared/engine/goalsEngine';
import { isGoalEndSnoozed, type GoalEndSnoozes } from '../battlefield/dueQueue';
import { GoalEndReviewCard, type GoalEndDecision } from './GoalEndReviewCard';
import { goalEndReviewCounts } from './goalEndReview';

export interface GoalEndReviewSlotProps {
  goal: Goal;
  goals: Goal[];
  reviews: Review[];
  ctx: GoalLinkContext;
  today: string;
  snoozes: GoalEndSnoozes;
  nowMs: number;
  onDecide?: (goal: Goal, decision: GoalEndDecision, note?: string) => void;
  onSnooze: (goalId: string) => void;
  regionId: string;
}

/** The goal-end decision, on the Goals tab, when that goal is due and not snoozed. */
export const GoalEndReviewSlot: React.FC<GoalEndReviewSlotProps> = ({
  goal,
  goals,
  reviews,
  ctx,
  today,
  snoozes,
  nowMs,
  onDecide,
  onSnooze,
  regionId,
}) => {
  if (!onDecide) return null;
  if (!goalReviewDue(goal, reviews, today)) return null;
  if (isGoalEndSnoozed(snoozes, goal.id, nowMs)) return null;

  const { counts, childOutcomes } = goalEndReviewCounts(goal, goals, ctx, today);

  return (
    <GoalEndReviewCard
      id={regionId}
      goalId={goal.id}
      goalTitle={goal.title}
      periodStart={goal.startDate}
      periodEnd={goal.endDate}
      counts={counts}
      childOutcomes={childOutcomes}
      onDecide={(decision, note) => onDecide(goal, decision, note)}
      onDismissLater={() => onSnooze(goal.id)}
    />
  );
};
