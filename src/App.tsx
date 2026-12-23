import React, { 
  useState, 
  useEffect, 
  useMemo, 
  useCallback, 
  useRef
} from 'react';
import { useReducedMotion } from 'motion/react';
import { pageMotion } from './shared/motion/presets';
import {
  Cycle,
  DailyLog,
  SystemSettings,
  UserProfile,
  AdminUserItem,
  OfflineQueueItem,
  SystemState
} from '../shared/types';
import { computeCycleMetrics, createEmptyCycleMetrics } from '../shared/engine/bushidoCalculations';
import { buildGoalFocusLookup, NO_GOAL_FOCUS } from '../shared/engine/dayFocus';
import { GoalFocusProvider } from './features/goals/GoalFocusContext';
import { isSampleCycle } from '../shared/engine/sampleData';
import { pickDefaultCycleId } from '../shared/engine/cycleSelection';
import { useAppReset } from './app/useAppReset';
import { useLogout } from './app/useLogout';
import { hydrateQueueFromIndexedDb } from './sync/offlineQueue/queueIdb';
import { resolveNightOwlCutoffHour } from '../shared/utils/dateUtils';
import { openLogicalTodayDate } from './shared/utils/logicalDayLock';
import { cycleEndDateFromStart, resolveCycleLengthDays } from '../shared/config/cycleConfig';
import {
  loadStoredSystemState,
  saveSystemStateDebounced,
  getActiveAccountId,
  normalizeUserId,
  transitionAccountState,
  safeGetSessionStorage,
  safeSetSessionStorage,
  safeRemoveSessionStorage
} from './sync/storageUtils';
import { getUnreplayableQueueItems, retryFailedQueueItems } from './sync/offlineQueueUtils';
import { verifyActiveAccount, applyReplayItemToActiveState } from './sync/directMutationUtils';
import { deriveIncompleteUnresolvedLogs } from '../shared/engine/incompleteAutopsy';
import {
  createSyncOrchestrator,
  SyncTrigger,
  SyncOrchestrator,
  SyncRunOutcome
} from './sync/syncOrchestrator';
import { AUTH_SESSION_EXPIRED_MESSAGE_FA, shouldSurfaceAuthFailure } from './sync/authFailureSurfacing';
import { useLiveSync } from './app/useLiveSync';
import {
  IMPERSONATOR_TOKEN_KEY,
  validateAdminTokenForExit,
  processExitImpersonationOutcome,
  executeLogoutDuringImpersonation
} from './sync/impersonationUtils';
import { Navbar } from './shared/components/layout/Navbar';
import { wipeAccountScopedLocalData } from './sync/logoutWipe';
import { ErrorBoundary } from './shared/components/feedback/ErrorBoundary';
import { useBodyScrollLock } from './shared/hooks/useBodyScrollLock';
import { useWindowSizeClass } from './shared/hooks/useWindowSizeClass';
import { prefersBottomNavigation } from './shared/layout/windowSizeClass';
import { Toast } from './shared/components/feedback/Toast';
import { useAppToasts } from './app/useAppToasts';
import { useAppLogActions } from './app/useAppLogActions';
import { useAppMission } from './app/useAppMission';
import { useAppCycleActions } from './app/useAppCycleActions';
import { useAppBootSync } from './app/useAppBootSync';
import { toPersianDigits } from '../shared/utils/numberUtils';
import { resolveTabFromPath, getPathForTab, shouldPushTab } from './app/routing/routerUtils';
import { AppImpersonationBanner } from './app/AppImpersonationBanner';
import { AppTabShell } from './app/AppTabShell';
import { AppModalHost } from './app/AppModalHost';
import { useAppKeyboardShortcuts } from './shared/hooks/useAppKeyboardShortcuts';
import { readSessionToken, writeSessionToken, clearSessionToken } from './shared/auth/sessionTokenStore';
import { configureAnalytics, emitAppOpenedIfNeeded, flushAnalytics } from './shared/analytics';
import { getClientBootFeatureFlags, isFeatureEnabled, type FeatureFlags } from '../shared/config/featureFlags';
import { useAppGoalsOrchestration } from './app/useAppGoalsOrchestration';
import { useAppModalWiring } from './app/useAppModalWiring';
import { canEndCycleEarly, type CycleEndDecision } from '../shared/engine/cycleEnd';
import { useAppCycleEnd } from './app/useAppCycleEnd';
import { useAppMonthReview } from './app/useAppMonthReview';
import { useAppShellRouting } from './app/useAppShellRouting';
import { useAppProfileActions } from './app/useAppProfileActions';
import { useReplayQuarantineNotices } from './app/replayQuarantine';
import { goalCreateRefusal } from './app/passGateClient';
import type { PassRequiredNotice } from './features/payment/PassRequiredDialog';
import { useGuideHints } from './app/useGuideHints';
import { usePaymentReturn } from './app/usePaymentReturn';


export default function App() {
  const [authToken, setAuthToken] = useState<string | null>(() => {
    return readSessionToken();
  });
  const [featureFlags, setFeatureFlags] = useState<FeatureFlags>(() => getClientBootFeatureFlags());

  const [impersonatingUser, setImpersonatingUser] = useState<AdminUserItem | null>(() => {
    try {
      const stored = safeGetSessionStorage('bushido_impersonating_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [impersonatorAdminToken, setImpersonatorAdminToken] = useState<string | null>(() => {
    return safeGetSessionStorage('bushido_impersonator_token');
  });

  const [systemState, setSystemState] = useState<{
    cycles: Cycle[];
    logs: DailyLog[];
    settings: SystemSettings;
    userProfile: UserProfile;
  }>(() => {
    const token = readSessionToken();
    const activeAcc = getActiveAccountId();
    return loadStoredSystemState(token ? activeAcc : null);
  });

  const [activeCycleId, setActiveCycleId] = useState<string>(() => pickDefaultCycleId(systemState.cycles,
    openLogicalTodayDate(resolveNightOwlCutoffHour(systemState.userProfile, systemState.settings))));

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    openLogicalTodayDate(
      resolveNightOwlCutoffHour(systemState.userProfile, systemState.settings)
    )
  );
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return resolveTabFromPath(window.location.pathname).tab;
    }
    return 'battlefield';
  });

  const navigateTab = useCallback((nextTab: string, options?: { replace?: boolean }) => {
    const replace = options?.replace ?? false;
    const safeTab =
      nextTab === 'goals' && !isFeatureEnabled(featureFlags, 'goals') ? 'battlefield' : nextTab;
    const targetPath = getPathForTab(safeTab);
    if (typeof window !== 'undefined') {
      const needsPush = shouldPushTab(window.location.pathname, safeTab);
      if (needsPush || replace) {
        const historyState = { tab: safeTab, inApp: true };
        if (replace) {
          window.history.replaceState(historyState, '', targetPath);
        } else {
          window.history.pushState(historyState, '', targetPath);
        }
      }
    }
    setActiveTab(safeTab);
  }, [featureFlags]);

  /** ADR-040 (الف۳): the pass gate's answer, shown in PassRequiredDialog; null when closed. */
  const [passRequired, setPassRequired] = useState<PassRequiredNotice | null>(null);
  const showPassRequired = useCallback(
    (messageFa: string, reason?: PassRequiredNotice['reason']) => setPassRequired({ messageFa, reason }),
    []
  );

  const {
    reviews,
    setReviews,
    goals,
    goalHabits,
    goalCheckins,
    goalHabitLinks,
    goalPillarLinks,
    goalsLoadState,
    setGoalsLoadState,
    continueGoalDraft,
    setContinueGoalDraft,
    goalsSetters,
    retryGoalsLoad,
    handleCreateReview,
    handleCreateGoal,
    handleUpdateGoal,
    handleArchiveGoal,
    handleAddGoalHabit,
    handleUpdateGoalHabit,
    handleToggleGoalHabitDone,
    handleMarkGoalHabitMissed,
    handleClearGoalHabitMissed,
    handleGoalEndDecide,
    handleLinkGoalHabit,
    handleUnlinkGoalHabit,
    handleLinkGoalPillar,
    handleUnlinkGoalPillar,
  } = useAppGoalsOrchestration({
    ownerId: systemState.userProfile?.id,
    authToken,
    navigateTab,
    getToday: () =>
      openLogicalTodayDate(resolveNightOwlCutoffHour(systemState.userProfile, systemState.settings)),
    goalPassRefusal: () => goalCreateRefusal(systemState.userProfile, systemState.cycles),
    // ADR-040: a calm dialog, not an error toast (الف۳).
    onPassRequired: showPassRequired,
  });

  const { toasts, showAppToast, pauseToast, resumeToast, dismissToast } = useAppToasts();

  const currentOwnerId = authToken ? (systemState.userProfile?.id || getActiveAccountId()) : null;

  // Session first-value state: tracks if user performed at least one habit tick in current session
  const [hasSessionFirstValue, setHasSessionFirstValue] = useState<boolean>(false);

  const {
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
    monthReviewCycleId,
    setMonthReviewCycleId,
    createCyclePrefill,
    setCreateCyclePrefill,
    isTourOpen,
    isAnyModalOpen,
    closeAllLayerModals,
    handleTourComplete,
    handleTourSkip,
    handleReplayTour,
    isPromiseVisible,
    canViewSample,
    handlePromiseStart,
    handlePromiseViewSample,
    reopenPromise,
    createCycleGate,
    handleCloseAuth,
  } = useAppModalWiring({
    currentOwnerId,
    isSignedIn: Boolean(authToken),
    cycles: systemState.cycles,
    navigateTab,
  });

  useAppShellRouting({
    activeTab,
    setActiveTab,
    featureFlags,
    navigateTab,
    onBrowserBackDismissLayers: closeAllLayerModals,
  });

  useBodyScrollLock(isResetConfirmOpen);

  // Adaptive Shell §4.3: Alt+1…4 / Alt+0 main destinations (skip while modals/inputs)
  useAppKeyboardShortcuts({
    onNavigate: navigateTab,
    enabled: !isAnyModalOpen,
    allowAdmin: Boolean(
      systemState.userProfile?.isAdmin || systemState.userProfile?.isSuperAdmin
    ),
  });

  useEffect(() => {
    const ownerId = systemState.userProfile?.id;
    if (!ownerId) return;
    void hydrateQueueFromIndexedDb(ownerId);
  }, [systemState.userProfile?.id]);

  const handleSelectDate = useCallback((newDate: string) => {
    setSelectedDate(newDate);

    // Auto switch active cycle if newDate falls into another cycle
    const matchedCycle = systemState.cycles.find(c => {
      const end = c.endDate || cycleEndDateFromStart(c.startDate, resolveCycleLengthDays(c));
      return newDate >= c.startDate && newDate <= end;
    });

    if (matchedCycle && matchedCycle.id !== activeCycleId) {
      setActiveCycleId(matchedCycle.id);
    }
  }, [systemState.cycles, activeCycleId]);

  // Debounced non-blocking async persistence scoped to active account
  useEffect(() => {
    saveSystemStateDebounced(systemState, systemState.userProfile?.id, 350);
  }, [systemState]);

  const activeAccountRef = useRef<string | null>(systemState.userProfile?.id || null);
  useEffect(() => {
    activeAccountRef.current = systemState.userProfile?.id || null;
  }, [systemState.userProfile?.id]);

  const authTokenRef = useRef<string | null>(authToken);
  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  // Product analytics: configure emitter from auth + opt-out + flags; never throws into UI.
  useEffect(() => {
    const signedIn = Boolean(authToken && systemState.userProfile?.id);
    configureAnalytics({
      isAuthenticated: signedIn,
      authToken,
      analyticsOptOut: Boolean(systemState.userProfile?.analyticsOptOut),
      featureFlags,
      appVersion: '1.0.1',
    });
    if (signedIn && !systemState.userProfile?.analyticsOptOut) {
      emitAppOpenedIfNeeded();
    }
  }, [
    authToken,
    systemState.userProfile?.id,
    systemState.userProfile?.analyticsOptOut,
    featureFlags,
  ]);

  const showAppToastRef = useRef(showAppToast);
  useEffect(() => {
    showAppToastRef.current = showAppToast;
  }, [showAppToast]);

  /** Dedupe rapid AUTH_REQUIRED / sync-auth-stop surfaces (toast spam). */
  const lastAuthSurfaceAtRef = useRef(0);

  const surfaceSessionExpired = useCallback((options?: { clearToken?: boolean }) => {
    const clearToken = options?.clearToken !== false;
    const now = Date.now();
    const recentlySurfaced = now - lastAuthSurfaceAtRef.current < 5000;

    if (clearToken) {
      clearSessionToken();
      authTokenRef.current = null;
      setAuthToken(null);
    }

    setIsAuthModalOpen(true);

    if (recentlySurfaced) return;
    lastAuthSurfaceAtRef.current = now;
    showAppToastRef.current(AUTH_SESSION_EXPIRED_MESSAGE_FA, 'error', 7000, {
      label: 'ورود',
      onClick: () => setIsAuthModalOpen(true)
    });
  }, []);

  const surfaceSessionExpiredRef = useRef(surfaceSessionExpired);
  useEffect(() => {
    surfaceSessionExpiredRef.current = surfaceSessionExpired;
  }, [surfaceSessionExpired]);

  const systemStateRef = useRef(systemState);
  useEffect(() => {
    systemStateRef.current = systemState;
  }, [systemState]);

  const latestLogsRef = useRef<DailyLog[]>(systemState.logs);
  useEffect(() => {
    latestLogsRef.current = systemState.logs;
  }, [systemState.logs]);

  const requestSyncRef = useRef<((trigger: SyncTrigger, targetOwnerId?: string | null, targetToken?: string | null, force?: boolean) => Promise<SyncRunOutcome>) | null>(null);

  const checkAndOfferQueueRepair = useCallback((ownerId?: string | null) => {
    const unreplayable = getUnreplayableQueueItems(ownerId);
    if (unreplayable.length > 0) {
      showAppToastRef.current(
        `${toPersianDigits(unreplayable.length)} مورد روی این دستگاه مانده و به سرور نرسیده است.`,
        'error',
        8000,
        {
          label: 'تلاش مجدد',
          onClick: () => {
            retryFailedQueueItems(ownerId);
            requestSyncRef.current?.('MANUAL_FORCE', ownerId, undefined, true);
          }
        }
      );
    }
  }, []);

  const { onItemFailure: handleAppItemFailure, flushAfterSync, remoteRefetchRef } = useReplayQuarantineNotices({
    activeAccountRef, setSystemState, latestLogsRef, showAppToastRef,
  });

  const handleAppItemSuccess = useCallback((item: OfflineQueueItem, serverResult?: any) => {
    if (!verifyActiveAccount(activeAccountRef.current, item.ownerId)) {
      return;
    }
    setSystemState(prev => {
      const nextState = applyReplayItemToActiveState(
        { cycles: prev.cycles, logs: prev.logs },
        item,
        serverResult
      );
      return {
        ...prev,
        cycles: nextState.cycles,
        logs: nextState.logs
      };
    });
  }, []);

  const handleAppSyncResult = useCallback((outcome: SyncRunOutcome) => {
    flushAfterSync(outcome.ownerId);

    // 401 mid-replay: prompt re-auth; queue items stay durable for post-login replay.
    if (shouldSurfaceAuthFailure(outcome)) {
      surfaceSessionExpiredRef.current();
      return;
    }

    // Successful background sync/replay and routine visibility refetch stay silent
    if (outcome.failedCount > 0) {
      checkAndOfferQueueRepair(activeAccountRef.current);
    } else if (outcome.status === 'FAILED') {
      showAppToastRef.current(
        'ارسال به سرور انجام نشد؛ اطلاعات روی این دستگاه ذخیره است.',
        'info',
        7000,
        {
          label: 'تلاش مجدد',
          onClick: () => {
            requestSyncRef.current?.('MANUAL_FORCE', outcome.ownerId, undefined, true);
          }
        }
      );
    } else if (outcome.status === 'SKIPPED_OFFLINE' && outcome.triggers.includes('MANUAL_FORCE')) {
      showAppToastRef.current(
        'دستگاه آفلاین است؛ اطلاعات اینجا ذخیره می‌ماند.',
        'info',
        6000,
        {
          label: 'تلاش مجدد',
          onClick: () => {
            requestSyncRef.current?.('MANUAL_FORCE', outcome.ownerId, undefined, true);
          }
        }
      );
    }
  }, [checkAndOfferQueueRepair, flushAfterSync]);

  const syncOrchestratorRef = useRef<SyncOrchestrator | null>(null);
  if (!syncOrchestratorRef.current) {
    // Single sync orchestrator gateway delegating to replayAccountOfflineQueue with full coalescing
    syncOrchestratorRef.current = createSyncOrchestrator({
      currentActiveAccountResolver: () => activeAccountRef.current,
      isOnlineResolver: () => typeof navigator === 'undefined' || navigator.onLine,
      defaultItemSuccessCallback: handleAppItemSuccess,
      defaultItemFailureCallback: handleAppItemFailure,
      defaultResultCallback: handleAppSyncResult
    });
  }
  const syncOrchestrator = syncOrchestratorRef.current;

  const requestSync = useCallback((
    trigger: SyncTrigger,
    targetOwnerId?: string | null,
    targetToken?: string | null,
    force = false
  ) => {
    const ownerId = targetOwnerId !== undefined ? targetOwnerId : activeAccountRef.current;
    const token = targetToken !== undefined ? targetToken : (authTokenRef.current || readSessionToken());

    return syncOrchestrator.requestSync({
      trigger,
      targetOwnerId: ownerId,
      targetToken: token,
      force,
      currentActiveAccountResolver: () => activeAccountRef.current,
      onItemSuccess: handleAppItemSuccess,
      onItemFailure: handleAppItemFailure,
      onResult: handleAppSyncResult
    });
  }, [syncOrchestrator, handleAppItemSuccess, handleAppItemFailure, handleAppSyncResult]);

  useEffect(() => {
    requestSyncRef.current = requestSync;
  }, [requestSync]);

  const { handleUpdateLog, isLogWriteBusy } = useAppLogActions({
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
  });

  const { lastRemotePullTimestampRef } = useAppBootSync({
    authToken,
    setAuthToken,
    authTokenRef,
    activeAccountRef,
    featureFlags,
    setFeatureFlags,
    systemState,
    systemStateRef,
    setSystemState,
    latestLogsRef,
    setActiveCycleId,
    setReviews,
    goalsSetters,
    setGoalsLoadState,
    setIsAuthModalOpen,
    showAppToastRef,
    requestSync,
    checkAndOfferQueueRepair,
    isLogWriteBusy,
    remoteRefetchRef,
  });

  const currentCycle = useMemo(() => {
    return systemState.cycles.find(c => c.id === activeCycleId) || systemState.cycles[0] || null;
  }, [systemState.cycles, activeCycleId]);

  const nightOwlCutoffHour = useMemo(
    () => resolveNightOwlCutoffHour(systemState.userProfile, systemState.settings),
    [systemState.userProfile?.nightOwlCutoffHour, systemState.settings?.nightOwlCutoffHour]
  );

  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const bump = () => setClockTick((n) => n + 1);
    document.addEventListener('visibilitychange', bump);
    window.addEventListener('focus', bump);
    return () => {
      document.removeEventListener('visibilitychange', bump);
      window.removeEventListener('focus', bump);
    };
  }, []);

  const logicalToday = openLogicalTodayDate(nightOwlCutoffHour);
  void clockTick;

  const emptyMetrics = useMemo(() => createEmptyCycleMetrics(), []);

  const goalsEnabled = isFeatureEnabled(featureFlags, 'goals');
  const goalFocus = useMemo(
    () =>
      goalsEnabled
        ? buildGoalFocusLookup(
            { goals, habits: goalHabits, links: goalHabitLinks, checkins: goalCheckins },
            logicalToday
          )
        : NO_GOAL_FOCUS,
    [goalsEnabled, goals, goalHabits, goalHabitLinks, goalCheckins, logicalToday]
  );

  const cycleMetrics = useMemo(() => {
    if (!currentCycle) return emptyMetrics;
    return computeCycleMetrics(currentCycle, systemState.logs, systemState.cycles, logicalToday, goalFocus);
  }, [currentCycle, systemState.logs, systemState.cycles, logicalToday, goalFocus, emptyMetrics]);

  // Authoritative list of all past unresolved debt logs in the active cycle for autopsy modal, carousel and navbar
  const incompleteUnresolvedLogs: DailyLog[] = useMemo(() => {
    return deriveIncompleteUnresolvedLogs(currentCycle, systemState.logs, logicalToday);
  }, [currentCycle, systemState.logs, logicalToday]);

  // A purchase opens months of the running season on the server (ADR-047 §3).
  const refreshSeasons = useCallback(() => void remoteRefetchRef.current(true), [remoteRefetchRef]);
  const {
    handleUpdateUserProfile,
    handleUpgradeSuccess,
    handleRefreshUserProfile,
  } = useAppProfileActions({
    authToken,
    userProfile: systemState.userProfile,
    setSystemState,
    activeAccountRef,
    showAppToast,
    requestSync,
    surfaceSessionExpired,
    refreshSeasons,
  });

  const { handleUpdateCycle, handleDeleteCycle, handleCreateNewCycle } = useAppCycleActions({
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
    onPassRequired: showPassRequired,
    refreshPass: handleRefreshUserProfile,
  });

  const {
    seasonEnd,
    continuedMission,
    isSeasonMissionPending,
    rememberContinuedSeason,
    handleCreateSeason,
    handleQuickAddMission,
  } = useAppMission({
    ownerId: currentOwnerId,
    logicalToday,
    cycles: systemState.cycles,
    goals,
    goalHabits,
    goalHabitLinks,
    goalPillarLinks,
    isContinuing: createCyclePrefill !== null,
    createCycle: handleCreateNewCycle,
    createGoal: handleCreateGoal,
    addHabit: handleAddGoalHabit,
    setContinueGoalDraft,
    showAppToast,
  });

  const guideHints = useGuideHints({
    authToken, profile: authToken ? systemState.userProfile ?? null : null,
    cycle: currentCycle, logicalToday,
    openGuide: () => navigateTab('bootcamp'),
    showAppToast,
    saveLog: handleUpdateLog,
  });
  const { returnedAuthority, closePayment } = usePaymentReturn({
    isSignedIn: Boolean(authToken),
    userProfile: systemState.userProfile,
    setPaymentOpen: setIsPaymentModalOpen,
    setAuthOpen: setIsAuthModalOpen,
    onUpgradeSuccess: handleUpgradeSuccess,
    showToast: showAppToast,
  });

  // ADR-031: live updates from other tabs and devices.
  useLiveSync({
    authToken, featureFlags, activeAccountRef, authTokenRef, remoteRefetchRef, setReviews, goalsSetters,
    refreshProfile: handleRefreshUserProfile,
  });

  const {
    earlyEndCycle, earlyEndMonthEnd, handleRequestEarlyEnd, handleConfirmEarlyEnd,
    cycleEndReviewCycle, cycleEndSavedReview, handleCycleEndDecide,
  } = useAppCycleEnd({
    cycles: systemState.cycles,
    reviews,
    logicalToday,
    earlyEndRequest,
    setEarlyEndRequest,
    cycleEndReviewCycleId,
    setCycleEndReviewCycleId,
    setCreateCyclePrefill,
    setIsCreateCycleModalOpen,
    setIsCycleSettingsOpen,
    onUpdateCycle: handleUpdateCycle,
    onCreateReview: handleCreateReview,
    onStop: () => {
      navigateTab('battlefield');
      setSelectedDate(logicalToday);
    },
  });
  const decideCycleEnd = useCallback((cycle: Cycle, decision: CycleEndDecision, note?: string) => {
    rememberContinuedSeason(decision === 'continue' ? cycle : null);
    handleCycleEndDecide(cycle, decision, note);
  }, [rememberContinuedSeason, handleCycleEndDecide]);
  const { monthReview, openSeasonReview } = useAppMonthReview({
    ownerId: currentOwnerId, authToken, userProfile: systemState.userProfile, cycles: systemState.cycles,
    logs: systemState.logs, reviews, goalHabits, goalFocus, logicalToday,
    cycleId: monthReviewCycleId, setCycleId: setMonthReviewCycleId, setCycleEndReviewCycleId, setSystemState, activeAccountRef,
    onCreateReview: handleCreateReview, onCycleEndDecide: decideCycleEnd, onRequestEarlyEnd: handleRequestEarlyEnd,
    onOpenCycleSettings: () => setIsCycleSettingsOpen(true),
    onOpenPayment: () => setIsPaymentModalOpen(true), onOpenReminder: () => navigateTab('settings'),
    onAuthRequired: () => setIsAuthModalOpen(true),
    refreshPass: handleRefreshUserProfile, requestSync, showAppToast,
  });

  const handleUpdateSettings = useCallback(async (updatedSettings: SystemSettings) => {
    setSystemState(prev => ({
      ...prev,
      settings: updatedSettings
    }));
  }, []);

  const handleResetData = () => {
    setIsResetConfirmOpen(true);
  };

  const { isResetting, handleConfirmReset } = useAppReset({
    authToken,
    currentOwnerId,
    userProfile: systemState.userProfile,
    applyFreshState: useCallback((freshState: SystemState, nextActiveCycleId: string) => {
      setSystemState(freshState);
      setActiveCycleId(nextActiveCycleId);
      setSelectedDate(openLogicalTodayDate(resolveNightOwlCutoffHour(freshState.userProfile, freshState.settings)));
    }, []),
    clearInMemoryRecords: useCallback(() => {
      setReviews([]);
      goalsSetters.setGoals([]);
      goalsSetters.setGoalHabits([]);
      goalsSetters.setGoalCheckins([]);
      goalsSetters.setGoalHabitLinks([]);
      goalsSetters.setGoalPillarLinks([]);
    }, [setReviews, goalsSetters]),
    reopenPromise,
    closeConfirm: useCallback(() => setIsResetConfirmOpen(false), [setIsResetConfirmOpen]),
    showToast: showAppToast,
  });

  const handleAuthSuccess = (token: string, user: UserProfile) => {
    safeRemoveSessionStorage('bushido_explicit_logout');
    writeSessionToken(token);
    setAuthToken(token);

    const transition = transitionAccountState({
      currentSystemState: systemState,
      targetUserId: user.id,
      targetUserProfile: user
    });
    setSystemState(transition.nextState);
    if (transition.nextState.cycles.length > 0) {
      setActiveCycleId(transition.nextActiveCycleId);
    }
    showAppToast(`با موفقیت وارد حساب «${user.name || 'کاربر'}» شدید.`);
    // Explicit binding: Replay verified target user queue through single orchestrator gateway
    activeAccountRef.current = user.id;
    authTokenRef.current = token;
    requestSync('AUTH_SUCCESS', user.id, token);
  };

  const handleQuickLogin = async (role: 'admin' | 'test_user') => {
    try {
      safeRemoveSessionStorage('bushido_explicit_logout');
      const res = await fetch('/api/auth/quick-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
      });
      const data = await res.json();
      if (res.ok && data.token && data.user) {
        writeSessionToken(data.token);
        setAuthToken(data.token);
        const transition = transitionAccountState({
          currentSystemState: systemState,
          targetUserId: data.user.id,
          targetUserProfile: {
            ...data.user,
            isAdmin: Boolean(data.user.isAdmin)
          }
        });
        setSystemState(transition.nextState);
        if (transition.nextState.cycles.length > 0) {
          setActiveCycleId(transition.nextActiveCycleId);
        }
        showAppToast(role === 'admin' ? 'به‌عنوان مدیر وارد شدی.' : 'به عنوان کاربر تستی وارد شدید.');
        // Explicit binding: Replay verified target user queue through single orchestrator gateway
        activeAccountRef.current = data.user.id;
        authTokenRef.current = data.token;
        requestSync('QUICK_LOGIN_SUCCESS', data.user.id, data.token);
      } else {
        showAppToast(data.messageFa || data.error || 'ورود سریع در این محیط غیرفعال است.', 'error');
      }
    } catch (e) {
      console.error('Quick login error:', e);
      showAppToast('ارتباط با سرور برقرار نشد؛ لطفاً اتصال اینترنت را بررسی کنید.', 'error');
    }
  };

  const handleImpersonateUser = async (targetUser: AdminUserItem) => {
    try {
      const currentToken = authToken || readSessionToken();
      if (!currentToken) return;

      const res = await fetch('/api/admin/impersonate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${currentToken}`
        },
        body: JSON.stringify({ targetUserId: targetUser.id })
      });

      const data = await res.json();
      if (res.ok && data.token && data.user) {
        setImpersonatorAdminToken(currentToken);
        setImpersonatingUser(targetUser);
        safeSetSessionStorage('bushido_impersonator_token', currentToken);
        safeSetSessionStorage('bushido_impersonating_user', JSON.stringify(targetUser));
        writeSessionToken(data.token);
        setAuthToken(data.token);
        const transition = transitionAccountState({
          currentSystemState: systemState,
          targetUserId: data.user.id,
          targetUserProfile: {
            ...data.user,
            isAdmin: Boolean(data.user.isAdmin)
          }
        });
        setSystemState(transition.nextState);
        if (transition.nextState.cycles.length > 0) {
          setActiveCycleId(transition.nextActiveCycleId);
        }
        navigateTab('battlefield');
        showAppToast(`در حال شبیه‌سازی و مشاهده سامانه از دید: «${data.user.name}»`);
        // Explicit binding: Replay target user's queue through single orchestrator gateway
        activeAccountRef.current = data.user.id;
        authTokenRef.current = data.token;
        requestSync('IMPERSONATION_START', data.user.id, data.token);
      } else {
        showAppToast(data.messageFa || data.error || 'خطا در سوییچ به کاربر');
      }
    } catch (e) {
      console.error('Impersonate user error:', e);
      showAppToast('دریافت اطلاعات از سرور انجام نشد؛ لطفاً اتصال اینترنت را بررسی کنید.', 'error');
    }
  };

  const handleExitImpersonation = async () => {
    const adminToken = impersonatorAdminToken || safeGetSessionStorage(IMPERSONATOR_TOKEN_KEY);
    if (!adminToken) return;

    // 1. Read saved Admin token & validate through /api/auth/me BEFORE modifying local state
    const outcome = await validateAdminTokenForExit(adminToken);
    const result = processExitImpersonationOutcome(outcome, systemState);

    if (result.action === 'SUCCESS_TRANSITION') {
      // 2. Validation succeeds:
      // - Transition back to verified Admin account
      // - Replace active token
      // - Clear impersonation metadata
      // - Replay only Admin queue
      // - Display success
      setAuthToken(result.newAuthToken!);
      setImpersonatingUser(null);
      setImpersonatorAdminToken(null);
      if (result.nextSystemState) {
        setSystemState(result.nextSystemState);
      }
      if (result.nextActiveCycleId) {
        setActiveCycleId(result.nextActiveCycleId);
      }

      if (outcome.status === 'SUCCESS') {
        // Replay only the Admin's own queue through single orchestrator gateway
        activeAccountRef.current = outcome.adminUser.id;
        authTokenRef.current = outcome.adminToken;
        requestSync('IMPERSONATION_EXIT', outcome.adminUser.id, outcome.adminToken);

        // Notify server of exit for audit trail (non-authoritative metadata)
        fetch('/api/admin/impersonate/exit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${outcome.adminToken}`
          },
          body: JSON.stringify({ targetUserId: impersonatingUser?.id || null })
        }).catch(() => {});
      }

      navigateTab('admin');
      showAppToast(result.messageFa);
      return;
    }

    if (result.action === 'REVOKED_SIGN_OUT') {
      // Validation fails due to confirmed auth rejection or invalid Admin identity:
      // - Do NOT display a success message
      // - Clear unsafe authentication and impersonation state
      // - Return to a signed-out state
      // - Require authentication again
      activeAccountRef.current = null;
      authTokenRef.current = null;
      syncOrchestrator.cancelPendingSync();
      setAuthToken(null);
      setImpersonatingUser(null);
      setImpersonatorAdminToken(null);
      if (result.nextSystemState) {
        setSystemState(result.nextSystemState);
      }
      if (result.nextActiveCycleId) {
        setActiveCycleId(result.nextActiveCycleId);
      }

      setIsAuthModalOpen(true);
      showAppToast(result.messageFa);
      return;
    }

    // For PRESERVE_RETRYABLE (TEMPORARY_SERVER_ERROR and NETWORK_ERROR) or NO_OP:
    // - Do NOT destroy the only recoverable Admin token prematurely
    // - Do NOT clear impersonation metadata
    // - Do NOT change active account
    // - Do NOT claim that exit succeeded
    // - Show a retryable Persian error message
    showAppToast(result.messageFa);
  };

  const leaveAccount = () => {
    const outgoingOwnerId = normalizeUserId(systemState.userProfile?.id);
    void flushAnalytics();
    configureAnalytics({
      isAuthenticated: false,
      authToken: null,
      analyticsOptOut: false,
      featureFlags,
    });
    activeAccountRef.current = null;
    authTokenRef.current = null;
    lastRemotePullTimestampRef.current = 0;
    syncOrchestrator.cancelPendingSync();
    clearSessionToken();
    void fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    const transition = executeLogoutDuringImpersonation(systemState);
    wipeAccountScopedLocalData(outgoingOwnerId);
    setAuthToken(null);
    setImpersonatingUser(null);
    setImpersonatorAdminToken(null);
    setSystemState(transition.nextState);
    setActiveCycleId(transition.nextActiveCycleId);
    setIsAuthModalOpen(false);
    showAppToast('از حساب خارج شدی.');
  };

  const { handleLogout, unsentAtLogout, cancelLogout, confirmLogout } = useLogout({
    getOwnerId: () => normalizeUserId(systemStateRef.current.userProfile?.id),
    getToken: () => authTokenRef.current || readSessionToken(),
    sendWaiting: (ownerId, token) => requestSync('MANUAL_FORCE', ownerId, token, true),
    leaveAccount,
  });

  const dashboardAllTimeSettings = useMemo(() => ({
    allTimeMaxStreak: systemState.settings?.allTimeMaxStreak ?? 0,
    allTimeMaxMasteryDays: systemState.settings?.allTimeMaxMasteryDays ?? 0,
    allTimeMaxStandardDays: systemState.settings?.allTimeMaxStandardDays ?? 0,
  }), [
    systemState.settings?.allTimeMaxStreak,
    systemState.settings?.allTimeMaxMasteryDays,
    systemState.settings?.allTimeMaxStandardDays
  ]);

  const handleDashboardSelectDate = useCallback((d: string) => {
    handleSelectDate(d);
    navigateTab('battlefield');
  }, [handleSelectDate, navigateTab]);

  const handleDashboardNavigateTab = useCallback((tab: string) => {
    navigateTab(tab);
  }, [navigateTab]);

  const shouldReduceMotion = useReducedMotion();
  const sizeClass = useWindowSizeClass();
  const compactChrome = prefersBottomNavigation(sizeClass);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.sizeClass = sizeClass;
    return () => {
      delete document.documentElement.dataset.sizeClass;
    };
  }, [sizeClass]);

  const pageMotionProps = useMemo(
    () => pageMotion(Boolean(shouldReduceMotion)),
    [shouldReduceMotion]
  );

  return (
    <ErrorBoundary>
      <GoalFocusProvider value={goalFocus}>
      <div
        className="min-h-dvh surface-z0 text-role-primary flex flex-col w-full max-w-full "
        data-size-class={sizeClass}
      >
        {/* Skip Link for direct keyboard navigation to main content */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:layer-skip-link focus:px-4 focus:py-3 focus:text-canvas-root focus:font-bold focus:text-xs focus:radius-control focus:shadow-raised focus-ring-tactical transition-none"
        >
          پرش به محتوای اصلی
        </a>

        {impersonatingUser && (
          <AppImpersonationBanner
            impersonatingUser={impersonatingUser}
            onExitImpersonation={handleExitImpersonation}
          />
        )}

        <Navbar
          activeTab={activeTab}
          onSelectTab={navigateTab}
          cycles={systemState.cycles}
          currentCycle={currentCycle}
          onSelectCycle={c => setActiveCycleId(c.id)}
          metrics={cycleMetrics}
          incompleteUnresolvedCount={incompleteUnresolvedLogs.length}
          settings={systemState.settings}
          userProfile={systemState.userProfile}
          featureFlags={featureFlags}
          onOpenPaymentModal={() => setIsPaymentModalOpen(true)}
          onOpenNewCycleModal={() => setIsCreateCycleModalOpen(true)}
          // No header delete: one path, «سوابق» + named confirm (docs/reference/09 D9).
          onOpenIncompleteAutopsy={() => {
            if (incompleteUnresolvedLogs.length > 0) {
              setAutopsyTargetLog(incompleteUnresolvedLogs[0]);
            } else {
              navigateTab('battlefield');
            }
          }}
        />

        <AppTabShell
          activeTab={activeTab}
          pageMotion={pageMotionProps}
          compactChrome={compactChrome}
          currentCycle={currentCycle}
          cycleMetrics={cycleMetrics}
          logs={systemState.logs}
          cycles={systemState.cycles}
          reviews={reviews}
          goals={goals}
          goalHabits={goalHabits}
          goalCheckins={goalCheckins}
          goalLinks={{
            links: goalHabitLinks,
            pillarLinks: goalPillarLinks,
            pillarLogs: systemState.logs,
            onLinkHabit: handleLinkGoalHabit,
            onUnlinkHabit: handleUnlinkGoalHabit,
            onLinkPillar: handleLinkGoalPillar,
            onUnlinkPillar: handleUnlinkGoalPillar,
          }}
          goalsLoadState={goalsLoadState}
          selectedDate={selectedDate}
          logicalToday={logicalToday}
          nightOwlCutoffHour={nightOwlCutoffHour}
          featureFlags={featureFlags}
          ownerId={systemState.userProfile?.id || null}
          // The kept goal reopens once the pass dialog and what it leads to are gone: opened under them, Escape would close the form and lose it.
          continueGoalDraft={passRequired || isPaymentModalOpen || isCreateCycleModalOpen ? null : continueGoalDraft}
          onContinueGoalDraftConsumed={() => setContinueGoalDraft(null)}
          onRetryGoalsLoad={retryGoalsLoad}
          dashboardAllTimeSettings={dashboardAllTimeSettings}
          userProfile={systemState.userProfile}
          settings={systemState.settings}
          authToken={authToken}
          onSelectDate={handleSelectDate}
          onUpdateLog={handleUpdateLog}
          onOpenAutopsy={log => setAutopsyTargetLog(log)}
          onNavigateToArchives={() => navigateTab('archives')}
          onOpenCreateCycle={() => setIsCreateCycleModalOpen(true)}
          onNavigateToHabitsGuide={() => navigateTab('help')}
          onUpdateCycle={handleUpdateCycle}
          onCreateReview={handleCreateReview}
          onOpenCycleSettings={() => setIsCycleSettingsOpen(true)}
          onOpenCycleEndReview={openSeasonReview}
          onOpenMonthReview={setMonthReviewCycleId}
          onRequestEarlyEnd={handleRequestEarlyEnd}
          onCreateGoal={handleCreateGoal}
          onUpdateGoal={handleUpdateGoal}
          onArchiveGoal={handleArchiveGoal}
          onAddGoalHabit={handleAddGoalHabit}
          onUpdateGoalHabit={handleUpdateGoalHabit}
          onToggleGoalHabitDone={handleToggleGoalHabitDone}
          onMarkGoalHabitMissed={handleMarkGoalHabitMissed}
          onClearGoalHabitMissed={handleClearGoalHabitMissed}
          onNavigateToGoals={() => navigateTab('goals')}
          onQuickAddMission={isSeasonMissionPending ? undefined : handleQuickAddMission}
          seasonEnd={seasonEnd}
          onGoalEndDecide={handleGoalEndDecide}
          guideLesson={guideHints.guideLesson}
          requestedGuideDay={guideHints.requestedGuideDay}
          onGuideDayShown={guideHints.onGuideDayShown}
          onDashboardSelectDate={handleDashboardSelectDate}
          onDashboardNavigateTab={handleDashboardNavigateTab}
          onSelectCycle={c => setActiveCycleId(c.id)}
          onDeleteCycle={handleDeleteCycle}
          onUpdateUserProfile={handleUpdateUserProfile}
          onUpdateSettings={handleUpdateSettings}
          onOpenPaymentModal={() => setIsPaymentModalOpen(true)}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          isSignedIn={Boolean(authToken)}
          onQuickLogin={handleQuickLogin}
          onLogout={handleLogout}
          onResetData={handleResetData}
          onNavigateToAdmin={() => navigateTab('admin')}
          onNavigateToBootcamp={() => navigateTab('bootcamp')}
          onReplayTour={handleReplayTour}
          onShowToast={showAppToast}
          onNavigateBackFromAdmin={() => navigateTab('profile')}
          onImpersonateUser={handleImpersonateUser}
          onRefreshUserProfile={handleRefreshUserProfile}
        />

        <Toast toasts={toasts} onDismiss={dismissToast} onPause={pauseToast} onResume={resumeToast} />

        <AppModalHost
          autopsyTargetLog={autopsyTargetLog}
          incompleteUnresolvedLogs={incompleteUnresolvedLogs}
          currentCycle={currentCycle}
          cycles={systemState.cycles}
          isPaymentModalOpen={isPaymentModalOpen}
          returnedPaymentAuthority={returnedAuthority}
          passRequired={passRequired}
          onClosePassRequired={() => setPassRequired(null)}
          onSeePassesFromPassRequired={() => {
            setPassRequired(null);
            setIsPaymentModalOpen(true);
          }}
          onStartSeasonFromPassRequired={() => {
            setPassRequired(null);
            setIsCreateCycleModalOpen(true);
          }}
          isAuthModalOpen={isAuthModalOpen || createCycleGate.showAuth}
          isCreateCycleModalOpen={createCycleGate.showForm}
          isDisciplineRulesOpen={isDisciplineRulesOpen}
          isResetConfirmOpen={isResetConfirmOpen}
          isTourOpen={isTourOpen}
          activeTab={activeTab}
          isAnyModalOpen={isAnyModalOpen}
          userProfile={systemState.userProfile}
          nightOwlCutoffHour={nightOwlCutoffHour}
          featureFlags={featureFlags}
          previousMeaning={
            systemState.cycles
              .filter((c) => !isSampleCycle(c))
              .slice()
              .sort((a, b) => b.startDate.localeCompare(a.startDate))[0]?.targetTheme || null
          }
          currentOwnerId={currentOwnerId}
          hasSessionFirstValue={hasSessionFirstValue}
          onSelectAutopsyLog={nextLog => setAutopsyTargetLog(nextLog)}
          onSaveAutopsyLog={guideHints.saveAutopsyLog}
          onCloseAutopsy={() => setAutopsyTargetLog(null)}
          onClosePayment={closePayment}
          onOpenReminder={() => { closePayment(); navigateTab('settings'); }}
          onUpgradeSuccess={handleUpgradeSuccess}
          // AuthModal calls onClose right after onAuthSuccess; the ref is already set then.
          onCloseAuth={() => handleCloseAuth(Boolean(authTokenRef.current))}
          onAuthSuccess={handleAuthSuccess}
          unsentAtLogout={unsentAtLogout}
          onCancelLogout={cancelLogout}
          onConfirmLogout={confirmLogout}
          onCloseCreateCycle={() => {
            setIsCreateCycleModalOpen(false);
            setCreateCyclePrefill(null);
          }}
          onCreateCycle={handleCreateSeason}
          onOpenDisciplineRules={() => setIsDisciplineRulesOpen(true)}
          onCloseDisciplineRules={() => setIsDisciplineRulesOpen(false)}
          onCloseResetConfirm={() => setIsResetConfirmOpen(false)}
          isCycleSettingsOpen={isCycleSettingsOpen}
          onCloseCycleSettings={() => setIsCycleSettingsOpen(false)}
          onUpdateCycle={handleUpdateCycle}
          showToast={showAppToast}
          onConfirmReset={handleConfirmReset}
          isResetting={isResetting}
          isSignedIn={Boolean(authToken)}
          onTourComplete={handleTourComplete}
          onTourSkip={handleTourSkip}
          promise={{ visible: isPromiseVisible, canViewSample, onStart: handlePromiseStart, onViewSample: handlePromiseViewSample }}
          createCyclePrefill={createCyclePrefill}
          missionPrefill={continuedMission}
          canEndCurrentCycleEarly={Boolean(currentCycle && canEndCycleEarly(currentCycle, logicalToday))}
          onRequestEarlyEnd={(cycleId) => handleRequestEarlyEnd({ cycleId })}
          earlyEndCycle={earlyEndCycle}
          onCancelEarlyEnd={() => setEarlyEndRequest(null)}
          onConfirmEarlyEnd={handleConfirmEarlyEnd}
          cycleEndReviewCycle={cycleEndReviewCycle}
          cycleEndSavedReview={cycleEndSavedReview}
          goals={goalsEnabled ? goals : []}
          logs={systemState.logs}
          logicalToday={logicalToday}
          onCloseCycleEndReview={() => setCycleEndReviewCycleId(null)}
          onCycleEndDecide={decideCycleEnd}
          reviews={reviews}
          earlyEndMonthEnd={earlyEndMonthEnd}
          monthReview={monthReview}
        />
      </div>
      </GoalFocusProvider>
    </ErrorBoundary>
  );
}
