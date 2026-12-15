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
  SystemState,
} from './types';
import { createInitialSystemState, GUEST_USER_PROFILE } from './data/initialData';
import { computeCycleMetrics, createEmptyCycleMetrics, computeDailyProperties, resolveInheritedStreakForStart } from './engine/bushidoCalculations';
import { isSampleCycle, clearSampleRecords } from './engine/sampleData';
import { pickDefaultCycleId } from './engine/cycleSelection';
import { isSampleReadOnly } from './engine/firstRun';
import { useAppReset } from './app/useAppReset';
import { clearCreateCycleDraft, writeCreateCycleDraft } from './features/cycles/createCycleDraft';
import { getLogicalTodayDate, addDaysToDate, resolveNightOwlCutoffHour } from './shared/utils/dateUtils';
import { cycleEndDateFromStart, resolveCycleLengthDays, DEFAULT_CYCLE_LENGTH_DAYS } from './config/cycleConfig';
import { applyAccentTheme } from './shared/utils/themeUtils';
import { 
  loadStoredSystemState, 
  saveSystemStateDebounced, 
  flushPendingStorageSave, 
  cancelPendingStorageSave,
  getScopedStorageKey,
  getScopedDemoConsumedKey,
  getActiveAccountId,
  setActiveAccountId,
  normalizeUserId,
  transitionAccountState,
  resetAccountState,
  safeGetLocalStorage,
  safeSetLocalStorage,
  safeRemoveLocalStorage,
  safeGetSessionStorage,
  safeSetSessionStorage,
  safeRemoveSessionStorage,
  resolveBackendSyncDecision,
  migrateLegacyGlobalQueue,
  enqueueOfflineMutation,
  normalizeQueueOwner,
  isGuestQueueOwner,
  shouldQueueOfflineMutation
} from './sync/storageUtils';
import {
  getOfflineQueue,
  parseSafeConflictDetails,
  recordClientConflict,
  getRuntimeInFlightCount,
  getUnreplayableQueueItems,
  retryFailedQueueItems
} from './sync/offlineQueueUtils';
import {
  applyOptimisticLogUpdate,
  rollbackOptimisticLogUpdate,
  applyOptimisticCycleUpdate,
  rollbackOptimisticCycleUpdate,
  rollbackOptimisticCycleDelete,
  rollbackOptimisticCycleCreate,
  prepareDirectLogPayload,
  prepareDirectCyclePayload,
  verifyActiveAccount,
  safeMergeReconciledLogs,
  safeMergeReconciledCycles,
  applyReplayItemToActiveState,
  executeDirectDailyLogMutation,
  executeDirectCreateCycleMutation,
  executeDirectUpdateCycleMutation,
  executeDirectDeleteCycleMutation
} from './sync/directMutationUtils';
import {
  deriveIncompleteUnresolvedLogs,
  convertVirtualIncompleteLogForMutation
} from './features/autopsy/incompleteAutopsyUtils';
import { reconcileBootState } from './sync/syncReconciliation';
import { emitSyncDiagnostic } from './sync/syncDiagnostics';
import { 
  createSyncOrchestrator, 
  SyncTrigger, 
  SyncOrchestrator,
  SyncRunOutcome,
  bindBootAuthAndRequestSync
} from './sync/syncOrchestrator';
import {
  AUTH_SESSION_EXPIRED_MESSAGE_FA,
  shouldSurfaceAuthFailure,
  isAuthRequiredMutationStatus
} from './sync/authFailureSurfacing';
import {
  performVisibilityRefetch,
  setupVisibilityRefetchListeners,
  type VisibilityRefetchOutcome
} from './sync/visibilitySyncUtils';
import { getDataWritesInFlight } from './sync/liveSync';
import { useLiveSync } from './app/useLiveSync';
import {
  IMPERSONATOR_TOKEN_KEY,
  IMPERSONATING_USER_KEY,
  validateAdminTokenForExit,
  processExitImpersonationOutcome,
  buildExitImpersonationSuccessState,
  buildExitImpersonationRevokedState,
  executeLogoutDuringImpersonation
} from './sync/impersonationUtils';
import { Navbar } from './shared/components/layout/Navbar';
import { markFirstValueAchieved } from './sync/storageUtils';
import { ErrorBoundary } from './shared/components/feedback/ErrorBoundary';
import { useBodyScrollLock } from './shared/hooks/useBodyScrollLock';
import { useWindowSizeClass } from './shared/hooks/useWindowSizeClass';
import { prefersBottomNavigation } from './shared/layout/windowSizeClass';
import { Toast, ToastItem, ToastType } from './shared/components/feedback/Toast';
import { resolveToastDuration, remainingAfterPause } from './shared/components/feedback/toastTiming';
import { toPersianDigits } from './shared/utils/numberUtils';
import { resolveTabFromPath, getPathForTab, shouldPushTab } from './app/routing/routerUtils';
import { AppImpersonationBanner } from './app/AppImpersonationBanner';
import { AppTabShell } from './app/AppTabShell';
import { AppModalHost } from './app/AppModalHost';
import { useAppKeyboardShortcuts } from './shared/hooks/useAppKeyboardShortcuts';
import {
  readSessionToken,
  writeSessionToken,
  clearSessionToken
} from './shared/auth/sessionTokenStore';
import {
  configureAnalytics,
  emitAppOpenedIfNeeded,
  flushAnalytics,
} from './shared/analytics';
import {
  getClientBootFeatureFlags,
  isFeatureEnabled,
  type FeatureFlags,
} from './config/featureFlags';
import './styles/tokens.css';
import { useAppGoalsOrchestration } from './app/useAppGoalsOrchestration';
import { useAppModalWiring } from './app/useAppModalWiring';
import { canEndCycleEarly } from './engine/cycleEnd';
import { useAppCycleEnd } from './app/useAppCycleEnd';
import { useAppShellRouting } from './app/useAppShellRouting';
import { isDevBuild, shouldAttemptBootQuickLogin } from './app/bootAutoLogin';
import { createKeyedLatestWriter } from './sync/keyedLatestWriter';

/** Persian copy for the rare day-log write failures that cannot be absorbed (ADR-030 §1). */
const LOG_WRITE_COPY = {
  storageFailed: 'این دستگاه جای ذخیره ندارد؛ تیک ثبت نشد.',
  retry: 'ثبت این روز هماهنگ نشد؛ دوباره بزن.',
  otherDevice: 'این روز روی دستگاه دیگری هم تغییر کرد؛ وضعیت تازه آمد.',
  missing: 'این روز یا چرخه‌اش دیگر وجود ندارد.',
  rejected: 'این تغییر پذیرفته نشد.',
} as const;
import {
  hydrateGoalsBundle,
  resolveGoalsLoadStateAfterFailure,
} from './app/goalsLoadHelpers';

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
    getLogicalTodayDate(resolveNightOwlCutoffHour(systemState.userProfile, systemState.settings))));

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getLogicalTodayDate(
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
      getLogicalTodayDate(resolveNightOwlCutoffHour(systemState.userProfile, systemState.settings)),
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimeoutRef = useRef<NodeJS.Timeout | number | null>(null);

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

  // Toast timer: pausable (hover / focus / touch / hidden tab) — core-rules §4.
  const toastRemainingRef = useRef(0);
  const toastStartedAtRef = useRef(0);
  const toastActiveIdRef = useRef<string | null>(null);

  const scheduleToastExpiry = useCallback((id: string, ms: number) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current as NodeJS.Timeout);
    toastActiveIdRef.current = id;
    toastRemainingRef.current = ms;
    toastStartedAtRef.current = Date.now();
    toastTimeoutRef.current = setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
      toastTimeoutRef.current = null;
      toastActiveIdRef.current = null;
    }, ms);
  }, []);

  const showAppToast = useCallback((
    msg: string,
    type: ToastType = 'success',
    duration?: number,
    action?: { label: string; onClick: () => void }
  ) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const ms = resolveToastDuration(duration, Boolean(action));
    setToasts([{ id, message: msg, type, duration: ms, action }]);
    scheduleToastExpiry(id, ms);
  }, [scheduleToastExpiry]);

  const pauseToast = useCallback(() => {
    if (!toastTimeoutRef.current || !toastActiveIdRef.current) return;
    clearTimeout(toastTimeoutRef.current as NodeJS.Timeout);
    toastTimeoutRef.current = null;
    toastRemainingRef.current = remainingAfterPause(
      toastRemainingRef.current,
      toastStartedAtRef.current,
      Date.now()
    );
  }, []);

  const resumeToast = useCallback(() => {
    const id = toastActiveIdRef.current;
    if (!id || toastTimeoutRef.current) return;
    scheduleToastExpiry(id, Math.max(toastRemainingRef.current, 1000));
  }, [scheduleToastExpiry]);

  const dismissToast = useCallback((id: string) => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current as NodeJS.Timeout);
      toastTimeoutRef.current = null;
    }
    toastActiveIdRef.current = null;
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Cleanup toast timer on unmount
  useEffect(() => {
    migrateLegacyGlobalQueue();
    return () => {
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current as NodeJS.Timeout);
        toastTimeoutRef.current = null;
      }
    };
  }, []);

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
    const theme = systemState.userProfile?.accentTheme || systemState.settings?.accentTheme || 'amber';
    applyAccentTheme(theme);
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
    showAppToastRef.current(AUTH_SESSION_EXPIRED_MESSAGE_FA, 'warning', 7000, {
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

  // ADR-030 §1: serial, latest-intent day-log writer (one request per owner:date at a time)
  const logWriterRef = useRef(createKeyedLatestWriter());
  // Last server-confirmed revision per owner:date, read synchronously by the next queued tap
  const confirmedLogRevisionRef = useRef<Map<string, number>>(new Map());
  // Rollback target per owner:date while a tap chain is running (last server-confirmed state)
  const logChainBaselineRef = useRef<Map<string, DailyLog | null>>(new Map());
  // Active in-flight local habit mutation counter to coordinate with visibility refetch
  const inFlightLogMutationsRef = useRef<number>(0);

  const lastRemotePullTimestampRef = useRef<number>(0);
  const isVisibilityRefetchInFlightRef = useRef<boolean>(false);
  const requestSyncRef = useRef<((trigger: SyncTrigger, targetOwnerId?: string | null, targetToken?: string | null, force?: boolean) => Promise<SyncRunOutcome>) | null>(null);

  const checkAndOfferQueueRepair = useCallback((ownerId?: string | null) => {
    const unreplayable = getUnreplayableQueueItems(ownerId);
    if (unreplayable.length > 0) {
      showAppToastRef.current(
        `${toPersianDigits(unreplayable.length)} مورد روی این دستگاه مانده و به سرور نرسیده است.`,
        'warning',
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
        'warning',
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
  }, [checkAndOfferQueueRepair]);

  const syncOrchestratorRef = useRef<SyncOrchestrator | null>(null);
  if (!syncOrchestratorRef.current) {
    // Single sync orchestrator gateway delegating to replayAccountOfflineQueue with full coalescing
    syncOrchestratorRef.current = createSyncOrchestrator({
      currentActiveAccountResolver: () => activeAccountRef.current,
      isOnlineResolver: () => typeof navigator === 'undefined' || navigator.onLine,
      defaultItemSuccessCallback: handleAppItemSuccess,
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
      onResult: handleAppSyncResult
    });
  }, [syncOrchestrator, handleAppItemSuccess, handleAppSyncResult]);

  useEffect(() => {
    requestSyncRef.current = requestSync;
  }, [requestSync]);

  useEffect(() => {
    let onlineTimer: any = null;
    const handleOnline = () => {
      if (onlineTimer) clearTimeout(onlineTimer);
      onlineTimer = setTimeout(() => {
        requestSync('NETWORK_ONLINE');
      }, 300);
    };
    window.addEventListener('online', handleOnline);
    return () => {
      if (onlineTimer) clearTimeout(onlineTimer);
      window.removeEventListener('online', handleOnline);
    };
  }, [requestSync]);

  // Fetch user profile and backend data on mount or token change (parallelized without duplicate waterfalls)
  useEffect(() => {
    let isCancelled = false;

    const syncBootData = async () => {
      try {
        let currentToken = authToken;
        const isExplicitLogout = safeGetSessionStorage('bushido_explicit_logout') === 'true';

        // 1. Dev build only (bootAutoLogin.ts): no token and no explicit logout → quick-login first
        if (shouldAttemptBootQuickLogin({ isDevBuild: isDevBuild(), hasToken: Boolean(currentToken), explicitLogout: isExplicitLogout })) {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2500);
            const res = await fetch('/api/auth/quick-login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ role: 'admin' }),
              signal: controller.signal
            });
            clearTimeout(timeoutId);
            if (res.ok) {
              const data = await res.json();
              if (data.token && data.user) {
                currentToken = data.token;
                writeSessionToken(data.token);
                setActiveAccountId(data.user.id);
                activeAccountRef.current = data.user.id;
                authTokenRef.current = data.token;
                setAuthToken(data.token);
              }
            }
          } catch (err) {
            console.warn('Auto admin login fallback (running locally):', err);
          }
        }

        if (isCancelled) return;

        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (currentToken) {
          headers['Authorization'] = `Bearer ${currentToken}`;
        }

        // 2. Fetch User Profile, Cycles, and Logs CONCURRENTLY in parallel (Promise.all)
        const [userRes, cyclesRes, logsRes] = await Promise.all([
          currentToken ? fetch('/api/auth/me', { headers }).catch(() => null) : Promise.resolve(null),
          fetch('/api/cycles', { headers }).catch(() => null),
          fetch('/api/logs', { headers }).catch(() => null)
        ]);

        if (isCancelled) return;

        let fetchedUserProfile: Partial<UserProfile> | null = null;
        let bootFeatureFlags: FeatureFlags = featureFlags;
        if (userRes) {
          if (userRes.ok) {
            const userData = await userRes.json();
            if (userData?.user) {
              setActiveAccountId(userData.user.id);
              activeAccountRef.current = userData.user.id;
              authTokenRef.current = currentToken;
              if (userData.featureFlags && typeof userData.featureFlags === 'object') {
                bootFeatureFlags = userData.featureFlags as FeatureFlags;
                setFeatureFlags(bootFeatureFlags);
              }
              fetchedUserProfile = {
                ...userData.user,
                isVip: Boolean(userData.user.isVip),
                isAdmin: Boolean(userData.user.isAdmin),
                analyticsOptOut: Boolean(userData.user.analyticsOptOut),
              };
            }
          } else if (userRes.status === 401) {
            clearSessionToken();
            setActiveAccountId(null);
            activeAccountRef.current = null;
            authTokenRef.current = null;
            setAuthToken(null);
            // Local cycles/logs stay until re-auth reconciles; surface expired session.
            setIsAuthModalOpen(true);
            showAppToastRef.current(AUTH_SESSION_EXPIRED_MESSAGE_FA, 'warning', 7000, {
              label: 'ورود',
              onClick: () => setIsAuthModalOpen(true)
            });
          }
        }

        let apiCycles: Cycle[] | null = null;
        if (cyclesRes && cyclesRes.ok) {
          const cyclesData = await cyclesRes.json();
          const cyclesList = Array.isArray(cyclesData) ? cyclesData : (cyclesData?.cycles || []);
          if (Array.isArray(cyclesList)) {
            apiCycles = cyclesList;
          }
        }

        let apiLogs: DailyLog[] | null = null;
        if (logsRes && logsRes.ok) {
          const logsData = await logsRes.json();
          const logsList = Array.isArray(logsData) ? logsData : (logsData?.logs || []);
          if (Array.isArray(logsList)) {
            apiLogs = logsList;
          }
        }

        // Reviews + Goals (S2/S4) — best-effort; flags gate server responses.
        if (currentToken && !isCancelled) {
          try {
            const reviewHeaders: Record<string, string> = {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${currentToken}`,
            };
            const reviewsRes = await fetch('/api/reviews', { headers: reviewHeaders }).catch(() => null);
            if (reviewsRes && reviewsRes.ok) {
              const reviewsData = await reviewsRes.json();
              const list = Array.isArray(reviewsData) ? reviewsData : reviewsData?.reviews || [];
              if (Array.isArray(list)) setReviews(list);
            }
            if (isFeatureEnabled(bootFeatureFlags, 'goals')) {
              try {
                await hydrateGoalsBundle(currentToken, goalsSetters, {
                  isCancelled: () => isCancelled,
                });
              } catch (goalsErr) {
                console.warn('Goals boot fetch failed:', goalsErr);
                if (!isCancelled) {
                  setGoalsLoadState(resolveGoalsLoadStateAfterFailure());
                }
              }
            }
          } catch (err) {
            console.warn('Goals/reviews boot fetch skipped:', err);
          }
        }


        if (isCancelled) return;

        const activeUserId = fetchedUserProfile?.id || (currentToken ? getActiveAccountId() : null);
        const scopedDemoKey = getScopedDemoConsumedKey(activeUserId);
        const isDemoConsumed = safeGetLocalStorage(scopedDemoKey) === 'true';

        // Load only the active owner's offline queue
        const ownerQueue = activeUserId && !isGuestQueueOwner(activeUserId)
          ? getOfflineQueue(activeUserId)
          : [];

        // Safe Boot Reconciliation with Pending Offline Mutations
        const reconciled = reconcileBootState({
          authenticatedOwnerId: activeUserId,
          remoteCycles: apiCycles,
          remoteLogs: apiLogs,
          remoteUserProfile: fetchedUserProfile,
          currentLocalState: {
            cycles: systemState.cycles,
            logs: systemState.logs,
            userProfile: systemState.userProfile
          },
          pendingQueue: ownerQueue,
          isDemoConsumed
        });

        if (isCancelled) return;

        // Revalidate active identity before committing state (prevent stale boot commitment)
        const currentActiveOwner = normalizeQueueOwner(activeAccountRef.current);
        if (activeUserId && currentActiveOwner !== normalizeQueueOwner(activeUserId)) {
          emitSyncDiagnostic({
            eventType: 'RECONCILIATION_DISCARDED_STALE',
            timestamp: Date.now(),
            outcomeStatus: 'DISCARDED_STALE',
            errorCategory: 'ACCOUNT_CHANGE',
            safeReason: 'ACCOUNT_CHANGED'
          });
          console.warn(`[SyncReconciliation] Discarding boot hydration for ${activeUserId}; active account changed to ${currentActiveOwner}`);
          return;
        }

        if (reconciled.shouldMarkDemoConsumed) {
          safeSetLocalStorage(scopedDemoKey, 'true');
        }

        const { cycles: reconciledCycles, logs: reconciledLogs, userProfile: reconciledProfile, nextActiveCycleId } = reconciled;

        // 3. Batch apply all state updates simultaneously to avoid cascading re-renders
        if (reconciledProfile || reconciledCycles !== null || reconciledLogs !== null) {
          setSystemState(prev => ({
            ...prev,
            userProfile: reconciledProfile ? { ...prev.userProfile, ...reconciledProfile } : prev.userProfile,
            cycles: reconciledCycles !== null ? reconciledCycles : prev.cycles,
            logs: reconciledLogs !== null ? reconciledLogs : prev.logs
          }));

          if (nextActiveCycleId) {
            setActiveCycleId(prev => {
              if (!prev || (reconciledCycles && !reconciledCycles.some(c => c.id === prev))) {
                return nextActiveCycleId!;
              }
              return prev;
            });
          }
        }

        // Replay identity binding: Replay starts after verified auth identity from /api/auth/me
        if (fetchedUserProfile?.id && currentToken) {
          lastRemotePullTimestampRef.current = Date.now();
          bindBootAuthAndRequestSync({
            verifiedUserId: fetchedUserProfile.id,
            verifiedToken: currentToken,
            activeAccountRef,
            authTokenRef,
            setActiveAccountId,
            requestSync
          });
        }

        if (fetchedUserProfile?.id) {
          checkAndOfferQueueRepair(fetchedUserProfile.id);
        }
      } catch (err) {
        console.warn('Backend sync warning (running in offline/local fallback):', err);
      }
    };

    syncBootData();

    return () => {
      isCancelled = true;
    };
  }, [authToken, requestSync, goalsSetters]);

  // Remote pull on visibility is for multi-device catch-up, not realtime.
  // Live sync (ADR-031) forces the same pull when another tab or device changed data.
  const remoteRefetchRef = useRef<(force?: boolean) => Promise<VisibilityRefetchOutcome>>(
    async () => ({ status: 'SKIPPED_IN_FLIGHT' })
  );
  useEffect(() => {
    const handleVisibilityRefetch = (force = false) => {
      return performVisibilityRefetch({
        throttleMs: force ? 0 : undefined,
        getCurrentActiveOwnerId: () => activeAccountRef.current,
        getCurrentAuthToken: () => authTokenRef.current || readSessionToken(),
        getCurrentLocalState: () => ({
          cycles: systemStateRef.current.cycles,
          logs: systemStateRef.current.logs,
          userProfile: systemStateRef.current.userProfile
        }),
        onApplyReconciledState: (reconciled, targetOwnerId) => {
          if (!verifyActiveAccount(activeAccountRef.current, targetOwnerId)) {
            return;
          }
          const { cycles: reconciledCycles, logs: reconciledLogs, userProfile: reconciledProfile, nextActiveCycleId } = reconciled;
          if (reconciledProfile || reconciledCycles !== null || reconciledLogs !== null) {
            setSystemState(prev => {
              const nextCycles = reconciledCycles !== null
                ? safeMergeReconciledCycles(prev.cycles, reconciledCycles)
                : prev.cycles;
              const nextLogs = reconciledLogs !== null
                ? safeMergeReconciledLogs(prev.logs, reconciledLogs)
                : prev.logs;
              latestLogsRef.current = nextLogs;
              return {
                ...prev,
                userProfile: reconciledProfile ? { ...prev.userProfile, ...reconciledProfile } : prev.userProfile,
                cycles: nextCycles,
                logs: nextLogs
              };
            });

            if (nextActiveCycleId) {
              setActiveCycleId(prev => {
                if (!prev || (reconciledCycles && !reconciledCycles.some(c => c.id === prev))) {
                  return nextActiveCycleId!;
                }
                return prev;
              });
            }
          }
        },
        requestSyncReplay: async (ownerId, token) => {
          const queue = getOfflineQueue(ownerId);
          if (queue.length > 0) {
            await requestSync('NETWORK_ONLINE', ownerId, token);
          }
        },
        getLastPullTimestamp: () => lastRemotePullTimestampRef.current,
        setLastPullTimestamp: (ts) => {
          lastRemotePullTimestampRef.current = ts;
        },
        isInFlight: () => isVisibilityRefetchInFlightRef.current,
        setIsInFlight: (val) => {
          isVisibilityRefetchInFlightRef.current = val;
        },
        hasInFlightMutations: () =>
          getRuntimeInFlightCount() > 0 ||
          inFlightLogMutationsRef.current > 0 ||
          logWriterRef.current.activeKeyCount() > 0 ||
          getDataWritesInFlight() > 0
      });
    };
    remoteRefetchRef.current = handleVisibilityRefetch;

    const cleanup = setupVisibilityRefetchListeners({
      onTriggerRefetch: () => handleVisibilityRefetch(false)
    });

    return cleanup;
  }, [requestSync]);

  // ADR-031: live updates from other tabs and devices.
  useLiveSync({
    authToken, featureFlags, activeAccountRef, authTokenRef, remoteRefetchRef, setReviews, goalsSetters,
  });

  const currentCycle = useMemo(() => {
    return systemState.cycles.find(c => c.id === activeCycleId) || systemState.cycles[0] || null;
  }, [systemState.cycles, activeCycleId]);

  const nightOwlCutoffHour = useMemo(
    () => resolveNightOwlCutoffHour(systemState.userProfile, systemState.settings),
    [systemState.userProfile?.nightOwlCutoffHour, systemState.settings?.nightOwlCutoffHour]
  );

  const logicalToday = getLogicalTodayDate(nightOwlCutoffHour);

  const emptyMetrics = useMemo(() => createEmptyCycleMetrics(), []);

  const cycleMetrics = useMemo(() => {
    if (!currentCycle) return emptyMetrics;
    return computeCycleMetrics(currentCycle, systemState.logs, systemState.cycles, logicalToday);
  }, [currentCycle, systemState.logs, systemState.cycles, logicalToday, emptyMetrics]);

  // Authoritative list of all past unresolved debt logs in the active cycle for autopsy modal, carousel and navbar
  const incompleteUnresolvedLogs: DailyLog[] = useMemo(() => {
    return deriveIncompleteUnresolvedLogs(currentCycle, systemState.logs, logicalToday);
  }, [currentCycle, systemState.logs, logicalToday]);

  const handleUpdateLog = useCallback(async (incomingLog: DailyLog) => {
    // ADR-027 §2: nothing is ever written into the sample (defense behind the view lock).
    if (isSampleReadOnly(systemState.cycles.find((c) => c.id === (incomingLog.cycleId || activeCycleId)))) return;

    // Phase 3A: Detect user-driven habit tick for first-value PWA install milestone
    const hasAnyHabitTicked = Boolean(
      incomingLog.wakeUp ||
      incomingLog.workout ||
      incomingLog.study ||
      incomingLog.journal ||
      incomingLog.hardTask ||
      incomingLog.specialMission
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
        rollbackTo(logChainBaselineRef.current.get(key) ?? null);

        if (result.status === 'STORAGE_WRITE_FAILED') {
          showAppToast(LOG_WRITE_COPY.storageFailed, 'warning');
          return;
        }
        if (result.status === 'INVALID_PRECONDITION') {
          showAppToast(LOG_WRITE_COPY.retry, 'warning');
          requestSync('MANUAL_FORCE', ownerId, authToken, true);
          return;
        }
        if (result.status === 'CONFLICT') {
          showAppToast(LOG_WRITE_COPY.otherDevice, 'warning');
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
  }, [authToken, activeCycleId, systemState.cycles, systemState.logs, systemState.userProfile?.id, showAppToast, requestSync, surfaceSessionExpired]);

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
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        return {
          ...prev,
          cycles: rollbackOptimisticCycleUpdate(prev.cycles, updatedCycle.id, previousConfirmedSnapshot)
        };
      });
      showAppToast(result.messageFa, 'error');
      return;
    }

    if (result.status === 'INVALID_PRECONDITION') {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        return {
          ...prev,
          cycles: rollbackOptimisticCycleUpdate(prev.cycles, updatedCycle.id, previousConfirmedSnapshot)
        };
      });
      showAppToast('اطلاعات چرخه تغییر کرده بود؛ در حال دریافت آخرین وضعیت...', 'warning');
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
      return;
    }

    if (result.status === 'CONFLICT') {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        return {
          ...prev,
          cycles: rollbackOptimisticCycleUpdate(prev.cycles, updatedCycle.id, previousConfirmedSnapshot)
        };
      });
      showAppToast(result.conflictDetails.messageFa, 'warning');
      requestSync('NETWORK_ONLINE', ownerId, authToken, true);
      return;
    }

    if (result.status === 'INVALID_SUCCESS_RESPONSE') {
      console.warn('[Cycle Mutation] Invalid success response, state remains unconfirmed:', result.errorMsg);
      return;
    }

    if (result.status === 'FORBIDDEN' || result.status === 'VALIDATION_ERROR' || result.status === 'ENTITY_MISSING') {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        return {
          ...prev,
          cycles: rollbackOptimisticCycleUpdate(prev.cycles, updatedCycle.id, previousConfirmedSnapshot)
        };
      });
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
  }, [authToken, systemState.cycles, systemState.userProfile?.id, showAppToast, requestSync, surfaceSessionExpired]);

  const handleDeleteCycle = useCallback(async (cycleId: string) => {
    // Explicit deletion permanently marks starter demo as consumed to prevent re-seeding
    const scopedDemoKey = getScopedDemoConsumedKey(systemState.userProfile?.id);
    safeSetLocalStorage(scopedDemoKey, 'true');

    const targetCycle = systemState.cycles.find(c => c.id === cycleId) || null;
    const targetLogs = systemState.logs.filter(l => l.cycleId === cycleId);
    // Permanent delete leaves no trace: the cycle's reviews go with it (server deletes them too).
    const targetReviews = reviews.filter(r => r.cycleId === cycleId);
    setReviews((prev) => prev.filter((r) => r.cycleId !== cycleId));
    const restoreDeletedReviews = () =>
      setReviews((prev) => [...prev, ...targetReviews.filter((t) => !prev.some((p) => p.id === t.id))]);
    const previousActiveCycleId = activeCycleId;

    const ownerId = systemState.userProfile?.id;
    const initialOwner = ownerId;

    // 1. Calculate remaining cycles first
    const remainingCycles = systemState.cycles.filter(c => c.id !== cycleId);
    const remainingLogs = systemState.logs.filter(l => l.cycleId !== cycleId);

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
        const today = getLogicalTodayDate(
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
      showAppToast(remainingCycles.length === 0 ? 'چرخه با موفقیت حذف شد. می‌توانید چرخه جدیدی تعریف کنید.' : 'چرخه مورد نظر با موفقیت حذف شد.', 'success');
      return;
    }

    if (result.status === 'STORAGE_WRITE_FAILED') {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        const { nextCycles, nextLogs } = rollbackOptimisticCycleDelete(
          prev.cycles,
          prev.logs,
          cycleId,
          targetCycle,
          targetLogs
        );
        return {
          ...prev,
          cycles: nextCycles,
          logs: nextLogs
        };
      });
      if (previousActiveCycleId === cycleId) {
        setActiveCycleId(cycleId);
      }
      restoreDeletedReviews();
      showAppToast(result.messageFa, 'error');
      return;
    }

    if (result.status === 'INVALID_PRECONDITION') {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        const { nextCycles, nextLogs } = rollbackOptimisticCycleDelete(
          prev.cycles,
          prev.logs,
          cycleId,
          targetCycle,
          targetLogs
        );
        return {
          ...prev,
          cycles: nextCycles,
          logs: nextLogs
        };
      });
      if (previousActiveCycleId === cycleId) {
        setActiveCycleId(cycleId);
      }
      restoreDeletedReviews();
      showAppToast('اطلاعات چرخه تغییر کرده بود؛ در حال دریافت آخرین وضعیت...', 'warning');
      requestSync('MANUAL_FORCE', ownerId, authToken, true);
      return;
    }

    if (result.status === 'QUEUED_OFFLINE') {
      showAppToast('اینترنت در دسترس نیست؛ حذف چرخه روی دستگاه ثبت شد.', 'info');
      return;
    }

    if (result.status === 'ACCOUNT_SWITCHED') {
      return;
    }

    if (result.status === 'SUCCESS') {
      showAppToast(remainingCycles.length === 0 ? 'چرخه با موفقیت حذف شد. می‌توانید چرخه جدیدی تعریف کنید.' : 'چرخه مورد نظر با موفقیت حذف شد.', 'success');
      return;
    }

    if (result.status === 'CONFLICT') {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        const { nextCycles, nextLogs } = rollbackOptimisticCycleDelete(
          prev.cycles,
          prev.logs,
          cycleId,
          targetCycle,
          targetLogs
        );
        return {
          ...prev,
          cycles: nextCycles,
          logs: nextLogs
        };
      });
      if (previousActiveCycleId === cycleId) {
        setActiveCycleId(cycleId);
      }
      restoreDeletedReviews();
      showAppToast(result.conflictDetails.messageFa || 'این چرخه در دستگاه دیگری تغییر کرده بود؛ اطلاعات آن بازگردانده شد.', 'error');
      requestSync('NETWORK_ONLINE', ownerId, authToken, true);
      return;
    }

    if (result.status === 'FORBIDDEN' || result.status === 'VALIDATION_ERROR' || result.status === 'ENTITY_MISSING') {
      setSystemState(prev => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
        const { nextCycles, nextLogs } = rollbackOptimisticCycleDelete(
          prev.cycles,
          prev.logs,
          cycleId,
          targetCycle,
          targetLogs
        );
        return {
          ...prev,
          cycles: nextCycles,
          logs: nextLogs
        };
      });
      if (previousActiveCycleId === cycleId) {
        setActiveCycleId(cycleId);
      }
      restoreDeletedReviews();
      console.warn('[Delete Cycle Mutation] Non-retryable error, quarantined and rolled back:', result);
      return;
    }

    if (isAuthRequiredMutationStatus(result.status)) {
      console.warn('[Delete Cycle Mutation] Auth required, mutation preserved in queue for re-auth:', result);
      surfaceSessionExpired();
      return;
    }

    if (result.status === 'RATE_LIMITED' || result.status === 'SERVER_RETRYABLE' || result.status === 'NETWORK_ERROR') {
      showAppToast('ارسال به سرور انجام نشد؛ حذف چرخه روی دستگاه ذخیره مانده است.', 'info');
      return;
    }
  }, [authToken, activeCycleId, systemState.cycles, systemState.logs, reviews, setReviews, systemState.userProfile?.id, showAppToast, requestSync, surfaceSessionExpired]);

  const handleUpdateUserProfile = useCallback(async (updatedProfile: UserProfile) => {
    const previousProfile = systemState.userProfile ? { ...systemState.userProfile } : null;

    setSystemState(prev => ({
      ...prev,
      userProfile: updatedProfile
    }));

    const ownerId = systemState.userProfile?.id;
    const initialOwner = ownerId;
    const guard = shouldQueueOfflineMutation({ ownerId, authToken });
    if (!guard.canSendToServer && !guard.shouldQueue) {
      return;
    }

    if (guard.shouldQueue) {
      enqueueOfflineMutation(ownerId, { type: 'UPDATE_PROFILE', payload: updatedProfile });
      return;
    }

    try {
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify(updatedProfile)
      });

      // Post-fetch Account Switch Verification before applying result
      if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) {
        return;
      }

      if (res.ok) {
        // Profile updated successfully
      } else if (res.status === 409 || res.status === 428) {
        const conflictJson = await res.json().catch(() => null);
        const parsedConflict = parseSafeConflictDetails(res.status, conflictJson, 'USER_PROFILE', updatedProfile.id);
        recordClientConflict(ownerId, {
          mutationType: 'UPDATE_PROFILE',
          entityType: parsedConflict.entityType,
          entityId: parsedConflict.entityId,
          conflictType: parsedConflict.conflictType,
          statusCode: parsedConflict.statusCode,
          messageFa: parsedConflict.messageFa,
          clientPayload: updatedProfile
        });

        // Rollback profile on conflict
        setSystemState(prev => {
          if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
          return {
            ...prev,
            userProfile: previousProfile || prev.userProfile
          };
        });

        showAppToast(parsedConflict.messageFa, 'warning');
        requestSync('NETWORK_ONLINE', ownerId, authToken, true);
      } else {
        enqueueOfflineMutation(ownerId, { type: 'UPDATE_PROFILE', payload: updatedProfile });
        showAppToast('اینترنت در دسترس نیست؛ تغییرات نمایه روی دستگاه ذخیره شد.', 'info');
      }
    } catch (e) {
      console.warn('Failed to sync user profile:', e);
      enqueueOfflineMutation(ownerId, { type: 'UPDATE_PROFILE', payload: updatedProfile });
      showAppToast('ارسال به سرور انجام نشد؛ تغییرات نمایه روی دستگاه ذخیره مانده است.', 'info');
    }
  }, [authToken, systemState.userProfile, showAppToast, requestSync]);

  const {
    earlyEndCycle,
    cycleEndReviewCycle,
    cycleEndSavedReview,
    handleRequestEarlyEnd,
    handleConfirmEarlyEnd,
    handleCycleEndDecide,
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

  const handleCreateNewCycle = useCallback(async (input: {
    title: string;
    startDate: string;
    targetTheme: string;
    lengthDays?: number;
    meaningSource?: string;
    customHabitTitle?: string;
    customHabitSubtitle?: string;
    customHabitBankId?: string | null;
  }) => {
    const { title, startDate, targetTheme, customHabitTitle, customHabitSubtitle, customHabitBankId } = input;
    const lengthDays = input.lengthDays === 30 ? 30 : DEFAULT_CYCLE_LENGTH_DAYS;
    const meaningSource = 'user';
    const ownerId = systemState.userProfile?.id;
    const initialOwner = ownerId;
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
      id: `cycle-${Date.now()}`,
      title,
      startDate,
      endDate: cycleEndDateFromStart(startDate, lengthDays),
      targetTheme,
      lengthDays,
      meaningSource,
      customHabitTitle: customHabitTitle?.trim() || undefined,
      customHabitSubtitle: customHabitSubtitle?.trim() || undefined,
      customHabitBankId: customHabitBankId || null,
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
      activeAccountRef
    });

    const doRollback = () => {
      if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return;
      writeCreateCycleDraft(draftOwner, { ...input, title, startDate, customHabitTitle: customHabitTitle || '', customHabitSubtitle: customHabitSubtitle || '', customHabitBankId: customHabitBankId || null });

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
      showAppToast('چرخه جدید با موفقیت ایجاد شد.', 'success');
      return;
    }

    if (result.status === 'STORAGE_WRITE_FAILED') {
      doRollback();
      showAppToast(result.messageFa, 'error');
      return;
    }

    if (result.status === 'INVALID_PRECONDITION') {
      doRollback();
      showAppToast(result.messageFa, 'warning');
      return;
    }

    if (result.status === 'QUEUED_OFFLINE') {
      showAppToast('اینترنت در دسترس نیست؛ چرخه جدید روی دستگاه ذخیره شد.', 'info');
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
          cycles: prev.cycles.map(c => c.id === newCycle.id ? { ...c, ...result.serverCycle, isSynced: true } : c)
        };
      });
      showAppToast('چرخه جدید با موفقیت ایجاد شد.', 'success');
      if (result.hasNewerIntent) {
        requestSync('NETWORK_ONLINE', ownerId, authToken);
      }
      return;
    }

    if (result.status === 'CONFLICT') {
      doRollback();
      showAppToast(result.conflictDetails.messageFa, 'warning');
      requestSync('NETWORK_ONLINE', ownerId, authToken, true);
      return;
    }

    if (result.status === 'INVALID_SUCCESS_RESPONSE') {
      console.warn('[Create Cycle Mutation] Invalid success response, state remains unconfirmed:', result.errorMsg);
      return;
    }

    if (result.status === 'FORBIDDEN' || result.status === 'VALIDATION_ERROR' || result.status === 'ENTITY_MISSING') {
      doRollback();
      console.warn('[Create Cycle Mutation] Non-retryable error, quarantined and rolled back:', result);
      return;
    }

    if (isAuthRequiredMutationStatus(result.status)) {
      console.warn('[Create Cycle Mutation] Auth required, mutation preserved in queue for re-auth:', result);
      surfaceSessionExpired();
      return;
    }

    if (result.status === 'RATE_LIMITED' || result.status === 'SERVER_RETRYABLE' || result.status === 'NETWORK_ERROR') {
      showAppToast('ارسال به سرور انجام نشد؛ چرخه جدید روی دستگاه ذخیره مانده است.', 'info');
      return;
    }
  }, [authToken, currentOwnerId, logicalToday, systemState.userProfile?.id, systemState.cycles, systemState.logs, activeCycleId, selectedDate, activeTab, showAppToast, requestSync, surfaceSessionExpired]);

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
      setSelectedDate(getLogicalTodayDate(resolveNightOwlCutoffHour(freshState.userProfile, freshState.settings)));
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
            isVip: Boolean(data.user.isVip),
            isAdmin: Boolean(data.user.isAdmin)
          }
        });
        setSystemState(transition.nextState);
        if (transition.nextState.cycles.length > 0) {
          setActiveCycleId(transition.nextActiveCycleId);
        }
        showAppToast(role === 'admin' ? 'به عنوان مدیر ارشد سیستم وارد شدید.' : 'به عنوان کاربر تستی وارد شدید.');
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
            isVip: Boolean(data.user.isVip),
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

  const handleLogout = () => {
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
    setAuthToken(null);
    setImpersonatingUser(null);
    setImpersonatorAdminToken(null);
    setSystemState(transition.nextState);
    setActiveCycleId(transition.nextActiveCycleId);
    setIsAuthModalOpen(false);
    showAppToast('با موفقیت از حساب کاربری خارج شدید.');
  };

  const dashboardAllTimeSettings = useMemo(() => ({
    allTimeMaxStreak: systemState.settings?.allTimeMaxStreak ?? 0,
    allTimeMaxScore: systemState.settings?.allTimeMaxScore ?? 0,
    allTimeMaxStandardDays: systemState.settings?.allTimeMaxStandardDays ?? 0,
  }), [
    systemState.settings?.allTimeMaxStreak,
    systemState.settings?.allTimeMaxScore,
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
      <div
        className="min-h-dvh surface-z0 text-role-primary flex flex-col w-full max-w-full selection:bg-amber selection:text-canvas-root"
        data-size-class={sizeClass}
      >
        {/* Skip Link for direct keyboard navigation to main content */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:right-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:bg-amber focus:text-canvas-root focus:font-black focus:text-xs focus:radius-component focus:shadow-subtle focus-ring-tactical transition-none"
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
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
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
          nightOwlCutoffHour={nightOwlCutoffHour}
          featureFlags={featureFlags}
          ownerId={systemState.userProfile?.id || null}
          continueGoalDraft={continueGoalDraft}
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
          onNavigateToHabitsGuide={() => navigateTab('profile')}
          onUpdateCycle={handleUpdateCycle}
          onCreateReview={handleCreateReview}
          onOpenCycleSettings={() => setIsCycleSettingsOpen(true)}
          onOpenCycleEndReview={(cycleId) => setCycleEndReviewCycleId(cycleId)}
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
          onGoalEndDecide={handleGoalEndDecide}
          onDashboardSelectDate={handleDashboardSelectDate}
          onDashboardNavigateTab={handleDashboardNavigateTab}
          onSelectCycle={c => setActiveCycleId(c.id)}
          onDeleteCycle={handleDeleteCycle}
          onCreateNewCycle={handleCreateNewCycle}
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
          onRefreshUserProfile={() => {
            if (authToken) {
              fetch('/api/auth/me', {
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${authToken}`
                }
              })
                .then(r => r.json())
                .then(data => {
                  if (data?.user) {
                    setSystemState(prev => ({
                      ...prev,
                      userProfile: {
                        ...prev.userProfile,
                        ...data.user,
                        isVip: !!data.user.isVip,
                        isAdmin: !!data.user.isAdmin
                      }
                    }));
                  }
                })
                .catch(console.error);
            }
          }}
        />

        <Toast toasts={toasts} onDismiss={dismissToast} onPause={pauseToast} onResume={resumeToast} />

        <AppModalHost
          autopsyTargetLog={autopsyTargetLog}
          incompleteUnresolvedLogs={incompleteUnresolvedLogs}
          currentCycle={currentCycle}
          cycles={systemState.cycles}
          isPaymentModalOpen={isPaymentModalOpen}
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
          onSaveAutopsyLog={handleUpdateLog}
          onCloseAutopsy={() => setAutopsyTargetLog(null)}
          onClosePayment={() => setIsPaymentModalOpen(false)}
          onUpgradeSuccess={handleUpdateUserProfile}
          // AuthModal calls onClose right after onAuthSuccess; the ref is already set then.
          onCloseAuth={() => handleCloseAuth(Boolean(authTokenRef.current))}
          onAuthSuccess={handleAuthSuccess}
          onLogout={handleLogout}
          onCloseCreateCycle={() => {
            setIsCreateCycleModalOpen(false);
            setCreateCyclePrefill(null);
          }}
          onCreateCycle={handleCreateNewCycle}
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
          canEndCurrentCycleEarly={Boolean(currentCycle && canEndCycleEarly(currentCycle, logicalToday))}
          onRequestEarlyEnd={(cycleId) => handleRequestEarlyEnd({ cycleId })}
          earlyEndCycle={earlyEndCycle}
          onCancelEarlyEnd={() => setEarlyEndRequest(null)}
          onConfirmEarlyEnd={handleConfirmEarlyEnd}
          cycleEndReviewCycle={cycleEndReviewCycle}
          cycleEndSavedReview={cycleEndSavedReview}
          logs={systemState.logs}
          logicalToday={logicalToday}
          onCloseCycleEndReview={() => setCycleEndReviewCycleId(null)}
          onCycleEndDecide={handleCycleEndDecide}
        />
      </div>
    </ErrorBoundary>
  );
}
