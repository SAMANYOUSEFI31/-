import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Target, X } from 'lucide-react';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { addDaysToDate, formatPersianDate, getLogicalTodayDate } from '../../shared/utils/dateUtils';
import { GOAL_WHY_LABEL_FA } from './goalsLabels';
import { validateGoalPlacement } from '../../engine/goalsEngine';
import {
  HABIT_BANK_VERSION,
  type HabitBankItem,
  type HabitDimensionId,
} from '../../data/habitBank';
import { trackProductEvent } from '../../shared/analytics';
import type { Goal, GoalHabit, HabitKey } from '../../types';
import type { GoalHabitLinkLike } from '../../engine/goalsEngine';
import { FOUNDATION_HABITS } from '../../engine/bushidoCalculations';
import { ExistingHabitsPicker } from './ExistingHabitsPicker';
import { DimensionChips } from './DimensionChips';
import { HabitBankPicker } from './HabitBankPicker';
import { WeekdayPicker } from './WeekdayPicker';
import { ImplementationIntentionFields } from './ImplementationIntentionFields';
import {
  formatImplementationIntention,
  normalizeIntentionSlots,
  type ImplementationIntentionSlots,
} from './implementationIntention';
import { GoalSoftChecks } from './GoalSoftChecks';
import {
  createEmptyGoalSoftChecksState,
  type GoalSoftChecksState,
} from '../../config/goalSoftChecksCopy';
import { GOAL_PERIOD_PRESETS, type GoalPeriodPreset } from './goalsLabels';
import { isFeatureEnabled, type FeatureFlags } from '../../config/featureFlags';

export interface DraftGoalHabit {
  key: string;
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
  source: 'bank' | 'custom';
}

const EMPTY_INTENTION: ImplementationIntentionSlots = {
  intentionCue: '',
  intentionAction: '',
  intentionObstacle: '',
  intentionFallback: '',
};

export interface CreateGoalFlowResult {
  title: string;
  meaning: string | null;
  dimension: HabitDimensionId | null;
  startDate: string;
  endDate: string;
  parentId: string | null;
  habits: DraftGoalHabit[];
  /** M2: existing habits picked under «عادت‌های فعلی من» — linked, never copied. */
  linkHabitIds?: string[];
  /** M2: home pillars linked read-only (progress read from the home day). */
  linkPillarKeys?: HabitKey[];
}

export interface CreateGoalFlowProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (result: CreateGoalFlowResult) => void;
  existingGoals: Goal[];
  /** M2: the user's habits — offered under «عادت‌های فعلی من» (pick = link, not copy). */
  existingHabits?: GoalHabit[];
  habitLinks?: GoalHabitLinkLike[];
  featureFlags?: FeatureFlags | null;
  /** Prefill when continuing a finished goal with a fresh period. */
  continueFrom?: Partial<CreateGoalFlowResult> | null;
  nightOwlCutoffHour?: number;
}

function endForPreset(start: string, days: number): string {
  return addDaysToDate(start, days - 1);
}

/**
 * Two-step create-goal dialog.
 * Step 1: title, optional meaning, dimension, period, optional parent.
 * Step 2: habits from bank (filtered) or custom.
 */
export const CreateGoalFlow: React.FC<CreateGoalFlowProps> = ({
  open,
  onClose,
  onSubmit,
  existingGoals,
  existingHabits = [],
  habitLinks = [],
  featureFlags = null,
  continueFrom = null,
  nightOwlCutoffHour = 4,
}) => {
  const today = getLogicalTodayDate(nightOwlCutoffHour);
  const hierarchyOn = isFeatureEnabled(featureFlags, 'goalHierarchy');
  const bankOn = isFeatureEnabled(featureFlags, 'habitBank');

  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState('');
  const [meaning, setMeaning] = useState('');
  const [dimension, setDimension] = useState<HabitDimensionId | ''>('');
  const [preset, setPreset] = useState<GoalPeriodPreset>(30);
  const [startDate, setStartDate] = useState(today);
  const [customEnd, setCustomEnd] = useState(endForPreset(today, 30));
  const [parentId, setParentId] = useState<string>('');
  const [habits, setHabits] = useState<DraftGoalHabit[]>([]);
  const [linkHabitIds, setLinkHabitIds] = useState<string[]>([]);
  const [linkPillarKeys, setLinkPillarKeys] = useState<HabitKey[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [customDone, setCustomDone] = useState('');
  const [customIntention, setCustomIntention] =
    useState<ImplementationIntentionSlots>(EMPTY_INTENTION);
  const [customDays, setCustomDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  // T2 (owner decision 10): step 2 leads with «عادت‌های فعلی من»; the bank starts collapsed.
  const [showBank, setShowBank] = useState(false);
  const [softChecks, setSoftChecks] = useState<GoalSoftChecksState>(() =>
    createEmptyGoalSoftChecksState()
  );
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);
  const stepRef = useRef<1 | 2>(1);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    if (!open) {
      startedRef.current = false;
      return;
    }
    setStep(1);
    setTitle(continueFrom?.title || '');
    setMeaning(continueFrom?.meaning || '');
    setDimension((continueFrom?.dimension as HabitDimensionId | '') || '');
    setPreset(30);
    setStartDate(continueFrom?.startDate || today);
    setCustomEnd(continueFrom?.endDate || endForPreset(today, 30));
    setParentId(continueFrom?.parentId || '');
    setHabits(continueFrom?.habits || []);
    setLinkHabitIds(continueFrom?.linkHabitIds || []);
    setLinkPillarKeys(continueFrom?.linkPillarKeys || []);
    setCustomTitle('');
    setCustomDone('');
    setCustomIntention(EMPTY_INTENTION);
    setCustomDays([0, 1, 2, 3, 4, 5, 6]);
    setShowBank(false);
    setSoftChecks(createEmptyGoalSoftChecksState());
    setError(null);
    if (!startedRef.current) {
      startedRef.current = true;
      trackProductEvent({ name: 'goal_create_started', props: {} });
    }
  }, [open, continueFrom, today, bankOn]);

  const endDate = useMemo(() => {
    if (preset === 'custom') return customEnd;
    return endForPreset(startDate, preset);
  }, [preset, startDate, customEnd]);

  const rootParents = useMemo(
    () =>
      existingGoals.filter(
        (g) =>
          !g.parentId &&
          (g.status || 'active') === 'active' &&
          g.endDate >= startDate
      ),
    [existingGoals, startDate]
  );

  const emitAbandoned = () => {
    trackProductEvent({
      name: 'goal_create_abandoned',
      props: { step: stepRef.current },
    });
  };

  const handleClose = () => {
    emitAbandoned();
    onClose();
  };

  const goStep2 = () => {
    const trimmed = title.trim();
    if (trimmed.length < 2) {
      setError('عنوان هدف را کوتاه و روشن بنویس.');
      return;
    }
    const issues = validateGoalPlacement({
      goal: {
        id: 'draft',
        parentId: hierarchyOn && parentId ? parentId : null,
        startDate,
        endDate,
      },
      existingGoals,
    });
    if (issues.length) {
      setError(issues[0].message);
      return;
    }
    setError(null);
    setStep(2);
  };

  const addBankItem = (item: HabitBankItem) => {
    setHabits((prev) => [
      ...prev,
      {
        key: `bank-${item.id}-${Date.now()}`,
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
        source: 'bank',
      },
    ]);
  };

  const addCustomHabit = () => {
    const t = customTitle.trim();
    if (t.length < 2) {
      setError('عنوان عادت سفارشی را بنویس.');
      return;
    }
    const intention = normalizeIntentionSlots(customIntention);
    setHabits((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}`,
        title: t,
        doneDefinition: customDone.trim() || undefined,
        dimension: dimension || null,
        ...intention,
        daysOfWeek: customDays,
        source: 'custom',
      },
    ]);
    setCustomTitle('');
    setCustomDone('');
    setCustomIntention(EMPTY_INTENTION);
    setCustomDays([0, 1, 2, 3, 4, 5, 6]);
    setError(null);
  };

  const finish = () => {
    onSubmit({
      title: title.trim(),
      meaning: meaning.trim() || null,
      dimension: dimension || null,
      startDate,
      endDate,
      parentId: hierarchyOn && parentId ? parentId : null,
      habits,
      linkHabitIds,
      linkPillarKeys,
    });
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      size="lg"
      titleId="create-goal-title"
      descriptionId="create-goal-description"
      panelClassName="overflow-hidden"
    >
      <div className="px-5 sm:px-7 py-4 border-b border-standard flex items-center justify-between surface-z3 shrink-0 relative">
        <div className="flex items-center gap-3.5 pe-1 min-w-0">
          <div className="w-12 h-12 radius-component surface-z2 border-standard flex items-center justify-center text-zinc-200 shrink-0">
            <Target className="w-6 h-6 text-zinc-200" />
          </div>
          <div className="min-w-0">
            <h3 id="create-goal-title" className="text-base sm:text-lg font-black text-role-primary truncate">
              {step === 1 ? 'هدف تازه' : 'عادت‌های هدف'}
            </h3>
            <p
              id="create-goal-description"
              className="text-xs text-role-secondary mt-0.5 leading-relaxed text-right"
            >
              گام {toPersianDigits(step)} از {toPersianDigits(2)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          className="btn-contract-ghost w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center radius-component shrink-0 touch-manipulation focus-ring-tactical"
          aria-label="بستن"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <div className="p-5 sm:p-7 space-y-4 sm:space-y-5 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {error ? (
            <div role="alert" className="surface-z2 border-standard radius-card p-3 text-xs text-zinc-300 leading-relaxed">
              {error}
            </div>
          ) : null}

          {step === 1 ? (
            <>
              <div>
                <label htmlFor="goal-title-input" className="text-xs font-bold text-role-secondary block mb-1.5">
                  عنوان هدف
                </label>
                <input
                  id="goal-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full surface-z2 border-standard radius-component p-2.5 text-sm text-role-primary focus-ring-neutral focus:outline-none"
                  placeholder="مثلاً اتمام پیش‌نویس فصل اول"
                />
              </div>

              <div>
                <label htmlFor="goal-meaning-input" className="text-xs font-bold text-role-secondary block mb-1.5">
                  {GOAL_WHY_LABEL_FA}
                </label>
                <textarea
                  id="goal-meaning-input"
                  value={meaning}
                  onChange={(e) => setMeaning(e.target.value)}
                  rows={2}
                  className="w-full surface-z2 border-standard radius-component p-2.5 text-sm text-role-primary focus-ring-neutral focus:outline-none resize-none leading-relaxed"
                  placeholder="اختیاری؛ جدا از معنای چرخه"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold text-role-secondary block">بُعد (اختیاری)</span>
                <DimensionChips value={dimension} onChange={setDimension} />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-role-secondary block">بازه</span>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="پیش‌فرض بازه">
                  {GOAL_PERIOD_PRESETS.map((days) => {
                    const active = preset === days;
                    return (
                      <button
                        key={days}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setPreset(days);
                          setCustomEnd(endForPreset(startDate, days));
                        }}
                        className={`min-h-[44px] px-3 py-1.5 radius-control text-xs font-bold whitespace-nowrap border transition-colors focus-ring-tactical cursor-pointer ${
                          active
                            ? 'surface-z2 border-standard text-role-primary'
                            : 'surface-z1 border-standard text-role-secondary'
                        }`}
                      >
                        {toPersianDigits(days)} روز
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={preset === 'custom'}
                    onClick={() => setPreset('custom')}
                    className={`min-h-[44px] px-3 py-1.5 radius-control text-xs font-bold whitespace-nowrap border transition-colors focus-ring-tactical cursor-pointer ${
                      preset === 'custom'
                        ? 'surface-z2 border-standard text-role-primary'
                        : 'surface-z1 border-standard text-role-secondary'
                    }`}
                  >
                    سفارشی
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="goal-start-date" className="text-micro text-role-muted block mb-1">
                      شروع
                    </label>
                    <input
                      id="goal-start-date"
                      type="date"
                      value={startDate}
                      aria-describedby="goal-start-date-helper"
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (preset !== 'custom') {
                          setCustomEnd(endForPreset(e.target.value, preset));
                        }
                      }}
                      className="w-full surface-z2 border-standard radius-component p-2.5 text-sm text-role-primary focus-ring-neutral"
                    />
                    <span id="goal-start-date-helper" className="text-[10px] text-role-muted mt-1 block">
                      معادل: {formatPersianDate(startDate)}
                    </span>
                  </div>
                  <div>
                    <label htmlFor="goal-end-date" className="text-micro text-role-muted block mb-1">
                      پایان {preset === 'custom' ? '(حداکثر ۹۰ روز)' : ''}
                    </label>
                    <input
                      id="goal-end-date"
                      type="date"
                      value={endDate}
                      disabled={preset !== 'custom'}
                      max={endForPreset(startDate, 90)}
                      min={startDate}
                      aria-describedby="goal-end-date-helper"
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="w-full surface-z2 border-standard radius-component p-2.5 text-sm text-role-primary focus-ring-neutral disabled:opacity-60"
                    />
                    <span id="goal-end-date-helper" className="text-[10px] text-role-muted mt-1 block">
                      معادل: {formatPersianDate(endDate)}
                    </span>
                  </div>
                </div>
              </div>

              {hierarchyOn ? (
                <div>
                  <label htmlFor="goal-parent" className="text-xs font-bold text-role-secondary block mb-1.5">
                    هدف والد (اختیاری)
                  </label>
                  {rootParents.length > 0 ? (
                    <select
                      id="goal-parent"
                      value={parentId}
                      onChange={(e) => setParentId(e.target.value)}
                      className="w-full surface-z2 border-standard radius-component p-2.5 text-sm text-role-primary focus-ring-neutral min-h-[44px]"
                    >
                      <option value="">بدون والد</option>
                      {rootParents.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div
                      id="goal-parent"
                      role="status"
                      className="w-full surface-z2 border-standard radius-component p-2.5 text-xs text-zinc-300 leading-relaxed text-right"
                    >
                      اول یک هدف ریشه بساز
                    </div>
                  )}
                </div>
              ) : null}
            </>
          ) : (
            <>
              <ExistingHabitsPicker
                habits={existingHabits.filter((h) => !h.archivedAt)}
                pillarKeys={FOUNDATION_HABITS.map((p) => p.key)}
                goals={existingGoals}
                links={habitLinks}
                selectedHabitIds={linkHabitIds}
                selectedPillarKeys={linkPillarKeys}
                onToggleHabit={(id) =>
                  setLinkHabitIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
                }
                onTogglePillar={(k) =>
                  setLinkPillarKeys((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]))
                }
                idPrefix="create-goal"
              />

              {bankOn && showBank ? (
                <HabitBankPicker
                  context="goal_habit"
                  dimensionFilter={dimension}
                  onPick={addBankItem}
                  onClose={() => setShowBank(false)}
                />
              ) : bankOn ? (
                <button
                  type="button"
                  onClick={() => setShowBank(true)}
                  className="btn-contract-secondary min-h-[44px] px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
                >
                  باز کردن بانک عادت‌ها
                </button>
              ) : null}

              <div className="space-y-3 surface-z2 radius-card p-3 border-standard">
                <span className="text-xs font-bold text-role-primary block">عادت سفارشی</span>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="عنوان عادت"
                  className="w-full surface-z1 border-standard radius-component p-2.5 text-sm text-role-primary focus-ring-neutral"
                />
                <input
                  type="text"
                  value={customDone}
                  onChange={(e) => setCustomDone(e.target.value)}
                  placeholder="تعریف انجام‌شدن (اختیاری)"
                  className="w-full surface-z1 border-standard radius-component p-2.5 text-sm text-role-primary focus-ring-neutral"
                />
                <ImplementationIntentionFields
                  value={customIntention}
                  onChange={setCustomIntention}
                  idPrefix="create-goal-custom-intention"
                  compact
                />
                <WeekdayPicker value={customDays} onChange={setCustomDays} idPrefix="custom-habit" />
                <button
                  type="button"
                  onClick={addCustomHabit}
                  className="btn-contract-secondary min-h-[44px] px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
                >
                  افزودن عادت سفارشی
                </button>
              </div>

              <ul className="space-y-2">
                {habits.length === 0 && linkHabitIds.length === 0 && linkPillarKeys.length === 0 ? (
                  <li className="text-xs text-zinc-300 leading-relaxed">
                    هنوز عادتی اضافه نشده — می‌توانی بدون عادت هم هدف را بسازی.
                  </li>
                ) : (
                  habits.map((h) => {
                    const intentionLine = formatImplementationIntention(h);
                    return (
                      <li
                        key={h.key}
                        className="flex items-center justify-between gap-2 surface-z2 border-standard radius-component p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-role-primary truncate">{h.title}</div>
                          <div className="text-micro text-role-muted">
                            {h.source === 'bank' ? 'از بانک' : 'سفارشی'}
                          </div>
                          {intentionLine ? (
                            <p className="text-micro text-zinc-300 leading-relaxed text-right mt-1">
                              {intentionLine}
                            </p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => setHabits((prev) => prev.filter((x) => x.key !== h.key))}
                          className="btn-contract-ghost min-h-[44px] px-2 text-xs font-bold whitespace-nowrap focus-ring-tactical"
                        >
                          حذف
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>

              <GoalSoftChecks
                value={softChecks}
                onChange={setSoftChecks}
                idPrefix="create-goal-soft-check"
              />
            </>
          )}
        </div>

        <div className="px-5 sm:px-7 py-4 border-t border-standard flex flex-wrap items-center justify-end gap-2 shrink-0">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="btn-contract-ghost min-h-[44px] px-4 text-xs font-bold whitespace-nowrap focus-ring-tactical"
            >
              بازگشت
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              className="btn-contract-ghost min-h-[44px] px-4 text-xs font-bold whitespace-nowrap focus-ring-tactical"
            >
              انصراف
            </button>
          )}
          {step === 1 ? (
            <button
              type="button"
              onClick={goStep2}
              disabled={title.trim().length < 2}
              aria-disabled={title.trim().length < 2}
              className="btn-contract-secondary min-h-[44px] px-4 text-xs font-bold whitespace-nowrap focus-ring-tactical disabled:opacity-60"
            >
              ادامه به عادت‌ها
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              className="btn-contract-secondary min-h-[44px] px-4 text-xs font-bold whitespace-nowrap focus-ring-tactical"
            >
              افزودن هدف
            </button>
          )}
          {step === 1 && title.trim().length < 2 ? (
            <p className="w-full text-micro text-role-muted text-right leading-relaxed">
              برای ادامه، عنوان هدف را بنویس.
            </p>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
};
