import { useBushido } from '../BushidoContext';
import type { BushidoSyncStatusFacade } from '../bushidoContextTypes';

/**
 * Sync/status seam for offline replay and settings persistence.
 * Keeps a clear extension point for later cycle-journey logging without
 * widening the public `useBushido` contract.
 */
export function useBushidoSyncStatus(): BushidoSyncStatusFacade {
  const ctx = useBushido();
  return {
    authToken: ctx.authToken,
    syncOfflineDataToServer: ctx.syncOfflineDataToServer,
    exportData: ctx.exportData,
    confirmResetData: ctx.confirmResetData,
    updateSettings: ctx.updateSettings
  };
}
