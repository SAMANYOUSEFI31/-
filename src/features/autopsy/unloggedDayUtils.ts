/**
 * Unlogged (no DailyLog row) ≠ incomplete helpers for Home (S2 §5.2).
 */

import { logBelongsToCycle } from '../../../shared/engine/cycleDayRange';
import type { Cycle, DailyLog } from '../../../shared/types';
import { addDaysToDate } from '../../../shared/utils/dateUtils';
import {
  cycleEndDateFromStart,
  resolveCycleLengthDays,
} from '../../../shared/config/cycleConfig';
import {
  createVirtualIncompletePlaceholder,
  getCycleIncompleteCandidateDateRange,
  isVirtualIncompletePlaceholder,
} from '../../../shared/engine/incompleteAutopsy';
import { isUnloggedDayLog } from '../../../shared/engine/bushidoCalculations';

export function createUnloggedPlaceholder(cycleId: string, date: string): DailyLog {
  return createVirtualIncompletePlaceholder(cycleId, date);
}

export function isUnloggedPlaceholder(
  log: { id?: string; isVirtual?: boolean; isSyncing?: boolean } | null | undefined
): boolean {
  if (!log || log.isSyncing) return false;
  return isVirtualIncompletePlaceholder(log);
}

/**
 * Past days in the active cycle with no real DailyLog row, or a row that only holds the
 * mission pick (intent, not a report — ADR-038).
 * Days pending in the offline queue should be filtered by the caller (syncing).
 */
export function deriveUnloggedDays(
  currentCycle: Cycle | null | undefined,
  logs: DailyLog[],
  logicalToday: string,
  pendingLogDates: ReadonlySet<string> = new Set()
): DailyLog[] {
  if (!currentCycle?.startDate) return [];

  const range = getCycleIncompleteCandidateDateRange(currentCycle, logicalToday);
  if (!range) return [];

  const lengthDays = resolveCycleLengthDays(currentCycle);
  const cycleEnd =
    currentCycle.endDate && currentCycle.endDate >= currentCycle.startDate
      ? currentCycle.endDate
      : cycleEndDateFromStart(currentCycle.startDate, lengthDays);

  const realDates = new Set<string>();
  for (const log of logs) {
    // Date decides the season (cycleDayRange.ts): a row written between seasons counts here.
    if (!logBelongsToCycle(log, { id: currentCycle.id, startDate: currentCycle.startDate, endDate: cycleEnd })) continue;
    if (isUnloggedDayLog(log)) continue;
    realDates.add(log.date);
  }

  const list: DailyLog[] = [];
  let checkDate = range.startDate;
  while (checkDate < range.endDateExclusive) {
    if (pendingLogDates.has(checkDate)) {
      checkDate = addDaysToDate(checkDate, 1);
      continue;
    }
    if (!realDates.has(checkDate)) {
      list.push(createUnloggedPlaceholder(currentCycle.id, checkDate));
    }
    checkDate = addDaysToDate(checkDate, 1);
  }

  return list.sort((a, b) => a.date.localeCompare(b.date));
}
