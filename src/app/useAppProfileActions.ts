import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { SystemState, UserProfile } from '../../shared/types';
import type { ToastType } from '../shared/components/feedback/Toast';
import type { SyncTrigger } from '../sync/syncOrchestrator';
import {
  enqueueOfflineMutation,
  shouldQueueOfflineMutation,
} from '../sync/storageUtils';
import {
  parseSafeConflictDetails,
  recordClientConflict,
  requeuePassHeldItems,
} from '../sync/offlineQueueUtils';
import { verifyActiveAccount } from '../sync/directMutationUtils';

type ShowToast = (
  message: string,
  type?: ToastType,
  duration?: number,
  action?: { label: string; onClick: () => void }
) => void;
type RequestSync = (
  trigger: SyncTrigger,
  ownerId?: string | null,
  token?: string | null,
  force?: boolean
) => unknown;

export function useAppProfileActions(options: {
  authToken: string | null;
  userProfile: UserProfile | null | undefined;
  setSystemState: Dispatch<SetStateAction<SystemState>>;
  activeAccountRef: MutableRefObject<string | null>;
  showAppToast: ShowToast;
  requestSync: RequestSync;
  surfaceSessionExpired: () => void;
  /** Pull seasons again: a purchase opens months of the running one on the server. */
  refreshSeasons?: () => void;
}) {
  const {
    authToken,
    userProfile,
    setSystemState,
    activeAccountRef,
    showAppToast,
    requestSync,
    surfaceSessionExpired,
    refreshSeasons,
  } = options;

  const rollbackProfile = useCallback((
    initialOwner: string | null | undefined,
    previousProfile: UserProfile | null
  ) => {
    setSystemState(prev => {
      if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return prev;
      return { ...prev, userProfile: previousProfile || prev.userProfile };
    });
  }, [activeAccountRef, setSystemState]);

  const handleUpdateUserProfile = useCallback(async (updatedProfile: UserProfile) => {
    const previousProfile = userProfile ? { ...userProfile } : null;
    setSystemState(prev => ({ ...prev, userProfile: updatedProfile }));

    const ownerId = userProfile?.id;
    const initialOwner = ownerId;
    const guard = shouldQueueOfflineMutation({ ownerId, authToken });
    if (!guard.canSendToServer && !guard.shouldQueue) return;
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

      if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return;

      if (res.ok) {
        return;
      }
      if (res.status === 401) {
        rollbackProfile(initialOwner, previousProfile);
        surfaceSessionExpired();
        return;
      }
      if (res.status === 400) {
        const errorJson = await res.json().catch(() => null);
        rollbackProfile(initialOwner, previousProfile);
        showAppToast(errorJson?.messageFa || 'تغییر نمایه پذیرفته نشد.', 'error');
        return;
      }
      if (res.status === 409 || res.status === 428) {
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
        rollbackProfile(initialOwner, previousProfile);
        showAppToast(parsedConflict.messageFa, 'error');
        requestSync('NETWORK_ONLINE', ownerId, authToken, true);
        return;
      }
      enqueueOfflineMutation(ownerId, { type: 'UPDATE_PROFILE', payload: updatedProfile });
      showAppToast('اینترنت در دسترس نیست؛ تغییرات نمایه روی دستگاه ذخیره شد.', 'info');
    } catch (e) {
      console.warn('Failed to sync user profile:', e);
      enqueueOfflineMutation(ownerId, { type: 'UPDATE_PROFILE', payload: updatedProfile });
      showAppToast('ارسال به سرور انجام نشد؛ تغییرات نمایه روی دستگاه ذخیره مانده است.', 'info');
    }
  }, [authToken, userProfile, setSystemState, activeAccountRef, showAppToast, requestSync, surfaceSessionExpired, rollbackProfile]);

  const handleUpgradeSuccess = useCallback((updatedProfile: UserProfile) => {
    const initialOwner = userProfile?.id;
    if (initialOwner && !verifyActiveAccount(activeAccountRef.current, initialOwner)) return;
    setSystemState(prev => ({
      ...prev,
      userProfile: {
        ...prev.userProfile,
        ...updatedProfile,
        isAdmin: Boolean(updatedProfile.isAdmin ?? prev.userProfile?.isAdmin),
        analyticsOptOut: typeof updatedProfile.analyticsOptOut === 'boolean'
          ? updatedProfile.analyticsOptOut
          : Boolean(prev.userProfile?.analyticsOptOut),
      }
    }));
    refreshSeasons?.();
    // ADR-040: seasons or goals the pass gate held on this device go out now that a pass exists.
    if (initialOwner && requeuePassHeldItems(initialOwner) > 0) {
      requestSync('MANUAL_FORCE', initialOwner, authToken, true);
    }
  }, [userProfile?.id, activeAccountRef, setSystemState, requestSync, authToken, refreshSeasons]);

  const handleRefreshUserProfile = useCallback(() => {
    if (!authToken) return;
    const initialOwner = userProfile?.id;
    fetch('/api/auth/me', {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      }
    })
      .then(async (res) => {
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return;
        if (res.status === 401) {
          surfaceSessionExpired();
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (!verifyActiveAccount(activeAccountRef.current, initialOwner)) return;
        if (!data?.user) return;
        setSystemState(prev => ({
          ...prev,
          userProfile: {
            ...prev.userProfile,
            ...data.user,
            isAdmin: !!data.user.isAdmin,
            analyticsOptOut: Boolean(data.user.analyticsOptOut),
          }
        }));
      })
      .catch(console.error);
  }, [authToken, userProfile?.id, activeAccountRef, setSystemState, surfaceSessionExpired]);

  return { handleUpdateUserProfile, handleUpgradeSuccess, handleRefreshUserProfile };
}
