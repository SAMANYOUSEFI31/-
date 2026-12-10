import { useCallback, useMemo, useState } from 'react';
import { toReviewRequestBody } from '../sync/reviewRequestBody';
import type { Goal, GoalCheckin, GoalHabit, Review } from '../types';
import {
  archiveGoalRemote,
  createGoalHabitRemote,
  createGoalRemote,
  updateGoalHabitRemote,
  updateGoalRemote,
  upsertGoalCheckinRemote,
  deleteGoalCheckinRemote,
  type CreateGoalFlowResult,
} from '../features/goals';
import type { GoalEndDecision } from '../features/goals/GoalEndReviewCard';
import {
  enqueueOfflineMutation,
  shouldQueueOfflineMutation,
} from '../sync/storageUtils';
import {
  hydrateGoalsBundle,
  resolveGoalsLoadStateAfterFailure,
  type GoalsLoadState,
} from './goalsLoadHelpers';
import { readSessionToken } from '../shared/auth/sessionTokenStore';

export function useAppGoalsOrchestration(options: {
  ownerId: string | null | undefined;
  authToken: string | null;
  navigateTab: (tab: string, opts?: { replace?: boolean }) => void;
}) {
  const { ownerId, authToken, navigateTab } = options;

  const [reviews, setReviews] = useState<Review[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalHabits, setGoalHabits] = useState<GoalHabit[]>([]);
  const [goalCheckins, setGoalCheckins] = useState<GoalCheckin[]>([]);
  const [goalsLoadState, setGoalsLoadState] = useState<GoalsLoadState>('ready');
  const [continueGoalDraft, setContinueGoalDraft] = useState<Partial<CreateGoalFlowResult> | null>(
    null
  );

  const goalsAuth = useMemo(
    () => ({
      ownerId: ownerId || null,
      authToken,
    }),
    [ownerId, authToken]
  );

  const goalsSetters = useMemo(
    () => ({
      setGoals,
      setGoalHabits,
      setGoalCheckins,
      setGoalsLoadState,
    }),
    []
  );

  const retryGoalsLoad = useCallback(async () => {
    const token = readSessionToken();
    if (!token) return;
    try {
      await hydrateGoalsBundle(token, goalsSetters);
    } catch {
      setGoalsLoadState(resolveGoalsLoadStateAfterFailure());
    }
  }, [goalsSetters]);

  const handleCreateReview = useCallback(
    async (input: {
      scope: string;
      cycleId?: string;
      goalId?: string;
      periodStart: string;
      periodEnd: string;
      decision: string;
      note?: string;
    }) => {
      const newReview: Review = {
        id: `review-${Date.now()}`,
        scope: input.scope,
        cycleId: input.cycleId,
        goalId: input.goalId,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        decision: input.decision,
        note: input.note,
        revision: 1,
        isSynced: false,
      };
      setReviews((prev) => [...prev, newReview]);

      const guard = shouldQueueOfflineMutation({ ownerId, authToken });
      if (!guard.canSendToServer && !guard.shouldQueue) {
        return;
      }
      if (guard.shouldQueue) {
        enqueueOfflineMutation(ownerId, { type: 'CREATE_REVIEW', payload: newReview });
        return;
      }
      try {
        const res = await fetch('/api/reviews', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(toReviewRequestBody(newReview)),
        });
        if (!res.ok) {
          enqueueOfflineMutation(ownerId, { type: 'CREATE_REVIEW', payload: newReview });
          return;
        }
        const saved = await res.json();
        setReviews((prev) =>
          prev.map((r) => (r.id === newReview.id ? { ...r, ...saved, isSynced: true } : r))
        );
      } catch {
        enqueueOfflineMutation(ownerId, { type: 'CREATE_REVIEW', payload: newReview });
      }
    },
    [authToken, ownerId]
  );

  const handleCreateGoal = useCallback(
    async (result: CreateGoalFlowResult) => {
      const created = await createGoalRemote(goalsAuth, {
        title: result.title,
        meaning: result.meaning,
        dimension: result.dimension,
        startDate: result.startDate,
        endDate: result.endDate,
        parentId: result.parentId,
      });
      setGoals((prev) => [...prev, created]);
      for (const draft of result.habits) {
        const habit = await createGoalHabitRemote(goalsAuth, {
          goalId: created.id,
          title: draft.title,
          doneDefinition: draft.doneDefinition,
          minimumVersion: draft.minimumVersion,
          bankItemId: draft.bankItemId,
          bankVersion: draft.bankVersion,
          dimension: draft.dimension,
          intentionCue: draft.intentionCue,
          intentionAction: draft.intentionAction,
          intentionObstacle: draft.intentionObstacle,
          intentionFallback: draft.intentionFallback,
          daysOfWeek: draft.daysOfWeek,
        });
        setGoalHabits((prev) => [...prev, habit]);
      }
    },
    [goalsAuth]
  );

  const handleUpdateGoal = useCallback(
    async (goal: Goal, patch: Partial<Goal>) => {
      const updated = await updateGoalRemote(goalsAuth, goal, patch);
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
    },
    [goalsAuth]
  );

  const handleArchiveGoal = useCallback(
    async (goal: Goal) => {
      const updated = await archiveGoalRemote(goalsAuth, goal);
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
    },
    [goalsAuth]
  );

  const handleAddGoalHabit = useCallback(
    async (
      goal: Goal,
      input: {
        title: string;
        doneDefinition?: string;
        minimumVersion?: string;
        bankItemId?: string | null;
        bankVersion?: number | null;
        dimension?: string | null;
        intentionCue?: string | null;
        intentionAction?: string | null;
        intentionObstacle?: string | null;
        intentionFallback?: string | null;
        daysOfWeek: number[];
      }
    ) => {
      const habit = await createGoalHabitRemote(goalsAuth, {
        goalId: goal.id,
        ...input,
      });
      setGoalHabits((prev) => [...prev, habit]);
    },
    [goalsAuth]
  );

  const handleUpdateGoalHabit = useCallback(
    async (habit: GoalHabit, patch: Partial<GoalHabit>) => {
      const updated = await updateGoalHabitRemote(goalsAuth, habit, patch);
      setGoalHabits((prev) => prev.map((h) => (h.id === habit.id ? updated : h)));
    },
    [goalsAuth]
  );

  const handleToggleGoalHabitDone = useCallback(
    async (habit: GoalHabit, date: string) => {
      const existing =
        goalCheckins.find((c) => c.goalHabitId === habit.id && c.date === date) || null;

      if (existing?.state === 'done') {
        setGoalCheckins((prev) =>
          prev.filter((c) => !(c.goalHabitId === habit.id && c.date === date))
        );
        await deleteGoalCheckinRemote(goalsAuth, {
          goalHabitId: habit.id,
          goalId: habit.goalId,
          date,
          existing,
        });
        return;
      }

      const saved = await upsertGoalCheckinRemote(goalsAuth, {
        goalHabitId: habit.id,
        goalId: habit.goalId,
        date,
        state: 'done',
        existing: existing?.state === 'missed' ? existing : null,
      });
      setGoalCheckins((prev) => {
        const without = prev.filter(
          (c) => !(c.goalHabitId === habit.id && c.date === date)
        );
        return [...without, saved];
      });
    },
    [goalsAuth, goalCheckins]
  );

  const handleMarkGoalHabitMissed = useCallback(
    async (habit: GoalHabit, date: string) => {
      const existing =
        goalCheckins.find((c) => c.goalHabitId === habit.id && c.date === date) || null;
      const saved = await upsertGoalCheckinRemote(goalsAuth, {
        goalHabitId: habit.id,
        goalId: habit.goalId,
        date,
        state: 'missed',
        existing,
      });
      setGoalCheckins((prev) => {
        const without = prev.filter(
          (c) => !(c.goalHabitId === habit.id && c.date === date)
        );
        return [...without, saved];
      });
    },
    [goalsAuth, goalCheckins]
  );

  const handleGoalEndDecide = useCallback(
    async (goal: Goal, decision: GoalEndDecision, note?: string) => {
      const mapped =
        decision === 'complete'
          ? 'complete'
          : decision === 'continue'
            ? 'continue'
            : decision === 'adjust'
              ? 'adjust'
              : 'stop';
      await handleCreateReview({
        scope: 'goal_end',
        goalId: goal.id,
        periodStart: goal.startDate,
        periodEnd: goal.endDate,
        decision: mapped,
        note,
      });

      if (decision === 'complete') {
        await handleUpdateGoal(goal, { status: 'completed', endedAt: new Date().toISOString() });
      } else if (decision === 'stop') {
        await handleUpdateGoal(goal, { status: 'stopped', endedAt: new Date().toISOString() });
      } else if (decision === 'continue') {
        await handleUpdateGoal(goal, { status: 'completed', endedAt: new Date().toISOString() });
        setContinueGoalDraft({
          title: '',
          meaning: null,
          dimension: (goal.dimension as CreateGoalFlowResult['dimension']) || null,
          parentId: goal.parentId || null,
          habits: [],
        });
        navigateTab('goals');
      } else if (decision === 'adjust') {
        navigateTab('goals');
      }
    },
    [handleCreateReview, handleUpdateGoal, navigateTab]
  );

  return {
    reviews,
    setReviews,
    goals,
    goalHabits,
    goalCheckins,
    goalsLoadState,
    setGoalsLoadState,
    continueGoalDraft,
    setContinueGoalDraft,
    goalsSetters,
    retryGoalsLoad,
    handleCreateReview,
    handleCreateGoal,
    handleUpdateGoal,
    handleArchiveGoal,
    handleAddGoalHabit,
    handleUpdateGoalHabit,
    handleToggleGoalHabitDone,
    handleMarkGoalHabitMissed,
    handleGoalEndDecide,
  };
}
