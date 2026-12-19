import React, { useMemo } from 'react';
import { Check, Target } from 'lucide-react';
import { OverflowMenu } from '../../shared/components/overlay/OverflowMenu';
import type { Goal, GoalCheckin, GoalHabit, GoalHabitLink } from '../../../shared/types';
import { dueGoalsForHabitOn, goalHabitDayKind, resolveHabitLinks } from '../../../shared/engine/goalsEngine';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';

import { Button } from '../../design-system';
export interface GoalsTodayBlockProps {
  goals: Goal[];
  habits: GoalHabit[];
  checkins: GoalCheckin[];
  /** M2: habit ↔ goal links (legacy habits without a link row are resolved here too). */
  links?: GoalHabitLink[];
  selectedDate: string;
  today: string;
  isLocked?: boolean;
  onToggleDone: (habit: GoalHabit, date: string) => void;
  onMarkMissed: (habit: GoalHabit, date: string) => void;
  /** «نشد» → «ثبت‌نشده» directly from the «⋯» menu (no detour through «انجام»). */
  onClearMissed?: (habit: GoalHabit, date: string) => void;
  onOpenGoals?: () => void;
}

interface TodayItem {
  habit: GoalHabit;
  /** Every running goal this one tick counts for (ADR-024: one row, many goals). */
  goals: Goal[];
  kind: ReturnType<typeof goalHabitDayKind>;
}

/**
 * Battlefield «اهداف امروز» (owner ذ۶): due habits for the selected day, plus a link to the
 * Goals tab. Not a goal tree. One-tap done / undo; «نشد» via the «⋯» menu, and from «نشد»
 * the same menu returns the day to «ثبت‌نشده». Sound only on done (not undo, missed or clear).
 */
function GoalsTodayHeading({
  count,
  onOpenGoals,
}: {
  count: number | null;
  onOpenGoals?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
      <h3 className="font-bold text-sm text-role-primary inline-flex items-center gap-2 leading-none">
        <Target className="w-4 h-4 text-role-secondary shrink-0" aria-hidden="true" />
        <span>اهداف امروز</span>
      </h3>
      <div className="inline-flex items-center gap-2">
        {count !== null ? (
          <span className="text-xs text-role-muted font-semibold select-none pointer-events-none whitespace-nowrap">
            {toPersianDigits(count)} عادت
          </span>
        ) : null}
        {onOpenGoals ? (
          <Button
            variant="ghost"
            type="button"
            onClick={onOpenGoals}
            className="min-h-11 px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
          >
            همهٔ اهداف
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export const GoalsTodayBlock: React.FC<GoalsTodayBlockProps> = ({
  goals,
  habits,
  checkins,
  links = [],
  selectedDate,
  today,
  isLocked = false,
  onToggleDone,
  onMarkMissed,
  onClearMissed,
  onOpenGoals,
}) => {
  const items = useMemo(() => {
    const resolved = resolveHabitLinks(habits, links, goals);
    const out: TodayItem[] = [];
    for (const habit of habits) {
      // One Base: the single due rule (active link + goal range + link period + weekday).
      const dueGoals = dueGoalsForHabitOn(habit, resolved, goals, selectedDate);
      if (dueGoals.length === 0) continue;
      const kind = goalHabitDayKind(habit, selectedDate, checkins, today, habit.id);
      if (kind === 'off' || kind === 'future') continue;
      out.push({
        habit,
        goals: [...dueGoals].sort((a, b) => a.title.localeCompare(b.title, 'fa')),
        kind,
      });
    }
    out.sort(
      (a, b) =>
        a.goals[0].title.localeCompare(b.goals[0].title, 'fa') ||
        a.habit.title.localeCompare(b.habit.title, 'fa')
    );
    return out;
  }, [goals, habits, links, checkins, selectedDate, today]);

  if (items.length === 0) {
    return (
      <div
        id="battlefield-goals-today"
        className="space-y-2 sm:space-y-3"
        dir="rtl"
      >
        <GoalsTodayHeading count={null} onOpenGoals={onOpenGoals} />
        <div className="surface-z1 border-standard radius-container p-4 text-xs text-role-secondary leading-relaxed text-start">
          برای این روز عادتی از اهداف فعال برنامه‌ریزی نشده. از «اهداف» یک هدف بساز یا عادت اضافه کن.
        </div>
      </div>
    );
  }

  return (
    <div id="battlefield-goals-today" className="space-y-2 sm:space-y-3" dir="rtl">
      <GoalsTodayHeading count={items.length} onOpenGoals={onOpenGoals} />

      <div className="flex flex-col gap-2 sm:gap-3 w-full">
        {items.map(({ habit, goals: habitGoals, kind }) => {
          const isDone = kind === 'done';
          const isMissed = kind === 'missed';
          // The «⋯» menu sits at the card's end edge; reserve that edge so the tick stamp never sits under it.
          const canClearMissed = isMissed && Boolean(onClearMissed);
          const hasMenu = !isLocked && (kind === 'unlogged' || canClearMissed);

          return (
            <div key={habit.id} className="space-y-2">
              <div className="relative">
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    if (isLocked) {
                      soundFX.playWarning();
                      return;
                    }
                    const becomingDone = !isDone;
                    onToggleDone(habit, selectedDate);
                    if (becomingDone) {
                      soundFX.playCheck();
                      haptics.lightTap();
                    } else {
                      haptics.uncheckTap();
                    }
                  }}
                  className={`entity-card-habit w-full min-h-11 p-3 sm:p-4 text-start flex items-center justify-between gap-3 group focus-ring-tactical ${
                    isDone
                      ? 'is-checked-standard text-role-primary'
                      : 'text-role-secondary'
                  } ${isLocked ? 'is-locked' : ''} ${hasMenu ? 'pe-14' : ''}`}
                  aria-pressed={isDone}
                >
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 sm:w-10 sm:h-10 shrink-0 radius-control flex items-center justify-center transition-colors border-standard ${
                        isDone ? 'surface-z2 text-role-primary' : 'surface-z2 text-role-secondary'
                      }`}
                    >
                      <Target className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-bold text-sm text-role-primary truncate">
                        {habit.title}
                      </div>
                      <div className="flex flex-wrap gap-1" data-testid="goal-today-chips">
                        {habitGoals.map((g) => (
                          <span
                            key={g.id}
                            className="text-xs text-role-secondary surface-z2 border-standard radius-control-sm px-2 py-0.5 whitespace-nowrap cursor-default select-none pointer-events-none"
                          >
                            {g.title}
                          </span>
                        ))}
                      </div>
                      {habit.doneDefinition ? (
                        <p className="text-xs text-role-secondary leading-relaxed text-start">
                          {habit.doneDefinition}
                        </p>
                      ) : null}
                      {isMissed ? (
                        <p className="text-xs text-role-muted">
                          <span className="surface-z3 text-role-secondary radius-control-sm px-2 py-0.5 font-semibold">وضعیت: نشد</span>
                        </p>
                      ) : kind === 'unlogged' ? (
                        <p className="text-xs text-role-muted">هنوز ثبت نشده</p>
                      ) : null}
                    </div>
                  </div>

                  <div
                    className={`entity-stamp-target w-6 h-6 sm:w-7 sm:h-7 ${
                      isDone ? 'is-checked-standard' : 'text-transparent group-hover:border-hover'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2.5} />
                  </div>
                </button>

                {hasMenu ? (
                  <div className="absolute inset-y-0 end-1 flex items-center" data-testid="goal-today-menu">
                    <OverflowMenu
                      label="منوی عادت هدف"
                      items={[
                        {
                          id: isMissed ? 'clear-missed' : 'mark-missed',
                          label: isMissed ? 'ثبت‌نشده' : 'نشد',
                          ariaLabel: isMissed ? 'برگرداندن به ثبت‌نشده' : 'ثبت «نشد» برای این روز',
                          testId: isMissed ? 'goal-today-clear-missed' : 'goal-today-mark-missed',
                          onSelect: () => {
                            if (isMissed) onClearMissed?.(habit, selectedDate);
                            else onMarkMissed(habit, selectedDate);
                            haptics.uncheckTap();
                          },
                        },
                      ]}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
