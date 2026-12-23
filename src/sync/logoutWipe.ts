/**
 * Explicit logout on a shared device must not leave the previous account's
 * training data, offline queue (localStorage and IndexedDB), quarantine, analytics buffer or
 * private caches. Unsent writes are never dropped silently: `useLogout` sends them first and asks
 * once when some cannot be sent.
 * Session expiry is not a logout: that path keeps the partition so the same
 * person can recover unsynced work after signing in again.
 */
import { clearCreateCycleDraft } from '../features/cycles/createCycleDraft';
import { GUIDE_LESSONS_KEY, PROGRESS_KEY as BOOTCAMP_PROGRESS_KEY } from '../features/bootcamp/bootcampOfflineCache';
import { promiseSeenStorageKey } from '../../shared/engine/firstRun';
import { GOAL_END_SNOOZE_KEY } from '../features/battlefield/dueQueue';
import { MISSED_DAY_REVIEW_DISMISSAL_PREFIX } from '../features/autopsy/missedDayReviewDismissal';
import { PENDING_PAYMENT_PREFIX } from '../features/payment/pendingPayment';
import { endAnalyticsAccount } from '../shared/analytics/emitter';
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
  SET_ASIDE_STATE_PREFIX,
} from './storageUtils';

const SESSION_PRIVATE_PREFIXES = [
  'bushido_weekly_snooze_',
  'bushido_cycle_end_snooze_', // month reviews too
  'bushido_next_move_',
  'bushido_custom_habit_prompt_dismissed',
  MISSED_DAY_REVIEW_DISMISSAL_PREFIX,
  'bushido_dataset_generation_',
  'bushido_tick_trace_',
  'bushido_note_conflict_',
  'bushido_draft:',
  PENDING_PAYMENT_PREFIX,
  SET_ASIDE_STATE_PREFIX,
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
  // Also deletes the owner's IndexedDB queue (clearOfflineQueue → clearIndexedDbQueue).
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
  safeRemoveLocalStorage(GUIDE_LESSONS_KEY);
  safeRemoveLocalStorage(GOAL_END_SNOOZE_KEY);
  endAnalyticsAccount();
  removePrefixedKeys(SESSION_PRIVATE_PREFIXES);
}
