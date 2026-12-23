import { useCallback, useMemo, useRef, useState } from 'react';
import { toReviewRequestBody } from '../sync/reviewRequestBody';
import { datasetGenerationHeaders } from '../sync/datasetGeneration';
import type {
  Goal,
  GoalCheckin,
  GoalHabit,
  GoalHabitLink,
  GoalPillarLink,
  HabitKey,
  Review,
} from '../../shared/types';
import {
  linkCountFromFor,
  nextLinkStateOnLink,
  nextLinkStateOnUnlink,
  nextHabitArchiveState,
  type LinkStateFields,
} from '../../shared/engine/goalsEngine';
import {
  createGoalHabitRemote,
  createGoalRemote,
  updateGoalHabitRemote,
  updateGoalRemote,
  upsertGoalCheckinRemote,
  deleteGoalCheckinRemote,
  newGoalCheckinId,
  applyCheckinIntent,
  findCheckin,
  reconcileCheckin,
  type GoalCheckinIntent,
  linkGoalHabitRemote,
  unlinkGoalHabitRemote,
  linkGoalPillarRemote,
  unlinkGoalPillarRemote,
  type CreateGoalFlowResult,
} from '../features/goals';
import type { GoalEndDecision } from '../features/goals/GoalEndReviewCard';
import { PassRequiredFromServer } from '../features/goals/goalsMutations';
import type { GoalRefusal } from './passGateClient';
import { passRequiredMessageFa, type PassGateReason } from '../../shared/offer/entitlement';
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

export type GoalCreateOutcome = 'created' | 'refused';

export interface CreateGoalOptions {
  /** ADR-041 §3: right after a new season the client profile may be stale; the server decides. */
  skipClientGate?: boolean;
  /** false when the caller keeps the refused text itself (the Battlefield field). */
  keepRefusedInput?: boolean;
}

export function useAppGoalsOrchestration(options: {
  ownerId: string | null | undefined;
  authToken: string | null;
  navigateTab: (tab: string, opts?: { replace?: boolean }) => void;
  /** Logical today (night-owl cutoff applied) — link periods use the user's day. */
  getToday: () => string;
  /** ADR-040: null when a new goal is allowed today; else the sentence to show (passGateClient). */
  goalPassRefusal?: () => GoalRefusal | null;
  /** Show a refused create (402 PASS_REQUIRED or the client preflight); the input is kept. */
  onPassRequired?: (messageFa: string, reason?: PassGateReason) => void;
}) {
  const { ownerId, authToken, navigateTab, getToday, goalPassRefusal, onPassRequired } = options;

  const [reviews, setReviews] = useState<Review[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalHabits, setGoalHabits] = useState<GoalHabit[]>([]);
  const [goalCheckins, setGoalCheckins] = useState<GoalCheckin[]>([]);
  const [goalHabitLinks, setGoalHabitLinks] = useState<GoalHabitLink[]>([]);
  const [goalPillarLinks, setGoalPillarLinks] = useState<GoalPillarLink[]>([]);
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
      setGoalHabitLinks,
      setGoalPillarLinks,
      setGoalsLoadState,
    }),
    []
  );

  // Latest links: an «بازگردانی» runs from the render before its action, so a closure copy would
  // not hold the row it has to reverse.
  const habitLinksRef = useRef(goalHabitLinks);
  habitLinksRef.current = goalHabitLinks;
  const pillarLinksRef = useRef(goalPillarLinks);
  pillarLinksRef.current = goalPillarLinks;

  const putLocalHabitLink = useCallback(
    (goalId: string, goalHabitId: string, next: LinkStateFields, server?: GoalHabitLink) => {
      const put = (prev: GoalHabitLink[]): GoalHabitLink[] => {
        const without = prev.filter((l) => !(l.goalId === goalId && l.goalHabitId === goalHabitId));
        const base = prev.find((l) => l.goalId === goalId && l.goalHabitId === goalHabitId);
        return [...without, { ...base, goalId, goalHabitId, ...next, ...(server || {}), isSynced: !!server }];
      };
      habitLinksRef.current = put(habitLinksRef.current);
      setGoalHabitLinks(put);
    },
    []
  );

  const putLocalPillarLink = useCallback(
    (goalId: string, pillarKey: HabitKey, next: LinkStateFields, server?: GoalPillarLink) => {
      const put = (prev: GoalPillarLink[]): GoalPillarLink[] => {
        const without = prev.filter((l) => !(l.goalId === goalId && l.pillarKey === pillarKey));
        const base = prev.find((l) => l.goalId === goalId && l.pillarKey === pillarKey);
        return [...without, { ...base, goalId, pillarKey, ...next, ...(server || {}), isSynced: !!server }];
      };
      pillarLinksRef.current = put(pillarLinksRef.current);
      setGoalPillarLinks(put);
    },
    []
  );

  const handleLinkGoalHabit = useCallback(
    async (goal: Goal, goalHabitId: string, opts?: { withGoalCreation?: boolean }) => {
      const countFrom = linkCountFromFor(goal, getToday(), opts);
      const existing =
        habitLinksRef.current.find((l) => l.goalId === goal.id && l.goalHabitId === goalHabitId) || null;
      const next = nextLinkStateOnLink(existing as LinkStateFields | null, countFrom);
      if (!next) return;
      putLocalHabitLink(goal.id, goalHabitId, next);
      const r = await linkGoalHabitRemote(goalsAuth, { goalId: goal.id, goalHabitId, countFrom });
      if (r.data) putLocalHabitLink(goal.id, goalHabitId, next, r.data);
    },
    [getToday, goalsAuth, putLocalHabitLink]
  );

  const handleUnlinkGoalHabit = useCallback(
    async (goal: Goal, goalHabitId: string) => {
      const existing = habitLinksRef.current.find((l) => l.goalId === goal.id && l.goalHabitId === goalHabitId);
      if (!existing) return;
      const unlinkedOn = getToday();
      const next = nextLinkStateOnUnlink(existing as LinkStateFields, unlinkedOn, new Date().toISOString());
      if (!next) return;
      putLocalHabitLink(goal.id, goalHabitId, next);
      const r = await unlinkGoalHabitRemote(goalsAuth, { goalId: goal.id, goalHabitId, unlinkedOn });
      if (r.data) putLocalHabitLink(goal.id, goalHabitId, next, r.data);
    },
    [getToday, goalsAuth, putLocalHabitLink]
  );

  const handleLinkGoalPillar = useCallback(
    async (goal: Goal, pillarKey: HabitKey, opts?: { withGoalCreation?: boolean }) => {
      const countFrom = linkCountFromFor(goal, getToday(), opts);
      const existing = pillarLinksRef.current.find((l) => l.goalId === goal.id && l.pillarKey === pillarKey) || null;
      const next = nextLinkStateOnLink(existing as LinkStateFields | null, countFrom);
      if (!next) return;
      putLocalPillarLink(goal.id, pillarKey, next);
      const r = await linkGoalPillarRemote(goalsAuth, { goalId: goal.id, pillarKey, countFrom });
      if (r.data) putLocalPillarLink(goal.id, pillarKey, next, r.data);
    },
    [getToday, goalsAuth, putLocalPillarLink]
  );

  const handleUnlinkGoalPillar = useCallback(
    async (goal: Goal, pillarKey: HabitKey) => {
      const existing = pillarLinksRef.current.find((l) => l.goalId === goal.id && l.pillarKey === pillarKey);
      if (!existing) return;
      const unlinkedOn = getToday();
      const next = nextLinkStateOnUnlink(existing as LinkStateFields, unlinkedOn, new Date().toISOString());
      if (!next) return;
      putLocalPillarLink(goal.id, pillarKey, next);
      const r = await unlinkGoalPillarRemote(goalsAuth, { goalId: goal.id, pillarKey, unlinkedOn });
      if (r.data) putLocalPillarLink(goal.id, pillarKey, next, r.data);
    },
    [getToday, goalsAuth, putLocalPillarLink]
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
          headers: datasetGenerationHeaders(ownerId, {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          }),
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
    async (result: CreateGoalFlowResult, options: CreateGoalOptions = {}): Promise<GoalCreateOutcome> => {
      // ADR-040: a new goal after the free season needs a pass. The flow reopens with the
      // user's own input (never lost), and the reason is shown.
      const keepInput = (messageFa: string, reason?: PassGateReason) => {
        if (options.keepRefusedInput !== false) setContinueGoalDraft({ ...result });
        onPassRequired?.(messageFa, reason);
      };
      const refusal = options.skipClientGate ? null : (goalPassRefusal?.() ?? null);
      if (refusal) {
        // The form that called this clears its draft as it closes; put the input back after that.
        await Promise.resolve();
        keepInput(refusal.messageFa, refusal.reason);
        return 'refused';
      }
      let created: Goal;
      try {
        created = await createGoalRemote(goalsAuth, {
          title: result.title,
          meaning: result.meaning,
          dimension: result.dimension,
          startDate: result.startDate,
          endDate: result.endDate,
          parentId: result.parentId,
        });
      } catch (error) {
        if (error instanceof PassRequiredFromServer) {
          keepInput(error.messageFa || passRequiredMessageFa('goal', error.reason), error.reason);
          return 'refused';
        }
        throw error;
      }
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
      // «ادامه / تنظیم مسیر»: only now — the new period exists — the old goal closes and the
      // goal-end review is saved. Cancel before this point changed nothing.
      const follows = result.continues;
      const predecessor = follows ? goals.find((g) => g.id === follows.goalId) : undefined;
      if (follows && predecessor && (predecessor.status || 'active') === 'active') {
        await handleCreateReview({
          scope: 'goal_end',
          goalId: predecessor.id,
          periodStart: predecessor.startDate,
          periodEnd: predecessor.endDate,
          decision: follows.decision,
          note: follows.note,
        });
        const closed = await updateGoalRemote(goalsAuth, predecessor, {
          status: 'completed',
          endedAt: new Date().toISOString(),
        });
        setGoals((prev) => prev.map((g) => (g.id === predecessor.id ? closed : g)));
      }
      return 'created';
    },
    [goals, goalsAuth, getToday, goalPassRefusal, onPassRequired, handleCreateReview, putLocalHabitLink, putLocalPillarLink]
  );

  const handleUpdateGoal = useCallback(
    async (goal: Goal, patch: Partial<Goal>) => {
      const movesRange = patch.startDate !== undefined || patch.endDate !== undefined;
      const updated = await updateGoalRemote(
        goalsAuth,
        goal,
        movesRange ? { ...patch, clientLogicalToday: getToday() } : patch
      );
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
    },
    [goalsAuth, getToday]
  );

  /**
   * A status change like any other, not the queue's ARCHIVE_GOAL: that one drops a pending create of
   * the goal and any later update, so an offline archive could not be undone.
   */
  const handleArchiveGoal = useCallback(
    (goal: Goal) => handleUpdateGoal(goal, { status: 'archived' }),
    [handleUpdateGoal]
  );

  /**
   * «بردن زیر هدف دیگر» (ADR-046 §6). The step's row and ticks are not touched: `target` counts it
   * from today, `source` keeps every day before today and is archived. Returns the Undo.
   */
  const handleMoveStep = useCallback(
    (source: Goal, goalHabitId: string, target: Goal): (() => void) => {
      const status = source.status || 'active';
      const showStatus = (next: string) =>
        setGoals((prev) => prev.map((g) => (g.id === source.id ? { ...g, status: next } : g)));
      const store = (saved: Goal) => setGoals((prev) => prev.map((g) => (g.id === saved.id ? saved : g)));
      const wasShared = habitLinksRef.current.some(
        (l) => l.goalId === target.id && l.goalHabitId === goalHabitId && !l.unlinkedAt
      );
      let isUndone = false;
      showStatus('archived');
      const moved = (async () => {
        // The new link first: at no point is the step without a goal.
        if (!wasShared) await handleLinkGoalHabit(target, goalHabitId);
        await handleUnlinkGoalHabit(source, goalHabitId);
        const archived = await updateGoalRemote(goalsAuth, source, { status: 'archived' });
        if (!isUndone) store(archived);
        return archived;
      })();
      return () => {
        if (isUndone) return;
        isUndone = true;
        showStatus(status);
        void moved.then(async (archived) => {
          await handleLinkGoalHabit(source, goalHabitId);
          if (!wasShared) await handleUnlinkGoalHabit(target, goalHabitId);
          store(await updateGoalRemote(goalsAuth, archived, { status }));
        });
      };
    },
    [goalsAuth, handleLinkGoalHabit, handleUnlinkGoalHabit]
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
      let next: Partial<GoalHabit> = patch;
      if (patch.archivedAt !== undefined) {
        // Archive / restore is a dated state: the past keeps counting (One Base: goalsEngine).
        const archive = nextHabitArchiveState(
          habit,
          patch.archivedAt != null,
          getToday(),
          new Date().toISOString()
        );
        next = { ...patch };
        delete next.archivedAt;
        if (archive) Object.assign(next, archive);
        if (Object.keys(next).length === 0) return;
      }
      const updated = await updateGoalHabitRemote(goalsAuth, habit, next);
      setGoalHabits((prev) => prev.map((h) => (h.id === habit.id ? updated : h)));
    },
    [goalsAuth, getToday]
  );

  // Latest check-ins for rapid taps (a closure copy would compute from a stale list).
  const checkinsRef = useRef(goalCheckins);
  checkinsRef.current = goalCheckins;

  /**
   * One write path for a goal-habit day (item 3): the UI changes at once (optimistic, like the
   * home pillars), the request goes through the offline-safe mutation (queue on failure), and
   * a late reply only lands if no newer tap replaced it.
   */
  const commitGoalCheckin = useCallback(
    async (habit: GoalHabit, date: string, intent: GoalCheckinIntent) => {
      const existing = findCheckin(checkinsRef.current, habit.id, date);
      if (intent === 'clear' && !existing) return;
      if (intent !== 'clear' && existing?.state === intent) return;
      const id = existing?.id || newGoalCheckinId();
      const optimistic = applyCheckinIntent(checkinsRef.current, habit.id, date, intent, id);
      checkinsRef.current = optimistic;
      setGoalCheckins(optimistic);

      const clientLogicalToday = getToday();
      if (intent === 'clear') {
        await deleteGoalCheckinRemote(goalsAuth, {
          goalHabitId: habit.id,
          date,
          existing: existing!,
          clientLogicalToday,
        });
        return;
      }
      const saved = await upsertGoalCheckinRemote(goalsAuth, {
        goalHabitId: habit.id,
        date,
        state: intent,
        existing,
        id,
        clientLogicalToday,
      });
      setGoalCheckins((prev) => {
        const next = reconcileCheckin(prev, saved);
        checkinsRef.current = next;
        return next;
      });
    },
    [goalsAuth, getToday]
  );

  const handleToggleGoalHabitDone = useCallback(
    (habit: GoalHabit, date: string) => {
      const existing = findCheckin(checkinsRef.current, habit.id, date);
      return commitGoalCheckin(habit, date, existing?.state === 'done' ? 'clear' : 'done');
    },
    [commitGoalCheckin]
  );

  const handleMarkGoalHabitMissed = useCallback(
    (habit: GoalHabit, date: string) => commitGoalCheckin(habit, date, 'missed'),
    [commitGoalCheckin]
  );

  /** «نشد» → «ثبت‌نشده» directly (no detour through «انجام» with its success sound). */
  const handleClearGoalHabitMissed = useCallback(
    (habit: GoalHabit, date: string) => {
      const existing = findCheckin(checkinsRef.current, habit.id, date);
      if (existing?.state !== 'missed') return Promise.resolve();
      return commitGoalCheckin(habit, date, 'clear');
    },
    [commitGoalCheckin]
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
      if (decision === 'complete' || decision === 'stop') {
        await handleCreateReview({
          scope: 'goal_end',
          goalId: goal.id,
          periodStart: goal.startDate,
          periodEnd: goal.endDate,
          decision: mapped,
          note,
        });
      }

      if (decision === 'complete') {
        await handleUpdateGoal(goal, { status: 'completed', endedAt: new Date().toISOString() });
      } else if (decision === 'stop') {
        await handleUpdateGoal(goal, { status: 'stopped', endedAt: new Date().toISOString() });
      } else if (decision === 'continue' || decision === 'adjust') {
        // ADR-024 rule 6: a new period carries the links; no habit is rewritten.
        // «ادامه» asks for a fresh title/why; «تنظیم مسیر» pre-fills them. Nothing is closed
        // here: the old goal is completed (and the review saved) only when the new goal is
        // saved — closing the form leaves everything as it was (Non-Destructive Recovery).
        const archivedIds = new Set(goalHabits.filter((h) => h.archivedAt).map((h) => h.id));
        const keep = decision === 'adjust';
        setContinueGoalDraft({
          title: keep ? goal.title : '',
          meaning: keep ? goal.meaning || null : null,
          dimension: (goal.dimension as CreateGoalFlowResult['dimension']) || null,
          parentId: goal.parentId || null,
          habits: [],
          linkHabitIds: goalHabitLinks
            .filter((l) => l.goalId === goal.id && !l.unlinkedAt && !archivedIds.has(l.goalHabitId))
            .map((l) => l.goalHabitId),
          linkPillarKeys: goalPillarLinks
            .filter((l) => l.goalId === goal.id && !l.unlinkedAt)
            .map((l) => l.pillarKey),
          continues: { goalId: goal.id, decision, note },
        });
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
    handleClearGoalHabitMissed,
    handleGoalEndDecide,
    /** The write half of GoalLinksModel; App passes it on whole. */
    goalLinkActions: {
      onLinkHabit: handleLinkGoalHabit,
      onUnlinkHabit: handleUnlinkGoalHabit,
      onLinkPillar: handleLinkGoalPillar,
      onUnlinkPillar: handleUnlinkGoalPillar,
      onMoveStep: handleMoveStep,
    },
  };
}
