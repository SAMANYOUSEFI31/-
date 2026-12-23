import React from 'react';
import { Calendar, Lock } from 'lucide-react';
import type { Cycle, DailyLog, Review } from '../../../../shared/types';
import { REVIEW_CONFIG } from '../../../../shared/config/reviewConfig';
import { isFeatureEnabled, type FeatureFlags } from '../../../../shared/config/featureFlags';
import { seasonCoveringDate } from '../../../../shared/engine/cycleDayRange';
import { isCycleEndReviewDue, isSeasonOver } from '../../../../shared/engine/cycleEnd';
import { LATE_LOG_LABEL_FA } from '../../../../shared/engine/dayEditWindow';
import { nextSeasonMonth } from '../../../../shared/engine/seasonMonths';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import { InlineNotice } from '../../../shared/components/feedback/InlineNotice';
import { safeSetLocalStorage } from '../../../sync/storageUtils';
import { MissedDayReviewCard } from '../../autopsy/MissedDayReviewCard';
import { GoalEndReviewCard } from '../../goals/GoalEndReviewCard';
import { NextMoveCard } from '../../return-path/NextMoveCard';
import { CycleEndDueCard } from '../../reviews/CycleEndDueCard';
import { MonthDueCard } from '../../reviews/MonthDueCard';
import { WeeklyReviewCard } from '../../reviews/WeeklyReviewCard';
import type { BattlefieldViewProps } from '../BattlefieldView';
import { isMissedDayLayer, resolveDueLayer } from '../dueQueue';
import type { BattlefieldDue } from '../useBattlefieldDue';
import { isSnoozed } from '../useReviewSnooze';
import { SeasonOverNotice } from './SeasonOverNotice';

type DueSlotProps = Pick<
  BattlefieldViewProps,
  | 'onSelectDate'
  | 'onOpenAutopsy'
  | 'onOpenCreateCycle'
  | 'onSelectCycle'
  | 'onCreateReview'
  | 'onOpenCycleSettings'
  | 'onOpenCycleEndReview'
  | 'onOpenMonthReview'
  | 'onRequestEarlyEnd'
  | 'onGoalEndDecide'
  | 'guideLesson'
> & {
  due: BattlefieldDue;
  currentCycle: Cycle;
  cycles: Cycle[];
  reviews: Review[];
  featureFlags: FeatureFlags | null;
  ownerId: string | null;
  selectedDate: string;
  logicalToday: string;
  isBeforeCycleStart: boolean;
  isAfterCycleEnd: boolean;
  isFactsClosed: boolean;
  isSample: boolean;
  /** Yesterday's pillars with their Undo; the state lives in the view (it outlives this card). */
  yesterdayPillars: React.ReactNode;
  writeReturnMove: (fields: Pick<DailyLog, 'returnMove' | 'returnMoveDone'>) => void;
};

/** Under the day navigator: one notice about the day, or one due card (ADR-023 §2), or nothing. */
export function BattlefieldDueSlot({
  due,
  currentCycle,
  cycles,
  reviews,
  featureFlags,
  ownerId,
  selectedDate,
  logicalToday,
  isBeforeCycleStart,
  isAfterCycleEnd,
  isFactsClosed,
  isSample: isDemoCyclePreview,
  yesterdayPillars,
  writeReturnMove,
  onSelectDate,
  onOpenAutopsy,
  onOpenCreateCycle,
  onSelectCycle,
  onCreateReview,
  onOpenCycleSettings,
  onOpenCycleEndReview,
  onOpenMonthReview,
  onRequestEarlyEnd,
  onGoalEndDecide,
  guideLesson,
}: DueSlotProps) {
  const {
    unresolvedPastLogs, isMissedDayReviewHidden, dismissMissedDayReview,
    unloggedPastLogs, isUnloggedHidden, dismissUnloggedReview,
    nextMoveKey, isNextMoveClosed, setNextMoveClosedOn, loneSlip, hardDay,
    snoozeWeekly, cycleEndSnoozeUntil, snoozeCycleEnd, dueWeeklyWindow, weeklyCounts, dueMonth,
    dueGoalEnd, dueGoalEndCounts, dueGoalEndChildren, snoozeGoalEnd,
  } = due;
  const isToday = selectedDate === logicalToday;
  const isFuture = selectedDate > logicalToday;
  const isPast = selectedDate < logicalToday;
  const selectedDaySeason = seasonCoveringDate(cycles, selectedDate);
  // ADR-023 §2–3: one due layer at a time, fixed priority, never on sample data.
  const dueLayer = resolveDueLayer({
    isToday,
    isSample: isDemoCyclePreview,
    hasMissedIncomplete: unresolvedPastLogs.length > 0 && !isMissedDayReviewHidden,
    hasMissedUnlogged:
      unloggedPastLogs.length > 0 && unresolvedPastLogs.length === 0 && !isUnloggedHidden,
    hasGoalEndDue: Boolean(dueGoalEnd),
    hasMonthDue:
      Boolean(dueMonth && !dueMonth.atOpenEnd) &&
      isFeatureEnabled(featureFlags, 'weeklyReview') &&
      !isSnoozed(cycleEndSnoozeUntil, Date.now()),
    hasWeeklyDue: Boolean(dueWeeklyWindow),
    hasCycleEndDue:
      Boolean(onOpenCycleEndReview) &&
      isCycleEndReviewDue(currentCycle, reviews, logicalToday) &&
      !isSnoozed(cycleEndSnoozeUntil, Date.now()),
  });
  const showMissedDayReview = dueLayer === 'missed_incomplete';
  const showUnloggedReview = dueLayer === 'missed_unlogged';
  const showWeeklyReview = dueLayer === 'weekly';
  const showGoalEndReview = dueLayer === 'goal_end';
  const showCycleEndReview = dueLayer === 'cycle_end';
  // The end of the last open month is a month review while the season can still go on.
  const showMonthReview = dueLayer === 'monthly' || (showCycleEndReview && dueMonth?.atOpenEnd);

  // ADR-023 §2: the next move is part of the missed-day step — folded inside that one card,
  // never a second return card at the bottom of the battlefield (owner wave item 6).
  const nextMoveSlot =
    isMissedDayLayer(dueLayer) && !isNextMoveClosed ? (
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
        hardDay={hardDay}
      />
    ) : null;

  if (isFuture) return null;
  return isBeforeCycleStart ? (
    <InlineNotice
      id="battlefield-before-start-banner"
      icon={Lock}
      title={<>«{currentCycle.title}» از {formatPersianDate(currentCycle.startDate, { short: true })} شروع می‌شود</>}
    >
      این روز جزو این فصل نیست؛ پایه‌ها از روز شروع ثبت می‌شوند. گام‌های هدف همین روز پایین‌تر ثبت‌شدنی‌اند.
    </InlineNotice>
  ) : isPast ? (
    <InlineNotice
      id="battlefield-past-banner"
      icon={isFactsClosed ? Lock : Calendar}
      title={isFactsClosed ? 'ثبت این روز بسته شده' : LATE_LOG_LABEL_FA}
    >
      {isFactsClosed
        ? 'پایه‌ها و گام‌های هدف فقط تا دو روز گذشته ثبت می‌شوند؛ یادداشت و مرور این روز باز است.'
        : isAfterCycleEnd
          ? selectedDaySeason
            ? `این روز در فصل «${selectedDaySeason.title}» شمرده می‌شود.`
            : 'این روز بعد از پایان فصل است؛ اگر فصل بعد از همین روز یا پیش از آن شروع شود، در آن حساب می‌شود.'
          : 'این روز هنوز قابل ثبت است.'}
    </InlineNotice>
  ) : showMonthReview && dueMonth && onOpenMonthReview ? (
    <MonthDueCard
      cycle={currentCycle}
      station={dueMonth.station}
      atOpenEnd={dueMonth.atOpenEnd}
      onOpen={onOpenMonthReview}
      onLater={() => snoozeCycleEnd(REVIEW_CONFIG.cycleEndSnoozeHours)}
    />
  ) : showCycleEndReview && onOpenCycleEndReview ? (
    <CycleEndDueCard
      cycle={currentCycle}
      today={logicalToday}
      todaySeason={seasonCoveringDate(cycles, logicalToday)}
      onOpen={onOpenCycleEndReview}
      onLater={() => snoozeCycleEnd(REVIEW_CONFIG.cycleEndSnoozeHours)}
    />
  ) : showMissedDayReview ? (
    <MissedDayReviewCard
      unresolvedLogs={unresolvedPastLogs}
      onReview={onOpenAutopsy}
      onDismiss={dismissMissedDayReview}
      variant="incomplete"
      nextMove={nextMoveSlot}
      pillars={yesterdayPillars}
      loneSlip={loneSlip}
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
      loneSlip={loneSlip}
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
      onLater={() => snoozeWeekly(REVIEW_CONFIG.weeklySnoozeHours)}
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
  ) : isToday && !isDemoCyclePreview && isSeasonOver(currentCycle, logicalToday) ? (
    <SeasonOverNotice
      cycle={currentCycle}
      cycles={cycles}
      today={logicalToday}
      onSelectCycle={onSelectCycle}
      onOpenCreateCycle={onOpenCreateCycle}
      onOpenMonthReview={nextSeasonMonth(currentCycle, cycles, logicalToday) ? onOpenMonthReview : undefined}
    />
  ) : null;
}
