import { useBushido } from '../BushidoContext';
import type { BushidoUiFacade } from '../bushidoContextTypes';

/** Shell UI controls: tabs, modals, toast. */
export function useBushidoUi(): BushidoUiFacade {
  const ctx = useBushido();
  return {
    activeTab: ctx.activeTab,
    setActiveTab: ctx.setActiveTab,
    isPaymentModalOpen: ctx.isPaymentModalOpen,
    isAuthModalOpen: ctx.isAuthModalOpen,
    isResetConfirmOpen: ctx.isResetConfirmOpen,
    appToastMessage: ctx.appToastMessage,
    openPaymentModal: ctx.openPaymentModal,
    closePaymentModal: ctx.closePaymentModal,
    openAuthModal: ctx.openAuthModal,
    closeAuthModal: ctx.closeAuthModal,
    openResetConfirm: ctx.openResetConfirm,
    closeResetConfirm: ctx.closeResetConfirm,
    showAppToast: ctx.showAppToast,
    closeAppToast: ctx.closeAppToast
  };
}
