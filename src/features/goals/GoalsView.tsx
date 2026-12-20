import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, Plus, Target, WifiOff } from 'lucide-react';
import type { Goal, GoalCheckin, GoalHabit, Review } from '../../../shared/types';
import { goalLinkedSummary, goalProgress, goalReviewDue, rootLinkedSummary } from '../../../shared/engine/goalsEngine';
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

import { Button, CardButton, RowButton, Card, Badge, EmptyState, Spinner } from '../../design-system';
export type GoalsLoadState = 'loading' | 'ready' | 'error' | 'offline';

export interface GoalsViewProps {
  goals: Goal[];
  habits: GoalHabit[];
  checkins: GoalCheckin[];
  reviews: Review[];
  /** M2 links (ADR-024). */
  goalLinks?: GoalLinksModel;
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
  onContinueDraftConsumed?: () => void;
  /** Account before real data (owner-decisions row 17): signed out, «افزودن هدف» opens sign-in. */
  isSignedIn?: boolean;
  onRequireAccount?: () => void;
  /** Goal-end decision on this tab when a goal is due (same handler as the battlefield queue). */
  onGoalEndDecide?: (goal: Goal, decision: GoalEndDecision, note?: string) => void;
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  goals,
  habits,
  checkins,
  reviews,
  goalLinks = EMPTY_GOAL_LINKS,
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
  onContinueDraftConsumed,
  isSignedIn = true,
  onRequireAccount,
  onGoalEndDecide,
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
        onAddHabit={onAddHabit}
        onUpdateHabit={onUpdateHabit}
        onGoalEndDecide={onGoalEndDecide}
        goalEndSnoozes={goalEndSnoozes}
        onSnoozeGoalEnd={snoozeGoalEnd}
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
  const addGoal = (
    <Button variant="primary" onClick={openCreate} disabled={loadState === 'loading'}>
      <Plus aria-hidden="true" />
      افزودن هدف
    </Button>
  );
  return (
    <div className="ds-page-stack w-full" dir="rtl" id="goals-view">
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="ds-section-icon">
              <Target aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="ds-page-title">اهداف</h1>
            </div>
          </div>
          {!isEmpty && addGoal}
        </div>
      </Card>

      {loadState === 'loading' ? (
        <Card
          role="status"
          layout="copy" className="flex items-center gap-2"
          id="goals-state-loading"
        >
          <Spinner size="sm" /> در حال بارگذاری اهداف…
        </Card>
      ) : null}

      {loadState === 'offline' ? (
        <Card
          role="status"
          layout="copy" className="flex items-start gap-2"
          id="goals-state-offline"
        >
          <span className="inline-flex h-[1lh] w-[1lh] shrink-0 items-center justify-center">
            <WifiOff className="w-4 h-4 text-role-secondary" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-2">
            <p>آفلاین هستی؛ فهرست ذخیره‌شده را می‌بینی. تغییرات در صف همگام می‌مانند.</p>
            {onRetryLoad ? (
              <Button variant="secondary"
                type="button"
                onClick={onRetryLoad}
              >
                تلاش دوباره
              </Button>
            ) : null}
          </div>
        </Card>
      ) : null}

      {loadState === 'error' ? (
        <Card
          role="alert"
          layout="copy" className="space-y-2"
          id="goals-state-error"
        >
          <p>بارگذاری اهداف ناموفق بود.</p>
          {onRetryLoad ? (
            <Button variant="secondary"
              type="button"
              onClick={onRetryLoad}
            >
              تلاش دوباره
            </Button>
          ) : null}
        </Card>
      ) : null}

      {dueGoal && (loadState === 'ready' || loadState === 'offline') ? (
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

      {loadState === 'ready' || loadState === 'offline' ? (
        roots.length === 0 ? (
          <EmptyState
            id="goals-state-empty"
            title="هنوز هدفی نداری"
            action={addGoal}
          >
            {/* page-architecture §4.3: the concept is new, so say it once — only here, not on every visit. */}
            <p id="goals-empty-concept">
              تعهدهای دوره‌ای جدا از خانهٔ چرخه — بدون امتیاز خانه
            </p>
            <p>
              یک هدف با بازهٔ مشخص بساز؛ عادت‌ها را از بانک یا سفارشی اضافه کن.
            </p>
          </EmptyState>
        ) : (
          <ul className="space-y-2 sm:space-y-3" id="goals-state-list">
            {roots.map((root) => {
              const kids = hierarchyOn ? childrenByParent.get(root.id) || [] : [];
              const isOpen = expanded[root.id] ?? kids.length > 0;
              const due = goalReviewDue(root, reviews, today);
              const counts =
                kids.length > 0
                  ? rootLinkedSummary(root, kids, ctx, today)
                  : goalLinkedSummary(root, ctx, today);

              return (
                <Card as="li" flush key={root.id} className="overflow-hidden">
                  <div className="p-4 flex items-start gap-2">
                    {kids.length > 0 ? (
                      <Button variant="icon"
                        type="button"
                        onClick={() =>
                          setExpanded((prev) => ({ ...prev, [root.id]: !isOpen }))
                        }
                        className="shrink-0"
                        aria-expanded={isOpen}
                        aria-label={isOpen ? 'بستن فرزندان' : 'باز کردن فرزندان'}
                      >
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronLeft className="w-4 h-4" />
                        )}
                      </Button>
                    ) : (
                      <span className="w-11 h-11 shrink-0" />
                    )}

                    <RowButton layout="inline"
                      type="button"
                      onClick={() => setDetailId(root.id)}
                      className="flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-role-primary truncate">
                          {root.title}
                        </span>
                        {due ? (
                          <Badge>
                            مرور پایان
                          </Badge>
                        ) : null}
                        <span className="text-xs text-role-muted whitespace-nowrap cursor-default select-none pointer-events-none">
                          {goalStatusLabelFa(root.status)}
                        </span>
                      </div>
                      <p className="text-xs text-role-secondary leading-relaxed text-start mt-1">
                        {formatPersianDate(root.startDate, { short: true })} تا{' '}
                        {formatPersianDate(root.endDate, { short: true })}
                        {dimensionLabelFa(root.dimension)
                          ? `، ${dimensionLabelFa(root.dimension)}`
                          : ''}
                      </p>
                      <GoalProgressLine progress={goalProgress(root, counts, today)} className="mt-2" />
                    </RowButton>
                  </div>

                  {hierarchyOn && isOpen && kids.length > 0 ? (
                    <ul className="px-4 pb-4 space-y-2">
                      {kids.map((child) => {
                        const childCounts = goalLinkedSummary(child, ctx, today);
                        const childDue = goalReviewDue(child, reviews, today);
                        return (
                          <li key={child.id}>
                            <CardButton nested
                              type="button"
                              onClick={() => setDetailId(child.id)}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-role-primary truncate">
                                  {child.title}
                                </span>
                                {childDue ? (
                                  <Badge>
                                    مرور پایان
                                  </Badge>
                                ) : null}
                              </div>
                              <GoalProgressLine progress={goalProgress(child, childCounts, today)} className="mt-2" />
                            </CardButton>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </Card>
              );
            })}
          </ul>
        )
      ) : null}

      {(loadState === 'ready' || loadState === 'offline') && unattached.length > 0 ? (
        <section className="space-y-2" id="goals-unattached-habits" aria-labelledby="goals-unattached-title">
          <div className="px-1 space-y-0.5">
            <h2 id="goals-unattached-title" className="text-sm font-bold text-role-primary">
              بدون هدف فعال
            </h2>
            <p className="text-xs text-role-secondary leading-relaxed text-start">
              این عادت‌ها با تاریخچه‌شان مانده‌اند؛ امروز سررسید نیستند تا دوباره به هدفی وصل شوند.
            </p>
          </div>
          <ul className="space-y-2">
            {unattached.map((h) => (
              <Card as="li" key={h.id} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-role-primary min-w-0">{h.title}</span>
                  {runningGoals.length > 0 ? (
                    <Button variant="secondary"
                      type="button"
                      onClick={() => setLinkMenuHabitId(linkMenuHabitId === h.id ? null : h.id)}
                      aria-expanded={linkMenuHabitId === h.id}
                    >
                      وصل به هدف
                    </Button>
                  ) : null}
                </div>
                {linkMenuHabitId === h.id ? (
                  <div className="flex flex-wrap gap-2">
                    {runningGoals.map((g) => (
                      <Button variant="ghost"
                        key={g.id}
                        type="button"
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
                  </div>
                ) : null}
              </Card>
            ))}
          </ul>
        </section>
      ) : null}

      {(loadState === 'ready' || loadState === 'offline') && archivedCount > 0 ? (
        <section className="space-y-2" id="goals-archived">
          <Button variant="ghost"
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={showArchived}
          >
            {showArchived ? <ChevronDown className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            بایگانی‌شده ({toPersianDigits(archivedCount)})
          </Button>
          {showArchived ? (
            <ul className="space-y-2">
              {archivedGoals.map((g) => (
                <li key={g.id}>
                  <CardButton
                    type="button"
                    onClick={() => setDetailId(g.id)}
                  >
                    <span className="text-xs font-bold text-role-primary">{g.title}</span>
                    <p className="text-xs text-role-muted mt-1">
                      {formatPersianDate(g.startDate, { short: true })} تا{' '}
                      {formatPersianDate(g.endDate, { short: true })}
                    </p>
                  </CardButton>
                </li>
              ))}
              {archivedHabits.map((h) => (
                <Card as="li"
                  key={h.id}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-bold text-role-primary min-w-0">{h.title}</span>
                  <Button variant="ghost"
                    type="button"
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
                </Card>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <UndoNotice notice={undo.notice} onDone={undo.clear} />

      <CreateGoalFlow
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          onContinueDraftConsumed?.();
        }}
        onSubmit={(result) => {
          onCreateGoal(result);
          setCreateOpen(false);
          onContinueDraftConsumed?.();
        }}
        existingGoals={goals}
        existingHabits={habits}
        habitLinks={ctx.links}
        featureFlags={featureFlags}
        continueFrom={continueDraft}
        nightOwlCutoffHour={nightOwlCutoffHour}
      />
    </div>
  );
};
