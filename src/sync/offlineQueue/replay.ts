import { toReviewRequestBody } from '../reviewRequestBody';
import {
  OfflineMutationType,
  OfflineQueueItem,
  ReplayFailureClassification,
  ConflictType,
  ClientConflictMetadata
} from '../../../shared/types';
import {
  normalizeUserId,
  normalizeQueueOwner,
  isGuestQueueOwner,
  getScopedOfflineQueueKey,
  getScopedStorageKey,
  safeGetLocalStorage,
  safeSetLocalStorage,
  safeRemoveLocalStorage,
  GUEST_QUEUE_OWNER,
  OFFLINE_QUEUE_PREFIX,
  shouldQueueOfflineMutation
} from '../storageCore';
import { applyStaleDatasetGeneration, readDatasetGeneration } from '../datasetGeneration';
import { recordTickChangeTrace, recordNoteConflict, notesDiffer } from '../conflictIntent';

import {
  MAX_REPLAY_RETRIES,
  calculateReplayBackoffMs,
  acquireReplayLock,
  verifyReplayLock,
  renewReplayLock,
  releaseReplayLock,
  resolveReplayTiming,
  classifyReplayResponse,
  inFlightReplayPromises,
  type ReplayLockTimingConfig,
  type ReplayTimingDependencies,
  type ResolvedReplayTiming,
} from './replayLock';
import {
  getOfflineQueue,
  saveOfflineQueue,
  removeReplayedQueueItems,
  recordQueueItemFailure,
  markQueueItemInFlight,
  quarantineQueueItems,
  recordClientConflict,
  parseSafeConflictDetails,
  conflictEntityTypeForMutation,
  quarantineItemAndDependents,
} from './queueState';

export interface ReplayOptions {
  activeAccountId: string | null;
  authToken: string | null;
  fetchImpl?: typeof fetch;
  fetchFn?: typeof fetch;
  force?: boolean;
  respectBackoff?: boolean;
  heartbeatIntervalMs?: number;
  leaseTimeoutMs?: number;
  lockTiming?: ReplayLockTimingConfig;
  timing?: ReplayTimingDependencies;
  onItemSuccess?: (item: OfflineQueueItem, serverResult?: any) => void;
  onItemFailure?: (item: OfflineQueueItem, error: any) => void;
  getCurrentActiveAccountId?: () => string | null;
}

export interface ReplayResult {
  syncedCount: number;
  failedCount: number;
  stoppedDueToAuth: boolean;
  stoppedDueToAccountChange: boolean;
  stoppedDueToLockLoss?: boolean;
  remainingQueueCount: number;
}

/**
 * Replays queued offline mutations safely for the verified active account.
 * Guarantees:
 * 1. Guest state never replays mutations to the server.
 * 2. Authenticated user mutations are only replayed with a valid auth token.
 * 3. Never replays User A mutations while User B, Guest, Admin, or an impersonated user is active.
 * 4. Intra-tab mutex & cross-tab lock lease prevent duplicate concurrent replays.
 * 5. Verifies active account hasn't changed before and after each network request.
 * 6. 401 stops replay immediately while preserving items in the owner's queue.
 * 7. 403 stops replay and safely quarantines the item with FORBIDDEN classification.
 * 8. Only confirmed successful items (or quarantined non-retryable poison pills) are removed from the active queue.
 * 9. Re-verifies fresh item existence and compacted payloads before each network invocation.
 * 10. Retryable errors (network, 5xx, 408, 429) are preserved indefinitely with exponential backoff and never quarantined.
 * 11. Lease ownership is verified before and after each network request; lost leases halt replay safely without stale commits.
 * 12. Unknown mutations perform NO network requests and are quarantined immediately.
 */
export async function replayAccountOfflineQueue(options: ReplayOptions): Promise<ReplayResult> {
  const initialOwner = normalizeQueueOwner(options.activeAccountId);

  // 1. Guest Isolation: Guest mutations are strictly local and cannot be replayed to server
  if (isGuestQueueOwner(initialOwner)) {
    return {
      syncedCount: 0,
      failedCount: 0,
      stoppedDueToAuth: false,
      stoppedDueToAccountChange: false,
      remainingQueueCount: getOfflineQueue(GUEST_QUEUE_OWNER).length
    };
  }

  // 2. Authentication Enforcement: Authenticated queue requires valid, non-empty auth token
  if (!options.authToken || typeof options.authToken !== 'string' || options.authToken.trim().length === 0) {
    return {
      syncedCount: 0,
      failedCount: 0,
      stoppedDueToAuth: true,
      stoppedDueToAccountChange: false,
      remainingQueueCount: getOfflineQueue(initialOwner).length
    };
  }

  // 3. Concurrency Protection (Intra-tab): Await any active replay for this owner
  const inFlight = inFlightReplayPromises.get(initialOwner);
  if (inFlight) {
    return inFlight.then(() => {
      if (options.getCurrentActiveAccountId) {
        const currentAcc = normalizeQueueOwner(options.getCurrentActiveAccountId());
        if (currentAcc !== initialOwner) {
          return {
            syncedCount: 0,
            failedCount: 0,
            stoppedDueToAuth: false,
            stoppedDueToAccountChange: true,
            remainingQueueCount: getOfflineQueue(initialOwner).length
          };
        }
      }
      const remainingQueue = getOfflineQueue(initialOwner);
      if (remainingQueue.length === 0) {
        return {
          syncedCount: 0,
          failedCount: 0,
          stoppedDueToAuth: false,
          stoppedDueToAccountChange: false,
          remainingQueueCount: 0
        };
      }
      return replayAccountOfflineQueue(options);
    });
  }

  const timing = resolveReplayTiming({
    leaseTimeoutMs: options.leaseTimeoutMs,
    heartbeatIntervalMs: options.heartbeatIntervalMs,
    lockTiming: options.lockTiming,
    timing: options.timing
  });

  // 4. Concurrency Protection (Inter-tab): Acquire cross-tab storage lease
  const lockId = acquireReplayLock(initialOwner, timing.leaseTimeoutMs, timing.now);
  if (!lockId) {
    return {
      syncedCount: 0,
      failedCount: 0,
      stoppedDueToAuth: false,
      stoppedDueToAccountChange: false,
      remainingQueueCount: getOfflineQueue(initialOwner).length
    };
  }

  const effectiveOptions: ReplayOptions = {
    ...options,
    respectBackoff: options.respectBackoff !== undefined ? options.respectBackoff : true
  };

  const runReplay = async (): Promise<ReplayResult> => {
    try {
      return await executeReplayLoop(
        effectiveOptions,
        initialOwner,
        lockId,
        timing
      );
    } finally {
      releaseReplayLock(initialOwner, lockId);
      inFlightReplayPromises.delete(initialOwner);
    }
  };

  const replayPromise = runReplay();
  inFlightReplayPromises.set(initialOwner, replayPromise);
  return replayPromise;
}

export function isValidLogResponse(serverLog: any, targetDate: string): boolean {
  return !!serverLog &&
    serverLog.date === targetDate &&
    typeof serverLog.cycleId === 'string' &&
    typeof serverLog.revision === 'number' && Number.isInteger(serverLog.revision) && serverLog.revision > 0 &&
    typeof serverLog.wakeUp === 'boolean' &&
    typeof serverLog.workout === 'boolean' &&
    typeof serverLog.study === 'boolean' &&
    typeof serverLog.journal === 'boolean' &&
    (serverLog.focusGoalHabitId == null || typeof serverLog.focusGoalHabitId === 'string') &&
    (serverLog.returnMove == null || typeof serverLog.returnMove === 'string') &&
    (serverLog.returnMoveDone == null || typeof serverLog.returnMoveDone === 'boolean');
}

export function isValidCycleResponse(serverCycle: any, targetId: string): boolean {
  return !!serverCycle &&
    serverCycle.id === targetId &&
    typeof serverCycle.revision === 'number' && Number.isInteger(serverCycle.revision) && serverCycle.revision > 0 &&
    typeof serverCycle.title === 'string' &&
    typeof serverCycle.startDate === 'string' &&
    typeof serverCycle.endDate === 'string';
}

function readPositiveRevision(entity: any): number | null {
  return entity &&
    typeof entity.revision === 'number' &&
    Number.isInteger(entity.revision) &&
    entity.revision > 0
    ? entity.revision
    : null;
}

function unwrapRevisionedEntity(resJson: any, nestedKeys: string[]): any {
  if (!resJson || typeof resJson !== 'object') return null;
  for (const key of nestedKeys) {
    if (resJson[key] && typeof resJson[key] === 'object') return resJson[key];
  }
  return resJson;
}

function conflictEntityIdForItem(item: OfflineQueueItem): string {
  const payload = item.payload;
  if (item.type === 'UPDATE_LOG') return payload?.date || item.id;
  if (item.type === 'UPSERT_GOAL_CHECKIN' || item.type === 'DELETE_GOAL_CHECKIN') {
    if (payload?.goalHabitId && payload?.date) return `${payload.goalHabitId}:${payload.date}`;
  }
  if (typeof payload === 'string' && payload) return payload;
  return payload?.id || payload?.goalHabitId || payload?.date || item.id;
}

/**
 * Synchronizes server-confirmed entities and deletions from replay directly into
 * the account's local storage partition without exposing unsynced or unconfirmed state.
 */
export function syncConfirmedEntitiesToLocalStorage(
  ownerId: string,
  confirmedEntities: Map<string, any>
): void {
  if (!confirmedEntities || confirmedEntities.size === 0) return;
  const normOwner = normalizeQueueOwner(ownerId);
  if (!normOwner || normOwner === 'guest') return;

  try {
    const scopedKey = getScopedStorageKey(normOwner);
    const raw = safeGetLocalStorage(scopedKey);
    if (!raw) return;

    const parsed = JSON.parse(raw);
    let changed = false;

    if (Array.isArray(parsed?.cycles)) {
      parsed.cycles = parsed.cycles.filter((c: any) => {
        if (confirmedEntities.has(`CYCLE_DELETED:${c.id}`)) {
          changed = true;
          return false;
        }
        return true;
      }).map((c: any) => {
        const key = `CYCLE:${c.id}`;
        if (confirmedEntities.has(key)) {
          changed = true;
          return { ...c, ...confirmedEntities.get(key), isSynced: true };
        }
        return c;
      });
    }

    if (Array.isArray(parsed?.logs)) {
      parsed.logs = parsed.logs.filter((l: any) => {
        if (l?.cycleId && confirmedEntities.has(`CYCLE_DELETED:${l.cycleId}`)) {
          changed = true;
          return false;
        }
        return true;
      }).map((l: any) => {
        const key = `DAILY_LOG:${l.date}`;
        if (confirmedEntities.has(key)) {
          changed = true;
          return { ...l, ...confirmedEntities.get(key), isSynced: true };
        }
        return l;
      });
    }

    if (Array.isArray(parsed?.goals)) {
      parsed.goals = parsed.goals.filter((g: any) => {
        if (confirmedEntities.has(`GOAL_DELETED:${g.id}`)) {
          changed = true;
          return false;
        }
        return true;
      }).map((g: any) => {
        const key = `GOAL:${g.id}`;
        if (confirmedEntities.has(key)) {
          changed = true;
          return { ...g, ...confirmedEntities.get(key), isSynced: true };
        }
        return g;
      });
    }

    if (Array.isArray(parsed?.goalHabits)) {
      parsed.goalHabits = parsed.goalHabits.filter((h: any) => {
        if (confirmedEntities.has(`GOAL_HABIT_DELETED:${h.id}`)) {
          changed = true;
          return false;
        }
        return true;
      }).map((h: any) => {
        const key = `GOAL_HABIT:${h.id}`;
        if (confirmedEntities.has(key)) {
          changed = true;
          return { ...h, ...confirmedEntities.get(key), isSynced: true };
        }
        return h;
      });
    }

    if (Array.isArray(parsed?.goalCheckins)) {
      parsed.goalCheckins = parsed.goalCheckins.filter((c: any) => {
        if (confirmedEntities.has(`GOAL_CHECKIN_DELETED:${c.goalHabitId}:${c.date}`)) {
          changed = true;
          return false;
        }
        if (c?.goalHabitId && confirmedEntities.has(`GOAL_HABIT_DELETED:${c.goalHabitId}`)) {
          changed = true;
          return false;
        }
        return true;
      }).map((c: any) => {
        const key = `GOAL_CHECKIN:${c.goalHabitId}:${c.date}`;
        if (confirmedEntities.has(key)) {
          changed = true;
          return { ...c, ...confirmedEntities.get(key), isSynced: true };
        }
        return c;
      });
    }

    if (changed) {
      safeSetLocalStorage(scopedKey, JSON.stringify(parsed));
    }
  } catch (e) {
    console.warn('[Offline Queue] Error writing confirmed entities to local storage:', e);
  }
}

async function executeReplayLoop(
  options: ReplayOptions, 
  initialOwner: string,
  lockId?: string | null,
  timingOrLeaseTimeout?: ResolvedReplayTiming | number,
  heartbeatIntervalMs?: number
): Promise<ReplayResult> {
  const timing: ResolvedReplayTiming = typeof timingOrLeaseTimeout === 'object' && timingOrLeaseTimeout !== null && 'now' in timingOrLeaseTimeout
    ? timingOrLeaseTimeout
    : resolveReplayTiming({
        leaseTimeoutMs: typeof timingOrLeaseTimeout === 'number' ? timingOrLeaseTimeout : options.leaseTimeoutMs,
        heartbeatIntervalMs: heartbeatIntervalMs ?? options.heartbeatIntervalMs,
        lockTiming: options.lockTiming,
        timing: options.timing
      });

  const fetchFn = options.fetchImpl || options.fetchFn || (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchFn) {
    return {
      syncedCount: 0,
      failedCount: 0,
      stoppedDueToAuth: false,
      stoppedDueToAccountChange: false,
      remainingQueueCount: getOfflineQueue(initialOwner).length
    };
  }

  const initialQueue = getOfflineQueue(initialOwner);
  let syncedCount = 0;
  let failedCount = 0;

  // Track server-confirmed revisions and entity snapshots across chained replay mutations
  const confirmedRevisions = new Map<string, number>();
  const confirmedEntities = new Map<string, any>();

  for (const queueItem of initialQueue) {
    // 1. Freshness check: Verify that the item has not been removed, compacted, or already synced
    const currentQueue = getOfflineQueue(initialOwner);
    const item = currentQueue.find(q => q.id === queueItem.id);
    if (!item) {
      // Item was already synced, compacted, or pruned
      continue;
    }

    // 1b. Deferral check: If respectBackoff is enabled and item is in exponential backoff window, defer safely
    if (options.respectBackoff && item.nextRetryAt && timing.now() < item.nextRetryAt && !options.force) {
      break;
    }

    // 2. Pre-flight Account Switch Check
    if (options.getCurrentActiveAccountId) {
      const currentAcc = normalizeQueueOwner(options.getCurrentActiveAccountId());
      if (currentAcc !== initialOwner) {
        return {
          syncedCount,
          failedCount,
          stoppedDueToAuth: false,
          stoppedDueToAccountChange: true,
          remainingQueueCount: getOfflineQueue(initialOwner).length
        };
      }
    }

    // 3. Embedded Ownership Verification
    if (normalizeQueueOwner(item.ownerId) !== initialOwner) {
      console.warn(`[Offline Replay] Embedded owner mismatch: item owner ${item.ownerId} != replay owner ${initialOwner}`);
      quarantineQueueItems([item], `Embedded owner mismatch during replay: item owner ${item.ownerId} != replay owner ${initialOwner}`, initialOwner);
      removeReplayedQueueItems(initialOwner, [item.id]);
      continue;
    }

    // 4. Pre-request Lease Ownership & Heartbeat Renewal Check
    if (lockId && !renewReplayLock(initialOwner, lockId, timing.leaseTimeoutMs, timing.now)) {
      return {
        syncedCount,
        failedCount,
        stoppedDueToAuth: false,
        stoppedDueToAccountChange: false,
        stoppedDueToLockLoss: true,
        remainingQueueCount: getOfflineQueue(initialOwner).length
      };
    }

    try {
      let endpoint = '';
      let method = 'POST';
      let body: any = item.payload;

      switch (item.type) {
        case 'UPDATE_LOG': {
          endpoint = '/api/logs';
          method = 'POST';
          const logDate = item.payload?.date;
          const logKey = `DAILY_LOG:${logDate}`;
          let expectedRev = item.expectedRevision ?? item.payload?.expectedRevision ?? item.payload?.revision;
          if (confirmedRevisions.has(logKey)) {
            expectedRev = confirmedRevisions.get(logKey);
          }
          body = {
            ...item.payload,
            clientOperationId: item.id,
            ...(typeof expectedRev === 'number' && Number.isInteger(expectedRev) && expectedRev > 0 ? { expectedRevision: expectedRev } : {})
          };
          break;
        }
        case 'UPDATE_CYCLE': {
          const cycleId = item.payload?.id;
          if (!cycleId) {
            quarantineQueueItems([item], 'Missing cycle id in UPDATE_CYCLE payload', initialOwner);
            removeReplayedQueueItems(initialOwner, [item.id]);
            failedCount++;
            continue;
          }
          endpoint = `/api/cycles/${cycleId}`;
          method = 'PUT';
          const cycleKey = `CYCLE:${cycleId}`;
          let expectedRev = item.expectedRevision ?? item.payload?.expectedRevision ?? item.payload?.revision;
          if (confirmedRevisions.has(cycleKey)) {
            expectedRev = confirmedRevisions.get(cycleKey);
          }
          body = {
            ...item.payload,
            clientOperationId: item.id,
            ...(typeof expectedRev === 'number' && Number.isInteger(expectedRev) && expectedRev > 0 ? { expectedRevision: expectedRev } : {})
          };
          break;
        }
        case 'CREATE_CYCLE': {
          endpoint = '/api/cycles';
          method = 'POST';
          // At-Least-Once replay contract with deterministic idempotency:
          // Stable operation ID (item.id) and cycle ID survive across all retries.
          const cycleId = item.payload?.id || item.id;
          body = {
            ...item.payload,
            id: cycleId,
            clientOperationId: item.id
          };
          break;
        }
        case 'CREATE_REVIEW': {
          endpoint = '/api/reviews';
          method = 'POST';
          const reviewId = item.payload?.id || item.id;
          body = toReviewRequestBody({ ...item.payload, id: reviewId }, item.id);
          break;
        }
        case 'CREATE_GOAL': {
          endpoint = '/api/goals';
          method = 'POST';
          {
            const p = item.payload || {};
            const goalId = p.id || item.id;
            body = {
              id: goalId,
              clientOperationId: item.id,
              title: p.title,
              meaning: p.meaning ?? null,
              dimension: p.dimension ?? null,
              startDate: p.startDate,
              endDate: p.endDate,
              parentId: p.parentId ?? null,
              ...(p.status ? { status: p.status } : {}),
            };
          }
          break;
        }
        case 'UPDATE_GOAL': {
          const goalId = item.payload?.id;
          if (!goalId) {
            quarantineQueueItems([item], 'Missing goal id in UPDATE_GOAL payload', initialOwner);
            removeReplayedQueueItems(initialOwner, [item.id]);
            failedCount++;
            continue;
          }
          endpoint = `/api/goals/${goalId}`;
          method = 'PATCH';
          {
            const p = item.payload || {};
            const goalKey = `GOAL:${goalId}`;
            let expectedRev =
              item.expectedRevision ?? p.expectedRevision ?? p.revision;
            if (confirmedRevisions.has(goalKey)) {
              expectedRev = confirmedRevisions.get(goalKey);
            }
            body = {
              clientOperationId: item.id,
              ...(p.parentId !== undefined ? { parentId: p.parentId } : {}),
              ...(p.title !== undefined ? { title: p.title } : {}),
              ...(p.meaning !== undefined ? { meaning: p.meaning } : {}),
              ...(p.dimension !== undefined ? { dimension: p.dimension } : {}),
              ...(p.startDate !== undefined ? { startDate: p.startDate } : {}),
              ...(p.endDate !== undefined ? { endDate: p.endDate } : {}),
              ...(p.status !== undefined ? { status: p.status } : {}),
              ...(p.clientLogicalToday ? { clientLogicalToday: p.clientLogicalToday } : {}),
              ...(typeof expectedRev === 'number' && Number.isInteger(expectedRev) && expectedRev > 0
                ? { expectedRevision: expectedRev }
                : {}),
            };
          }
          break;
        }
        case 'ARCHIVE_GOAL': {
          const goalId =
            typeof item.payload === 'string' ? item.payload : item.payload?.id;
          if (!goalId) {
            quarantineQueueItems([item], 'Missing goal id in ARCHIVE_GOAL payload', initialOwner);
            removeReplayedQueueItems(initialOwner, [item.id]);
            failedCount++;
            continue;
          }
          endpoint = `/api/goals/${goalId}/archive`;
          method = 'POST';
          {
            const p = typeof item.payload === 'object' && item.payload ? item.payload : {};
            const goalKey = `GOAL:${goalId}`;
            let expectedRev =
              item.expectedRevision ?? p.expectedRevision ?? p.revision;
            if (confirmedRevisions.has(goalKey)) {
              expectedRev = confirmedRevisions.get(goalKey);
            }
            body = {
              id: goalId,
              clientOperationId: item.id,
              ...(typeof expectedRev === 'number' && Number.isInteger(expectedRev) && expectedRev > 0
                ? { expectedRevision: expectedRev }
                : {}),
            };
          }
          break;
        }
        case 'CREATE_GOAL_HABIT': {
          const goalId = item.payload?.goalId;
          if (!goalId) {
            quarantineQueueItems(
              [item],
              'Missing goalId in CREATE_GOAL_HABIT payload',
              initialOwner
            );
            removeReplayedQueueItems(initialOwner, [item.id]);
            failedCount++;
            continue;
          }
          endpoint = `/api/goals/${goalId}/habits`;
          method = 'POST';
          {
            const p = item.payload || {};
            body = {
              id: p.id || item.id,
              clientOperationId: item.id,
              ...(p.title !== undefined ? { title: p.title } : {}),
              ...(p.doneDefinition !== undefined ? { doneDefinition: p.doneDefinition } : {}),
              ...(p.minimumVersion !== undefined ? { minimumVersion: p.minimumVersion } : {}),
              ...(p.bankItemId !== undefined ? { bankItemId: p.bankItemId } : {}),
              ...(p.bankVersion !== undefined ? { bankVersion: p.bankVersion } : {}),
              ...(p.dimension !== undefined ? { dimension: p.dimension } : {}),
              ...(p.intentionCue !== undefined ? { intentionCue: p.intentionCue } : {}),
              ...(p.intentionAction !== undefined ? { intentionAction: p.intentionAction } : {}),
              ...(p.intentionObstacle !== undefined
                ? { intentionObstacle: p.intentionObstacle }
                : {}),
              ...(p.intentionFallback !== undefined
                ? { intentionFallback: p.intentionFallback }
                : {}),
              ...(p.daysOfWeek !== undefined ? { daysOfWeek: p.daysOfWeek } : {}),
              ...(p.countFrom !== undefined ? { countFrom: p.countFrom } : {}),
            };
          }
          break;
        }
        case 'UPDATE_GOAL_HABIT': {
          const habitId = item.payload?.id;
          if (!habitId) {
            quarantineQueueItems(
              [item],
              'Missing id in UPDATE_GOAL_HABIT payload',
              initialOwner
            );
            removeReplayedQueueItems(initialOwner, [item.id]);
            failedCount++;
            continue;
          }
          // M2: habits are independent — edit through the goal-free route.
          endpoint = `/api/goal-habits/${habitId}`;
          method = 'PATCH';
          {
            const p = item.payload || {};
            const habitKey = `GOAL_HABIT:${habitId}`;
            let expectedRev =
              item.expectedRevision ?? p.expectedRevision ?? p.revision;
            if (confirmedRevisions.has(habitKey)) {
              expectedRev = confirmedRevisions.get(habitKey);
            }
            body = {
              clientOperationId: item.id,
              ...(p.title !== undefined ? { title: p.title } : {}),
              ...(p.doneDefinition !== undefined ? { doneDefinition: p.doneDefinition } : {}),
              ...(p.minimumVersion !== undefined ? { minimumVersion: p.minimumVersion } : {}),
              ...(p.dimension !== undefined ? { dimension: p.dimension } : {}),
              ...(p.intentionCue !== undefined ? { intentionCue: p.intentionCue } : {}),
              ...(p.intentionAction !== undefined ? { intentionAction: p.intentionAction } : {}),
              ...(p.intentionObstacle !== undefined
                ? { intentionObstacle: p.intentionObstacle }
                : {}),
              ...(p.intentionFallback !== undefined
                ? { intentionFallback: p.intentionFallback }
                : {}),
              ...(p.daysOfWeek !== undefined ? { daysOfWeek: p.daysOfWeek } : {}),
              ...(p.archivedAt !== undefined ? { archivedAt: p.archivedAt } : {}),
              ...(p.archivedPeriods !== undefined ? { archivedPeriods: p.archivedPeriods } : {}),
              ...(typeof expectedRev === 'number' && Number.isInteger(expectedRev) && expectedRev > 0
                ? { expectedRevision: expectedRev }
                : {}),
            };
          }
          break;
        }
        case 'UPSERT_GOAL_CHECKIN': {
          endpoint = '/api/goal-checkins';
          method = 'PUT';
          {
            const p = item.payload || {};
            const checkinKey = `GOAL_CHECKIN:${p.goalHabitId}:${p.date}`;
            let expectedRev =
              item.expectedRevision ?? p.expectedRevision ?? p.revision;
            if (confirmedRevisions.has(checkinKey)) {
              expectedRev = confirmedRevisions.get(checkinKey);
            }
            body = {
              ...(p.id ? { id: p.id } : {}),
              clientOperationId: item.id,
              goalHabitId: p.goalHabitId,
              date: p.date,
              state: p.state,
              ...(typeof p.timeZone === 'string' ? { timeZone: p.timeZone } : {}),
              ...(typeof p.clientLogicalToday === 'string' ? { clientLogicalToday: p.clientLogicalToday } : {}),
              ...(typeof expectedRev === 'number' && Number.isInteger(expectedRev) && expectedRev > 0
                ? { expectedRevision: expectedRev }
                : {}),
            };
          }
          break;
        }
        case 'LINK_GOAL_HABIT':
        case 'LINK_GOAL_PILLAR': {
          const p = item.payload || {};
          const isHabit = item.type === 'LINK_GOAL_HABIT';
          endpoint = isHabit ? '/api/goal-habit-links' : '/api/goal-pillar-links';
          method = 'PUT';
          body = {
            clientOperationId: item.id,
            goalId: p.goalId,
            ...(isHabit ? { goalHabitId: p.goalHabitId } : { pillarKey: p.pillarKey }),
            countFrom: p.countFrom,
          };
          break;
        }
        case 'UNLINK_GOAL_HABIT':
        case 'UNLINK_GOAL_PILLAR': {
          const p = item.payload || {};
          const isHabit = item.type === 'UNLINK_GOAL_HABIT';
          endpoint = isHabit ? '/api/goal-habit-links/unlink' : '/api/goal-pillar-links/unlink';
          method = 'POST';
          body = {
            clientOperationId: item.id,
            goalId: p.goalId,
            ...(isHabit ? { goalHabitId: p.goalHabitId } : { pillarKey: p.pillarKey }),
            unlinkedOn: p.unlinkedOn,
          };
          break;
        }
        case 'DELETE_GOAL_CHECKIN': {
          endpoint = '/api/goal-checkins';
          method = 'DELETE';
          {
            const p = item.payload || {};
            const checkinKey = `GOAL_CHECKIN:${p.goalHabitId}:${p.date}`;
            let expectedRev =
              item.expectedRevision ?? p.expectedRevision ?? p.revision;
            if (confirmedRevisions.has(checkinKey)) {
              expectedRev = confirmedRevisions.get(checkinKey);
            }
            body = {
              ...(p.id ? { id: p.id } : {}),
              clientOperationId: item.id,
              goalHabitId: p.goalHabitId,
              date: p.date,
              ...(typeof p.clientLogicalToday === 'string' ? { clientLogicalToday: p.clientLogicalToday } : {}),
              ...(typeof expectedRev === 'number' && Number.isInteger(expectedRev) && expectedRev > 0
                ? { expectedRevision: expectedRev }
                : {}),
            };
          }
          break;
        }
        case 'DELETE_CYCLE': {
          const cycleId = typeof item.payload === 'string' ? item.payload : item.payload?.id;
          if (!cycleId) {
            quarantineQueueItems([item], 'Missing cycle id in DELETE_CYCLE payload', initialOwner);
            removeReplayedQueueItems(initialOwner, [item.id]);
            failedCount++;
            continue;
          }
          const cycleKey = `CYCLE:${cycleId}`;
          let expectedRev = item.expectedRevision ?? (typeof item.payload === 'object' ? (item.payload?.expectedRevision ?? item.payload?.revision) : undefined);
          if (confirmedRevisions.has(cycleKey)) {
            expectedRev = confirmedRevisions.get(cycleKey);
          }
          endpoint = `/api/cycles/${cycleId}${typeof expectedRev === 'number' && Number.isInteger(expectedRev) && expectedRev > 0 ? `?expectedRevision=${expectedRev}` : ''}`;
          method = 'DELETE';
          body = undefined;
          break;
        }
        case 'UPDATE_PROFILE': {
          endpoint = '/api/user/profile';
          method = 'PUT';
          body = {
            ...item.payload,
            clientOperationId: item.id
          };
          break;
        }
        case 'UPDATE_SETTINGS': {
          // SystemSettings are declared local-only client preferences (records/central engine).
          // Profile settings (nightOwlCutoffHour, accentTheme) are synced via UPDATE_PROFILE.
          // Safely resolve and remove from queue without calling the server.
          removeReplayedQueueItems(initialOwner, [item.id]);
          syncedCount++;
          continue;
        }
        default: {
          // Section C: Unknown Mutation Safety
          // Unknown mutations MUST NEVER call arbitrary endpoints and MUST NOT loop forever in active queue.
          quarantineQueueItems([{ ...item, classification: 'UNKNOWN_MUTATION' }], `UNKNOWN_MUTATION: Unknown mutation type: ${(item as any).type}`, initialOwner);
          removeReplayedQueueItems(initialOwner, [item.id]);
          failedCount++;
          options.onItemFailure?.({ ...item, classification: 'UNKNOWN_MUTATION' }, new Error(`Unknown mutation type: ${(item as any).type}`));
          continue;
        }
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${options.authToken}`,
        'X-Dataset-Generation': String(readDatasetGeneration(initialOwner))
      };

      let res: any;
      let networkErrorOccurred = false;
      let caughtNetworkErr: any = null;
      let leaseLostDuringFlight = false;
      let heartbeatTimer: any = null;

      if (lockId) {
        heartbeatTimer = timing.setInterval(() => {
          const renewed = renewReplayLock(initialOwner, lockId, timing.leaseTimeoutMs, timing.now);
          if (!renewed) {
            leaseLostDuringFlight = true;
            if (heartbeatTimer !== null) {
              timing.clearInterval(heartbeatTimer);
              heartbeatTimer = null;
            }
          }
        }, timing.heartbeatIntervalMs);
      }

      try {
        res = await fetchFn(endpoint, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined
        });
      } catch (networkErr: any) {
        networkErrorOccurred = true;
        caughtNetworkErr = networkErr;
      } finally {
        if (heartbeatTimer !== null) {
          timing.clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
      }

      // In-flight Lease Ownership Verification:
      // If heartbeat failed during network execution or lease was lost/expired, abort safely
      if (lockId && (leaseLostDuringFlight || !verifyReplayLock(initialOwner, lockId, timing.leaseTimeoutMs, timing.now))) {
        return {
          syncedCount,
          failedCount,
          stoppedDueToAuth: false,
          stoppedDueToAccountChange: false,
          stoppedDueToLockLoss: true,
          remainingQueueCount: getOfflineQueue(initialOwner).length
        };
      }

      if (networkErrorOccurred) {
        failedCount++;
        const errMsg = caughtNetworkErr?.message || String(caughtNetworkErr);
        const nextRetryCount = (item.retryCount || 0) + 1;
        const backoffMs = Math.min(30000, 1000 * Math.pow(2, Math.min(nextRetryCount, 5)));
        recordQueueItemFailure(initialOwner, item.id, errMsg, backoffMs, 'NETWORK_ERROR');
        options.onItemFailure?.(item, caughtNetworkErr);
        // Fail-fast on network error: stop replay run to preserve downstream retry budgets and avoid tight loops
        break;
      }

      // Explicit Replay Failure Classification Contract
      const classification = classifyReplayResponse(res.status, item.type);

      // Branch 1: SUCCESS (2xx or DELETE_CYCLE 404)
      if (classification === 'SUCCESS') {
        // Post-fetch Account Switch Verification before committing success
        if (options.getCurrentActiveAccountId) {
          const currentAcc = normalizeQueueOwner(options.getCurrentActiveAccountId());
          if (currentAcc !== initialOwner) {
            return {
              syncedCount,
              failedCount,
              stoppedDueToAuth: false,
              stoppedDueToAccountChange: true,
              remainingQueueCount: getOfflineQueue(initialOwner).length
            };
          }
        }

        // Post-fetch Lease Ownership Verification:
        // Ensure this tab still holds the active lease before removing from queue and committing success
        if (lockId && !verifyReplayLock(initialOwner, lockId, timing.leaseTimeoutMs, timing.now)) {
          return {
            syncedCount,
            failedCount,
            stoppedDueToAuth: false,
            stoppedDueToAccountChange: false,
            stoppedDueToLockLoss: true,
            remainingQueueCount: getOfflineQueue(initialOwner).length
          };
        }

        let resJson: any = null;
        try {
          if (typeof res?.clone === 'function') {
            resJson = await res.clone().json();
          } else if (typeof res?.json === 'function') {
            resJson = await res.json();
          }
        } catch {}

        if (item.type === 'UPDATE_LOG') {
          const targetDate = item.payload?.date;
          const serverLog = resJson?.log;
          if (!isValidLogResponse(serverLog, targetDate)) {
            failedCount++;
            const nextRetryCount = (item.retryCount || 0) + 1;
            const backoffMs = calculateReplayBackoffMs(nextRetryCount);
            recordQueueItemFailure(initialOwner, item.id, 'Invalid success response from server', backoffMs, 'INVALID_SUCCESS_RESPONSE');
            break; // Stop current replay run
          }
          const logKey = `DAILY_LOG:${serverLog.date}`;
          confirmedRevisions.set(logKey, serverLog.revision);
          confirmedEntities.set(logKey, { ...serverLog, isSynced: true });
        } else if (item.type === 'UPDATE_CYCLE' || item.type === 'CREATE_CYCLE') {
          const targetId = item.payload?.id || item.id;
          const serverCycle = resJson?.cycle;
          if (!isValidCycleResponse(serverCycle, targetId)) {
            failedCount++;
            const nextRetryCount = (item.retryCount || 0) + 1;
            const backoffMs = calculateReplayBackoffMs(nextRetryCount);
            recordQueueItemFailure(initialOwner, item.id, 'Invalid success response from server', backoffMs, 'INVALID_SUCCESS_RESPONSE');
            break; // Stop current replay run
          }
          const cycleKey = `CYCLE:${serverCycle.id}`;
          confirmedRevisions.set(cycleKey, serverCycle.revision);
          confirmedEntities.set(cycleKey, { ...serverCycle, isSynced: true });
        } else if (item.type === 'DELETE_CYCLE') {
          const cycleId = typeof item.payload === 'string' ? item.payload : item.payload?.id;
          if (cycleId) {
            confirmedEntities.set(`CYCLE_DELETED:${cycleId}`, true);
          }
        } else if (
          item.type === 'CREATE_GOAL' ||
          item.type === 'UPDATE_GOAL' ||
          item.type === 'ARCHIVE_GOAL'
        ) {
          const targetId =
            item.type === 'ARCHIVE_GOAL'
              ? (typeof item.payload === 'string' ? item.payload : item.payload?.id)
              : (item.payload?.id || item.id);
          const serverGoal = unwrapRevisionedEntity(resJson, ['goal']);
          const revision = readPositiveRevision(serverGoal);
          if (targetId && revision) {
            const goalKey = `GOAL:${targetId}`;
            confirmedRevisions.set(goalKey, revision);
            confirmedEntities.set(goalKey, { ...serverGoal, id: serverGoal.id || targetId, isSynced: true });
          }
        } else if (item.type === 'CREATE_GOAL_HABIT' || item.type === 'UPDATE_GOAL_HABIT') {
          const targetId = item.payload?.id || item.id;
          const serverHabit = unwrapRevisionedEntity(resJson, ['habit', 'goalHabit']);
          const revision = readPositiveRevision(serverHabit);
          if (targetId && revision) {
            const habitKey = `GOAL_HABIT:${targetId}`;
            confirmedRevisions.set(habitKey, revision);
            confirmedEntities.set(habitKey, { ...serverHabit, id: serverHabit.id || targetId, isSynced: true });
          }
        } else if (item.type === 'UPSERT_GOAL_CHECKIN') {
          const p = item.payload || {};
          const serverCheckin = unwrapRevisionedEntity(resJson, ['checkin', 'goalCheckin']);
          const revision = readPositiveRevision(serverCheckin);
          const habitId = serverCheckin?.goalHabitId || p.goalHabitId;
          const date = serverCheckin?.date || p.date;
          if (habitId && date && revision) {
            const checkinKey = `GOAL_CHECKIN:${habitId}:${date}`;
            confirmedRevisions.set(checkinKey, revision);
            confirmedEntities.set(checkinKey, {
              ...serverCheckin,
              goalHabitId: habitId,
              date,
              isSynced: true,
            });
          }
        } else if (item.type === 'DELETE_GOAL_CHECKIN') {
          const p = item.payload || {};
          if (p.goalHabitId && p.date) {
            confirmedEntities.set(`GOAL_CHECKIN_DELETED:${p.goalHabitId}:${p.date}`, true);
            confirmedRevisions.delete(`GOAL_CHECKIN:${p.goalHabitId}:${p.date}`);
          }
        }

        syncConfirmedEntitiesToLocalStorage(initialOwner, confirmedEntities);

        const serverResult = (item.type === 'UPDATE_LOG')
          ? resJson?.log
          : (item.type === 'UPDATE_CYCLE' || item.type === 'CREATE_CYCLE')
            ? resJson?.cycle
            : (item.type === 'DELETE_CYCLE')
              ? (typeof item.payload === 'string' ? item.payload : item.payload?.id)
              : resJson;

        removeReplayedQueueItems(initialOwner, [item.id]);
        options.onItemSuccess?.(item, serverResult);
        syncedCount++;
        continue;
      }


      // Branch 2: AUTH_REQUIRED (401) -> Stops replay immediately, preserves unresolved item in queue
      if (classification === 'AUTH_REQUIRED') {
        failedCount++;
        recordQueueItemFailure(initialOwner, item.id, 'HTTP 401 Unauthorized', 0, 'AUTH_REQUIRED');
        return {
          syncedCount,
          failedCount,
          stoppedDueToAuth: true,
          stoppedDueToAccountChange: false,
          remainingQueueCount: getOfflineQueue(initialOwner).length
        };
      }

      // Branch 3: FORBIDDEN (403) -> Stops replay, marks item as action-required/quarantine
      if (classification === 'FORBIDDEN') {
        quarantineItemAndDependents(
          initialOwner,
          item,
          'FORBIDDEN',
          'HTTP 403 Forbidden - permission denied'
        );
        failedCount++;
        options.onItemFailure?.({ ...item, classification: 'FORBIDDEN' }, new Error('HTTP 403 Forbidden'));
        return {
          syncedCount,
          failedCount,
          stoppedDueToAuth: true,
          stoppedDueToAccountChange: false,
          remainingQueueCount: getOfflineQueue(initialOwner).length
        };
      }

      // Branch 4: CONFLICT_DEFERRED (409) -> Exclude from later automatic replay, quarantine for resolution
      if (classification === 'CONFLICT_DEFERRED') {
        let conflictDetails: any = null;
        try {
          if (typeof res?.clone === 'function') {
            conflictDetails = await res.clone().json();
          } else if (typeof res?.json === 'function') {
            conflictDetails = await res.json();
          }
        } catch {}

        applyStaleDatasetGeneration(initialOwner, conflictDetails);
        if (item.type === 'UPDATE_LOG' && item.payload && typeof item.payload === 'object') {
          const date = String(item.payload.date || '');
          if (date) recordTickChangeTrace(initialOwner, date, { ...item.payload });
          const serverNotes = conflictDetails?.serverEntity?.notes ?? conflictDetails?.current?.notes ?? '';
          if (notesDiffer(item.payload.notes, serverNotes)) {
            recordNoteConflict(initialOwner, {
              entity: 'daily-notes',
              entityId: date,
              localText: String(item.payload.notes ?? ''),
              serverText: String(serverNotes ?? ''),
            });
          }
        }
        if (item.type === 'CREATE_REVIEW' && item.payload && typeof item.payload === 'object') {
          const localNote = String(item.payload.note ?? '');
          const serverNote = String(conflictDetails?.serverEntity?.note ?? conflictDetails?.current?.note ?? '');
          if (notesDiffer(localNote, serverNote) && localNote) {
            recordNoteConflict(initialOwner, {
              entity: 'review-note',
              entityId: String(item.payload.periodStart ? `${item.payload.cycleId || ''}:${item.payload.periodStart}` : (item.payload.id || 'review')),
              localText: localNote,
              serverText: serverNote,
            });
          }
        }

        const parsedConflict = parseSafeConflictDetails(
          409,
          conflictDetails,
          conflictEntityTypeForMutation(item.type),
          conflictEntityIdForItem(item)
        );

        const conflictMeta = recordClientConflict(initialOwner, {
          id: item.id,
          mutationType: item.type,
          entityType: parsedConflict.entityType,
          entityId: parsedConflict.entityId,
          conflictType: 'CONCURRENCY_CONFLICT',
          statusCode: 409,
          expectedRevision: parsedConflict.expectedRevision ?? item.expectedRevision,
          currentRevision: parsedConflict.currentRevision,
          messageFa: parsedConflict.messageFa,
          clientPayload: item.payload,
          dedupKey: item.dedupKey,
          timestamp: item.timestamp
        });

        const conflictMsg = typeof conflictMeta === 'object' ? conflictMeta.messageFa : parsedConflict.messageFa;

        removeReplayedQueueItems(initialOwner, [item.id]);
        failedCount++;
        options.onItemFailure?.({
          ...item,
          classification: 'CONFLICT_DEFERRED',
          lastError: conflictMsg
        }, new Error('HTTP 409 Conflict'));
        continue;
      }

      // Branch 4b: PRECONDITION_REQUIRED (428) -> Missing/invalid expectedRevision quarantined immediately
      if (classification === 'PRECONDITION_REQUIRED') {
        let preconditionDetails: any = null;
        try {
          if (typeof res?.clone === 'function') {
            preconditionDetails = await res.clone().json();
          } else if (typeof res?.json === 'function') {
            preconditionDetails = await res.json();
          }
        } catch {}

        const parsedConflict = parseSafeConflictDetails(
          428,
          preconditionDetails,
          conflictEntityTypeForMutation(item.type),
          conflictEntityIdForItem(item)
        );

        const conflictMeta = recordClientConflict(initialOwner, {
          id: item.id,
          mutationType: item.type,
          entityType: parsedConflict.entityType,
          entityId: parsedConflict.entityId,
          conflictType: 'PRECONDITION_REQUIRED',
          statusCode: 428,
          expectedRevision: parsedConflict.expectedRevision ?? item.expectedRevision,
          currentRevision: parsedConflict.currentRevision,
          messageFa: parsedConflict.messageFa,
          clientPayload: item.payload,
          dedupKey: item.dedupKey,
          timestamp: item.timestamp
        });

        const conflictMsg = typeof conflictMeta === 'object' ? conflictMeta.messageFa : parsedConflict.messageFa;

        removeReplayedQueueItems(initialOwner, [item.id]);
        failedCount++;
        options.onItemFailure?.({
          ...item,
          classification: 'PRECONDITION_REQUIRED',
          lastError: conflictMsg
        }, new Error('HTTP 428 Precondition Required'));
        continue;
      }

      // Branch 4c: PASS_REQUIRED (402, ADR-040) -> a queued season/goal create the pass gate refused.
      // Held with its dependents on this device (never dropped) and re-queued after a purchase
      // (requeuePassHeldItems); the rest of the queue keeps flowing.
      if (classification === 'PASS_REQUIRED') {
        quarantineItemAndDependents(initialOwner, item, 'PASS_REQUIRED', 'HTTP 402 Pass Required');
        failedCount++;
        options.onItemFailure?.({ ...item, classification: 'PASS_REQUIRED' }, new Error('HTTP 402 Pass Required'));
        continue;
      }

      // Branch 5: VALIDATION_ERROR (400, 422) -> Non-retryable validation failures quarantined immediately
      if (classification === 'VALIDATION_ERROR') {
        quarantineItemAndDependents(
          initialOwner,
          item,
          'VALIDATION_ERROR',
          `HTTP ${res.status} Validation Error`
        );
        failedCount++;
        options.onItemFailure?.({ ...item, classification: 'VALIDATION_ERROR' }, new Error(`HTTP ${res.status} Validation Error`));
        continue;
      }

      // Branch 6: ENTITY_MISSING (non-delete 404) -> Target missing, non-retryable
      if (classification === 'ENTITY_MISSING') {
        quarantineItemAndDependents(
          initialOwner,
          item,
          'ENTITY_MISSING',
          `HTTP 404 Entity Missing for ${item.type}`
        );
        failedCount++;
        options.onItemFailure?.({ ...item, classification: 'ENTITY_MISSING' }, new Error(`HTTP 404 Entity Missing`));
        continue;
      }

      // Branch 7: RATE_LIMITED (429) & SERVER_RETRYABLE (408, 5xx) -> Preserved with exponential backoff
      if (classification === 'RATE_LIMITED' || classification === 'SERVER_RETRYABLE') {
        failedCount++;
        const errMsg = `Server returned HTTP ${res.status} (${classification})`;
        const nextRetryCount = (item.retryCount || 0) + 1;
        const backoffMs = calculateReplayBackoffMs(nextRetryCount);
        recordQueueItemFailure(initialOwner, item.id, errMsg, backoffMs, classification);
        options.onItemFailure?.(item, new Error(errMsg));
        // Stop current replay run on server/gateway failure to prevent hammering
        break;
      }

      // Fallback: Permanent unknown error
      failedCount++;
      const errMsg = `Server returned unhandled HTTP ${res.status}`;
      quarantineQueueItems([item], errMsg, initialOwner);
      removeReplayedQueueItems(initialOwner, [item.id]);
      options.onItemFailure?.(item, new Error(errMsg));
    } catch (generalErr: any) {
      failedCount++;
      const errMsg = generalErr?.message || String(generalErr);
      const nextRetryCount = (item.retryCount || 0) + 1;
      const backoffMs = calculateReplayBackoffMs(nextRetryCount);
      recordQueueItemFailure(initialOwner, item.id, errMsg, backoffMs, 'NETWORK_ERROR');
      options.onItemFailure?.(item, generalErr);
      break;
    }
  }

  return {
    syncedCount,
    failedCount,
    stoppedDueToAuth: false,
    stoppedDueToAccountChange: false,
    remainingQueueCount: getOfflineQueue(initialOwner).length
  };
}

function isPermanentlyUnsendable(item: OfflineQueueItem): boolean {
  if (
    item.classification === 'VALIDATION_ERROR' ||
    item.classification === 'FORBIDDEN' ||
    item.classification === 'ENTITY_MISSING' ||
    item.classification === 'UNKNOWN_MUTATION'
  ) {
    return true;
  }
  if (!item.payload || typeof item.payload !== 'object') return true;
  if (item.type === 'UPDATE_LOG' && (!item.payload.date || !item.payload.cycleId)) return true;
  if (item.type === 'UPDATE_CYCLE' && !item.payload.id) return true;
  return false;
}

/**
 * «تلاش مجدد» on the unsent-items toast. Items that only ran out of attempts (network, 5xx,
 * 429…) get a fresh attempt budget and stay queued; only items that can never be accepted
 * (validation/forbidden/missing/unknown/corrupted) move to quarantine. Before, the button
 * called clearFailedQueueItems and removed retryable writes from the queue — the opposite of
 * its label (docs/reference/09 D14).
 */
export function retryFailedQueueItems(ownerId?: string | null): {
  retriedCount: number;
  quarantinedCount: number;
} {
  const normOwner = normalizeQueueOwner(ownerId);
  const queue = getOfflineQueue(normOwner);
  const unsendable = queue.filter(isPermanentlyUnsendable);
  let retriedCount = 0;
  const next = queue
    .filter((item) => !unsendable.includes(item))
    .map((item) => {
      if ((item.retryCount || 0) < MAX_REPLAY_RETRIES) return item;
      retriedCount += 1;
      return { ...item, retryCount: 0, nextRetryAt: undefined };
    });
  if (unsendable.length > 0) {
    quarantineQueueItems(unsendable, 'REPAIR_SYNC: permanently unsendable mutations', normOwner);
  }
  if (unsendable.length > 0 || retriedCount > 0) saveOfflineQueue(normOwner, next);
  return { retriedCount, quarantinedCount: unsendable.length };
}

/**
 * Detects offline queue items that have permanently failed or are corrupted
 * and cannot be successfully replayed to the server.
 */
export function getUnreplayableQueueItems(ownerId?: string | null): OfflineQueueItem[] {
  const normOwner = normalizeQueueOwner(ownerId);
  const queue = getOfflineQueue(normOwner);
  return queue.filter(item => {
    // 1. Exceeded max retry count
    if ((item.retryCount || 0) >= MAX_REPLAY_RETRIES) return true;

    // 2. Non-retryable permanent classification error
    if (
      item.classification === 'VALIDATION_ERROR' ||
      item.classification === 'FORBIDDEN' ||
      item.classification === 'ENTITY_MISSING' ||
      item.classification === 'UNKNOWN_MUTATION'
    ) {
      return true;
    }

    // 3. Corrupted or invalid payload structure
    if (!item.payload || typeof item.payload !== 'object') return true;
    if (item.type === 'UPDATE_LOG' && (!item.payload.date || !item.payload.cycleId)) return true;
    if (item.type === 'UPDATE_CYCLE' && !item.payload.id) return true;

    return false;
  });
}

/**
 * Safely clears unreplayable/failed queue entries for an active owner after
 * preserving them in forensic quarantine. Leaves healthy pending mutations intact.
 */
export function clearFailedQueueItems(ownerId?: string | null): {
  clearedCount: number;
  remainingCount: number;
} {
  const normOwner = normalizeQueueOwner(ownerId);
  const unreplayable = getUnreplayableQueueItems(normOwner);
  if (unreplayable.length === 0) {
    return {
      clearedCount: 0,
      remainingCount: getOfflineQueue(normOwner).length
    };
  }

  // Preserve in durable quarantine for forensic safety
  quarantineQueueItems(
    unreplayable,
    'REPAIR_SYNC: User cleared failed/unreplayable mutations',
    normOwner
  );

  // Remove only the unreplayable items from offline queue
  const idsToRemove = unreplayable.map(i => i.id);
  removeReplayedQueueItems(normOwner, idsToRemove);

  return {
    clearedCount: unreplayable.length,
    remainingCount: getOfflineQueue(normOwner).length
  };
}
