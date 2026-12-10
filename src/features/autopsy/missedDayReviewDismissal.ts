import { safeGetLocalStorage, safeSetLocalStorage, safeRemoveLocalStorage } from '../../sync/storageUtils';

export const MISSED_DAY_REVIEW_DISMISSAL_PREFIX = 'bushido_missed_day_review_dismissed';

/**
 * Stable fingerprint for the current open-debt set on a given logical day.
 * Dismissal is remembered only while this fingerprint matches.
 */
export function buildMissedDayReviewFingerprint(
  cycleId: string,
  logicalToday: string,
  incompleteDates: string[]
): string {
  const sortedDates = [...incompleteDates].sort((a, b) => a.localeCompare(b));
  return `${cycleId}|${logicalToday}|${sortedDates.join(',')}`;
}

export function getMissedDayReviewDismissalStorageKey(cycleId: string): string {
  return `${MISSED_DAY_REVIEW_DISMISSAL_PREFIX}:${cycleId}`;
}

export function isMissedDayReviewDismissed(
  cycleId: string,
  logicalToday: string,
  incompleteDates: string[]
): boolean {
  if (!cycleId || incompleteDates.length === 0) return false;
  const key = getMissedDayReviewDismissalStorageKey(cycleId);
  const stored = safeGetLocalStorage(key);
  if (!stored) return false;
  return stored === buildMissedDayReviewFingerprint(cycleId, logicalToday, incompleteDates);
}

export function rememberMissedDayReviewDismissal(
  cycleId: string,
  logicalToday: string,
  incompleteDates: string[]
): void {
  if (!cycleId || incompleteDates.length === 0) return;
  const key = getMissedDayReviewDismissalStorageKey(cycleId);
  safeSetLocalStorage(
    key,
    buildMissedDayReviewFingerprint(cycleId, logicalToday, incompleteDates)
  );
}

export function clearMissedDayReviewDismissal(cycleId: string): void {
  if (!cycleId) return;
  safeRemoveLocalStorage(getMissedDayReviewDismissalStorageKey(cycleId));
}
