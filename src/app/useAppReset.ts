import { useCallback, useState } from 'react';
import type { SystemState } from '../../shared/types';
import { resetAccountState, safeRemoveLocalStorage } from '../sync/storageUtils';
import { RESET_DATA_CONFIRM_PHRASE, RESET_DATA_ENDPOINT } from '../../shared/config/resetData';
import { clearCreateCycleDraft } from '../features/cycles/createCycleDraft';
import { promiseSeenStorageKey } from '../../shared/engine/firstRun';
import { writeDatasetGeneration } from '../sync/datasetGeneration';

type ToastFn = (message: string, type?: 'success' | 'error' | 'info') => void;

/**
 * ADR-027 §5 reset (owner decision «همه‌جا، حساب بماند»).
 * Signed in: the server deletes first; only on success is the device cleared. Offline or a
 * server error = nothing is deleted anywhere. Never queued offline.
 */
export function useAppReset(options: {
  authToken: string | null;
  currentOwnerId: string | null;
  userProfile: SystemState['userProfile'];
  applyFreshState: (freshState: SystemState, activeCycleId: string) => void;
  clearInMemoryRecords: () => void;
  reopenPromise: () => void;
  closeConfirm: () => void;
  showToast: ToastFn;
}) {
  const {
    authToken,
    currentOwnerId,
    userProfile,
    applyFreshState,
    clearInMemoryRecords,
    reopenPromise,
    closeConfirm,
    showToast,
  } = options;
  const [isResetting, setIsResetting] = useState(false);

  const handleConfirmReset = useCallback(async () => {
    if (isResetting) return;
    setIsResetting(true);
    try {
      if (authToken) {
        const res = await fetch(RESET_DATA_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ confirm: RESET_DATA_CONFIRM_PHRASE }),
        }).catch(() => null);
        if (!res || !res.ok) {
          showToast('بازنشانی انجام نشد و هیچ داده‌ای پاک نشد. اتصال را بررسی کن و دوباره امتحان کن.', 'error');
          return;
        }
        const body = await res.json().catch(() => null);
        if (typeof body?.datasetGeneration === 'number') {
          writeDatasetGeneration(currentOwnerId, body.datasetGeneration);
        }
      }
      const { freshState, activeCycleId } = resetAccountState(userProfile);
      applyFreshState(freshState as SystemState, activeCycleId);
      clearInMemoryRecords();
      clearCreateCycleDraft(currentOwnerId);
      safeRemoveLocalStorage(promiseSeenStorageKey(currentOwnerId));
      reopenPromise();
      closeConfirm();
      showToast('همهٔ داده‌ها پاک شد.', 'success');
    } finally {
      setIsResetting(false);
    }
  }, [
    isResetting,
    authToken,
    currentOwnerId,
    userProfile,
    applyFreshState,
    clearInMemoryRecords,
    reopenPromise,
    closeConfirm,
    showToast,
  ]);

  return { isResetting, handleConfirmReset };
}

