import {
  getRuntimeInFlightCount,
  OFFLINE_QUEUE_PREFIX,
  LEGACY_OFFLINE_QUEUE_KEY,
  OFFLINE_QUARANTINE_KEY,
  LEGACY_OFFLINE_QUARANTINE_KEY
} from '../../sync/offlineQueueUtils';

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * True when any owner-scoped offline queue partition still has pending items.
 * Quarantine keys are ignored — they are already parked and survive reloads.
 */
export function hasPendingOfflineQueueItems(
  storage: Storage | null | undefined = typeof localStorage !== 'undefined' ? localStorage : null
): boolean {
  if (!storage) return false;

  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key) keys.push(key);
    }
  } catch {
    return false;
  }

  for (const key of keys) {
    if (key === OFFLINE_QUARANTINE_KEY || key === LEGACY_OFFLINE_QUARANTINE_KEY) continue;
    const isQueueKey =
      key === LEGACY_OFFLINE_QUEUE_KEY ||
      key.startsWith(OFFLINE_QUEUE_PREFIX);
    if (!isQueueKey) continue;
    if (key.includes('quarantine')) continue;

    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return true;
    } catch {
      // Corrupt JSON: treat as blocking so we do not wipe unknown state mid-recovery.
      return true;
    }
  }

  return false;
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
  safe: boolean;
  pendingQueue: boolean;
  inFlightMutations: boolean;
  activeFormInput: boolean;
}

/**
 * Safe moment for activating a waiting service worker / reloading the shell:
 * no pending offline queue, no runtime in-flight mutations, no focused form field.
 */
export function getUpdateSafetySnapshot(
  storage: Storage | null | undefined = typeof localStorage !== 'undefined' ? localStorage : null,
  doc: Document | null | undefined = typeof document !== 'undefined' ? document : null
): UpdateSafetySnapshot {
  const pendingQueue = hasPendingOfflineQueueItems(storage);
  let inFlightMutations = false;
  try {
    inFlightMutations = getRuntimeInFlightCount() > 0;
  } catch {
    inFlightMutations = false;
  }
  const activeFormInput = hasActiveFormInput(doc);
  return {
    safe: !pendingQueue && !inFlightMutations && !activeFormInput,
    pendingQueue,
    inFlightMutations,
    activeFormInput
  };
}

export function isSafeToApplyAppUpdate(
  storage?: Storage | null,
  doc?: Document | null
): boolean {
  return getUpdateSafetySnapshot(storage, doc).safe;
}
