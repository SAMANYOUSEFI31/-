import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { DailyLog, OfflineQueueItem, SystemState } from '../../shared/types';
import type { ToastType } from '../shared/components/feedback/Toast';
import { getOfflineQueue } from '../sync/offlineQueueUtils';
import {
  pendingCycleIdsFromQueue,
  pendingLogDatesFromQueue,
  REPLAY_QUARANTINE_COPY,
  replayQuarantineOutcome,
  verifyActiveAccount,
  type MergeProtection,
  type ReplayQuarantineNotice,
} from '../sync/directMutationUtils';
import type { VisibilityRefetchOutcome } from '../sync/visibilitySyncUtils';

/** Persian copy for the rare day-log write failures that cannot be absorbed (ADR-030 §1). */
export const LOG_WRITE_COPY = {
  storageFailed: 'این دستگاه جای ذخیره ندارد؛ تیک ثبت نشد.',
  retry: 'ثبت این روز هماهنگ نشد؛ دوباره بزن.',
  otherDevice: REPLAY_QUARANTINE_COPY.otherDevice,
  missing: REPLAY_QUARANTINE_COPY.missing,
  rejected: REPLAY_QUARANTINE_COPY.rejected,
} as const;

export { REPLAY_QUARANTINE_COPY };

type ShowToast = (
  msg: string,
  type?: ToastType,
  duration?: number,
  action?: { label: string; onClick: () => void }
) => void;

/**
 * After replay quarantines a write, remember the sentence to show and drop a day the server
 * says is gone. The sync result flushes one toast per sentence and refetches so the open page
 * adopts the server snapshot.
 */
export function useReplayQuarantineNotices(args: {
  activeAccountRef: MutableRefObject<string | null>;
  setSystemState: Dispatch<SetStateAction<SystemState>>;
  latestLogsRef: MutableRefObject<DailyLog[]>;
  showAppToastRef: MutableRefObject<ShowToast>;
}): {
  onItemFailure: (item: OfflineQueueItem) => void;
  flushAfterSync: (ownerId: string | null | undefined) => void;
  remoteRefetchRef: MutableRefObject<(force?: boolean) => Promise<VisibilityRefetchOutcome>>;
} {
  const noticesRef = useRef<Set<ReplayQuarantineNotice>>(new Set());
  const remoteRefetchRef = useRef<(force?: boolean) => Promise<VisibilityRefetchOutcome>>(
    async () => ({ status: 'SKIPPED_IN_FLIGHT' })
  );
  const { activeAccountRef, setSystemState, latestLogsRef, showAppToastRef } = args;

  const onItemFailure = useCallback((item: OfflineQueueItem) => {
    if (!verifyActiveAccount(activeAccountRef.current, item.ownerId)) return;
    const outcome = replayQuarantineOutcome(item);
    if (!outcome.notice) return;
    if (outcome.dropLogDate) {
      const date = outcome.dropLogDate;
      setSystemState((prev) => {
        if (!verifyActiveAccount(activeAccountRef.current, item.ownerId)) return prev;
        const nextLogs = prev.logs.filter((l) => l.date !== date);
        latestLogsRef.current = nextLogs;
        return { ...prev, logs: nextLogs };
      });
    }
    noticesRef.current.add(outcome.notice);
  }, [activeAccountRef, setSystemState, latestLogsRef]);

  const flushAfterSync = useCallback((ownerId: string | null | undefined) => {
    if (!verifyActiveAccount(activeAccountRef.current, ownerId)) {
      noticesRef.current = new Set();
      return;
    }
    const notices = noticesRef.current;
    if (notices.size === 0) return;
    noticesRef.current = new Set();
    for (const notice of notices) {
      showAppToastRef.current(REPLAY_QUARANTINE_COPY[notice], 'error');
    }
    void remoteRefetchRef.current(true);
  }, [activeAccountRef, showAppToastRef, remoteRefetchRef]);

  return { onItemFailure, flushAfterSync, remoteRefetchRef };
}

/** Queue membership (or an in-flight write) is the only reason an unsynced row beats the server. */
export function buildLiveMergeProtection(ownerId: string, protectAllUnsynced: boolean): MergeProtection {
  const queue = getOfflineQueue(ownerId);
  return {
    pendingLogDates: pendingLogDatesFromQueue(queue),
    pendingCycleIds: pendingCycleIdsFromQueue(queue),
    protectAllUnsynced,
  };
}
