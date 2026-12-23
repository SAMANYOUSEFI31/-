import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Cycle, DailyLog, Goal, GoalCheckin, GoalHabit, Review } from '../../../shared/types';
import { computeDailyProperties } from '../../../shared/engine/bushidoCalculations';
import { deriveIncompleteUnresolvedLogs } from '../../../shared/engine/incompleteAutopsy';
import { compareCycleLogs, logBelongsToCycle } from '../../../shared/engine/cycleDayRange';
import { hardDayStep } from '../../../shared/engine/hardDay';
import { isLoneSlip } from '../../../shared/engine/returnAbsence';
import { goalLinkedSummary, goalReviewDue } from '../../../shared/engine/goalsEngine';
import { findDueMonthReview, findDueWeeklyWindow } from '../../../shared/engine/reviewEngine';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';
import { addDaysToDate } from '../../../shared/utils/dateUtils';
import { safeGetLocalStorage } from '../../sync/storageUtils';
import { getOfflineQueue } from '../../sync/offlineQueue/queueState';
import {
  isMissedDayReviewDismissed,
  rememberMissedDayReviewDismissal,
} from '../autopsy/missedDayReviewDismissal';
import { deriveUnloggedDays } from '../autopsy/unloggedDayUtils';
import { useGoalFocus } from '../goals/GoalFocusContext';
import { goalLinkContext, type GoalLinksModel } from '../goals/goalLinksModel';
import { useGoalEndSnooze } from '../goals/useGoalEndSnooze';
import { isGoalEndSnoozed, onlyYesterday } from './dueQueue';
import { useReviewSnooze } from './useReviewSnooze';

/**
 * What can be due on the battlefield, and what «بعداً» hid on this device. Which one shows is
 * decided by `resolveDueLayer` (dueQueue.ts) in the view; the cards are in BattlefieldDueSlot.
 */
export function useBattlefieldDue(options: {
  currentCycle: Cycle | null;
  cycles: Cycle[];
  logs: DailyLog[];
  reviews: Review[];
  goals: Goal[];
  goalHabits: GoalHabit[];
  goalCheckins: GoalCheckin[];
  goalLinks?: Pick<GoalLinksModel, 'links' | 'pillarLinks'>;
  featureFlags: FeatureFlags | null;
  ownerId: string | null;
  logicalToday: string;
  /** Accepted on another device: the move is already on today's row. */
  todayHasReturnMove: boolean;
  /** «مأموریت امروز» when today is on screen (the due cards show only then). */
  todayMissionHabitId: string | null;
  canReviewMonth: boolean;
}) {
  const {
    currentCycle, cycles, logs, reviews, goals, goalHabits, goalCheckins, goalLinks,
    featureFlags, ownerId, logicalToday, todayHasReturnMove, todayMissionHabitId, canReviewMonth,
  } = options;
  const goalFocus = useGoalFocus();

  const pendingLogDates = useMemo(() => {
    const dates = new Set<string>();
    try {
      const queue = getOfflineQueue(ownerId);
      for (const item of queue) {
        if (item.type === 'UPDATE_LOG' && item.payload?.date) {
          dates.add(String(item.payload.date));
        }
      }
    } catch {
      // ignore storage failures
    }
    return dates;
  }, [ownerId, logs]);

  // Real incomplete past days — optional Confront/Return review (S2b: no debt)
  const unresolvedPastLogs: DailyLog[] = useMemo(() => {
    return onlyYesterday(deriveIncompleteUnresolvedLogs(currentCycle, logs, logicalToday), logicalToday);
  }, [currentCycle, logs, logicalToday]);

  const unloggedPastLogs: DailyLog[] = useMemo(() => {
    return onlyYesterday(deriveUnloggedDays(currentCycle, logs, logicalToday, pendingLogDates), logicalToday);
  }, [currentCycle, logs, logicalToday, pendingLogDates]);

  const loneSlip = useMemo(() => isLoneSlip(currentCycle, logs, logicalToday), [currentCycle, logs, logicalToday]);

  const hardDay = useMemo(
    () => hardDayStep(goalHabits, goalFocus(logicalToday), todayMissionHabitId),
    [goalHabits, goalFocus, logicalToday, todayMissionHabitId]
  );

  const incompleteUnresolvedDates = useMemo(
    () => unresolvedPastLogs.map((log) => log.date),
    [unresolvedPastLogs]
  );

  const [isMissedDayReviewHidden, setIsMissedDayReviewHidden] = useState(false);

  useEffect(() => {
    if (!currentCycle?.id) {
      setIsMissedDayReviewHidden(false);
      return;
    }
    setIsMissedDayReviewHidden(
      isMissedDayReviewDismissed(currentCycle.id, logicalToday, incompleteUnresolvedDates)
    );
  }, [currentCycle?.id, logicalToday, incompleteUnresolvedDates]);

  const dismissMissedDayReview = useCallback(() => {
    if (!currentCycle?.id) return;
    rememberMissedDayReviewDismissal(currentCycle.id, logicalToday, incompleteUnresolvedDates);
    setIsMissedDayReviewHidden(true);
  }, [currentCycle?.id, logicalToday, incompleteUnresolvedDates]);

  // «نبودم» / «بعداً» on the unlogged-day card is remembered for that day (was: in memory only,
  // so a reload brought it back — docs/reference/09 D7). Separate key from the incomplete card.
  const unloggedDismissKey = currentCycle?.id ? `${currentCycle.id}:unlogged` : '';
  const unloggedDates = useMemo(() => unloggedPastLogs.map((log) => log.date), [unloggedPastLogs]);
  const [isUnloggedHidden, setIsUnloggedHidden] = useState(false);
  useEffect(() => {
    setIsUnloggedHidden(
      Boolean(unloggedDismissKey) && isMissedDayReviewDismissed(unloggedDismissKey, logicalToday, unloggedDates)
    );
  }, [unloggedDismissKey, logicalToday, unloggedDates]);
  const dismissUnloggedReview = useCallback(() => {
    if (unloggedDismissKey) rememberMissedDayReviewDismissal(unloggedDismissKey, logicalToday, unloggedDates);
    setIsUnloggedHidden(true);
  }, [unloggedDismissKey, logicalToday, unloggedDates]);
  // «قبول حرکت بعدی» / «رد کردن» close the card for the day; before, neither hid it and
  // «رد کردن» did nothing visible (docs/reference/09 D13).
  const nextMoveKey = `bushido_next_move_${logicalToday}`;
  const [nextMoveClosedOn, setNextMoveClosedOn] = useState<string | null>(null);
  const isNextMoveClosed =
    todayHasReturnMove ||
    nextMoveClosedOn === logicalToday ||
    Boolean(safeGetLocalStorage(nextMoveKey)) ||
    Boolean(safeGetLocalStorage(`${nextMoveKey}_dismissed`));
  const { until: weeklySnoozeUntil, snooze: snoozeWeekly } = useReviewSnooze(
    'bushido_weekly_snooze_', currentCycle?.id, logicalToday
  );
  const { until: cycleEndSnoozeUntil, snooze: snoozeCycleEnd } = useReviewSnooze(
    'bushido_cycle_end_snooze_', currentCycle?.id, logicalToday
  );

  const dueWeeklyWindow = useMemo(() => {
    if (!currentCycle || !isFeatureEnabled(featureFlags, 'weeklyReview')) return null;
    return findDueWeeklyWindow(currentCycle, reviews, logicalToday, weeklySnoozeUntil);
  }, [currentCycle, featureFlags, reviews, logicalToday, weeklySnoozeUntil]);

  // ADR-046 §3: the month that just ended, whether the season already goes on or stops there.
  const dueMonth = useMemo(
    () => (currentCycle && canReviewMonth ? findDueMonthReview(currentCycle, cycles, reviews, logicalToday) : null),
    [currentCycle, cycles, reviews, logicalToday, canReviewMonth]
  );

  // «بعداً» hides the card for 24 hours on this device, including the Goals tab (09 D3).
  const { snoozes: goalEndSnoozes, snooze: snoozeGoalEnd } = useGoalEndSnooze();

  const dueGoalEnd = useMemo(() => {
    if (!isFeatureEnabled(featureFlags, 'goals')) return null;
    const now = Date.now();
    const candidate = goals.find(
      (g) =>
        goalReviewDue(g, reviews, logicalToday) && !isGoalEndSnoozed(goalEndSnoozes, g.id, now)
    );
    return candidate || null;
  }, [featureFlags, goals, reviews, logicalToday, goalEndSnoozes]);

  const goalCtx = useMemo(
    () =>
      goalLinkContext(goalHabits, goalCheckins, {
        links: goalLinks?.links || [],
        pillarLinks: goalLinks?.pillarLinks || [],
        pillarLogs: logs,
      }),
    [goalHabits, goalCheckins, goalLinks, logs]
  );

  const dueGoalEndCounts = useMemo(() => {
    if (!dueGoalEnd) return { expected: 0, done: 0, missed: 0, unlogged: 0 };
    return goalLinkedSummary(dueGoalEnd, goalCtx, logicalToday);
  }, [dueGoalEnd, goalCtx, logicalToday]);

  const dueGoalEndChildren = useMemo(() => {
    if (!dueGoalEnd || dueGoalEnd.parentId) return [];
    const kids = goals.filter((g) => g.parentId === dueGoalEnd.id);
    return kids.map((child) => ({
      title: child.title,
      counts: goalLinkedSummary(child, goalCtx, logicalToday),
    }));
  }, [dueGoalEnd, goals, goalCtx, logicalToday]);

  const weeklyCounts = useMemo(() => {
    if (!dueWeeklyWindow) {
      return { standard: 0, incomplete: 0, unlogged: 0 };
    }
    let standard = 0;
    let incomplete = 0;
    let unlogged = 0;
    let cursor = dueWeeklyWindow.periodStart;
    while (cursor <= dueWeeklyWindow.periodEnd && cursor < logicalToday) {
      const log = currentCycle
        ? logs.filter((l) => l.date === cursor && logBelongsToCycle(l, currentCycle)).sort(compareCycleLogs(currentCycle.id))[0]
        : undefined;
      const c = log ? computeDailyProperties(log, logicalToday, goalFocus(cursor)) : null;
      if (!c || c.statusType === 'unlogged') {
        if (!pendingLogDates.has(cursor)) unlogged += 1;
      } else if (c.isStandard) {
        standard += 1;
      } else {
        incomplete += 1;
      }
      cursor = addDaysToDate(cursor, 1);
    }
    return { standard, incomplete, unlogged };
  }, [dueWeeklyWindow, logs, logicalToday, currentCycle?.id, pendingLogDates, goalFocus]);

  return {
    pendingLogDates,
    loneSlip,
    hardDay,
    unresolvedPastLogs,
    isMissedDayReviewHidden,
    dismissMissedDayReview,
    unloggedPastLogs,
    isUnloggedHidden,
    dismissUnloggedReview,
    nextMoveKey,
    isNextMoveClosed,
    setNextMoveClosedOn,
    snoozeWeekly,
    cycleEndSnoozeUntil,
    snoozeCycleEnd,
    dueWeeklyWindow,
    weeklyCounts,
    dueMonth,
    dueGoalEnd,
    dueGoalEndCounts,
    dueGoalEndChildren,
    snoozeGoalEnd,
  };
}

export type BattlefieldDue = ReturnType<typeof useBattlefieldDue>;
