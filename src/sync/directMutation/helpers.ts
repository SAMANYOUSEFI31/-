/**
 * Direct Mutation Contract Utilities for Bushido Discipline OS (Phase 4A)
 *
 * Implements pure helpers for:
 * 1. Capturing confirmed entity snapshots prior to optimistic updates
 * 2. Marking optimistic updates as unsynced (isSynced: false)
 * 3. Rolling back to confirmed snapshots upon HTTP 409 (Conflict) / 428 (Precondition Required)
 * 4. Explicit expectedRevision validation & payload preparation
 * 5. Asynchronous post-fetch account switch protection
 */


import { Cycle, DailyLog, OfflineQueueItem } from '../../../shared/types';
import { withReturnMoveIntent } from '../../../shared/engine/returnMove';
import { getDeviceTimeZone } from '../../../shared/utils/dateUtils';
import {
  normalizeQueueOwner,
  isValidLogResponse,
  isValidCycleResponse,
  getOfflineQueue,
} from '../offlineQueueUtils';

export interface OptimisticUpdateResult<T> {
  nextState: T[];
  previousConfirmedSnapshot: T | null;
}

/**
 * Optimistically updates a DailyLog in local UI state, capturing the previous
 * confirmed entity snapshot and marking the optimistic entity unsynced (isSynced: false).
 */
export function applyOptimisticLogUpdate(
  currentLogs: DailyLog[],
  updatedLog: DailyLog
): { nextLogs: DailyLog[]; previousConfirmedSnapshot: DailyLog | null } {
  const existingIdx = currentLogs.findIndex(l => l.date === updatedLog.date);
  let previousConfirmedSnapshot: DailyLog | null = null;

  const optimisticLog: DailyLog = {
    ...updatedLog,
    isSynced: false
  };
  if (optimisticLog.id && optimisticLog.id.startsWith('virtual-')) {
    optimisticLog.id = `log-${optimisticLog.date}`;
  }
  delete (optimisticLog as any).isVirtual;

  let nextLogs: DailyLog[];
  if (existingIdx >= 0) {
    previousConfirmedSnapshot = { ...currentLogs[existingIdx] };
    nextLogs = [...currentLogs];
    nextLogs[existingIdx] = optimisticLog;
  } else {
    nextLogs = [...currentLogs, optimisticLog];
  }

  return { nextLogs, previousConfirmedSnapshot };
}

/**
 * Restores the previous confirmed DailyLog snapshot upon HTTP 409 / 428 rejection.
 * Never leaves the rejected optimistic entity marked as confirmed or synced.
 */
export function rollbackOptimisticLogUpdate(
  currentLogs: DailyLog[],
  targetDate: string,
  confirmedSnapshot: DailyLog | null
): DailyLog[] {
  if (confirmedSnapshot) {
    const existingIdx = currentLogs.findIndex(l => l.date === targetDate);
    const restored = { ...confirmedSnapshot, isSynced: true };
    if (existingIdx >= 0) {
      const next = [...currentLogs];
      next[existingIdx] = restored;
      return next;
    }
    return [...currentLogs, restored];
  }

  // If no previous snapshot existed (e.g. optimistic insert of new log), remove the rejected log
  return currentLogs.filter(l => l.date !== targetDate);
}

/**
 * Optimistically updates a Cycle in local UI state, capturing the previous
 * confirmed entity snapshot and marking the optimistic entity unsynced (isSynced: false).
 */
export function applyOptimisticCycleUpdate(
  currentCycles: Cycle[],
  updatedCycle: Cycle
): { nextCycles: Cycle[]; previousConfirmedSnapshot: Cycle | null } {
  const existingIdx = currentCycles.findIndex(c => c.id === updatedCycle.id);
  let previousConfirmedSnapshot: Cycle | null = null;

  const optimisticCycle: Cycle = {
    ...updatedCycle,
    isSynced: false
  };

  let nextCycles: Cycle[];
  if (existingIdx >= 0) {
    previousConfirmedSnapshot = { ...currentCycles[existingIdx] };
    nextCycles = [...currentCycles];
    nextCycles[existingIdx] = optimisticCycle;
  } else {
    nextCycles = [...currentCycles, optimisticCycle];
  }

  return { nextCycles, previousConfirmedSnapshot };
}

/**
 * Restores the previous confirmed Cycle snapshot upon HTTP 409 / 428 rejection.
 */
export function rollbackOptimisticCycleUpdate(
  currentCycles: Cycle[],
  cycleId: string,
  confirmedSnapshot: Cycle | null
): Cycle[] {
  if (confirmedSnapshot) {
    const existingIdx = currentCycles.findIndex(c => c.id === cycleId);
    const restored = { ...confirmedSnapshot, isSynced: true };
    if (existingIdx >= 0) {
      const next = [...currentCycles];
      next[existingIdx] = restored;
      return next;
    }
    return [...currentCycles, restored];
  }

  return currentCycles.filter(c => c.id !== cycleId);
}

/**
 * Restores a deleted Cycle and its associated DailyLogs upon HTTP 409 / 428 rejection.
 */
export function rollbackOptimisticCycleDelete(
  currentCycles: Cycle[],
  currentLogs: DailyLog[],
  cycleId: string,
  targetCycleBackup: Cycle | null,
  targetLogsBackup: DailyLog[]
): { nextCycles: Cycle[]; nextLogs: DailyLog[] } {
  let nextCycles = currentCycles;
  if (targetCycleBackup && !currentCycles.some(c => c.id === cycleId)) {
    nextCycles = [...currentCycles, { ...targetCycleBackup, isSynced: true }];
  }

  let nextLogs = currentLogs;
  if (targetLogsBackup.length > 0) {
    const existingDates = new Set(currentLogs.map(l => l.date));
    const missingLogs = targetLogsBackup
      .filter(tl => !existingDates.has(tl.date))
      .map(tl => ({ ...tl, isSynced: true }));
    if (missingLogs.length > 0) {
      nextLogs = [...currentLogs, ...missingLogs];
    }
  }

  return { nextCycles, nextLogs };
}

export function rollbackOptimisticCycleCreate(
  currentCycles: Cycle[],
  currentLogs: DailyLog[],
  newCycleId: string,
  previousCyclesSnapshot: Cycle[],
  previousLogsSnapshot: DailyLog[]
): { nextCycles: Cycle[]; nextLogs: DailyLog[] } {
  const nextCycles = currentCycles.filter(c => c.id !== newCycleId);
  
  for (const snapshotCycle of previousCyclesSnapshot) {
    if (!nextCycles.some(c => c.id === snapshotCycle.id)) {
      nextCycles.push({ ...snapshotCycle });
    }
  }

  const nextLogs = [...currentLogs];
  for (const snapshotLog of previousLogsSnapshot) {
    if (!nextLogs.some(l => l.date === snapshotLog.date && l.cycleId === snapshotLog.cycleId)) {
      nextLogs.push({ ...snapshotLog });
    }
  }

  return { nextCycles, nextLogs };
}

/**
 * Validates and prepares the explicit expectedRevision for an entity mutation.
 * Rejects missing or non-positive integer revisions for existing entities.
 */
export function prepareExistingEntityRevision(
  entity: { revision?: number; isVirtual?: boolean } | null | undefined
): { isExisting: boolean; expectedRevision?: number; isValidForMutation: boolean } {
  if (!entity || entity.isVirtual) {
    return { isExisting: false, isValidForMutation: true };
  }

  const rawRev = entity.revision;
  if (typeof rawRev === 'number' && Number.isInteger(rawRev) && rawRev > 0) {
    return {
      isExisting: true,
      expectedRevision: rawRev,
      isValidForMutation: true
    };
  }

  return {
    isExisting: true,
    expectedRevision: undefined,
    isValidForMutation: false
  };
}

/**
 * Prepares direct DailyLog update payload with explicit expectedRevision.
 */
export function prepareDirectLogPayload(
  updatedLog: DailyLog,
  existingLog: DailyLog | null | undefined,
  activeCycleId?: string,
  clientOperationId?: string
): {
  payload: Record<string, any>;
  expectedRevision?: number;
  isExisting: boolean;
  isValid: boolean;
} {
  const cycleId = updatedLog.cycleId || activeCycleId;
  const wireLog = withReturnMoveIntent(updatedLog);
  const isVirtual = Boolean(
    existingLog?.isVirtual ||
    (existingLog?.id && typeof existingLog.id === 'string' && existingLog.id.startsWith('virtual-'))
  );
  const isExisting = Boolean(existingLog && !isVirtual);
  const rev = existingLog?.revision ?? updatedLog.revision;
  const hasValidRev = typeof rev === 'number' && Number.isInteger(rev) && rev > 0;

  if (isExisting && !hasValidRev) {
    const payload: Record<string, any> = {
      ...wireLog,
      cycleId,
      ...(clientOperationId ? { clientOperationId } : {})
    };
    if (payload.id && typeof payload.id === 'string' && payload.id.startsWith('virtual-')) {
      payload.id = `log-${payload.date}`;
    }
    delete payload.isVirtual;
    delete payload.expectedRevision;
    delete payload.revision;
    payload.timeZone = getDeviceTimeZone();
    return {
      payload,
      expectedRevision: undefined,
      isExisting: true,
      isValid: false
    };
  }

  if (!hasValidRev) {
    // New entity or virtual placeholder: omit expectedRevision
    // so backend can create or upsert cleanly without 428 Precondition Required.
    const payload: Record<string, any> = {
      ...wireLog,
      cycleId,
      ...(clientOperationId ? { clientOperationId } : {})
    };
    if (payload.id && typeof payload.id === 'string' && payload.id.startsWith('virtual-')) {
      payload.id = `log-${payload.date}`;
    }
    delete payload.isVirtual;
    delete payload.expectedRevision;
    delete payload.revision;
    payload.timeZone = getDeviceTimeZone();
    return { payload, isExisting: false, isValid: true };
  }

  const payload: Record<string, any> = {
    ...wireLog,
    cycleId,
    expectedRevision: rev,
    ...(clientOperationId ? { clientOperationId } : {})
  };
  if (payload.id && typeof payload.id === 'string' && payload.id.startsWith('virtual-')) {
    payload.id = `log-${payload.date}`;
  }
  delete payload.isVirtual;
  // The precondition is expectedRevision alone; a stale `revision` copied from the local log
  // would contradict it (server 400 «revision و expectedRevision متفاوت»).
  delete payload.revision;
  payload.timeZone = getDeviceTimeZone();

  return {
    payload,
    expectedRevision: rev,
    isExisting: true,
    isValid: true
  };
}

/**
 * Prepares direct CREATE_CYCLE payload without expectedRevision.
 */
export function prepareDirectCreateCyclePayload(
  newCycle: Cycle,
  clientOperationId?: string
): {
  payload: Record<string, any>;
  isValid: boolean;
} {
  const isValid = Boolean(newCycle && newCycle.id && newCycle.title && newCycle.startDate && newCycle.endDate);
  const payload: Record<string, any> = {
    ...newCycle,
    ...(clientOperationId ? { clientOperationId } : {})
  };
  delete payload.expectedRevision;
  delete payload.revision;
  return {
    payload,
    isValid
  };
}

/**
 * Prepares direct Cycle update payload with explicit expectedRevision.
 */
export function prepareDirectCyclePayload(
  updatedCycle: Cycle,
  existingCycle: Cycle | null | undefined,
  clientOperationId?: string
): {
  payload: Record<string, any>;
  expectedRevision?: number;
  isValid: boolean;
} {
  const rev = existingCycle?.revision ?? updatedCycle.revision;
  const isValidRev = typeof rev === 'number' && Number.isInteger(rev) && rev > 0;

  if (!isValidRev) {
    return {
      payload: { ...updatedCycle, ...(clientOperationId ? { clientOperationId } : {}) },
      isValid: false
    };
  }

  return {
    payload: {
      ...updatedCycle,
      expectedRevision: rev,
      ...(clientOperationId ? { clientOperationId } : {})
    },
    expectedRevision: rev,
    isValid: true
  };
}

/**
 * Prepares direct DELETE_CYCLE payload with explicit expectedRevision if existing cycle provided.
 */
export function prepareDirectDeleteCyclePayload(
  cycleId: string,
  existingCycle?: Cycle | null,
  clientOperationId?: string
): {
  payload: Record<string, any>;
  expectedRevision?: number;
  isValid: boolean;
} {
  if (!cycleId) {
    return {
      payload: { id: cycleId },
      isValid: false
    };
  }

  const rev = existingCycle?.revision;
  const hasRev = rev !== undefined && rev !== null;
  const isValidRev = typeof rev === 'number' && Number.isInteger(rev) && rev > 0;

  if (hasRev && !isValidRev) {
    return {
      payload: { id: cycleId, ...(clientOperationId ? { clientOperationId } : {}) },
      isValid: false
    };
  }

  const payload: Record<string, any> = {
    id: cycleId,
    ...(isValidRev ? { expectedRevision: rev } : {}),
    ...(clientOperationId ? { clientOperationId } : {})
  };

  return {
    payload,
    expectedRevision: isValidRev ? rev : undefined,
    isValid: true
  };
}

/**
 * Verifies that the active account has remained stable across asynchronous boundaries.
 */
export function verifyActiveAccount(
  initialOwnerId: string | null | undefined,
  currentOwnerId: string | null | undefined
): boolean {
  const normInitial = normalizeQueueOwner(initialOwnerId);
  const normCurrent = normalizeQueueOwner(currentOwnerId);

  if (!normInitial || normInitial === 'guest') return false;
  return normInitial === normCurrent;
}

/**
 * Live reconcile protection. Pass this from the visibility/live pull.
 * An unsynced local row is kept only when its key is still in the offline queue,
 * or when a write is in flight and its key is not yet knowable.
 * Omitting the argument keeps every unsynced row (callers that have not classified the queue).
 */
export interface MergeProtection {
  pendingLogDates?: ReadonlySet<string>;
  pendingCycleIds?: ReadonlySet<string>;
  protectAllUnsynced?: boolean;
}

/** Sentences already used for a day or cycle write the server will not keep. */
export const REPLAY_QUARANTINE_COPY = {
  otherDevice: 'این روز روی دستگاه دیگری هم تغییر کرد؛ وضعیت تازه آمد.',
  missing: 'این روز یا فصلش دیگر وجود ندارد.',
  rejected: 'این تغییر پذیرفته نشد.',
  cycleChanged: 'اطلاعات فصل تغییر کرده بود؛ در حال دریافت آخرین وضعیت...',
  passHeld: 'فصل یا هدف تازه روی همین دستگاه نگه داشته شد؛ با خرید گذرنامهٔ فصل فرستاده می‌شود.',
} as const;

export type ReplayQuarantineNotice = keyof typeof REPLAY_QUARANTINE_COPY;

const QUARANTINED_REPLAY_CLASSIFICATIONS = new Set([
  'CONFLICT_DEFERRED',
  'PRECONDITION_REQUIRED',
  'ENTITY_MISSING',
  'VALIDATION_ERROR',
  'FORBIDDEN',
  'UNKNOWN_MUTATION',
  'PASS_REQUIRED',
]);

export function pendingLogDatesFromQueue(queue: Array<{ type: string; payload?: { date?: unknown } | null }>): Set<string> {
  const dates = new Set<string>();
  for (const item of queue) {
    if (item.type !== 'UPDATE_LOG') continue;
    const date = item.payload?.date;
    if (typeof date === 'string' && date.length > 0) dates.add(date);
  }
  return dates;
}

export function pendingCycleIdsFromQueue(queue: Array<{ type: string; payload?: { id?: unknown } | string | null }>): Set<string> {
  const ids = new Set<string>();
  for (const item of queue) {
    if (item.type !== 'UPDATE_CYCLE' && item.type !== 'CREATE_CYCLE') continue;
    const id = typeof item.payload === 'string' ? item.payload : item.payload?.id;
    if (typeof id === 'string' && id.length > 0) ids.add(id);
  }
  return ids;
}

/**
 * What the open page should do after replay moves an item out of the queue into quarantine.
 * Retryable failures (network, 5xx, 429, 401) return a null notice: the tick stays, the queue keeps it.
 * 404 on a day drops that optimistic day immediately. 409/428 wait for the server snapshot.
 */
export function replayQuarantineOutcome(item: {
  type: string;
  classification?: string;
  payload?: { date?: unknown } | string | null;
}): { notice: ReplayQuarantineNotice | null; dropLogDate: string | null } {
  if (!item.classification || !QUARANTINED_REPLAY_CLASSIFICATIONS.has(item.classification)) {
    return { notice: null, dropLogDate: null };
  }
  const dropLogDate = item.type === 'UPDATE_LOG' && item.payload && typeof item.payload === 'object'
    && typeof item.payload.date === 'string' && item.payload.date.length > 0
    ? item.payload.date
    : null;

  if (item.classification === 'ENTITY_MISSING') {
    return { notice: 'missing', dropLogDate };
  }
  if (item.classification === 'PASS_REQUIRED') {
    // ADR-040: held on the device, not rejected; requeuePassHeldItems sends it after a purchase.
    return { notice: 'passHeld', dropLogDate: null };
  }
  if (item.classification === 'CONFLICT_DEFERRED' || item.classification === 'PRECONDITION_REQUIRED') {
    if (item.type === 'UPDATE_LOG') return { notice: 'otherDevice', dropLogDate: null };
    if (item.type === 'UPDATE_CYCLE' || item.type === 'CREATE_CYCLE' || item.type === 'DELETE_CYCLE') {
      return { notice: 'cycleChanged', dropLogDate: null };
    }
    return { notice: null, dropLogDate: null };
  }
  if (item.type === 'UPDATE_LOG' || item.type === 'UPDATE_CYCLE' || item.type === 'CREATE_CYCLE' || item.type === 'DELETE_CYCLE') {
    return { notice: 'rejected', dropLogDate: null };
  }
  return { notice: null, dropLogDate: null };
}

function unsyncedRowIsProtected(
  key: string,
  pending: ReadonlySet<string> | undefined,
  protection: MergeProtection | undefined
): boolean {
  if (!protection) return true;
  if (protection.protectAllUnsynced) return true;
  if (!pending) return true;
  return pending.has(key);
}

/**
 * Merges authoritative reconciled logs with local active state.
 * Unsynced logs still in the offline queue (or an in-flight write) stay.
 * An unsynced log whose queue item was quarantined yields to the server snapshot,
 * including when the server no longer has that day.
 */
export function safeMergeReconciledLogs(
  currentLogs: DailyLog[],
  incomingReconciledLogs: DailyLog[],
  protection?: MergeProtection
): DailyLog[] {
  const merged: DailyLog[] = incomingReconciledLogs.map(l => ({ ...l }));
  for (const localLog of currentLogs) {
    if (localLog.isSynced === false && unsyncedRowIsProtected(localLog.date, protection?.pendingLogDates, protection)) {
      const idx = merged.findIndex(m => m.date === localLog.date);
      if (idx >= 0) {
        const incoming = merged[idx];
        const incomingRev = typeof incoming.revision === 'number' ? incoming.revision : 0;
        const localRev = typeof localLog.revision === 'number' ? localLog.revision : 0;
        // Protect local pending unconfirmed changes against stale/equal/higher server reads or race conditions
        merged[idx] = {
          ...incoming,
          ...localLog,
          revision: Math.max(incomingRev, localRev),
          isSynced: false
        };
      } else {
        merged.push({ ...localLog, isSynced: false });
      }
    }
  }
  return merged;
}

/**
 * Merges authoritative reconciled cycles with local active state.
 * Same rule as logs: only a cycle still queued or in flight is kept over the server.
 */
export function safeMergeReconciledCycles(
  currentCycles: Cycle[],
  incomingReconciledCycles: Cycle[],
  protection?: MergeProtection
): Cycle[] {
  const merged: Cycle[] = incomingReconciledCycles.map(c => ({ ...c }));
  for (const localCycle of currentCycles) {
    if (localCycle.isSynced === false && unsyncedRowIsProtected(localCycle.id, protection?.pendingCycleIds, protection)) {
      const idx = merged.findIndex(c => c.id === localCycle.id);
      if (idx >= 0) {
        const incoming = merged[idx];
        const incomingRev = typeof incoming.revision === 'number' ? incoming.revision : 0;
        const localRev = typeof localCycle.revision === 'number' ? localCycle.revision : 0;
        merged[idx] = {
          ...incoming,
          ...localCycle,
          revision: Math.max(incomingRev, localRev),
          isSynced: false
        };
      } else {
        merged.push({ ...localCycle, isSynced: false });
      }
    }
  }
  return merged;
}

/**
 * Propagates authoritative server replay results and revisions into active React state.
 * Supports:
 * - UPDATE_LOG: updates matching date log with server fields, revision, and isSynced: true
 * - UPDATE_CYCLE & CREATE_CYCLE: updates or inserts matching cycle with server fields, revision, and isSynced: true
 * - DELETE_CYCLE: removes matching cycle and all associated logs from active state
 */
export function applyReplayItemToActiveState(
  currentState: { cycles: Cycle[]; logs: DailyLog[] },
  item: { type: string; payload?: any; id?: string; ownerId?: string; dedupKey?: string },
  serverResult?: any
): { cycles: Cycle[]; logs: DailyLog[] } {
  const { cycles, logs } = currentState;

  if (item.type === 'UPDATE_LOG') {
    const serverLog = serverResult?.log || serverResult;
    const targetDate = item.payload?.date;
    if (!isValidLogResponse(serverLog, targetDate)) {
      return currentState;
    }
    const ownerId = normalizeQueueOwner(item.ownerId);
    const currentQueue = getOfflineQueue(ownerId);
    const dedupKey = item.dedupKey || (item.payload?.cycleId ? `log:${item.payload.cycleId}:${targetDate}` : null);
    const hasNewerInQueue = currentQueue.some(
      q => q.type === 'UPDATE_LOG' && (dedupKey ? q.dedupKey === dedupKey : q.payload?.date === targetDate) && q.id !== item.id
    );

    const nextLogs = logs.map(l => {
      if (l.date === targetDate) {
        if (hasNewerInQueue) {
          // A newer local edit is still pending in the queue, preserve local habit flags and update revision
          return {
            ...l,
            revision: serverLog.revision,
            isSynced: false
          };
        }
        return {
          ...l,
          ...serverLog,
          isSynced: true
        };
      }
      return l;
    });
    return { cycles, logs: nextLogs };
  }

  if (item.type === 'UPDATE_CYCLE' || item.type === 'CREATE_CYCLE') {
    const serverCycle = serverResult?.cycle || serverResult;
    const targetId = item.payload?.id || item.id;
    if (!isValidCycleResponse(serverCycle, targetId)) {
      return currentState;
    }
    const exists = cycles.some(c => c.id === targetId);

    let nextCycles: Cycle[];
    if (exists) {
      nextCycles = cycles.map(c => {
        if (c.id === targetId) {
          return {
            ...c,
            ...serverCycle,
            isSynced: true
          };
        }
        return c;
      });
    } else {
      nextCycles = [...cycles, { ...serverCycle, isSynced: true }];
    }
    return { cycles: nextCycles, logs };
  }

  if (item.type === 'DELETE_CYCLE') {
    const cycleId = typeof item.payload === 'string' ? item.payload : item.payload?.id;
    if (cycleId) {
      return {
        cycles: cycles.filter(c => c.id !== cycleId),
        logs: logs.filter(l => l.cycleId !== cycleId)
      };
    }
  }

  return currentState;
}
