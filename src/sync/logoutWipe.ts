/**
 * Explicit logout on a shared device must not leave the previous account's
 * training data, offline queue, quarantine, or private caches in localStorage.
 * Session expiry is not a logout: that path keeps the partition so the same
 * person can recover unsynced work after signing in again.
 */
import { clearCreateCycleDraft } from '../features/cycles/createCycleDraft';
import { promiseSeenStorageKey } from '../../shared/engine/firstRun';
import { GOAL_END_SNOOZE_KEY } from '../features/battlefield/dueQueue';
import { MISSED_DAY_REVIEW_DISMISSAL_PREFIX } from '../features/autopsy/missedDayReviewDismissal';
import {
  cancelPendingStorageSave,
  clearQuarantine,
  clearUserLocalState,
  getScopedFirstValueKey,
  getScopedIosTipDismissedKey,
  getScopedPwaDismissedKey,
  getScopedPwaInstalledKey,
  getScopedTourSeenKey,
  normalizeUserId,
  safeRemoveLocalStorage,
} from './storageUtils';

const BOOTCAMP_PROGRESS_KEY = 'bushido_bootcamp_progress_cache_v1';
const BOOTCAMP_ENTITLEMENT_KEY = 'bushido_bootcamp_entitlement_cache_v1';
const BOOTCAMP_QUEUE_KEY = 'bushido_offline_queue_v1';

const SESSION_PRIVATE_PREFIXES = [
  'bushido_weekly_snooze_',
  'bushido_next_move_',
  'bushido_custom_habit_prompt_dismissed',
  MISSED_DAY_REVIEW_DISMISSAL_PREFIX,
  'bushido_dataset_generation_',
  'bushido_tick_trace_',
  'bushido_note_conflict_',
  'bushido_draft:',
  'bushido_offline_queue_idb_migrated_',
] as const;

function listLocalStorageKeys(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key) keys.push(key);
    }
    return keys;
  } catch {
    return [];
  }
}

function removePrefixedKeys(prefixes: readonly string[]): void {
  for (const key of listLocalStorageKeys()) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) {
      safeRemoveLocalStorage(key);
    }
  }
}

/**
 * Wipe one signed-in account's local partition and the unscoped private caches
 * that belong to the session that just ended. Guest partition and device-level
 * UI prefs stay.
 */
export function wipeAccountScopedLocalData(userId?: string | null): void {
  const ownerId = normalizeUserId(userId);
  if (!ownerId) return;

  cancelPendingStorageSave();
  clearUserLocalState(ownerId);
  clearQuarantine(ownerId);

  safeRemoveLocalStorage(getScopedTourSeenKey(ownerId));
  safeRemoveLocalStorage(getScopedPwaDismissedKey(ownerId));
  safeRemoveLocalStorage(getScopedPwaInstalledKey(ownerId));
  safeRemoveLocalStorage(getScopedFirstValueKey(ownerId));
  safeRemoveLocalStorage(getScopedIosTipDismissedKey(ownerId));
  safeRemoveLocalStorage(promiseSeenStorageKey(ownerId));
  clearCreateCycleDraft(ownerId);

  safeRemoveLocalStorage(BOOTCAMP_PROGRESS_KEY);
  safeRemoveLocalStorage(BOOTCAMP_ENTITLEMENT_KEY);
  safeRemoveLocalStorage(BOOTCAMP_QUEUE_KEY);
  safeRemoveLocalStorage(GOAL_END_SNOOZE_KEY);
  removePrefixedKeys(SESSION_PRIVATE_PREFIXES);
}
