import {
  getRuntimeInFlightCount,
  OFFLINE_QUEUE_PREFIX,
  LEGACY_OFFLINE_QUEUE_KEY,
  OFFLINE_QUARANTINE_KEY,
  LEGACY_OFFLINE_QUARANTINE_KEY,
  normalizeQueueOwner,
  getScopedOfflineQueueKey
} from '../../sync/offlineQueueUtils';
import { ACTIVE_ACCOUNT_KEY } from '../../sync/storageCore';

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * True only for real offline-mutation queue partitions used by sync.
 * Intentionally excludes adjacent keys that share the same string prefix
 * (e.g. bootcamp's `bushido_offline_queue_v1`, quarantine bags).
 */
export function isOfflineQueueStorageKey(key: string): boolean {
  if (!key) return false;
  if (key === OFFLINE_QUARANTINE_KEY || key === LEGACY_OFFLINE_QUARANTINE_KEY) return false;
  if (key.includes('quarantine')) return false;
  if (key === LEGACY_OFFLINE_QUEUE_KEY) return true;
  if (key === `${OFFLINE_QUEUE_PREFIX}guest`) return true;
  if (key.startsWith(`${OFFLINE_QUEUE_PREFIX}user_`)) return true;
  return false;
}

function readActiveQueueOwner(
  storage: Storage | null | undefined
): string {
  if (!storage) return normalizeQueueOwner(null);
  try {
    return normalizeQueueOwner(storage.getItem(ACTIVE_ACCOUNT_KEY));
  } catch {
    return normalizeQueueOwner(null);
  }
}

function parseQueueLength(raw: string | null): number | 'corrupt' {
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.length;
    return 'corrupt';
  } catch {
    return 'corrupt';
  }
}

export interface OfflineQueuePartitionInfo {
  key: string;
  count: number | 'corrupt';
  activeOwner: boolean;
}

export interface OfflineQueueDiagnostics {
  pendingQueue: boolean;
  activeOwnerPending: boolean;
  foreignPending: boolean;
  activeOwnerKey: string;
  partitions: OfflineQueuePartitionInfo[];
  /** Short machine-readable line for banner / console. */
  diagnosticLine: string;
}

/**
 * Inspect all real offline-queue partitions. Foreign (non-active) partitions are
 * reported separately — sync only drains the active owner, so they must never
 * hard-block shell reload.
 */
export function getOfflineQueueDiagnostics(
  storage: Storage | null | undefined = typeof localStorage !== 'undefined' ? localStorage : null
): OfflineQueueDiagnostics {
  const activeOwner = readActiveQueueOwner(storage);
  const activeOwnerKey = getScopedOfflineQueueKey(activeOwner);
  const partitions: OfflineQueuePartitionInfo[] = [];

  if (!storage) {
    return {
      pendingQueue: false,
      activeOwnerPending: false,
      foreignPending: false,
      activeOwnerKey,
      partitions,
      diagnosticLine: 'queue:none'
    };
  }

  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key) keys.push(key);
    }
  } catch {
    return {
      pendingQueue: false,
      activeOwnerPending: false,
      foreignPending: false,
      activeOwnerKey,
      partitions,
      diagnosticLine: 'queue:storage-unreadable'
    };
  }

  for (const key of keys) {
    if (!isOfflineQueueStorageKey(key)) continue;
    try {
      const count = parseQueueLength(storage.getItem(key));
      if (count === 0) continue;
      partitions.push({
        key,
        count,
        activeOwner: key === activeOwnerKey || (key === LEGACY_OFFLINE_QUEUE_KEY && activeOwner === 'guest')
      });
    } catch {
      partitions.push({ key, count: 'corrupt', activeOwner: key === activeOwnerKey });
    }
  }

  const activeOwnerPending = partitions.some((p) => p.activeOwner);
  const foreignPending = partitions.some((p) => !p.activeOwner);
  const pendingQueue = partitions.length > 0;
  const parts = partitions
    .map((p) => `${p.activeOwner ? 'active' : 'foreign'}:${p.key}=${p.count}`)
    .join(',');
  const diagnosticLine = pendingQueue
    ? `queue:pending(${parts})`
    : 'queue:empty';

  return {
    pendingQueue,
    activeOwnerPending,
    foreignPending,
    activeOwnerKey,
    partitions,
    diagnosticLine
  };
}

/**
 * True when any owner-scoped offline queue partition still has pending items.
 * Quarantine keys and non-queue lookalikes are ignored.
 *
 * NOTE: Presence alone must NOT hard-block SW reload — queue rows live in
 * localStorage and survive reload. Use {@link getUpdateSafetySnapshot}.safe.
 */
export function hasPendingOfflineQueueItems(
  storage: Storage | null | undefined = typeof localStorage !== 'undefined' ? localStorage : null
): boolean {
  return getOfflineQueueDiagnostics(storage).pendingQueue;
}

/** True when focus is inside a form control or contenteditable field. */
export function hasActiveFormInput(doc: Document | null | undefined = typeof document !== 'undefined' ? document : null): boolean {
  if (!doc) return false;
  const el = doc.activeElement as HTMLElement | null;
  if (!el) return false;
  if (EDITABLE_TAGS.has(el.tagName)) return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest?.('input, textarea, select, [contenteditable="true"]'));
}

export interface UpdateSafetySnapshot {
  /** Hard-safe to reload shell: no in-flight RAM mutations, no focused form field. */
  safe: boolean;
  /** Advisory: durable localStorage queue still has rows (survives reload). */
  pendingQueue: boolean;
  activeOwnerPending: boolean;
  foreignPending: boolean;
  inFlightMutations: boolean;
  activeFormInput: boolean;
  diagnosticLine: string;
}

/**
 * Safe moment for activating a waiting service worker / reloading the shell.
 *
 * Hard gates (data that would be lost on reload):
 * - runtime in-flight mutations
 * - focused form / contenteditable input
 *
 * Soft/advisory only:
 * - pending offline queue in localStorage — already durable across reload, so it
 *   must never permanently disable Apply. Sync may still drain before silent apply
 *   during a bounded soft-wait window in the update manager.
 */
export function getUpdateSafetySnapshot(
  storage: Storage | null | undefined = typeof localStorage !== 'undefined' ? localStorage : null,
  doc: Document | null | undefined = typeof document !== 'undefined' ? document : null
): UpdateSafetySnapshot {
  const queue = getOfflineQueueDiagnostics(storage);
  let inFlightMutations = false;
  try {
    inFlightMutations = getRuntimeInFlightCount() > 0;
  } catch {
    inFlightMutations = false;
  }
  const activeFormInput = hasActiveFormInput(doc);
  const hardBlockers: string[] = [];
  if (inFlightMutations) hardBlockers.push('in-flight');
  if (activeFormInput) hardBlockers.push('form-input');
  const diagnosticLine = [
    queue.diagnosticLine,
    hardBlockers.length ? `hard:${hardBlockers.join('+')}` : 'hard:none',
    `safe:${!inFlightMutations && !activeFormInput}`
  ].join('|');

  return {
    safe: !inFlightMutations && !activeFormInput,
    pendingQueue: queue.pendingQueue,
    activeOwnerPending: queue.activeOwnerPending,
    foreignPending: queue.foreignPending,
    inFlightMutations,
    activeFormInput,
    diagnosticLine
  };
}

export function isSafeToApplyAppUpdate(
  storage?: Storage | null,
  doc?: Document | null
): boolean {
  return getUpdateSafetySnapshot(storage, doc).safe;
}
