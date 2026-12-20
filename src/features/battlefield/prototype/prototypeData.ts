import { toPersianDigits } from '../../../../shared/utils/numberUtils';

export type PrototypePresetKey =
  | 'empty'
  | 'two-of-four'
  | 'standard'
  | 'mastery'
  | 'no-goal';

export type PillarKey = 'sleep' | 'workout' | 'study' | 'journal';

export interface PillarDefinition {
  key: PillarKey;
  titleFa: string;
  subtitleFa: string;
}

export type GoalStepStatus = 'unlogged' | 'done' | 'missed';

export interface PrototypeGoalStep {
  id: string;
  title: string;
  goalTitle: string;
  doneDefinition?: string;
  status: GoalStepStatus;
}

export interface PrototypeDayState {
  selectedDate: string;
  logicalToday: string;
  cutoffHour: number;
  showCutoffNotice: boolean;
  pillars: Record<PillarKey, boolean>;
  goalSteps: PrototypeGoalStep[];
  focusGoalStepId: string | null;
  noteText: string;
  noteSyncState: 'synced' | 'local' | 'saving';
  streakDays: number;
  cycleLabel: string;
}

export const FOUR_PILLARS: readonly PillarDefinition[] = [
  {
    key: 'sleep',
    titleFa: 'تنظیم خواب',
    subtitleFa: 'پایبندی به ساعت خواب و بیداری خودت',
  },
  {
    key: 'workout',
    titleFa: 'ورزش روزانه',
    subtitleFa: 'فعالیت بدنی هدفمند و منظم',
  },
  {
    key: 'study',
    titleFa: 'مطالعه',
    subtitleFa: 'یادگیری با خروجی کوتاه و قابل بیان',
  },
  {
    key: 'journal',
    titleFa: 'ژورنال‌نویسی',
    subtitleFa: 'ثبت کوتاه روز برای دیدن واقعیت',
  },
] as const;

export const PROTOTYPE_LOGICAL_TODAY = '2026-12-20';

const DEFAULT_GOAL_STEPS: PrototypeGoalStep[] = [
  {
    id: 'step-product-design',
    title: 'مطالعهٔ عمیق و خلاصه‌نویسی یک فصل',
    goalTitle: 'تسلط بر طراحی محصول',
    doneDefinition: 'حداقل ۴۵ دقیقه مطالعهٔ بدون حواس‌پرتی + ۳ نکتهٔ کلیدی',
    status: 'unlogged',
  },
  {
    id: 'step-half-marathon',
    title: 'دویدن ۳۰ دقیقه با ریتم آرام',
    goalTitle: 'آمادگی نیمه‌ماراتن',
    doneDefinition: 'حفظ ضربان هوازی و کشش پایانی',
    status: 'unlogged',
  },
  {
    id: 'step-english',
    title: 'مرور ۲۰ دقیقهٔ متن تخصصی',
    goalTitle: 'زبان انگلیسی کاری',
    status: 'unlogged',
  },
];

export function resolveEffectiveMissionId(
  steps: PrototypeGoalStep[],
  focusGoalStepId: string | null
): string | null {
  if (steps.length === 0) return null;
  if (steps.length === 1) return steps[0].id;
  if (focusGoalStepId && steps.some((step) => step.id === focusGoalStepId)) {
    return focusGoalStepId;
  }
  return steps[0].id;
}

export function deriveDaySummary(state: PrototypeDayState) {
  const pillarsDoneCount = FOUR_PILLARS.reduce(
    (acc, pillar) => acc + (state.pillars[pillar.key] ? 1 : 0),
    0
  );
  const isStandard = pillarsDoneCount === FOUR_PILLARS.length;
  const effectiveMissionId = resolveEffectiveMissionId(state.goalSteps, state.focusGoalStepId);
  const missionStep = effectiveMissionId
    ? state.goalSteps.find((s) => s.id === effectiveMissionId) ?? null
    : null;
  const isMissionDone = missionStep?.status === 'done';
  const isMastery = isStandard && isMissionDone;
  const hasGoals = state.goalSteps.length > 0;

  return {
    pillarsDoneCount,
    pillarsTotal: FOUR_PILLARS.length,
    isStandard,
    effectiveMissionId,
    missionStep,
    isMissionDone,
    isMastery,
    hasGoals,
  };
}

export function getCalmCoachLine(params: {
  pillarsDoneCount: number;
  isStandard: boolean;
  isMastery: boolean;
  hasGoals: boolean;
  isMissionDone: boolean;
}): string {
  const { pillarsDoneCount, isStandard, isMastery, hasGoals, isMissionDone } = params;

  if (isMastery) {
    return 'روز پیشرو — هر چهار پایه و مأموریت امروز هم‌راستا شدند.';
  }

  if (isStandard) {
    if (hasGoals) {
      return 'روز استاندارد تثبیت شد؛ با انجام «مأموریت امروز» به روز پیشرو می‌رسی.';
    }
    return 'روز استاندارد امروز تثبیت شد؛ هر چهار پایه پابرجاست.';
  }

  if (pillarsDoneCount === 0) {
    if (isMissionDone) {
      return 'مأموریت امروز انجام شد؛ با چهار پایه، روز استاندارد و پیشرو کامل می‌شود.';
    }
    return 'روز تازه شروع شده؛ با اولین پایه وارد ریتم امروز شو.';
  }

  const remaining = FOUR_PILLARS.length - pillarsDoneCount;
  if (remaining === 1) {
    return 'سه پایه ثبت شد؛ فقط ۱ پایه تا تثبیت روز استاندارد باقی مانده است.';
  }

  return `${toPersianDigits(pillarsDoneCount)} پایه ثبت شده؛ با ${toPersianDigits(remaining)} پایهٔ دیگر روز استاندارد تثبیت می‌شود.`;
}

export function createPresetState(preset: PrototypePresetKey): PrototypeDayState {
  const baseSteps = DEFAULT_GOAL_STEPS.map((s) => ({ ...s }));

  switch (preset) {
    case 'empty':
      return {
        selectedDate: PROTOTYPE_LOGICAL_TODAY,
        logicalToday: PROTOTYPE_LOGICAL_TODAY,
        cutoffHour: 3,
        showCutoffNotice: true,
        pillars: { sleep: false, workout: false, study: false, journal: false },
        goalSteps: baseSteps,
        focusGoalStepId: 'step-product-design',
        noteText: '',
        noteSyncState: 'synced',
        streakDays: 6,
        cycleLabel: 'فصل ۱',
      };

    case 'two-of-four':
      return {
        selectedDate: PROTOTYPE_LOGICAL_TODAY,
        logicalToday: PROTOTYPE_LOGICAL_TODAY,
        cutoffHour: 3,
        showCutoffNotice: true,
        pillars: { sleep: true, workout: true, study: false, journal: false },
        goalSteps: baseSteps.map((step) =>
          step.id === 'step-half-marathon' ? { ...step, status: 'done' } : step
        ),
        focusGoalStepId: 'step-product-design',
        noteText: '',
        noteSyncState: 'synced',
        streakDays: 6,
        cycleLabel: 'فصل ۱',
      };

    case 'standard':
      return {
        selectedDate: PROTOTYPE_LOGICAL_TODAY,
        logicalToday: PROTOTYPE_LOGICAL_TODAY,
        cutoffHour: 3,
        showCutoffNotice: true,
        pillars: { sleep: true, workout: true, study: true, journal: true },
        goalSteps: baseSteps,
        focusGoalStepId: 'step-product-design',
        noteText: '',
        noteSyncState: 'synced',
        streakDays: 7,
        cycleLabel: 'فصل ۱',
      };

    case 'mastery':
      return {
        selectedDate: PROTOTYPE_LOGICAL_TODAY,
        logicalToday: PROTOTYPE_LOGICAL_TODAY,
        cutoffHour: 3,
        showCutoffNotice: true,
        pillars: { sleep: true, workout: true, study: true, journal: true },
        goalSteps: baseSteps.map((step) =>
          step.id === 'step-product-design' ? { ...step, status: 'done' } : step
        ),
        focusGoalStepId: 'step-product-design',
        noteText: 'شروع زودهنگام خواب باعث شد تمرین صبح و مطالعهٔ فصل چهارم بدون تعلل پیش برود.',
        noteSyncState: 'synced',
        streakDays: 7,
        cycleLabel: 'فصل ۱',
      };

    case 'no-goal':
      return {
        selectedDate: PROTOTYPE_LOGICAL_TODAY,
        logicalToday: PROTOTYPE_LOGICAL_TODAY,
        cutoffHour: 3,
        showCutoffNotice: true,
        pillars: { sleep: true, workout: true, study: true, journal: true },
        goalSteps: [],
        focusGoalStepId: null,
        noteText: '',
        noteSyncState: 'synced',
        streakDays: 7,
        cycleLabel: 'فصل ۱',
      };

    default: {
      const exhaustive: never = preset;
      return exhaustive;
    }
  }
}

export function parsePresetFromSearch(search: string): PrototypePresetKey {
  const params = new URLSearchParams(search);
  const raw = (params.get('state') || '').trim().toLowerCase();
  switch (raw) {
    case 'empty':
    case 'empty-day':
      return 'empty';
    case 'two':
    case 'two-of-four':
    case '2-of-4':
      return 'two-of-four';
    case 'standard':
    case 'standard-day':
      return 'standard';
    case 'mastery':
    case 'mastery-day':
      return 'mastery';
    case 'no-goal':
    case 'nogoal':
      return 'no-goal';
    default:
      return 'empty';
  }
}
