import { OfflineMutationType, ReplayFailureClassification } from '../../../shared/types';
import {
  normalizeQueueOwner,
  safeGetLocalStorage,
  safeSetLocalStorage,
  safeRemoveLocalStorage,
} from '../storageCore';

/**
 * =============================================================================
 * PHASE 3B.3: REPLAY CONTRACT & CONCURRENCY COORDINATION SPECIFICATION
 * =============================================================================
 *
 * 1. Best-Effort Ephemeral Leases (localStorage Across Tabs / Workers):
 *    - The localStorage lease mechanism (`acquireReplayLock`, `verifyReplayLock`, `renewReplayLock`, `releaseReplayLock`)
 *      provides best-effort mutual exclusion across browser tabs and web workers within the same origin.
 *    - Because Web Storage (`localStorage`) lacks hardware-level atomic Compare-And-Swap (CAS) primitives
 *      or distributed consensus guarantees, write-then-readback verification and millisecond timestamp leases
 *      minimize race windows.
 *    - localStorage leases are strictly an advisory optimization to reduce superfluous redundant network requests;
 *      they are NOT guaranteed distributed locks and must NEVER be relied upon as the sole line of defense.
 *
 * 2. Risk of Browser Timer Throttling:
 *    - Modern browsers aggressively throttle timers (`setInterval`, `setTimeout`) in inactive, background,
 *      or minimized tabs, as well as on mobile devices under operating system power-saving policies.
 *    - Timer throttling can delay heartbeat renewal executions past the effective lease timeout boundary,
 *      allowing another foreground tab to legitimately assume lease ownership and initiate replay.
 *    - The client-side replay loop handles this gracefully via dual verification (in-flight heartbeat failure
 *      detection and post-fetch CAS lease verification): if a lease is expired or assumed by another tab,
 *      the current replay loop halts immediately (`stoppedDueToLockLoss: true`), does NOT mutate queue state,
 *      and does NOT emit `onItemSuccess`.
 *
 * 3. Role of Heartbeats in Bridging Lease Duration and Request Duration:
 *    - To protect against abandoned leases caused by crashed tabs, closed windows, or killed worker threads,
 *      the lease timeout (`leaseTimeoutMs`, production default 10,000ms) is intentionally bounded.
 *    - Individual high-latency HTTP requests, heavy payloads, or poor cellular connections may take significantly
 *      longer to execute than the lease duration.
 *    - Periodic in-flight heartbeats (`heartbeatIntervalMs`, strictly configured below lease timeout) execute
 *      during active network fetch operations to refresh the lease timestamp in `localStorage`.
 *    - This bridges the gap between short lease expiration windows and arbitrarily long in-flight network requests,
 *      holding the lease active as long as the requesting tab remains responsive and network execution continues.
 *    - Once the request completes (success, network error, HTTP error, or detected lock loss), the heartbeat
 *      interval is synchronously and deterministically cleared in `finally` blocks, preventing resource or handle leaks.
 *
 * 4. Mandatory Server-Side Idempotency:
 *    - Because client leases are best-effort, ambiguous network delivery (e.g. client connection drops after the server
 *      commits a mutation, or concurrent replays across two tabs) can cause at-least-once delivery duplicates.
 *    - Therefore, server-side idempotency remains MANDATORY and AUTHORITATIVE:
 *      * Every replayable mutation includes a stable `clientOperationId` (derived deterministically from `item.id`).
 *      * Cycles enforce server-authoritative deduplication on `clientOperationId` scoped strictly to `userId`.
 *      * Daily logs enforce composite unique constraints on `(userId, date)`.
 *      * User profiles enforce atomic updates scoped strictly to the authenticated `userId`.
 *    - Server-side deduplication guarantees that replaying an operation multiple times produces identical state
 *      without duplicating records or leaking mutations across distinct users.
 * =============================================================================
 */

export const OFFLINE_QUARANTINE_PREFIX = 'bushido_quarantine_';
export const LEGACY_AMBIGUOUS_QUARANTINE_KEY = 'bushido_quarantine_legacy_ambiguous';
export const LEGACY_OFFLINE_QUARANTINE_KEY = 'bushido_offline_queue_quarantine';
export const OFFLINE_QUARANTINE_KEY = 'bushido_offline_queue_quarantine';

export const MAX_REPLAY_RETRIES = 5;
export const REPLAY_LOCK_PREFIX = 'bushido_replay_lock_';
export const REPLAY_LOCK_TIMEOUT_MS = 10000;
export const REPLAY_LOCK_HEARTBEAT_INTERVAL_MS = 3000;

export const MIN_REPLAY_LOCK_TIMEOUT_MS = 20;
export const MIN_REPLAY_LOCK_HEARTBEAT_INTERVAL_MS = 5;

/**
 * Normalizes and validates the replay lease timeout.
 * - Preserves REPLAY_LOCK_TIMEOUT_MS = 10000 as the production default.
 * - Rejects/normalizes NaN, Infinity, negative, zero, fractional, and non-number values safely.
 * - Enforces MIN_REPLAY_LOCK_TIMEOUT_MS.
 */
export function resolveReplayLockTimeout(timeoutMs?: unknown): number {
  if (
    typeof timeoutMs !== 'number' ||
    !Number.isFinite(timeoutMs) ||
    Number.isNaN(timeoutMs) ||
    timeoutMs <= 0
  ) {
    return REPLAY_LOCK_TIMEOUT_MS;
  }
  const floored = Math.floor(timeoutMs);
  return Math.max(MIN_REPLAY_LOCK_TIMEOUT_MS, floored);
}

/**
 * Normalizes and validates the replay heartbeat interval.
 * - Heartbeat interval must remain strictly below the effective lease timeout.
 * - Rejects/normalizes NaN, Infinity, negative, zero, fractional, and non-number values safely.
 * - Clamps to MIN_REPLAY_LOCK_HEARTBEAT_INTERVAL_MS to prevent tight-loop timer storms.
 */
export function resolveHeartbeatInterval(intervalMs?: unknown, effectiveLeaseTimeoutMs?: number): number {
  const leaseTimeout = resolveReplayLockTimeout(effectiveLeaseTimeoutMs);

  let interval: number;
  if (
    typeof intervalMs !== 'number' ||
    !Number.isFinite(intervalMs) ||
    Number.isNaN(intervalMs) ||
    intervalMs <= 0
  ) {
    if (leaseTimeout === REPLAY_LOCK_TIMEOUT_MS) {
      interval = REPLAY_LOCK_HEARTBEAT_INTERVAL_MS;
    } else {
      interval = Math.max(MIN_REPLAY_LOCK_HEARTBEAT_INTERVAL_MS, Math.floor(leaseTimeout / 3));
    }
  } else {
    interval = Math.floor(intervalMs);
  }

  // Prevent tight-loop timer storms
  interval = Math.max(MIN_REPLAY_LOCK_HEARTBEAT_INTERVAL_MS, interval);

  // Heartbeat interval must remain strictly below the effective lease timeout
  if (interval >= leaseTimeout) {
    interval = Math.max(MIN_REPLAY_LOCK_HEARTBEAT_INTERVAL_MS, Math.floor(leaseTimeout / 2));
    if (interval >= leaseTimeout) {
      interval = Math.max(1, leaseTimeout - 1);
    }
  }

  return interval;
}

export const INITIAL_REPLAY_BACKOFF_MS = 2000;
export const MAX_REPLAY_BACKOFF_MS = 30000;
export const MAX_SANITIZATION_DEPTH = 5;

/**
 * Computes bounded exponential backoff with randomized jitter to prevent thundering herd.
 */
export function calculateReplayBackoffMs(retryCount: number): number {
  const safeCount = Math.max(1, retryCount);
  const base = INITIAL_REPLAY_BACKOFF_MS * Math.pow(2, Math.min(safeCount - 1, 4));
  const jitter = Math.floor(Math.random() * 1000);
  return Math.min(MAX_REPLAY_BACKOFF_MS, base + jitter);
}

// In-flight replay promise tracker per account to prevent intra-tab concurrent replays
export const inFlightReplayPromises = new Map<string, Promise<unknown>>();

// Runtime-only in-flight operations registry per account/item to prevent stale persisted inFlight across crash/restart
export const runtimeInFlightOperations = new Set<string>();

export function getInFlightKey(ownerId: string, itemId: string): string {
  return `${normalizeQueueOwner(ownerId)}:${itemId}`;
}

/**
 * Resets the runtime-only inFlight registry (used during test teardown or boundary simulation).
 */
export function resetRuntimeInFlightState(): void {
  runtimeInFlightOperations.clear();
}

/**
 * Checks whether a specific queue item is currently marked in-flight in this runtime.
 */
export function isQueueItemInFlight(ownerId: string | null | undefined, itemId: string): boolean {
  const normOwner = normalizeQueueOwner(ownerId);
  return runtimeInFlightOperations.has(getInFlightKey(normOwner, itemId));
}

/**
 * Returns the count of runtime-only in-flight operations across all accounts.
 */
export function getRuntimeInFlightCount(): number {
  return runtimeInFlightOperations.size;
}

export interface ReplayLockTimingConfig {
  leaseTimeoutMs?: number;
  heartbeatIntervalMs?: number;
}

export interface ReplayTimingDependencies {
  now?: () => number;
  setInterval?: (callback: () => void, intervalMs: number) => any;
  clearInterval?: (handle: any) => void;
}

export interface ResolvedReplayTiming {
  now: () => number;
  setInterval: (callback: () => void, intervalMs: number) => any;
  clearInterval: (handle: any) => void;
  leaseTimeoutMs: number;
  heartbeatIntervalMs: number;
}

/**
 * Resolves a single consistent timing contract per replay execution.
 * When no timing dependency is supplied, production defaults are strictly preserved:
 * Date.now, globalThis.setInterval, globalThis.clearInterval,
 * REPLAY_LOCK_TIMEOUT_MS (10000), and REPLAY_LOCK_HEARTBEAT_INTERVAL_MS (3000).
 */
export function resolveReplayTiming(options?: {
  leaseTimeoutMs?: number;
  heartbeatIntervalMs?: number;
  lockTiming?: ReplayLockTimingConfig;
  timing?: ReplayTimingDependencies;
}): ResolvedReplayTiming {
  const rawLease = options?.lockTiming?.leaseTimeoutMs ?? options?.leaseTimeoutMs;
  const rawHb = options?.lockTiming?.heartbeatIntervalMs ?? options?.heartbeatIntervalMs;
  const leaseTimeoutMs = resolveReplayLockTimeout(rawLease);
  const heartbeatIntervalMs = resolveHeartbeatInterval(rawHb, leaseTimeoutMs);

  const now = options?.timing?.now ?? (() => Date.now());
  const customSetInterval = options?.timing?.setInterval ?? ((cb, ms) => globalThis.setInterval(cb, ms));
  const customClearInterval = options?.timing?.clearInterval ?? ((h) => globalThis.clearInterval(h));

  return {
    now,
    setInterval: customSetInterval,
    clearInterval: customClearInterval,
    leaseTimeoutMs,
    heartbeatIntervalMs
  };
}

/**
 * Acquires a cross-tab ephemeral storage lease for replay execution.
 * Returns the acquired unique lockId string on success, or null on failure/contention.
 */
export function acquireReplayLock(
  owner: string, 
  timeoutMs?: number,
  clockOrTiming?: (() => number) | { now?: () => number }
): string | null {
  const normOwner = normalizeQueueOwner(owner);
  const lockKey = `${REPLAY_LOCK_PREFIX}${normOwner}`;
  const effectiveTimeout = resolveReplayLockTimeout(timeoutMs);
  const getNow = typeof clockOrTiming === 'function' 
    ? clockOrTiming 
    : (clockOrTiming?.now ?? (() => Date.now()));
  const now = getNow();
  const existingRaw = safeGetLocalStorage(lockKey);
  if (existingRaw) {
    try {
      const parsed = JSON.parse(existingRaw);
      if (parsed && typeof parsed.timestamp === 'number' && (now - parsed.timestamp) < effectiveTimeout) {
        return null;
      }
    } catch {
      // Corrupted lock payload, overwrite safely
    }
  }

  const lockId = `lease_${now}_${Math.random().toString(36).substring(2, 10)}`;
  safeSetLocalStorage(lockKey, JSON.stringify({ lockId, timestamp: now }));

  // Read-back verification (CAS check): Verify that the stored lockId still belongs to this caller
  const readBackRaw = safeGetLocalStorage(lockKey);
  if (readBackRaw) {
    try {
      const readBack = JSON.parse(readBackRaw);
      if (readBack?.lockId === lockId) {
        return lockId;
      }
    } catch {}
  }

  return null;
}

/**
 * Verifies that the cross-tab lease is currently active and belongs to the given lockId.
 */
export function verifyReplayLock(
  owner: string, 
  lockId: string, 
  timeoutMs?: number,
  clockOrTiming?: (() => number) | { now?: () => number }
): boolean {
  if (!lockId) return false;
  const normOwner = normalizeQueueOwner(owner);
  const lockKey = `${REPLAY_LOCK_PREFIX}${normOwner}`;
  const effectiveTimeout = resolveReplayLockTimeout(timeoutMs);
  const raw = safeGetLocalStorage(lockKey);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw);
    const getNow = typeof clockOrTiming === 'function' 
      ? clockOrTiming 
      : (clockOrTiming?.now ?? (() => Date.now()));
    const now = getNow();
    if (parsed?.lockId === lockId && typeof parsed.timestamp === 'number' && (now - parsed.timestamp) < effectiveTimeout) {
      return true;
    }
  } catch {}
  return false;
}

/**
 * Renews the cross-tab lease timestamp for the current lockId holder.
 * Only the active holder can renew. Returns false if ownership was lost or expired.
 */
export function renewReplayLock(
  owner: string, 
  lockId: string, 
  timeoutMs?: number,
  clockOrTiming?: (() => number) | { now?: () => number }
): boolean {
  if (!lockId) return false;
  const normOwner = normalizeQueueOwner(owner);
  const lockKey = `${REPLAY_LOCK_PREFIX}${normOwner}`;
  const effectiveTimeout = resolveReplayLockTimeout(timeoutMs);
  const raw = safeGetLocalStorage(lockKey);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw);
    const getNow = typeof clockOrTiming === 'function' 
      ? clockOrTiming 
      : (clockOrTiming?.now ?? (() => Date.now()));
    const now = getNow();
    if (parsed?.lockId !== lockId) {
      // Lock has been taken over by another tab/holder
      return false;
    }
    if (typeof parsed.timestamp !== 'number' || (now - parsed.timestamp) >= effectiveTimeout) {
      // Lease already expired; cannot revive an expired lease
      return false;
    }
    // Update timestamp
    safeSetLocalStorage(lockKey, JSON.stringify({ lockId, timestamp: now }));
    const verifyRaw = safeGetLocalStorage(lockKey);
    if (verifyRaw) {
      const verifyParsed = JSON.parse(verifyRaw);
      return verifyParsed?.lockId === lockId;
    }
  } catch {}
  return false;
}

/**
 * Releases the cross-tab ephemeral storage lock for an account.
 * When lockId is supplied, verifies that the stored lock belongs to this holder,
 * ensuring an expired previous holder cannot delete a newer holder's lock.
 */
export function releaseReplayLock(owner: string, lockId?: string): boolean {
  const normOwner = normalizeQueueOwner(owner);
  const lockKey = `${REPLAY_LOCK_PREFIX}${normOwner}`;
  
  if (lockId) {
    const raw = safeGetLocalStorage(lockKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.lockId && parsed.lockId !== lockId) {
          // Stored lock belongs to a newer/different holder; do NOT delete
          return false;
        }
      } catch {}
    }
  }

  safeRemoveLocalStorage(lockKey);
  return true;
}

/**
 * Clears all active replay locks and in-flight promises (used during test teardown or hard reset).
 */
export function clearAllReplayLocks(): void {
  inFlightReplayPromises.clear();
  runtimeInFlightOperations.clear();
  try {
    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(REPLAY_LOCK_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const k of keysToRemove) {
        safeRemoveLocalStorage(k);
      }
    }
  } catch {}
}

/**
 * Classifies replay HTTP status codes and mutation types into explicit outcome categories.
 */
export function classifyReplayResponse(
  status: number,
  mutationType: OfflineMutationType | string
): ReplayFailureClassification {
  if (status >= 200 && status < 300) {
    return 'SUCCESS';
  }
  if (status === 404) {
    // Idempotent deletes: already gone on server is success for undo/delete paths.
    // M2: unlinking a link the server does not have is already the requested state.
    return mutationType === 'DELETE_CYCLE' ||
      mutationType === 'DELETE_GOAL_CHECKIN' ||
      mutationType === 'UNLINK_GOAL_HABIT' ||
      mutationType === 'UNLINK_GOAL_PILLAR'
      ? 'SUCCESS'
      : 'ENTITY_MISSING';
  }
  if (status === 401) {
    return 'AUTH_REQUIRED';
  }
  if (status === 402) {
    return 'PASS_REQUIRED';
  }
  if (status === 403) {
    return 'FORBIDDEN';
  }
  if (status === 400 || status === 422) {
    return 'VALIDATION_ERROR';
  }
  if (status === 409) {
    return 'CONFLICT_DEFERRED';
  }
  if (status === 428) {
    return 'PRECONDITION_REQUIRED';
  }
  if (status === 429) {
    return 'RATE_LIMITED';
  }
  if (status === 408 || (status >= 500 && status <= 599)) {
    return 'SERVER_RETRYABLE';
  }
  return 'VALIDATION_ERROR';
}
