import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { DailyLog, SystemState } from '../../shared/types';
import { isSampleReadOnly } from '../../shared/engine/firstRun';
import { convertVirtualIncompleteLogForMutation } from '../../shared/engine/incompleteAutopsy';
import { countDonePillars } from '../../shared/engine/bushidoCalculations';
import { resolveNightOwlCutoffHour } from '../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../shared/utils/logicalDayLock';
import {
  applyOptimisticLogUpdate,
  executeDirectDailyLogMutation,
  rollbackOptimisticLogUpdate,
  verifyActiveAccount,
} from '../sync/directMutationUtils';
import { markFirstValueAchieved, normalizeQueueOwner } from '../sync/storageUtils';
import { recordNoteConflict, recordTickChangeTrace, notesDiffer } from '../sync/conflictIntent';
import { isAuthRequiredMutationStatus } from '../sync/authFailureSurfacing';
import { createKeyedLatestWriter } from '../sync/keyedLatestWriter';
import type { SyncRunOutcome, SyncTrigger } from '../sync/syncOrchestrator';
import { LOG_WRITE_COPY } from './replayQuarantine';
import type { ShowAppToast } from './useAppToasts';

/**
 * Day-log writes (habit ticks, notes): optimistic, one request per owner:date at a time,
 * latest intent wins, and only the newest tap rolls back and speaks (ADR-030 §1).
 */
export function useAppLogActions(options: {
  systemState: SystemState;
  activeCycleId: string;
  authToken: string | null;
  setSystemState: Dispatch<SetStateAction<SystemState>>;
  latestLogsRef: MutableRefObject<DailyLog[]>;
  activeAccountRef: MutableRefObject<string | null>;
  setHasSessionFirstValue: Dispatch<SetStateAction<boolean>>;
  showAppToast: ShowAppToast;
  requestSync: (trigger: SyncTrigger, ownerId?: string | null, token?: string | null, force?: boolean) => Promise<SyncRunOutcome>;
  surfaceSessionExpired: () => void;
}) {
  const {
    systemState,
    activeCycleId,
    authToken,
    setSystemState,
    latestLogsRef,
    activeAccountRef,
    setHasSessionFirstValue,
    showAppToast,
    requestSync,
    surfaceSessionExpired,
  } = options;

  const logWriterRef = useRef(createKeyedLatestWriter());
  // Last server-confirmed revision per owner:date, read synchronously by the next queued tap
  const confirmedLogRevisionRef = useRef<Map<string, number>>(new Map());
  // Rollback target per owner:date while a tap chain is running (last server-confirmed state)
  const logChainBaselineRef = useRef<Map<string, DailyLog | null>>(new Map());
  const inFlightLogMutationsRef = useRef<number>(0);

  /** True while any day-log write is running or waiting; background pulls must not overwrite it. */
  const isLogWriteBusy = useCallback(
    () => inFlightLogMutationsRef.current > 0 || logWriterRef.current.activeKeyCount() > 0,
    []
  );

  const handleUpdateLog = useCallback(async (incomingLog: DailyLog) => {
    // ADR-027 §2: nothing is ever written into the sample (defense behind the view lock).
    if (isSampleReadOnly(systemState.cycles.find((c) => c.id === (incomingLog.cycleId || activeCycleId)))) return;

    // Phase 3A: Detect user-driven habit tick for first-value PWA install milestone
    const hasAnyHabitTicked = countDonePillars(incomingLog) > 0;
    // ADR-038: the late-log window is judged by the device's logical day at tap time.
    const clientLogicalToday = openLogicalTodayDate(
      resolveNightOwlCutoffHour(systemState.userProfile, systemState.settings)
    );
    if (hasAnyHabitTicked) {
      setHasSessionFirstValue(true);
      markFirstValueAchieved(systemState.userProfile?.id);
    }

    const currentLogs = latestLogsRef.current || systemState.logs;
    // Convert virtual placeholder into established DailyLog mutation input before state update or mutation
    const updatedLog = convertVirtualIncompleteLogForMutation(incomingLog, activeCycleId, currentLogs);
    const tapSnapshot = currentLogs.find(l => l.date === updatedLog.date) || null;

    const ownerId = systemState.userProfile?.id;
    const initialOwner = ownerId;
    const key = `${normalizeQueueOwner(ownerId)}:${updatedLog.date}`;

    // Optimistic UI first: the tap is reflected immediately, whatever the network does.
    setSystemState(prev => {
      const { nextLogs } = applyOptimisticLogUpdate(prev.logs, updatedLog);
      latestLogsRef.current = nextLogs;
      return { ...prev, logs: nextLogs };
    });

    const rollbackTo = (baseline: DailyLog | null) => {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        const nextLogs = rollbackOptimisticLogUpdate(prev.logs, updatedLog.date, baseline);
        latestLogsRef.current = nextLogs;
        return { ...prev, logs: nextLogs };
      });
    };

    inFlightLogMutationsRef.current += 1;
    try {
      // ADR-030 §1: one request per day at a time; every tap carries the full day state, so a
      // waiting tap that is no longer the newest is skipped (the newest one sends everything).
      await logWriterRef.current.submit(key, async ({ isLatest, startedChain }) => {
        if (startedChain) {
          logChainBaselineRef.current.set(key, tapSnapshot ? { ...tapSnapshot } : null);
        }
        if (!isLatest()) return;

        const send = () => {
          const baseline = logChainBaselineRef.current.get(key) ?? null;
          const knownRevision = confirmedLogRevisionRef.current.get(key) ?? baseline?.revision;
          const existingLog = baseline || knownRevision
            ? { ...(baseline || updatedLog), revision: knownRevision }
            : null;
          return executeDirectDailyLogMutation({
            updatedLog,
            existingLog,
            ownerId,
            authToken,
            activeCycleId,
            clientLogicalToday,
            activeAccountRef
          });
        };

        let result = await send();

        // Single-user conflict (e.g. a stale revision after a background refetch): the newest tap is
        // the user's intent, so adopt the server revision and send it once more.
        if (
          result.status === 'CONFLICT' &&
          isLatest() &&
          typeof result.conflictDetails?.currentRevision === 'number' &&
          result.conflictDetails.currentRevision > 0
        ) {
          confirmedLogRevisionRef.current.set(key, result.conflictDetails.currentRevision);
          result = await send();
        }

        if (result.status === 'IGNORED_NO_AUTH_NO_QUEUE' || result.status === 'QUEUED_OFFLINE' || result.status === 'ACCOUNT_SWITCHED') {
          return;
        }

        if (result.status === 'SUCCESS') {
          const serverLog = result.serverLog;
          confirmedLogRevisionRef.current.set(key, serverLog.revision);
          logChainBaselineRef.current.set(key, { ...updatedLog, ...serverLog, isSynced: true });
          const stillLatest = isLatest() && !result.hasNewerIntent;
          setSystemState(prev => {
            if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
            const nextLogs = prev.logs.map(l => {
              if (l.date !== updatedLog.date) return l;
              return stillLatest
                ? { ...l, ...serverLog, isSynced: true }
                : { ...l, revision: serverLog.revision, isSynced: false };
            });
            latestLogsRef.current = nextLogs;
            return { ...prev, logs: nextLogs };
          });
          if (result.hasNewerIntent) {
            // An older offline intent for this day is still queued: let the replay deliver it.
            requestSync('NETWORK_ONLINE', ownerId, authToken);
          }
          return;
        }

        if (result.status === 'INVALID_SUCCESS_RESPONSE') {
          console.warn('[DailyLog Mutation] Invalid success response, state remains unconfirmed:', result.errorMsg);
          return;
        }

        if (isAuthRequiredMutationStatus(result.status)) {
          console.warn('[DailyLog Mutation] Auth required, mutation preserved in queue for re-auth:', result);
          surfaceSessionExpired();
          return;
        }

        if (result.status === 'RATE_LIMITED' || result.status === 'SERVER_RETRYABLE' || result.status === 'NETWORK_ERROR') {
          // Kept in the durable queue and retried automatically; the tap stays on screen.
          console.warn('[DailyLog Mutation] Preserved in durable write-ahead queue for retry:', result);
          return;
        }

        // Everything below is a real rejection. A newer tap for the same day will resend the
        // full state, so only the newest one rolls back and speaks.
        if (!isLatest()) return;
        const baseline = logChainBaselineRef.current.get(key) ?? null;
        if (result.status === 'CONFLICT' || result.status === 'INVALID_PRECONDITION') {
          recordTickChangeTrace(ownerId, updatedLog.date, { ...updatedLog });
          if (notesDiffer(updatedLog.notes, baseline?.notes)) {
            recordNoteConflict(ownerId, {
              entity: 'daily-notes',
              entityId: updatedLog.date,
              localText: String(updatedLog.notes ?? ''),
              serverText: String(baseline?.notes ?? ''),
            });
          }
        }
        rollbackTo(baseline);

        if (result.status === 'STORAGE_WRITE_FAILED') {
          showAppToast(LOG_WRITE_COPY.storageFailed, 'error');
          return;
        }
        if (result.status === 'INVALID_PRECONDITION') {
          showAppToast(LOG_WRITE_COPY.retry, 'error');
          requestSync('MANUAL_FORCE', ownerId, authToken, true);
          return;
        }
        if (result.status === 'CONFLICT') {
          showAppToast(LOG_WRITE_COPY.otherDevice, 'error');
          requestSync('NETWORK_ONLINE', ownerId, authToken, true);
          return;
        }
        // FORBIDDEN / VALIDATION_ERROR / ENTITY_MISSING
        showAppToast(result.status === 'ENTITY_MISSING' ? LOG_WRITE_COPY.missing : LOG_WRITE_COPY.rejected, 'error');
        console.warn('[DailyLog Mutation] Non-retryable error, quarantined and rolled back:', result);
      });
    } finally {
      inFlightLogMutationsRef.current = Math.max(0, inFlightLogMutationsRef.current - 1);
      if (inFlightLogMutationsRef.current === 0) {
        logChainBaselineRef.current.clear();
      }
    }
  }, [authToken, activeCycleId, systemState.cycles, systemState.logs, systemState.userProfile, systemState.settings, setSystemState, latestLogsRef, activeAccountRef, setHasSessionFirstValue, showAppToast, requestSync, surfaceSessionExpired]);

  return { handleUpdateLog, isLogWriteBusy };
}
