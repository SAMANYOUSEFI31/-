import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, Plus, Target } from 'lucide-react';
import type { Goal, GoalCheckin, GoalHabit, Review } from '../../types';
import { goalReviewDue, goalSummary, rootSummary } from '../../engine/goalsEngine';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { formatPersianDate, getLogicalTodayDate } from '../../shared/utils/dateUtils';
import { isFeatureEnabled, type FeatureFlags } from '../../config/featureFlags';
import { CreateGoalFlow, type CreateGoalFlowResult } from './CreateGoalFlow';
import { GoalDetailView } from './GoalDetailView';
import { dimensionLabelFa, goalStatusLabelFa } from './goalsLabels';

export interface GoalsViewProps {
  goals: Goal[];
  habits: GoalHabit[];
  checkins: GoalCheckin[];
  reviews: Review[];
  featureFlags?: FeatureFlags | null;
  nightOwlCutoffHour?: number;
  onCreateGoal: (result: CreateGoalFlowResult) => void;
  onUpdateGoal: (goal: Goal, patch: Partial<Goal>) => void;
  onArchiveGoal: (goal: Goal) => void;
  onAddHabit: React.ComponentProps<typeof GoalDetailView>['onAddHabit'];
  onUpdateHabit: React.ComponentProps<typeof GoalDetailView>['onUpdateHabit'];
  initialDetailGoalId?: string | null;
  continueDraft?: Partial<CreateGoalFlowResult> | null;
  onContinueDraftConsumed?: () => void;
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  goals,
  habits,
  checkins,
  reviews,
  featureFlags = null,
  nightOwlCutoffHour = 4,
  onCreateGoal,
  onUpdateGoal,
  onArchiveGoal,
  onAddHabit,
  onUpdateHabit,
  initialDetailGoalId = null,
  continueDraft = null,
  onContinueDraftConsumed,
}) => {
  const today = getLogicalTodayDate(nightOwlCutoffHour);
  const hierarchyOn = isFeatureEnabled(featureFlags, 'goalHierarchy');
  const [createOpen, setCreateOpen] = useState(Boolean(continueDraft));
  const [detailId, setDetailId] = useState<string | null>(initialDetailGoalId);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const activeOrRecent = useMemo(
    () => goals.filter((g) => g.status !== 'archived'),
    [goals]
  );

  const roots = useMemo(
    () => activeOrRecent.filter((g) => !g.parentId),
    [activeOrRecent]
  );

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

  const habitsByGoal = useMemo(() => {
    const map = new Map<string, GoalHabit[]>();
    for (const h of habits) {
      if (h.archivedAt) continue;
      const list = map.get(h.goalId) || [];
      list.push(h);
      map.set(h.goalId, list);
    }
    return map;
  }, [habits]);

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
        featureFlags={featureFlags}
        nightOwlCutoffHour={nightOwlCutoffHour}
        onBack={() => setDetailId(null)}
        onSaveGoal={onUpdateGoal}
        onArchiveGoal={(g) => {
          onArchiveGoal(g);
          setDetailId(null);
        }}
        onAddHabit={onAddHabit}
        onUpdateHabit={onUpdateHabit}
      />
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-5xl mx-auto" dir="rtl" id="goals-view">
      <div className="surface-z1 border-standard radius-modal p-4 sm:p-5 shadow-subtle">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 radius-card surface-z2 border-standard flex items-center justify-center shrink-0">
              <Target className="w-5 h-5 sm:w-6 sm:h-6 text-zinc-200" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-black text-role-primary">اهداف</h1>
              <p className="text-micro text-role-secondary mt-0.5 leading-relaxed">
                تعهدهای دوره‌ای جدا از خانه‌ٔ چرخه — بدون امتیاز و بدهی
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="btn-contract-secondary min-h-[40px] px-3 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap focus-ring-tactical"
          >
            <Plus className="w-4 h-4" />
            هدف تازه
          </button>
        </div>
      </div>

      {roots.length === 0 ? (
        <div className="surface-z1 border-standard radius-card p-4 text-xs text-zinc-300 leading-relaxed text-right">
          هنوز هدفی نداری. یک هدف با بازهٔ مشخص بساز؛ عادت‌ها را از بانک یا سفارشی اضافه کن.
        </div>
      ) : (
        <ul className="space-y-2.5 sm:space-y-3">
          {roots.map((root) => {
            const kids = hierarchyOn ? childrenByParent.get(root.id) || [] : [];
            const isOpen = expanded[root.id] ?? kids.length > 0;
            const due = goalReviewDue(root, reviews, today);
            const counts =
              kids.length > 0
                ? rootSummary(root, kids, habitsByGoal, checkins, today)
                : goalSummary(root, habitsByGoal.get(root.id) || [], checkins, today);

            return (
              <li key={root.id} className="surface-z1 border-standard radius-card overflow-hidden">
                <div className="p-3.5 sm:p-4 flex items-start gap-2">
                  {kids.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [root.id]: !isOpen }))
                      }
                      className="btn-contract-ghost w-9 h-9 min-w-[36px] min-h-[36px] inline-flex items-center justify-center radius-component shrink-0 focus-ring-tactical"
                      aria-expanded={isOpen}
                      aria-label={isOpen ? 'بستن فرزندان' : 'باز کردن فرزندان'}
                    >
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronLeft className="w-4 h-4" />
                      )}
                    </button>
                  ) : (
                    <span className="w-9 h-9 shrink-0" />
                  )}

                  <button
                    type="button"
                    onClick={() => setDetailId(root.id)}
                    className="flex-1 min-w-0 text-right cursor-pointer focus-ring-tactical radius-component"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-role-primary truncate">
                        {root.title}
                      </span>
                      {due ? (
                        <span className="text-micro font-bold surface-z2 border-standard px-2 py-0.5 radius-capsule whitespace-nowrap cursor-default select-none pointer-events-none">
                          مرور پایان
                        </span>
                      ) : null}
                      <span className="text-micro text-role-muted whitespace-nowrap cursor-default select-none pointer-events-none">
                        {goalStatusLabelFa(root.status)}
                      </span>
                    </div>
                    <p className="text-micro text-zinc-300 leading-relaxed mt-1 text-right">
                      {formatPersianDate(root.startDate, { short: true })} تا{' '}
                      {formatPersianDate(root.endDate, { short: true })}
                      {dimensionLabelFa(root.dimension)
                        ? ` · ${dimensionLabelFa(root.dimension)}`
                        : ''}
                    </p>
                    <p className="text-micro text-role-muted mt-1">
                      انجام {toPersianDigits(counts.done)} · نشد {toPersianDigits(counts.missed)} ·
                      ثبت‌نشده {toPersianDigits(counts.unlogged)}
                      {kids.length > 0
                        ? ` · ${toPersianDigits(kids.length)} فرزند`
                        : ''}
                    </p>
                  </button>
                </div>

                {hierarchyOn && isOpen && kids.length > 0 ? (
                  <ul className="px-3.5 pb-3.5 space-y-2">
                    {kids.map((child) => {
                      const childCounts = goalSummary(
                        child,
                        habitsByGoal.get(child.id) || [],
                        checkins,
                        today
                      );
                      const childDue = goalReviewDue(child, reviews, today);
                      return (
                        <li key={child.id}>
                          <button
                            type="button"
                            onClick={() => setDetailId(child.id)}
                            className="w-full text-right surface-z2 border-standard radius-component p-3 cursor-pointer focus-ring-tactical"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-role-primary truncate">
                                {child.title}
                              </span>
                              {childDue ? (
                                <span className="text-micro font-bold surface-z1 border-standard px-2 py-0.5 radius-capsule whitespace-nowrap cursor-default select-none pointer-events-none">
                                  مرور پایان
                                </span>
                              ) : null}
                            </div>
                            <p className="text-micro text-role-muted mt-1">
                              انجام {toPersianDigits(childCounts.done)} · نشد{' '}
                              {toPersianDigits(childCounts.missed)} · ثبت‌نشده{' '}
                              {toPersianDigits(childCounts.unlogged)}
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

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
        featureFlags={featureFlags}
        continueFrom={continueDraft}
        nightOwlCutoffHour={nightOwlCutoffHour}
      />
    </div>
  );
};
