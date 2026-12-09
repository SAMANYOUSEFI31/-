import { useBushido } from '../BushidoContext';
import type { BushidoCycleFacade } from '../bushidoContextTypes';

/** Cycle/day/habit slice for battlefield and archives consumers. */
export function useBushidoCycle(): BushidoCycleFacade {
  const ctx = useBushido();
  return {
    systemState: ctx.systemState,
    logs: ctx.logs,
    activeCycleId: ctx.activeCycleId,
    selectedDate: ctx.selectedDate,
    currentCycle: ctx.currentCycle,
    cycleMetrics: ctx.cycleMetrics,
    selectDate: ctx.selectDate,
    setActiveCycleId: ctx.setActiveCycleId,
    updateLog: ctx.updateLog,
    updateCycle: ctx.updateCycle,
    deleteCycle: ctx.deleteCycle,
    createNewCycle: ctx.createNewCycle,
    toggleHabit: ctx.toggleHabit,
    submitAutopsy: ctx.submitAutopsy,
    isAutopsyLocked: ctx.isAutopsyLocked,
    unresolvedAutopsyLog: ctx.unresolvedAutopsyLog,
    autopsyTargetLog: ctx.autopsyTargetLog,
    openAutopsy: ctx.openAutopsy,
    closeAutopsy: ctx.closeAutopsy
  };
}
