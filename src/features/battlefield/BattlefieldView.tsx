import { InfoTip } from '../../shared/components/feedback/InfoTip';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { DailyLog, Cycle, CycleMetrics, HabitKey, Goal, GoalHabit, GoalCheckin } from '../../../shared/types';
import { resolveFoundationHabits, computeDailyProperties } from '../../../shared/engine/bushidoCalculations';
import { addDaysToDate, getRelativeDateLabel, formatPersianDate } from '../../../shared/utils/dateUtils';
import {
  confirmTimeZoneShift,
  resolveOpenLogicalToday,
} from '../../shared/utils/logicalDayLock';
import { isDateBeforeCycleStart } from '../../../shared/engine/cycleDayRange';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { safeGetLocalStorage, safeSetLocalStorage } from '../../sync/storageUtils';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';
import { CustomHabitPrompt } from '../habits/CustomHabitPrompt';
import { NextMoveCard } from '../return-path/NextMoveCard';
import { MissedDayReviewCard } from '../autopsy/MissedDayReviewCard';
import { createVirtualIncompletePlaceholder, deriveIncompleteUnresolvedLogs } from '../../../shared/engine/incompleteAutopsy';
import { deriveUnloggedDays } from '../autopsy/unloggedDayUtils';
import { WeeklyReviewCard } from '../reviews/WeeklyReviewCard';
import { CycleEndDueCard } from '../reviews/CycleEndDueCard';
import { isCycleEndReviewDue, findLiveCycleOtherThan } from '../../../shared/engine/cycleEnd';
import { GoalsTodayBlock } from '../goals/GoalsTodayBlock';
import { GoalEndReviewCard, type GoalEndDecision } from '../goals/GoalEndReviewCard';
import { useGoalEndSnooze } from '../goals/useGoalEndSnooze';
import { findDueWeeklyWindow } from '../../../shared/engine/reviewEngine';
import {
  absenceBandFromGapDays,
  daysSinceLastHomeLog,
  returnNoticeFa,
} from '../../../shared/engine/returnAbsence';
import { goalReviewDue, goalLinkedSummary } from '../../../shared/engine/goalsEngine';
import { goalLinkContext, type GoalLinksModel } from '../goals/goalLinksModel';
import { REVIEW_CONFIG } from '../../../shared/config/reviewConfig';
import { getOfflineQueue } from '../../sync/offlineQueue/queueState';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';
import type { Review } from '../../../shared/types';
import {
  isMissedDayReviewDismissed,
  rememberMissedDayReviewDismissal,
} from '../autopsy/missedDayReviewDismissal';
import { 
  Target, 
  Lock, 
  Calendar, 
  Zap, 
  FileText, 
  Swords,
  ShieldCheck,
  X,
  Compass,
  Rocket,
  Check
} from 'lucide-react';
import { InlineNotice, InlineNoticeAction } from '../../shared/components/feedback/InlineNotice';
import { BattlefieldDayNavigator } from './components/BattlefieldDayNavigator';
import { BattlefieldHabitCard } from './components/BattlefieldHabitCard';
import { BattlefieldCoachBanner } from './components/BattlefieldCoachBanner';
import { BattlefieldScoreHeader } from './components/BattlefieldScoreHeader';
import {
  resolveDueLayer,
  isMissedDayLayer,
  onlyYesterday,
  isGoalEndSnoozed,
} from './dueQueue';
import { isSampleCycle } from '../../../shared/engine/sampleData';

import { Button, TextArea } from '../../design-system';
import { NoteConflictChoice } from './NoteConflictChoice';
import {
  clearNoteConflict,
  readNoteConflict,
  readTickChangeTrace,
} from '../../sync/conflictIntent';
import {
  markFormDirty,
  readNamespacedDraft,
  writeNamespacedDraft,
} from '../../shared/pwa/formDrafts';
import { UndoNotice, useUndoNotice } from '../goals/UndoNotice';
import { isAnyOverlayOpen } from '../../shared/hooks/useBodyScrollLock';
import { resolveBattlefieldArrowDayDelta } from './dayNavKeyboard';
import { isVirtualIncompletePlaceholder } from '../../../shared/engine/incompleteAutopsy';
interface BattlefieldViewProps {
  currentCycle: Cycle | null;
  metrics?: CycleMetrics | null;
  logs: DailyLog[];
  reviews?: Review[];
  goals?: Goal[];
  goalHabits?: GoalHabit[];
  goalCheckins?: GoalCheckin[];
  /** M2: habit ↔ goal links + read-only pillar links (one tick counts for every linked goal). */
  goalLinks?: Pick<GoalLinksModel, 'links' | 'pillarLinks'>;
  selectedDate: string;
  nightOwlCutoffHour?: number;
  featureFlags?: FeatureFlags | null;
  ownerId?: string | null;
  onSelectDate: (date: string) => void;
  onUpdateLog: (log: DailyLog) => void;
  onOpenAutopsy: (log: DailyLog) => void;
  onNavigateToArchives?: () => void;
  onOpenCreateCycle?: () => void;
  /** All cycles: an archived cycle's banner points to the live one instead of «شروع چرخه». */
  cycles?: Cycle[];
  /** Switches the viewed cycle (archived banner → live cycle). */
  onSelectCycle?: (cycle: Cycle) => void;
  onNavigateToHabitsGuide?: () => void;
  onUpdateCycle?: (cycle: Cycle) => void;
  onCreateReview?: (input: {
    scope: string;
    cycleId?: string;
    goalId?: string;
    periodStart: string;
    periodEnd: string;
    decision: string;
    note?: string;
  }) => void;
  onOpenCycleSettings?: () => void;
  /** Opens the cycle-end review (ADR-025). */
  onOpenCycleEndReview?: () => void;
  /** Weekly «پایان»: opens the early-end confirmation; the weekly stop is stored on confirm. */
  onRequestEarlyEnd?: (weekly?: { periodStart: string; periodEnd: string; note?: string }) => void;
  onNavigateToGoals?: () => void;
  onToggleGoalHabitDone?: (habit: GoalHabit, date: string) => void;
  onMarkGoalHabitMissed?: (habit: GoalHabit, date: string) => void;
  onClearGoalHabitMissed?: (habit: GoalHabit, date: string) => void;
  onGoalEndDecide?: (goal: Goal, decision: GoalEndDecision, note?: string) => void;
}

const BattlefieldViewComponent: React.FC<BattlefieldViewProps> = ({
  currentCycle,
  metrics,
  logs,
  reviews = [],
  goals = [],
  goalHabits = [],
  goalCheckins = [],
  goalLinks,
  selectedDate,
  nightOwlCutoffHour = 4,
  featureFlags = null,
  ownerId = null,
  onSelectDate,
  onUpdateLog,
  onOpenAutopsy,
  onNavigateToArchives,
  onOpenCreateCycle,
  cycles = [],
  onSelectCycle,
  onNavigateToHabitsGuide,
  onUpdateCycle,
  onCreateReview,
  onOpenCycleSettings,
  onOpenCycleEndReview,
  onRequestEarlyEnd,
  onNavigateToGoals,
  onToggleGoalHabitDone,
  onMarkGoalHabitMissed,
  onClearGoalHabitMissed,
  onGoalEndDecide,
}) => {
  const [logicalDayEpoch, setLogicalDayEpoch] = useState(0);
  const openDay = resolveOpenLogicalToday(nightOwlCutoffHour);
  const logicalToday = openDay.logicalToday;
  void logicalDayEpoch;
  const isToday = selectedDate === logicalToday;
  const isCycleArchived = !!currentCycle?.isArchived;
  const liveCycleElsewhere = isCycleArchived
    ? findLiveCycleOtherThan(cycles, currentCycle?.id, logicalToday)
    : undefined;
  const isFuture = selectedDate > logicalToday;
  const isPast = selectedDate < logicalToday;
  const foundationHabits = useMemo(
    () => resolveFoundationHabits(currentCycle),
    [currentCycle?.customHabitTitle, currentCycle?.customHabitSubtitle, currentCycle?.id]
  );


  // Demo data clarification banner state (persisted)
  const isDemoCyclePreview = isSampleCycle(currentCycle);
  const habitPromptStorageKey = currentCycle
    ? `bushido_custom_habit_prompt_dismissed:${currentCycle.id}`
    : 'bushido_custom_habit_prompt_dismissed:none';
  const [showHabitPrompt, setShowHabitPrompt] = useState(false);

  useEffect(() => {
    if (!currentCycle || isDemoCyclePreview || currentCycle.customHabitTitle?.trim()) {
      setShowHabitPrompt(false);
      return;
    }
    setShowHabitPrompt(safeGetLocalStorage(habitPromptStorageKey) !== 'true');
  }, [
    currentCycle?.id,
    currentCycle?.customHabitTitle,
    isDemoCyclePreview,
    habitPromptStorageKey,
  ]);

  const dismissHabitPrompt = useCallback(() => {
    safeSetLocalStorage(habitPromptStorageKey, 'true');
    setShowHabitPrompt(false);
  }, [habitPromptStorageKey]);

  // Find or construct memoized stable log for selected date
  const activeLog: DailyLog = useMemo(() => {
    const found = logs.find(l => l.date === selectedDate);
    if (found) return found;
    // Missing row stays unlogged. Do not invent a real empty DailyLog.
    return createVirtualIncompletePlaceholder(currentCycle?.id || '', selectedDate);
  }, [logs, selectedDate, currentCycle?.id]);

  // Local state for smooth, real-time typing in notes without UI stutter
  const [notesValue, setNotesValue] = useState(activeLog?.notes || '');
  const [isSaved, setIsSaved] = useState(true);
  const [noteConflict, setNoteConflict] = useState(() =>
    readNoteConflict(ownerId, 'daily-notes', selectedDate)
  );
  const tickTrace = readTickChangeTrace(ownerId, selectedDate);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Local optimistic state for zero-latency synchronous habit check toggles
  const [optimisticLog, setOptimisticLog] = useState<DailyLog | null>(null);
  const undo = useUndoNotice();
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const syncOnline = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  // Keep latest notes, activeLog, and handler in refs to guarantee zero data-loss on rapid unmount / date switch / rapid habit taps
  const latestNotesRef = useRef(notesValue);
  latestNotesRef.current = notesValue;

  const latestActiveLogRef = useRef<DailyLog>(activeLog);

  // Sync ref with props/state whenever activeLog or optimisticLog changes
  useEffect(() => {
    if (optimisticLog && optimisticLog.date === selectedDate) {
      latestActiveLogRef.current = optimisticLog;
    } else if (activeLog && activeLog.date === selectedDate) {
      latestActiveLogRef.current = activeLog;
    }
  }, [activeLog, optimisticLog, selectedDate]);

  // Derived currentActiveLog: prioritizes local optimistic state for 0ms visual feedback
  const currentActiveLog: DailyLog = useMemo(() => {
    if (optimisticLog && optimisticLog.date === selectedDate) {
      return optimisticLog;
    }
    return activeLog;
  }, [optimisticLog, selectedDate, activeLog]);

  // Reconcile optimisticLog when props.logs updates with latest mutations or when date changes
  useEffect(() => {
    const currentInLogs = logs.find(l => l.date === selectedDate);
    if (optimisticLog && optimisticLog.date === selectedDate && currentInLogs) {
      const allMatch = foundationHabits.every(h => Boolean(currentInLogs[h.key]) === Boolean(optimisticLog[h.key])) &&
        Boolean(currentInLogs.specialMission) === Boolean(optimisticLog.specialMission);
      if (allMatch) {
        setOptimisticLog(null);
      }
    }
  }, [logs, optimisticLog, selectedDate]);

  const onUpdateLogRef = useRef(onUpdateLog);
  onUpdateLogRef.current = onUpdateLog;

  const isCycleArchivedRef = useRef(isCycleArchived);
  isCycleArchivedRef.current = isCycleArchived;

  const isFutureRef = useRef(isFuture);
  isFutureRef.current = isFuture;

  // Date the in-memory notes belong to. Declared before flush so a day change
  // writes the pending text onto that day, not the destination day.
  const lastSyncDateRef = useRef(selectedDate);
  const logsRef = useRef(logs);
  logsRef.current = logs;
  const currentCycleRef = useRef(currentCycle);
  currentCycleRef.current = currentCycle;
  const logicalTodayRef = useRef(logicalToday);
  logicalTodayRef.current = logicalToday;
  const isDemoCyclePreviewRef = useRef(isDemoCyclePreview);
  isDemoCyclePreviewRef.current = isDemoCyclePreview;

  // Flush any pending note changes immediately onto the day they were typed.
  const flushPendingNotes = useCallback(() => {
    const notesDate = lastSyncDateRef.current;
    const cycle = currentCycleRef.current;
    if (!notesDate || !cycle || isCycleArchivedRef.current || isDemoCyclePreviewRef.current) return;
    if (notesDate > logicalTodayRef.current) return;
    if (notesDate > cycle.endDate || isDateBeforeCycleStart(cycle, notesDate)) return;

    const found = logsRef.current.find(l => l.date === notesDate);
    const currentActiveLog = (latestActiveLogRef.current && latestActiveLogRef.current.date === notesDate)
      ? latestActiveLogRef.current
      : found ?? createVirtualIncompletePlaceholder(cycle.id, notesDate);
    const currentVal = latestNotesRef.current;
    if (currentVal !== (currentActiveLog.notes || '')) {
      const updated: DailyLog = {
        ...currentActiveLog,
        notes: currentVal
      };
      latestActiveLogRef.current = updated;
      onUpdateLogRef.current(updated);
      setIsSaved(true);
    }
  }, []);
  useEffect(() => {
    if (lastSyncDateRef.current !== selectedDate) {
      flushPendingNotes();
      setNotesValue(activeLog?.notes || '');
      setIsSaved(true);
      lastSyncDateRef.current = selectedDate;
      latestActiveLogRef.current = activeLog;
      setOptimisticLog(null);
    } else if (isSaved && notesValue !== (activeLog?.notes || '')) {
      const pendingConflict = readNoteConflict(ownerId, 'daily-notes', selectedDate);
      if (pendingConflict) {
        setNoteConflict(pendingConflict);
        setNotesValue(pendingConflict.localText);
      } else {
        const draft = readNamespacedDraft(ownerId, `daily-notes:${selectedDate}`);
        if (draft && draft !== (activeLog?.notes || '')) {
          setNotesValue(draft);
          setIsSaved(false);
        } else {
          setNotesValue(activeLog?.notes || '');
        }
      }
    }
    setNoteConflict(readNoteConflict(ownerId, 'daily-notes', selectedDate));
  }, [selectedDate, activeLog?.notes, isSaved, flushPendingNotes, activeLog, ownerId]);

  // Auto-resize textarea height to fit content naturally without awkward drag scroll
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.max(80, textareaRef.current.scrollHeight)}px`;
    }
  }, [notesValue]);

  // Ensure any unsaved pending notes are always flushed on unmount
  useEffect(() => {
    return () => {
      flushPendingNotes();
    };
  }, [flushPendingNotes]);

  // Debounced auto-save to global store
  useEffect(() => {
    if (isCycleArchived || isFuture || isSaved || noteConflict) return;

    const timer = setTimeout(() => {
      const currentActiveLog = (latestActiveLogRef.current && latestActiveLogRef.current.date === selectedDate)
        ? latestActiveLogRef.current
        : activeLog;
      if (currentActiveLog) {
        const updated: DailyLog = {
          ...currentActiveLog,
          notes: notesValue
        };
        latestActiveLogRef.current = updated;
        onUpdateLogRef.current(updated);
        setIsSaved(true);
        markFormDirty(`battlefield-notes:${selectedDate}`, false);
        writeNamespacedDraft(ownerId, `daily-notes:${selectedDate}`, '');
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [notesValue, isSaved, isCycleArchived, isFuture, selectedDate, activeLog, noteConflict, ownerId]);

  // Track navigation direction for directional slide animation (1: next, -1: prev)
  const [navDirection, setNavDirection] = useState<number>(0);

  // Touch swipe gesture handlers (smart touch-area: works across canvas with strict deliberate thresholds)
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const cycleStartDate = currentCycle?.startDate || '';

  const computed = useMemo(() => {
    return computeDailyProperties(currentActiveLog, logs, logicalToday, cycleStartDate);
  }, [currentActiveLog, logs, logicalToday, cycleStartDate]);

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
    nextMoveClosedOn === logicalToday ||
    Boolean(safeGetLocalStorage(nextMoveKey)) ||
    Boolean(safeGetLocalStorage(`${nextMoveKey}_dismissed`));
  const [weeklySnoozeUntil, setWeeklySnoozeUntil] = useState<string | null>(() => {
    try {
      return safeGetLocalStorage(`bushido_weekly_snooze_${currentCycle?.id || 'none'}`);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      setWeeklySnoozeUntil(safeGetLocalStorage(`bushido_weekly_snooze_${currentCycle?.id || 'none'}`));
    } catch {
      setWeeklySnoozeUntil(null);
    }
  }, [currentCycle?.id, logicalToday]);

  const dueWeeklyWindow = useMemo(() => {
    if (!currentCycle || !isFeatureEnabled(featureFlags, 'weeklyReview')) return null;
    return findDueWeeklyWindow(currentCycle, reviews, logicalToday, weeklySnoozeUntil);
  }, [currentCycle, featureFlags, reviews, logicalToday, weeklySnoozeUntil]);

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
      }, goals),
    [goalHabits, goalCheckins, goalLinks, logs, goals]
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
      const log = logs.find((l) => l.date === cursor && l.cycleId === currentCycle?.id);
      if (!log) {
        if (!pendingLogDates.has(cursor)) unlogged += 1;
      } else {
        const c = computeDailyProperties(log, logs, logicalToday, cycleStartDate);
        if (c.isStandard) standard += 1;
        else incomplete += 1;
      }
      cursor = addDaysToDate(cursor, 1);
    }
    return { standard, incomplete, unlogged };
  }, [dueWeeklyWindow, logs, logicalToday, currentCycle?.id, pendingLogDates, cycleStartDate]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isAnyOverlayOpen()) return;
      const delta = resolveBattlefieldArrowDayDelta(event, 'rtl');
      if (delta == null) return;
      event.preventDefault();
      setNavDirection(delta);
      onSelectDate(addDaysToDate(selectedDate, delta));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSelectDate, selectedDate]);

  // 1. Guard against No Active Cycle / Compact Empty State (Phase 1A)
  // (Placed AFTER all hooks to strictly adhere to React Rules of Hooks)
  if (!currentCycle || !metrics) {
    // Goals live independently of cycles (ADR-024): without a cycle the user can still log
    // today's goal habits and answer a due goal-end review (docs/reference/09 D2).
    const goalsOn = isFeatureEnabled(featureFlags, 'goals');
    return (
      <div className="space-y-4 w-full" dir="rtl">
        <CompactEmptyCycleState
          onOpenCreateCycle={onOpenCreateCycle || onNavigateToArchives || (() => {})}
          onNavigateToHabitsGuide={onNavigateToHabitsGuide || (() => {})}
        />
        {goalsOn && dueGoalEnd ? (
          <GoalEndReviewCard
            goalId={dueGoalEnd.id}
            goalTitle={dueGoalEnd.title}
            periodStart={dueGoalEnd.startDate}
            periodEnd={dueGoalEnd.endDate}
            counts={dueGoalEndCounts}
            childOutcomes={dueGoalEndChildren}
            onDecide={(decision, note) => onGoalEndDecide?.(dueGoalEnd, decision, note)}
            onDismissLater={() => snoozeGoalEnd(dueGoalEnd.id)}
          />
        ) : null}
        {goalsOn && goals.length > 0 ? (
          <>
          {/* Item 5: without a cycle, earlier days of a running goal stay reachable through the
              same day navigator; there are no home pillars to lock here. */}
          <BattlefieldDayNavigator
            selectedDate={selectedDate}
            logicalToday={logicalToday}
            nightOwlCutoffHour={nightOwlCutoffHour}
            onPrevDay={() => onSelectDate(addDaysToDate(selectedDate, -1))}
            onNextDay={() => onSelectDate(addDaysToDate(selectedDate, 1))}
            onJumpToToday={
              selectedDate !== logicalToday ? () => onSelectDate(logicalToday) : undefined
            }
          />
          <GoalsTodayBlock
            goals={goals}
            habits={goalHabits}
            checkins={goalCheckins}
            links={goalLinks?.links || []}
            selectedDate={selectedDate}
            today={logicalToday}
            isLocked={isFuture}
            onToggleDone={(habit, date) => onToggleGoalHabitDone?.(habit, date)}
            onMarkMissed={(habit, date) => onMarkGoalHabitMissed?.(habit, date)}
            onClearMissed={(habit, date) => onClearGoalHabitMissed?.(habit, date)}
            onOpenGoals={onNavigateToGoals}
          />
          </>
        ) : null}
      </div>
    );
  }

  // Incomplete past days no longer block today's toggles; only archive/future stay non-interactive.
  // After the cycle's last day nothing is logged into it (a log there would be orphaned).
  const isAfterCycleEnd = selectedDate > currentCycle.endDate;
  // A day before the cycle's start is not this cycle's day (item 5; server refuses it too).
  const isBeforeCycleStart = isDateBeforeCycleStart(currentCycle, selectedDate);
  const isPeriodLocked = isCycleArchived || isFuture || isAfterCycleEnd || isBeforeCycleStart;
  // ADR-027 §2: the sample is a read-only preview (no tick, note or review). Goal habits are the
  // user's own data, independent of the cycle, so their panel keeps only the period lock.
  const isLocked = isPeriodLocked || isDemoCyclePreview;
  // ADR-023 §2–3: one due layer at a time, fixed priority, never on sample data.
  const dueLayer = resolveDueLayer({
    isToday,
    isSample: isDemoCyclePreview,
    hasMissedIncomplete: unresolvedPastLogs.length > 0 && !isMissedDayReviewHidden,
    hasMissedUnlogged:
      unloggedPastLogs.length > 0 && unresolvedPastLogs.length === 0 && !isUnloggedHidden,
    hasGoalEndDue: Boolean(dueGoalEnd),
    hasWeeklyDue: Boolean(dueWeeklyWindow),
    hasCycleEndDue: Boolean(onOpenCycleEndReview) && isCycleEndReviewDue(currentCycle, reviews, logicalToday),
  });
  const showMissedDayReview = dueLayer === 'missed_incomplete';
  const showUnloggedReview = dueLayer === 'missed_unlogged';
  const showWeeklyReview = dueLayer === 'weekly';
  const showGoalEndReview = dueLayer === 'goal_end';
  const showCycleEndReview = dueLayer === 'cycle_end';

  const goalsEnabled = isFeatureEnabled(featureFlags, 'goals');

  // ADR-023 §2: the next move is part of the missed-day step — folded inside that one card,
  // never a second return card at the bottom of the battlefield (owner wave item 6).
  const nextMoveSlot =
    isMissedDayLayer(dueLayer) && !isCycleArchived && !isNextMoveClosed ? (
      <NextMoveCard
        embedded
        onDismiss={() => {
          safeSetLocalStorage(`${nextMoveKey}_dismissed`, '1');
          setNextMoveClosedOn(logicalToday);
        }}
        onAccept={(move, contextId) => {
          // Only a flag here: the move text lives in the day note (synced, deleted by
          // reset); a text copy in localStorage outlived reset and logout.
          void contextId;
          safeSetLocalStorage(nextMoveKey, '1');
          setNextMoveClosedOn(logicalToday);
          if (activeLog) {
            // Only the day note. Writing `countermeasure` here made today «مرورشده» (an
            // autopsy field) while it was still in progress — docs/reference/09 D8.
            onUpdateLog({
              ...activeLog,
              notes: activeLog.notes
                ? `${activeLog.notes}\n\nحرکت بعدی: ${move}`
                : `حرکت بعدی: ${move}`,
            });
          }
        }}
      />
    ) : null;

  const toggleHabit = (key: HabitKey) => {
    if (isCycleArchived) {
      soundFX.playWarning();
      return;
    }

    if (isFuture) {
      soundFX.playWarning();
      haptics.warningAlert();
      return;
    }

    if (isLocked) {
      soundFX.playWarning();
      haptics.warningAlert();
      return;
    }

    // Always compute next state from the latest known log for selectedDate to prevent race conditions on rapid taps
    const baseLog = (latestActiveLogRef.current && latestActiveLogRef.current.date === selectedDate)
      ? latestActiveLogRef.current
      : currentActiveLog;

    const nextVal = !baseLog[key];
    const updated: DailyLog = {
      ...baseLog,
      [key]: nextVal
    };

    // Immediately record locally and in optimistic state so UI updates instantaneously in 0ms
    latestActiveLogRef.current = updated;
    setOptimisticLog(updated);

    const habitKeys: HabitKey[] = ['wakeUp', 'workout', 'study', 'journal', 'hardTask'];
    const wasStandard = habitKeys.every(k => baseLog[k]);
    const willBeStandard = habitKeys.every(k => (k === key ? nextVal : updated[k]));

    if (!nextVal) {
      // Unchecking habit
      haptics.uncheckTap();
    } else if (!wasStandard && willBeStandard) {
      if (updated.specialMission) {
        // 10/10 Mastery - Noble Bronze Harmonized Resonance
        soundFX.playMastery();
        haptics.masterySuccess();
      } else {
        // 8/10 Standard Day - Emerald Vitality
        soundFX.playStandardDay();
        haptics.standardDaySuccess();
      }
    } else {
      soundFX.playCheck();
      haptics.lightTap();
    }

    onUpdateLog(updated);
    const previous = { ...baseLog };
    undo.show(nextVal ? 'پایه ثبت شد.' : 'تیک پایه برداشته شد.', () => {
      latestActiveLogRef.current = previous;
      setOptimisticLog(isVirtualIncompletePlaceholder(previous) ? null : previous);
      onUpdateLog(previous);
    });
  };

  const toggleSpecialMission = () => {
    if (isCycleArchived || isLocked || isFuture) {
      soundFX.playWarning();
      haptics.warningAlert();
      return;
    }

    // Always compute next state from the latest known log for selectedDate to prevent race conditions on rapid taps
    const baseLog = (latestActiveLogRef.current && latestActiveLogRef.current.date === selectedDate)
      ? latestActiveLogRef.current
      : currentActiveLog;

    const nextVal = !baseLog.specialMission;
    const updated: DailyLog = {
      ...baseLog,
      specialMission: nextVal
    };

    // Immediately record locally and in optimistic state so UI updates instantaneously in 0ms
    latestActiveLogRef.current = updated;
    setOptimisticLog(updated);

    const habitKeys: HabitKey[] = ['wakeUp', 'workout', 'study', 'journal', 'hardTask'];
    const isStandard = habitKeys.every(k => updated[k]);

    if (!nextVal) {
      haptics.uncheckTap();
    } else if (nextVal && isStandard) {
      // Reached 10/10 Mastery
      soundFX.playMastery();
      haptics.masterySuccess();
    } else {
      soundFX.playCheck();
      haptics.lightTap();
    }

    onUpdateLog(updated);
    const previous = { ...baseLog };
    undo.show(nextVal ? 'ماموریت ویژه ثبت شد.' : 'تیک ماموریت برداشته شد.', () => {
      latestActiveLogRef.current = previous;
      setOptimisticLog(isVirtualIncompletePlaceholder(previous) ? null : previous);
      onUpdateLog(previous);
    });
  };

  const handleNotesChange = (val: string) => {
    if (isLocked) return;
    setNotesValue(val);
    writeNamespacedDraft(ownerId, `daily-notes:${selectedDate}`, val);
    markFormDirty(`battlefield-notes:${selectedDate}`, val !== (activeLog?.notes || ''));
    if (isSaved) {
      setIsSaved(false);
    }
  };

  const handleNotesBlur = () => {
    if (isLocked) return;
    flushPendingNotes();
  };

  const navigateDate = (newDate: string, direction: number) => {
    setNavDirection(direction);
    // Navigation is completely silent per Apple HIG & BENCHMARKS.md audio ergonomics
    onSelectDate(newDate);
  };

  // Touch swipe gesture handlers (smart touch-area: works across canvas with strict deliberate thresholds)
  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('textarea, input, select, [data-no-swipe], [contenteditable="true"]')) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (touch) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;
    const elapsed = Date.now() - touchStartRef.current.time;
    touchStartRef.current = null;

    // Intentional ergonomic gesture detection (APCA / Stoic touch standard):
    // 1. Vector slope: deltaX dominates deltaY (slope > 1.25) to avoid false triggers during vertical scrolling
    // 2. Deliberate horizontal stroke (>= 40px) or rapid flick (>= 28px in < 320ms)
    const isQuickFlick = elapsed < 320 && Math.abs(deltaX) >= 28;
    const isStandardSwipe = Math.abs(deltaX) >= 40;

    if ((isStandardSwipe || isQuickFlick) && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) {
      if (deltaX < 0) {
        // Swipe Left -> Next Day in RTL
        navigateDate(addDaysToDate(selectedDate, 1), 1);
      } else {
        // Swipe Right -> Prev Day in RTL
        navigateDate(addDaysToDate(selectedDate, -1), -1);
      }
    }
  };

  return (
    <div 
      id="battlefield-view-root"
      className="space-y-4 touch-pan-y w-full select-none"
      dir="rtl"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {showHabitPrompt && onUpdateCycle && currentCycle && (
        <CustomHabitPrompt
          isOpen={showHabitPrompt}
          onDismiss={dismissHabitPrompt}
          onSave={({ customHabitTitle, customHabitSubtitle }) => {
            onUpdateCycle({
              ...currentCycle,
              customHabitTitle,
              customHabitSubtitle,
            });
            dismissHabitPrompt();
          }}
        />
      )}

      <BattlefieldDayNavigator
        selectedDate={selectedDate}
        logicalToday={logicalToday}
        nightOwlCutoffHour={nightOwlCutoffHour}
        onPrevDay={() => navigateDate(addDaysToDate(selectedDate, -1), -1)}
        onNextDay={() => navigateDate(addDaysToDate(selectedDate, 1), 1)}
      />

      {!isOnline ? (
        <p
          id="battlefield-offline-status"
          role="status"
          className="text-xs text-role-secondary leading-relaxed text-start px-1"
        >
          آفلاین هستی؛ ثبت روی این دستگاه می‌ماند و بعد همگام می‌شود.
        </p>
      ) : !isDemoCyclePreview && (pendingLogDates.has(selectedDate) || currentActiveLog.isSynced === false) ? (
        <p
          id="battlefield-local-save-status"
          role="status"
          className="text-xs text-role-secondary leading-relaxed text-start px-1"
        >
          روی این دستگاه ذخیره شد؛ هنوز همگام نشده است.
        </p>
      ) : null}

      {openDay.timezoneShift ? (
        <InlineNotice
          id="battlefield-timezone-shift-banner"
          icon={Compass}
          title="منطقهٔ زمانی عوض شد"
          tone="info"
          action={
            <InlineNoticeAction
              id="battlefield-timezone-shift-confirm-btn"
              type="button"
              onClick={() => {
                const nextToday = confirmTimeZoneShift(nightOwlCutoffHour);
                setLogicalDayEpoch((n) => n + 1);
                onSelectDate(nextToday);
              }}
            >
              <span className="leading-none">پذیرش روز جاری تازه</span>
            </InlineNoticeAction>
          }
        >
          روز جاری همان تاریخ قفل‌شده می‌ماند. تاریخچه با منطقهٔ تازه بازنویسی نمی‌شود.
        </InlineNotice>
      ) : null}

      {/* 1.5. Dynamic Day Content with Directional Micro-Slide */}
      <div className="w-full max-w-full overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selectedDate}
            initial={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? -12 : 12) : 0 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? 12 : -12) : 0 }}
            transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
            className="space-y-4 w-full max-w-full"
          >
          {/* 2. Lock & Information Banners with Contextual Jump Action */}
          {isFuture ? (
            <InlineNotice
              id="battlefield-future-banner"
              icon={Compass}
              title={getRelativeDateLabel(selectedDate, logicalToday)}
              action={
                <InlineNoticeAction
                  id="battlefield-future-jump-today-btn"
                  type="button"
                  onClick={() => onSelectDate(logicalToday)}
                  
                >
                  <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="leading-none">پرش به روز جاری</span>
                </InlineNoticeAction>
              }
            >
              ثبت عملکردها صرفاً در روز موعود فعال خواهد شد. تمرکز دیسیپلین بر فتح روز جاری است.
            </InlineNotice>
          ) : isBeforeCycleStart && !isCycleArchived ? (
            <InlineNotice
              id="battlefield-before-start-banner"
              icon={Lock}
              title={<>«{currentCycle.title}» از {formatPersianDate(currentCycle.startDate, { short: true })} شروع می‌شود</>}
              action={
                isPast ? (
                  <InlineNoticeAction
                    id="battlefield-before-start-jump-today-btn"
                    type="button"
                    onClick={() => onSelectDate(logicalToday)}
                    
                  >
                    <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="leading-none">پرش به روز جاری</span>
                  </InlineNoticeAction>
                ) : null
              }
            >
              این روز جزو این چرخه نیست؛ پایه‌های خانه از روز شروع ثبت می‌شوند. عادت‌های اهداف همین روز پایین‌تر ثبت‌شدنی‌اند.
            </InlineNotice>
          ) : isPast && !isCycleArchived ? (
            <InlineNotice
              id="battlefield-past-banner"
              icon={Calendar}
              title="ثبت با تأخیر"
              action={
                <InlineNoticeAction
                  id="battlefield-past-jump-today-btn"
                  type="button"
                  onClick={() => onSelectDate(logicalToday)}
                  
                >
                  <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="leading-none">پرش به روز جاری</span>
                </InlineNoticeAction>
              }
            >
              {getRelativeDateLabel(selectedDate, logicalToday)}. این روز هنوز قابل ثبت است.
            </InlineNotice>
          ) : isCycleArchived ? (
            // Archived = read-only, a neutral fact (not «resolved» purple); the state is said once.
            <InlineNotice
              id="battlefield-archived-banner"
              icon={Lock}
              title="این چرخه بایگانی شده است (فقط‌خواندنی)"
              action={
                liveCycleElsewhere && onSelectCycle ? (
                  <Button variant="primary"
                    id="battlefield-archived-go-live-cycle-btn"
                    type="button"
                    onClick={() => onSelectCycle(liveCycleElsewhere)}
                    className="w-full sm:w-auto min-h-11 px-4 radius-control text-xs font-bold focus-ring-tactical whitespace-nowrap"
                  >
                    رفتن به چرخهٔ فعال
                  </Button>
                ) : !liveCycleElsewhere && onOpenCreateCycle ? (
                  <Button variant="primary"
                    id="battlefield-archived-start-cycle-btn"
                    type="button"
                    onClick={onOpenCreateCycle}
                    className="w-full sm:w-auto min-h-11 px-4 radius-control text-xs font-bold focus-ring-tactical whitespace-nowrap"
                  >
                    شروع چرخه
                  </Button>
                ) : null
              }
            >
              سوابق این چرخه در «سوابق» می‌ماند؛ ثبت روز تازه در چرخهٔ بعد انجام می‌شود.
            </InlineNotice>
          ) : showMissedDayReview ? (
            <MissedDayReviewCard
              unresolvedLogs={unresolvedPastLogs}
              onReview={onOpenAutopsy}
              onDismiss={dismissMissedDayReview}
              variant="incomplete"
              nextMove={nextMoveSlot}
            />
          ) : showUnloggedReview ? (
            <MissedDayReviewCard
              unresolvedLogs={unloggedPastLogs}
              variant="unlogged"
              // «انجام دادم، ثبت نکردم» = go to that day to tick it (was: also opened the
              // autopsy, which is for incomplete days — docs/reference/09 D7).
              onReview={(log) => {
                onSelectDate(log.date);
              }}
              onMarkAbsent={dismissUnloggedReview}
              onDismiss={dismissUnloggedReview}
              nextMove={nextMoveSlot}
            />
          ) : showCycleEndReview && onOpenCycleEndReview ? (
            <CycleEndDueCard cycle={currentCycle} onOpen={onOpenCycleEndReview} />
          ) : showWeeklyReview && dueWeeklyWindow ? (
            <WeeklyReviewCard
              cycleId={currentCycle.id}
              ownerId={ownerId}
              periodStart={dueWeeklyWindow.periodStart}
              periodEnd={dueWeeklyWindow.periodEnd}
              meaningLine={currentCycle.targetTheme || ''}
              counts={weeklyCounts}
              onContinue={(note) => {
                onCreateReview?.({
                  scope: 'weekly',
                  cycleId: currentCycle.id,
                  periodStart: dueWeeklyWindow.periodStart,
                  periodEnd: dueWeeklyWindow.periodEnd,
                  decision: 'continue',
                  note,
                });
              }}
              onAdjust={(note) => {
                onCreateReview?.({
                  scope: 'weekly',
                  cycleId: currentCycle.id,
                  periodStart: dueWeeklyWindow.periodStart,
                  periodEnd: dueWeeklyWindow.periodEnd,
                  decision: 'adjust',
                  note,
                });
                onOpenCycleSettings?.();
              }}
              onEnd={(note) => {
                onRequestEarlyEnd?.({
                  periodStart: dueWeeklyWindow.periodStart,
                  periodEnd: dueWeeklyWindow.periodEnd,
                  note,
                });
              }}
              onLater={() => {
                const until = new Date(Date.now() + REVIEW_CONFIG.weeklySnoozeHours * 3600 * 1000).toISOString();
                safeSetLocalStorage(`bushido_weekly_snooze_${currentCycle.id}`, until);
                setWeeklySnoozeUntil(until);
              }}
            />
          ) : showGoalEndReview && dueGoalEnd ? (
            <GoalEndReviewCard
              goalId={dueGoalEnd.id}
              goalTitle={dueGoalEnd.title}
              periodStart={dueGoalEnd.startDate}
              periodEnd={dueGoalEnd.endDate}
              counts={dueGoalEndCounts}
              childOutcomes={dueGoalEndChildren}
              onDecide={(decision, note) => {
                onGoalEndDecide?.(dueGoalEnd, decision, note);
              }}
              onDismissLater={() => snoozeGoalEnd(dueGoalEnd.id)}
            />
          ) : null}

          {isToday && !isDemoCyclePreview && currentCycle ? (() => {
            const gap = daysSinceLastHomeLog(currentCycle, logs, logicalToday);
            const notice = returnNoticeFa(
              absenceBandFromGapDays(gap),
              Boolean(currentCycle.endedEarlyAt) || logicalToday > currentCycle.endDate
            );
            if (!notice) return null;
            return (
              <p
                id="battlefield-return-notice"
                className="text-xs text-role-secondary leading-relaxed text-start"
              >
                {notice}
              </p>
            );
          })() : null}

          {/* Same column as day navigator / banners above — no nested start-aligned hollow. */}
          <div
            id="battlefield-day-adaptive-layout"
            className="flex flex-col gap-4 sm:gap-6 w-full"
            data-layout="page-column"
          >
          <div id="battlefield-day-score-strip" className="min-w-0">
            <BattlefieldScoreHeader
              computed={computed}
              isFuture={isFuture}
              isToday={isToday}
              variant="strip"
            />
          </div>

          <div
            id="battlefield-hero-panel"
            className="entity-hero-panel w-full max-w-full p-4 sm:p-5 relative overflow-hidden"
          >
            <div id="battlefield-hero-main-layout" className="flex flex-col gap-4 sm:gap-6">
              <BattlefieldCoachBanner
                computed={computed}
                isFuture={isFuture}
                isToday={isToday}
              />
            </div>
          </div>

          {/* 4. Section A: The 5 Foundation Habits */}
          <div id="battlefield-foundation-section" className="space-y-2 sm:space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h3 id="battlefield-foundation-heading" className="font-bold text-sm text-role-primary flex items-center gap-2">
                <Swords className="w-4 h-4 text-role-secondary shrink-0" />
                <span>۵ پایهٔ روزانه</span>
                <InfoTip label="دربارهٔ روز استاندارد">
                  <span id="battlefield-foundation-standard-helper">هر پنج پایه انجام شود = روز استاندارد</span> ({toPersianDigits(8)} از {toPersianDigits(10)}).
                </InfoTip>
              </h3>
            </div>

            <div id="battlefield-habits-list" className="flex flex-col gap-2 sm:gap-3 w-full">
              {foundationHabits.map(h => (
                <BattlefieldHabitCard
                  key={h.key}
                  habit={h}
                  isChecked={Boolean(currentActiveLog[h.key])}
                  isLocked={isLocked}
                  isReadOnlyPreview={!isPeriodLocked && isDemoCyclePreview}
                  onToggle={() => toggleHabit(h.key)}
                />
              ))}
            </div>
          </div>

          {/* 4. Section B: Special Mission Accelerator (Distinct Full-Width Row Under The Five) */}
          <div id="battlefield-special-mission-section" className="space-y-2 sm:space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h4 id="battlefield-special-mission-heading" className="font-bold text-sm text-role-primary flex items-center gap-2">
                <Rocket className="w-4 h-4 text-role-secondary shrink-0" />
                <span>ماموریت ویژه</span>
                <InfoTip label="دربارهٔ ماموریت ویژه">
                  <span id="battlefield-special-mission-helper">
                    پایه‌ها به‌علاوهٔ یک قدم واقعی هم‌راستا با معنای چرخه، کمال تعهد است ({toPersianDigits(10)} از {toPersianDigits(10)}). ماموریت اجباری نیست.
                  </span>
                </InfoTip>
              </h4>
            </div>

            <button
              id="battlefield-special-mission-card"
              type="button"
              disabled={isLocked}
              aria-pressed={Boolean(currentActiveLog.specialMission)}
              onClick={toggleSpecialMission}
              className={`entity-card-habit w-full min-h-11 p-3 sm:p-4 text-start flex items-center justify-between gap-3 group focus-ring-tactical ${
                currentActiveLog.specialMission
                  ? 'is-checked-mastery text-role-primary'
                  : 'text-role-secondary'
              } ${isLocked ? (isPeriodLocked ? 'is-locked' : 'is-readonly') : ''}`}
            >
              <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                <div className={`w-9 h-9 sm:w-10 sm:h-10 radius-control flex items-center justify-center shrink-0 transition-colors ${
                  currentActiveLog.specialMission
                    ? 'surface-z2 text-reward border border-reward-subtle'
                    : 'surface-z2 text-role-muted group-hover:text-role-primary border-standard'
                }`}>
                  <Target className={`w-5 h-5 ${currentActiveLog.specialMission ? 'text-reward' : 'text-role-muted group-hover:text-role-primary'}`} />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="sr-only">ماموریت ویژه: </span>
                  <p className="text-xs text-role-secondary leading-relaxed text-start">
                    {currentCycle?.targetTheme
                      ? (currentActiveLog.specialMission
                          ? `یک قدم هم‌راستا با «${currentCycle.targetTheme}» ثبت شد.`
                          : `یک قدم واقعی در راستای «${currentCycle.targetTheme}»`)
                      : 'یک قدم کوچک و واقعی در راستای معنای همین چرخه.'}
                  </p>
                </div>
              </div>

              <div className={`entity-stamp-target w-6 h-6 sm:w-7 sm:h-7 ${
                currentActiveLog.specialMission
                  ? 'is-checked-mastery'
                  : 'text-transparent group-hover:border-hover'
              }`}>
                <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-2" />
              </div>
            </button>
          </div>

          {goalsEnabled ? (
            <GoalsTodayBlock
              goals={goals}
              habits={goalHabits}
              checkins={goalCheckins}
              links={goalLinks?.links || []}
              selectedDate={selectedDate}
              today={logicalToday}
              // Goal habits do not belong to the cycle (ADR-024): only the future is locked,
              // not an ended/archived cycle (docs/reference/09 D2).
              isLocked={isFuture}
              onToggleDone={(habit, date) => onToggleGoalHabitDone?.(habit, date)}
              onMarkMissed={(habit, date) => onMarkGoalHabitMissed?.(habit, date)}
              onClearMissed={(habit, date) => onClearGoalHabitMissed?.(habit, date)}
              onOpenGoals={onNavigateToGoals}
            />
          ) : null}

          {/* 5. Failure & Autopsy Action Section (If Not Standard) */}
          {/* ADR-023 §1: today is «in progress» — no failure layer unless the user already recorded one. */}
          {/* A day outside the cycle's range has no cycle day to review (item 5). */}
          {!computed.isStandard && computed.l1Truth !== 'unlogged' && !isFuture && !isDemoCyclePreview && !isBeforeCycleStart && !isAfterCycleEnd && (!isToday || computed.statusType === 'reviewed') && (() => {
            const hasFailureReason = !!(currentActiveLog.failureReason && currentActiveLog.failureReason.trim() !== '');
            const hasCountermeasure = !!(currentActiveLog.countermeasure && currentActiveLog.countermeasure.trim() !== '');
            const hasAutopsy = computed.statusType === 'reviewed';
            const cleanFailureReason = hasFailureReason ? currentActiveLog.failureReason.trim() : '';
            const cleanCountermeasure = hasCountermeasure ? currentActiveLog.countermeasure.trim() : '';

            return (
              <div 
                id="battlefield-autopsy-section"
                className={`border radius-container p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 transition-colors shadow-raised ${
                  hasAutopsy
                    ? 'bg-resolved-subtle border-resolved-subtle'
                    : 'surface-z1 border-standard'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className={`w-9 h-9 radius-control flex items-center justify-center shrink-0 ${
                    hasAutopsy 
                      ? 'surface-z2 text-resolved border border-resolved-subtle' 
                      : 'surface-z2 text-role-muted border-standard'
                  }`}>
                    {hasAutopsy ? (
                      <ShieldCheck className="w-4 h-4 text-resolved" />
                    ) : (
                      <Compass className="w-4 h-4 text-role-secondary" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h4 className="font-bold text-sm text-role-primary">
                      {hasAutopsy 
                        ? (hasFailureReason ? `پرونده بسته شد: ${cleanFailureReason}` : 'پرونده این روز بسته شد')
                        : (isToday ? 'کالبدشکافی امروز (اختیاری)' : 'مرور این روز (اختیاری)')}
                    </h4>
                    <p className="text-xs text-role-secondary leading-relaxed text-start">
                      {hasAutopsy
                        ? (hasCountermeasure ? `حرکت بعدی: ${cleanCountermeasure}` : 'پرونده بسته است؛ علت افت اختیاری بود.')
                        : 'اگر می‌خواهی یک مانع را علامت بزن؛ رد کردن هم مجاز است. بستن پرونده مهم‌تر از برچسب است.'}
                    </p>
                  </div>
                </div>

                <Button variant="secondary"
                  id="battlefield-autopsy-action-btn"
                  type="button"
                  onClick={() => onOpenAutopsy(currentActiveLog)}
                  className="w-full sm:w-auto min-h-11 font-bold text-xs px-4 py-2 radius-control inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap focus-ring-tactical"
                >
                  {hasFailureReason ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-resolved" />
                  ) : (
                    <Compass className="w-3.5 h-3.5 text-role-primary" />
                  )}
                  <span>{hasFailureReason ? 'مشاهده و ویرایش کالبدشکافی' : (isToday ? 'ثبت کالبدشکافی امروز' : 'مرور و بستن پرونده')}</span>
                </Button>
              </div>
            );
          })()}

          {/* 6. Daily Reflection & Strategy Notes (Clean Input Grouping) */}
          <div id="battlefield-daily-notes-section" className="space-y-2 px-0.5">
            <div className="flex items-center justify-between flex-wrap gap-2 px-0.5">
              <label htmlFor="battlefield-daily-notes" className="text-xs font-bold text-role-primary inline-flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-role-muted" />
                <span>یادداشت و شفاف‌سازی روزانه</span>
              </label>
              <div id="battlefield-notes-status-badge" className="flex items-center gap-2 text-xs">
                {isFuture ? (
                  <span className="text-role-muted text-xs">
                    در روز موعود فعال می‌شود
                  </span>
                ) : isCycleArchived ? (
                  <span className="text-role-muted text-xs font-semibold">
                    بایگانی (فقط‌خواندنی)
                  </span>
                ) : isDemoCyclePreview ? (
                  <>
                    <span className="text-role-muted text-xs font-semibold">
                      نمونه (فقط‌خواندنی)
                    </span>
                    {notesValue ? <span className="text-role-muted">|</span> : null}
                    <span className="text-role-muted font-mono">
                      {notesValue ? `${toPersianDigits(notesValue.length)} کاراکتر` : 'اختیاری'}
                    </span>
                  </>
                ) : (
                  <>
                    <span className={`inline-flex items-center gap-1 font-semibold transition-colors ${
                      isSaved ? 'text-success' : 'text-role-muted'
                    }`}>
                      {/* No «saved» claim for an empty note (expectation audit). */}
                      {notesValue && isSaved ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>
                            {pendingLogDates.has(selectedDate) || currentActiveLog.isSynced === false
                              ? 'روی این دستگاه ذخیره شد'
                              : 'همگام شد'}
                          </span>
                        </>
                      ) : !isSaved ? (
                        <span>در حال ذخیره...</span>
                      ) : null}
                    </span>
                    {notesValue || !isSaved ? <span className="text-role-muted">|</span> : null}
                    <span className="text-role-muted font-mono">
                      {notesValue ? `${toPersianDigits(notesValue.length)} کاراکتر` : 'اختیاری'}
                    </span>
                  </>
                )}
              </div>
            </div>
            
            {tickTrace ? (
              <p className="text-xs text-role-secondary leading-relaxed text-start">
                آخرین تغییر تو روی این روز نگه داشته شد؛ وضعیت فعلی از سرور آمده است.
              </p>
            ) : null}
            {noteConflict ? (
              <NoteConflictChoice
                conflict={noteConflict}
                onKeepLocal={() => {
                  const currentActiveLog = latestActiveLogRef.current || activeLog;
                  if (currentActiveLog) {
                    const updated = { ...currentActiveLog, notes: noteConflict.localText };
                    latestActiveLogRef.current = updated;
                    setNotesValue(noteConflict.localText);
                    onUpdateLog(updated);
                  }
                  clearNoteConflict(ownerId, 'daily-notes', selectedDate);
                  setNoteConflict(null);
                }}
                onKeepServer={() => {
                  setNotesValue(noteConflict.serverText);
                  clearNoteConflict(ownerId, 'daily-notes', selectedDate);
                  setNoteConflict(null);
                  markFormDirty(`battlefield-notes:${selectedDate}`, false);
                }}
              />
            ) : null}
            <TextArea
              id="battlefield-daily-notes"
              ref={textareaRef}
              value={notesValue}
              onChange={e => handleNotesChange(e.target.value)}
              onBlur={handleNotesBlur}
              disabled={isLocked}
              placeholder={
                isFuture
                  ? "ثبت یادداشت‌ها و مشاهدات در روز مقرر فعال خواهد شد..."
                  : isCycleArchived
                  ? "این چرخه بایگانی شده است و یادداشت‌ها فقط‌خواندنی هستند."
                  : "موانع، پیروزی‌ها و مشاهدات ذهن در نبرد امروز را ثبت کنید..."
              }
              rows={2}
              className="overflow-hidden"
            />
          </div>

          </div>
        </motion.div>
      </AnimatePresence>
      </div>
      <UndoNotice notice={undo.notice} onDone={undo.clear} />
    </div>
  );
};

export const BattlefieldView = React.memo(BattlefieldViewComponent);
