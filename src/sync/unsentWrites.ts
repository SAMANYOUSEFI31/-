import { getOfflineQueue, getQuarantinedItems } from './offlineQueueUtils';
import { readCachedProgressList } from '../features/bootcamp/bootcampOfflineCache';

export interface UnsentWrites {
  /** Writes a working connection would deliver: the offline queue and offline lesson marks. */
  waiting: number;
  /** Seasons or goals the pass gate holds until a purchase (ADR-040). */
  heldForPass: number;
}

/**
 * What exists only on this device and would be lost if the account's local data were wiped.
 * Writes the server refused for good (validation, conflict) are not counted: the user was told
 * when it happened and no later sync can deliver them.
 */
export function countUnsentWrites(ownerId: string | null | undefined): UnsentWrites {
  if (!ownerId) return { waiting: 0, heldForPass: 0 };
  const lessons = readCachedProgressList().filter((entry) => entry?.pendingSync).length;
  const held = getQuarantinedItems(ownerId)
    .flatMap((group) => (Array.isArray(group?.items) ? group.items : []))
    .filter((item) => item?.classification === 'PASS_REQUIRED').length;
  return { waiting: getOfflineQueue(ownerId).length + lessons, heldForPass: held };
}

export function hasUnsentWrites(unsent: UnsentWrites): boolean {
  return unsent.waiting > 0 || unsent.heldForPass > 0;
}
