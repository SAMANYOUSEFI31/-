/**
 * Which goal-end review the Goals tab shows, and the counts on that card.
 * The battlefield queue uses the same due rule and the same 24-hour snooze.
 */
import type { Goal, Review } from '../../../shared/types';
import {
  goalLinkedSummary,
  goalReviewDue,
  type GoalLinkContext,
  type GoalSummaryCounts,
} from '../../../shared/engine/goalsEngine';
import { isGoalEndSnoozed, type GoalEndSnoozes } from '../battlefield/dueQueue';

export function firstUnsnoozedDueGoal(
  goals: Goal[],
  reviews: Review[],
  today: string,
  snoozes: GoalEndSnoozes,
  nowMs: number
): Goal | null {
  return (
    goals.find(
      (goal) => goalReviewDue(goal, reviews, today) && !isGoalEndSnoozed(snoozes, goal.id, nowMs)
    ) || null
  );
}

export function goalEndReviewCounts(
  goal: Goal,
  goals: Goal[],
  ctx: GoalLinkContext,
  today: string
): { counts: GoalSummaryCounts; childOutcomes: Array<{ title: string; counts: GoalSummaryCounts }> } {
  const counts = goalLinkedSummary(goal, ctx, today);
  const childOutcomes = goal.parentId
    ? []
    : goals
        .filter((child) => child.parentId === goal.id)
        .map((child) => ({
          title: child.title,
          counts: goalLinkedSummary(child, ctx, today),
        }));
  return { counts, childOutcomes };
}
