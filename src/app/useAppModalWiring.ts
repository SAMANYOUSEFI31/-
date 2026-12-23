import { useCallback, useEffect, useRef, useState } from 'react';
import {
  hasRealCycle,
  hasSampleCycle,
  resolveAccountGate,
  promiseSeenStorageKey,
  shouldAutoOpenTour,
  shouldShowPromiseScreen,
} from '../../shared/engine/firstRun';
import type { Cycle, DailyLog } from '../../shared/types';
import type { CreateCyclePrefill, EarlyEndRequest } from '../../shared/engine/cycleEnd';
import {
  getActiveAccountId,
  isTourSeen,
  markTourSeen,
  resetTourSeen,
  safeGetLocalStorage,
  safeSetLocalStorage,
} from '../sync/storageUtils';
import type { AuthEntry } from '../features/auth/AuthModal';
import { readPendingCode } from '../features/auth/pendingCode';
import { readSessionToken } from '../shared/auth/sessionTokenStore';

/**
 * Modal open/close wiring + first-run tour + promise screen (ADR-027).
 * Does not own offline queue or context providers.
 */
export function useAppModalWiring(options: {
  currentOwnerId: string | null;
  /** Account before real data (ADR-027 §7). */
  isSignedIn: boolean;
  cycles: Cycle[];
  navigateTab: (tab: string, opts?: { replace?: boolean }) => void;
}) {
  const { currentOwnerId, isSignedIn, cycles, navigateTab } = options;

  const [autopsyTargetLog, setAutopsyTargetLog] = useState<DailyLog | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  /** Back from reading the SMS and the page was dropped: go on from the code step (ADR-051 §2). */
  const [pendingSignIn] = useState(() => (readSessionToken() ? null : readPendingCode()));
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(Boolean(pendingSignIn && !pendingSignIn.forSeason));
  /** Where sign-in opens: the usual door, or «حساب ← رمز ورود» (ADR-051). */
  const [authEntry, setAuthEntry] = useState<AuthEntry>('phone');
  const [isCreateCycleModalOpen, setIsCreateCycleModalOpen] = useState(Boolean(pendingSignIn?.forSeason));
  const [isDisciplineRulesOpen, setIsDisciplineRulesOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isCycleSettingsOpen, setIsCycleSettingsOpen] = useState(false);
  /** ADR-023 §4 early-end confirmation (null = closed). */
  const [earlyEndRequest, setEarlyEndRequest] = useState<EarlyEndRequest | null>(null);
  /** ADR-025 cycle-end review target (null = closed). */
  const [cycleEndReviewCycleId, setCycleEndReviewCycleId] = useState<string | null>(null);
  /** ADR-046 §3 month review target (null = closed). */
  const [monthReviewCycleId, setMonthReviewCycleId] = useState<string | null>(null);
  /** Create-cycle prefill from the cycle-end review «ادامه»; cleared when the form closes. */
  const [createCyclePrefill, setCreateCyclePrefill] = useState<CreateCyclePrefill | null>(null);

  const [isTourOpen, setIsTourOpen] = useState<boolean>(() => {
    const ownerId = readSessionToken() ? getActiveAccountId() : null;
    return shouldAutoOpenTour({ cycles, tourSeen: isTourSeen(ownerId) });
  });

  // Wave 3: tour does not auto-open. Replay from settings still works.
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
  // A pending «شروع فصل» (possibly waiting on sign-in) keeps the promise screen out of the way.
  const isPromiseVisible = shouldShowPromiseScreen({ cycles, promiseSeen }) && !isCreateCycleModalOpen;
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

  // ADR-027 §7: signed out, «شروع فصل» shows sign-in first and continues to the form after it.
  const createCycleGate = resolveAccountGate({ requested: isCreateCycleModalOpen, signedIn: isSignedIn });

  /** Closing sign-in without signing in drops a «شروع فصل» that was waiting on it. */
  const handleCloseAuth = useCallback(
    (signedInNow: boolean) => {
      setIsAuthModalOpen(false);
      if (createCycleGate.showAuth && !signedInNow) setIsCreateCycleModalOpen(false);
    },
    [createCycleGate.showAuth]
  );

  useEffect(() => {
    if (!isAuthModalOpen) setAuthEntry('phone');
  }, [isAuthModalOpen]);

  // A request that began signed out: if the account turns out to have a real cycle
  // (it may arrive by sync after sign-in), the form is not what the person wanted.
  const createRequestedSignedOutRef = useRef(false);
  useEffect(() => {
    if (!isCreateCycleModalOpen) {
      createRequestedSignedOutRef.current = false;
      return;
    }
    if (!isSignedIn) {
      createRequestedSignedOutRef.current = true;
      return;
    }
    if (createRequestedSignedOutRef.current && hasRealCycle(cycles)) {
      createRequestedSignedOutRef.current = false;
      setIsCreateCycleModalOpen(false);
    }
  }, [isCreateCycleModalOpen, isSignedIn, cycles]);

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
    setMonthReviewCycleId(null);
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
    monthReviewCycleId !== null ||
    autopsyTargetLog !== null;

  return {
    createCycleGate,
    handleCloseAuth,
    autopsyTargetLog,
    setAutopsyTargetLog,
    isPaymentModalOpen,
    setIsPaymentModalOpen,
    isAuthModalOpen,
    setIsAuthModalOpen,
    authEntry,
    setAuthEntry,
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
    monthReviewCycleId,
    setMonthReviewCycleId,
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
