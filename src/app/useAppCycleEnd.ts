import { useCallback, useMemo } from 'react';
import type { Cycle, Review } from '../../shared/types';
import {
  applyEarlyEnd,
  canEndCycleEarly,
  continuePrefillFromCycle,
  cycleEndDestination,
  findCycleEndReview,
  type CreateCyclePrefill,
  type CycleEndDecision,
  type EarlyEndRequest,
} from '../../shared/engine/cycleEnd';

type CreateReviewInput = {
  scope: string;
  cycleId?: string;
  periodStart: string;
  periodEnd: string;
  decision: string;
  note?: string;
};

/**
 * Cycle end (ADR-025) and early end (ADR-023 §4) orchestration.
 * Early end: confirm → today is the last day → cycle-end review.
 * Review: save Review scope cycle_end → the season is completed → route by decision.
 */
export function useAppCycleEnd(options: {
  cycles: Cycle[];
  reviews: Review[];
  logicalToday: string;
  earlyEndRequest: EarlyEndRequest | null;
  setEarlyEndRequest: (r: EarlyEndRequest | null) => void;
  cycleEndReviewCycleId: string | null;
  setCycleEndReviewCycleId: (id: string | null) => void;
  setCreateCyclePrefill: (p: CreateCyclePrefill | null) => void;
  setIsCreateCycleModalOpen: (open: boolean) => void;
  setIsCycleSettingsOpen: (open: boolean) => void;
  onUpdateCycle: (cycle: Cycle) => unknown;
  onCreateReview: (input: CreateReviewInput) => unknown;
  /** «فعلاً نه»: back to the Battlefield on today. */
  onStop: () => void;
}) {
  const {
    cycles,
    reviews,
    logicalToday,
    earlyEndRequest,
    setEarlyEndRequest,
    cycleEndReviewCycleId,
    setCycleEndReviewCycleId,
    setCreateCyclePrefill,
    setIsCreateCycleModalOpen,
    setIsCycleSettingsOpen,
    onUpdateCycle,
    onCreateReview,
    onStop,
  } = options;

  const earlyEndCycle = useMemo(
    () => (earlyEndRequest ? cycles.find((c) => c.id === earlyEndRequest.cycleId) || null : null),
    [earlyEndRequest, cycles]
  );
  // Closing on today itself is an ordinary early end, and the confirmation says so.
  const closeDate = earlyEndRequest?.month?.endDate;
  const earlyEndMonthEnd = closeDate && closeDate < logicalToday ? closeDate : null;
  const cycleEndReviewCycle = useMemo(
    () => (cycleEndReviewCycleId ? cycles.find((c) => c.id === cycleEndReviewCycleId) || null : null),
    [cycleEndReviewCycleId, cycles]
  );
  const cycleEndSavedReview = useMemo(
    () => (cycleEndReviewCycle ? findCycleEndReview(cycleEndReviewCycle, reviews) || null : null),
    [cycleEndReviewCycle, reviews]
  );

  const handleRequestEarlyEnd = useCallback(
    (request: EarlyEndRequest) => {
      const target = cycles.find((c) => c.id === request.cycleId);
      if (!target || !canEndCycleEarly(target, logicalToday)) return;
      // The confirmation replaces the layer that asked for it (settings / create form).
      setIsCycleSettingsOpen(false);
      setIsCreateCycleModalOpen(false);
      setEarlyEndRequest(request);
    },
    [cycles, logicalToday, setIsCycleSettingsOpen, setIsCreateCycleModalOpen, setEarlyEndRequest]
  );

  const handleConfirmEarlyEnd = useCallback(() => {
    if (!earlyEndRequest) return;
    const target = cycles.find((c) => c.id === earlyEndRequest.cycleId);
    setEarlyEndRequest(null);
    if (!target || !canEndCycleEarly(target, logicalToday)) return;
    const { month } = earlyEndRequest;
    if (month) {
      // «بستن فصل» of a month review is the season-end review itself; no second one opens.
      const closed = applyEarlyEnd(target, month.endDate, new Date().toISOString());
      void onUpdateCycle({ ...closed, reportRead: true });
      void onCreateReview({
        scope: 'cycle_end',
        cycleId: target.id,
        periodStart: target.startDate,
        periodEnd: closed.endDate,
        decision: 'stop',
        note: month.note,
      });
      onStop();
      return;
    }
    void onUpdateCycle(applyEarlyEnd(target, logicalToday, new Date().toISOString()));
    // Weekly «پایان»: the weekly stop is stored only now that the end is real.
    if (earlyEndRequest.weekly) {
      void onCreateReview({
        scope: 'weekly',
        cycleId: target.id,
        periodStart: earlyEndRequest.weekly.periodStart,
        periodEnd: earlyEndRequest.weekly.periodEnd,
        decision: 'stop',
        note: earlyEndRequest.weekly.note,
      });
    }
    setCycleEndReviewCycleId(target.id);
  }, [earlyEndRequest, cycles, logicalToday, onUpdateCycle, onCreateReview, setEarlyEndRequest, setCycleEndReviewCycleId, onStop]);

  const handleCycleEndDecide = useCallback(
    (cycle: Cycle, decision: CycleEndDecision, note?: string) => {
      void onCreateReview({
        scope: 'cycle_end',
        cycleId: cycle.id,
        periodStart: cycle.startDate,
        periodEnd: cycle.endDate,
        decision,
        note,
      });
      // The review completes the season; it never archives it or locks its days (ADR-046 §4).
      void onUpdateCycle({ ...cycle, reportRead: true });
      setCycleEndReviewCycleId(null);
      const destination = cycleEndDestination(decision);
      if (destination === 'create_prefilled') {
        setCreateCyclePrefill(continuePrefillFromCycle(cycle));
        setIsCreateCycleModalOpen(true);
      } else if (destination === 'create_with_reference') {
        // The previous meaning shows beside the form as reference only (never copied).
        setCreateCyclePrefill(null);
        setIsCreateCycleModalOpen(true);
      } else {
        onStop();
      }
    },
    [onCreateReview, onUpdateCycle, setCycleEndReviewCycleId, setCreateCyclePrefill, setIsCreateCycleModalOpen, onStop]
  );

  return {
    earlyEndCycle,
    earlyEndMonthEnd,
    cycleEndReviewCycle,
    cycleEndSavedReview,
    handleRequestEarlyEnd,
    handleConfirmEarlyEnd,
    handleCycleEndDecide,
  };
}
