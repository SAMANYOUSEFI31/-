import { InfoTip } from '../../shared/components/feedback/InfoTip';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { DailyLog, Cycle, CycleMetrics, HabitKey, Goal, GoalHabit, GoalCheckin } from '../../../shared/types';
import {
  FOUNDATION_HABITS,
  PILLAR_COUNT,
  computeDailyProperties,
  countDonePillars,
} from '../../../shared/engine/bushidoCalculations';
import { isMasteryDay, resolveEffectiveFocusHabitId } from '../../../shared/engine/dayFocus';
import { dayEditState, LATE_LOG_LABEL_FA } from '../../../shared/engine/dayEditWindow';
import { useGoalFocus } from '../goals/GoalFocusContext';
import {
  addDaysToDate,
  DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
  formatPersianDate,
  hourInTimeZone,
} from '../../../shared/utils/dateUtils';
import {
  confirmTimeZoneShift,
  resolveOpenLogicalToday,
} from '../../shared/utils/logicalDayLock';
import { compareCycleLogs, isDateBeforeCycleStart, logBelongsToCycle } from '../../../shared/engine/cycleDayRange';
import { openSeasonDays } from '../../../shared/engine/seasonLastDays';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { safeGetLocalStorage, safeSetLocalStorage } from '../../sync/storageUtils';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';
import { NextMoveCard } from '../return-path/NextMoveCard';
import { ReturnMoveTile } from '../return-path/ReturnMoveTile';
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
import { Lock, Calendar, Layers, NotebookPen, Plus, ShieldCheck, Compass, Undo2 } from 'lucide-react';
import { InlineNotice, InlineNoticeAction } from '../../shared/components/feedback/InlineNotice';
import { BattlefieldDayNavigator } from './components/BattlefieldDayNavigator';
import { DayStatusHero } from './components/DayStatusHero';
import { PillarTiles } from './components/PillarTiles';
import { Disclosure } from '../../shared/components/layout/Disclosure';
import {
  resolveDueLayer,
  isMissedDayLayer,
  onlyYesterday,
  isGoalEndSnoozed,
} from './dueQueue';
import { isSampleCycle } from '../../../shared/engine/sampleData';

import { Button, TextArea, DueCard, SectionHeader } from '../../design-system';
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
import { useUndoNotice } from '../goals/UndoNotice';
import { isAnyOverlayOpen } from '../../shared/hooks/useBodyScrollLock';
import { resolveBattlefieldArrowDayDelta, resolvePillarShortcut } from './dayNavKeyboard';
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
  /** All cycles: an archived cycle's banner points to the live one instead of «شروع فصل». */
  cycles?: Cycle[];
  /** Switches the viewed cycle (archived banner → live cycle). */
  onSelectCycle?: (cycle: Cycle) => void;
  onNavigateToHabitsGuide?: () => void;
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
  /** ADR-041 §4: write today's step in place; absent = not offered. */
  onQuickAddMission?: React.ComponentProps<typeof GoalsTodayBlock>['onQuickAddMission'];
  onMarkGoalHabitMissed?: (habit: GoalHabit, date: string) => void;
  onClearGoalHabitMissed?: (habit: GoalHabit, date: string) => void;
  onGoalEndDecide?: (goal: Goal, decision: GoalEndDecision, note?: string) => void;
  /** Ready content under «شروع فصل» between two seasons (src/app decides; ADR-042 §5). */
  seasonGapNotice?: React.ReactNode;
  /** Today's guide lesson, ready made by src/app; null = no line. */
  guideLesson?: { title: string; onOpen: () => void } | null;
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
  nightOwlCutoffHour = DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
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
  onCreateReview,
  onOpenCycleSettings,
  onOpenCycleEndReview,
  onRequestEarlyEnd,
  onNavigateToGoals,
  onToggleGoalHabitDone,
  onQuickAddMission,
  onMarkGoalHabitMissed,
  onClearGoalHabitMissed,
  onGoalEndDecide,
  seasonGapNotice,
  guideLesson,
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
  // ADR-038: a day's facts (pillars, mission, goal check-ins) are written only for today and the
  // two previous logical days; note and review stay open.
  const isFactsClosed = dayEditState(selectedDate, logicalToday) === 'closed';
  const goalFocus = useGoalFocus();

  // Demo data clarification banner state (persisted)
  const isDemoCyclePreview = isSampleCycle(currentCycle);

  // Find or construct memoized stable log for selected date
  const activeLog: DailyLog = useMemo(() => {
    // The viewed cycle's own row first when a between-seasons row shares the date.
    const found = logs.find(l => l.date === selectedDate && l.cycleId === currentCycle?.id)
      ?? logs.find(l => l.date === selectedDate);
    if (found) return found;
    // Missing row stays unlogged. Do not invent a real empty DailyLog.
    return createVirtualIncompletePlaceholder(currentCycle?.id || '', selectedDate);
  }, [logs, selectedDate, currentCycle?.id]);

  // Local state for smooth, real-time typing in notes without UI stutter
  const [notesValue, setNotesValue] = useState(activeLog?.notes || '');
  // PRD 2.1: the day note is a collapsed row until it has text or the user opens it.
  // PRD 2.1: the note row is open when it has text or a conflict, unless the user closed or opened it
  // by hand (typing counts as open); derived, so a transient boot value never leaves an empty note open.
  const [noteOpenChoice, setNoteOpenChoice] = useState<boolean | null>(null);
  const [isSaved, setIsSaved] = useState(true);
  const [noteConflict, setNoteConflict] = useState(() =>
    readNoteConflict(ownerId, 'daily-notes', selectedDate)
  );
  const tickTrace = readTickChangeTrace(ownerId, selectedDate);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Local optimistic state for zero-latency synchronous habit check toggles
  const [optimisticLog, setOptimisticLog] = useState<DailyLog | null>(null);
  const yesterdayUndo = useUndoNotice();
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
      const allMatch = FOUNDATION_HABITS.every(h => Boolean(currentInLogs[h.key]) === Boolean(optimisticLog[h.key]));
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
    // Days after the cycle's end stay writable until it is archived (between seasons, plan ت۷).
    if (isDateBeforeCycleStart(cycle, notesDate)) return;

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

  useEffect(() => {
    setNoteOpenChoice(null);
  }, [selectedDate, ownerId]);
  const isNoteOpen = Boolean(noteConflict) || (noteOpenChoice ?? Boolean(notesValue));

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

  const computed = useMemo(() => {
    return computeDailyProperties(currentActiveLog, logicalToday, goalFocus(selectedDate));
  }, [currentActiveLog, logicalToday, goalFocus, selectedDate]);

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
    // Accepted on another device: the move is already on today's row.
    (isToday && Boolean(currentActiveLog.returnMove)) ||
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

  // ADR-039 ت۴: keyboard shortcuts on a desktop — 1..4 toggle the pillars in their order on screen.
  const pillarShortcutRef = useRef<((key: HabitKey) => void) | null>(null);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isAnyOverlayOpen()) return;
      const pillarKey = resolvePillarShortcut(event);
      if (pillarKey) {
        event.preventDefault();
        pillarShortcutRef.current?.(pillarKey);
        return;
      }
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
      <div className="ds-page-stack w-full" dir="rtl">
        <CompactEmptyCycleState
          onOpenCreateCycle={onOpenCreateCycle || onNavigateToArchives || (() => {})}
          onNavigateToHabitsGuide={onNavigateToHabitsGuide || (() => {})}
          seasonGapNotice={seasonGapNotice}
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
            isLocked={isFuture || isFactsClosed}
            onToggleDone={(habit, date) => onToggleGoalHabitDone?.(habit, date)}
            onMarkMissed={(habit, date) => onMarkGoalHabitMissed?.(habit, date)}
            onClearMissed={(habit, date) => onClearGoalHabitMissed?.(habit, date)}
            onOpenGoals={onNavigateToGoals}
            onQuickAddMission={onQuickAddMission}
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
  // Five-wave plan ت۷ / PRD 2.3: the season-end review is an invitation, not a gate. Days after
  // the end stay open (inside the late-log window) until the cycle is archived; the next season
  // that covers them counts them (shared/engine/cycleDayRange.ts logBelongsToCycle).
  const isPeriodLocked = isCycleArchived || isFuture || isBeforeCycleStart;
  // ADR-027 §2: the sample is a read-only preview (no tick, note or review). Goal habits are the
  // user's own data, independent of the cycle, so their panel keeps only the period lock.
  const isLocked = isPeriodLocked || isDemoCyclePreview;
  const isPillarsLocked = isLocked || isFactsClosed;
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

  // ADR-042 §1: only the move and its tick; the note, the pillars and the autopsy stay as they are.
  const writeReturnMove = (fields: Pick<DailyLog, 'returnMove' | 'returnMoveDone'>) => {
    const base = latestActiveLogRef.current?.date === selectedDate ? latestActiveLogRef.current : currentActiveLog;
    const updated: DailyLog = { ...base, ...fields };
    latestActiveLogRef.current = updated;
    setOptimisticLog(updated);
    onUpdateLog(updated);
  };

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
        onAccept={(move) => {
          // Only a flag here: the text lives on today's row (synced, deleted by reset).
          safeSetLocalStorage(nextMoveKey, '1');
          setNextMoveClosedOn(logicalToday);
          writeReturnMove({ returnMove: move, returnMoveDone: false });
        }}
      />
    ) : null;

  // The day hero's halo answers «your tap just completed the day», so it needs the tap's time.
  const [lastTierActionAt, setLastTierActionAt] = useState(0);
  const markTierAction = () => setLastTierActionAt(Date.now());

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

    if (isPillarsLocked) {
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

    const wasStandard = countDonePillars(baseLog) === PILLAR_COUNT;
    const willBeStandard = countDonePillars(updated) === PILLAR_COUNT;

    if (!nextVal) {
      // Unchecking habit
      haptics.uncheckTap();
    } else if (!wasStandard && willBeStandard) {
      const focus = goalFocus(selectedDate);
      const mission = resolveEffectiveFocusHabitId(focus.dueGoalHabitIds, updated.focusGoalHabitId);
      if (isMasteryDay(true, mission, focus)) {
        // «روز پیشرو»: four pillars and today's mission done
        soundFX.playMastery();
        haptics.masterySuccess();
      } else {
        soundFX.playStandardDay();
        haptics.standardDaySuccess();
      }
    } else {
      soundFX.playCheck();
      haptics.lightTap();
    }

    // No header Undo (Gemini audit item 8): the tile stays where it was, so a second tap is the
    // undo and writes the same day state; a second control for it was noise.
    onUpdateLog(updated);
  };

  pillarShortcutRef.current = isPillarsLocked ? null : toggleHabit;

  const handleNotesChange = (val: string) => {
    if (isLocked) return;
    setNoteOpenChoice(true);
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

  const yesterday = addDaysToDate(logicalToday, -1);
  const findYesterdayRow = () =>
    logs
      .filter((l) => l.date === yesterday && logBelongsToCycle(l, currentCycle))
      .sort(compareCycleLogs(currentCycle.id))[0];
  const yesterdayLog = findYesterdayRow() ?? createVirtualIncompletePlaceholder(currentCycle.id, yesterday);
  // PRD 2.3: yesterday's forgotten pillars are ticked inside its due card (ADR-038 window: yesterday
  // is always inside it). Unlike today's tiles this keeps a 10s Undo: the card changes or leaves
  // the queue as the tick lands (unlogged → incomplete, four pillars → gone), so the tile that was
  // tapped may no longer be there to tap again.
  const toggleYesterdayPillar = (key: HabitKey) => {
    if (isCycleArchived || isDemoCyclePreview) return;
    const base = findYesterdayRow() ?? yesterdayLog;
    const nextVal = !base[key];
    const updated: DailyLog = { ...base, [key]: nextVal };
    if (nextVal) {
      soundFX.playCheck();
      haptics.lightTap();
    } else {
      haptics.uncheckTap();
    }
    onUpdateLog(updated);
    yesterdayUndo.show(nextVal ? 'پایهٔ دیروز ثبت شد.' : 'تیک پایهٔ دیروز برداشته شد.', () => onUpdateLog(base));
  };
  const yesterdayPillars = (
    <>
      <PillarTiles
        idPrefix="battlefield-yesterday-pillar"
        log={yesterdayLog}
        locked={isCycleArchived || isDemoCyclePreview}
        onToggle={toggleYesterdayPillar}
        aria-label="پایه‌های دیروز"
      />
      {yesterdayUndo.notice ? (
        <div role="status">
          <Button variant="ghost" onClick={() => { yesterdayUndo.notice?.undo(); yesterdayUndo.clear(); }}>
            <Undo2 aria-hidden="true" />
            بازگردانی
          </Button>
        </div>
      ) : null}
    </>
  );

  const missionHabitId = computed.effectiveFocusHabitId ?? null;
  const pinMission = (habit: GoalHabit) => {
    if (isPillarsLocked) return;
    const base = (latestActiveLogRef.current && latestActiveLogRef.current.date === selectedDate)
      ? latestActiveLogRef.current
      : currentActiveLog;
    const updated: DailyLog = { ...base, focusGoalHabitId: habit.id };
    latestActiveLogRef.current = updated;
    setOptimisticLog(updated);
    haptics.lightTap();
    onUpdateLog(updated);
  };

  const backToToday = !isToday ? () => onSelectDate(logicalToday) : undefined;
  const isBeforeCutoff = hourInTimeZone(new Date(), openDay.timeZone) < nightOwlCutoffHour;

  return (
    <div
      id="battlefield-view-root"
      data-layout="page-column"
      className="ds-page-stack touch-pan-y w-full"
      dir="rtl"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <BattlefieldDayNavigator
        selectedDate={selectedDate}
        logicalToday={logicalToday}
        nightOwlCutoffHour={nightOwlCutoffHour}
        isBeforeCutoff={isBeforeCutoff}
        onPrevDay={() => navigateDate(addDaysToDate(selectedDate, -1), -1)}
        onNextDay={() => navigateDate(addDaysToDate(selectedDate, 1), 1)}
        onJumpToToday={backToToday}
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

      <div className="w-full max-w-full overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selectedDate}
            initial={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? -12 : 12) : 0 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? 12 : -12) : 0 }}
            transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
            className="ds-page-stack w-full max-w-full"
          >
          {/* One notice or one due card at a time (ADR-023 §2). «پرش به روز جاری» lives in the navigator only. */}
          {/* A future day is said by the day status panel itself (ADR-039: one state, said once). */}
          {isFuture ? null : isBeforeCycleStart && !isCycleArchived ? (
            <InlineNotice
              id="battlefield-before-start-banner"
              icon={Lock}
              title={<>«{currentCycle.title}» از {formatPersianDate(currentCycle.startDate, { short: true })} شروع می‌شود</>}
            >
              این روز جزو این فصل نیست؛ پایه‌ها از روز شروع ثبت می‌شوند. گام‌های هدف همین روز پایین‌تر ثبت‌شدنی‌اند.
            </InlineNotice>
          ) : isPast && !isCycleArchived ? (
            <InlineNotice
              id="battlefield-past-banner"
              icon={isFactsClosed ? Lock : Calendar}
              title={isFactsClosed ? 'ثبت این روز بسته شده' : LATE_LOG_LABEL_FA}
            >
              {isFactsClosed
                ? 'پایه‌ها و گام‌های هدف فقط تا دو روز گذشته ثبت می‌شوند؛ یادداشت و مرور این روز باز است.'
                : isAfterCycleEnd
                  ? 'این روز بعد از پایان فصل است؛ اگر فصل بعد از همین روز یا پیش از آن شروع شود، در آن حساب می‌شود.'
                  : 'این روز هنوز قابل ثبت است.'}
            </InlineNotice>
          ) : isCycleArchived ? (
            // Archived = read-only, a neutral fact (not «resolved» purple); the state is said once.
            <InlineNotice
              id="battlefield-archived-banner"
              icon={Lock}
              title="این فصل بایگانی شده است (فقط‌خواندنی)"
              action={
                liveCycleElsewhere && onSelectCycle ? (
                  <Button variant="primary"
                    id="battlefield-archived-go-live-cycle-btn"
                    onClick={() => onSelectCycle(liveCycleElsewhere)}
                  >
                    رفتن به فصل فعال
                  </Button>
                ) : !liveCycleElsewhere && onOpenCreateCycle ? (
                  <div className="flex flex-col gap-4 sm:max-w-xs">
                    <Button variant="primary"
                      id="battlefield-archived-start-cycle-btn"
                      fullWidth
                      onClick={onOpenCreateCycle}
                    >
                      شروع فصل
                    </Button>
                    {seasonGapNotice}
                  </div>
                ) : null
              }
            >
              سوابق این فصل در «سوابق» می‌ماند؛ ثبت روز تازه در فصل بعد انجام می‌شود.
            </InlineNotice>
          ) : showCycleEndReview && onOpenCycleEndReview ? (
            <CycleEndDueCard
              cycle={currentCycle}
              today={logicalToday}
              openDay={openSeasonDays(currentCycle, logs, logicalToday)[0]}
              onOpen={onOpenCycleEndReview}
              onSelectDate={onSelectDate}
            />
          ) : showMissedDayReview ? (
            <MissedDayReviewCard
              unresolvedLogs={unresolvedPastLogs}
              onReview={onOpenAutopsy}
              onDismiss={dismissMissedDayReview}
              variant="incomplete"
              nextMove={nextMoveSlot}
              pillars={yesterdayPillars}
            />
          ) : showUnloggedReview ? (
            <MissedDayReviewCard
              unresolvedLogs={unloggedPastLogs}
              variant="unlogged"
              onReview={(log) => {
                onSelectDate(log.date);
              }}
              onMarkAbsent={dismissUnloggedReview}
              onDismiss={dismissUnloggedReview}
              nextMove={nextMoveSlot}
              pillars={yesterdayPillars}
            />
          ) : showWeeklyReview && dueWeeklyWindow ? (
            <WeeklyReviewCard
              cycleId={currentCycle.id}
              ownerId={ownerId}
              periodStart={dueWeeklyWindow.periodStart}
              periodEnd={dueWeeklyWindow.periodEnd}
              meaningLine={currentCycle.targetTheme || ''}
              counts={weeklyCounts}
              guideLesson={guideLesson}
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

          <DayStatusHero computed={computed} isFuture={isFuture} lastActionAt={lastTierActionAt} />

          {/* ADR-042 §1: only on a day that has a move; a plain tick, never a tier of the day. */}
          <ReturnMoveTile
            log={currentActiveLog}
            readOnly={!isToday || isLocked}
            onChange={writeReturnMove}
          />

          <section id="battlefield-foundation-section" aria-labelledby="battlefield-foundation-heading">
            <SectionHeader
              id="battlefield-foundation-heading"
              icon={<Layers aria-hidden="true" />}
              title={
                <>
                  چهار پایهٔ روزانه
                  {/* ADR-030 §8: the rule is said once, in an info tip beside the heading. */}
                  <InfoTip label="دربارهٔ روز استاندارد">
                    <span id="battlefield-foundation-standard-helper">هر {toPersianDigits(PILLAR_COUNT)} پایه انجام شود = روز استاندارد</span>؛ با انجام مأموریت امروز، روز پیشرو.
                  </InfoTip>
                </>
              }
            />
            <PillarTiles
              idPrefix="battlefield-habit-card"
              log={currentActiveLog}
              locked={isPillarsLocked}
              readOnly={!isPeriodLocked && isDemoCyclePreview}
              onToggle={(key) => {
                markTierAction();
                toggleHabit(key);
              }}
              aria-labelledby="battlefield-foundation-heading"
            />
          </section>

          {goalsEnabled ? (
            <GoalsTodayBlock
              goals={goals}
              habits={goalHabits}
              checkins={goalCheckins}
              links={goalLinks?.links || []}
              selectedDate={selectedDate}
              today={logicalToday}
              // Goal habits do not belong to the cycle (ADR-024): only the future and days past the
              // late-log window are locked, not an ended/archived cycle (docs/reference/09 D2).
              isLocked={isFuture || isFactsClosed}
              onToggleDone={(habit, date) => {
                markTierAction();
                onToggleGoalHabitDone?.(habit, date);
              }}
              onMarkMissed={(habit, date) => onMarkGoalHabitMissed?.(habit, date)}
              onClearMissed={(habit, date) => onClearGoalHabitMissed?.(habit, date)}
              onOpenGoals={onNavigateToGoals}
              onQuickAddMission={isDemoCyclePreview ? undefined : onQuickAddMission}
              missionHabitId={missionHabitId}
              onPinMission={
                isPillarsLocked
                  ? undefined
                  : (habit) => {
                      markTierAction();
                      pinMission(habit);
                    }
              }
              dayIsStandard={computed.isStandard}
            />
          ) : null}

          {/* ADR-023 §1: today is «in progress» — no failure layer unless the user already recorded one.
              A day outside the cycle's range has no cycle day to review (item 5). */}
          {!computed.isStandard && computed.l1Truth !== 'unlogged' && !isFuture && !isDemoCyclePreview && !isBeforeCycleStart && !isAfterCycleEnd && (!isToday || computed.statusType === 'reviewed') && (() => {
            const hasFailureReason = !!(currentActiveLog.failureReason && currentActiveLog.failureReason.trim() !== '');
            const hasCountermeasure = !!(currentActiveLog.countermeasure && currentActiveLog.countermeasure.trim() !== '');
            const hasAutopsy = computed.statusType === 'reviewed';
            const cleanFailureReason = hasFailureReason ? currentActiveLog.failureReason.trim() : '';
            const cleanCountermeasure = hasCountermeasure ? currentActiveLog.countermeasure.trim() : '';
            return (
              <DueCard
                id="battlefield-autopsy-section"
                titleId="battlefield-autopsy-title"
                icon={hasAutopsy ? <ShieldCheck className="icon-resolved" /> : <Compass />}
                title={hasAutopsy
                  ? (hasFailureReason ? `پرونده بسته شد: ${cleanFailureReason}` : 'پروندهٔ این روز بسته شد')
                  : (isToday ? 'کالبدشکافی امروز (اختیاری)' : 'مرور این روز (اختیاری)')}
                description={<p>{hasAutopsy
                  ? (hasCountermeasure ? `حرکت بعدی: ${cleanCountermeasure}` : 'پرونده بسته است؛ علت افت اختیاری بود.')
                  : 'اگر می‌خواهی یک مانع را علامت بزن؛ رد کردن هم مجاز است.'}</p>}
              >
                <div className="ds-due-card__actions">
                  <Button variant="secondary" id="battlefield-autopsy-action-btn" onClick={() => onOpenAutopsy(currentActiveLog)}>
                    {hasFailureReason ? 'مشاهده و ویرایش کالبدشکافی' : (isToday ? 'ثبت کالبدشکافی امروز' : 'مرور و بستن پرونده')}
                  </Button>
                </div>
              </DueCard>
            );
          })()}

          {/* PRD 2.1: the day note folds into one row until it has text; drafts survive in formDrafts. */}
          <Disclosure
            id="battlefield-daily-notes-toggle"
            panelId="battlefield-daily-notes-section"
            open={isNoteOpen}
            onOpenChange={setNoteOpenChoice}
            summary={
              <span className="inline-flex items-center gap-2">
                {notesValue ? <NotebookPen aria-hidden="true" className="size-4" /> : <Plus aria-hidden="true" className="size-4" />}
                یادداشت روز
              </span>
            }
          >
            <div className="flex flex-col gap-2">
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
              aria-label="یادداشت روز"
              ref={textareaRef}
              value={notesValue}
              onChange={e => handleNotesChange(e.target.value)}
              onBlur={handleNotesBlur}
              disabled={isLocked}
              placeholder={isLocked ? '' : 'چه چیزی از امروز یادت بماند؟'}
              rows={3}
              className="overflow-hidden"
            />
            <p id="battlefield-notes-status-badge" role="status" className="text-xs text-role-muted leading-relaxed text-start">
              {isFuture
                ? 'در خود روز باز می‌شود.'
                : isCycleArchived
                  ? 'بایگانی (فقط‌خواندنی)'
                  : isDemoCyclePreview
                    ? 'نمونه (فقط‌خواندنی)'
                    : !isSaved
                      ? 'در حال ذخیره…'
                      : notesValue
                        ? (pendingLogDates.has(selectedDate) || currentActiveLog.isSynced === false
                          ? 'روی این دستگاه ذخیره شد'
                          : 'همگام شد')
                        : 'اختیاری'}
            </p>
            </div>
          </Disclosure>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export const BattlefieldView = React.memo(BattlefieldViewComponent);
