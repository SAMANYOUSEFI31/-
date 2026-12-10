import React, { useMemo, useState } from 'react';
import { Archive, ArrowRight, Pencil, Target } from 'lucide-react';
import type { Goal, GoalCheckin, GoalHabit, Review } from '../../types';
import { goalSummary } from '../../engine/goalsEngine';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { formatPersianDate, getLogicalTodayDate } from '../../shared/utils/dateUtils';
import { Dialog } from '../../shared/components/overlay/Dialog';
import {
  HABIT_BANK_VERSION,
  type HabitBankItem,
  type HabitDimensionId,
} from '../../data/habitBank';
import { isFeatureEnabled, type FeatureFlags } from '../../config/featureFlags';
import { DimensionChips } from './DimensionChips';
import { GoalDayKindCalendar } from './GoalDayKindCalendar';
import { HabitBankPicker } from './HabitBankPicker';
import { WeekdayPicker } from './WeekdayPicker';
import { ImplementationIntentionFields } from './ImplementationIntentionFields';
import {
  formatImplementationIntention,
  normalizeIntentionSlots,
  type ImplementationIntentionSlots,
} from './implementationIntention';
import {
  GOAL_WHY_LABEL_FA,
  dimensionLabelFa,
  goalStatusLabelFa,
  PERSIAN_WEEKDAY_SHORT,
} from './goalsLabels';

export interface GoalDetailViewProps {
  goal: Goal;
  parent?: Goal | null;
  children: Goal[];
  habits: GoalHabit[];
  checkins: GoalCheckin[];
  reviews: Review[];
  featureFlags?: FeatureFlags | null;
  nightOwlCutoffHour?: number;
  onBack: () => void;
  onSaveGoal: (goal: Goal, patch: Partial<Goal>) => void;
  onArchiveGoal: (goal: Goal) => void;
  onAddHabit: (
    goal: Goal,
    input: {
      title: string;
      doneDefinition?: string;
      minimumVersion?: string;
      bankItemId?: string | null;
      bankVersion?: number | null;
      dimension?: string | null;
      intentionCue?: string | null;
      intentionAction?: string | null;
      intentionObstacle?: string | null;
      intentionFallback?: string | null;
      daysOfWeek: number[];
    }
  ) => void;
  onUpdateHabit: (habit: GoalHabit, patch: Partial<GoalHabit>) => void;
}

const EMPTY_INTENTION: ImplementationIntentionSlots = {
  intentionCue: '',
  intentionAction: '',
  intentionObstacle: '',
  intentionFallback: '',
};

export const GoalDetailView: React.FC<GoalDetailViewProps> = ({
  goal,
  parent,
  children,
  habits,
  checkins,
  reviews,
  featureFlags = null,
  nightOwlCutoffHour = 4,
  onBack,
  onSaveGoal,
  onArchiveGoal,
  onAddHabit,
  onUpdateHabit,
}) => {
  const today = getLogicalTodayDate(nightOwlCutoffHour);
  const bankOn = isFeatureEnabled(featureFlags, 'habitBank');
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(goal.title);
  const [meaning, setMeaning] = useState(goal.meaning || '');
  const [dimension, setDimension] = useState<HabitDimensionId | ''>(
    (goal.dimension as HabitDimensionId | '') || ''
  );
  const [showAddHabit, setShowAddHabit] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDone, setCustomDone] = useState('');
  const [customIntention, setCustomIntention] =
    useState<ImplementationIntentionSlots>(EMPTY_INTENTION);
  const [customDays, setCustomDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

  const goalHabits = useMemo(
    () => habits.filter((h) => h.goalId === goal.id && !h.archivedAt),
    [habits, goal.id]
  );

  const summary = useMemo(
    () => goalSummary(goal, goalHabits, checkins, today),
    [goal, goalHabits, checkins, today]
  );

  const goalReviews = useMemo(
    () =>
      reviews
        .filter((r) => r.scope === 'goal_end' && r.goalId === goal.id)
        .slice()
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [reviews, goal.id]
  );

  const saveEdit = () => {
    onSaveGoal(goal, {
      title: title.trim() || goal.title,
      meaning: meaning.trim() || null,
      dimension: dimension || null,
    });
    setEditing(false);
  };

  const pickBank = (item: HabitBankItem) => {
    onAddHabit(goal, {
      title: item.titleFa,
      doneDefinition: item.doneFa,
      minimumVersion: item.minimumFa,
      bankItemId: item.id,
      bankVersion: HABIT_BANK_VERSION,
      dimension: item.dimension,
      intentionCue: item.intentionCue ?? null,
      intentionAction: item.intentionAction ?? null,
      intentionObstacle: item.intentionObstacle ?? null,
      intentionFallback: item.intentionFallback ?? null,
      daysOfWeek: item.daysOfWeek ? [...item.daysOfWeek] : [0, 1, 2, 3, 4, 5, 6],
    });
    setShowAddHabit(false);
  };

  const addCustom = () => {
    if (customTitle.trim().length < 2) return;
    const intention = normalizeIntentionSlots(customIntention);
    onAddHabit(goal, {
      title: customTitle.trim(),
      doneDefinition: customDone.trim() || undefined,
      dimension: dimension || goal.dimension || null,
      ...intention,
      daysOfWeek: customDays,
    });
    setCustomTitle('');
    setCustomDone('');
    setCustomIntention(EMPTY_INTENTION);
    setShowAddHabit(false);
  };

  return (
    <div className="space-y-5 sm:space-y-6 w-full layout-reading" dir="rtl" id="goal-detail-view">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="btn-contract-ghost min-h-[44px] px-3 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap focus-ring-tactical"
        >
          <ArrowRight className="w-4 h-4" />
          بازگشت به فهرست
        </button>
        <div className="flex flex-wrap gap-1.5">
          {goal.status !== 'archived' ? (
            <button
              type="button"
              onClick={() => onArchiveGoal(goal)}
              className="btn-contract-ghost min-h-[44px] px-3 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap focus-ring-tactical"
            >
              <Archive className="w-3.5 h-3.5" />
              بایگانی هدف
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="btn-contract-secondary min-h-[44px] px-3 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap focus-ring-tactical"
          >
            <Pencil className="w-3.5 h-3.5" />
            ویرایش هدف
          </button>
        </div>
      </div>

      <div className="surface-z1 border-standard radius-modal p-4 sm:p-5 shadow-subtle space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 radius-card surface-z2 border-standard flex items-center justify-center shrink-0">
            <Target className="w-6 h-6 text-zinc-200" />
          </div>
          <div className="min-w-0 space-y-1">
            <h1 className="text-base sm:text-lg font-black text-role-primary">{goal.title}</h1>
            {goal.meaning ? (
              <p className="text-xs text-zinc-300 leading-relaxed text-right">{goal.meaning}</p>
            ) : null}
            <div className="flex flex-wrap gap-2 text-micro text-role-muted">
              <span className="whitespace-nowrap">{goalStatusLabelFa(goal.status)}</span>
              <span className="whitespace-nowrap">
                {formatPersianDate(goal.startDate, { short: true })} —{' '}
                {formatPersianDate(goal.endDate, { short: true })}
              </span>
              {dimensionLabelFa(goal.dimension) ? (
                <span className="whitespace-nowrap">{dimensionLabelFa(goal.dimension)}</span>
              ) : null}
              {parent ? (
                <span className="whitespace-nowrap truncate">والد: {parent.title}</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="surface-z2 radius-component p-3 text-xs text-zinc-300 leading-relaxed">
          خلاصهٔ شمارشی: انجام {toPersianDigits(summary.done)} · نشد {toPersianDigits(summary.missed)} ·
          ثبت‌نشده {toPersianDigits(summary.unlogged)} از {toPersianDigits(summary.expected)}
        </div>
      </div>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-bold text-role-primary inline-flex items-center gap-2 leading-none">
            <span className="w-10 h-10 radius-component surface-z2 border-standard inline-flex items-center justify-center">
              <Target className="w-5 h-5 text-zinc-300" />
            </span>
            عادت‌ها
          </h2>
          <button
            type="button"
            onClick={() => setShowAddHabit(true)}
            className="btn-contract-secondary min-h-[44px] px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
          >
            افزودن عادت
          </button>
        </div>
        <ul className="space-y-2">
          {goalHabits.length === 0 ? (
            <li className="surface-z1 border-standard radius-card p-3 text-xs text-zinc-300 leading-relaxed">
              هنوز عادتی برای این هدف نیست.
            </li>
          ) : (
            goalHabits.map((h) => {
              const intentionLine = formatImplementationIntention(h);
              return (
                <li key={h.id} className="surface-z1 border-standard radius-card p-3 space-y-1.5">
                  <div className="font-bold text-xs sm:text-sm text-role-primary">{h.title}</div>
                  {h.doneDefinition ? (
                    <p className="text-micro text-zinc-300 leading-relaxed">{h.doneDefinition}</p>
                  ) : null}
                  {intentionLine ? (
                    <p className="text-micro text-zinc-300 leading-relaxed text-right">
                      {intentionLine}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-1">
                    {(h.daysOfWeek?.length ? h.daysOfWeek : [0, 1, 2, 3, 4, 5, 6]).map((d) => (
                      <span
                        key={d}
                        className="w-7 h-7 radius-control surface-z2 border-standard text-micro font-bold inline-flex items-center justify-center cursor-default select-none pointer-events-none"
                      >
                        {PERSIAN_WEEKDAY_SHORT[d]}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateHabit(h, { archivedAt: new Date().toISOString() })
                    }
                    className="btn-contract-ghost min-h-[44px] px-2 text-micro font-bold whitespace-nowrap focus-ring-tactical"
                  >
                    بایگانی عادت
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-sm font-bold text-role-primary px-1">تقویم وضعیت روزها</h2>
        <div className="surface-z1 border-standard radius-card p-3.5">
          <GoalDayKindCalendar
            goal={goal}
            habits={goalHabits}
            checkins={checkins}
            today={today}
          />
        </div>
      </section>

      {children.length > 0 ? (
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold text-role-primary px-1">فرزندان</h2>
          <ul className="space-y-2">
            {children.map((c) => (
              <li key={c.id} className="surface-z1 border-standard radius-card p-3 text-xs text-role-primary">
                {c.title}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-2.5">
        <h2 className="text-sm font-bold text-role-primary px-1">تاریخچهٔ مرور</h2>
        <ul className="space-y-2">
          {goalReviews.length === 0 ? (
            <li className="surface-z1 border-standard radius-card p-3 text-xs text-zinc-300 leading-relaxed">
              هنوز مرور پایان هدفی ثبت نشده.
            </li>
          ) : (
            goalReviews.map((r) => (
              <li key={r.id} className="surface-z1 border-standard radius-card p-3 text-xs text-zinc-300">
                تصمیم: {r.decision}
                {r.createdAt ? ` · ${toPersianDigits(r.createdAt.slice(0, 10))}` : ''}
              </li>
            ))
          )}
        </ul>
      </section>

      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        size="md"
        titleId="edit-goal-title"
        descriptionId="edit-goal-desc"
      >
        <div className="p-5 space-y-4" dir="rtl">
          <h3 id="edit-goal-title" className="text-sm font-black text-role-primary">
            ویرایش هدف
          </h3>
          <p id="edit-goal-desc" className="text-xs text-zinc-300 leading-relaxed text-right">
            عنوان و {GOAL_WHY_LABEL_FA} را به‌روز کن.
          </p>
          <label htmlFor="edit-goal-title-input" className="text-xs font-bold text-role-secondary block">
            عنوان هدف
          </label>
          <input
            id="edit-goal-title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full surface-z2 border-standard radius-component p-2.5 text-sm focus-ring-neutral"
          />
          <label htmlFor="edit-goal-why-input" className="text-xs font-bold text-role-secondary block">
            {GOAL_WHY_LABEL_FA}
          </label>
          <textarea
            id="edit-goal-why-input"
            value={meaning}
            onChange={(e) => setMeaning(e.target.value)}
            rows={2}
            className="w-full surface-z2 border-standard radius-component p-2.5 text-sm focus-ring-neutral resize-none"
          />
          <DimensionChips value={dimension} onChange={setDimension} />
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="btn-contract-ghost min-h-[44px] px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={saveEdit}
              disabled={title.trim().length < 2}
              className="btn-contract-secondary min-h-[44px] px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical disabled:opacity-60"
            >
              ذخیره تغییرات
            </button>
            {title.trim().length < 2 ? (
              <p className="w-full text-micro text-role-muted text-right leading-relaxed">
                عنوان خالی ذخیره نمی‌شود.
              </p>
            ) : null}
          </div>
        </div>
      </Dialog>

      <Dialog
        open={showAddHabit}
        onClose={() => setShowAddHabit(false)}
        size="lg"
        titleId="add-goal-habit-title"
        descriptionId="add-goal-habit-desc"
      >
        <div className="p-5 space-y-4" dir="rtl">
          <h3 id="add-goal-habit-title" className="text-sm font-black text-role-primary">
            افزودن عادت به هدف
          </h3>
          <p id="add-goal-habit-desc" className="text-xs text-zinc-300 leading-relaxed">
            از بانک یا به‌صورت سفارشی.
          </p>
          {bankOn ? (
            <HabitBankPicker
              context="goal_habit"
              dimensionFilter={(goal.dimension as HabitDimensionId) || ''}
              onPick={pickBank}
            />
          ) : null}
          <div className="space-y-3 surface-z2 border-standard radius-card p-3">
            <input
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="عنوان سفارشی"
              className="w-full surface-z1 border-standard radius-component p-2.5 text-sm focus-ring-neutral"
            />
            <input
              value={customDone}
              onChange={(e) => setCustomDone(e.target.value)}
              placeholder="تعریف انجام‌شدن (اختیاری)"
              className="w-full surface-z1 border-standard radius-component p-2.5 text-sm focus-ring-neutral"
            />
            <ImplementationIntentionFields
              value={customIntention}
              onChange={setCustomIntention}
              idPrefix="goal-detail-custom-intention"
              compact
            />
            <WeekdayPicker value={customDays} onChange={setCustomDays} />
            <button
              type="button"
              onClick={addCustom}
              className="btn-contract-secondary min-h-[44px] px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
            >
              افزودن سفارشی
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};
