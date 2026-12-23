import React, { useMemo, useRef, useState } from 'react';
import { Archive, ArchiveRestore, CalendarDays, CornerUpLeft, GitBranch, History, Home, Pencil, Plus, Repeat, Unlink } from 'lucide-react';
import { GoalsTodayBlock } from './GoalsTodayBlock';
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
import { stepMoveOf } from './missionGoal';
import { WeekdayPicker } from './WeekdayPicker';
import { HardDayEdit, HardDayField, hardDayIssue } from './HardDayField';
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

import { Button, TextArea, TextField, Card, DialogActions, DialogBody, DialogHeader, List, ListRow, PageHeader, RowButton, SectionHeader } from '../../design-system';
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
  /** «بردن زیر هدف دیگر»; the caller leaves this page and shows the Undo. */
  onMoveStep?: (habit: GoalHabit, target: Goal) => void;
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
  /** Today's tick from the goal page (PRD 3.2); the same handlers as the Battlefield block. */
  onToggleHabitDone?: (habit: GoalHabit, date: string) => void;
  onMarkHabitMissed?: (habit: GoalHabit, date: string) => void;
  onClearHabitMissed?: (habit: GoalHabit, date: string) => void;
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
  onMoveStep,
  onAddHabit,
  onUpdateHabit,
  onGoalEndDecide,
  goalEndSnoozes = {},
  onSnoozeGoalEnd,
  onToggleHabitDone,
  onMarkHabitMissed,
  onClearHabitMissed,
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
  const [showMove, setShowMove] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDone, setCustomDone] = useState('');
  const [customMinimum, setCustomMinimum] = useState('');
  const [customIntention, setCustomIntention] =
    useState<ImplementationIntentionSlots>(EMPTY_INTENTION);
  const [customDays, setCustomDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

  const goalsForLinks = useMemo(
    () => (allGoals.some((g) => g.id === goal.id) ? allGoals : [...allGoals, goal]),
    [allGoals, goal]
  );
  const ctx = useMemo(
    () => goalLinkContext(habits, checkins, goalLinks),
    [habits, checkins, goalLinks]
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
  const move = useMemo(
    () => (onMoveStep ? stepMoveOf(goal, goalsForLinks, { ...ctx, habits, pillarLinks: goalLinks.pillarLinks }, today) : null),
    [onMoveStep, goal, goalsForLinks, ctx, habits, goalLinks.pillarLinks, today]
  );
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
    if (customTitle.trim().length < 2 || hardDayIssue(customMinimum)) return;
    const intention = normalizeIntentionSlots(customIntention);
    onAddHabit(goal, {
      title: customTitle.trim(),
      doneDefinition: customDone.trim() || undefined,
      minimumVersion: customMinimum.trim() || undefined,
      dimension: dimension || goal.dimension || null,
      ...intention,
      daysOfWeek: customDays,
    });
    setCustomTitle('');
    setCustomDone('');
    setCustomMinimum('');
    setCustomIntention(EMPTY_INTENTION);
    setShowAddHabit(false);
  };

  return (
    <div className="ds-page-stack w-full" dir="rtl" id="goal-detail-view">
      <PageHeader
        title={goal.title}
        back={{ label: 'بازگشت به فهرست اهداف', onBack, id: 'goal-detail-back' }}
        subtitle={
          <>
            {goalStatusLabelFa(goal.status)}، {formatPersianDate(goal.startDate, { short: true })} تا{' '}
            {formatPersianDate(goal.endDate, { short: true })}
            {dimensionLabelFa(goal.dimension) ? `، ${dimensionLabelFa(goal.dimension)}` : ''}
            {parent ? `، زیر «${parent.title}»` : ''}
          </>
        }
        actions={
          <>
            <Button variant="icon" id="goal-detail-edit" onClick={() => setEditing(true)} aria-label="ویرایش هدف" title="ویرایش هدف">
              <Pencil aria-hidden="true" />
            </Button>
            {goal.status !== 'archived' ? (
              <Button variant="icon" id="goal-detail-archive" onClick={() => onArchiveGoal(goal)} aria-label="بایگانی هدف" title="بایگانی هدف">
                <Archive aria-hidden="true" />
              </Button>
            ) : onRestoreGoal ? (
              <Button variant="secondary" id="goal-detail-restore" onClick={() => onRestoreGoal(goal)}>
                <ArchiveRestore aria-hidden="true" />
                بازگرداندن
              </Button>
            ) : null}
          </>
        }
      />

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

      {/* ADR-039 §1 detail page: a short summary of this goal's own state, not a hero. */}
      <Card id="goal-detail-summary" className="space-y-3">
        {goal.meaning ? (
          <p className="text-sm text-role-secondary leading-relaxed text-start [unicode-bidi:plaintext]">{goal.meaning}</p>
        ) : null}
        <GoalProgressLine progress={goalProgress(goal, summary, today)} />
        <p className="text-xs text-role-muted leading-relaxed">
          انجام {toPersianDigits(summary.done)}، نشد {toPersianDigits(summary.missed)}، ثبت‌نشده{' '}
          {toPersianDigits(summary.unlogged)} از {toPersianDigits(summary.expected)}
        </p>
      </Card>

      {goalIsOpen && onToggleHabitDone && onMarkHabitMissed ? (
        // PRD 3.2: today's steps of this goal, ticked here with the same block and the same
        // optimistic path as the Battlefield (one form, one write path; no mission pick here).
        <GoalsTodayBlock
          idPrefix="goal-detail-today"
          title="امروز"
          hideWhenEmpty
          goals={[goal]}
          habits={goalHabits}
          checkins={checkins}
          links={ctx.links}
          selectedDate={today}
          today={today}
          onToggleDone={onToggleHabitDone}
          onMarkMissed={onMarkHabitMissed}
          onClearMissed={onClearHabitMissed}
        />
      ) : null}

      <section aria-labelledby="goal-detail-habits-title">
        <SectionHeader
          id="goal-detail-habits-title"
          icon={<Repeat aria-hidden="true" />}
          title="عادت‌ها"
          trailing={
            <Button variant="ghost" id="goal-detail-add-habit" onClick={() => setShowAddHabit(true)}>
              <Plus aria-hidden="true" />
              افزودن عادت
            </Button>
          }
        />
        <Card>
        <List>
          {goalHabits.length === 0 && goalPillars.length === 0 ? (
            <li className="text-sm text-role-secondary leading-relaxed">
              {tracks.length > 0
                ? 'این هدف دیگر گامی ندارد؛ ثبت‌های قبلی‌اش در شمارش بالا مانده است.'
                : 'هنوز عادتی برای این هدف نیست.'}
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
                <ListRow key={h.id} className="ds-row-item ds-row-static ds-row-block">
                  <span className="ds-row-item__title">{h.title}</span>
                  {checkinCounts.expected > 0 ? (
                    <p
                      className="ds-row-item__meta"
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
                  {h.minimumVersion ? (
                    <p className="text-xs text-role-secondary leading-relaxed text-start [unicode-bidi:plaintext]">
                      روز سخت: {h.minimumVersion}
                    </p>
                  ) : null}
                  {intentionLine ? (
                    <p className="text-xs text-role-secondary leading-relaxed text-start">
                      {intentionLine}
                    </p>
                  ) : null}
                  <p className="ds-row-item__meta" id={`goal-habit-days-${h.id}`}>
                    {!h.daysOfWeek?.length || h.daysOfWeek.length === 7
                      ? 'هر روز'
                      : h.daysOfWeek.map((d) => PERSIAN_WEEKDAY_SHORT[d]).join('، ')}
                  </p>
                  {otherGoals.length > 0 ? (
                    <p className="text-xs text-role-muted leading-relaxed text-start">
                      اهداف دیگر: {otherGoals.map((g) => g.title).join('، ')}
                    </p>
                  ) : null}
                  {goalIsOpen ? (
                    <HardDayEdit habit={h} onSave={(minimumVersion) => onUpdateHabit(h, { minimumVersion })} />
                  ) : null}
                  {otherGoals.length > 0 ? (
                    // Shared habit: detaching keeps it (and its history) for the other goals.
                    <Button variant="ghost"
                      type="button"
                      onClick={() => detachHabit(h)}
                    >
                      <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                      جدا کردن از این هدف
                    </Button>
                  ) : (
                    <Button variant="ghost"
                      type="button"
                      onClick={() => archiveHabit(h)}
                    >
                      بایگانی عادت
                    </Button>
                  )}
                  {move?.habit.id === h.id ? (
                    <Button variant="ghost" type="button" id="goal-detail-move-step" onClick={() => setShowMove(true)}>
                      <CornerUpLeft aria-hidden="true" />
                      بردن زیر هدف دیگر
                    </Button>
                  ) : null}
                </ListRow>
              );
            })
          )}
          {goalPillars.map((k) => (
            <ListRow key={`pillar-${k}`} className="ds-row-item ds-row-static ds-row-block">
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
                >
                  <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                  جدا کردن از این هدف
                </Button>
              ) : null}
            </ListRow>
          ))}
        </List>
        </Card>
      </section>

      <section aria-labelledby="goal-detail-calendar-title">
        <SectionHeader id="goal-detail-calendar-title" icon={<CalendarDays aria-hidden="true" />} title="تقویم وضعیت روزها" />
        <Card>
          <GoalDayKindCalendar goal={goal} tracks={tracks} today={today} />
        </Card>
      </section>

      {children.length > 0 ? (
        <section aria-labelledby="goal-detail-children-title">
          <SectionHeader id="goal-detail-children-title" icon={<GitBranch aria-hidden="true" />} title="زیرهدف‌ها" trailing={<span>{toPersianDigits(children.length)}</span>} />
          <Card>
            <List>
              {children.map((c) => (
                <ListRow key={c.id} className="ds-row-item ds-row-static">
                  <span className="ds-row-item__text">
                    <span className="ds-row-item__title">{c.title}</span>
                    <span className="ds-row-item__meta">{goalStatusLabelFa(c.status)}</span>
                  </span>
                </ListRow>
              ))}
            </List>
          </Card>
        </section>
      ) : null}

      <section aria-labelledby="goal-detail-reviews-title">
        <SectionHeader id="goal-detail-reviews-title" icon={<History aria-hidden="true" />} title="تاریخچهٔ مرور" />
        <Card>
          {goalReviews.length === 0 ? (
            <p className="text-sm text-role-secondary leading-relaxed">هنوز مرور پایان هدفی ثبت نشده.</p>
          ) : (
            <List>
              {goalReviews.map((r) => (
                <ListRow key={r.id} className="ds-row-item ds-row-static">
                  <span className="ds-row-item__text">
                    <span className="ds-row-item__title">تصمیم: {goalEndDecisionLabelFa(r.decision)}</span>
                    {r.createdAt ? (
                      <span className="ds-row-item__meta">{formatPersianDate(r.createdAt.slice(0, 10), { short: true })}</span>
                    ) : null}
                  </span>
                </ListRow>
              ))}
            </List>
          )}
        </Card>
      </section>

      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        size="md"
        titleId="edit-goal-title"
        descriptionId="edit-goal-desc"
      >
        <form
          className="flex flex-col min-h-0 flex-1"
          dir="rtl"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim().length >= 2) saveEdit();
          }}
        >
          <DialogHeader
            titleId="edit-goal-title"
            icon={<Pencil />}
            title="ویرایش هدف"
            descriptionId="edit-goal-desc"
            description={`عنوان و ${GOAL_WHY_LABEL_FA} را به‌روز کن.`}
          />
          <DialogBody>
            <div className="space-y-2">
              <label htmlFor="edit-goal-title-input" className="text-xs font-bold text-role-secondary block">
                عنوان هدف
              </label>
              <TextField
                id="edit-goal-title-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                aria-describedby={title.trim().length < 2 ? 'edit-goal-title-hint' : undefined}
              />
              {title.trim().length < 2 ? (
                <p id="edit-goal-title-hint" className="text-xs text-role-muted text-start leading-relaxed">
                  عنوان خالی ذخیره نمی‌شود.
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <label htmlFor="edit-goal-why-input" className="text-xs font-bold text-role-secondary block">
                {GOAL_WHY_LABEL_FA}
              </label>
              <TextArea
                id="edit-goal-why-input"
                value={meaning}
                onChange={(e) => setMeaning(e.target.value)}
                rows={2}
              />
            </div>
            <DimensionChips value={dimension} onChange={setDimension} />
          </DialogBody>
          <DialogActions>
            <Button variant="primary" type="submit" disabled={title.trim().length < 2}>
              ذخیره
            </Button>
            <Button variant="ghost" type="button" onClick={() => setEditing(false)}>
              انصراف
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog
        open={showMove && move !== null}
        onClose={() => setShowMove(false)}
        size="sm"
        titleId="move-step-title"
        descriptionId="move-step-desc"
      >
        <div className="flex flex-col min-h-0 flex-1" dir="rtl">
          <DialogHeader
            titleId="move-step-title"
            icon={<CornerUpLeft />}
            title="بردن زیر هدف دیگر"
            descriptionId="move-step-desc"
            description={`«${move?.habit.title ?? ''}» از امروز در هدفی که انتخاب می‌کنی شمرده می‌شود. روزهای قبل همین‌جا می‌مانند و این هدف بایگانی می‌شود.`}
          />
          <DialogBody>
            <List id="move-step-targets">
              {move?.targets.map((g) => (
                <ListRow key={g.id}>
                  <RowButton
                    layout="item"
                    onClick={() => {
                      setShowMove(false);
                      onMoveStep?.(move.habit, g);
                    }}
                  >
                    <span className="ds-row-item__text">
                      <span className="ds-row-item__title">{g.title}</span>
                      <span className="ds-row-item__meta">تا {formatPersianDate(g.endDate, { short: true })}</span>
                    </span>
                  </RowButton>
                </ListRow>
              ))}
            </List>
          </DialogBody>
          <DialogActions>
            <Button variant="ghost" type="button" onClick={() => setShowMove(false)}>
              انصراف
            </Button>
          </DialogActions>
        </div>
      </Dialog>

      <Dialog
        open={showAddHabit}
        onClose={() => setShowAddHabit(false)}
        size="lg"
        titleId="add-goal-habit-title"
        descriptionId="add-goal-habit-desc"
      >
        <div className="flex flex-col min-h-0 flex-1" dir="rtl">
          <DialogHeader
            titleId="add-goal-habit-title"
            icon={<Plus />}
            title="افزودن عادت به هدف"
            descriptionId="add-goal-habit-desc"
            description="یکی از عادت‌های فعلی‌ات را وصل کن، یا از بانک یا به‌صورت سفارشی بساز."
          />
          <DialogBody>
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
          <Card nested className="space-y-3">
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
            <HardDayField id="goal-detail-hard-day" value={customMinimum} onChange={setCustomMinimum} />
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
            >
              افزودن سفارشی
            </Button>
          </Card>
          </DialogBody>
          <DialogActions>
            <Button variant="ghost" type="button" onClick={() => setShowAddHabit(false)}>
              بستن
            </Button>
          </DialogActions>
        </div>
      </Dialog>
      <UndoNotice notice={undo.notice} onDone={undo.clear} />
    </div>
  );
};
