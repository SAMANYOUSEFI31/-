import { useBushido } from '../BushidoContext';
import type { BushidoSessionFacade } from '../bushidoContextTypes';

/** Session/auth slice of the stable Bushido context. */
export function useBushidoSession(): BushidoSessionFacade {
  const ctx = useBushido();
  return {
    authToken: ctx.authToken,
    user: ctx.user,
    impersonatingUser: ctx.impersonatingUser,
    handleAuthSuccess: ctx.handleAuthSuccess,
    handleQuickLogin: ctx.handleQuickLogin,
    handleImpersonateUser: ctx.handleImpersonateUser,
    handleExitImpersonation: ctx.handleExitImpersonation,
    handleLogout: ctx.handleLogout,
    refreshUserProfile: ctx.refreshUserProfile,
    updateUserProfile: ctx.updateUserProfile,
    isAuthModalOpen: ctx.isAuthModalOpen,
    openAuthModal: ctx.openAuthModal,
    closeAuthModal: ctx.closeAuthModal
  };
}
