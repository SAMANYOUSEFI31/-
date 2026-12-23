import { useCallback, useMemo, useState } from 'react';
import type {
  CreateCycleInput,
  Cycle,
  Goal,
  GoalHabit,
  GoalHabitLink,
  GoalPillarLink,
} from '../../shared/types';
import { SEASON_MONTHS, seasonMonthEnd } from '../../shared/engine/seasonMonths';
import type { CreateGoalFlowResult } from '../features/goals';
import {
  activeSeasonEnd,
  buildMissionGoal,
  continuedMissionOf,
  defaultGoalEnd,
  quickMissionTarget,
  renewedMissionOf,
  type ContinuedMission,
  type MissionDraft,
} from '../features/goals/missionGoal';
import { isSampleCycle } from '../../shared/engine/sampleData';
import { readCreateCycleDraft, writeCreateCycleDraft } from '../features/cycles/createCycleDraft';
import type { CycleCreateOutcome } from './useAppCycleActions';
import type { CreateGoalOptions, GoalCreateOutcome } from './useAppGoalsOrchestration';
import type { ShowAppToast } from './useAppToasts';

type CreateGoal = (result: CreateGoalFlowResult, options?: CreateGoalOptions) => Promise<GoalCreateOutcome>;

export const MISSION_NOT_CREATED_FA = 'فصل ساخته شد، ولی مأموریتش نه. نوشته‌ات در «اهداف» آماده است.';
export const QUICK_MISSION_FAILED_FA = 'مأموریت ثبت نشد. نوشته‌ات سر جایش است؛ دوباره بزن.';

/**
 * «مأموریت این فصل» (ADR-041 §3): the season first, then its goal. A refused season creates no
 * goal; a failed goal never undoes the season and never loses the text.
 */
export async function createSeasonWithMission(
  input: CreateCycleInput,
  deps: {
    continued: ContinuedMission | null;
    createCycle: (input: CreateCycleInput) => Promise<CycleCreateOutcome>;
    createGoal: CreateGoal;
    onMissionFailed: (result: CreateGoalFlowResult) => void;
  }
): Promise<CycleCreateOutcome> {
  const outcome = await deps.createCycle(input);
  if (outcome !== 'created' || !input.mission?.text.trim()) return outcome;
  const result = buildMissionGoal({
    ...input.mission,
    startDate: input.startDate,
    // The whole season, also while only its first month is open (ADR-046 §6).
    endDate: seasonMonthEnd(input.startDate, SEASON_MONTHS),
    continues: deps.continued,
  });
  try {
    // The client profile may not know the free season it just started; the server decides.
    await deps.createGoal(result, { skipClientGate: true });
  } catch (error) {
    console.warn('[Mission] Season created, its goal was not:', error);
    deps.onMissionFailed(result);
  }
  return outcome;
}

/** Add-in-place on the Battlefield (ADR-041 §4). true = stored, so the field may clear. */
export async function addQuickMission(
  mission: MissionDraft,
  deps: {
    today: string;
    cycles: Cycle[];
    goals: Goal[];
    habits: GoalHabit[];
    links: GoalHabitLink[];
    pillarLinks: GoalPillarLink[];
    createGoal: CreateGoal;
    addHabit: (goal: Goal, input: { title: string; daysOfWeek: number[] }) => Promise<unknown>;
    showToast: ShowAppToast;
    /** The gate said no; the text also stays in the field. */
    onRefused?: (mission: MissionDraft) => void;
  }
): Promise<boolean> {
  const title = mission.text.trim();
  try {
    const target = quickMissionTarget(deps.goals, deps, deps.today);
    if (target) {
      await deps.addHabit(target, { title, daysOfWeek: mission.daysOfWeek });
    } else {
      const outcome = await deps.createGoal(
        buildMissionGoal({
          ...mission,
          startDate: deps.today,
          endDate: defaultGoalEnd(deps.today, activeSeasonEnd(deps.cycles, deps.today)),
        }),
        // The text stays in the field, so it is not also parked in the goal form.
        { keepRefusedInput: false }
      );
      if (outcome === 'refused') {
        deps.onRefused?.({ ...mission, text: title });
        return false;
      }
    }
    deps.showToast(`«${title}» اضافه شد.`, 'success');
    return true;
  } catch (error) {
    console.warn('[Mission] Quick add failed:', error);
    deps.showToast(QUICK_MISSION_FAILED_FA, 'error');
    return false;
  }
}

/**
 * Without any season the gate answers «اول یک فصل شروع کن» (ADR-044): the line just written waits
 * in the season form as its mission, unless the user already wrote one there.
 */
export function carryMissionToSeasonDraft(ownerId: string | null, cycles: Cycle[], mission: MissionDraft): void {
  if (cycles.some((c) => !isSampleCycle(c))) return;
  const draft = readCreateCycleDraft(ownerId);
  if (draft?.mission?.text.trim()) return;
  writeCreateCycleDraft(ownerId, { ...(draft ?? { targetTheme: '' }), mission });
}

export function useAppMission(options: {
  ownerId: string | null;
  logicalToday: string;
  cycles: Cycle[];
  goals: Goal[];
  goalHabits: GoalHabit[];
  goalHabitLinks: GoalHabitLink[];
  goalPillarLinks: GoalPillarLink[];
  /** The season form was opened by «ادامه» (its prefill is set). */
  isContinuing: boolean;
  createCycle: (input: CreateCycleInput) => Promise<CycleCreateOutcome>;
  createGoal: CreateGoal;
  addHabit: (goal: Goal, input: { title: string; daysOfWeek: number[] }) => Promise<unknown>;
  setContinueGoalDraft: (draft: Partial<CreateGoalFlowResult> | null) => void;
  showAppToast: ShowAppToast;
}) {
  const {
    ownerId, logicalToday, cycles, goals, goalHabits, goalHabitLinks, goalPillarLinks, isContinuing,
    createCycle, createGoal, addHabit, setContinueGoalDraft, showAppToast,
  } = options;
  const [continuedSeason, setContinuedSeason] = useState<Cycle | null>(null);
  /** While a season's own mission is being saved, the Battlefield must not ask for one. */
  const [isSeasonMissionPending, setIsSeasonMissionPending] = useState(false);

  const seasonEnd = useMemo(() => activeSeasonEnd(cycles, logicalToday), [cycles, logicalToday]);

  const continuedMission = useMemo(
    () =>
      isContinuing && continuedSeason
        ? continuedMissionOf(continuedSeason, goals, {
            habits: goalHabits,
            links: goalHabitLinks,
            pillarLinks: goalPillarLinks,
          })
        : null,
    [isContinuing, continuedSeason, goals, goalHabits, goalHabitLinks, goalPillarLinks]
  );

  const handleCreateSeason = useCallback(
    async (input: CreateCycleInput) => {
      setIsSeasonMissionPending(Boolean(input.mission?.text.trim()));
      try {
        await createSeasonWithMission(input, {
          continued:
            continuedMission ??
            renewedMissionOf(input.mission?.text ?? '', input.startDate, cycles, goals, {
              habits: goalHabits,
              links: goalHabitLinks,
              pillarLinks: goalPillarLinks,
            }),
          createCycle,
          createGoal,
          onMissionFailed: (result) => {
            setContinueGoalDraft(result);
            showAppToast(MISSION_NOT_CREATED_FA, 'error');
          },
        });
      } finally {
        setIsSeasonMissionPending(false);
      }
    },
    [continuedMission, cycles, goals, goalHabits, goalHabitLinks, goalPillarLinks, createCycle, createGoal, setContinueGoalDraft, showAppToast]
  );

  const handleQuickAddMission = useCallback(
    (mission: MissionDraft) =>
      addQuickMission(mission, {
        today: logicalToday,
        cycles,
        goals,
        habits: goalHabits,
        links: goalHabitLinks,
        pillarLinks: goalPillarLinks,
        createGoal,
        addHabit,
        showToast: showAppToast,
        onRefused: (refused) => carryMissionToSeasonDraft(ownerId, cycles, refused),
      }),
    [ownerId, logicalToday, cycles, goals, goalHabits, goalHabitLinks, goalPillarLinks, createGoal, addHabit, showAppToast]
  );

  return {
    seasonEnd,
    continuedMission,
    isSeasonMissionPending,
    rememberContinuedSeason: setContinuedSeason,
    handleCreateSeason,
    handleQuickAddMission,
  };
}
