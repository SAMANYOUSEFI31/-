import React, { useMemo, useRef, useState } from 'react';
import { Archive, ArchiveRestore, ArrowRight, Home, Pencil, Target, Unlink } from 'lucide-react';
import type { Goal, GoalCheckin, GoalHabit, HabitKey, Review } from '../../../shared/types';
import { buildGoalTracks, goalProgress, summarizeGoalTracks } from '../../../shared/engine/goalsEngine';
import type { GoalEndSnoozes } from '../battlefield/dueQueue';
import { GoalEndReviewSlot } from './GoalEndReviewSlot';
import type { GoalEndDecision } from './GoalEndReviewCard';
import { GoalProgressLine } from './GoalProgressLine';
import { FOUNDATION_HABITS } from '../../../shared/engine/bushidoCalculations';
import {
  EMPTY_GOAL_LINKS,
  activeGoalsOfHabit,
  attachedHabitsOfGoal,
  attachedPillarsOfGoal,
  goalLinkContext,
  type GoalLinksModel,
} from './goalLinksModel';
import { ExistingHabitsPicker } from './ExistingHabitsPicker';
import { UndoNotice, useUndoNotice } from './UndoNotice';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { goalEndDecisionLabelFa } from '../../../shared/config/reviewStrategicTurnCopy';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../shared/utils/logicalDayLock';
import { Dialog } from '../../shared/components/overlay/Dialog';
import {
  HABIT_BANK_VERSION,
  type HabitBankItem,
  type HabitDimensionId,
} from '../../../shared/data/habitBank';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';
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

import { Button, TextArea, TextField } from '../../design-system';
export interface GoalDetailViewProps {
  goal: Goal;
  parent?: Goal | null;
  children: Goal[];
  habits: GoalHabit[];
  checkins: GoalCheckin[];
  reviews: Review[];
  /** All goals (for «اهداف دیگر» of a shared habit). */
  allGoals?: Goal[];
  /** M2 links (ADR-024). */
  goalLinks?: GoalLinksModel;
  featureFlags?: FeatureFlags | null;
  nightOwlCutoffHour?: number;
  onBack: () => void;
  onSaveGoal: (goal: Goal, patch: Partial<Goal>) => void;
  onArchiveGoal: (goal: Goal) => void;
  /** Archived goals: back to the list (owner authority, docs/reference/09 D12). */
  onRestoreGoal?: (goal: Goal) => void;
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
  /** Present when this goal's end review is the Goals tab's job. */
  onGoalEndDecide?: (goal: Goal, decision: GoalEndDecision, note?: string) => void;
  goalEndSnoozes?: GoalEndSnoozes;
  onSnoozeGoalEnd?: (goalId: string) => void;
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
  allGoals = [],
  goalLinks = EMPTY_GOAL_LINKS,
  featureFlags = null,
  nightOwlCutoffHour = 4,
  onBack,
  onSaveGoal,
  onArchiveGoal,
  onRestoreGoal,
  onAddHabit,
  onUpdateHabit,
  onGoalEndDecide,
  goalEndSnoozes = {},
  onSnoozeGoalEnd,
}) => {
  const today = openLogicalTodayDate(nightOwlCutoffHour);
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

  const goalsForLinks = useMemo(
    () => (allGoals.some((g) => g.id === goal.id) ? allGoals : [...allGoals, goal]),
    [allGoals, goal]
  );
  const ctx = useMemo(
    () => goalLinkContext(habits, checkins, goalLinks, goalsForLinks),
    [habits, checkins, goalLinks, goalsForLinks]
  );
  const goalHabits = useMemo(
    () => attachedHabitsOfGoal(goal.id, habits, ctx.links),
    [goal.id, habits, ctx.links]
  );
  const goalPillars = useMemo(
    () => attachedPillarsOfGoal(goal.id, goalLinks.pillarLinks),
    [goal.id, goalLinks.pillarLinks]
  );
  const tracks = useMemo(() => buildGoalTracks(goal, ctx, today), [goal, ctx, today]);
  const summary = useMemo(() => summarizeGoalTracks(goal, tracks, today), [goal, tracks, today]);
  const goalIsOpen = (goal.status || 'active') === 'active';
  const undo = useUndoNotice();

  const linkCandidates = useMemo(
    () => habits.filter((h) => !h.archivedAt && !goalHabits.some((x) => x.id === h.id)),
    [habits, goalHabits]
  );
  const pillarCandidates = useMemo(
    () => FOUNDATION_HABITS.map((p) => p.key).filter((k) => !goalPillars.includes(k)),
    [goalPillars]
  );

  const linkExisting = (habit: GoalHabit) => {
    goalLinks.onLinkHabit(goal, habit.id);
    setShowAddHabit(false);
    undo.show(`«${habit.title}» به این هدف وصل شد.`, () => goalLinks.onUnlinkHabit(goal, habit.id));
  };
  const detachHabit = (habit: GoalHabit) => {
    goalLinks.onUnlinkHabit(goal, habit.id);
    undo.show(`«${habit.title}» از این هدف جدا شد؛ با اهداف دیگرش می‌ماند.`, () =>
      goalLinks.onLinkHabit(goal, habit.id)
    );
  };
  // Reversible = immediate + Undo (docs/reference/09 D6). Undo uses the latest copy (revision).
  const habitsRef = useRef(habits);
  habitsRef.current = habits;
  const archiveHabit = (habit: GoalHabit) => {
    onUpdateHabit(habit, { archivedAt: new Date().toISOString() });
    undo.show(`«${habit.title}» بایگانی شد.`, () => {
      const latest = habitsRef.current.find((x) => x.id === habit.id) || habit;
      onUpdateHabit(latest, { archivedAt: null });
    });
  };
  const pillarTitle = (k: HabitKey) => FOUNDATION_HABITS.find((p) => p.key === k)?.titleFa || k;
  const linkPillar = (k: HabitKey) => {
    goalLinks.onLinkPillar(goal, k);
    setShowAddHabit(false);
    undo.show(`«${pillarTitle(k)}» از خانه به این هدف وصل شد.`, () => goalLinks.onUnlinkPillar(goal, k));
  };
  const detachPillar = (k: HabitKey) => {
    goalLinks.onUnlinkPillar(goal, k);
    undo.show(`«${pillarTitle(k)}» از این هدف جدا شد.`, () => goalLinks.onLinkPillar(goal, k));
  };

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
    <div className="space-y-4 w-full" dir="rtl" id="goal-detail-view">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost"
          type="button"
          onClick={onBack}
          className="min-h-11 px-3 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap focus-ring-tactical"
        >
          <ArrowRight className="w-4 h-4" />
          بازگشت به فهرست
        </Button>
        <div className="flex flex-wrap gap-2">
          {goal.status !== 'archived' ? (
            <Button variant="ghost"
              type="button"
              onClick={() => onArchiveGoal(goal)}
              className="min-h-11 px-3 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap focus-ring-tactical"
            >
              <Archive className="w-3.5 h-3.5" />
              بایگانی هدف
            </Button>
          ) : onRestoreGoal ? (
            <Button variant="ghost"
              type="button"
              onClick={() => onRestoreGoal(goal)}
              className="min-h-11 px-3 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap focus-ring-tactical"
            >
              <ArchiveRestore className="w-3.5 h-3.5" />
              بازگرداندن
            </Button>
          ) : null}
          <Button variant="secondary"
            type="button"
            onClick={() => setEditing(true)}
            className="min-h-11 px-3 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap focus-ring-tactical"
          >
            <Pencil className="w-3.5 h-3.5" />
            ویرایش هدف
          </Button>
        </div>
      </div>

      {onSnoozeGoalEnd ? (
        <GoalEndReviewSlot
          goal={goal}
          goals={goalsForLinks}
          reviews={reviews}
          ctx={ctx}
          today={today}
          snoozes={goalEndSnoozes}
          nowMs={Date.now()}
          onDecide={onGoalEndDecide}
          onSnooze={onSnoozeGoalEnd}
          regionId="goals-detail-end-review"
        />
      ) : null}

      <div className="surface-z1 border-standard radius-overlay p-4 sm:p-5 shadow-raised space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 radius-container surface-z2 border-standard flex items-center justify-center shrink-0">
            <Target className="w-6 h-6 text-role-primary" />
          </div>
          <div className="min-w-0 space-y-1">
            <h1 className="text-lg font-bold text-role-primary">{goal.title}</h1>
            {goal.meaning ? (
              <p className="text-xs text-role-secondary leading-relaxed text-start">{goal.meaning}</p>
            ) : null}
            <div className="flex flex-wrap gap-2 text-xs text-role-muted">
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

        <div className="surface-z2 radius-control p-3 space-y-2">
          <GoalProgressLine progress={goalProgress(goal, summary, today)} />
          <p className="text-xs text-role-muted leading-relaxed">
            انجام {toPersianDigits(summary.done)}، نشد {toPersianDigits(summary.missed)}، ثبت‌نشده{' '}
            {toPersianDigits(summary.unlogged)} از {toPersianDigits(summary.expected)}
          </p>
        </div>
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-bold text-role-primary inline-flex items-center gap-2 leading-none">
            <span className="w-10 h-10 radius-control surface-z2 border-standard inline-flex items-center justify-center">
              <Target className="w-5 h-5 text-role-secondary" />
            </span>
            عادت‌ها
          </h2>
          <Button variant="secondary"
            type="button"
            onClick={() => setShowAddHabit(true)}
            className="min-h-11 px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
          >
            افزودن عادت
          </Button>
        </div>
        <ul className="space-y-2">
          {goalHabits.length === 0 && goalPillars.length === 0 ? (
            <li className="surface-z1 border-standard radius-container p-3 text-xs text-role-secondary leading-relaxed">
              هنوز عادتی برای این هدف نیست.
            </li>
          ) : (
            goalHabits.map((h) => {
              const intentionLine = formatImplementationIntention(h);
              const otherGoals = activeGoalsOfHabit(h.id, ctx.links, goalsForLinks).filter(
                (g) => g.id !== goal.id
              );
              const checkinCounts = summarizeGoalTracks(
                goal,
                tracks.filter((t) => t.key === `habit:${h.id}`),
                today
              );
              return (
                <li key={h.id} className="surface-z1 border-standard radius-container p-3 space-y-2">
                  <div className="font-bold text-sm text-role-primary">{h.title}</div>
                  {checkinCounts.expected > 0 ? (
                    <p
                      className="text-xs text-role-secondary leading-relaxed text-start"
                      id={`goal-habit-checkins-${h.id}`}
                    >
                      چک‌این: انجام {toPersianDigits(checkinCounts.done)}، نشد{' '}
                      {toPersianDigits(checkinCounts.missed)}، ثبت‌نشده{' '}
                      {toPersianDigits(checkinCounts.unlogged)}
                    </p>
                  ) : null}
                  {h.doneDefinition ? (
                    <p className="text-xs text-role-secondary leading-relaxed">{h.doneDefinition}</p>
                  ) : null}
                  {intentionLine ? (
                    <p className="text-xs text-role-secondary leading-relaxed text-start">
                      {intentionLine}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-1">
                    {(h.daysOfWeek?.length ? h.daysOfWeek : [0, 1, 2, 3, 4, 5, 6]).map((d) => (
                      <span
                        key={d}
                        className="w-7 h-7 radius-control-sm surface-z2 border-standard text-xs font-bold inline-flex items-center justify-center cursor-default select-none pointer-events-none"
                      >
                        {PERSIAN_WEEKDAY_SHORT[d]}
                      </span>
                    ))}
                  </div>
                  {otherGoals.length > 0 ? (
                    <p className="text-xs text-role-muted leading-relaxed text-start">
                      اهداف دیگر: {otherGoals.map((g) => g.title).join('، ')}
                    </p>
                  ) : null}
                  {otherGoals.length > 0 ? (
                    // Shared habit: detaching keeps it (and its history) for the other goals.
                    <Button variant="ghost"
                      type="button"
                      onClick={() => detachHabit(h)}
                      className="min-h-11 px-2 text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 focus-ring-tactical"
                    >
                      <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                      جدا کردن از این هدف
                    </Button>
                  ) : (
                    <Button variant="ghost"
                      type="button"
                      onClick={() => archiveHabit(h)}
                      className="min-h-11 px-2 text-xs font-bold whitespace-nowrap focus-ring-tactical"
                    >
                      بایگانی عادت
                    </Button>
                  )}
                </li>
              );
            })
          )}
          {goalPillars.map((k) => (
            <li key={`pillar-${k}`} className="surface-z1 border-standard radius-container p-3 space-y-2">
              <div className="inline-flex items-center gap-2 font-bold text-sm text-role-primary leading-none">
                <Home className="w-4 h-4 text-role-secondary shrink-0" aria-hidden="true" />
                {pillarTitle(k)}
              </div>
              <p className="text-xs text-role-secondary leading-relaxed text-start">
                پایهٔ خانه: پیشرفت از تیک خانه خوانده می‌شود؛ امتیاز خانه تغییری نمی‌کند.
              </p>
              {goalIsOpen ? (
                <Button variant="ghost"
                  type="button"
                  onClick={() => detachPillar(k)}
                  className="min-h-11 px-2 text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 focus-ring-tactical"
                >
                  <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                  جدا کردن از این هدف
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-bold text-role-primary px-1">تقویم وضعیت روزها</h2>
        <div className="surface-z1 border-standard radius-container p-4">
          <GoalDayKindCalendar goal={goal} tracks={tracks} today={today} />
        </div>
      </section>

      {children.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-role-primary px-1">فرزندان</h2>
          <ul className="space-y-2">
            {children.map((c) => (
              <li key={c.id} className="surface-z1 border-standard radius-container p-3 text-xs text-role-primary">
                {c.title}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-bold text-role-primary px-1">تاریخچهٔ مرور</h2>
        <ul className="space-y-2">
          {goalReviews.length === 0 ? (
            <li className="surface-z1 border-standard radius-container p-3 text-xs text-role-secondary leading-relaxed">
              هنوز مرور پایان هدفی ثبت نشده.
            </li>
          ) : (
            goalReviews.map((r) => (
              <li key={r.id} className="surface-z1 border-standard radius-container p-3 text-xs text-role-secondary">
                تصمیم: {goalEndDecisionLabelFa(r.decision)}
                {r.createdAt ? `، ${formatPersianDate(r.createdAt.slice(0, 10), { short: true })}` : ''}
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
          <h3 id="edit-goal-title" className="text-sm font-bold text-role-primary">
            ویرایش هدف
          </h3>
          <p id="edit-goal-desc" className="text-xs text-role-secondary leading-relaxed text-start">
            عنوان و {GOAL_WHY_LABEL_FA} را به‌روز کن.
          </p>
          <label htmlFor="edit-goal-title-input" className="text-xs font-bold text-role-secondary block">
            عنوان هدف
          </label>
          <TextField
            id="edit-goal-title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            
          />
          <label htmlFor="edit-goal-why-input" className="text-xs font-bold text-role-secondary block">
            {GOAL_WHY_LABEL_FA}
          </label>
          <TextArea
            id="edit-goal-why-input"
            value={meaning}
            onChange={(e) => setMeaning(e.target.value)}
            rows={2}
            
          />
          <DimensionChips value={dimension} onChange={setDimension} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost"
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-11 px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
            >
              انصراف
            </Button>
            <Button variant="secondary"
              type="button"
              onClick={saveEdit}
              disabled={title.trim().length < 2}
              className="min-h-11 px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical disabled:opacity-60"
            >
              ذخیره تغییرات
            </Button>
            {title.trim().length < 2 ? (
              <p className="w-full text-xs text-role-muted text-start leading-relaxed">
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
          <h3 id="add-goal-habit-title" className="text-sm font-bold text-role-primary">
            افزودن عادت به هدف
          </h3>
          <p id="add-goal-habit-desc" className="text-xs text-role-secondary leading-relaxed">
            یکی از عادت‌های فعلی‌ات را وصل کن، یا از بانک یا به‌صورت سفارشی بساز.
          </p>
          <ExistingHabitsPicker
            habits={linkCandidates}
            pillarKeys={pillarCandidates}
            goals={goalsForLinks}
            links={ctx.links}
            onToggleHabit={(id) => {
              const h = linkCandidates.find((x) => x.id === id);
              if (h) linkExisting(h);
            }}
            onTogglePillar={linkPillar}
            idPrefix="goal-detail"
          />
          {bankOn ? (
            <HabitBankPicker
              context="goal_habit"
              dimensionFilter={(goal.dimension as HabitDimensionId) || ''}
              onPick={pickBank}
            />
          ) : null}
          <div className="space-y-3 surface-z2 border-standard radius-container p-3">
            <TextField
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="عنوان سفارشی"
              
            />
            <TextField
              value={customDone}
              onChange={(e) => setCustomDone(e.target.value)}
              placeholder="تعریف انجام‌شدن (اختیاری)"
              
            />
            <ImplementationIntentionFields
              value={customIntention}
              onChange={setCustomIntention}
              idPrefix="goal-detail-custom-intention"
              compact
            />
            <WeekdayPicker value={customDays} onChange={setCustomDays} />
            <Button variant="secondary"
              type="button"
              onClick={addCustom}
              className="min-h-11 px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
            >
              افزودن سفارشی
            </Button>
          </div>
        </div>
      </Dialog>
      <UndoNotice notice={undo.notice} onDone={undo.clear} />
    </div>
  );
};
