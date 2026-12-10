import React, { useMemo, useState } from 'react';
import { Check, MoreHorizontal, Target } from 'lucide-react';
import type { Goal, GoalCheckin, GoalHabit } from '../../types';
import { goalHabitDayKind, isHabitScheduledOn } from '../../engine/goalsEngine';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';

export interface GoalsTodayBlockProps {
  goals: Goal[];
  habits: GoalHabit[];
  checkins: GoalCheckin[];
  selectedDate: string;
  today: string;
  isLocked?: boolean;
  onToggleDone: (habit: GoalHabit, date: string) => void;
  onMarkMissed: (habit: GoalHabit, date: string) => void;
  onOpenGoals?: () => void;
}

interface TodayItem {
  habit: GoalHabit;
  goal: Goal;
  parentTitle?: string;
  kind: ReturnType<typeof goalHabitDayKind>;
}

/**
 * Battlefield «اهداف امروز»: one-tap done / undo; «نشد» via menu.
 * Sound/haptic only on done (not undo, not missed). Past-day silent.
 */
export const GoalsTodayBlock: React.FC<GoalsTodayBlockProps> = ({
  goals,
  habits,
  checkins,
  selectedDate,
  today,
  isLocked = false,
  onToggleDone,
  onMarkMissed,
  onOpenGoals,
}) => {
  const [menuHabitId, setMenuHabitId] = useState<string | null>(null);

  const items = useMemo(() => {
    const activeGoals = goals.filter((g) => (g.status || 'active') === 'active');
    const byId = new Map(activeGoals.map((g) => [g.id, g]));
    const out: TodayItem[] = [];

    for (const habit of habits) {
      if (habit.archivedAt) continue;
      const goal = byId.get(habit.goalId);
      if (!goal) continue;
      if (selectedDate < goal.startDate || selectedDate > goal.endDate) continue;
      if (!isHabitScheduledOn(habit, selectedDate)) continue;

      const kind = goalHabitDayKind(habit, selectedDate, checkins, today, habit.id);
      if (kind === 'off' || kind === 'future') continue;

      const parent = goal.parentId ? byId.get(goal.parentId) : undefined;
      out.push({
        habit,
        goal,
        parentTitle: parent?.title,
        kind,
      });
    }

    // Group visually by goal title order
    out.sort((a, b) => a.goal.title.localeCompare(b.goal.title, 'fa'));
    return out;
  }, [goals, habits, checkins, selectedDate, today]);

  if (items.length === 0) {
    return (
      <div
        id="battlefield-goals-today"
        className="space-y-2.5 sm:space-y-3"
        dir="rtl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="font-bold text-xs sm:text-sm text-role-primary inline-flex items-center gap-2 leading-none">
            <Target className="w-4 h-4 text-zinc-300 shrink-0" aria-hidden="true" />
            <span>اهداف امروز</span>
          </h3>
          {onOpenGoals ? (
            <button
              type="button"
              onClick={onOpenGoals}
              className="btn-contract-ghost min-h-[36px] px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
            >
              مدیریت اهداف
            </button>
          ) : null}
        </div>
        <div className="surface-z1 border-standard radius-card p-3.5 text-xs text-zinc-300 leading-relaxed text-right">
          برای این روز عادتی از اهداف فعال برنامه‌ریزی نشده. از «اهداف» یک هدف بساز یا عادت اضافه کن.
        </div>
      </div>
    );
  }

  let lastGoalId = '';

  return (
    <div id="battlefield-goals-today" className="space-y-2.5 sm:space-y-3" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h3 className="font-bold text-xs sm:text-sm text-role-primary inline-flex items-center gap-2 leading-none">
          <Target className="w-4 h-4 text-zinc-300 shrink-0" aria-hidden="true" />
          <span>اهداف امروز</span>
        </h3>
        <span className="text-micro text-role-muted font-medium select-none pointer-events-none whitespace-nowrap">
          {toPersianDigits(items.length)} عادت
        </span>
      </div>

      <div className="flex flex-col gap-2.5 sm:gap-3 w-full">
        {items.map(({ habit, goal, parentTitle, kind }) => {
          const showGoalHeader = goal.id !== lastGoalId;
          lastGoalId = goal.id;
          const isDone = kind === 'done';
          const isMissed = kind === 'missed';

          return (
            <div key={habit.id} className="space-y-1.5">
              {showGoalHeader ? (
                <div className="px-1 flex flex-wrap items-center gap-2">
                  <span className="text-micro font-bold text-role-secondary whitespace-nowrap truncate max-w-[70%]">
                    {goal.title}
                  </span>
                  {parentTitle ? (
                    <span className="text-micro text-role-muted whitespace-nowrap truncate">
                      زیر {parentTitle}
                    </span>
                  ) : null}
                </div>
              ) : null}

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
                  className={`entity-card-habit w-full min-h-[44px] p-3 sm:p-3.5 text-right flex items-center justify-between gap-3 group focus-ring-tactical ${
                    isDone
                      ? 'is-checked-standard text-role-primary'
                      : isMissed
                        ? 'text-role-secondary opacity-80'
                        : 'text-role-secondary'
                  } ${isLocked ? 'is-locked' : ''}`}
                  aria-pressed={isDone}
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 sm:w-10 sm:h-10 shrink-0 radius-component flex items-center justify-center transition-colors border-standard ${
                        isDone ? 'surface-z2 text-zinc-100' : 'surface-z2 text-zinc-400'
                      }`}
                    >
                      <Target className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-bold text-xs sm:text-sm text-role-primary truncate">
                        {habit.title}
                      </div>
                      {habit.doneDefinition ? (
                        <p className="text-micro text-zinc-300 leading-relaxed text-right">
                          {habit.doneDefinition}
                        </p>
                      ) : null}
                      {isMissed ? (
                        <p className="text-micro text-role-muted">وضعیت: نشد</p>
                      ) : kind === 'unlogged' ? (
                        <p className="text-micro text-role-muted">هنوز ثبت نشده</p>
                      ) : null}
                    </div>
                  </div>

                  <div
                    className={`entity-stamp-target w-6 h-6 sm:w-7 sm:h-7 ${
                      isDone ? 'is-checked-standard' : 'text-transparent group-hover:border-hover'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                  </div>
                </button>

                {!isLocked && kind === 'unlogged' ? (
                  <div className="absolute top-2 left-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuHabitId(menuHabitId === habit.id ? null : habit.id);
                      }}
                      className="btn-contract-ghost w-8 h-8 min-w-[32px] min-h-[32px] inline-flex items-center justify-center radius-control focus-ring-tactical"
                      aria-label="منوی عادت هدف"
                      aria-expanded={menuHabitId === habit.id}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    {menuHabitId === habit.id ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuHabitId(null);
                          onMarkMissed(habit, selectedDate);
                          haptics.uncheckTap();
                        }}
                        className="btn-contract-secondary min-h-[32px] px-2.5 text-micro font-bold whitespace-nowrap focus-ring-tactical"
                      >
                        نشد
                      </button>
                    ) : null}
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
