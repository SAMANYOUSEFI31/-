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
import { persistQueueToIndexedDb, clearIndexedDbQueue } from './queueIdb';

import {
  OFFLINE_QUARANTINE_PREFIX,
  LEGACY_AMBIGUOUS_QUARANTINE_KEY,
  LEGACY_OFFLINE_QUARANTINE_KEY,
  OFFLINE_QUARANTINE_KEY,
  MAX_SANITIZATION_DEPTH,
  runtimeInFlightOperations,
  getInFlightKey,
  isQueueItemInFlight,
} from './replayLock';
/**
 * Generates an account-scoped storage key for quarantined queue items.
 * Guarantees sensitive payloads from different users are never intermingled.
 */
export function getScopedQuarantineKey(ownerId?: string | null): string {
  const norm = normalizeQueueOwner(ownerId);
  return norm === GUEST_QUEUE_OWNER
    ? `${OFFLINE_QUARANTINE_PREFIX}guest`
    : `${OFFLINE_QUARANTINE_PREFIX}user_${norm}`;
}

export interface EnqueueMutationInput {
  type: OfflineMutationType;
  payload: any;
  dedupKey?: string;
  expectedRevision?: number;
}

/**
 * Builds a deterministic deduplication and compaction key for a mutation.
 */
export function buildDedupKey(ownerId: string, mutation: EnqueueMutationInput): string {
  if (mutation.dedupKey) return mutation.dedupKey;

  switch (mutation.type) {
    case 'UPDATE_LOG': {
      const cycleId = mutation.payload?.cycleId || 'default';
      const date = mutation.payload?.date || 'unknown';
      return `log:${cycleId}:${date}`;
    }
    case 'UPDATE_CYCLE': {
      const id = mutation.payload?.id || 'unknown';
      return `cycle:update:${id}`;
    }
    case 'CREATE_CYCLE': {
      const id = mutation.payload?.id || 'unknown';
      return `cycle:create:${id}`;
    }
    case 'DELETE_CYCLE': {
      const id = typeof mutation.payload === 'string' ? mutation.payload : mutation.payload?.id || 'unknown';
      return `cycle:delete:${id}`;
    }
    case 'CREATE_REVIEW': {
      const id = mutation.payload?.id || 'unknown';
      const scope = mutation.payload?.scope || 'weekly';
      const periodStart = mutation.payload?.periodStart || '';
      const periodEnd = mutation.payload?.periodEnd || '';
      return `review:create:${scope}:${periodStart}:${periodEnd}:${id}`;
    }
    case 'CREATE_GOAL': {
      const id = mutation.payload?.id || 'unknown';
      return `goal:create:${id}`;
    }
    case 'UPDATE_GOAL': {
      const id = mutation.payload?.id || 'unknown';
      return `goal:update:${id}`;
    }
    case 'ARCHIVE_GOAL': {
      const id = typeof mutation.payload === 'string' ? mutation.payload : mutation.payload?.id || 'unknown';
      return `goal:archive:${id}`;
    }
    case 'CREATE_GOAL_HABIT': {
      const id = mutation.payload?.id || 'unknown';
      const goalId = mutation.payload?.goalId || 'unknown';
      return `goal-habit:create:${goalId}:${id}`;
    }
    case 'UPDATE_GOAL_HABIT': {
      const id = mutation.payload?.id || 'unknown';
      return `goal-habit:update:${id}`;
    }
    case 'UPSERT_GOAL_CHECKIN':
    case 'DELETE_GOAL_CHECKIN': {
      const habitId = mutation.payload?.goalHabitId || 'unknown';
      const date = mutation.payload?.date || 'unknown';
      return `goal-checkin:${habitId}:${date}`;
    }
    case 'LINK_GOAL_HABIT':
    case 'UNLINK_GOAL_HABIT': {
      const goalId = mutation.payload?.goalId || 'unknown';
      const habitId = mutation.payload?.goalHabitId || 'unknown';
      return `goal-habit-link:${goalId}:${habitId}`;
    }
    case 'LINK_GOAL_PILLAR':
    case 'UNLINK_GOAL_PILLAR': {
      const goalId = mutation.payload?.goalId || 'unknown';
      const pillarKey = mutation.payload?.pillarKey || 'unknown';
      return `goal-pillar-link:${goalId}:${pillarKey}`;
    }
    case 'UPDATE_PROFILE': {
      return `profile:${ownerId}`;
    }
    case 'UPDATE_SETTINGS': {
      return `settings:${ownerId}`;
    }
    default: {
      return `${mutation.type}:${JSON.stringify(mutation.payload)}`;
    }
  }
}

const CONFLICT_ENTITY_TYPES = [
  'CYCLE',
  'DAILY_LOG',
  'GOAL',
  'GOAL_HABIT',
  'GOAL_CHECKIN',
  'USER_PROFILE',
] as const;

export type ConflictEntityType = (typeof CONFLICT_ENTITY_TYPES)[number];

/**
 * Maps a trusted local mutation type to the conflict entity recorded for 409/428.
 * Untrusted HTTP bodies must not override this mapping.
 */
export function conflictEntityTypeForMutation(
  mutationType: string | undefined | null,
  fallback: string = 'CYCLE'
): ConflictEntityType {
  const raw = String(mutationType || fallback || '').toUpperCase().trim();
  if (raw === 'UPDATE_LOG' || raw.includes('DAILY_LOG') || raw === 'DAILYLOG' || raw.includes('LOG')) {
    return 'DAILY_LOG';
  }
  if (raw.includes('CHECKIN')) return 'GOAL_CHECKIN';
  if (raw.includes('GOAL_HABIT') || raw.includes('HABIT')) return 'GOAL_HABIT';
  if (raw.includes('GOAL')) return 'GOAL';
  if (raw.includes('PROFILE')) return 'USER_PROFILE';
  if (raw.includes('CYCLE')) return 'CYCLE';
  const fallbackRaw = String(fallback || '').toUpperCase().trim();
  if ((CONFLICT_ENTITY_TYPES as readonly string[]).includes(fallbackRaw)) {
    return fallbackRaw as ConflictEntityType;
  }
  return 'CYCLE';
}

/**
 * Collects every descendant queue item whose parentOperationId chain leads to rootId.
 */
export function collectDependentQueueItems(
  queue: OfflineQueueItem[],
  rootId: string
): OfflineQueueItem[] {
  if (!rootId) return [];
  const collected: OfflineQueueItem[] = [];
  const seen = new Set<string>([rootId]);
  const walk = (parentId: string) => {
    for (const item of queue) {
      if (item.parentOperationId === parentId && !seen.has(item.id)) {
        seen.add(item.id);
        collected.push(item);
        walk(item.id);
      }
    }
  };
  walk(rootId);
  return collected;
}

/**
 * Quarantines a permanently failed item and every recursive parentOperationId descendant.
 * Used only for permanent 400/403/404-class failures, never for 409/428 or retryable errors.
 */
export function quarantineItemAndDependents(
  ownerId: string | null | undefined,
  item: OfflineQueueItem,
  classification: ReplayFailureClassification,
  reason: string
): string[] {
  const normOwner = normalizeQueueOwner(ownerId);
  const dependents = collectDependentQueueItems(getOfflineQueue(normOwner), item.id);
  const quarantined = [
    { ...item, classification },
    ...dependents.map((dep) => ({ ...dep, classification })),
  ];
  quarantineQueueItems(quarantined, reason, normOwner);
  const ids = quarantined.map((q) => q.id);
  removeReplayedQueueItems(normOwner, ids);
  return ids;
}

function mergeDefinedPatchPayload(base: any, patch: any): any {
  const merged: Record<string, unknown> = {
    ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}),
  };
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return merged;
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      merged[key] = value;
    }
  }
  return merged;
}

/**
 * The revision the server last confirmed, for a goal, habit or tick edited again before its first
 * edit was sent. Each unsent edit raises the local copy's revision by a guess, so the later number
 * is one the server never had, and the merged edit would be refused (409) and lost.
 */
function serverRevisionBehind(pending: OfflineQueueItem, latest: number | undefined): number | undefined {
  return pending.expectedRevision ?? pending.payload?.expectedRevision ?? latest;
}

function cycleIdFromMutation(mutation: EnqueueMutationInput): string | undefined {
  if (mutation.type === 'UPDATE_CYCLE' || mutation.type === 'DELETE_CYCLE') {
    return typeof mutation.payload === 'string' ? mutation.payload : mutation.payload?.id;
  }
  if (mutation.type === 'UPDATE_LOG') {
    return mutation.payload?.cycleId;
  }
  return undefined;
}

function hasPendingCycleDelete(queue: OfflineQueueItem[], cycleId: string | undefined): boolean {
  if (!cycleId) return false;
  return queue.some(
    (item) =>
      item.type === 'DELETE_CYCLE' &&
      (typeof item.payload === 'string' ? item.payload : item.payload?.id) === cycleId
  );
}

/**
 * Reads the raw owner queue without sanitizing mismatched owners.
 * Durable write-ahead must inspect storage as verifyDurableQueueItemPersistence does.
 */
function readRawOwnerQueue(ownerId: string): any[] {
  const raw = safeGetLocalStorage(getScopedOfflineQueueKey(ownerId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Loads the account-scoped offline queue for a specific owner.
 * Strictly verifies embedded item owner matches expected owner, quarantining any mismatched items.
 */
export function getOfflineQueue(ownerId?: string | null): OfflineQueueItem[] {
  const expectedOwner = normalizeQueueOwner(ownerId);
  const key = getScopedOfflineQueueKey(expectedOwner);
  const raw = safeGetLocalStorage(key);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.warn(`[Offline Queue] Corrupted non-array queue data for owner ${expectedOwner}`);
      return [];
    }

    const validItems: OfflineQueueItem[] = [];
    const mismatchedItems: OfflineQueueItem[] = [];
    let hadStaleInFlight = false;

    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.type === 'string' &&
        item.payload !== undefined
      ) {
        const itemOwner = normalizeQueueOwner(item.ownerId);
        if (itemOwner === expectedOwner) {
          const isCurrentlyInFlight = runtimeInFlightOperations.has(getInFlightKey(expectedOwner, item.id));
          if (item.inFlight && !isCurrentlyInFlight) {
            hadStaleInFlight = true;
          }
          validItems.push({
            ...item,
            ownerId: expectedOwner,
            timestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
            inFlight: isCurrentlyInFlight
          });
        } else {
          mismatchedItems.push(item);
        }
      }
    }

    // Quarantine any embedded owner mismatches found inside this scoped key and clean partition
    if (mismatchedItems.length > 0) {
      quarantineQueueItems(mismatchedItems, `Embedded owner mismatch in ${key} (expected ${expectedOwner})`);
      saveOfflineQueue(expectedOwner, validItems);
    } else if (hadStaleInFlight) {
      saveOfflineQueue(expectedOwner, validItems);
    }

    return validItems;
  } catch (err) {
    console.warn(`[Offline Queue] Failed to parse offline queue JSON for owner ${expectedOwner}:`, err);
    return [];
  }
}

/**
 * Persists an account-scoped offline queue to storage.
 */
export function saveOfflineQueue(ownerId: string | null | undefined, queue: OfflineQueueItem[]): boolean {
  const normOwner = normalizeQueueOwner(ownerId);
  const key = getScopedOfflineQueueKey(normOwner);

  const cleanItems = queue.filter(item => {
    return (
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      normalizeQueueOwner(item.ownerId) === normOwner
    );
  }).map(item => ({
    ...item,
    inFlight: false
  }));

  let ok = false;
  if (cleanItems.length === 0) {
    ok = safeRemoveLocalStorage(key);
  } else {
    try {
      const serialized = JSON.stringify(cleanItems);
      ok = safeSetLocalStorage(key, serialized);
    } catch {
      ok = false;
    }
  }
  // Dual-write: IndexedDB is the durable target; localStorage stays until counts match.
  void persistQueueToIndexedDb(normOwner, cleanItems);
  return ok;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Each compacted day write was valid on the device day it was made (ADR-038 م۲), so the
 * merged item keeps the earliest one; a later note edit must not close the window on an
 * earlier queued tick.
 */
function earliestClientLogicalToday(a: unknown, b: unknown): string | undefined {
  const valid = [a, b].filter((v): v is string => typeof v === 'string' && YMD_RE.test(v));
  if (valid.length === 0) return undefined;
  return valid.reduce((min, v) => (v < min ? v : min));
}

/**
 * Appends or compacts an offline mutation in the owner's scoped queue.
 */
export function enqueueOfflineMutation(
  ownerId: string | null | undefined, 
  mutation: EnqueueMutationInput
): OfflineQueueItem {
  const normOwner = normalizeQueueOwner(ownerId);
  const currentQueue = getOfflineQueue(normOwner);
  const dedupKey = buildDedupKey(normOwner, mutation);
  const expectedRev = mutation.expectedRevision ?? (typeof mutation.payload === 'object' ? (mutation.payload?.expectedRevision ?? mutation.payload?.revision) : undefined);

  const newItemId = `queue_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  let initialPayload = mutation.payload;
  if (
    (
      mutation.type === 'UPDATE_LOG' ||
      mutation.type === 'CREATE_CYCLE' ||
      mutation.type === 'UPDATE_CYCLE' ||
      mutation.type === 'CREATE_GOAL' ||
      mutation.type === 'UPDATE_GOAL' ||
      mutation.type === 'ARCHIVE_GOAL' ||
      mutation.type === 'CREATE_GOAL_HABIT' ||
      mutation.type === 'UPDATE_GOAL_HABIT' ||
      mutation.type === 'UPSERT_GOAL_CHECKIN' ||
      mutation.type === 'DELETE_GOAL_CHECKIN' ||
      mutation.type === 'LINK_GOAL_HABIT' ||
      mutation.type === 'UNLINK_GOAL_HABIT' ||
      mutation.type === 'LINK_GOAL_PILLAR' ||
      mutation.type === 'UNLINK_GOAL_PILLAR' ||
      mutation.type === 'CREATE_REVIEW'
    ) &&
    initialPayload &&
    typeof initialPayload === 'object'
  ) {
    initialPayload = {
      ...initialPayload,
      clientOperationId: initialPayload.clientOperationId || newItemId
    };
  }

  const newItem: OfflineQueueItem = {
    id: newItemId,
    ownerId: normOwner,
    type: mutation.type,
    payload: initialPayload,
    timestamp: Date.now(),
    retryCount: 0,
    dedupKey,
    inFlight: false,
    ...(typeof expectedRev === 'number' && Number.isInteger(expectedRev) && expectedRev > 0 ? { expectedRevision: expectedRev } : {})
  };

  // Compaction & Dependency Ordering Rules:

  // Rule 2b: If cycle is already pending deletion, drop subsequent updates to prevent revived ghost mutations.
  // Must run before Rule 1 / Rule 2 so a later PATCH cannot compact into a surviving pre-delete item.
  if (mutation.type === 'UPDATE_CYCLE' || mutation.type === 'UPDATE_LOG') {
    const targetCycleId = cycleIdFromMutation(mutation);
    if (hasPendingCycleDelete(currentQueue, targetCycleId)) {
      return newItem;
    }
  }

  // Rule 1: UPDATE_LOG compaction (keep latest log payload for same cycle/date, but NEVER overwrite in-flight requests)
  if (mutation.type === 'UPDATE_LOG') {
    // Find the latest non-in-flight queue item for this dedupKey
    let existingIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'UPDATE_LOG' &&
        item.dedupKey === dedupKey &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      const existingItem = currentQueue[existingIdx];
      const mergedRev = expectedRev ?? existingItem.expectedRevision;
      const keptClaim = earliestClientLogicalToday(
        existingItem.payload?.clientLogicalToday,
        mutation.payload?.clientLogicalToday
      );
      const updatedItem: OfflineQueueItem = {
        ...existingItem,
        payload: {
          ...mutation.payload,
          ...(keptClaim ? { clientLogicalToday: keptClaim } : {}),
          clientOperationId: existingItem.id
        },
        timestamp: Date.now(),
        retryCount: 0,
        inFlight: false,
        ...(typeof mergedRev === 'number' && Number.isInteger(mergedRev) && mergedRev > 0 ? { expectedRevision: mergedRev } : {})
      };
      currentQueue[existingIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
  }

  // Rule 1b: CREATE_CYCLE compaction (prevent duplicate CREATE_CYCLE items for same cycle, protect in-flight requests)
  if (mutation.type === 'CREATE_CYCLE') {
    const cycleId = mutation.payload?.id;
    let existingIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'CREATE_CYCLE' &&
        (item.dedupKey === dedupKey || (cycleId && item.payload?.id === cycleId)) &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      const updatedItem: OfflineQueueItem = {
        ...currentQueue[existingIdx],
        payload: {
          ...currentQueue[existingIdx].payload,
          ...mutation.payload
        },
        timestamp: Date.now(),
        retryCount: 0,
        inFlight: false
      };
      currentQueue[existingIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
  }

  // Rule 1c: CREATE_REVIEW compaction (one pending create per scope+window; protect in-flight)
  if (mutation.type === 'CREATE_REVIEW') {
    const scope = mutation.payload?.scope;
    const periodStart = mutation.payload?.periodStart;
    const periodEnd = mutation.payload?.periodEnd;
    const cycleId = mutation.payload?.cycleId;
    let existingIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'CREATE_REVIEW' &&
        (item.dedupKey === dedupKey ||
          (item.payload?.scope === scope &&
            item.payload?.periodStart === periodStart &&
            item.payload?.periodEnd === periodEnd &&
            item.payload?.cycleId === cycleId)) &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      const updatedItem: OfflineQueueItem = {
        ...currentQueue[existingIdx],
        payload: {
          ...currentQueue[existingIdx].payload,
          ...mutation.payload,
        },
        timestamp: Date.now(),
        retryCount: 0,
        inFlight: false,
      };
      currentQueue[existingIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
  }

  // Rule 2: UPDATE_CYCLE (preserve dependency ordering after CREATE_CYCLE, compact repeated updates, protect in-flight requests)
  if (mutation.type === 'UPDATE_CYCLE') {
    let existingUpdateIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'UPDATE_CYCLE' &&
        item.dedupKey === dedupKey &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        existingUpdateIdx = i;
        break;
      }
    }
    if (existingUpdateIdx >= 0) {
      const existingItem = currentQueue[existingUpdateIdx];
      const mergedRev = expectedRev ?? existingItem.expectedRevision;
      const updatedItem: OfflineQueueItem = {
        ...existingItem,
        payload: {
          ...mutation.payload,
          clientOperationId: existingItem.id
        },
        timestamp: Date.now(),
        retryCount: 0,
        inFlight: false,
        ...(typeof mergedRev === 'number' && Number.isInteger(mergedRev) && mergedRev > 0 ? { expectedRevision: mergedRev } : {})
      };
      currentQueue[existingUpdateIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
  }

  // Rule 3: CREATE_CYCLE followed by DELETE_CYCLE before sync (in-flight aware)
  if (mutation.type === 'DELETE_CYCLE') {
    const targetCycleId = typeof mutation.payload === 'string' ? mutation.payload : mutation.payload?.id;
    const pendingCreate = currentQueue.find(
      item => item.type === 'CREATE_CYCLE' && item.payload?.id === targetCycleId
    );

    const isCreateInFlight = pendingCreate ? (isQueueItemInFlight(normOwner, pendingCreate.id) || pendingCreate.inFlight) : false;

    if (pendingCreate && !isCreateInFlight) {
      // The cycle was created offline and deleted offline before ever reaching the server (NOT in-flight).
      // Prune the pending CREATE_CYCLE and any pending UPDATE_CYCLE or UPDATE_LOG for this cycle.
      const prunedQueue = currentQueue.filter(item => {
        if (item.type === 'CREATE_CYCLE' && item.payload?.id === targetCycleId) return false;
        if (item.type === 'UPDATE_CYCLE' && item.payload?.id === targetCycleId) return false;
        if (item.type === 'UPDATE_LOG' && item.payload?.cycleId === targetCycleId) return false;
        if (item.type === 'CREATE_REVIEW' && item.payload?.cycleId === targetCycleId) return false;
        return true;
      });
      const persisted = saveOfflineQueue(normOwner, prunedQueue);
      return { ...newItem, persisted };
    }

    // If CREATE_CYCLE is in flight OR if deleting a cycle that may exist on server:
    // Prune any pending non-in-flight offline updates/logs for this cycle, then enqueue DELETE_CYCLE
    const filteredQueue = currentQueue.filter(item => {
      const isItemInFlight = isQueueItemInFlight(normOwner, item.id) || item.inFlight;
      if (isItemInFlight) return true; // Never prune in-flight items!

      if (item.type === 'UPDATE_CYCLE' && item.payload?.id === targetCycleId) return false;
      if (item.type === 'UPDATE_LOG' && item.payload?.cycleId === targetCycleId) return false;
      if (item.type === 'CREATE_REVIEW' && item.payload?.cycleId === targetCycleId) return false;
      if (item.type === 'DELETE_CYCLE' && (
        item.dedupKey === dedupKey ||
        (typeof item.payload === 'string' ? item.payload : item.payload?.id) === targetCycleId
      )) return false;
      return true;
    });

    if (isCreateInFlight && pendingCreate) {
      newItem.parentOperationId = pendingCreate.id;
    }

    filteredQueue.push(newItem);
    const persisted = saveOfflineQueue(normOwner, filteredQueue);
    return { ...newItem, persisted };
  }

  // Rule 4: UPDATE_PROFILE / UPDATE_SETTINGS compaction
  if (mutation.type === 'UPDATE_PROFILE' || mutation.type === 'UPDATE_SETTINGS') {
    const existingIdx = currentQueue.findIndex(
      item =>
        item.type === mutation.type &&
        item.dedupKey === dedupKey &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
    );
    if (existingIdx >= 0) {
      const updatedItem: OfflineQueueItem = {
        ...currentQueue[existingIdx],
        payload: mutation.payload,
        timestamp: Date.now(),
        retryCount: 0
      };
      currentQueue[existingIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
  }

  // Rule 5a: CREATE_GOAL compaction (protect in-flight)
  if (mutation.type === 'CREATE_GOAL') {
    const goalId = mutation.payload?.id;
    let existingIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'CREATE_GOAL' &&
        (item.dedupKey === dedupKey || (goalId && item.payload?.id === goalId)) &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      const updatedItem: OfflineQueueItem = {
        ...currentQueue[existingIdx],
        payload: {
          ...currentQueue[existingIdx].payload,
          ...mutation.payload,
          clientOperationId: currentQueue[existingIdx].id,
        },
        timestamp: Date.now(),
        retryCount: 0,
        inFlight: false,
      };
      currentQueue[existingIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
  }

  // Rule 5b: UPDATE_GOAL compaction + drop if archive pending
  if (mutation.type === 'UPDATE_GOAL') {
    const goalId = mutation.payload?.id;
    const hasPendingArchive = currentQueue.some(
      (item) =>
        item.type === 'ARCHIVE_GOAL' &&
        (typeof item.payload === 'string' ? item.payload : item.payload?.id) === goalId
    );
    if (hasPendingArchive) {
      return newItem;
    }
    let existingIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'UPDATE_GOAL' &&
        item.dedupKey === dedupKey &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      const existingItem = currentQueue[existingIdx];
      const mergedRev = serverRevisionBehind(existingItem, expectedRev);
      const updatedItem: OfflineQueueItem = {
        ...existingItem,
        payload: {
          ...mergeDefinedPatchPayload(existingItem.payload, mutation.payload),
          clientOperationId: existingItem.id,
        },
        timestamp: Date.now(),
        retryCount: 0,
        inFlight: false,
        ...(typeof mergedRev === 'number' && Number.isInteger(mergedRev) && mergedRev > 0
          ? { expectedRevision: mergedRev }
          : {}),
      };
      currentQueue[existingIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
    // Dependency: keep UPDATE after CREATE_GOAL for same id (append order)
    const pendingCreate = currentQueue.find(
      (item) => item.type === 'CREATE_GOAL' && item.payload?.id === goalId
    );
    if (pendingCreate) {
      newItem.parentOperationId = pendingCreate.id;
    }
  }

  // Rule 5c: ARCHIVE_GOAL prunes pending children (habits/checkins/updates) for that goal
  if (mutation.type === 'ARCHIVE_GOAL') {
    const targetGoalId =
      typeof mutation.payload === 'string' ? mutation.payload : mutation.payload?.id;
    const pendingCreate = currentQueue.find(
      (item) => item.type === 'CREATE_GOAL' && item.payload?.id === targetGoalId
    );
    const isCreateInFlight = pendingCreate
      ? isQueueItemInFlight(normOwner, pendingCreate.id) || pendingCreate.inFlight
      : false;

    // M2: a habit another goal links to is shared — never prune it with this goal.
    const habitIdsLinkedElsewhere = new Set<string>();
    for (const item of currentQueue) {
      if (
        item.type === 'LINK_GOAL_HABIT' &&
        item.payload?.goalId !== targetGoalId &&
        item.payload?.goalHabitId
      ) {
        habitIdsLinkedElsewhere.add(item.payload.goalHabitId);
      }
    }
    const habitIdsPending = new Set<string>();
    for (const item of currentQueue) {
      if (
        (item.type === 'CREATE_GOAL_HABIT' || item.type === 'UPDATE_GOAL_HABIT') &&
        item.payload?.goalId === targetGoalId &&
        item.payload?.id &&
        !habitIdsLinkedElsewhere.has(item.payload.id)
      ) {
        habitIdsPending.add(item.payload.id);
      }
    }

    const shouldPrune = (item: OfflineQueueItem): boolean => {
      if (isQueueItemInFlight(normOwner, item.id) || item.inFlight) return false;
      if (item.type === 'CREATE_GOAL' && item.payload?.id === targetGoalId) return true;
      if (item.type === 'UPDATE_GOAL' && item.payload?.id === targetGoalId) return true;
      if (item.type === 'ARCHIVE_GOAL') {
        const id = typeof item.payload === 'string' ? item.payload : item.payload?.id;
        return id === targetGoalId;
      }
      if (
        (item.type === 'CREATE_GOAL_HABIT' || item.type === 'UPDATE_GOAL_HABIT') &&
        item.payload?.goalId === targetGoalId &&
        !habitIdsLinkedElsewhere.has(item.payload?.id)
      ) {
        return true;
      }
      // Links to the archived goal itself are moot only when the goal never reached the server.
      if (
        pendingCreate &&
        !isCreateInFlight &&
        (item.type === 'LINK_GOAL_HABIT' ||
          item.type === 'UNLINK_GOAL_HABIT' ||
          item.type === 'LINK_GOAL_PILLAR' ||
          item.type === 'UNLINK_GOAL_PILLAR') &&
        item.payload?.goalId === targetGoalId
      ) {
        return true;
      }
      if (
        (item.type === 'UPSERT_GOAL_CHECKIN' || item.type === 'DELETE_GOAL_CHECKIN') &&
        (item.payload?.goalId === targetGoalId ||
          habitIdsPending.has(item.payload?.goalHabitId))
      ) {
        return true;
      }
      if (
        item.type === 'CREATE_REVIEW' &&
        item.payload?.scope === 'goal_end' &&
        item.payload?.goalId === targetGoalId
      ) {
        return true;
      }
      return false;
    };

    if (pendingCreate && !isCreateInFlight) {
      // Never reached server: drop create + children; do not enqueue archive.
      const prunedQueue = currentQueue.filter((item) => !shouldPrune(item));
      const persisted = saveOfflineQueue(normOwner, prunedQueue);
      return { ...newItem, persisted };
    }

    const filteredQueue = currentQueue.filter((item) => !shouldPrune(item));
    if (isCreateInFlight && pendingCreate) {
      newItem.parentOperationId = pendingCreate.id;
    }
    filteredQueue.push(newItem);
    const persisted = saveOfflineQueue(normOwner, filteredQueue);
    return { ...newItem, persisted };
  }

  // Rule 5d: CREATE_GOAL_HABIT compaction; depend on CREATE_GOAL
  if (mutation.type === 'CREATE_GOAL_HABIT') {
    const habitId = mutation.payload?.id;
    const goalId = mutation.payload?.goalId;
    const hasPendingArchive = currentQueue.some(
      (item) =>
        item.type === 'ARCHIVE_GOAL' &&
        (typeof item.payload === 'string' ? item.payload : item.payload?.id) === goalId
    );
    if (hasPendingArchive) {
      return newItem;
    }
    let existingIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'CREATE_GOAL_HABIT' &&
        (item.dedupKey === dedupKey || (habitId && item.payload?.id === habitId)) &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      const updatedItem: OfflineQueueItem = {
        ...currentQueue[existingIdx],
        payload: {
          ...currentQueue[existingIdx].payload,
          ...mutation.payload,
          clientOperationId: currentQueue[existingIdx].id,
        },
        timestamp: Date.now(),
        retryCount: 0,
        inFlight: false,
      };
      currentQueue[existingIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
    const pendingGoal = currentQueue.find(
      (item) => item.type === 'CREATE_GOAL' && item.payload?.id === goalId
    );
    if (pendingGoal) {
      newItem.parentOperationId = pendingGoal.id;
    }
  }

  // Rule 5e: UPDATE_GOAL_HABIT compaction
  if (mutation.type === 'UPDATE_GOAL_HABIT') {
    let existingIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'UPDATE_GOAL_HABIT' &&
        item.dedupKey === dedupKey &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      const existingItem = currentQueue[existingIdx];
      const mergedRev = serverRevisionBehind(existingItem, expectedRev);
      const updatedItem: OfflineQueueItem = {
        ...existingItem,
        payload: {
          ...mergeDefinedPatchPayload(existingItem.payload, mutation.payload),
          clientOperationId: existingItem.id,
        },
        timestamp: Date.now(),
        retryCount: 0,
        inFlight: false,
        ...(typeof mergedRev === 'number' && Number.isInteger(mergedRev) && mergedRev > 0
          ? { expectedRevision: mergedRev }
          : {}),
      };
      currentQueue[existingIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
    const pendingCreate = currentQueue.find(
      (item) =>
        item.type === 'CREATE_GOAL_HABIT' && item.payload?.id === mutation.payload?.id
    );
    if (pendingCreate) {
      newItem.parentOperationId = pendingCreate.id;
    }
  }

  // Rule 5f: UPSERT_GOAL_CHECKIN compaction; order after habit (and goal)
  if (mutation.type === 'UPSERT_GOAL_CHECKIN') {
    const habitId = mutation.payload?.goalHabitId;
    // Drop pending non-in-flight DELETE for same day — upsert wins as latest intent.
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'DELETE_GOAL_CHECKIN' &&
        item.dedupKey === dedupKey &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        // The row is still on the server, so the new tick updates it instead of creating one.
        const deletedRev = serverRevisionBehind(item, undefined);
        if (typeof deletedRev === 'number') {
          newItem.expectedRevision = deletedRev;
          newItem.payload = { ...newItem.payload, expectedRevision: deletedRev };
        }
        currentQueue.splice(i, 1);
      }
    }
    let existingIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      const item = currentQueue[i];
      if (
        item.type === 'UPSERT_GOAL_CHECKIN' &&
        item.dedupKey === dedupKey &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      const existingItem = currentQueue[existingIdx];
      const mergedRev = serverRevisionBehind(existingItem, expectedRev);
      const updatedItem: OfflineQueueItem = {
        ...existingItem,
        payload: {
          ...mutation.payload,
          clientOperationId: existingItem.id,
        },
        timestamp: Date.now(),
        retryCount: 0,
        inFlight: false,
        ...(typeof mergedRev === 'number' && Number.isInteger(mergedRev) && mergedRev > 0
          ? { expectedRevision: mergedRev }
          : {}),
      };
      currentQueue[existingIdx] = updatedItem;
      const persisted = saveOfflineQueue(normOwner, currentQueue);
      return { ...updatedItem, persisted };
    }
    const pendingHabit = currentQueue.find(
      (item) => item.type === 'CREATE_GOAL_HABIT' && item.payload?.id === habitId
    );
    if (pendingHabit) {
      newItem.parentOperationId = pendingHabit.id;
    } else if (mutation.payload?.goalId) {
      const pendingGoal = currentQueue.find(
        (item) => item.type === 'CREATE_GOAL' && item.payload?.id === mutation.payload.goalId
      );
      if (pendingGoal) newItem.parentOperationId = pendingGoal.id;
    }
  }

  // Rule 5g: DELETE_GOAL_CHECKIN — undo to unlogged; prune pending upsert or cancel create
  if (mutation.type === 'DELETE_GOAL_CHECKIN') {
    const habitId = mutation.payload?.goalHabitId;
    const pendingUpsert = currentQueue.find(
      (item) =>
        item.type === 'UPSERT_GOAL_CHECKIN' &&
        item.dedupKey === dedupKey &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
    );
    const isUpsertInFlight = currentQueue.some(
      (item) =>
        item.type === 'UPSERT_GOAL_CHECKIN' &&
        item.dedupKey === dedupKey &&
        (isQueueItemInFlight(normOwner, item.id) || item.inFlight)
    );

    if (pendingUpsert && !isUpsertInFlight) {
      const wasCreateOnly = pendingUpsert.expectedRevision === undefined
        && pendingUpsert.payload?.expectedRevision === undefined;
      const pruned = currentQueue.filter((item) => item.id !== pendingUpsert.id);
      // Create never reached server → local undo only; do not enqueue DELETE.
      if (wasCreateOnly) {
        const persisted = saveOfflineQueue(normOwner, pruned);
        return { ...newItem, persisted };
      }
      // Replace update-on-server with DELETE of the *current* server revision
      // (the upsert's expectedRevision), not the post-upsert client guess.
      const deleteRev =
        pendingUpsert.expectedRevision ??
        pendingUpsert.payload?.expectedRevision ??
        expectedRev;
      newItem.payload = {
        ...newItem.payload,
        ...(typeof deleteRev === 'number' ? { expectedRevision: deleteRev } : {}),
      };
      if (typeof deleteRev === 'number') newItem.expectedRevision = deleteRev;
      pruned.push(newItem);
      const persisted = saveOfflineQueue(normOwner, pruned);
      return { ...newItem, persisted };
    }

    // Compact prior DELETE for same key
    const filtered = currentQueue.filter((item) => {
      if (
        item.type === 'DELETE_GOAL_CHECKIN' &&
        item.dedupKey === dedupKey &&
        !isQueueItemInFlight(normOwner, item.id) &&
        !item.inFlight
      ) {
        return false;
      }
      return true;
    });

    if (isUpsertInFlight) {
      const inflight = currentQueue.find(
        (item) =>
          item.type === 'UPSERT_GOAL_CHECKIN' &&
          item.dedupKey === dedupKey &&
          (isQueueItemInFlight(normOwner, item.id) || item.inFlight)
      );
      if (inflight) newItem.parentOperationId = inflight.id;
    } else if (habitId) {
      const pendingHabit = currentQueue.find(
        (item) => item.type === 'CREATE_GOAL_HABIT' && item.payload?.id === habitId
      );
      if (pendingHabit) newItem.parentOperationId = pendingHabit.id;
    }

    filtered.push(newItem);
    const persisted = saveOfflineQueue(normOwner, filtered);
    return { ...newItem, persisted };
  }

  // Rule 5h (M2): link / unlink of one (goal, habit|pillar) pair.
  // Opposite pending ops cancel (Undo before sync) only when no counted day lies between them:
  // link→unlink on the link's first day; unlink→link on/before the unlink day. Otherwise both reach
  // the server, which keeps the counted days or the gap.
  // Same-type repeats compact to the latest. A link waits for a pending goal/habit create.
  if (
    mutation.type === 'LINK_GOAL_HABIT' ||
    mutation.type === 'UNLINK_GOAL_HABIT' ||
    mutation.type === 'LINK_GOAL_PILLAR' ||
    mutation.type === 'UNLINK_GOAL_PILLAR'
  ) {
    const isLink = mutation.type === 'LINK_GOAL_HABIT' || mutation.type === 'LINK_GOAL_PILLAR';
    let lastIdx = -1;
    for (let i = currentQueue.length - 1; i >= 0; i--) {
      if (currentQueue[i].dedupKey === dedupKey) {
        lastIdx = i;
        break;
      }
    }
    const last = lastIdx >= 0 ? currentQueue[lastIdx] : null;
    const lastIsFree = last && !isQueueItemInFlight(normOwner, last.id) && !last.inFlight;
    if (last && lastIsFree) {
      const lastIsLink = last.type === 'LINK_GOAL_HABIT' || last.type === 'LINK_GOAL_PILLAR';
      const cancels =
        lastIsLink !== isLink &&
        (lastIsLink
          ? String(mutation.payload?.unlinkedOn || '') <= String(last.payload?.countFrom || '')
          : String(mutation.payload?.countFrom || '') <= String(last.payload?.unlinkedOn || ''));
      if (cancels) {
        const pruned = currentQueue.filter((item) => item.id !== last.id);
        const persisted = saveOfflineQueue(normOwner, pruned);
        return { ...newItem, persisted };
      }
      if (lastIsLink === isLink) {
        const pruned = currentQueue.filter((item) => item.id !== last.id);
        pruned.push(newItem);
        const persisted = saveOfflineQueue(normOwner, pruned);
        return { ...newItem, persisted };
      }
    }
    const goalId = mutation.payload?.goalId;
    const habitId = mutation.payload?.goalHabitId;
    const parent =
      [...currentQueue].reverse().find(
        (item) => item.type === 'CREATE_GOAL_HABIT' && habitId && item.payload?.id === habitId
      ) ||
      [...currentQueue].reverse().find(
        (item) => item.type === 'CREATE_GOAL' && goalId && item.payload?.id === goalId
      ) ||
      (last && !lastIsFree ? last : undefined);
    if (parent) newItem.parentOperationId = parent.id;
    currentQueue.push(newItem);
    const persisted = saveOfflineQueue(normOwner, currentQueue);
    return { ...newItem, persisted };
  }

  // Default: Append new item
  currentQueue.push(newItem);
  const persisted = saveOfflineQueue(normOwner, currentQueue);
  return { ...newItem, persisted };
}

export type DurableFailureReason =
  | 'STORAGE_WRITE_FAILED'
  | 'STORAGE_READBACK_NULL'
  | 'STORAGE_READBACK_CORRUPT'
  | 'ITEM_NOT_FOUND_IN_STORAGE'
  | 'OWNER_MISMATCH'
  | 'OPERATION_ID_MISMATCH'
  | 'MUTATION_TYPE_MISMATCH'
  | 'PAYLOAD_MISMATCH'
  | 'STORAGE_EXCEPTION';

export interface DurablePersistenceSuccess {
  success: true;
  queueItem: OfflineQueueItem;
}

export interface DurablePersistenceFailure {
  success: false;
  reason: DurableFailureReason;
  errorMsg: string;
  candidateItem?: OfflineQueueItem;
}

export type DurableEnqueueResult = DurablePersistenceSuccess | DurablePersistenceFailure;

/**
 * Authoritatively verifies that a specific queue item was durably persisted
 * to the owner-scoped storage and matches all identity and payload contracts.
 */
export function verifyDurableQueueItemPersistence(
  ownerId: string | null | undefined,
  expectedItemId: string,
  expectedMutation: EnqueueMutationInput
): DurableEnqueueResult {
  try {
    const normOwner = normalizeQueueOwner(ownerId);
    const key = getScopedOfflineQueueKey(normOwner);

    // 1. Authoritative read-back from storage
    const raw = safeGetLocalStorage(key);
    if (raw === null || raw === undefined) {
      return {
        success: false,
        reason: 'STORAGE_READBACK_NULL',
        errorMsg: 'Storage read-back returned null or empty'
      };
    }

    let parsed: any[];
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        success: false,
        reason: 'STORAGE_READBACK_CORRUPT',
        errorMsg: 'Failed to parse storage JSON'
      };
    }

    if (!Array.isArray(parsed)) {
      return {
        success: false,
        reason: 'STORAGE_READBACK_CORRUPT',
        errorMsg: 'Parsed storage data is not an array'
      };
    }

    // 2. Locate exact queue item by expectedItemId
    const found = parsed.find((item: any) => item && item.id === expectedItemId);
    if (!found) {
      return {
        success: false,
        reason: 'ITEM_NOT_FOUND_IN_STORAGE',
        errorMsg: `Queue item ${expectedItemId} not found in storage read-back`
      };
    }

    // 3. Verify owner
    const readOwner = normalizeQueueOwner(found.ownerId);
    if (readOwner !== normOwner || found.ownerId !== normOwner) {
      return {
        success: false,
        reason: 'OWNER_MISMATCH',
        errorMsg: `Owner mismatch in read-back item: expected ${normOwner}, found ${found.ownerId}`
      };
    }

    // 4. Verify exact operation ID
    if (found.id !== expectedItemId) {
      return {
        success: false,
        reason: 'OPERATION_ID_MISMATCH',
        errorMsg: `Item ID mismatch: expected ${expectedItemId}, found ${found.id}`
      };
    }
    if (found.payload?.clientOperationId && found.payload.clientOperationId !== expectedItemId) {
      return {
        success: false,
        reason: 'OPERATION_ID_MISMATCH',
        errorMsg: `clientOperationId mismatch: expected ${expectedItemId}, found ${found.payload.clientOperationId}`
      };
    }

    // 5. Verify mutation type
    if (found.type !== expectedMutation.type) {
      return {
        success: false,
        reason: 'MUTATION_TYPE_MISMATCH',
        errorMsg: `Mutation type mismatch: expected ${expectedMutation.type}, found ${found.type}`
      };
    }

    // 6. Verify payload represents intended operation
    if (!found.payload || (typeof found.payload !== 'object' && typeof found.payload !== 'string')) {
      return {
        success: false,
        reason: 'PAYLOAD_MISMATCH',
        errorMsg: 'Read-back payload is missing or invalid'
      };
    }

    if (expectedMutation.type === 'UPDATE_LOG') {
      const expectedDate = expectedMutation.payload?.date;
      if (expectedDate && found.payload.date !== expectedDate) {
        return {
          success: false,
          reason: 'PAYLOAD_MISMATCH',
          errorMsg: `Payload date mismatch: expected ${expectedDate}, found ${found.payload.date}`
        };
      }

      const expectedCycleId = expectedMutation.payload?.cycleId;
      if (expectedCycleId && found.payload.cycleId !== expectedCycleId) {
        return {
          success: false,
          reason: 'PAYLOAD_MISMATCH',
          errorMsg: `Payload cycleId mismatch: expected ${expectedCycleId}, found ${found.payload.cycleId}`
        };
      }
    } else if (
      expectedMutation.type === 'CREATE_CYCLE' ||
      expectedMutation.type === 'UPDATE_CYCLE' ||
      expectedMutation.type === 'DELETE_CYCLE'
    ) {
      const expectedCycleId = typeof expectedMutation.payload === 'string'
        ? expectedMutation.payload
        : expectedMutation.payload?.id;
      const foundCycleId = typeof found.payload === 'string'
        ? found.payload
        : found.payload?.id;
      if (expectedCycleId && foundCycleId !== expectedCycleId) {
        return {
          success: false,
          reason: 'PAYLOAD_MISMATCH',
          errorMsg: `Payload cycleId mismatch: expected ${expectedCycleId}, found ${foundCycleId}`
        };
      }
    }

    return {
      success: true,
      queueItem: found as OfflineQueueItem
    };
  } catch (err: any) {
    return {
      success: false,
      reason: 'STORAGE_EXCEPTION',
      errorMsg: 'Exception encountered during storage read-back verification'
    };
  }
}

/**
 * Durably enqueues a DailyLog mutation to the owner-scoped offline queue
 * and verifies that it was written to storage and matches all identity and payload contracts.
 */
export function enqueueDurableDailyLogWriteAhead(
  ownerId: string | null | undefined,
  mutation: EnqueueMutationInput
): DurableEnqueueResult {
  try {
    const normOwner = normalizeQueueOwner(ownerId);
    if (mutation.type !== 'UPDATE_LOG') {
      return {
        success: false,
        reason: 'MUTATION_TYPE_MISMATCH',
        errorMsg: 'Expected UPDATE_LOG mutation type for DailyLog write-ahead durability'
      };
    }

    const candidateItem = enqueueOfflineMutation(normOwner, mutation);
    if (!candidateItem || !candidateItem.id) {
      return {
        success: false,
        reason: 'STORAGE_WRITE_FAILED',
        errorMsg: 'Failed to create queue item candidate'
      };
    }

    if (candidateItem.persisted === false) {
      return {
        success: false,
        reason: 'STORAGE_WRITE_FAILED',
        errorMsg: 'Storage write failed during enqueue',
        candidateItem
      };
    }

    // Rule 2b intentional drop: a pending DELETE_CYCLE means this UPDATE_LOG must not revive.
    const rawLogQueue = readRawOwnerQueue(normOwner);
    if (hasPendingCycleDelete(rawLogQueue, mutation.payload?.cycleId)) {
      const stillQueued = rawLogQueue.some((item) => item && item.id === candidateItem.id);
      if (!stillQueued) {
        return {
          success: true,
          queueItem: candidateItem
        };
      }
    }

    // Authoritative read-back verification
    const verified = verifyDurableQueueItemPersistence(normOwner, candidateItem.id, mutation);
    if (verified.success === false) {
      return {
        success: false,
        reason: verified.reason,
        errorMsg: verified.errorMsg,
        candidateItem
      };
    }

    return {
      success: true,
      queueItem: verified.queueItem
    };
  } catch (err: any) {
    return {
      success: false,
      reason: 'STORAGE_EXCEPTION',
      errorMsg: err?.message || 'Storage exception during write-ahead enqueue'
    };
  }
}

/**
 * Durably enqueues a Cycle mutation (CREATE_CYCLE, UPDATE_CYCLE, DELETE_CYCLE) to the owner-scoped offline queue
 * and verifies that it was written to storage and matches all identity and payload contracts.
 */
export function enqueueDurableCycleWriteAhead(
  ownerId: string | null | undefined,
  mutation: EnqueueMutationInput
): DurableEnqueueResult {
  try {
    const normOwner = normalizeQueueOwner(ownerId);
    if (mutation.type !== 'CREATE_CYCLE' && mutation.type !== 'UPDATE_CYCLE' && mutation.type !== 'DELETE_CYCLE') {
      return {
        success: false,
        reason: 'MUTATION_TYPE_MISMATCH',
        errorMsg: 'Expected Cycle mutation type (CREATE_CYCLE, UPDATE_CYCLE, or DELETE_CYCLE) for write-ahead durability'
      };
    }

    const candidateItem = enqueueOfflineMutation(normOwner, mutation);
    if (!candidateItem || !candidateItem.id) {
      return {
        success: false,
        reason: 'STORAGE_WRITE_FAILED',
        errorMsg: 'Failed to create queue item candidate'
      };
    }

    if (candidateItem.persisted === false) {
      return {
        success: false,
        reason: 'STORAGE_WRITE_FAILED',
        errorMsg: 'Storage write failed during enqueue',
        candidateItem
      };
    }

    // Special Case: Rule 3 (CREATE followed by DELETE before sync)
    // If an offline-created cycle was deleted offline, the queue was pruned and the item is not meant to be in storage
    if (mutation.type === 'DELETE_CYCLE') {
      const targetCycleId = typeof mutation.payload === 'string' ? mutation.payload : mutation.payload?.id;
      const currentQueue = getOfflineQueue(normOwner);
      const isPruned = !currentQueue.some(item => 
        (item.type === 'CREATE_CYCLE' || item.type === 'DELETE_CYCLE' || item.type === 'UPDATE_CYCLE') &&
        (item.payload?.id === targetCycleId || item.payload === targetCycleId)
      );
      if (isPruned) {
        return {
          success: true,
          queueItem: candidateItem
        };
      }
    }

    // Rule 2b intentional drop: UPDATE_CYCLE after a pending DELETE_CYCLE is not persisted.
    if (mutation.type === 'UPDATE_CYCLE') {
      const targetCycleId = typeof mutation.payload === 'string' ? mutation.payload : mutation.payload?.id;
      const rawCycleQueue = readRawOwnerQueue(normOwner);
      if (hasPendingCycleDelete(rawCycleQueue, targetCycleId)) {
        const stillQueued = rawCycleQueue.some((item) => item && item.id === candidateItem.id);
        if (!stillQueued) {
          return {
            success: true,
            queueItem: candidateItem
          };
        }
      }
    }

    // Authoritative read-back verification
    const verified = verifyDurableQueueItemPersistence(normOwner, candidateItem.id, mutation);
    if (verified.success === false) {
      return {
        success: false,
        reason: verified.reason,
        errorMsg: verified.errorMsg,
        candidateItem
      };
    }

    return {
      success: true,
      queueItem: verified.queueItem
    };
  } catch (err: any) {
    return {
      success: false,
      reason: 'STORAGE_EXCEPTION',
      errorMsg: err?.message || 'Storage exception during cycle write-ahead enqueue'
    };
  }
}

/**
 * Removes successfully replayed items from a specific owner's offline queue.
 */
export function removeReplayedQueueItems(
  ownerId: string | null | undefined, 
  itemIds: string[]
): void {
  if (!itemIds || itemIds.length === 0) return;
  const normOwner = normalizeQueueOwner(ownerId);
  const currentQueue = getOfflineQueue(normOwner);
  const idSet = new Set(itemIds);
  const remainingQueue = currentQueue.filter(item => !idSet.has(item.id));
  for (const id of itemIds) {
    runtimeInFlightOperations.delete(getInFlightKey(normOwner, id));
  }
  saveOfflineQueue(normOwner, remainingQueue);
}

/**
 * Redacts sensitive credentials (tokens, passwords, OTPs, auth headers) from error messages
 * and limits string length to prevent storage exhaustion in audit ledgers.
 */
export function sanitizeErrorMessage(msg: string): string {
  if (!msg || typeof msg !== 'string') return '';
  const clamped = msg.slice(0, 500);
  return clamped
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(token|password|authtoken|secret|otp|authorization)\s*[:=]\s*([^\s&,;]+)/gi, '$1=[REDACTED]')
    .replace(/"(token|password|authtoken|secret|otp|authorization)":\s*"[^"]+"/gi, '"$1":"[REDACTED]"');
}

/**
 * Records retry count increment, last error, classification, and optional exponential backoff on a failed queue item.
 */
export function recordQueueItemFailure(
  ownerId: string | null | undefined,
  itemId: string,
  errorMsg: string,
  backoffMs = 0,
  classification?: ReplayFailureClassification
): void {
  const normOwner = normalizeQueueOwner(ownerId);
  runtimeInFlightOperations.delete(getInFlightKey(normOwner, itemId));
  const currentQueue = getOfflineQueue(normOwner);
  const idx = currentQueue.findIndex(item => item.id === itemId);
  if (idx >= 0) {
    const nextRetryCount = (currentQueue[idx].retryCount || 0) + 1;
    currentQueue[idx] = {
      ...currentQueue[idx],
      retryCount: nextRetryCount,
      lastError: sanitizeErrorMessage(errorMsg),
      classification: classification || currentQueue[idx].classification,
      nextRetryAt: backoffMs > 0 ? Date.now() + backoffMs : undefined,
      inFlight: false
    };
    saveOfflineQueue(normOwner, currentQueue);
  }
}

/**
 * Sets or clears the in-flight status of a queue item.
 * While an item is in-flight, new mutations for the same dedupKey will not overwrite its payload
 * or change its stable clientOperationId.
 */
export function markQueueItemInFlight(
  ownerId: string | null | undefined,
  itemId: string,
  inFlight: boolean
): void {
  const normOwner = normalizeQueueOwner(ownerId);
  if (!normOwner) return;
  const key = getInFlightKey(normOwner, itemId);
  if (inFlight) {
    runtimeInFlightOperations.add(key);
  } else {
    runtimeInFlightOperations.delete(key);
  }
}

/**
 * Clears only a specific owner's offline queue partition and active in-flight tracking.
 */
export function clearOfflineQueue(ownerId?: string | null): void {
  const normOwner = normalizeQueueOwner(ownerId);
  const key = getScopedOfflineQueueKey(normOwner);
  safeRemoveLocalStorage(key);
  void clearIndexedDbQueue(normOwner);
  for (const flightKey of runtimeInFlightOperations) {
    if (flightKey.startsWith(`${normOwner}:`)) {
      runtimeInFlightOperations.delete(flightKey);
    }
  }
}

/**
 * Normalizes any stale in-flight items for an owner to inFlight: false,
 * preserving original identity, payload, revision, and retry metadata.
 */
export function recoverStaleInFlightQueueItems(ownerId?: string | null): OfflineQueueItem[] {
  const normOwner = normalizeQueueOwner(ownerId);
  for (const flightKey of runtimeInFlightOperations) {
    if (flightKey.startsWith(`${normOwner}:`)) {
      runtimeInFlightOperations.delete(flightKey);
    }
  }
  const queue = getOfflineQueue(normOwner);
  saveOfflineQueue(normOwner, queue);
  return queue;
}

const SENSITIVE_KEYS = new Set([
  'token', 'authtoken', 'password', 'otp', 'code', 'authorization',
  'cookie', 'secret', 'hash', 'bearer', 'refreshtoken', 'accesstoken', 'authheader'
]);

/**
 * Redacts sensitive credentials (tokens, passwords, OTPs, auth headers) from payloads
 * before storing them in quarantine records. Never returns unexamined original structures past recursion limits.
 */
export function sanitizePayloadCredentials(val: any, depth = 0, seen = new WeakSet()): any {
  if (val === null || val === undefined) return val;
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return val;
  if (depth > MAX_SANITIZATION_DEPTH) {
    return Array.isArray(val) ? ['[TRUNCATED_ARRAY]'] : { _truncated: true };
  }
  if (typeof val === 'object') {
    if (seen.has(val)) {
      return '[CIRCULAR]';
    }
    seen.add(val);
    if (Array.isArray(val)) {
      return val.map(item => sanitizePayloadCredentials(item, depth + 1, seen));
    }
    const cleaned: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      const lower = k.toLowerCase().replace(/[-_]/g, '');
      if (
        SENSITIVE_KEYS.has(lower) || 
        lower.includes('token') || 
        lower.includes('password') || 
        lower.includes('secret') ||
        lower.includes('authheader') ||
        lower.includes('otp')
      ) {
        cleaned[k] = '[REDACTED]';
      } else {
        cleaned[k] = sanitizePayloadCredentials(v, depth + 1, seen);
      }
    }
    return cleaned;
  }
  return val;
}

export const sanitizePayloadForQuarantine = sanitizePayloadCredentials;

export interface QuarantineAuditItem {
  id: string | null;
  ownerId: string;
  type: string;
  timestamp: number;
  dedupKey?: string;
  retryCount: number;
  lastError?: string;
  classification?: ReplayFailureClassification;
  hasPayload: boolean;
}

/**
 * Creates safe metadata for the global quarantine audit ledger without duplicating
 * complete private mutation payloads across multiple user accounts.
 */
export function toSafeQuarantineAuditItem(item: any): QuarantineAuditItem {
  return {
    id: typeof item?.id === 'string' ? item.id : null,
    ownerId: normalizeQueueOwner(item?.ownerId),
    type: typeof item?.mutationType === 'string' ? item.mutationType : (typeof item?.type === 'string' ? item.type : 'UNKNOWN'),
    timestamp: typeof item?.detectedTimestamp === 'number' ? item.detectedTimestamp : (typeof item?.timestamp === 'number' ? item.timestamp : Date.now()),
    dedupKey: typeof item?.dedupKey === 'string' ? item.dedupKey : undefined,
    retryCount: typeof item?.retryCount === 'number' ? item.retryCount : 0,
    lastError: typeof item?.messageFa === 'string' ? sanitizeConflictMessage(item.messageFa) : (typeof item?.lastError === 'string' ? sanitizeErrorMessage(item.lastError) : undefined),
    classification: typeof item?.classification === 'string' ? item.classification : undefined,
    hasPayload: item?.sanitizedMutationIntent !== undefined || item?.clientPayload !== undefined || item?.payload !== undefined
  };
}

/**
 * Quarantines items to prevent data loss while keeping active partitions clean and isolated.
 * - Sensitive mutation payloads are sanitized and stored in the target owner's partition key.
 * - Ambiguous or unverifiable items are routed to the ambiguous legacy quarantine partition.
 * - The global compatibility ledger contains ONLY safe metadata without duplicating private payloads.
 */
export function quarantineQueueItems(items: any[], reason: string, defaultOwnerId?: string | null): void {
  if (!items || items.length === 0) return;
  try {
    // 1. Sanitize items to strip sensitive credentials (tokens, passwords, OTPs, auth headers)
    const sanitizedItems = items.map(item => {
      if (item && typeof item === 'object') {
        return {
          ...item,
          payload: item.payload !== undefined ? sanitizePayloadCredentials(item.payload) : undefined
        };
      }
      return item;
    });

    const ownerGroups: Record<string, any[]> = {};
    const ambiguousItems: any[] = [];

    for (const item of sanitizedItems) {
      const explicitOwner = defaultOwnerId !== undefined ? defaultOwnerId : item?.ownerId;
      const normalized = normalizeUserId(explicitOwner);
      if (normalized) {
        if (!ownerGroups[normalized]) ownerGroups[normalized] = [];
        ownerGroups[normalized].push(item);
      } else if (explicitOwner === GUEST_QUEUE_OWNER) {
        if (!ownerGroups[GUEST_QUEUE_OWNER]) ownerGroups[GUEST_QUEUE_OWNER] = [];
        ownerGroups[GUEST_QUEUE_OWNER].push(item);
      } else {
        ambiguousItems.push(item);
      }
    }

    // Write owner-scoped quarantines (preserves the account's own payload in its own isolated partition)
    for (const [owner, groupItems] of Object.entries(ownerGroups)) {
      const key = getScopedQuarantineKey(owner);
      const raw = safeGetLocalStorage(key);
      const existing = raw ? JSON.parse(raw) : [];
      existing.push({
        quarantinedAt: new Date().toISOString(),
        ownerId: owner,
        reason,
        items: groupItems
      });
      safeSetLocalStorage(key, JSON.stringify(existing));
    }

    // Write ambiguous quarantine for items without verified owner
    if (ambiguousItems.length > 0) {
      const raw = safeGetLocalStorage(LEGACY_AMBIGUOUS_QUARANTINE_KEY);
      const existing = raw ? JSON.parse(raw) : [];
      existing.push({
        quarantinedAt: new Date().toISOString(),
        reason,
        items: ambiguousItems
      });
      safeSetLocalStorage(LEGACY_AMBIGUOUS_QUARANTINE_KEY, JSON.stringify(existing));
    }

    // Write global quarantine ledger for auditing and backwards compatibility:
    // IMPORTANT: Storing safe audit metadata ONLY. Complete private mutation payloads from
    // different users are NEVER copied or aggregated into this shared global ledger.
    const globalRaw = safeGetLocalStorage(OFFLINE_QUARANTINE_KEY);
    const globalExisting = globalRaw ? JSON.parse(globalRaw) : [];
    globalExisting.push({
      quarantinedAt: new Date().toISOString(),
      ownerId: defaultOwnerId ? normalizeQueueOwner(defaultOwnerId) : (items[0]?.ownerId ? normalizeQueueOwner(items[0]?.ownerId) : null),
      reason,
      itemCount: items.length,
      items: items.map(toSafeQuarantineAuditItem)
    });
    safeSetLocalStorage(OFFLINE_QUARANTINE_KEY, JSON.stringify(globalExisting));
  } catch (err) {
    console.warn('[Offline Queue] Failed to write quarantine:', err);
  }
}

/**
 * Preserves unparseable or corrupted raw string data in quarantine before clearing storage keys.
 * Full raw string is sanitized to strip tokens/passwords and preserved ONLY in ambiguous quarantine partition;
 * global audit ledger records safe metadata (length, timestamp, parse error) without storing arbitrary raw strings.
 */
export function quarantineCorruptedRawData(raw: string, reason: string, error?: any): void {
  try {
    const sanitizedRaw = typeof raw === 'string' ? sanitizeErrorMessage(raw) : raw;
    const entry = {
      quarantinedAt: new Date().toISOString(),
      reason,
      rawCorruptedData: sanitizedRaw,
      parseError: error ? String(error) : undefined
    };

    const existingAmbiguousRaw = safeGetLocalStorage(LEGACY_AMBIGUOUS_QUARANTINE_KEY);
    const existingAmbiguous = existingAmbiguousRaw ? JSON.parse(existingAmbiguousRaw) : [];
    existingAmbiguous.push(entry);
    safeSetLocalStorage(LEGACY_AMBIGUOUS_QUARANTINE_KEY, JSON.stringify(existingAmbiguous));

    // In global compatibility ledger, preserve only safe metadata (length, timestamp, reason, parseError)
    const globalEntry = {
      quarantinedAt: new Date().toISOString(),
      reason,
      rawLength: typeof raw === 'string' ? raw.length : 0,
      parseError: error ? String(error) : undefined
    };
    const existingGlobalRaw = safeGetLocalStorage(OFFLINE_QUARANTINE_KEY);
    const existingGlobal = existingGlobalRaw ? JSON.parse(existingGlobalRaw) : [];
    existingGlobal.push(globalEntry);
    safeSetLocalStorage(OFFLINE_QUARANTINE_KEY, JSON.stringify(existingGlobal));
  } catch (err) {
    console.warn('[Offline Queue] Failed to quarantine corrupted raw data:', err);
  }
}

/**
 * Returns quarantined items for a specific owner, or ambiguous legacy items if no owner specified.
 */
export function getQuarantinedItems(ownerId?: string | null): any[] {
  try {
    if (ownerId !== undefined && ownerId !== null) {
      const key = getScopedQuarantineKey(ownerId);
      const raw = safeGetLocalStorage(key);
      return raw ? JSON.parse(raw) : [];
    }
    const raw = safeGetLocalStorage(OFFLINE_QUARANTINE_KEY) || safeGetLocalStorage(LEGACY_AMBIGUOUS_QUARANTINE_KEY) || safeGetLocalStorage(LEGACY_OFFLINE_QUARANTINE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * ADR-040: put the creates the pass gate refused (classification PASS_REQUIRED) and their dependents
 * back into the owner's queue, in their original order, after a purchase. Other quarantined items
 * stay where they are. Returns how many items were re-queued.
 */
export function requeuePassHeldItems(ownerId: string | null | undefined): number {
  const owner = normalizeQueueOwner(ownerId);
  if (!owner) return 0;
  try {
    const key = getScopedQuarantineKey(owner);
    const raw = safeGetLocalStorage(key);
    if (!raw) return 0;
    const groups: any[] = JSON.parse(raw);
    const all: any[] = groups.flatMap((g) => (Array.isArray(g?.items) ? g.items : []));
    const heldIds = new Set(
      all.filter((it) => it?.classification === 'PASS_REQUIRED').map((it) => it?.payload?.id ?? it?.id)
    );
    // Writes made on the device after the hold to the same not-yet-created season or goal reach the
    // server as 404 (ENTITY_MISSING); they belong to the held create and come back with it.
    const belongsToHold = (it: any) =>
      it?.classification === 'PASS_REQUIRED' ||
      (it?.classification === 'ENTITY_MISSING' &&
        [it?.payload?.cycleId, it?.payload?.goalId, it?.payload?.id].some((ref) => ref && heldIds.has(ref)));
    const held: OfflineQueueItem[] = [];
    const kept: any[] = [];
    for (const group of groups) {
      const items: any[] = Array.isArray(group?.items) ? group.items : [];
      const mine = items.filter(belongsToHold);
      const rest = items.filter((it) => !belongsToHold(it));
      held.push(...mine);
      if (rest.length > 0) kept.push({ ...group, items: rest });
    }
    if (held.length === 0) return 0;
    const restored = held
      .map(({ classification: _c, lastError: _e, nextRetryAt: _n, ...item }) => ({ ...item, retryCount: 0 }) as OfflineQueueItem)
      .sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
    const existingIds = new Set(getOfflineQueue(owner).map((q) => q.id));
    const merged = [...restored.filter((it) => !existingIds.has(it.id)), ...getOfflineQueue(owner)];
    if (!saveOfflineQueue(owner, merged)) return 0;
    if (kept.length > 0) safeSetLocalStorage(key, JSON.stringify(kept));
    else safeRemoveLocalStorage(key);
    return restored.length;
  } catch (err) {
    console.warn('[Offline Queue] Failed to re-queue pass-held items:', err);
    return 0;
  }
}

/**
 * Clears the quarantine storage partition for a specific owner, or legacy ambiguous quarantine.
 */
export function clearQuarantine(ownerId?: string | null): void {
  if (ownerId !== undefined && ownerId !== null) {
    safeRemoveLocalStorage(getScopedQuarantineKey(ownerId));
  } else {
    safeRemoveLocalStorage(LEGACY_AMBIGUOUS_QUARANTINE_KEY);
    safeRemoveLocalStorage(LEGACY_OFFLINE_QUARANTINE_KEY);
    safeRemoveLocalStorage(OFFLINE_QUARANTINE_KEY);
  }
}

export const ALREADY_RECORDED = 'ALREADY_RECORDED' as const;

/**
 * Sanitizes and bounds conflict error messages.
 * Strips emails, phone numbers, tokens, and authorization credentials.
 */
export function sanitizeConflictMessage(msg: any): string {
  if (typeof msg !== 'string' || !msg.trim()) {
    return 'به دلیل تغییر همزمان داده‌ها در دستگاه دیگر، تغییرات ذخیره نشد.';
  }
  let sanitized = msg.trim().slice(0, 256);
  sanitized = sanitized.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]');
  sanitized = sanitized.replace(/(\+?\d[\d -]{7,}\d)/g, '[REDACTED_PHONE]');
  sanitized = sanitized.replace(/(bearer\s+[a-zA-Z0-9._-]+)/gi, '[REDACTED_TOKEN]');
  sanitized = sanitized.replace(/(token|secret|password|authorization|cookie)=?[^\s&]+/gi, '[REDACTED]');
  return sanitized;
}

/**
 * Builds a deterministic conflict identity for deduplication.
 */
export function buildConflictIdentity(
  ownerId: string | null | undefined,
  conflict: {
    operationId?: string;
    mutationType: string;
    entityType: string;
    entityId: string;
    expectedRevision?: number;
    currentRevision?: number;
    conflictType: string;
  }
): string {
  const normOwner = normalizeQueueOwner(ownerId);
  const opId = conflict.operationId ? conflict.operationId.trim() : '';
  const expRev = conflict.expectedRevision !== undefined ? String(conflict.expectedRevision) : 'none';
  const curRev = conflict.currentRevision !== undefined ? String(conflict.currentRevision) : 'none';
  return `${normOwner}:${opId}:${conflict.mutationType}:${conflict.entityType}:${conflict.entityId}:${expRev}:${curRev}:${conflict.conflictType}`;
}

/**
 * Parses safe conflict metadata from HTTP 409/428 error payloads using a closed runtime contract.
 * - Allowed codes: CONFLICT (409) and PRECONDITION_REQUIRED (428).
 * - Allowed entity types: CYCLE, DAILY_LOG, GOAL, GOAL_HABIT, GOAL_CHECKIN, USER_PROFILE.
 * - For direct mutation handlers, entity type and entity ID must come from the trusted
 *   local call context. Untrusted HTTP responses cannot override them.
 * - Revisions are accepted only as positive integers.
 * - Sensitive properties, serverState, raw bodies, and tokens are discarded.
 */
export function parseSafeConflictDetails(
  status: number,
  responseBody: any,
  defaultEntityType = 'CYCLE',
  defaultEntityId = 'unknown'
): {
  conflictType: ConflictType;
  statusCode: 409 | 428;
  currentRevision?: number;
  expectedRevision?: number;
  entityType: ConflictEntityType;
  entityId: string;
  messageFa: string;
  code: 'CONFLICT' | 'PRECONDITION_REQUIRED';
} {
  const is428 = status === 428;
  const conflictType: ConflictType = is428 ? 'PRECONDITION_REQUIRED' : 'CONCURRENCY_CONFLICT';
  const statusCode: 409 | 428 = is428 ? 428 : 409;
  const code: 'CONFLICT' | 'PRECONDITION_REQUIRED' = is428 ? 'PRECONDITION_REQUIRED' : 'CONFLICT';

  // Trusted call context cannot be overridden by untrusted response body!
  const normalizedEntity = conflictEntityTypeForMutation(defaultEntityType, defaultEntityType);

  // Trusted entity ID from local call context: bounded, trimmed
  let safeEntityId = String(defaultEntityId || 'unknown').trim().slice(0, 128);
  if (!safeEntityId) {
    safeEntityId = 'unknown';
  }

  // Accept currentRevision and expectedRevision only as positive integers
  let expectedRevision: number | undefined = undefined;
  let currentRevision: number | undefined = undefined;

  const rawExpRev = responseBody?.expectedRevision;
  if (typeof rawExpRev === 'number' && Number.isInteger(rawExpRev) && rawExpRev > 0) {
    expectedRevision = rawExpRev;
  }

  const rawCurRev = responseBody?.currentRevision;
  if (typeof rawCurRev === 'number' && Number.isInteger(rawCurRev) && rawCurRev > 0) {
    currentRevision = rawCurRev;
  }

  const rawMsg = responseBody?.messageFa || (is428
    ? 'عملیات به دلیل عدم ارسال نسخه مورد انتظار (HTTP 428) رد شد.'
    : 'این مورد در دستگاه دیگری تغییر یافته است و دارای تعارض همزمانی است.');
  const messageFa = sanitizeConflictMessage(rawMsg);

  return {
    conflictType,
    statusCode,
    currentRevision,
    expectedRevision,
    entityType: normalizedEntity,
    entityId: safeEntityId,
    messageFa,
    code
  };
}

/**
 * Shared, typed, account-scoped conflict recording path extending owner-scoped quarantine.
 * Directly stores structured conflict metadata:
 * - record kind ('CLIENT_CONFLICT_RECORD')
 * - conflict type
 * - HTTP status code
 * - verified owner ID
 * - mutation type
 * - trusted entity type ('CYCLE' | 'DAILY_LOG' | 'GOAL' | 'GOAL_HABIT' | 'GOAL_CHECKIN' | 'USER_PROFILE')
 * - trusted entity ID
 * - expected revision & current revision
 * - detected timestamp & stable operation ID
 * - sanitized local mutation intent
 *
 * Implements deterministic deduplication: repeated recording returns ALREADY_RECORDED.
 */
export function recordClientConflict(
  ownerId: string | null | undefined,
  input: {
    mutationType: OfflineMutationType;
    entityType: string;
    entityId: string;
    conflictType?: ConflictType;
    statusCode?: 409 | 428;
    expectedRevision?: number;
    currentRevision?: number;
    messageFa?: string;
    clientPayload?: any;
    sanitizedMutationIntent?: any;
    dedupKey?: string;
    id?: string;
    operationId?: string;
    timestamp?: number;
    detectedTimestamp?: number;
  }
): ClientConflictMetadata | typeof ALREADY_RECORDED {
  const normOwner = normalizeQueueOwner(ownerId);
  const is428 = input.statusCode === 428 || input.conflictType === 'PRECONDITION_REQUIRED';
  const conflictType: ConflictType = is428 ? 'PRECONDITION_REQUIRED' : 'CONCURRENCY_CONFLICT';
  const statusCode: 409 | 428 = is428 ? 428 : 409;
  const classification: ReplayFailureClassification = is428 ? 'PRECONDITION_REQUIRED' : 'CONFLICT_DEFERRED';

  const entityType = conflictEntityTypeForMutation(input.entityType, input.entityType);
  const entityId = String(input.entityId || 'unknown').trim().slice(0, 128) || 'unknown';

  const expectedRevision = typeof input.expectedRevision === 'number' && Number.isInteger(input.expectedRevision) && input.expectedRevision > 0
    ? input.expectedRevision
    : undefined;

  const currentRevision = typeof input.currentRevision === 'number' && Number.isInteger(input.currentRevision) && input.currentRevision > 0
    ? input.currentRevision
    : undefined;

  const operationId = input.operationId || input.id || undefined;

  // Build deterministic conflict identity
  const conflictIdentity = buildConflictIdentity(normOwner, {
    operationId,
    mutationType: input.mutationType,
    entityType,
    entityId,
    expectedRevision,
    currentRevision,
    conflictType
  });

  // Check for duplicate in existing recorded conflicts
  const existingConflicts = getClientConflicts(normOwner);
  const isDuplicate = existingConflicts.some(c => {
    const existingIdentity = buildConflictIdentity(normOwner, {
      operationId: c.operationId,
      mutationType: c.mutationType,
      entityType: c.entityType,
      entityId: c.entityId,
      expectedRevision: c.expectedRevision,
      currentRevision: c.currentRevision,
      conflictType: c.conflictType
    });
    return existingIdentity === conflictIdentity;
  });

  if (isDuplicate) {
    return ALREADY_RECORDED;
  }

  const rawPayload = input.sanitizedMutationIntent !== undefined ? input.sanitizedMutationIntent : input.clientPayload;
  let sanitizedPayload = rawPayload !== undefined ? sanitizePayloadCredentials(rawPayload) : undefined;
  if (sanitizedPayload && typeof sanitizedPayload === 'object') {
    if ('serverState' in sanitizedPayload) {
      const copy = { ...sanitizedPayload };
      delete copy.serverState;
      sanitizedPayload = copy;
    }
  }

  const safeMsg = sanitizeConflictMessage(
    input.messageFa || (is428
      ? 'عملیات به دلیل عدم ارسال نسخه مورد انتظار (HTTP 428) رد شد.'
      : 'این مورد در دستگاه دیگری تغییر یافته است و دارای تعارض همزمانی است.')
  );

  const detectedTimestamp = typeof input.detectedTimestamp === 'number'
    ? input.detectedTimestamp
    : (typeof input.timestamp === 'number' ? input.timestamp : Date.now());

  const conflictMetadata: ClientConflictMetadata = {
    id: input.id || `conflict_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
    recordKind: 'CLIENT_CONFLICT_RECORD',
    ownerId: normOwner,
    entityType,
    entityId,
    mutationType: input.mutationType,
    conflictType,
    statusCode,
    timestamp: detectedTimestamp,
    detectedTimestamp,
    operationId,
    expectedRevision,
    currentRevision,
    messageFa: safeMsg,
    dedupKey: input.dedupKey,
    sanitizedMutationIntent: sanitizedPayload,
    clientPayload: sanitizedPayload,
    isLegacyInferred: false,
    status: 'RECORDED'
  };

  // Structured record stored in owner-scoped quarantine
  const structuredRecord = {
    ...conflictMetadata,
    classification,
    lastError: safeMsg
  };

  quarantineQueueItems(
    [structuredRecord],
    statusCode === 428
      ? 'HTTP 428 Precondition Required - missing or invalid expectedRevision'
      : 'HTTP 409 Conflict - mutation deferred for manual/reconciliation resolution',
    normOwner
  );

  return conflictMetadata;
}

/**
 * Returns recorded conflicts for a specific owner partition.
 * Directly reads structured conflict records without reconstructing entityType or entityId from payload.
 * Preserves backward compatibility with legacy quarantine records (marked with isLegacyInferred: true).
 */
export function getClientConflicts(ownerId?: string | null): ClientConflictMetadata[] {
  const normOwner = normalizeQueueOwner(ownerId);
  const quarantined = getQuarantinedItems(normOwner);
  const conflicts: ClientConflictMetadata[] = [];

  for (const group of quarantined) {
    if (group && Array.isArray(group.items)) {
      for (const item of group.items) {
        if (item && item.recordKind === 'CLIENT_CONFLICT_RECORD') {
          // Direct read from trusted stored fields! Never reconstruct from payload!
          conflicts.push({
            id: item.id || `conflict_${item.detectedTimestamp || Date.now()}`,
            recordKind: 'CLIENT_CONFLICT_RECORD',
            ownerId: normOwner,
            entityType: item.entityType,
            entityId: item.entityId,
            mutationType: item.mutationType,
            conflictType: item.conflictType,
            statusCode: item.statusCode,
            timestamp: typeof item.detectedTimestamp === 'number' ? item.detectedTimestamp : (typeof item.timestamp === 'number' ? item.timestamp : Date.now()),
            detectedTimestamp: typeof item.detectedTimestamp === 'number' ? item.detectedTimestamp : (typeof item.timestamp === 'number' ? item.timestamp : Date.now()),
            operationId: item.operationId,
            expectedRevision: item.expectedRevision,
            currentRevision: item.currentRevision,
            messageFa: item.messageFa,
            dedupKey: item.dedupKey,
            sanitizedMutationIntent: item.sanitizedMutationIntent ?? item.clientPayload,
            clientPayload: item.sanitizedMutationIntent ?? item.clientPayload,
            isLegacyInferred: false,
            status: 'RECORDED'
          });
        } else if (
          item &&
          (item.classification === 'CONFLICT_DEFERRED' || item.classification === 'PRECONDITION_REQUIRED')
        ) {
          // Legacy quarantine entries compatibility: inferred fields, marked isLegacyInferred: true
          const is428 = item.classification === 'PRECONDITION_REQUIRED' || item.statusCode === 428;
          const entityType = item.type === 'UPDATE_LOG' ? 'DAILY_LOG' : (item.type?.includes('CYCLE') ? 'CYCLE' : item.type || 'UNKNOWN');
          const entityId = item.payload?.id || item.payload?.date || (typeof item.payload === 'string' ? item.payload : 'unknown');
          conflicts.push({
            id: item.id || `conflict_${item.timestamp || Date.now()}`,
            ownerId: normalizeQueueOwner(item.ownerId || group.ownerId),
            entityType,
            entityId,
            mutationType: item.type,
            conflictType: is428 ? 'PRECONDITION_REQUIRED' : 'CONCURRENCY_CONFLICT',
            statusCode: is428 ? 428 : 409,
            timestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
            detectedTimestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
            expectedRevision: item.expectedRevision,
            currentRevision: item.currentRevision,
            messageFa: item.lastError,
            dedupKey: item.dedupKey,
            clientPayload: item.payload,
            sanitizedMutationIntent: item.payload,
            isLegacyInferred: true,
            status: 'RECORDED'
          });
        }
      }
    }
  }

  return conflicts;
}

/**
 * Clears recorded conflicts for a specific owner partition.
 * Selectively removes ONLY structured conflict and precondition records.
 * Preserves validation quarantine, forbidden, entity-missing, corruption, and legacy ambiguous records.
 */
export function clearClientConflicts(ownerId?: string | null): void {
  const normOwner = normalizeQueueOwner(ownerId);
  const quarantineKey = getScopedQuarantineKey(normOwner);
  const raw = safeGetLocalStorage(quarantineKey);
  if (!raw) return;

  let groups: any[] = [];
  try {
    groups = JSON.parse(raw);
    if (!Array.isArray(groups)) return;
  } catch {
    return;
  }

  const updatedGroups: any[] = [];

  for (const group of groups) {
    if (!group || !Array.isArray(group.items)) continue;

    // Filter out ONLY structured conflict and precondition records
    const remainingItems = group.items.filter((item: any) => {
      const isStructuredConflict = item?.recordKind === 'CLIENT_CONFLICT_RECORD';
      const isConflictClassification = item?.classification === 'CONFLICT_DEFERRED' || item?.classification === 'PRECONDITION_REQUIRED';
      const isConflictStatus = item?.statusCode === 409 || item?.statusCode === 428;

      if (isStructuredConflict || isConflictClassification || isConflictStatus) {
        return false;
      }
      return true;
    });

    if (remainingItems.length > 0) {
      updatedGroups.push({
        ...group,
        items: remainingItems,
        itemCount: remainingItems.length
      });
    }
  }

  if (updatedGroups.length > 0) {
    safeSetLocalStorage(quarantineKey, JSON.stringify(updatedGroups));
  } else {
    safeRemoveLocalStorage(quarantineKey);
  }
}
