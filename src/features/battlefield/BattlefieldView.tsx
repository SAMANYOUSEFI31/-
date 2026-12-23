import { InfoTip } from '../../shared/components/feedback/InfoTip';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { DailyLog, Cycle, CycleMetrics, HabitKey, Goal, GoalHabit, GoalCheckin } from '../../../shared/types';
import {
  FOUNDATION_HABITS,
  PILLAR_COUNT,
  computeDailyProperties,
  countDonePillars,
} from '../../../shared/engine/bushidoCalculations';
import { isMasteryDay, resolveEffectiveFocusHabitId } from '../../../shared/engine/dayFocus';
import { dayEditState } from '../../../shared/engine/dayEditWindow';
import { useGoalFocus } from '../goals/GoalFocusContext';
import { addDaysToDate, DEFAULT_NIGHT_OWL_CUTOFF_HOUR, hourInTimeZone } from '../../../shared/utils/dateUtils';
import {
  confirmTimeZoneShift,
  resolveOpenLogicalToday,
} from '../../shared/utils/logicalDayLock';
import { compareCycleLogs, isDateBeforeCycleStart, logBelongsToCycle } from '../../../shared/engine/cycleDayRange';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';
import { ReturnMoveTile } from '../return-path/ReturnMoveTile';
import { createVirtualIncompletePlaceholder } from '../../../shared/engine/incompleteAutopsy';
import { GoalsTodayBlock } from '../goals/GoalsTodayBlock';
import { GoalEndReviewCard, type GoalEndDecision } from '../goals/GoalEndReviewCard';
import { seasonReturnNoticeFa } from '../../../shared/engine/returnAbsence';
import type { GoalLinksModel } from '../goals/goalLinksModel';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';
import type { Review } from '../../../shared/types';
import { Layers, Compass, Undo2 } from 'lucide-react';
import { InlineNotice, InlineNoticeAction } from '../../shared/components/feedback/InlineNotice';
import { BattlefieldDueSlot } from './components/BattlefieldDueSlot';
import { DayNote } from './components/DayNote';
import { DayReviewCard } from './components/DayReviewCard';
import { useBattlefieldDue } from './useBattlefieldDue';
import { useDayNote } from './useDayNote';
import { useDaySwipe } from './useDaySwipe';
import { BattlefieldDayNavigator } from './components/BattlefieldDayNavigator';
import { DayStatusHero } from './components/DayStatusHero';
import { PillarTiles } from './components/PillarTiles';
import { isSampleCycle } from '../../../shared/engine/sampleData';

import { Button, SectionHeader } from '../../design-system';
import { useUndoNotice } from '../goals/UndoNotice';
import { isAnyOverlayOpen } from '../../shared/hooks/useBodyScrollLock';
import { resolveBattlefieldArrowDayDelta, resolvePillarShortcut } from './dayNavKeyboard';

export interface BattlefieldViewProps {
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
  /** All cycles: a finished season's banner points to the live one instead of «شروع فصل». */
  cycles?: Cycle[];
  /** Switches the viewed cycle (finished season's banner → live cycle). */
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
  /** Opens «مرور ماه» (ADR-046 §3), also to go on with a season closed at the end of a month. */
  onOpenMonthReview?: () => void;
  /** Weekly «پایان»: opens the early-end confirmation; the weekly stop is stored on confirm. */
  onRequestEarlyEnd?: (weekly?: { periodStart: string; periodEnd: string; note?: string }) => void;
  onNavigateToGoals?: () => void;
  onToggleGoalHabitDone?: (habit: GoalHabit, date: string) => void;
  /** ADR-041 §4: write today's step in place; absent = not offered. */
  onQuickAddMission?: React.ComponentProps<typeof GoalsTodayBlock>['onQuickAddMission'];
  onMarkGoalHabitMissed?: (habit: GoalHabit, date: string) => void;
  onClearGoalHabitMissed?: (habit: GoalHabit, date: string) => void;
  onGoalEndDecide?: (goal: Goal, decision: GoalEndDecision, note?: string) => void;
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
  onOpenMonthReview,
  onRequestEarlyEnd,
  onNavigateToGoals,
  onToggleGoalHabitDone,
  onQuickAddMission,
  onMarkGoalHabitMissed,
  onClearGoalHabitMissed,
  onGoalEndDecide,
  guideLesson,
}) => {
  const [logicalDayEpoch, setLogicalDayEpoch] = useState(0);
  const openDay = resolveOpenLogicalToday(nightOwlCutoffHour);
  const logicalToday = openDay.logicalToday;
  void logicalDayEpoch;
  const isToday = selectedDate === logicalToday;
  const isFuture = selectedDate > logicalToday;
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

  // Newest row of the day, read by rapid taps and the note save before React re-renders.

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

  const note = useDayNote({
    selectedDate,
    activeLog,
    logs,
    currentCycle,
    ownerId,
    logicalToday,
    isSample: isDemoCyclePreview,
    latestActiveLogRef,
    onDayChanged: () => setOptimisticLog(null),
    onUpdateLog,
  });

  // Track navigation direction for directional slide animation (1: next, -1: prev)
  const [navDirection, setNavDirection] = useState<number>(0);

  const stepDay = (dayDelta: 1 | -1) => {
    setNavDirection(dayDelta);
    // Navigation is completely silent per Apple HIG & BENCHMARKS.md audio ergonomics
    onSelectDate(addDaysToDate(selectedDate, dayDelta));
  };
  const swipe = useDaySwipe(stepDay);

  const computed = useMemo(() => {
    return computeDailyProperties(currentActiveLog, logicalToday, goalFocus(selectedDate));
  }, [currentActiveLog, logicalToday, goalFocus, selectedDate]);

  const due = useBattlefieldDue({
    currentCycle,
    cycles,
    logs,
    reviews,
    goals,
    goalHabits,
    goalCheckins,
    goalLinks,
    featureFlags,
    ownerId,
    logicalToday,
    todayHasReturnMove: isToday && Boolean(currentActiveLog.returnMove),
    todayMissionHabitId: isToday ? computed.effectiveFocusHabitId ?? null : null,
    canReviewMonth: Boolean(onOpenMonthReview),
  });
  const { pendingLogDates, dueGoalEnd, dueGoalEndCounts, dueGoalEndChildren, snoozeGoalEnd } = due;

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

  // The day hero's halo answers «your tap just completed the day», so it needs the tap's time.
  const [lastTierActionAt, setLastTierActionAt] = useState(0);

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

  // Incomplete past days no longer block today's toggles; only the future stays non-interactive.
  const isAfterCycleEnd = selectedDate > currentCycle.endDate;
  // A day before the cycle's start is not this cycle's day (item 5; server refuses it too).
  const isBeforeCycleStart = isDateBeforeCycleStart(currentCycle, selectedDate);
  // ADR-046 §4: completing or archiving a season locks no day. Its days close with the late-log
  // window like any other, and days after its end stay open; the next season that covers them
  // counts them (shared/engine/cycleDayRange.ts logBelongsToCycle).
  const isPeriodLocked = isFuture || isBeforeCycleStart;
  // ADR-027 §2: the sample is a read-only preview (no tick, note or review). Goal habits are the
  // user's own data, independent of the cycle, so their panel keeps only the period lock.
  const isLocked = isPeriodLocked || isDemoCyclePreview;
  const isPillarsLocked = isLocked || isFactsClosed;
  const goalsEnabled = isFeatureEnabled(featureFlags, 'goals');

  // ADR-042 §1: only the move and its tick; the note, the pillars and the autopsy stay as they are.
  const writeReturnMove = (fields: Pick<DailyLog, 'returnMove' | 'returnMoveDone'>) => {
    const base = latestActiveLogRef.current?.date === selectedDate ? latestActiveLogRef.current : currentActiveLog;
    const updated: DailyLog = { ...base, ...fields };
    latestActiveLogRef.current = updated;
    setOptimisticLog(updated);
    onUpdateLog(updated);
  };

  const markTierAction = () => setLastTierActionAt(Date.now());

  const toggleHabit = (key: HabitKey) => {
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
    if (isDemoCyclePreview) return;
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
        locked={isDemoCyclePreview}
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
      onTouchStart={swipe.onTouchStart}
      onTouchEnd={swipe.onTouchEnd}
    >
      <BattlefieldDayNavigator
        selectedDate={selectedDate}
        logicalToday={logicalToday}
        nightOwlCutoffHour={nightOwlCutoffHour}
        isBeforeCutoff={isBeforeCutoff}
        onPrevDay={() => stepDay(-1)}
        onNextDay={() => stepDay(1)}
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
          <BattlefieldDueSlot
            due={due}
            currentCycle={currentCycle}
            cycles={cycles}
            reviews={reviews}
            featureFlags={featureFlags}
            ownerId={ownerId}
            selectedDate={selectedDate}
            logicalToday={logicalToday}
            isBeforeCycleStart={isBeforeCycleStart}
            isAfterCycleEnd={isAfterCycleEnd}
            isFactsClosed={isFactsClosed}
            isSample={isDemoCyclePreview}
            yesterdayPillars={yesterdayPillars}
            writeReturnMove={writeReturnMove}
            onSelectDate={onSelectDate}
            onOpenAutopsy={onOpenAutopsy}
            onOpenCreateCycle={onOpenCreateCycle}
            onSelectCycle={onSelectCycle}
            onCreateReview={onCreateReview}
            onOpenCycleSettings={onOpenCycleSettings}
            onOpenCycleEndReview={onOpenCycleEndReview}
            onOpenMonthReview={onOpenMonthReview}
            onRequestEarlyEnd={onRequestEarlyEnd}
            onGoalEndDecide={onGoalEndDecide}
            guideLesson={guideLesson}
          />

          {isToday && !isDemoCyclePreview && currentCycle ? (() => {
            const notice = seasonReturnNoticeFa(currentCycle, logs, logicalToday);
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
              // late-log window are locked, not an ended cycle (docs/reference/09 D2).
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
          {!computed.isStandard && computed.l1Truth !== 'unlogged' && !isFuture && !isDemoCyclePreview && !isBeforeCycleStart && !isAfterCycleEnd && (!isToday || computed.statusType === 'reviewed') && (
            <DayReviewCard
              log={currentActiveLog}
              isReviewed={computed.statusType === 'reviewed'}
              isToday={isToday}
              onOpenAutopsy={onOpenAutopsy}
            />
          )}

          <DayNote
            note={note}
            isLocked={isLocked}
            isFuture={isFuture}
            isSample={isDemoCyclePreview}
            isPendingSync={pendingLogDates.has(selectedDate) || currentActiveLog.isSynced === false}
          />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export const BattlefieldView = React.memo(BattlefieldViewComponent);
