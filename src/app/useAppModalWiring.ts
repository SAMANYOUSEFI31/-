import { useCallback, useEffect, useState } from 'react';
import {
  hasSampleCycle,
  promiseSeenStorageKey,
  shouldAutoOpenTour,
  shouldShowPromiseScreen,
} from '../engine/firstRun';
import type { Cycle, DailyLog } from '../types';
import type { CreateCyclePrefill, EarlyEndRequest } from '../engine/cycleEnd';
import {
  getActiveAccountId,
  isTourSeen,
  markTourSeen,
  resetTourSeen,
  safeGetLocalStorage,
  safeSetLocalStorage,
} from '../sync/storageUtils';
import { readSessionToken } from '../shared/auth/sessionTokenStore';

/**
 * Modal open/close wiring + first-run tour + promise screen (ADR-027).
 * Does not own offline queue or context providers.
 */
export function useAppModalWiring(options: {
  currentOwnerId: string | null;
  cycles: Cycle[];
  navigateTab: (tab: string, opts?: { replace?: boolean }) => void;
}) {
  const { currentOwnerId, cycles, navigateTab } = options;

  const [autopsyTargetLog, setAutopsyTargetLog] = useState<DailyLog | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isCreateCycleModalOpen, setIsCreateCycleModalOpen] = useState(false);
  const [isDisciplineRulesOpen, setIsDisciplineRulesOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isCycleSettingsOpen, setIsCycleSettingsOpen] = useState(false);
  /** ADR-023 §4 early-end confirmation (null = closed). */
  const [earlyEndRequest, setEarlyEndRequest] = useState<EarlyEndRequest | null>(null);
  /** ADR-025 cycle-end review target (null = closed). */
  const [cycleEndReviewCycleId, setCycleEndReviewCycleId] = useState<string | null>(null);
  /** Create-cycle prefill from the cycle-end review «ادامه»; cleared when the form closes. */
  const [createCyclePrefill, setCreateCyclePrefill] = useState<CreateCyclePrefill | null>(null);

  const [isTourOpen, setIsTourOpen] = useState<boolean>(() => {
    const ownerId = readSessionToken() ? getActiveAccountId() : null;
    return shouldAutoOpenTour({ cycles, tourSeen: isTourSeen(ownerId) });
  });

  // ADR-027 §3: the automatic tour opens once, after the first real cycle — never on the sample.
  useEffect(() => {
    if (shouldAutoOpenTour({ cycles, tourSeen: isTourSeen(currentOwnerId) })) {
      setIsTourOpen(true);
    }
  }, [currentOwnerId, cycles]);

  // ADR-027 §1: promise screen until the owner makes a choice on it (or owns a real cycle).
  const readPromiseSeen = useCallback(
    () => safeGetLocalStorage(promiseSeenStorageKey(currentOwnerId)) === 'true',
    [currentOwnerId]
  );
  const [promiseSeen, setPromiseSeen] = useState<boolean>(readPromiseSeen);
  useEffect(() => {
    setPromiseSeen(readPromiseSeen());
  }, [readPromiseSeen]);
  const isPromiseVisible = shouldShowPromiseScreen({ cycles, promiseSeen });
  const canViewSample = hasSampleCycle(cycles);

  const markPromiseSeen = useCallback(() => {
    safeSetLocalStorage(promiseSeenStorageKey(currentOwnerId), 'true');
    setPromiseSeen(true);
  }, [currentOwnerId]);

  /** After a reset the promise screen is due again. */
  const reopenPromise = useCallback(() => setPromiseSeen(false), []);

  const handlePromiseStart = useCallback(() => {
    markPromiseSeen();
    setIsCreateCycleModalOpen(true);
  }, [markPromiseSeen]);

  const handlePromiseViewSample = useCallback(() => {
    markPromiseSeen();
    navigateTab('battlefield', { replace: true });
  }, [markPromiseSeen, navigateTab]);

  const handleTourComplete = useCallback(() => {
    setIsTourOpen(false);
    markTourSeen(currentOwnerId);
  }, [currentOwnerId]);

  const handleTourSkip = useCallback(() => {
    setIsTourOpen(false);
    markTourSeen(currentOwnerId);
  }, [currentOwnerId]);

  const handleReplayTour = useCallback(() => {
    resetTourSeen(currentOwnerId);
    navigateTab('battlefield');
    setIsTourOpen(true);
  }, [currentOwnerId, navigateTab]);

  const closeAllLayerModals = useCallback(() => {
    setIsPaymentModalOpen(false);
    setIsAuthModalOpen(false);
    setIsCreateCycleModalOpen(false);
    setIsDisciplineRulesOpen(false);
    setIsResetConfirmOpen(false);
    setIsCycleSettingsOpen(false);
    setEarlyEndRequest(null);
    setCycleEndReviewCycleId(null);
    setAutopsyTargetLog(null);
  }, []);

  const isAnyModalOpen =
    isPromiseVisible ||
    isPaymentModalOpen ||
    isAuthModalOpen ||
    isCreateCycleModalOpen ||
    isDisciplineRulesOpen ||
    isResetConfirmOpen ||
    isCycleSettingsOpen ||
    earlyEndRequest !== null ||
    cycleEndReviewCycleId !== null ||
    autopsyTargetLog !== null;

  return {
    autopsyTargetLog,
    setAutopsyTargetLog,
    isPaymentModalOpen,
    setIsPaymentModalOpen,
    isAuthModalOpen,
    setIsAuthModalOpen,
    isCreateCycleModalOpen,
    setIsCreateCycleModalOpen,
    isDisciplineRulesOpen,
    setIsDisciplineRulesOpen,
    isResetConfirmOpen,
    setIsResetConfirmOpen,
    isCycleSettingsOpen,
    setIsCycleSettingsOpen,
    earlyEndRequest,
    setEarlyEndRequest,
    cycleEndReviewCycleId,
    setCycleEndReviewCycleId,
    createCyclePrefill,
    setCreateCyclePrefill,
    isTourOpen,
    setIsTourOpen,
    isPromiseVisible,
    canViewSample,
    handlePromiseStart,
    handlePromiseViewSample,
    reopenPromise,
    isAnyModalOpen,
    closeAllLayerModals,
    handleTourComplete,
    handleTourSkip,
    handleReplayTour,
  };
}
