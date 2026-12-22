/**
 * Client-side Goals mutations: optimistic local state + offline queue (S4).
 * Follows write-ahead + queue + revision pattern used by reviews/cycles.
 * Bodies must match strict zod schemas (no isSynced / unknown keys).
 */

import type {
  Goal,
  GoalCheckin,
  GoalHabit,
  GoalHabitLink,
  GoalPillarLink,
  HabitKey,
  OfflineMutationType,
} from '../../../shared/types';
import { enqueueOfflineMutation, getOfflineQueue } from '../../sync/offlineQueue/queueState';
import { shouldQueueOfflineMutation } from '../../sync/storageCore';
import { getDeviceTimeZone } from '../../../shared/utils/dateUtils';
import { datasetGenerationHeaders } from '../../sync/datasetGeneration';

export interface GoalsAuthContext {
  ownerId?: string | null;
  authToken?: string | null;
}

function makeClientId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** `POST /api/goals` answered 402 PASS_REQUIRED (ADR-040); the caller keeps the user's input. */
export class PassRequiredFromServer extends Error {
  readonly code = 'PASS_REQUIRED' as const;
  constructor(readonly messageFa: string, readonly reason?: 'free_season_used' | 'season_first') {
    super('PASS_REQUIRED');
  }
}

/**
 * A write never overtakes the queued create it depends on: replay runs in queue order, so it
 * waits behind it. A goal waits for a season not confirmed yet (ADR-041 §3; the free season is
 * claimed by the season), and a goal's habits and links wait for the goal.
 */
function waitsBehind(ownerId: string | null | undefined, dependsOn: { season: true } | { goalId: string }): boolean {
  return getOfflineQueue(ownerId).some((item) =>
    'season' in dependsOn
      ? item.type === 'CREATE_CYCLE'
      : item.type === 'CREATE_GOAL' && item.payload?.id === dependsOn.goalId
  );
}

async function postOrQueue<T>(
  ctx: GoalsAuthContext,
  type: OfflineMutationType,
  /** Queue + wire payload — already schema-safe. */
  payload: Record<string, unknown>,
  endpoint: string,
  method: 'POST' | 'PATCH' | 'PUT',
  dependsOn?: { season: true } | { goalId: string }
): Promise<{ ok: boolean; data?: T; queued: boolean }> {
  const guard = shouldQueueOfflineMutation({
    ownerId: ctx.ownerId,
    authToken: ctx.authToken,
  });

  if (!guard.canSendToServer && !guard.shouldQueue) {
    return { ok: false, queued: false };
  }

  if (guard.shouldQueue || (dependsOn && waitsBehind(ctx.ownerId, dependsOn))) {
    enqueueOfflineMutation(ctx.ownerId!, { type, payload });
    return { ok: true, queued: true };
  }

  try {
    const res = await fetch(endpoint, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ctx.authToken}`,
        'X-Dataset-Generation': String(datasetGenerationHeaders(ctx.ownerId)['X-Dataset-Generation']),
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 402) {
      // ADR-040: a refused create is an answer, not a network failure — never queued for replay.
      const body = await res.json().catch(() => null);
      throw new PassRequiredFromServer(
        typeof body?.messageFa === 'string' ? body.messageFa : '',
        body?.reason === 'season_first' ? 'season_first' : 'free_season_used'
      );
    }
    if (!res.ok) {
      enqueueOfflineMutation(ctx.ownerId!, { type, payload });
      return { ok: true, queued: true };
    }
    const data = (await res.json()) as T;
    return { ok: true, data, queued: false };
  } catch (error) {
    if (error instanceof PassRequiredFromServer) throw error;
    enqueueOfflineMutation(ctx.ownerId!, { type, payload });
    return { ok: true, queued: true };
  }
}

export interface CreateGoalInput {
  title: string;
  meaning?: string | null;
  dimension?: string | null;
  startDate: string;
  endDate: string;
  parentId?: string | null;
  status?: string;
}

export async function createGoalRemote(
  ctx: GoalsAuthContext,
  input: CreateGoalInput
): Promise<Goal> {
  const id = makeClientId('goal');
  const apiBody = {
    id,
    clientOperationId: id,
    title: input.title.trim(),
    meaning: input.meaning?.trim() || null,
    dimension: input.dimension || null,
    startDate: input.startDate,
    endDate: input.endDate,
    parentId: input.parentId || null,
    ...(input.status ? { status: input.status } : {}),
  };

  const local: Goal = {
    ...apiBody,
    status: input.status || 'active',
    revision: 1,
    isSynced: false,
  };

  const result = await postOrQueue<Goal>(ctx, 'CREATE_GOAL', apiBody, '/api/goals', 'POST', { season: true });
  if (result.data) return { ...local, ...result.data, isSynced: true };
  return local;
}

export async function updateGoalRemote(
  ctx: GoalsAuthContext,
  goal: Goal,
  patch: Partial<Goal> & {
    expectedRevision?: number;
    endedAt?: string | null;
    /** Sent with a range change, so an offline edit is judged by the day it was made. */
    clientLogicalToday?: string;
  }
): Promise<Goal> {
  const { clientLogicalToday, ...changes } = patch;
  const expectedRevision = patch.expectedRevision ?? goal.revision ?? 1;
  const apiBody: Record<string, unknown> = {
    clientOperationId: makeClientId('op'),
    expectedRevision,
  };
  if (patch.title !== undefined) apiBody.title = patch.title;
  if (patch.meaning !== undefined) apiBody.meaning = patch.meaning;
  if (patch.dimension !== undefined) apiBody.dimension = patch.dimension;
  if (patch.startDate !== undefined) apiBody.startDate = patch.startDate;
  if (patch.endDate !== undefined) apiBody.endDate = patch.endDate;
  if (patch.status !== undefined) apiBody.status = patch.status;
  if (patch.parentId !== undefined) apiBody.parentId = patch.parentId;
  if (clientLogicalToday) apiBody.clientLogicalToday = clientLogicalToday;

  // Queue needs id for compaction/replay routing; wire body must omit id (strict schema).
  const queuePayload = { id: goal.id, ...apiBody };

  const next: Goal = {
    ...goal,
    ...changes,
    revision: (goal.revision ?? 1) + 1,
    isSynced: false,
  };

  const guard = shouldQueueOfflineMutation({
    ownerId: ctx.ownerId,
    authToken: ctx.authToken,
  });
  if (!guard.canSendToServer && !guard.shouldQueue) {
    return next;
  }
  if (guard.shouldQueue) {
    enqueueOfflineMutation(ctx.ownerId!, { type: 'UPDATE_GOAL', payload: queuePayload });
    return next;
  }
  try {
    const res = await fetch(`/api/goals/${goal.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ctx.authToken}`,
        'X-Dataset-Generation': String(datasetGenerationHeaders(ctx.ownerId)['X-Dataset-Generation']),
      },
      body: JSON.stringify(apiBody),
    });
    if (!res.ok) {
      enqueueOfflineMutation(ctx.ownerId!, { type: 'UPDATE_GOAL', payload: queuePayload });
      return next;
    }
    const data = (await res.json()) as Goal;
    return { ...next, ...data, isSynced: true };
  } catch {
    enqueueOfflineMutation(ctx.ownerId!, { type: 'UPDATE_GOAL', payload: queuePayload });
    return next;
  }
}

export async function archiveGoalRemote(ctx: GoalsAuthContext, goal: Goal): Promise<Goal> {
  const expectedRevision = goal.revision ?? 1;
  const apiBody = {
    id: goal.id,
    clientOperationId: makeClientId('op'),
    expectedRevision,
  };
  const next: Goal = {
    ...goal,
    status: 'archived',
    revision: expectedRevision + 1,
    isSynced: false,
  };
  const result = await postOrQueue<Goal>(
    ctx,
    'ARCHIVE_GOAL',
    apiBody,
    `/api/goals/${goal.id}/archive`,
    'POST'
  );
  if (result.data) return { ...next, ...result.data, isSynced: true };
  return next;
}

export interface CreateGoalHabitInput {
  goalId: string;
  title: string;
  doneDefinition?: string | null;
  minimumVersion?: string | null;
  bankItemId?: string | null;
  bankVersion?: number | null;
  dimension?: string | null;
  intentionCue?: string | null;
  intentionAction?: string | null;
  intentionObstacle?: string | null;
  intentionFallback?: string | null;
  daysOfWeek?: number[];
  /** M2: first counted day of the link this create makes. */
  countFrom?: string;
}

/**
 * Create an independent habit linked to `input.goalId` (M2). The server writes the link;
 * the caller adds the optimistic link to local state. The local habit has no goalId.
 */
export async function createGoalHabitRemote(
  ctx: GoalsAuthContext,
  input: CreateGoalHabitInput
): Promise<GoalHabit> {
  const id = makeClientId('ghabit');
  const apiBody = {
    id,
    clientOperationId: id,
    title: input.title.trim(),
    doneDefinition: input.doneDefinition?.trim() || null,
    minimumVersion: input.minimumVersion?.trim() || null,
    bankItemId: input.bankItemId || null,
    bankVersion: input.bankVersion ?? null,
    dimension: input.dimension || null,
    intentionCue: input.intentionCue?.trim() || null,
    intentionAction: input.intentionAction?.trim() || null,
    intentionObstacle: input.intentionObstacle?.trim() || null,
    intentionFallback: input.intentionFallback?.trim() || null,
    daysOfWeek: input.daysOfWeek?.length ? input.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
    ...(input.countFrom ? { countFrom: input.countFrom } : {}),
  };

  // Queue needs goalId for dependency/replay routing (URL path); wire omits goalId.
  const queuePayload = { goalId: input.goalId, ...apiBody };

  const { countFrom: _countFrom, ...habitFields } = apiBody as typeof apiBody & { countFrom?: string };
  const local: GoalHabit = {
    ...habitFields,
    revision: 1,
    isSynced: false,
  };

  const guard = shouldQueueOfflineMutation({
    ownerId: ctx.ownerId,
    authToken: ctx.authToken,
  });
  if (!guard.canSendToServer && !guard.shouldQueue) {
    return local;
  }
  if (guard.shouldQueue || waitsBehind(ctx.ownerId, { goalId: input.goalId })) {
    enqueueOfflineMutation(ctx.ownerId!, { type: 'CREATE_GOAL_HABIT', payload: queuePayload });
    return local;
  }
  try {
    const res = await fetch(`/api/goals/${input.goalId}/habits`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ctx.authToken}`,
        'X-Dataset-Generation': String(datasetGenerationHeaders(ctx.ownerId)['X-Dataset-Generation']),
      },
      body: JSON.stringify(apiBody),
    });
    if (!res.ok) {
      enqueueOfflineMutation(ctx.ownerId!, { type: 'CREATE_GOAL_HABIT', payload: queuePayload });
      return local;
    }
    const data = (await res.json()) as GoalHabit;
    return { ...local, ...data, isSynced: true };
  } catch {
    enqueueOfflineMutation(ctx.ownerId!, { type: 'CREATE_GOAL_HABIT', payload: queuePayload });
    return local;
  }
}

export async function updateGoalHabitRemote(
  ctx: GoalsAuthContext,
  habit: GoalHabit,
  patch: Partial<GoalHabit> & { expectedRevision?: number }
): Promise<GoalHabit> {
  const expectedRevision = patch.expectedRevision ?? habit.revision ?? 1;
  const apiBody: Record<string, unknown> = {
    clientOperationId: makeClientId('op'),
    expectedRevision,
  };
  if (patch.title !== undefined) apiBody.title = patch.title;
  if (patch.doneDefinition !== undefined) apiBody.doneDefinition = patch.doneDefinition;
  if (patch.minimumVersion !== undefined) apiBody.minimumVersion = patch.minimumVersion;
  if (patch.dimension !== undefined) apiBody.dimension = patch.dimension;
  if (patch.intentionCue !== undefined) apiBody.intentionCue = patch.intentionCue;
  if (patch.intentionAction !== undefined) apiBody.intentionAction = patch.intentionAction;
  if (patch.intentionObstacle !== undefined) apiBody.intentionObstacle = patch.intentionObstacle;
  if (patch.intentionFallback !== undefined) apiBody.intentionFallback = patch.intentionFallback;
  if (patch.daysOfWeek !== undefined) apiBody.daysOfWeek = patch.daysOfWeek;
  if (patch.archivedAt !== undefined) apiBody.archivedAt = patch.archivedAt;
  if (patch.archivedPeriods !== undefined) apiBody.archivedPeriods = patch.archivedPeriods;

  const queuePayload = { id: habit.id, ...apiBody };

  const next: GoalHabit = {
    ...habit,
    ...patch,
    revision: (habit.revision ?? 1) + 1,
    isSynced: false,
  };

  const guard = shouldQueueOfflineMutation({
    ownerId: ctx.ownerId,
    authToken: ctx.authToken,
  });
  if (!guard.canSendToServer && !guard.shouldQueue) {
    return next;
  }
  if (guard.shouldQueue) {
    enqueueOfflineMutation(ctx.ownerId!, { type: 'UPDATE_GOAL_HABIT', payload: queuePayload });
    return next;
  }
  try {
    const res = await fetch(`/api/goal-habits/${habit.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ctx.authToken}`,
        'X-Dataset-Generation': String(datasetGenerationHeaders(ctx.ownerId)['X-Dataset-Generation']),
      },
      body: JSON.stringify(apiBody),
    });
    if (!res.ok) {
      enqueueOfflineMutation(ctx.ownerId!, { type: 'UPDATE_GOAL_HABIT', payload: queuePayload });
      return next;
    }
    const data = (await res.json()) as GoalHabit;
    return { ...next, ...data, isSynced: true };
  } catch {
    enqueueOfflineMutation(ctx.ownerId!, { type: 'UPDATE_GOAL_HABIT', payload: queuePayload });
    return next;
  }
}

/**
 * Undo a goal-habit tick → unlogged (delete GoalCheckin) with revision check.
 * Goes through the offline queue when offline / request fails.
 */
export async function deleteGoalCheckinRemote(
  ctx: GoalsAuthContext,
  input: {
    goalHabitId: string;
    goalId?: string;
    date: string;
    existing: GoalCheckin;
    /** The device's logical today at tap time (ADR-038 late-log window). */
    clientLogicalToday?: string;
  }
): Promise<{ ok: boolean; queued: boolean }> {
  const expectedRevision = input.existing.revision ?? 1;
  const apiBody: Record<string, unknown> = {
    id: input.existing.id,
    clientOperationId: makeClientId('gcheck-del'),
    goalHabitId: input.goalHabitId,
    date: input.date,
    ...(input.clientLogicalToday ? { clientLogicalToday: input.clientLogicalToday } : {}),
    expectedRevision,
  };
  const queuePayload = input.goalId ? { ...apiBody, goalId: input.goalId } : apiBody;

  const guard = shouldQueueOfflineMutation({
    ownerId: ctx.ownerId,
    authToken: ctx.authToken,
  });

  if (!guard.canSendToServer && !guard.shouldQueue) {
    return { ok: false, queued: false };
  }

  if (guard.shouldQueue) {
    enqueueOfflineMutation(ctx.ownerId!, {
      type: 'DELETE_GOAL_CHECKIN',
      payload: queuePayload,
      expectedRevision,
    });
    return { ok: true, queued: true };
  }

  try {
    const res = await fetch('/api/goal-checkins', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ctx.authToken}`,
        'X-Dataset-Generation': String(datasetGenerationHeaders(ctx.ownerId)['X-Dataset-Generation']),
      },
      body: JSON.stringify(apiBody),
    });
    // 404 = already unlogged on server (idempotent success)
    if (res.ok || res.status === 404) {
      return { ok: true, queued: false };
    }
    if (res.status === 409 || res.status === 428) {
      // Conflict: still queue so a later reconcile/refetch can resolve; do not drop intent.
      enqueueOfflineMutation(ctx.ownerId!, {
        type: 'DELETE_GOAL_CHECKIN',
        payload: queuePayload,
        expectedRevision,
      });
      return { ok: true, queued: true };
    }
    enqueueOfflineMutation(ctx.ownerId!, {
      type: 'DELETE_GOAL_CHECKIN',
      payload: queuePayload,
      expectedRevision,
    });
    return { ok: true, queued: true };
  } catch {
    enqueueOfflineMutation(ctx.ownerId!, {
      type: 'DELETE_GOAL_CHECKIN',
      payload: queuePayload,
      expectedRevision,
    });
    return { ok: true, queued: true };
  }
}

/** Client id for a new goal check-in (optimistic row and wire id are the same). */
export function newGoalCheckinId(): string {
  return makeClientId('gcheck');
}

export async function upsertGoalCheckinRemote(
  ctx: GoalsAuthContext,
  input: {
    goalHabitId: string;
    goalId?: string;
    date: string;
    state: 'done' | 'missed';
    existing?: GoalCheckin | null;
    /** Optimistic callers pass the id they already showed locally. */
    id?: string;
    /** The device's logical today at tap time (ADR-038 late-log window). */
    clientLogicalToday?: string;
  }
): Promise<GoalCheckin> {
  const existing = input.existing;
  const id = existing?.id || input.id || makeClientId('gcheck');
  const apiBody: Record<string, unknown> = {
    id,
    clientOperationId: id,
    goalHabitId: input.goalHabitId,
    date: input.date,
    state: input.state,
    timeZone: getDeviceTimeZone(),
    ...(input.clientLogicalToday ? { clientLogicalToday: input.clientLogicalToday } : {}),
  };
  if (existing) {
    apiBody.expectedRevision = existing.revision ?? 1;
  }

  // goalId helps offline dependency ordering; strip before wire if schema rejects — keep only in queue.
  const queuePayload = input.goalId ? { ...apiBody, goalId: input.goalId } : apiBody;

  // Wire body must be schema-strict (no goalId).
  const wireBody = { ...apiBody };

  const checkin: GoalCheckin = {
    id,
    goalHabitId: input.goalHabitId,
    date: input.date,
    state: input.state,
    revision: existing ? (existing.revision ?? 1) + 1 : 1,
    isSynced: false,
  };

  const guard = shouldQueueOfflineMutation({
    ownerId: ctx.ownerId,
    authToken: ctx.authToken,
  });

  if (!guard.canSendToServer && !guard.shouldQueue) {
    return checkin;
  }

  if (guard.shouldQueue) {
    enqueueOfflineMutation(ctx.ownerId!, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: queuePayload,
    });
    return checkin;
  }

  try {
    const res = await fetch('/api/goal-checkins', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ctx.authToken}`,
        'X-Dataset-Generation': String(datasetGenerationHeaders(ctx.ownerId)['X-Dataset-Generation']),
      },
      body: JSON.stringify(wireBody),
    });
    if (!res.ok) {
      enqueueOfflineMutation(ctx.ownerId!, {
        type: 'UPSERT_GOAL_CHECKIN',
        payload: queuePayload,
      });
      return checkin;
    }
    const data = (await res.json()) as GoalCheckin;
    return { ...checkin, ...data, isSynced: true };
  } catch {
    enqueueOfflineMutation(ctx.ownerId!, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: queuePayload,
    });
    return checkin;
  }
}

// ---------------------------------------------------------------------------
// M2 / ADR-024: link / unlink (reversible; offline-queued; Undo = the opposite op)
// ---------------------------------------------------------------------------

export async function linkGoalHabitRemote(
  ctx: GoalsAuthContext,
  input: { goalId: string; goalHabitId: string; countFrom: string }
): Promise<{ ok: boolean; queued: boolean; data?: GoalHabitLink }> {
  return postOrQueue<GoalHabitLink>(
    ctx,
    'LINK_GOAL_HABIT',
    { clientOperationId: makeClientId('ghlink'), ...input },
    '/api/goal-habit-links',
    'PUT',
    { goalId: input.goalId }
  );
}

export async function unlinkGoalHabitRemote(
  ctx: GoalsAuthContext,
  input: { goalId: string; goalHabitId: string; unlinkedOn: string }
): Promise<{ ok: boolean; queued: boolean; data?: GoalHabitLink }> {
  return postOrQueue<GoalHabitLink>(
    ctx,
    'UNLINK_GOAL_HABIT',
    { clientOperationId: makeClientId('ghunlink'), ...input },
    '/api/goal-habit-links/unlink',
    'POST'
  );
}

export async function linkGoalPillarRemote(
  ctx: GoalsAuthContext,
  input: { goalId: string; pillarKey: HabitKey; countFrom: string }
): Promise<{ ok: boolean; queued: boolean; data?: GoalPillarLink }> {
  return postOrQueue<GoalPillarLink>(
    ctx,
    'LINK_GOAL_PILLAR',
    { clientOperationId: makeClientId('gplink'), ...input },
    '/api/goal-pillar-links',
    'PUT',
    { goalId: input.goalId }
  );
}

export async function unlinkGoalPillarRemote(
  ctx: GoalsAuthContext,
  input: { goalId: string; pillarKey: HabitKey; unlinkedOn: string }
): Promise<{ ok: boolean; queued: boolean; data?: GoalPillarLink }> {
  return postOrQueue<GoalPillarLink>(
    ctx,
    'UNLINK_GOAL_PILLAR',
    { clientOperationId: makeClientId('gpunlink'), ...input },
    '/api/goal-pillar-links/unlink',
    'POST'
  );
}

export interface GoalsBundle {
  goals: Goal[];
  habits: GoalHabit[];
  checkins: GoalCheckin[];
  links: GoalHabitLink[];
  pillarLinks: GoalPillarLink[];
}

async function fetchList<T>(url: string, headers: Record<string, string>, label: string, key: string): Promise<T[]> {
  const res = await fetch(url, { headers });
  // D3 / finding 6: never treat HTTP failure as an empty list (silent empty UI).
  if (!res.ok) {
    throw new Error(`${label} fetch failed (${res.status})`);
  }
  const raw = await res.json();
  return (Array.isArray(raw) ? raw : raw?.[key] || []) as T[];
}

/** Fetch goals, independent habits, checkins and links (M2) for the authenticated user. */
export async function fetchGoalsBundle(authToken: string): Promise<GoalsBundle> {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${authToken}`,
  };

  const goals = await fetchList<Goal>('/api/goals', headers, 'Goals', 'goals');
  const [habits, checkins, links, pillarLinks] = await Promise.all([
    fetchList<GoalHabit>('/api/goal-habits', headers, 'Goal habits', 'habits'),
    fetchList<GoalCheckin>('/api/goal-checkins', headers, 'Goal checkins', 'checkins'),
    fetchList<GoalHabitLink>('/api/goal-habit-links', headers, 'Goal habit links', 'links'),
    fetchList<GoalPillarLink>('/api/goal-pillar-links', headers, 'Goal pillar links', 'links'),
  ]);

  return { goals, habits, checkins, links, pillarLinks };
}
