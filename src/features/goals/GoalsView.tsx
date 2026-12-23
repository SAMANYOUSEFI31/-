import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ChevronDown, ChevronLeft, CloudOff, Flag, Layers, Plus, Target, Unlink, WifiOff } from 'lucide-react';
import { GOAL_OVERLOAD_THRESHOLD } from '../../../shared/config/limits';
import { trackProductEvent } from '../../shared/analytics';
import { InlineNotice, InlineNoticeAction } from '../../shared/components/feedback/InlineNotice';
import type { Goal, GoalCheckin, GoalHabit, Review } from '../../../shared/types';
import { goalLinkedSummary, goalProgress, goalReviewDue, rootLinkedSummary } from '../../../shared/engine/goalsEngine';
import { partitionGoalsBySeason } from '../../../shared/engine/seasonGoals';
import { GoalProgressLine } from './GoalProgressLine';
import {
  EMPTY_GOAL_LINKS,
  goalLinkContext,
  habitsWithoutActiveGoal,
  type GoalLinksModel,
} from './goalLinksModel';
import { UndoNotice, useUndoNotice } from './UndoNotice';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../shared/utils/logicalDayLock';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';
import { CreateGoalFlow, type CreateGoalFlowResult } from './CreateGoalFlow';
import { GoalDetailView } from './GoalDetailView';
import { GoalEndReviewSlot } from './GoalEndReviewSlot';
import { type GoalEndDecision } from './GoalEndReviewCard';
import { firstUnsnoozedDueGoal } from './goalEndReview';
import { useGoalEndSnooze } from './useGoalEndSnooze';
import { dimensionLabelFa, goalStatusLabelFa } from './goalsLabels';

import { Button, RowButton, Card, Badge, EmptyState, List, ListRow, PageHeader, SectionHeader, Spinner } from '../../design-system';

/** A list longer than about one phone screen keeps its section header in view (ADR-039 ت۴). */
const GOALS_STICKY_AFTER = 6;
/** Shown this long before it counts: right after sign-in the seasons may still be on their way. */
const SEASON_OFFER_COUNTED_AFTER_MS = 2_000;
export type GoalsLoadState = 'loading' | 'ready' | 'error' | 'offline';

export interface GoalsViewProps {
  goals: Goal[];
  habits: GoalHabit[];
  checkins: GoalCheckin[];
  reviews: Review[];
  /** M2 links (ADR-024). */
  goalLinks?: GoalLinksModel;
  /** The running season (real, not archived); its goals come first (ADR-041 §6). */
  season?: { startDate: string; endDate: string } | null;
  featureFlags?: FeatureFlags | null;
  nightOwlCutoffHour?: number;
  /** Five-states load surface (principle 12). Defaults to ready. */
  loadState?: GoalsLoadState;
  onRetryLoad?: () => void;
  onCreateGoal: (result: CreateGoalFlowResult) => void;
  onUpdateGoal: (goal: Goal, patch: Partial<Goal>) => void;
  onArchiveGoal: (goal: Goal) => void;
  onAddHabit: React.ComponentProps<typeof GoalDetailView>['onAddHabit'];
  onUpdateHabit: React.ComponentProps<typeof GoalDetailView>['onUpdateHabit'];
  initialDetailGoalId?: string | null;
  continueDraft?: Partial<CreateGoalFlowResult> | null;
  /** Last day of the running season (default end of a new goal). */
  seasonEnd?: string | null;
  onContinueDraftConsumed?: () => void;
  /** Account before real data (owner-decisions row 17): signed out, «افزودن هدف» opens sign-in. */
  isSignedIn?: boolean;
  onRequireAccount?: () => void;
  /** A new goal would be refused now (src/app decides): this is offered instead of the form. */
  seasonOffer?: { action: 'season' | 'pass'; reason: string; messageFa: string } | null;
  onStartSeason?: () => void;
  onSeePasses?: () => void;
  /** Goal-end decision on this tab when a goal is due (same handler as the battlefield queue). */
  onGoalEndDecide?: (goal: Goal, decision: GoalEndDecision, note?: string) => void;
  /** PRD 3.2: today's tick in goal detail, the same optimistic path as the Battlefield. */
  onToggleHabitDone?: (habit: GoalHabit, date: string) => void;
  onMarkHabitMissed?: (habit: GoalHabit, date: string) => void;
  onClearHabitMissed?: (habit: GoalHabit, date: string) => void;
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  goals,
  habits,
  checkins,
  reviews,
  goalLinks = EMPTY_GOAL_LINKS,
  season = null,
  featureFlags = null,
  nightOwlCutoffHour = 4,
  loadState = 'ready',
  onRetryLoad,
  onCreateGoal,
  onUpdateGoal,
  onArchiveGoal,
  onAddHabit,
  onUpdateHabit,
  initialDetailGoalId = null,
  continueDraft = null,
  seasonEnd = null,
  onContinueDraftConsumed,
  isSignedIn = true,
  onRequireAccount,
  seasonOffer = null,
  onStartSeason,
  onSeePasses,
  onGoalEndDecide,
  onToggleHabitDone,
  onMarkHabitMissed,
  onClearHabitMissed,
}) => {
  const today = openLogicalTodayDate(nightOwlCutoffHour);
  const { snoozes: goalEndSnoozes, snooze: snoozeGoalEnd } = useGoalEndSnooze();
  const hierarchyOn = isFeatureEnabled(featureFlags, 'goalHierarchy');
  const [createOpen, setCreateOpen] = useState(Boolean(continueDraft));
  const [detailId, setDetailId] = useState<string | null>(initialDetailGoalId);

  // «ادامه» / «تنظیم مسیر» sets the draft while this view is already mounted (the card lives here).
  useEffect(() => {
    if (!continueDraft) return;
    setDetailId(null);
    setCreateOpen(true);
  }, [continueDraft]);
  const offeredReason = loadState === 'ready' ? seasonOffer?.reason ?? null : null;
  useEffect(() => {
    if (!offeredReason) return;
    const timer = setTimeout(
      () => trackProductEvent({ name: 'goal_season_first_shown', props: { reason: offeredReason } }),
      SEASON_OFFER_COUNTED_AFTER_MS
    );
    return () => clearTimeout(timer);
  }, [offeredReason]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const activeOrRecent = useMemo(
    () => goals.filter((g) => g.status !== 'archived'),
    [goals]
  );

  // A child is listed under its parent only when that parent is listed; otherwise (parent
  // archived, or hierarchy off) it stands as its own row instead of vanishing (docs/reference/09 D12).
  const roots = useMemo(() => {
    const listed = new Set(activeOrRecent.map((g) => g.id));
    return activeOrRecent.filter(
      (g) => !g.parentId || !hierarchyOn || !listed.has(g.parentId)
    );
  }, [activeOrRecent, hierarchyOn]);
  const archivedGoals = useMemo(() => goals.filter((g) => g.status === 'archived'), [goals]);
  const archivedHabits = useMemo(() => habits.filter((h) => Boolean(h.archivedAt)), [habits]);
  const archivedCount = archivedGoals.length + archivedHabits.length;
  const [showArchived, setShowArchived] = useState(false);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, Goal[]>();
    for (const g of activeOrRecent) {
      if (!g.parentId) continue;
      const list = map.get(g.parentId) || [];
      list.push(g);
      map.set(g.parentId, list);
    }
    return map;
  }, [activeOrRecent]);

  const ctx = useMemo(
    () => goalLinkContext(habits, checkins, goalLinks),
    [habits, checkins, goalLinks, goals]
  );

  const dueGoal = useMemo(
    () => firstUnsnoozedDueGoal(goals, reviews, today, goalEndSnoozes, Date.now()),
    [goals, reviews, today, goalEndSnoozes]
  );

  /** «بدون هدف فعال» (ADR-024 rule 4): kept, never deleted, one tap to re-link. */
  const unattached = useMemo(
    () => habitsWithoutActiveGoal(habits, ctx.links, goals),
    [habits, ctx.links, goals]
  );
  const runningGoals = useMemo(
    () => goals.filter((g) => (g.status || 'active') === 'active' && g.endDate >= today),
    [goals, today]
  );
  const [linkMenuHabitId, setLinkMenuHabitId] = useState<string | null>(null);
  const undo = useUndoNotice();
  // Undo acts on the latest copy (archiving bumps the revision).
  const goalsRef = useRef(goals);
  goalsRef.current = goals;
  const habitsRef = useRef(habits);
  habitsRef.current = habits;

  const detailGoal = detailId ? goals.find((g) => g.id === detailId) : null;

  if (detailGoal) {
    const parent = detailGoal.parentId
      ? goals.find((g) => g.id === detailGoal.parentId) || null
      : null;
    const kids = childrenByParent.get(detailGoal.id) || [];
    return (
      <GoalDetailView
        goal={detailGoal}
        parent={parent}
        children={kids}
        habits={habits}
        checkins={checkins}
        reviews={reviews}
        allGoals={goals}
        goalLinks={goalLinks}
        featureFlags={featureFlags}
        nightOwlCutoffHour={nightOwlCutoffHour}
        onBack={() => setDetailId(null)}
        onSaveGoal={onUpdateGoal}
        onRestoreGoal={(g) => {
          // The status before archiving is not stored: a goal whose range is over comes back
          // «تمام‌شده» (no second end review); a running one comes back «فعال».
          onUpdateGoal(g, { status: g.endDate < today ? 'completed' : 'active' });
          setDetailId(null);
          undo.show(`«${g.title}» بازگردانده شد.`, () => {
            const latest = goalsRef.current.find((x) => x.id === g.id) || g;
            onUpdateGoal(latest, { status: 'archived' });
          });
        }}
        onArchiveGoal={(g) => {
          // Reversible = immediate + Undo (core rule); before, it had neither confirm nor Undo
          // and an archived goal is not listed anywhere (docs/reference/09 D5).
          const previousStatus = g.status || 'active';
          onArchiveGoal(g);
          setDetailId(null);
          undo.show(`«${g.title}» بایگانی شد.`, () => {
            const latest = goalsRef.current.find((x) => x.id === g.id) || g;
            onUpdateGoal(latest, { status: previousStatus });
          });
        }}
        onMoveStep={(habit, target) => {
          const undoMove = goalLinks.onMoveStep(detailGoal, habit.id, target);
          setDetailId(null);
          undo.show(`«${habit.title}» زیر «${target.title}» رفت.`, undoMove);
        }}
        onAddHabit={onAddHabit}
        onUpdateHabit={onUpdateHabit}
        onGoalEndDecide={onGoalEndDecide}
        goalEndSnoozes={goalEndSnoozes}
        onSnoozeGoalEnd={snoozeGoalEnd}
        onToggleHabitDone={onToggleHabitDone}
        onMarkHabitMissed={onMarkHabitMissed}
        onClearHabitMissed={onClearHabitMissed}
      />
    );
  }

  const openCreate = () => {
    if (!isSignedIn && onRequireAccount) {
      onRequireAccount();
      return;
    }
    setCreateOpen(true);
  };

  const isEmpty = (loadState === 'ready' || loadState === 'offline') && roots.length === 0;
  const addGoal = seasonOffer ? (
    <Button
      variant="primary"
      id="goals-season-offer-btn"
      onClick={seasonOffer.action === 'season' ? onStartSeason : onSeePasses}
    >
      {seasonOffer.action === 'season' ? 'شروع فصل' : 'دیدن گذرنامه‌ها'}
    </Button>
  ) : (
    <Button variant="primary" onClick={openCreate} disabled={loadState === 'loading'}>
      <Plus aria-hidden="true" />
      افزودن هدف
    </Button>
  );
  const listReady = loadState === 'ready' || loadState === 'offline';
  const offerTitle = seasonOffer?.reason === 'season_first' ? 'اول یک فصل شروع کن' : 'فصل بازی نداری';
  // «ادامه» on an ended goal while no season is open: the form waits for the season, and says so.
  const waitingDraft =
    seasonOffer && continueDraft
      ? `${continueDraft.title ? `«${continueDraft.title}»` : 'هدف بعدی‌ات'} منتظر است؛ وقتی فصل باز شد، فرمش همین‌جا باز می‌شود.`
      : null;
  // PRD 3.2: a calm, non-blocking note when more than three goals run at once (no gate).
  const overloaded = runningGoals.length > GOAL_OVERLOAD_THRESHOLD;

  const goalGroup = (key: string, title: string, list: Goal[], count: number) => (
    <section key={key} aria-labelledby={`${key}-title`}>
      <SectionHeader
        id={`${key}-title`}
        icon={<Target aria-hidden="true" />}
        title={title}
        trailing={<span>{toPersianDigits(count)}</span>}
        sticky={list.length > GOALS_STICKY_AFTER}
      />
      <Card>
        <List id={key === 'goals-list' ? 'goals-state-list' : `${key}-list`} aria-labelledby={`${key}-title`}>
          {list.map((root) => goalRow(root, false))}
        </List>
      </Card>
    </section>
  );

  /** A group's count: its roots plus the children listed under them. */
  const listedCount = (list: Goal[]) =>
    list.reduce((sum, g) => sum + 1 + (hierarchyOn ? childrenByParent.get(g.id)?.length ?? 0 : 0), 0);

  const goalList = () => {
    if (!season) return goalGroup('goals-list', 'هدف‌ها', roots, activeOrRecent.length);
    const { inSeason, others } = partitionGoalsBySeason(roots, hierarchyOn ? activeOrRecent : [], season);
    return (
      <>
        {inSeason.length > 0 ? goalGroup('goals-season', 'هدف‌های این فصل', inSeason, listedCount(inSeason)) : null}
        {others.length > 0 ? goalGroup('goals-other', 'هدف‌های دیگر', others, listedCount(others)) : null}
      </>
    );
  };

  const goalRow = (goal: Goal, child: boolean) => {
    const kids = !child && hierarchyOn ? childrenByParent.get(goal.id) || [] : [];
    const isOpen = expanded[goal.id] ?? kids.length > 0;
    const due = goalReviewDue(goal, reviews, today);
    const counts = kids.length > 0 ? rootLinkedSummary(goal, kids, ctx, today) : goalLinkedSummary(goal, ctx, today);
    const dims = dimensionLabelFa(goal.dimension);
    return (
      <React.Fragment key={goal.id}>
        <ListRow className={child ? 'ds-list-row--child' : undefined} data-testid={child ? 'goal-child-row' : 'goal-root-row'}>
          <RowButton layout="item" onClick={() => setDetailId(goal.id)}>
            <span className="ds-row-item__text w-full">
              <span className="ds-row-item__heading">
                <span className="ds-row-item__title">{goal.title}</span>
                {due ? <Badge>مرور پایان</Badge> : null}
              </span>
              <span className="ds-row-item__meta">
                {goalStatusLabelFa(goal.status)}، {formatPersianDate(goal.startDate, { short: true })} تا{' '}
                {formatPersianDate(goal.endDate, { short: true })}
                {dims ? `، ${dims}` : ''}
              </span>
              <GoalProgressLine progress={goalProgress(goal, counts, today)} className="mt-1" />
            </span>
          </RowButton>
          {kids.length > 0 ? (
            <Button
              variant="icon"
              onClick={() => setExpanded((prev) => ({ ...prev, [goal.id]: !isOpen }))}
              aria-expanded={isOpen}
              aria-label={isOpen ? 'بستن فرزندان' : 'باز کردن فرزندان'}
            >
              {isOpen ? <ChevronDown aria-hidden="true" /> : <ChevronLeft aria-hidden="true" />}
            </Button>
          ) : null}
        </ListRow>
        {isOpen ? kids.map((k) => goalRow(k, true)) : null}
      </React.Fragment>
    );
  };

  return (
    <div className="ds-page-stack w-full" dir="rtl" id="goals-view">
      <PageHeader title="اهداف" actions={!isEmpty ? addGoal : undefined} />

      {loadState === 'loading' ? (
        <Card role="status" layout="copy" className="flex items-center gap-2" id="goals-state-loading">
          <Spinner size="sm" /> در حال بارگذاری اهداف…
        </Card>
      ) : null}

      {loadState === 'offline' ? (
        <InlineNotice
          id="goals-state-offline"
          icon={WifiOff}
          title="آفلاین هستی"
          action={onRetryLoad ? <InlineNoticeAction onClick={onRetryLoad}>تلاش دوباره</InlineNoticeAction> : undefined}
        >
          فهرست ذخیره‌شده را می‌بینی. تغییرات در صف همگام می‌مانند.
        </InlineNotice>
      ) : null}

      {loadState === 'error' ? (
        <InlineNotice
          id="goals-state-error"
          role="note"
          tone="danger"
          icon={CloudOff}
          title="بارگذاری اهداف ناموفق بود."
          action={onRetryLoad ? <InlineNoticeAction onClick={onRetryLoad}>تلاش دوباره</InlineNoticeAction> : undefined}
        />
      ) : null}

      {listReady && seasonOffer && !isEmpty ? (
        <InlineNotice id="goals-season-offer" icon={Flag} title={offerTitle}>
          <p>{seasonOffer.messageFa}</p>
          {waitingDraft ? <p>{waitingDraft}</p> : null}
        </InlineNotice>
      ) : null}

      {dueGoal && listReady ? (
        <GoalEndReviewSlot
          goal={dueGoal}
          goals={goals}
          reviews={reviews}
          ctx={ctx}
          today={today}
          snoozes={goalEndSnoozes}
          nowMs={Date.now()}
          onDecide={onGoalEndDecide}
          onSnooze={snoozeGoalEnd}
          regionId="goals-end-review"
        />
      ) : null}

      {listReady && overloaded ? (
        <InlineNotice id="goals-overload-notice" icon={Layers} title={`${toPersianDigits(runningGoals.length)} هدف هم‌زمان در جریان است`}>
          بیش از سه هدف هم‌زمان معمولاً تمرکز هر روز را پخش می‌کند. چیزی بسته نمی‌شود؛ اگر یکی منتظر می‌تواند بماند، بایگانی‌اش کن.
        </InlineNotice>
      ) : null}

      {listReady ? (
        roots.length === 0 ? (
          <EmptyState
            id="goals-state-empty"
            title={seasonOffer ? offerTitle : 'هنوز هدفی نداری'}
            action={addGoal}
          >
            {/* page-architecture §4.3: the concept is new, so say it once — only here, not on every visit. */}
            <p id="goals-empty-concept">
              هدف، مقصد این فصل است و گامش مأموریت امروز می‌شود.
            </p>
            <p>{seasonOffer ? seasonOffer.messageFa : 'یک عنوان و یک گام کوتاه کافی است.'}</p>
            {waitingDraft ? <p>{waitingDraft}</p> : null}
          </EmptyState>
        ) : (
          goalList()
        )
      ) : null}

      {listReady && unattached.length > 0 ? (
        <section id="goals-unattached-habits" aria-labelledby="goals-unattached-title">
          <SectionHeader
            id="goals-unattached-title"
            icon={<Unlink aria-hidden="true" />}
            title="بدون هدف فعال"
            trailing={<span>{toPersianDigits(unattached.length)}</span>}
          />
          <Card className="space-y-3">
            <p className="text-xs text-role-secondary leading-relaxed text-start">
              این عادت‌ها با تاریخچه‌شان مانده‌اند؛ امروز سررسید نیستند تا دوباره به هدفی وصل شوند.
            </p>
            <List>
              {unattached.map((h) => (
                <ListRow key={h.id} className="ds-row-item ds-row-static flex-wrap">
                  <span className="ds-row-item__text">
                    <span className="ds-row-item__title">{h.title}</span>
                  </span>
                  {runningGoals.length > 0 ? (
                    <Button
                      variant="secondary"
                      onClick={() => setLinkMenuHabitId(linkMenuHabitId === h.id ? null : h.id)}
                      aria-expanded={linkMenuHabitId === h.id}
                    >
                      وصل به هدف
                    </Button>
                  ) : null}
                  {linkMenuHabitId === h.id ? (
                    <span className="flex flex-wrap gap-2 basis-full">
                      {runningGoals.map((g) => (
                        <Button
                          variant="ghost"
                          key={g.id}
                          onClick={() => {
                            goalLinks.onLinkHabit(g, h.id);
                            setLinkMenuHabitId(null);
                            undo.show(`«${h.title}» به «${g.title}» وصل شد.`, () =>
                              goalLinks.onUnlinkHabit(g, h.id)
                            );
                          }}
                        >
                          {g.title}
                        </Button>
                      ))}
                    </span>
                  ) : null}
                </ListRow>
              ))}
            </List>
          </Card>
        </section>
      ) : null}

      {listReady && archivedCount > 0 ? (
        <section id="goals-archived" aria-labelledby="goals-archived-title">
          <SectionHeader
            id="goals-archived-title"
            icon={<Archive aria-hidden="true" />}
            title={`بایگانی‌شده (${toPersianDigits(archivedCount)})`}
            trailing={
              <Button variant="ghost" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived} aria-controls="goals-archived-list">
                {showArchived ? 'بستن' : 'نمایش'}
              </Button>
            }
          />
          {showArchived ? (
            <Card id="goals-archived-list">
              <List>
                {archivedGoals.map((g) => (
                  <ListRow key={g.id}>
                    <RowButton layout="item" onClick={() => setDetailId(g.id)}>
                      <span className="ds-row-item__text">
                        <span className="ds-row-item__title">{g.title}</span>
                        <span className="ds-row-item__meta">
                          {formatPersianDate(g.startDate, { short: true })} تا{' '}
                          {formatPersianDate(g.endDate, { short: true })}
                        </span>
                      </span>
                    </RowButton>
                  </ListRow>
                ))}
                {archivedHabits.map((h) => (
                  <ListRow key={h.id} className="ds-row-item ds-row-static">
                    <span className="ds-row-item__text">
                      <span className="ds-row-item__title">{h.title}</span>
                      <span className="ds-row-item__meta">عادت</span>
                    </span>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        // Back as a live habit; it shows under «بدون هدف فعال» until re-linked.
                        onUpdateHabit(h, { archivedAt: null });
                        undo.show(`«${h.title}» بازگردانده شد.`, () => {
                          const latest = habitsRef.current.find((x) => x.id === h.id) || h;
                          onUpdateHabit(latest, { archivedAt: new Date().toISOString() });
                        });
                      }}
                    >
                      بازگرداندن
                    </Button>
                  </ListRow>
                ))}
              </List>
            </Card>
          ) : null}
        </section>
      ) : null}

      <UndoNotice notice={undo.notice} onDone={undo.clear} />

      <CreateGoalFlow
        open={createOpen && !seasonOffer}
        onClose={() => {
          setCreateOpen(false);
          onContinueDraftConsumed?.();
        }}
        onSubmit={(result) => {
          setCreateOpen(false);
          // First: a refused create (ADR-040) puts this input back as the draft and reopens the flow.
          onContinueDraftConsumed?.();
          onCreateGoal(result);
        }}
        existingGoals={goals}
        existingHabits={habits}
        habitLinks={ctx.links}
        featureFlags={featureFlags}
        continueFrom={continueDraft}
        seasonEnd={seasonEnd}
        nightOwlCutoffHour={nightOwlCutoffHour}
      />
    </div>
  );
};
