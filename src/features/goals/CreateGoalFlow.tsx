import React, { useEffect, useMemo, useRef, useState } from 'react';
import { JalaliDateInput } from '../../shared/components/form/JalaliDateInput';
import { Target, X } from 'lucide-react';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { Disclosure } from '../../shared/components/layout/Disclosure';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { addDaysToDate, daysBetween, formatPersianDate } from '../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../shared/utils/logicalDayLock';
import { GOAL_WHY_LABEL_FA } from './goalsLabels';
import { validateGoalPlacement } from '../../../shared/engine/goalsEngine';
import {
  HABIT_BANK_VERSION,
  type HabitBankItem,
  type HabitDimensionId,
} from '../../../shared/data/habitBank';
import { trackProductEvent } from '../../shared/analytics';
import type { Goal, GoalHabit, HabitKey } from '../../../shared/types';
import type { GoalHabitLinkLike } from '../../../shared/engine/goalsEngine';
import { FOUNDATION_HABITS } from '../../../shared/engine/bushidoCalculations';
import { ExistingHabitsPicker } from './ExistingHabitsPicker';
import { DimensionChips } from './DimensionChips';
import { HabitBankPicker } from './HabitBankPicker';
import { WeekdayPicker } from './WeekdayPicker';
import { HardDayField, hardDayIssue } from './HardDayField';
import { MissionField } from './MissionField';
import {
  DEFAULT_GOAL_DAYS,
  defaultGoalEnd,
  emptyMission,
  missionTextIssue,
  MISSION_TEXT_MAX,
  type MissionDraft,
} from './missionGoal';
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
} from '../../../shared/config/goalSoftChecksCopy';
import { GOAL_PERIOD_PRESETS, type GoalPeriodPreset } from './goalsLabels';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';

import { Button, DialogActions, DialogHeader, OptionButton, SelectField, TextArea, TextField } from '../../design-system';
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
  /**
   * «ادامه» / «تنظیم مسیر» on a goal-end review: the goal this new period follows. The old
   * goal closes only when this new one is saved; closing the form changes nothing.
   */
  continues?: { goalId: string; decision: 'continue' | 'adjust'; note?: string } | null;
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
  /** Last day of the running season; the default end of a goal (null = 30 days). */
  seasonEnd?: string | null;
}

type PeriodChoice = GoalPeriodPreset | 'season';

function endForPreset(start: string, days: number): string {
  return addDaysToDate(start, days - 1);
}

/** The step on the table is the first custom habit; a bank habit keeps its own row and bank id. */
function stepOnTable(prefill: Partial<CreateGoalFlowResult> | null): DraftGoalHabit | null {
  const first = prefill?.habits?.[0];
  return first?.source === 'custom' ? first : null;
}

/** A prefilled value under «جزئیات پیشرفته» opens the section: input is never hidden. */
export function prefillNeedsAdvanced(
  prefill: Partial<CreateGoalFlowResult> | null,
  defaults: { startDate: string; endDate: string }
): boolean {
  if (!prefill) return false;
  const step = stepOnTable(prefill);
  return Boolean(
    prefill.meaning ||
      prefill.dimension ||
      prefill.parentId ||
      prefill.linkHabitIds?.length ||
      prefill.linkPillarKeys?.length ||
      (prefill.habits?.length ?? 0) > (step ? 1 : 0) ||
      step?.doneDefinition ||
      step?.minimumVersion ||
      (step && formatImplementationIntention(step)) ||
      (prefill.startDate && prefill.startDate !== defaults.startDate) ||
      (prefill.endDate && prefill.endDate !== defaults.endDate)
  );
}

/**
 * One-page create-goal dialog (ADR-041 §5). On the table: title, one step, the period line.
 * Under «جزئیات پیشرفته»: why, dimension, own period, parent, the step's details, existing habits,
 * home pillars, bank, more steps, soft checks. Only the title and a valid period are required.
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
  seasonEnd = null,
}) => {
  const today = openLogicalTodayDate(nightOwlCutoffHour);
  const hierarchyOn = isFeatureEnabled(featureFlags, 'goalHierarchy');
  const bankOn = isFeatureEnabled(featureFlags, 'habitBank');

  const [title, setTitle] = useState('');
  const [meaning, setMeaning] = useState('');
  const [dimension, setDimension] = useState<HabitDimensionId | ''>('');
  const [mission, setMission] = useState<MissionDraft>(emptyMission);
  const [missionError, setMissionError] = useState<string | null>(null);
  const [missionDone, setMissionDone] = useState('');
  const [missionMinimum, setMissionMinimum] = useState('');
  const [missionIntention, setMissionIntention] =
    useState<ImplementationIntentionSlots>(EMPTY_INTENTION);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [preset, setPreset] = useState<PeriodChoice>(DEFAULT_GOAL_DAYS);
  const [startDate, setStartDate] = useState(today);
  const [customEnd, setCustomEnd] = useState(endForPreset(today, 30));
  const [parentId, setParentId] = useState<string>('');
  const [habits, setHabits] = useState<DraftGoalHabit[]>([]);
  const [linkHabitIds, setLinkHabitIds] = useState<string[]>([]);
  const [linkPillarKeys, setLinkPillarKeys] = useState<HabitKey[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [customDone, setCustomDone] = useState('');
  const [customMinimum, setCustomMinimum] = useState('');
  const [customIntention, setCustomIntention] =
    useState<ImplementationIntentionSlots>(EMPTY_INTENTION);
  const [customDays, setCustomDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  // Owner decision 10: «عادت‌های فعلی من» comes before the bank, which starts collapsed.
  const [showBank, setShowBank] = useState(false);
  const [softChecks, setSoftChecks] = useState<GoalSoftChecksState>(() =>
    createEmptyGoalSoftChecksState()
  );
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      startedRef.current = false;
      return;
    }
    const seasonDefault = seasonEnd && seasonEnd > today ? seasonEnd : null;
    const defaultEnd = defaultGoalEnd(today, seasonEnd);
    const openingStart = continueFrom?.startDate || today;
    const openingEnd = continueFrom?.endDate || defaultEnd;
    const isDefaultPeriod = openingStart === today && openingEnd === defaultEnd;
    const step = stepOnTable(continueFrom);
    setTitle(continueFrom?.title || '');
    setMeaning(continueFrom?.meaning || '');
    setDimension((continueFrom?.dimension as HabitDimensionId | '') || '');
    setPreset(!isDefaultPeriod ? 'custom' : seasonDefault ? 'season' : DEFAULT_GOAL_DAYS);
    setStartDate(openingStart);
    setCustomEnd(openingEnd);
    setParentId(continueFrom?.parentId || '');
    setMission(step ? { text: step.title, daysOfWeek: [...step.daysOfWeek] } : emptyMission());
    setMissionError(null);
    setMissionDone(step?.doneDefinition || '');
    setMissionMinimum(step?.minimumVersion || '');
    setMissionIntention({
      intentionCue: step?.intentionCue || '',
      intentionAction: step?.intentionAction || '',
      intentionObstacle: step?.intentionObstacle || '',
      intentionFallback: step?.intentionFallback || '',
    });
    setHabits((continueFrom?.habits || []).slice(step ? 1 : 0));
    setLinkHabitIds(continueFrom?.linkHabitIds || []);
    setLinkPillarKeys(continueFrom?.linkPillarKeys || []);
    setCustomTitle('');
    setCustomDone('');
    setCustomMinimum('');
    setCustomIntention(EMPTY_INTENTION);
    setCustomDays([0, 1, 2, 3, 4, 5, 6]);
    setShowBank(false);
    setSoftChecks(createEmptyGoalSoftChecksState());
    setError(null);
    setAdvancedOpen(prefillNeedsAdvanced(continueFrom, { startDate: today, endDate: defaultEnd }));
    if (!startedRef.current) {
      startedRef.current = true;
      trackProductEvent({ name: 'goal_create_started', props: {} });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a sync or midnight must not reset an open form
  }, [open, continueFrom]);

  const endDate = useMemo(() => {
    if (preset === 'custom') return customEnd;
    if (preset === 'season') return seasonEnd || customEnd;
    return endForPreset(startDate, preset);
  }, [preset, startDate, customEnd, seasonEnd]);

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
  // A parent that is no longer offered (ended, archived, or ends before the start picked) is
  // not kept silently: the select would show «بدون والد» while saving under it (docs/reference/09 D11).
  const effectiveParentId = rootParents.some((g) => g.id === parentId) ? parentId : '';

  const emitAbandoned = () => {
    trackProductEvent({
      name: 'goal_create_abandoned',
      // 1 = the short form, 2 = «جزئیات پیشرفته» was open.
      props: { step: advancedOpen ? 2 : 1 },
    });
  };

  const handleClose = () => {
    emitAbandoned();
    onClose();
  };

  const focusField = (id: string) => setTimeout(() => document.getElementById(id)?.focus(), 50);

  const submit = () => {
    if (title.trim().length > MISSION_TEXT_MAX) {
      setError(`عنوان هدف حداکثر ${toPersianDigits(MISSION_TEXT_MAX)} نویسه است.`);
      focusField('goal-title-input');
      return;
    }
    const stepIssue = missionTextIssue(mission.text);
    if (stepIssue) {
      setError(null);
      setMissionError(stepIssue);
      focusField('goal-mission-input');
      return;
    }
    const [issue] = validateGoalPlacement({
      goal: {
        id: 'draft',
        parentId: hierarchyOn && effectiveParentId ? effectiveParentId : null,
        startDate,
        endDate,
      },
      existingGoals,
    });
    if (issue) {
      const isPeriod = issue.code === 'INVALID_DATES' || issue.code === 'DURATION_TOO_LONG';
      setError(issue.message);
      setAdvancedOpen(true);
      focusField(isPeriod ? 'goal-start-date' : 'goal-parent');
      return;
    }
    // The field says what is wrong with its own text; here it is only brought into view.
    const longHardDay =
      mission.text.trim() && hardDayIssue(missionMinimum)
        ? 'goal-mission-hard-day'
        : customTitle.trim() && hardDayIssue(customMinimum)
          ? 'goal-extra-step-hard-day'
          : null;
    if (longHardDay) {
      setError(null);
      setAdvancedOpen(true);
      focusField(longHardDay);
      return;
    }
    // A further step typed but not added yet still belongs to the goal.
    const pendingIssue = missionTextIssue(customTitle);
    if (pendingIssue) {
      setError(pendingIssue);
      setAdvancedOpen(true);
      focusField('goal-extra-step-input');
      return;
    }
    setError(null);
    finish();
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

  const customHabit = (
    draft: { title: string; done: string; minimum: string; intention: ImplementationIntentionSlots; daysOfWeek: number[] },
    key = `custom-${Date.now()}`
  ): DraftGoalHabit => ({
    key,
    title: draft.title.trim(),
    doneDefinition: draft.done.trim() || undefined,
    minimumVersion: draft.minimum.trim() || undefined,
    dimension: dimension || null,
    ...normalizeIntentionSlots(draft.intention),
    daysOfWeek: draft.daysOfWeek,
    source: 'custom',
  });

  const extraStep = () =>
    customHabit({
      title: customTitle,
      done: customDone,
      minimum: customMinimum,
      intention: customIntention,
      daysOfWeek: customDays,
    });

  const addCustomHabit = () => {
    const issue = customTitle.trim() ? missionTextIssue(customTitle) : 'عنوان گام را بنویس.';
    if (issue) {
      setError(issue);
      return;
    }
    if (hardDayIssue(customMinimum)) {
      setError(null);
      focusField('goal-extra-step-hard-day');
      return;
    }
    setHabits((prev) => [...prev, extraStep()]);
    setCustomMinimum('');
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
      parentId: hierarchyOn && effectiveParentId ? effectiveParentId : null,
      habits: [
        ...(mission.text.trim()
          ? [
              customHabit(
                {
                  title: mission.text,
                  done: missionDone,
                  minimum: missionMinimum,
                  intention: missionIntention,
                  daysOfWeek: mission.daysOfWeek,
                },
                'mission'
              ),
            ]
          : []),
        ...habits,
        ...(customTitle.trim() ? [extraStep()] : []),
      ],
      linkHabitIds,
      linkPillarKeys,
      continues: continueFrom?.continues ?? null,
    });
    onClose();
  };

  const hasStep =
    Boolean(mission.text.trim() || customTitle.trim()) ||
    habits.length + linkHabitIds.length + linkPillarKeys.length > 0;
  const followsSeason = Boolean(seasonEnd) && startDate === today && endDate === seasonEnd;
  const periodLine = followsSeason
    ? `تا پایان همین فصل، ${formatPersianDate(endDate, { short: true })}`
    : `${startDate === today ? 'از امروز' : `از ${formatPersianDate(startDate, { short: true })}`} تا ${formatPersianDate(endDate, { short: true })} (${toPersianDigits(daysBetween(startDate, endDate) + 1)} روز)`;
  const seasonOffered = Boolean(seasonEnd && seasonEnd > today);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      size="lg"
      titleId="create-goal-title"
      descriptionId="create-goal-description"
      panelClassName="overflow-hidden"
    >
      <DialogHeader
        titleId="create-goal-title"
        title="هدف تازه"
        icon={<Target aria-hidden="true" />}
        descriptionId="create-goal-description"
        description="فقط عنوان لازم است."
        trailing={
          <Button variant="icon" type="button" onClick={handleClose} aria-label="بستن" title="بستن">
            <X className="w-5 h-5" aria-hidden="true" />
          </Button>
        }
      />

      <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <div className="ds-panel-body flex-1 space-y-4">
          {error ? (
            <div role="alert" className="ds-form-error">
              {error}
            </div>
          ) : null}

          <div>
            <label htmlFor="goal-title-input" className="text-xs font-bold text-role-secondary block mb-2">
              عنوان هدف
            </label>
            <TextField
              id="goal-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              
              placeholder="مثلاً اتمام پیش‌نویس فصل اول"
            />
          </div>

          <div className="space-y-2">
            <MissionField
              id="goal-mission-input"
              label="گام (اختیاری)"
              value={mission}
              onChange={(next) => {
                setMission(next);
                setMissionError(null);
              }}
              error={missionError}
            />
            {!hasStep ? (
              <p id="goal-no-step-hint" className="text-xs text-role-muted leading-relaxed text-start">
                بدون گام، این هدف مأموریت روزانه نمی‌سازد؛ بعداً هم می‌توانی اضافه کنی.
              </p>
            ) : null}
          </div>

          <p id="goal-period-line" className="text-sm text-role-secondary leading-relaxed text-start">
            <span className="font-bold">بازه: </span>
            {periodLine}
          </p>

          <Disclosure
            id="goal-advanced-toggle"
            panelId="goal-advanced-panel"
            summary={<span className="text-sm font-bold text-role-secondary">جزئیات پیشرفته</span>}
            open={advancedOpen}
            onOpenChange={setAdvancedOpen}
          >
            <div className="space-y-4">
              <div>
                <label htmlFor="goal-meaning-input" className="text-xs font-bold text-role-secondary block mb-2">
                  {GOAL_WHY_LABEL_FA}
                </label>
                <TextArea
                  id="goal-meaning-input"
                  value={meaning}
                  onChange={(e) => setMeaning(e.target.value)}
                  rows={2}
                  
                  placeholder="اختیاری؛ جدا از معنای فصل"
                />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-role-secondary block">بُعد (اختیاری)</span>
                <DimensionChips value={dimension} onChange={setDimension} />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-role-secondary block">بازه</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="پیش‌فرض بازه">
                  {seasonOffered ? (
                    <OptionButton
                      type="button"
                      role="radio"
                      aria-checked={preset === 'season'}
                      onClick={() => {
                        setPreset('season');
                        if (seasonEnd) setCustomEnd(seasonEnd);
                      }}
                    >
                      تا پایان فصل
                    </OptionButton>
                  ) : null}
                  {GOAL_PERIOD_PRESETS.map((days) => {
                    const active = preset === days;
                    return (
                      <OptionButton
                        key={days}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setPreset(days);
                          setCustomEnd(endForPreset(startDate, days));
                        }}
                      >
                        {toPersianDigits(days)} روز
                      </OptionButton>
                    );
                  })}
                  <OptionButton
                    type="button"
                    role="radio"
                    aria-checked={preset === 'custom'}
                    onClick={() => setPreset('custom')}
                  >
                    سفارشی
                  </OptionButton>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="goal-start-date" className="text-xs text-role-muted block mb-1">
                      شروع
                    </label>
                    <JalaliDateInput
                      id="goal-start-date"
                      value={startDate}
                      onChange={(iso) => {
                        setStartDate(iso);
                        if (typeof preset === 'number') {
                          setCustomEnd(endForPreset(iso, preset));
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label htmlFor="goal-end-date" className="text-xs text-role-muted block mb-1">
                      پایان {preset === 'custom' ? '(حداکثر ۹۰ روز)' : ''}
                    </label>
                    <JalaliDateInput
                      id="goal-end-date"
                      value={endDate}
                      disabled={preset !== 'custom'}
                      max={endForPreset(startDate, 90)}
                      min={startDate}
                      onChange={(iso) => setCustomEnd(iso)}
                    />
                  </div>
                </div>
              </div>

              {hierarchyOn ? (
                <div>
                  <label htmlFor="goal-parent" className="text-xs font-bold text-role-secondary block mb-2">
                    هدف والد (اختیاری)
                  </label>
                  {rootParents.length > 0 ? (
                    <SelectField
                      id="goal-parent"
                      value={effectiveParentId}
                      onChange={(e) => setParentId(e.target.value)}
                      
                    >
                      <option value="">بدون والد</option>
                      {rootParents.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </SelectField>
                  ) : (
                    <div
                      id="goal-parent"
                      role="status"
                      className="w-full surface-z2 border-standard radius-control p-3 text-xs text-role-secondary leading-relaxed text-start"
                    >
                      اول یک هدف ریشه بساز
                    </div>
                  )}
                </div>
              ) : null}
              {mission.text.trim() ? (
                <div className="space-y-3">
                  <span className="text-xs font-bold text-role-secondary block">جزئیات گام (اختیاری)</span>
                  <TextField
                    id="goal-mission-done"
                    type="text"
                    value={missionDone}
                    onChange={(e) => setMissionDone(e.target.value)}
                    aria-label="تعریف انجام‌شدن گام"
                    placeholder="تعریف انجام‌شدن (اختیاری)"
                  />
                  <HardDayField id="goal-mission-hard-day" value={missionMinimum} onChange={setMissionMinimum} />
                  <ImplementationIntentionFields
                    value={missionIntention}
                    onChange={setMissionIntention}
                    idPrefix="create-goal-mission-intention"
                    compact
                  />
                </div>
              ) : null}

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
                <Button variant="secondary"
                  type="button"
                  onClick={() => setShowBank(true)}
                >
                  باز کردن بانک عادت‌ها
                </Button>
              ) : null}

              <div className="space-y-3">
                <span className="text-xs font-bold text-role-secondary block">گام دیگر (اختیاری)</span>
                <TextField
                  id="goal-extra-step-input"
                  aria-label="عنوان گام دیگر"
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="عنوان گام"
                  
                />
                <TextField
                  type="text"
                  value={customDone}
                  onChange={(e) => setCustomDone(e.target.value)}
                  placeholder="تعریف انجام‌شدن (اختیاری)"
                  
                />
                <HardDayField id="goal-extra-step-hard-day" value={customMinimum} onChange={setCustomMinimum} />
                <ImplementationIntentionFields
                  value={customIntention}
                  onChange={setCustomIntention}
                  idPrefix="create-goal-custom-intention"
                  compact
                />
                <WeekdayPicker value={customDays} onChange={setCustomDays} idPrefix="custom-habit" />
                <Button variant="secondary"
                  type="button"
                  onClick={addCustomHabit}
                >
                  افزودن گام
                </Button>
              </div>

              {habits.length > 0 ? (
                <ul className="space-y-2">
                  {habits.map((h) => {
                    const intentionLine = formatImplementationIntention(h);
                    return (
                      <li
                        key={h.key}
                        className="flex items-center justify-between gap-2 surface-z2 border-standard radius-control p-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-role-primary truncate">{h.title}</div>
                          <div className="text-xs text-role-muted">
                            {h.source === 'bank' ? 'از بانک' : 'سفارشی'}
                          </div>
                          {h.minimumVersion ? (
                            <p className="text-xs text-role-secondary leading-relaxed text-start mt-1">
                              روز سخت: {h.minimumVersion}
                            </p>
                          ) : null}
                          {intentionLine ? (
                            <p className="text-xs text-role-secondary leading-relaxed text-start mt-1">
                              {intentionLine}
                            </p>
                          ) : null}
                        </div>
                        <Button variant="ghost"
                          type="button"
                          onClick={() => setHabits((prev) => prev.filter((x) => x.key !== h.key))}
                        >
                          حذف
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              <GoalSoftChecks
                value={softChecks}
                onChange={setSoftChecks}
                idPrefix="create-goal-soft-check"
              />
            </div>
          </Disclosure>
        </div>

        <DialogActions>
          <Button variant="primary"
            type="button"
            onClick={submit}
            disabled={title.trim().length < 2}
            aria-disabled={title.trim().length < 2}
          >
            افزودن هدف
          </Button>
          <Button variant="ghost" type="button" onClick={handleClose}>
            انصراف
          </Button>
          {title.trim().length < 2 ? (
            <p className="w-full text-xs text-role-muted text-start leading-relaxed">
              برای افزودن، عنوان هدف را بنویس.
            </p>
          ) : null}
        </DialogActions>
      </div>
    </Dialog>
  );
};
