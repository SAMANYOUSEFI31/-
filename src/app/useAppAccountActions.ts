import { useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { AdminUserItem, SystemState, UserProfile } from '../../shared/types';
import type { FeatureFlags } from '../../shared/config/featureFlags';
import { clearSessionToken, readSessionToken, writeSessionToken } from '../shared/auth/sessionTokenStore';
import { configureAnalytics, flushAnalytics } from '../shared/analytics';
import type { ToastType } from '../shared/components/feedback/Toast';
import {
  executeLogoutDuringImpersonation,
  IMPERSONATOR_TOKEN_KEY,
  processExitImpersonationOutcome,
  validateAdminTokenForExit,
} from '../sync/impersonationUtils';
import { wipeAccountScopedLocalData } from '../sync/logoutWipe';
import {
  normalizeUserId,
  safeGetSessionStorage,
  safeRemoveSessionStorage,
  safeSetSessionStorage,
  transitionAccountState,
} from '../sync/storageUtils';
import type { SyncOrchestrator, SyncTrigger } from '../sync/syncOrchestrator';

/**
 * Everything that changes whose account is on screen: sign-in, an admin's
 * impersonation and its exit, and leaving the account. Each one moves the token, the local
 * state and the sync owner together. Asking before leaving is `useLogout`.
 */
export function useAppAccountActions(options: {
  authToken: string | null;
  setAuthToken: Dispatch<SetStateAction<string | null>>;
  authTokenRef: MutableRefObject<string | null>;
  activeAccountRef: MutableRefObject<string | null>;
  lastRemotePullTimestampRef: MutableRefObject<number>;
  systemState: SystemState;
  setSystemState: Dispatch<SetStateAction<SystemState>>;
  setActiveCycleId: (cycleId: string) => void;
  featureFlags: FeatureFlags;
  syncOrchestrator: SyncOrchestrator;
  requestSync: (trigger: SyncTrigger, ownerId?: string | null, token?: string | null) => unknown;
  navigateTab: (tab: string) => void;
  setIsAuthModalOpen: (open: boolean) => void;
  showAppToast: (message: string, type?: ToastType) => void;
}) {
  const {
    authToken, setAuthToken, authTokenRef, activeAccountRef, lastRemotePullTimestampRef,
    systemState, setSystemState, setActiveCycleId, featureFlags, syncOrchestrator, requestSync,
    navigateTab, setIsAuthModalOpen, showAppToast,
  } = options;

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

  const handleAuthSuccess = (token: string, user: UserProfile, messageFa = 'وارد حسابت شدی.') => {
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
    showAppToast(messageFa);
    // Explicit binding: Replay verified target user queue through single orchestrator gateway
    activeAccountRef.current = user.id;
    authTokenRef.current = token;
    requestSync('AUTH_SUCCESS', user.id, token);
  };

  /** Lost phone, borrowed computer: every other device leaves the account, this one stays. */
  const handleLogoutOthers = async () => {
    const res = await fetch('/api/auth/logout-others', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authTokenRef.current || readSessionToken() || ''}` },
      credentials: 'same-origin',
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok || !data?.token) {
      showAppToast(data?.messageFa || 'انجام نشد؛ اینترنت را بررسی کن و دوباره بزن.', 'error');
      return;
    }
    writeSessionToken(data.token);
    authTokenRef.current = data.token;
    setAuthToken(data.token);
    showAppToast('دستگاه‌های دیگر از حسابت خارج شدند.', 'success');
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
        // Signed in by the cookie: the server ended it and handed its token to this tab instead.
        const adminToken: string = data.adminToken || currentToken;
        setImpersonatorAdminToken(adminToken);
        setImpersonatingUser(targetUser);
        safeSetSessionStorage('bushido_impersonator_token', adminToken);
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

  return {
    impersonatingUser,
    handleAuthSuccess,
    handleLogoutOthers,
    handleImpersonateUser,
    handleExitImpersonation,
    leaveAccount,
  };
}
