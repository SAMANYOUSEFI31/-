import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { Cycle, DailyLog, Review, SystemState, UserProfile } from '../../shared/types';
import { isFeatureEnabled, type FeatureFlags } from '../../shared/config/featureFlags';
import { writeDatasetGeneration } from '../sync/datasetGeneration';
import {
  getActiveAccountId,
  getScopedDemoConsumedKey,
  isGuestQueueOwner,
  normalizeQueueOwner,
  safeGetLocalStorage,
  safeGetSessionStorage,
  safeSetLocalStorage,
  setActiveAccountId,
} from '../sync/storageUtils';
import { getOfflineQueue, getRuntimeInFlightCount } from '../sync/offlineQueueUtils';
import { safeMergeReconciledCycles, safeMergeReconciledLogs, verifyActiveAccount } from '../sync/directMutationUtils';
import { reconcileBootState } from '../sync/syncReconciliation';
import { emitSyncDiagnostic } from '../sync/syncDiagnostics';
import { bindBootAuthAndRequestSync, type SyncRunOutcome, type SyncTrigger } from '../sync/syncOrchestrator';
import { AUTH_SESSION_EXPIRED_MESSAGE_FA } from '../sync/authFailureSurfacing';
import {
  performVisibilityRefetch,
  setupVisibilityRefetchListeners,
  type VisibilityRefetchOutcome,
} from '../sync/visibilitySyncUtils';
import { getDataWritesInFlight } from '../sync/liveSync';
import { clearSessionToken, readSessionToken, writeSessionToken } from '../shared/auth/sessionTokenStore';
import { isDevBuild, shouldAttemptBootQuickLogin } from './bootAutoLogin';
import { buildLiveMergeProtection } from './replayQuarantine';
import {
  hydrateGoalsBundle,
  resolveGoalsLoadStateAfterFailure,
  type GoalsBundleSetters,
  type GoalsLoadState,
} from './goalsLoadHelpers';
import type { ShowAppToast } from './useAppToasts';

/**
 * Server truth into local state: the boot pull (profile, cycles, logs, reviews, goals) reconciled
 * with pending offline writes, the replay on `online`, and the visibility/live-sync pull that never
 * overwrites a write still in flight.
 */
export function useAppBootSync(options: {
  authToken: string | null;
  setAuthToken: Dispatch<SetStateAction<string | null>>;
  authTokenRef: MutableRefObject<string | null>;
  activeAccountRef: MutableRefObject<string | null>;
  featureFlags: FeatureFlags;
  setFeatureFlags: Dispatch<SetStateAction<FeatureFlags>>;
  systemState: SystemState;
  systemStateRef: MutableRefObject<SystemState>;
  setSystemState: Dispatch<SetStateAction<SystemState>>;
  latestLogsRef: MutableRefObject<DailyLog[]>;
  setActiveCycleId: Dispatch<SetStateAction<string>>;
  setReviews: Dispatch<SetStateAction<Review[]>>;
  goalsSetters: GoalsBundleSetters;
  setGoalsLoadState: (state: GoalsLoadState) => void;
  setIsAuthModalOpen: (open: boolean) => void;
  showAppToastRef: MutableRefObject<ShowAppToast>;
  requestSync: (trigger: SyncTrigger, ownerId?: string | null, token?: string | null, force?: boolean) => Promise<SyncRunOutcome>;
  checkAndOfferQueueRepair: (ownerId?: string | null) => void;
  isLogWriteBusy: () => boolean;
  remoteRefetchRef: MutableRefObject<(force?: boolean) => Promise<VisibilityRefetchOutcome>>;
}) {
  const {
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
  } = options;

  const lastRemotePullTimestampRef = useRef<number>(0);
  const isVisibilityRefetchInFlightRef = useRef<boolean>(false);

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
          currentToken ? fetch('/api/cycles', { headers }).catch(() => null) : Promise.resolve(null),
          currentToken ? fetch('/api/logs', { headers }).catch(() => null) : Promise.resolve(null)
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
                datasetGeneration: typeof userData.user.datasetGeneration === 'number' ? userData.user.datasetGeneration : 1,
              };
              writeDatasetGeneration(userData.user.id, userData.user.datasetGeneration ?? 1);
            }
          } else if (userRes.status === 401) {
            clearSessionToken();
            setActiveAccountId(null);
            activeAccountRef.current = null;
            authTokenRef.current = null;
            setAuthToken(null);
            // Local cycles/logs stay until re-auth reconciles; surface expired session.
            setIsAuthModalOpen(true);
            showAppToastRef.current(AUTH_SESSION_EXPIRED_MESSAGE_FA, 'error', 7000, {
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
              const writesInFlight = getRuntimeInFlightCount() > 0
                || isLogWriteBusy() || getDataWritesInFlight() > 0;
              const protection = buildLiveMergeProtection(targetOwnerId, writesInFlight);
              const nextCycles = reconciledCycles !== null
                ? safeMergeReconciledCycles(prev.cycles, reconciledCycles, protection)
                : prev.cycles;
              const nextLogs = reconciledLogs !== null
                ? safeMergeReconciledLogs(prev.logs, reconciledLogs, protection)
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
          isLogWriteBusy() ||
          getDataWritesInFlight() > 0
      });
    };
    remoteRefetchRef.current = handleVisibilityRefetch;

    const cleanup = setupVisibilityRefetchListeners({
      onTriggerRefetch: () => handleVisibilityRefetch(false)
    });

    return cleanup;
  }, [requestSync]);

  return { lastRemotePullTimestampRef };
}
