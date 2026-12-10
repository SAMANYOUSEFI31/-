import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { DailyLog, Cycle, CycleMetrics, HabitKey, Goal, GoalHabit, GoalCheckin } from '../../types';
import { resolveFoundationHabits, computeDailyProperties } from '../../engine/bushidoCalculations';
import { getLogicalTodayDate, addDaysToDate, getRelativeDateLabel } from '../../shared/utils/dateUtils';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { safeGetLocalStorage, safeSetLocalStorage } from '../../sync/storageUtils';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';
import { CustomHabitPrompt } from '../habits/CustomHabitPrompt';
import { NextMoveCard } from '../return-path/NextMoveCard';
import { MissedDayReviewCard } from '../autopsy/MissedDayReviewCard';
import { deriveIncompleteUnresolvedLogs } from '../autopsy/incompleteAutopsyUtils';
import { deriveUnloggedDays } from '../autopsy/unloggedDayUtils';
import { WeeklyReviewCard } from '../reviews/WeeklyReviewCard';
import { CycleEndDueCard } from '../reviews/CycleEndDueCard';
import { isCycleEndReviewDue } from '../../engine/cycleEnd';
import { GoalsTodayBlock } from '../goals/GoalsTodayBlock';
import { GoalEndReviewCard, type GoalEndDecision } from '../goals/GoalEndReviewCard';
import { findDueWeeklyWindow } from '../../engine/reviewEngine';
import { goalReviewDue, goalLinkedSummary } from '../../engine/goalsEngine';
import { goalLinkContext, type GoalLinksModel } from '../goals/goalLinksModel';
import { REVIEW_CONFIG } from '../../config/reviewConfig';
import { getOfflineQueue } from '../../sync/offlineQueue/queueState';
import { isFeatureEnabled, type FeatureFlags } from '../../config/featureFlags';
import type { Review } from '../../types';
import {
  isMissedDayReviewDismissed,
  rememberMissedDayReviewDismissal,
} from '../autopsy/missedDayReviewDismissal';
import { 
  Target, 
  Lock, 
  Sparkles, 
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
import { BattlefieldDayNavigator } from './components/BattlefieldDayNavigator';
import { BattlefieldHabitCard } from './components/BattlefieldHabitCard';
import { BattlefieldCoachBanner } from './components/BattlefieldCoachBanner';
import { BattlefieldScoreHeader } from './components/BattlefieldScoreHeader';
import { resolveDueLayer, isMissedDayLayer } from './dueQueue';
import { isSampleCycle } from '../../engine/sampleData';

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
  onNavigateToHabitsGuide,
  onUpdateCycle,
  onCreateReview,
  onOpenCycleSettings,
  onOpenCycleEndReview,
  onRequestEarlyEnd,
  onNavigateToGoals,
  onToggleGoalHabitDone,
  onMarkGoalHabitMissed,
  onGoalEndDecide,
}) => {
  const logicalToday = getLogicalTodayDate(nightOwlCutoffHour);
  const isToday = selectedDate === logicalToday;
  const isCycleArchived = !!currentCycle?.isArchived;
  const isFuture = selectedDate > logicalToday;
  const isPast = selectedDate < logicalToday;
  const foundationHabits = useMemo(
    () => resolveFoundationHabits(currentCycle),
    [currentCycle?.customHabitTitle, currentCycle?.customHabitSubtitle, currentCycle?.id]
  );

  // Single-time swipe hint state persisted in localStorage
  const [hasSeenSwipeHint, setHasSeenSwipeHint] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bushido_has_seen_swipe_hint') === 'true';
    } catch (e) {
      return false;
    }
  });

  const dismissSwipeHint = () => {
    setHasSeenSwipeHint(true);
    try {
      localStorage.setItem('bushido_has_seen_swipe_hint', 'true');
    } catch (e) {}
  };

  // Demo data clarification banner state (persisted)
  const [hasDismissedDemoBanner, setHasDismissedDemoBanner] = useState<boolean>(() => {
    return safeGetLocalStorage('bushido_demo_banner_dismissed') === 'true';
  });

  const dismissDemoBanner = () => {
    setHasDismissedDemoBanner(true);
    safeSetLocalStorage('bushido_demo_banner_dismissed', 'true');
  };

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
    return {
      id: `log-${selectedDate}`,
      cycleId: currentCycle?.id || '',
      date: selectedDate,
      createdAt: new Date().toISOString(),
      wakeUp: false,
      workout: false,
      study: false,
      journal: false,
      hardTask: false,
      specialMission: false
    };
  }, [logs, selectedDate, currentCycle?.id]);

  // Local state for smooth, real-time typing in notes without UI stutter
  const [notesValue, setNotesValue] = useState(activeLog?.notes || '');
  const [isSaved, setIsSaved] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Local optimistic state for zero-latency synchronous habit check toggles
  const [optimisticLog, setOptimisticLog] = useState<DailyLog | null>(null);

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

  // Flush any pending note changes immediately
  const flushPendingNotes = useCallback(() => {
    const currentActiveLog = (latestActiveLogRef.current && latestActiveLogRef.current.date === selectedDate)
      ? latestActiveLogRef.current
      : activeLog;
    if (!currentActiveLog || isCycleArchivedRef.current || isFutureRef.current) return;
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
  }, [selectedDate, activeLog]);

  // Sync with selected date changes while flushing any unsaved pending edits from the previous date
  const lastSyncDateRef = useRef(selectedDate);
  useEffect(() => {
    if (lastSyncDateRef.current !== selectedDate) {
      flushPendingNotes();
      setNotesValue(activeLog?.notes || '');
      setIsSaved(true);
      lastSyncDateRef.current = selectedDate;
      latestActiveLogRef.current = activeLog;
      setOptimisticLog(null);
    } else if (isSaved && notesValue !== (activeLog?.notes || '')) {
      setNotesValue(activeLog?.notes || '');
    }
  }, [selectedDate, activeLog?.notes, isSaved, flushPendingNotes, activeLog]);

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
    if (isCycleArchived || isFuture || isSaved) return;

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
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [notesValue, isSaved, isCycleArchived, isFuture, selectedDate, activeLog]);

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
    return deriveIncompleteUnresolvedLogs(currentCycle, logs, logicalToday);
  }, [currentCycle, logs, logicalToday]);

  const unloggedPastLogs: DailyLog[] = useMemo(() => {
    return deriveUnloggedDays(currentCycle, logs, logicalToday, pendingLogDates);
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

  const [isUnloggedHidden, setIsUnloggedHidden] = useState(false);
  const [weeklySnoozeUntil, setWeeklySnoozeUntil] = useState<string | null>(() => {
    try {
      return safeGetLocalStorage(`bushido_weekly_snooze_${currentCycle?.id || 'none'}`);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    setIsUnloggedHidden(false);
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

  const [goalEndSnoozeIds, setGoalEndSnoozeIds] = useState<string[]>(() => {
    try {
      const raw = safeGetLocalStorage('bushido_goal_end_snooze_ids');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const dueGoalEnd = useMemo(() => {
    if (!isFeatureEnabled(featureFlags, 'goals')) return null;
    const candidate = goals.find(
      (g) =>
        goalReviewDue(g, reviews, logicalToday) && !goalEndSnoozeIds.includes(g.id)
    );
    return candidate || null;
  }, [featureFlags, goals, reviews, logicalToday, goalEndSnoozeIds]);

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

  // 1. Guard against No Active Cycle / Compact Empty State (Phase 1A)
  // (Placed AFTER all hooks to strictly adhere to React Rules of Hooks)
  if (!currentCycle || !metrics) {
    return (
      <CompactEmptyCycleState
        onOpenCreateCycle={onOpenCreateCycle || onNavigateToArchives || (() => {})}
        onNavigateToHabitsGuide={onNavigateToHabitsGuide || (() => {})}
      />
    );
  }

  // Incomplete past days no longer block today's toggles; only archive/future stay non-interactive.
  // After the cycle's last day nothing is logged into it (a log there would be orphaned).
  const isAfterCycleEnd = selectedDate > currentCycle.endDate;
  const isLocked = isCycleArchived || isFuture || isAfterCycleEnd;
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
  };

  const handleNotesChange = (val: string) => {
    if (isCycleArchived || isFuture || isAfterCycleEnd) return;
    setNotesValue(val);
    if (isSaved) {
      setIsSaved(false);
    }
  };

  const handleNotesBlur = () => {
    if (isCycleArchived || isFuture || isAfterCycleEnd) return;
    flushPendingNotes();
  };

  const navigateDate = (newDate: string, direction: number) => {
    setNavDirection(direction);
    // Navigation is completely silent per Apple HIG & BENCHMARKS.md audio ergonomics
    onSelectDate(newDate);
    if (!hasSeenSwipeHint) {
      dismissSwipeHint();
    }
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

  const isDemoCycle = isDemoCyclePreview;

  return (
    <div 
      id="battlefield-view-root"
      className="space-y-4 sm:space-y-6 touch-pan-y w-full select-none"
      dir="rtl"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* 0. Demo Scenario Clarification Notice */}
      {isDemoCycle && !hasDismissedDemoBanner && (
        <div 
          id="battlefield-demo-banner"
          className="w-full surface-z1 border-standard radius-card p-3.5 sm:p-4 text-xs shadow-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 animate-in fade-in slide-in-from-top-2 relative"
        >
          {/* Content Cluster: Icon + Title/Badge + Description */}
          <div id="battlefield-demo-content-cluster" className="flex items-start gap-3 min-w-0 flex-1 w-full sm:w-auto">
            {/* Sparkles Icon Container */}
            <div id="battlefield-demo-icon-container" className="w-8 h-8 radius-control bg-amber-subtle border border-amber-subtle text-amber flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <span id="battlefield-demo-icon-wrap" className="inline-flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-amber" />
              </span>
            </div>

            {/* Text & Meta Column */}
            <div id="battlefield-demo-text-col" className="min-w-0 flex-1 space-y-1">
              {/* Header Row: Title + Sample Badge + Mobile Close */}
              <div id="battlefield-demo-header-row" className="flex items-center justify-between gap-2">
                <div id="battlefield-demo-title-badge-cluster" className="flex items-center gap-2 flex-wrap">
                  <span id="battlefield-demo-title" className="font-bold text-role-primary text-xs sm:text-sm">
                    <span id="battlefield-demo-title-text">پیش‌نمایش داده‌های شبیه‌سازی‌شده (Demo Seed)</span>
                  </span>
                  <span id="battlefield-demo-badge" className="text-micro bg-amber-subtle text-amber border border-amber-subtle px-2 py-0.5 radius-micro font-mono font-bold select-none pointer-events-none inline-flex items-center">
                    <span id="battlefield-demo-badge-text">۲۴ روز نمونه</span>
                  </span>
                </div>

                {/* Mobile top-left corner dismiss button */}
                <button
                  id="battlefield-demo-dismiss-mobile"
                  type="button"
                  onClick={dismissDemoBanner}
                  className="sm:hidden text-role-secondary hover:text-role-primary hover:surface-z2 w-11 h-11 min-w-[44px] min-h-[44px] -mt-2.5 -ms-2.5 radius-control transition-colors cursor-pointer shrink-0 focus-ring-tactical touch-manipulation inline-flex items-center justify-center"
                  title="بستن اعلان"
                  aria-label="بستن اعلان"
                >
                  <span id="battlefield-demo-dismiss-mobile-icon-wrap" className="inline-flex items-center justify-center">
                    <X className="w-4 h-4" />
                  </span>
                </button>
              </div>

              {/* Narrative Text Container */}
              <div id="battlefield-demo-narrative-container">
                <p id="battlefield-demo-narrative-text" className="text-micro text-role-secondary leading-relaxed">
                  این داده‌های نمونه است. برای شروع واقعی، عهدنامهٔ چرخه را ببند و عادت پنجم را همان‌جا نام بگذار — لازم نیست به تنظیمات بروی.
                </p>
              </div>
            </div>
          </div>

          {/* Actions Cluster: Start Real Cycle CTA + Desktop Dismiss Button */}
          <div id="battlefield-demo-actions-cluster" className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-end pt-2 sm:pt-0">
            {onOpenCreateCycle && (
              <button
                id="battlefield-demo-create-cycle-btn"
                type="button"
                onClick={onOpenCreateCycle}
                className="btn-contract-primary w-full sm:w-auto font-black text-xs px-4 py-2 radius-component shadow-subtle whitespace-nowrap focus-ring-tactical text-center inline-flex items-center justify-center gap-1.5"
              >
                <span id="battlefield-demo-create-cycle-icon-wrap" className="inline-flex items-center justify-center">
                  <Sparkles className="w-3.5 h-3.5" />
                </span>
                <span id="battlefield-demo-create-cycle-text">شروع چرخه واقعی</span>
              </button>
            )}

            {/* Desktop dismiss button */}
            <button
              id="battlefield-demo-dismiss-desktop"
              type="button"
              onClick={dismissDemoBanner}
              className="hidden sm:inline-flex text-role-secondary hover:text-role-primary hover:surface-z2 w-11 h-11 min-w-[44px] min-h-[44px] radius-control transition cursor-pointer focus-ring-tactical touch-manipulation items-center justify-center"
              title="بستن اعلان"
              aria-label="بستن اعلان"
            >
              <span id="battlefield-demo-dismiss-desktop-icon-wrap" className="inline-flex items-center justify-center">
                <X className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </div>
      )}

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

      {/* Swipe navigation hint on mobile (Shown ONLY once for new users) */}
      {!hasSeenSwipeHint && (
        <div 
          id="battlefield-swipe-hint"
          className="flex items-center justify-between gap-2 px-3 py-1.5 surface-z1 radius-component text-micro text-role-secondary select-none sm:hidden -my-1 animate-in fade-in slide-in-from-top-1"
        >
          <div id="battlefield-swipe-hint-content" className="flex items-center gap-1.5">
            <span id="battlefield-swipe-hint-arrows" className="text-role-secondary font-mono text-xs">‹ ›</span>
            <span id="battlefield-swipe-hint-text" className="text-role-secondary leading-relaxed">
              برای تغییر سریع روزها، صفحه را به چپ یا راست بکشید
            </span>
          </div>
          <button
            id="battlefield-swipe-hint-dismiss-btn"
            type="button"
            onClick={dismissSwipeHint}
            className="text-role-secondary hover:text-role-primary hover:surface-z2 w-11 h-11 min-w-[44px] min-h-[44px] -my-2.5 -ms-2.5 radius-control cursor-pointer shrink-0 focus-ring-tactical touch-manipulation inline-flex items-center justify-center"
            title="بستن راهنما"
            aria-label="بستن راهنما"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1.5. Dynamic Day Content with Directional Micro-Slide */}
      <div className="w-full max-w-full overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selectedDate}
            initial={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? -12 : 12) : 0 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? 12 : -12) : 0 }}
            transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
            className="space-y-4 sm:space-y-6 w-full max-w-full"
          >
          {/* 2. Lock & Information Banners with Contextual Jump Action */}
          {isFuture ? (
            <div 
              id="battlefield-future-banner"
              className="surface-z1 border-standard radius-card p-3.5 sm:p-4 text-role-primary shadow-subtle backdrop-blur-md"
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 radius-component surface-z2 text-role-secondary flex items-center justify-center shrink-0">
                    <Compass className="w-4 h-4 text-role-secondary" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xs sm:text-sm font-bold text-role-primary">
                        {getRelativeDateLabel(selectedDate, logicalToday)}
                      </h3>
                    </div>
                    <p className="text-micro text-role-secondary leading-relaxed">
                      ثبت عملکردها صرفاً در روز موعود فعال خواهد شد. تمرکز دیسیپلین بر فتح روز جاری است.
                    </p>
                  </div>
                </div>

                <button
                  id="battlefield-future-jump-today-btn"
                  type="button"
                  onClick={() => onSelectDate(logicalToday)}
                  className="btn-contract-secondary w-full sm:w-auto h-9 font-bold text-xs px-3.5 radius-component inline-flex items-center justify-center gap-1.5 shadow-subtle shrink-0 whitespace-nowrap focus-ring-tactical"
                >
                  <Zap className="w-3.5 h-3.5 text-role-muted shrink-0" />
                  <span className="leading-none">پرش به روز جاری</span>
                </button>
              </div>
            </div>
          ) : isPast && !isCycleArchived ? (
            <div 
              id="battlefield-past-banner"
              className="surface-z1 border-standard radius-card p-3 sm:p-3.5 text-role-primary shadow-subtle"
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 radius-component surface-z2 text-role-muted flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4 text-role-muted" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-role-primary">
                        مشاهده تاریخچه ({getRelativeDateLabel(selectedDate, logicalToday)})
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  id="battlefield-past-jump-today-btn"
                  type="button"
                  onClick={() => onSelectDate(logicalToday)}
                  className="btn-contract-secondary w-full sm:w-auto h-8 font-bold text-xs px-3 radius-component inline-flex items-center justify-center gap-1.5 shadow-subtle shrink-0 whitespace-nowrap focus-ring-tactical"
                >
                  <Zap className="w-3.5 h-3.5 text-role-muted shrink-0" />
                  <span className="leading-none">پرش به روز جاری</span>
                </button>
              </div>
            </div>
          ) : isCycleArchived ? (
            <div 
              id="battlefield-archived-banner"
              className="bg-purple-subtle border border-purple-subtle radius-card p-4 text-role-primary shadow-subtle"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 radius-component bg-purple-subtle text-purple flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="text-xs sm:text-sm font-bold text-purple">
                       این چرخه بایگانی شده است (فقط‌خواندنی)
                    </h3>
                    <span className="text-micro bg-purple-subtle text-purple px-2 py-0.5 radius-control font-bold">
                      سوابق قفل‌شده
                    </span>
                  </div>
                  <p className="text-xs text-role-secondary mt-1 leading-relaxed">
                    سوابق این چرخه در «سوابق» می‌ماند؛ ثبت روز تازه در چرخهٔ بعد انجام می‌شود.
                  </p>
                  {onOpenCreateCycle ? (
                    <button
                      id="battlefield-archived-start-cycle-btn"
                      type="button"
                      onClick={onOpenCreateCycle}
                      className="btn-contract-primary mt-3 min-h-[44px] px-4 radius-control text-xs font-bold focus-ring-tactical"
                    >
                      شروع چرخه
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : showMissedDayReview ? (
            <MissedDayReviewCard
              unresolvedLogs={unresolvedPastLogs}
              onReview={onOpenAutopsy}
              onDismiss={dismissMissedDayReview}
              variant="incomplete"
            />
          ) : showUnloggedReview ? (
            <MissedDayReviewCard
              unresolvedLogs={unloggedPastLogs}
              variant="unlogged"
              onReview={(log) => {
                onSelectDate(log.date);
                onOpenAutopsy(log);
              }}
              onMarkAbsent={() => setIsUnloggedHidden(true)}
              onDismiss={() => setIsUnloggedHidden(true)}
            />
          ) : showCycleEndReview && onOpenCycleEndReview ? (
            <CycleEndDueCard cycle={currentCycle} onOpen={onOpenCycleEndReview} />
          ) : showWeeklyReview && dueWeeklyWindow ? (
            <WeeklyReviewCard
              cycleId={currentCycle.id}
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
              onDismissLater={() => {
                const next = [...goalEndSnoozeIds, dueGoalEnd.id];
                setGoalEndSnoozeIds(next);
                try {
                  safeSetLocalStorage('bushido_goal_end_snooze_ids', JSON.stringify(next));
                } catch {
                  /* ignore */
                }
              }}
            />
          ) : null}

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
          <div id="battlefield-foundation-section" className="space-y-2.5 sm:space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h3 id="battlefield-foundation-heading" className="font-bold text-xs sm:text-sm text-role-primary flex items-center gap-2">
                <Swords className="w-4 h-4 text-role-secondary shrink-0" />
                <span>۵ پایهٔ روزانه</span>
              </h3>
              <div id="battlefield-foundation-requirement-badge" className="inline-flex items-center gap-1 text-micro text-role-muted font-medium select-none pointer-events-none">
                <span>روز استاندارد:</span>
                <span className="text-role-secondary font-mono font-bold">{toPersianDigits(8)} از {toPersianDigits(10)}</span>
              </div>
            </div>
            <p
              id="battlefield-foundation-standard-helper"
              className="text-micro text-role-secondary leading-relaxed text-right px-1"
            >
              هر پنج پایه انجام شود = روز استاندارد. مذاکره با استاندارد در لحظهٔ فشار نیست.
            </p>

            <div id="battlefield-habits-list" className="flex flex-col gap-2.5 sm:gap-3 w-full">
              {foundationHabits.map(h => (
                <BattlefieldHabitCard
                  key={h.key}
                  habit={h}
                  isChecked={Boolean(currentActiveLog[h.key])}
                  isLocked={isLocked}
                  onToggle={() => toggleHabit(h.key)}
                />
              ))}
            </div>
          </div>

          {/* 4. Section B: Special Mission Accelerator (Distinct Full-Width Row Under The Five) */}
          <div id="battlefield-special-mission-section" className="space-y-2.5 sm:space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h4 id="battlefield-special-mission-heading" className="font-bold text-xs sm:text-sm text-role-primary flex items-center gap-2">
                <Rocket className="w-4 h-4 text-role-secondary shrink-0" />
                <span>ماموریت ویژه</span>
              </h4>
              <div id="battlefield-special-mission-reward-badge" className="inline-flex items-center gap-1 text-micro text-role-muted font-medium select-none pointer-events-none">
                <span>کمال تعهد: {toPersianDigits(10)} از {toPersianDigits(10)}</span>
              </div>
            </div>
            <p
              id="battlefield-special-mission-helper"
              className="text-micro text-role-secondary leading-relaxed text-right px-1"
            >
              پایه‌ها به‌علاوهٔ یک قدم واقعی هم‌راستا با معنای چرخه = کمال تعهد. ماموریت اجباری نیست.
            </p>

            <button
              id="battlefield-special-mission-card"
              type="button"
              disabled={isLocked}
              onClick={toggleSpecialMission}
              className={`entity-card-habit w-full min-h-[44px] p-3 sm:p-3.5 text-start flex items-center justify-between gap-3 group focus-ring-tactical ${
                currentActiveLog.specialMission
                  ? 'is-checked-mastery text-role-primary'
                  : 'text-role-secondary'
              } ${isLocked ? 'is-locked' : ''}`}
            >
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <div className={`w-9 h-9 sm:w-10 sm:h-10 radius-component flex items-center justify-center shrink-0 transition-colors ${
                  currentActiveLog.specialMission
                    ? 'surface-z2 text-amber border border-amber-subtle'
                    : 'surface-z2 text-role-muted group-hover:text-role-primary border-standard'
                }`}>
                  <Target className={`w-5 h-5 ${currentActiveLog.specialMission ? 'text-amber' : 'text-role-muted group-hover:text-role-primary'}`} />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="sr-only">ماموریت ویژه: </span>
                  <p className="text-micro text-role-secondary leading-relaxed text-right">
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
              isLocked={isLocked}
              onToggleDone={(habit, date) => onToggleGoalHabitDone?.(habit, date)}
              onMarkMissed={(habit, date) => onMarkGoalHabitMissed?.(habit, date)}
              onOpenGoals={onNavigateToGoals}
            />
          ) : null}

          {/* 5. Failure & Autopsy Action Section (If Not Standard) */}
          {/* ADR-023 §1: today is «in progress» — no failure layer unless the user already recorded one. */}
          {!computed.isStandard && !isFuture && (!isToday || computed.statusType === 'reviewed') && (() => {
            const hasFailureReason = !!(currentActiveLog.failureReason && currentActiveLog.failureReason.trim() !== '');
            const hasCountermeasure = !!(currentActiveLog.countermeasure && currentActiveLog.countermeasure.trim() !== '');
            const hasAutopsy = computed.statusType === 'reviewed';
            const cleanFailureReason = hasFailureReason ? currentActiveLog.failureReason.trim() : '';
            const cleanCountermeasure = hasCountermeasure ? currentActiveLog.countermeasure.trim() : '';

            return (
              <div 
                id="battlefield-autopsy-section"
                className={`border radius-card p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 transition-colors shadow-subtle ${
                  hasAutopsy
                    ? 'bg-purple-subtle border-purple-subtle'
                    : 'surface-z1 border-standard'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className={`w-9 h-9 radius-component flex items-center justify-center shrink-0 ${
                    hasAutopsy 
                      ? 'surface-z2 text-purple border border-purple-subtle' 
                      : 'surface-z2 text-role-muted border-standard'
                  }`}>
                    {hasAutopsy ? (
                      <ShieldCheck className="w-4 h-4 text-purple" />
                    ) : (
                      <Compass className="w-4 h-4 text-zinc-300" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h4 className="font-bold text-xs sm:text-sm text-role-primary">
                      {hasAutopsy 
                        ? (hasFailureReason ? `پرونده بسته شد: ${cleanFailureReason}` : 'پرونده این روز بسته شد')
                        : (isToday ? 'کالبدشکافی امروز (اختیاری)' : 'مرور این روز (اختیاری)')}
                    </h4>
                    <p className="text-micro text-zinc-300 leading-relaxed text-right">
                      {hasAutopsy
                        ? (hasCountermeasure ? `حرکت بعدی: ${cleanCountermeasure}` : 'پرونده بسته است؛ علت افت اختیاری بود.')
                        : 'اگر می‌خواهی یک مانع را علامت بزن؛ رد کردن هم مجاز است. بستن پرونده مهم‌تر از برچسب است.'}
                    </p>
                  </div>
                </div>

                <button
                  id="battlefield-autopsy-action-btn"
                  type="button"
                  onClick={() => onOpenAutopsy(currentActiveLog)}
                  className="w-full sm:w-auto min-h-[44px] font-bold text-xs px-3.5 py-2 radius-component inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap focus-ring-tactical btn-contract-secondary"
                >
                  {hasFailureReason ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-purple" />
                  ) : (
                    <Compass className="w-3.5 h-3.5 text-role-primary" />
                  )}
                  <span>{hasFailureReason ? 'مشاهده و ویرایش کالبدشکافی' : (isToday ? 'ثبت کالبدشکافی امروز' : 'مرور و بستن پرونده')}</span>
                </button>
              </div>
            );
          })()}

          {/* 6. Daily Reflection & Strategy Notes (Clean Input Grouping) */}
          <div id="battlefield-daily-notes-section" className="space-y-2 px-0.5">
            <div className="flex items-center justify-between flex-wrap gap-2 px-0.5">
              <label htmlFor="battlefield-daily-notes" className="text-xs font-bold text-role-primary inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-role-muted" />
                <span>یادداشت و شفاف‌سازی روزانه</span>
              </label>
              <div id="battlefield-notes-status-badge" className="flex items-center gap-2 text-micro">
                {isFuture ? (
                  <span className="text-role-muted text-micro">
                    در روز موعود فعال می‌شود
                  </span>
                ) : isCycleArchived ? (
                  <span className="text-purple text-micro font-medium">
                    بایگانی (فقط‌خواندنی)
                  </span>
                ) : (
                  <>
                    <span className={`inline-flex items-center gap-1 font-medium transition-colors ${
                      isSaved ? 'text-emerald' : 'text-amber'
                    }`}>
                      {/* No «saved» claim for an empty note (expectation audit). */}
                      {notesValue && isSaved ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>ذخیره شد</span>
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
            
            <textarea
              id="battlefield-daily-notes"
              ref={textareaRef}
              value={notesValue}
              onChange={e => handleNotesChange(e.target.value)}
              onBlur={handleNotesBlur}
              disabled={isFuture || isCycleArchived || isAfterCycleEnd}
              placeholder={
                isFuture
                  ? "ثبت یادداشت‌ها و مشاهدات در روز مقرر فعال خواهد شد..."
                  : isCycleArchived
                  ? "این چرخه بایگانی شده است و یادداشت‌ها فقط‌خواندنی هستند."
                  : "موانع، پیروزی‌ها و مشاهدات ذهن در نبرد امروز را ثبت کنید..."
              }
              rows={2}
              className="entity-input-well w-full p-3 sm:p-3.5 text-xs sm:text-sm placeholder:text-role-muted leading-relaxed font-sans resize-none overflow-hidden"
            />
          </div>

          {/* ADR-023 §2: next move belongs to the missed-day step of the due queue. */}
          {isMissedDayLayer(dueLayer) && !isCycleArchived ? (
            <NextMoveCard
              onAccept={(move, contextId) => {
                safeSetLocalStorage(
                  `bushido_next_move_${selectedDate}`,
                  JSON.stringify({ move, contextId, at: new Date().toISOString() })
                );
                if (activeLog) {
                  const existingCountermeasure = (activeLog.countermeasure || '').trim();
                  onUpdateLog({
                    ...activeLog,
                    // Bridge Return → Confront archive: keep one short next action as countermeasure when empty.
                    countermeasure: existingCountermeasure || move,
                    notes: activeLog.notes
                      ? `${activeLog.notes}\n\nحرکت بعدی: ${move}`
                      : `حرکت بعدی: ${move}`,
                  });
                }
              }}
            />
          ) : null}
          </div>
        </motion.div>
      </AnimatePresence>
      </div>
    </div>
  );
};

export const BattlefieldView = React.memo(BattlefieldViewComponent);
