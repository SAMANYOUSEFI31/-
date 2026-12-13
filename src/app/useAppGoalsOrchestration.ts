import { useCallback, useEffect, useMemo, useState } from 'react';
import { toReviewRequestBody } from '../sync/reviewRequestBody';
import type {
  Goal,
  GoalCheckin,
  GoalHabit,
  GoalHabitLink,
  GoalPillarLink,
  HabitKey,
  Review,
} from '../types';
import {
  linkCountFromFor,
  nextLinkStateOnLink,
  nextLinkStateOnUnlink,
  resolveHabitLinks,
  type LinkStateFields,
} from '../engine/goalsEngine';
import {
  archiveGoalRemote,
  createGoalHabitRemote,
  createGoalRemote,
  updateGoalHabitRemote,
  updateGoalRemote,
  upsertGoalCheckinRemote,
  deleteGoalCheckinRemote,
  linkGoalHabitRemote,
  unlinkGoalHabitRemote,
  linkGoalPillarRemote,
  unlinkGoalPillarRemote,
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
import { isGuestQueueOwner } from '../sync/storageCore';
import { loadGuestDomain, saveGuestDomain } from '../sync/guestDomainStore';

export function useAppGoalsOrchestration(options: {
  ownerId: string | null | undefined;
  authToken: string | null;
  navigateTab: (tab: string, opts?: { replace?: boolean }) => void;
  /** Logical today (night-owl cutoff applied) — link periods use the user's day. */
  getToday: () => string;
}) {
  const { ownerId, authToken, navigateTab, getToday } = options;

  const [reviews, setReviews] = useState<Review[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalHabits, setGoalHabits] = useState<GoalHabit[]>([]);
  const [goalCheckins, setGoalCheckins] = useState<GoalCheckin[]>([]);
  const [rawGoalHabitLinks, setGoalHabitLinks] = useState<GoalHabitLink[]>([]);
  const [goalPillarLinks, setGoalPillarLinks] = useState<GoalPillarLink[]>([]);
  const [goalsLoadState, setGoalsLoadState] = useState<GoalsLoadState>('ready');
  const [continueGoalDraft, setContinueGoalDraft] = useState<Partial<CreateGoalFlowResult> | null>(
    null
  );

  // Guest persistence (src/sync/guestDomainStore.ts): a guest's goals and reviews survive reload.
  // `guestHydratedFor` is state, not a ref, so the save effect first runs on the render that
  // already holds the loaded data and can never overwrite storage with the initial empty arrays.
  const isGuest = isGuestQueueOwner(ownerId);
  const [guestHydratedFor, setGuestHydratedFor] = useState<string | null>(null);
  useEffect(() => {
    if (!isGuest) {
      setGuestHydratedFor(null);
      return;
    }
    const stored = loadGuestDomain();
    setReviews(stored.reviews);
    setGoals(stored.goals);
    setGoalHabits(stored.goalHabits);
    setGoalCheckins(stored.goalCheckins);
    setGoalHabitLinks(stored.goalHabitLinks);
    setGoalPillarLinks(stored.goalPillarLinks);
    setGoalsLoadState('ready');
    setGuestHydratedFor('guest');
  }, [isGuest]);
  useEffect(() => {
    if (!isGuest || guestHydratedFor !== 'guest') return;
    saveGuestDomain({
      reviews,
      goals,
      goalHabits,
      goalCheckins,
      goalHabitLinks: rawGoalHabitLinks,
      goalPillarLinks,
    });
  }, [isGuest, guestHydratedFor, reviews, goals, goalHabits, goalCheckins, rawGoalHabitLinks, goalPillarLinks]);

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
      setGoalHabitLinks,
      setGoalPillarLinks,
      setGoalsLoadState,
    }),
    []
  );

  /** Real link rows + synthesized links for un-migrated legacy habits (never resurrects). */
  const goalHabitLinks = useMemo(
    () => resolveHabitLinks(goalHabits, rawGoalHabitLinks, goals) as GoalHabitLink[],
    [goalHabits, rawGoalHabitLinks, goals]
  );

  const putLocalHabitLink = useCallback(
    (goalId: string, goalHabitId: string, next: LinkStateFields, server?: GoalHabitLink) => {
      setGoalHabitLinks((prev) => {
        const without = prev.filter((l) => !(l.goalId === goalId && l.goalHabitId === goalHabitId));
        const base = prev.find((l) => l.goalId === goalId && l.goalHabitId === goalHabitId);
        return [...without, { ...base, goalId, goalHabitId, ...next, ...(server || {}), isSynced: !!server }];
      });
    },
    []
  );

  const putLocalPillarLink = useCallback(
    (goalId: string, pillarKey: HabitKey, next: LinkStateFields, server?: GoalPillarLink) => {
      setGoalPillarLinks((prev) => {
        const without = prev.filter((l) => !(l.goalId === goalId && l.pillarKey === pillarKey));
        const base = prev.find((l) => l.goalId === goalId && l.pillarKey === pillarKey);
        return [...without, { ...base, goalId, pillarKey, ...next, ...(server || {}), isSynced: !!server }];
      });
    },
    []
  );

  const handleLinkGoalHabit = useCallback(
    async (goal: Goal, goalHabitId: string, opts?: { withGoalCreation?: boolean }) => {
      const countFrom = linkCountFromFor(goal, getToday(), opts);
      const existing =
        goalHabitLinks.find((l) => l.goalId === goal.id && l.goalHabitId === goalHabitId) || null;
      const next = nextLinkStateOnLink(existing as LinkStateFields | null, countFrom);
      if (!next) return;
      putLocalHabitLink(goal.id, goalHabitId, next);
      const r = await linkGoalHabitRemote(goalsAuth, { goalId: goal.id, goalHabitId, countFrom });
      if (r.data) putLocalHabitLink(goal.id, goalHabitId, next, r.data);
    },
    [getToday, goalHabitLinks, goalsAuth, putLocalHabitLink]
  );

  const handleUnlinkGoalHabit = useCallback(
    async (goal: Goal, goalHabitId: string) => {
      const existing = goalHabitLinks.find((l) => l.goalId === goal.id && l.goalHabitId === goalHabitId);
      if (!existing) return;
      const unlinkedOn = getToday();
      const next = nextLinkStateOnUnlink(existing as LinkStateFields, unlinkedOn, new Date().toISOString());
      if (!next) return;
      putLocalHabitLink(goal.id, goalHabitId, next);
      const r = await unlinkGoalHabitRemote(goalsAuth, { goalId: goal.id, goalHabitId, unlinkedOn });
      if (r.data) putLocalHabitLink(goal.id, goalHabitId, next, r.data);
    },
    [getToday, goalHabitLinks, goalsAuth, putLocalHabitLink]
  );

  const handleLinkGoalPillar = useCallback(
    async (goal: Goal, pillarKey: HabitKey, opts?: { withGoalCreation?: boolean }) => {
      const countFrom = linkCountFromFor(goal, getToday(), opts);
      const existing = goalPillarLinks.find((l) => l.goalId === goal.id && l.pillarKey === pillarKey) || null;
      const next = nextLinkStateOnLink(existing as LinkStateFields | null, countFrom);
      if (!next) return;
      putLocalPillarLink(goal.id, pillarKey, next);
      const r = await linkGoalPillarRemote(goalsAuth, { goalId: goal.id, pillarKey, countFrom });
      if (r.data) putLocalPillarLink(goal.id, pillarKey, next, r.data);
    },
    [getToday, goalPillarLinks, goalsAuth, putLocalPillarLink]
  );

  const handleUnlinkGoalPillar = useCallback(
    async (goal: Goal, pillarKey: HabitKey) => {
      const existing = goalPillarLinks.find((l) => l.goalId === goal.id && l.pillarKey === pillarKey);
      if (!existing) return;
      const unlinkedOn = getToday();
      const next = nextLinkStateOnUnlink(existing as LinkStateFields, unlinkedOn, new Date().toISOString());
      if (!next) return;
      putLocalPillarLink(goal.id, pillarKey, next);
      const r = await unlinkGoalPillarRemote(goalsAuth, { goalId: goal.id, pillarKey, unlinkedOn });
      if (r.data) putLocalPillarLink(goal.id, pillarKey, next, r.data);
    },
    [getToday, goalPillarLinks, goalsAuth, putLocalPillarLink]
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
      // Habits made with the goal count from the goal start (the user chose that start).
      const countFrom = linkCountFromFor(created, getToday(), { withGoalCreation: true });
      for (const draft of result.habits) {
        const habit = await createGoalHabitRemote(goalsAuth, {
          goalId: created.id,
          countFrom,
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
        putLocalHabitLink(created.id, habit.id, nextLinkStateOnLink(null, countFrom)!);
      }
      // «عادت‌های فعلی من»: picking an existing habit / home pillar = a link, not a copy.
      for (const habitId of result.linkHabitIds || []) {
        const next = nextLinkStateOnLink(null, countFrom)!;
        putLocalHabitLink(created.id, habitId, next);
        const r = await linkGoalHabitRemote(goalsAuth, { goalId: created.id, goalHabitId: habitId, countFrom });
        if (r.data) putLocalHabitLink(created.id, habitId, next, r.data);
      }
      for (const pillarKey of result.linkPillarKeys || []) {
        const next = nextLinkStateOnLink(null, countFrom)!;
        putLocalPillarLink(created.id, pillarKey, next);
        const r = await linkGoalPillarRemote(goalsAuth, { goalId: created.id, pillarKey, countFrom });
        if (r.data) putLocalPillarLink(created.id, pillarKey, next, r.data);
      }
    },
    [goalsAuth, getToday, putLocalHabitLink, putLocalPillarLink]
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
      // A habit added later counts from today — earlier days are never «ثبت‌نشده» (ADR-023 §5).
      const countFrom = linkCountFromFor(goal, getToday());
      const habit = await createGoalHabitRemote(goalsAuth, {
        goalId: goal.id,
        countFrom,
        ...input,
      });
      setGoalHabits((prev) => [...prev, habit]);
      putLocalHabitLink(goal.id, habit.id, nextLinkStateOnLink(null, countFrom)!);
    },
    [goalsAuth, getToday, putLocalHabitLink]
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
          goalId: habit.goalId || undefined,
          date,
          existing,
        });
        return;
      }

      const saved = await upsertGoalCheckinRemote(goalsAuth, {
        goalHabitId: habit.id,
        goalId: habit.goalId || undefined,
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
        goalId: habit.goalId || undefined,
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
        // ADR-024 rule 6: «ادامه با بازهٔ تازه» carries the links; no habit is rewritten.
        const archivedIds = new Set(goalHabits.filter((h) => h.archivedAt).map((h) => h.id));
        setContinueGoalDraft({
          title: '',
          meaning: null,
          dimension: (goal.dimension as CreateGoalFlowResult['dimension']) || null,
          parentId: goal.parentId || null,
          habits: [],
          linkHabitIds: goalHabitLinks
            .filter((l) => l.goalId === goal.id && !l.unlinkedAt && !archivedIds.has(l.goalHabitId))
            .map((l) => l.goalHabitId),
          linkPillarKeys: goalPillarLinks
            .filter((l) => l.goalId === goal.id && !l.unlinkedAt)
            .map((l) => l.pillarKey),
        });
        navigateTab('goals');
      } else if (decision === 'adjust') {
        navigateTab('goals');
      }
    },
    [handleCreateReview, handleUpdateGoal, navigateTab, goalHabits, goalHabitLinks, goalPillarLinks]
  );

  return {
    reviews,
    setReviews,
    goals,
    goalHabits,
    goalCheckins,
    goalHabitLinks,
    goalPillarLinks,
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
    handleLinkGoalHabit,
    handleUnlinkGoalHabit,
    handleLinkGoalPillar,
    handleUnlinkGoalPillar,
  };
}
