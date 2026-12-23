import { adoptionTargetOnCycleDelete } from '../../shared/engine/cycleDayRange';
import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { CreateCycleInput, Cycle, DailyLog, Review, SystemState } from '../../shared/types';
import { resolveInheritedStreakForStart } from '../../shared/engine/bushidoCalculations';
import { isSampleCycle, clearSampleRecords } from '../../shared/engine/sampleData';
import { pickDefaultCycleId } from '../../shared/engine/cycleSelection';
import { SEASON_DAYS } from '../../shared/engine/seasonMonths';
import { resolveNightOwlCutoffHour } from '../../shared/utils/dateUtils';
import { makeClientCycleId } from '../../shared/utils/clientCycleId';
import { openLogicalTodayDate } from '../shared/utils/logicalDayLock';
import { clearCreateCycleDraft, writeCreateCycleDraft } from '../features/cycles/createCycleDraft';
import { takeMonthReviewDrafts } from '../features/reviews/monthReviewDraft';
import { clearCycleEndDraft, readCycleEndDraft, writeCycleEndDraft } from '../features/reviews/cycleEndDraft';
import {
  applyOptimisticCycleUpdate,
  executeDirectCreateCycleMutation,
  executeDirectDeleteCycleMutation,
  executeDirectUpdateCycleMutation,
  rollbackOptimisticCycleCreate,
  rollbackOptimisticCycleDelete,
  rollbackOptimisticCycleUpdate,
  verifyActiveAccount,
} from '../sync/directMutationUtils';
import {
  getScopedDemoConsumedKey,
  safeGetLocalStorage,
  safeRemoveLocalStorage,
  safeSetLocalStorage,
} from '../sync/storageUtils';
import { isAuthRequiredMutationStatus } from '../sync/authFailureSurfacing';
import type { SyncRunOutcome, SyncTrigger } from '../sync/syncOrchestrator';
import { REPLAY_QUARANTINE_COPY } from './replayQuarantine';
import type { ShowAppToast } from './useAppToasts';
import { seasonOpening } from './passGateClient';
import { requeuePassHeldItems } from '../sync/offlineQueue/queueState';

/**
 * `created`: the season exists or waits in the queue. `refused`: nothing was made and the form
 * input is back in the draft. `abandoned`: the account changed mid-request; its queue owns it.
 */
export type CycleCreateOutcome = 'created' | 'refused' | 'abandoned';

/**
 * Cycle writes (update, delete, create): optimistic, then the server; every rejection rolls
 * back to the last confirmed state and an account switch mid-flight never touches the new account.
 */
export function useAppCycleActions(options: {
  systemState: SystemState;
  setSystemState: Dispatch<SetStateAction<SystemState>>;
  activeCycleId: string;
  setActiveCycleId: Dispatch<SetStateAction<string>>;
  selectedDate: string;
  setSelectedDate: Dispatch<SetStateAction<string>>;
  activeTab: string;
  navigateTab: (tab: string, options?: { replace?: boolean }) => void;
  logicalToday: string;
  currentOwnerId: string | null;
  authToken: string | null;
  activeAccountRef: MutableRefObject<string | null>;
  reviews: Review[];
  setReviews: Dispatch<SetStateAction<Review[]>>;
  showAppToast: ShowAppToast;
  requestSync: (trigger: SyncTrigger, ownerId?: string | null, token?: string | null, force?: boolean) => Promise<SyncRunOutcome>;
  surfaceSessionExpired: () => void;
  /** ADR-040: the pass gate refused (client preflight or 402); shown as a calm dialog, input kept. */
  onPassRequired?: (messageFa: string) => void;
  /** Re-reads the account after the server changed the pass months (start, early end, delete). */
  refreshPass?: () => void;
}) {
  const {
    systemState,
    setSystemState,
    activeCycleId,
    setActiveCycleId,
    selectedDate,
    setSelectedDate,
    activeTab,
    navigateTab,
    logicalToday,
    currentOwnerId,
    authToken,
    activeAccountRef,
    reviews,
    setReviews,
    showAppToast,
    requestSync,
    surfaceSessionExpired,
    onPassRequired,
    refreshPass,
  } = options;

  const handleUpdateCycle = useCallback(async (updatedCycle: Cycle) => {
    // 1. Capture confirmed baseline before mutation for truthful rollback
    const existingCycle = systemState.cycles.find(c => c.id === updatedCycle.id) || null;
    const previousConfirmedSnapshot = existingCycle ? { ...existingCycle } : null;

    setSystemState(prev => ({
      ...prev,
      cycles: applyOptimisticCycleUpdate(prev.cycles, updatedCycle).nextCycles
    }));

    const ownerId = systemState.userProfile?.id;
    const initialOwner = ownerId;
    const rollbackUpdate = () => {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        return {
          ...prev,
          cycles: rollbackOptimisticCycleUpdate(prev.cycles, updatedCycle.id, previousConfirmedSnapshot)
        };
      });
    };

    const result = await executeDirectUpdateCycleMutation({
      updatedCycle,
      existingCycle,
      ownerId,
      authToken,
      activeAccountRef
    });

    if (result.status === 'IGNORED_NO_AUTH_NO_QUEUE') {
      return;
    }

    if (result.status === 'STORAGE_WRITE_FAILED') {
      rollbackUpdate();
      showAppToast(result.messageFa, 'error');
      return;
    }

    if (result.status === 'INVALID_PRECONDITION') {
      rollbackUpdate();
      showAppToast(REPLAY_QUARANTINE_COPY.cycleChanged, 'error');
      requestSync('MANUAL_FORCE', ownerId, authToken, true);
      return;
    }

    if (result.status === 'QUEUED_OFFLINE') {
      return;
    }

    if (result.status === 'ACCOUNT_SWITCHED') {
      return;
    }

    if (result.status === 'SUCCESS') {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        if (result.hasNewerIntent) {
          return prev;
        }
        return {
          ...prev,
          cycles: prev.cycles.map(c => c.id === updatedCycle.id ? { ...c, ...result.serverCycle, isSynced: true } : c)
        };
      });
      if (result.hasNewerIntent) {
        requestSync('NETWORK_ONLINE', ownerId, authToken);
      }
      if (updatedCycle.endDate !== existingCycle?.endDate) refreshPass?.();
      return;
    }

    if (result.status === 'CONFLICT') {
      rollbackUpdate();
      showAppToast(result.conflictDetails.messageFa, 'error');
      requestSync('NETWORK_ONLINE', ownerId, authToken, true);
      return;
    }

    if (result.status === 'INVALID_SUCCESS_RESPONSE') {
      console.warn('[Cycle Mutation] Invalid success response, state remains unconfirmed:', result.errorMsg);
      return;
    }

    if (result.status === 'FORBIDDEN' || result.status === 'VALIDATION_ERROR' || result.status === 'ENTITY_MISSING') {
      rollbackUpdate();
      console.warn('[Cycle Mutation] Non-retryable error, quarantined and rolled back:', result);
      return;
    }

    if (isAuthRequiredMutationStatus(result.status)) {
      console.warn('[Cycle Mutation] Auth required, mutation preserved in queue for re-auth:', result);
      surfaceSessionExpired();
      return;
    }

    if (result.status === 'RATE_LIMITED' || result.status === 'SERVER_RETRYABLE' || result.status === 'NETWORK_ERROR') {
      console.warn('[Cycle Mutation] Preserved in durable write-ahead queue for retry:', result);
      return;
    }
  }, [authToken, systemState.cycles, systemState.userProfile?.id, setSystemState, activeAccountRef, showAppToast, requestSync, surfaceSessionExpired, refreshPass]);

  const handleDeleteCycle = useCallback(async (cycleId: string) => {
    // Explicit deletion permanently marks starter demo as consumed to prevent re-seeding
    const scopedDemoKey = getScopedDemoConsumedKey(systemState.userProfile?.id);
    safeSetLocalStorage(scopedDemoKey, 'true');

    const targetCycle = systemState.cycles.find(c => c.id === cycleId) || null;
    // Same rule as the server (cycleDayRange.ts): between-seasons rows another cycle covers move there.
    const otherCycles = systemState.cycles.filter(c => c.id !== cycleId);
    const adoptedLogs = targetCycle
      ? systemState.logs.flatMap((log) => {
          const target = adoptionTargetOnCycleDelete(log, targetCycle, otherCycles, (id, date) =>
            systemState.logs.some((l) => l.cycleId === id && l.date === date));
          return target ? [{ ...log, cycleId: target }] : [];
        })
      : [];
    const targetLogs = systemState.logs.filter(l => l.cycleId === cycleId);
    // Permanent delete leaves no trace: the cycle's reviews go with it (server deletes them too).
    const targetReviews = reviews.filter(r => r.cycleId === cycleId);
    setReviews((prev) => prev.filter((r) => r.cycleId !== cycleId));
    const targetReviewDraft = readCycleEndDraft(currentOwnerId, cycleId);
    clearCycleEndDraft(currentOwnerId, cycleId);
    const restoreMonthDrafts = takeMonthReviewDrafts(currentOwnerId, cycleId);
    const previousActiveCycleId = activeCycleId;

    const ownerId = systemState.userProfile?.id;
    const initialOwner = ownerId;
    const rollbackDelete = () => {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        const { nextCycles, nextLogs } = rollbackOptimisticCycleDelete(
          prev.cycles,
          prev.logs.filter((l) => !adoptedLogs.some((a) => a.cycleId === l.cycleId && a.date === l.date)),
          cycleId,
          targetCycle,
          targetLogs
        );
        return { ...prev, cycles: nextCycles, logs: nextLogs };
      });
      if (previousActiveCycleId === cycleId) {
        setActiveCycleId(cycleId);
      }
      setReviews((prev) => [...prev, ...targetReviews.filter((t) => !prev.some((p) => p.id === t.id))]);
      writeCycleEndDraft(currentOwnerId, cycleId, targetReviewDraft);
      restoreMonthDrafts();
    };

    // 1. Calculate remaining cycles first
    const remainingCycles = systemState.cycles.filter(c => c.id !== cycleId);
    const remainingLogs = [...systemState.logs.filter(l => l.cycleId !== cycleId), ...adoptedLogs];

    if (remainingCycles.length === 0) {
      // When deleting the only remaining cycle, cleanly enter zero-cycle state
      setSystemState(prev => ({
        ...prev,
        cycles: [],
        logs: []
      }));
      setActiveCycleId('');
    } else {
      setSystemState(prev => ({
        ...prev,
        cycles: remainingCycles,
        logs: remainingLogs
      }));
      if (activeCycleId === cycleId) {
        const today = openLogicalTodayDate(
          resolveNightOwlCutoffHour(systemState.userProfile, systemState.settings)
        );
        setActiveCycleId(pickDefaultCycleId(remainingCycles, today) || remainingCycles[0].id);
        setSelectedDate(today);
      }
    }

    const result = await executeDirectDeleteCycleMutation({
      cycleId,
      existingCycle: targetCycle,
      ownerId,
      authToken,
      activeAccountRef
    });

    if (result.status === 'IGNORED_NO_AUTH_NO_QUEUE') {
      // Unauthenticated / guest state: show success toast directly
      showAppToast(remainingCycles.length === 0 ? 'فصل با موفقیت حذف شد. می‌توانید فصل جدیدی تعریف کنید.' : 'فصل مورد نظر با موفقیت حذف شد.', 'success');
      return;
    }

    if (result.status === 'STORAGE_WRITE_FAILED') {
      rollbackDelete();
      showAppToast(result.messageFa, 'error');
      return;
    }

    if (result.status === 'INVALID_PRECONDITION') {
      rollbackDelete();
      showAppToast(REPLAY_QUARANTINE_COPY.cycleChanged, 'error');
      requestSync('MANUAL_FORCE', ownerId, authToken, true);
      return;
    }

    if (result.status === 'QUEUED_OFFLINE') {
      showAppToast('اینترنت در دسترس نیست؛ حذف فصل روی دستگاه ثبت شد.', 'info');
      return;
    }

    if (result.status === 'ACCOUNT_SWITCHED') {
      return;
    }

    if (result.status === 'SUCCESS') {
      refreshPass?.();
      showAppToast(remainingCycles.length === 0 ? 'فصل با موفقیت حذف شد. می‌توانید فصل جدیدی تعریف کنید.' : 'فصل مورد نظر با موفقیت حذف شد.', 'success');
      return;
    }

    if (result.status === 'CONFLICT') {
      rollbackDelete();
      showAppToast(result.conflictDetails.messageFa || 'این فصل در دستگاه دیگری تغییر کرده بود؛ اطلاعات آن بازگردانده شد.', 'error');
      requestSync('NETWORK_ONLINE', ownerId, authToken, true);
      return;
    }

    if (result.status === 'FORBIDDEN' || result.status === 'VALIDATION_ERROR' || result.status === 'ENTITY_MISSING') {
      rollbackDelete();
      console.warn('[Delete Cycle Mutation] Non-retryable error, quarantined and rolled back:', result);
      return;
    }

    if (isAuthRequiredMutationStatus(result.status)) {
      console.warn('[Delete Cycle Mutation] Auth required, mutation preserved in queue for re-auth:', result);
      surfaceSessionExpired();
      return;
    }

    if (result.status === 'RATE_LIMITED' || result.status === 'SERVER_RETRYABLE' || result.status === 'NETWORK_ERROR') {
      showAppToast('ارسال به سرور انجام نشد؛ حذف فصل روی دستگاه ذخیره مانده است.', 'info');
      return;
    }
  }, [authToken, currentOwnerId, activeCycleId, setActiveCycleId, setSelectedDate, systemState.cycles, systemState.logs, systemState.settings, systemState.userProfile, reviews, setReviews, setSystemState, activeAccountRef, showAppToast, requestSync, surfaceSessionExpired, refreshPass]);

  const handleCreateNewCycle = useCallback(async (input: CreateCycleInput): Promise<CycleCreateOutcome> => {
    const { title, startDate, targetTheme } = input;
    const meaningSource = 'user';
    const ownerId = systemState.userProfile?.id;
    const initialOwner = ownerId;

    // ADR-047: a season after the free month needs pass months. Asked before anything optimistic;
    // the form input stays as the draft so nothing the user typed is lost.
    const opening = seasonOpening(systemState.userProfile, systemState.cycles, startDate);
    if (!opening.allowed) {
      writeCreateCycleDraft(currentOwnerId, { ...input, title, startDate });
      if (onPassRequired) onPassRequired(opening.termsFa);
      else showAppToast(opening.termsFa, 'error');
      return 'refused';
    }
    const scopedDemoKey = getScopedDemoConsumedKey(initialOwner);
    const previousDemoConsumed = safeGetLocalStorage(scopedDemoKey);
    
    // Capture baseline synchronously from current render state before optimistic transition
    const previousCyclesSnapshot: Cycle[] = systemState.cycles.map(c => ({ ...c }));
    const previousLogsSnapshot: DailyLog[] = systemState.logs.map(l => ({ ...l }));
    const previousActiveCycleId = activeCycleId;
    const previousSelectedDate = selectedDate;
    const previousActiveTab = activeTab;

    safeSetLocalStorage(scopedDemoKey, 'true');
    // ADR-027 §4: the draft goes only when the cycle exists; a rollback puts it back.
    const draftOwner = currentOwnerId;
    clearCreateCycleDraft(draftOwner);

    const newCycle: Cycle = {
      id: makeClientCycleId(),
      title,
      startDate,
      // The open part as this device knows it; the server's answer replaces it.
      endDate: opening.endDate,
      targetTheme,
      lengthDays: SEASON_DAYS,
      meaningSource,
      inheritedStreak: resolveInheritedStreakForStart(systemState.cycles, systemState.logs, startDate, logicalToday),
      isArchived: false,
      reportRead: false
    };

    setSystemState(prev => {
      // Filter out starter demo cycle & logs so user starts on clean slate (ADR-023 §3).
      const sampleCycleIds = new Set(prev.cycles.filter(isSampleCycle).map(c => c.id));
      const nonDemoCycles = prev.cycles.filter(c => !sampleCycleIds.has(c.id));
      const nonDemoLogs = prev.logs.filter(l => !l.cycleId || !sampleCycleIds.has(l.cycleId));
      // Records seeded with the sample state belong to the sample, not to this user.
      const hadOnlySample = prev.cycles.length > 0 && nonDemoCycles.length === 0;
      return {
        ...prev,
        settings: hadOnlySample && prev.settings ? clearSampleRecords(prev.settings) : prev.settings,
        cycles: [...nonDemoCycles, newCycle],
        logs: nonDemoLogs
      };
    });
    
    setActiveCycleId(newCycle.id);
    setSelectedDate(startDate);
    navigateTab('battlefield');

    const result = await executeDirectCreateCycleMutation({
      newCycle,
      ownerId,
      authToken,
      activeAccountRef,
      clientLogicalToday: logicalToday
    });

    const doRollback = () => {
      if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return;
      writeCreateCycleDraft(draftOwner, { ...input, title, startDate });

      if (previousDemoConsumed === null) {
        safeRemoveLocalStorage(scopedDemoKey);
      } else {
        safeSetLocalStorage(scopedDemoKey, previousDemoConsumed);
      }

      setSystemState(prev => {
        const { nextCycles, nextLogs } = rollbackOptimisticCycleCreate(
          prev.cycles,
          prev.logs,
          newCycle.id,
          previousCyclesSnapshot,
          previousLogsSnapshot
        );
        return {
          ...prev,
          cycles: nextCycles,
          logs: nextLogs
        };
      });

      setActiveCycleId(previousActiveCycleId);
      setSelectedDate(previousSelectedDate);
      navigateTab(previousActiveTab, { replace: true });
    };

    if (result.status === 'IGNORED_NO_AUTH_NO_QUEUE') {
      showAppToast('فصل جدید با موفقیت ایجاد شد.', 'success');
      return 'created';
    }

    if (result.status === 'STORAGE_WRITE_FAILED') {
      doRollback();
      showAppToast(result.messageFa, 'error');
      return 'refused';
    }

    if (result.status === 'INVALID_PRECONDITION') {
      doRollback();
      showAppToast(result.messageFa, 'error');
      return 'refused';
    }

    if (result.status === 'QUEUED_OFFLINE') {
      showAppToast('اینترنت در دسترس نیست؛ فصل جدید روی دستگاه ذخیره شد.', 'info');
      return 'created';
    }

    if (result.status === 'ACCOUNT_SWITCHED') {
      return 'abandoned';
    }

    if (result.status === 'SUCCESS') {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        if (result.hasNewerIntent) {
          return prev;
        }
        return {
          ...prev,
          cycles: prev.cycles.map(c => c.id === newCycle.id ? { ...c, ...result.serverCycle, isSynced: true } : c)
        };
      });
      refreshPass?.();
      showAppToast('فصل جدید با موفقیت ایجاد شد.', 'success');
      // Goals the gate held for want of a season (`season_first`) go out now that one exists.
      if (ownerId && requeuePassHeldItems(ownerId) > 0) {
        requestSync('MANUAL_FORCE', ownerId, authToken, true);
      } else if (result.hasNewerIntent) {
        requestSync('NETWORK_ONLINE', ownerId, authToken);
      }
      return 'created';
    }

    if (result.status === 'CONFLICT') {
      doRollback();
      showAppToast(result.conflictDetails.messageFa, 'error');
      requestSync('NETWORK_ONLINE', ownerId, authToken, true);
      return 'refused';
    }

    if (result.status === 'INVALID_SUCCESS_RESPONSE') {
      console.warn('[Create Cycle Mutation] Invalid success response, state remains unconfirmed:', result.errorMsg);
      return 'created';
    }

    if (result.status === 'PASS_REQUIRED') {
      doRollback();
      if (onPassRequired) onPassRequired(result.messageFa);
      else showAppToast(result.messageFa, 'error');
      return 'refused';
    }

    if (result.status === 'FORBIDDEN' || result.status === 'VALIDATION_ERROR' || result.status === 'ENTITY_MISSING') {
      doRollback();
      console.warn('[Create Cycle Mutation] Non-retryable error, quarantined and rolled back:', result);
      return 'refused';
    }

    if (isAuthRequiredMutationStatus(result.status)) {
      console.warn('[Create Cycle Mutation] Auth required, mutation preserved in queue for re-auth:', result);
      surfaceSessionExpired();
      return 'created';
    }

    if (result.status === 'RATE_LIMITED' || result.status === 'SERVER_RETRYABLE' || result.status === 'NETWORK_ERROR') {
      showAppToast('ارسال به سرور انجام نشد؛ فصل جدید روی دستگاه ذخیره مانده است.', 'info');
      return 'created';
    }
    // Every known status returned above; an unknown one left the season in place.
    return 'created';
  }, [authToken, currentOwnerId, logicalToday, systemState.userProfile, systemState.cycles, systemState.logs, activeCycleId, setActiveCycleId, selectedDate, setSelectedDate, activeTab, navigateTab, setSystemState, activeAccountRef, showAppToast, requestSync, surfaceSessionExpired, onPassRequired, refreshPass]);

  return { handleUpdateCycle, handleDeleteCycle, handleCreateNewCycle };
}
