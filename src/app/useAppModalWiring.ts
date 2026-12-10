import { useCallback, useEffect, useState } from 'react';
import { isSampleCycle } from '../engine/sampleData';
import type { Cycle, DailyLog } from '../types';
import {
  getActiveAccountId,
  isTourSeen,
  markTourSeen,
  resetTourSeen,
  safeGetLocalStorage,
  safeSetLocalStorage,
} from '../sync/storageUtils';
import { readSessionToken } from '../shared/auth/sessionTokenStore';

/**
 * Modal open/close wiring + first-run tour + create-cycle onboarding.
 * Does not own offline queue or context providers.
 */
export function useAppModalWiring(options: {
  currentOwnerId: string | null;
  cycles: Cycle[];
  navigateTab: (tab: string, opts?: { replace?: boolean }) => void;
}) {
  const { currentOwnerId, cycles, navigateTab } = options;

  const [autopsyTargetLog, setAutopsyTargetLog] = useState<DailyLog | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isCreateCycleModalOpen, setIsCreateCycleModalOpen] = useState(false);
  const [isDisciplineRulesOpen, setIsDisciplineRulesOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isCycleSettingsOpen, setIsCycleSettingsOpen] = useState(false);

  const [isTourOpen, setIsTourOpen] = useState<boolean>(() => {
    const ownerId = readSessionToken() ? getActiveAccountId() : null;
    return !isTourSeen(ownerId) && cycles.length > 0;
  });

  useEffect(() => {
    if (!isTourSeen(currentOwnerId) && cycles.length > 0) {
      setIsTourOpen(true);
    }
  }, [currentOwnerId, cycles.length]);

  // First entry without a real cycle: open create-cycle once per owner.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isCreateCycleModalOpen || isAuthModalOpen || isPaymentModalOpen) return;
    const nonDemo = cycles.filter((c) => !isSampleCycle(c));
    if (nonDemo.length > 0) return;
    const ownerKey = currentOwnerId || 'guest';
    const storageKey = `bushido_onboarding_create_cycle_seen:${ownerKey}`;
    if (safeGetLocalStorage(storageKey) === 'true') return;
    const timer = window.setTimeout(() => {
      setIsCreateCycleModalOpen(true);
      safeSetLocalStorage(storageKey, 'true');
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    currentOwnerId,
    cycles,
    isCreateCycleModalOpen,
    isAuthModalOpen,
    isPaymentModalOpen,
  ]);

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
    setAutopsyTargetLog(null);
  }, []);

  const isAnyModalOpen =
    isPaymentModalOpen ||
    isAuthModalOpen ||
    isCreateCycleModalOpen ||
    isDisciplineRulesOpen ||
    isResetConfirmOpen ||
    isCycleSettingsOpen ||
    autopsyTargetLog !== null;

  return {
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
    isTourOpen,
    setIsTourOpen,
    isAnyModalOpen,
    closeAllLayerModals,
    handleTourComplete,
    handleTourSkip,
    handleReplayTour,
  };
}
