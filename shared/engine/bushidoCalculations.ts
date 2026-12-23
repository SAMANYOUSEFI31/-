import { 
  DailyLog, 
  Cycle, 
  CycleMetrics, 
  DailyComputed, 
  HabitDef, 
  HabitKey,
  VulnerableHabit, 
  DayStatusType, 
  CycleStatusType,
  L1DayTruth,
} from '../types';
import { addDaysToDate, daysBetween } from '../utils/dateUtils';
import {
  cycleEndDateFromStart,
  DEFAULT_CYCLE_LENGTH_DAYS,
  resolveCycleLengthDays,
} from '../config/cycleConfig';
import { toPersianDigits } from '../utils/numberUtils';
import { isSampleCycle } from './sampleData';
import { normalizeFailureReason } from './capacityDrop';
import { compareCycleLogs, logBelongsToCycle } from './cycleDayRange';
import {
  isMasteryDay,
  NO_GOAL_FOCUS,
  resolveEffectiveFocusHabitId,
  type DayGoalFocus,
  type GoalFocusLookup,
} from './dayFocus';

/** Presentation-only missing row. Unlogged is not a stored DayStatus. */
export function isUnloggedPresentationLog(
  log: { id?: string; isVirtual?: boolean } | null | undefined
): boolean {
  if (!log) return false;
  return Boolean(log.isVirtual || (typeof log.id === 'string' && log.id.startsWith('virtual-')));
}

type AutopsyField = 'failureReason' | 'failureTime' | 'countermeasure' | 'autopsyNotes' | 'aiFeedback';

/** Optional autopsy fields — any engagement marks the incomplete day as reviewed (violet). */
export function hasAutopsyRecord(log: Partial<Record<AutopsyField, string | null>>): boolean {
  const filled = (value?: string | null) => !!(value && value.trim());
  return (
    filled(log.failureReason) ||
    filled(log.failureTime) ||
    filled(log.countermeasure) ||
    filled(log.autopsyNotes) ||
    filled(log.aiFeedback)
  );
}

export const FOUNDATION_HABITS: HabitDef[] = [
  {
    key: 'wakeUp',
    title: 'Sleep Schedule',
    titleFa: 'تنظیم خواب',
    subtitleFa: 'پایبندی به ساعت خواب و بیداری خودت',
    iconName: 'Sun',
    color: 'amber'
  },
  {
    key: 'workout',
    title: 'Daily Workout',
    titleFa: 'ورزش روزانه',
    subtitleFa: 'فعالیت بدنی هدفمند و منظم',
    iconName: 'Dumbbell',
    color: 'emerald'
  },
  {
    key: 'study',
    title: 'Study',
    titleFa: 'مطالعه',
    subtitleFa: 'یادگیری با خروجی کوتاه و قابل بیان',
    iconName: 'BookOpen',
    color: 'blue'
  },
  {
    key: 'journal',
    title: 'Journaling',
    titleFa: 'ژورنال‌نویسی',
    subtitleFa: 'ثبت کوتاه روز برای دیدن واقعیت',
    iconName: 'PenTool',
    color: 'violet'
  }
];

/** The four fixed home pillars (ADR-038); a standard day needs all of them. */
export const PILLAR_KEYS: readonly HabitKey[] = FOUNDATION_HABITS.map((h) => h.key);

export const PILLAR_COUNT = PILLAR_KEYS.length;

/** A new cycle may start up to this many days after the previous one ends and keep its streak. */
export const STREAK_BREATHER_DAYS = 3;

export function countDonePillars(log: Pick<DailyLog, HabitKey>): number {
  return PILLAR_KEYS.filter((key) => Boolean(log[key])).length;
}

type IntentOnlyFields = Pick<DailyLog, HabitKey> &
  Partial<Record<'focusGoalHabitId' | 'notes' | AutopsyField, string | null>>;

/**
 * A real row that reports nothing about the day: no pillar, no note, no autopsy. It is
 * «ثبت‌نشده», never «ناقص» (ADR-038 L1: an unlogged day never turns into a failure). It
 * happens when a pillar is ticked and taken back on a day that had no row (the row stays with
 * zero pillars), or when the row only carries the «مأموریت امروز» pick or a «حرکت بازگشت»
 * (ADR-042 §1), done or not.
 */
export function isFactlessLog(log: IntentOnlyFields): boolean {
  return countDonePillars(log) === 0 && !log.notes?.trim() && !hasAutopsyRecord(log);
}

/**
 * Picking «مأموریت امروز» is intent, not a report of the day (ADR-038): a row that carries
 * only the pick — no pillar, no note, no autopsy — is still «ثبت‌نشده», never «ناقص».
 */
export function isIntentOnlyLog(log: IntentOnlyFields): boolean {
  return Boolean(log.focusGoalHabitId) && isFactlessLog(log);
}

/** L1 «ثبت‌نشده»: no real row, or a row that reports nothing (no pillar, note or autopsy). */
export function isUnloggedDayLog(log: DailyLog): boolean {
  return isUnloggedPresentationLog(log) || isFactlessLog(log);
}

export function createEmptyCycleMetrics(): CycleMetrics {
  return {
    cycle: {
      id: '',
      title: 'بدون فصل فعال',
      startDate: '',
      endDate: '',
      targetTheme: '',
      lengthDays: DEFAULT_CYCLE_LENGTH_DAYS,
      meaningSource: 'user',
      rules: [],
      isArchived: false,
      reportRead: false,
      inheritedStreak: 0
    },
    status: 'active',
    statusLabelFa: 'بدون فصل فعال',
    elapsedDays: 0,
    remainingDays: DEFAULT_CYCLE_LENGTH_DAYS,
    logsCount: 0,
    standardDaysCount: 0,
    incompleteUnresolvedCount: 0,
    incompleteReviewedCount: 0,
    inactiveDaysCount: 0,
    unloggedDaysCount: 0,
    incompleteDaysCount: 0,
    masteryDaysCount: 0,
    evaluatedDays: 0,
    eligibleDaysCount: 0,
    cycleAdherenceRate: null,
    returnAfterMissDays: null,
    pureStreak: 0,
    maxPureStreak: 0,
    inheritedStreak: 0,
    globalLiveStreak: 0,
    maxGlobalStreak: 0,
    maxFailureRun: 0,
    maxInactiveRun: 0,
    maxIncompleteRun: 0,
    dominantFailureReason: 'بدون شکست',
    dominantFailureTime: 'بدون شکست',
    vulnerableHabits: [],
    isCourtReady: false,
    coachMessage: 'برای شروع، یک فصل بساز و ثبت روزانه را آغاز کن.'
  };
}

/**
 * Streak handoff when starting a new cycle.
 * Continuity uses globalLiveStreak (= prior inherited + current pure).
 * If the pure streak is already broken, handoff is 0 — do not re-inflate
 * from a frozen prior-cycle inheritance after a miss.
 * Sample cycles hand off nothing.
 */
export function resolveInheritedStreakForNewCycle(
  metrics?: (Pick<CycleMetrics, 'pureStreak' | 'globalLiveStreak'> & { cycle?: Pick<Cycle, 'id' | 'title'> }) | null,
  sourceCycle?: Pick<Cycle, 'id' | 'title'> | null
): number {
  if (!metrics) return 0;
  // ADR-023 §3: a sample (demo) streak never becomes a real user's inheritance.
  if (isSampleCycle(sourceCycle ?? metrics.cycle)) return 0;
  if (metrics.pureStreak <= 0) return 0;
  const live = metrics.globalLiveStreak;
  if (typeof live === 'number' && Number.isFinite(live) && live > 0) {
    return Math.floor(live);
  }
  return Math.floor(metrics.pureStreak);
}

/**
 * Inherited streak for a new cycle starting on `startDate` (docs/reference/09 D10).
 * The source is the real cycle that ended most recently before `startDate` — not whichever
 * cycle happens to be on screen. The streak carries over when the new cycle starts within
 * STREAK_BREATHER_DAYS after the source's last day (ADR-038: the day after, up to three days
 * after); a later start breaks it.
 */
export function resolveInheritedStreakForStart(
  cycles: Cycle[],
  logs: DailyLog[],
  startDate: string,
  logicalToday: string
): number {
  const source = cycles
    .filter((c) => !isSampleCycle(c) && c.endDate && c.endDate < startDate)
    .sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
  if (!source) return 0;
  const gapDays = daysBetween(source.endDate, startDate);
  if (gapDays < 1 || gapDays > STREAK_BREATHER_DAYS) return 0;
  return resolveInheritedStreakForNewCycle(
    computeCycleMetrics(source, logs, cycles, logicalToday, NO_GOAL_FOCUS),
    source
  );
}

/**
 * Structural day state (ADR-038): done pillars, standard, «روز پیشرو», L1 truth and status.
 * `goalFocus` is the day's goal-side facts (dayFocus.ts); it only decides `isMastery`.
 */
export function computeDailyProperties(
  log: DailyLog,
  logicalToday: string,
  goalFocus: DayGoalFocus
): DailyComputed {
  const isUnlogged = isUnloggedDayLog(log);
  const pillarsDoneCount = isUnlogged ? 0 : countDonePillars(log);

  const isStandard = !isUnlogged && pillarsDoneCount === PILLAR_COUNT;
  const effectiveFocusHabitId = resolveEffectiveFocusHabitId(
    goalFocus.dueGoalHabitIds,
    log.focusGoalHabitId
  );
  const isMastery = isMasteryDay(isStandard, effectiveFocusHabitId, goalFocus);

  // L1 truth is derived from row presence + live completion. Schema stays open
  // for a later additive pause or floor; this function does not persist L1.
  let l1Truth: L1DayTruth;
  if (log.date > logicalToday) {
    l1Truth = 'open';
  } else if (log.date === logicalToday) {
    l1Truth = isStandard ? 'completed' : 'open';
  } else if (isUnlogged) {
    l1Truth = 'unlogged';
  } else if (isStandard) {
    l1Truth = 'completed';
  } else {
    l1Truth = 'missed';
  }

  // L2 display. Unlogged is never incomplete/missed. Incomplete is never standard.
  let statusType: DayStatusType;
  if (l1Truth === 'unlogged') {
    statusType = 'unlogged';
  } else if (isStandard) {
    statusType = 'standard';
  } else if (!isUnlogged && hasAutopsyRecord(log)) {
    statusType = 'reviewed';
  } else {
    statusType = 'incomplete';
  }

  // Optional autopsy invitation on past missed days only (no count, no pressure).
  const needsAutopsy = l1Truth === 'missed' && statusType === 'incomplete';

  let coachStatusLabel = '';
  const pillarsLeft = PILLAR_COUNT - pillarsDoneCount;

  if (log.date > logicalToday) {
    const diff = daysBetween(logicalToday, log.date);
    if (diff === 1) {
      coachStatusLabel = 'فرداست؛ ثبت در خود روز باز می‌شود.';
    } else {
      coachStatusLabel = `${toPersianDigits(diff)} روز مانده؛ ثبت در خود روز باز می‌شود.`;
    }
  } else if (log.date < logicalToday) {
    if (l1Truth === 'unlogged') {
      coachStatusLabel = 'این روز ثبت نشده؛ هنوز مشخص نیست.';
    } else if (isMastery) {
      coachStatusLabel = 'پایه و هدف هم‌راستا شدند.';
    } else if (isStandard) {
      coachStatusLabel = 'هر چهار پایه انجام شد.';
    } else if (statusType === 'incomplete') {
      coachStatusLabel = 'روز ناقص؛ مرورش اختیاری است.';
    } else {
      coachStatusLabel = 'روز ناقص مرور شد و پرونده‌اش بسته است.';
    }
  } else {
    // Today. The hero title already says the state («n از ۴ پایه», «روز استاندارد», «روز پیشرو»);
    // the coach line only says what comes next (ADR-039: one state, said once).
    if (isMastery) {
      coachStatusLabel = 'پایه و هدف هم‌راستا شدند.';
    } else if (isStandard) {
      coachStatusLabel = effectiveFocusHabitId
        ? 'حالا نوبت مأموریت امروز است.'
        : 'هر چهار پایه انجام شد.';
    } else if (pillarsDoneCount > 0) {
      coachStatusLabel = `${toPersianDigits(pillarsLeft)} پایه تا روز استاندارد مانده است.`;
    } else {
      coachStatusLabel = 'از ساده‌ترین پایه شروع کن.';
    }
  }

  return {
    pillarsDoneCount,
    isStandard,
    isMastery,
    effectiveFocusHabitId,
    statusType,
    l1Truth,
    needsAutopsy,
    coachStatusLabel,
  };
}

/**
 * Cycle metrics. Primary metric: cycleAdherenceRate = standard days ÷ eligible closed days
 * (four pillars, ADR-023 §5 / ADR-038). `goalFocus` only feeds the «روز پیشرو» count.
 */
export function computeCycleMetrics(
  cycle: Cycle,
  logs: DailyLog[],
  allCycles: Cycle[],
  logicalToday: string,
  goalFocus: GoalFocusLookup
): CycleMetrics {
  // Determine cycle status
  const cycleStartDate = cycle.startDate;
  const lengthDays = resolveCycleLengthDays(cycle);
  const cycleEndDate = cycle.endDate || cycleEndDateFromStart(cycle.startDate, lengthDays);

  // A day counts for the cycle whose range covers it (between seasons, cycleDayRange.ts); its own
  // row first when two rows share a date. Rows written after the end never count for this cycle.
  const range = { id: cycle.id, startDate: cycleStartDate, endDate: cycleEndDate };
  const cycleLogs = logs
    .filter(l => logBelongsToCycle(l, range))
    .sort(compareCycleLogs(cycle.id));
  
  let status: CycleStatusType = 'active';
  let statusLabelFa = 'فصل فعال';

  // Every real season owns its days, archived or not (ADR-046 §4), so any shared day is an overlap.
  const otherCycles = allCycles.filter(c => c.id !== cycle.id);
  const hasOverlap = otherCycles.some(oc => {
    const ocLen = resolveCycleLengthDays(oc);
    const ocEnd = oc.endDate || cycleEndDateFromStart(oc.startDate, ocLen);
    return !(cycleEndDate < oc.startDate || cycleStartDate > ocEnd);
  });

  if (hasOverlap) {
    status = 'overlap_error';
    statusLabelFa = 'تداخل تقویمی فصل';
  } else if (logicalToday < cycleStartDate) {
    status = 'upcoming';
    statusLabelFa = 'فصل آینده';
  } else if (logicalToday > cycleEndDate || cycle.endedEarlyAt) {
    // Period over, or ended early (ADR-023 §4): no longer «active». Dates decide; the archive flag
    // only names a finished season that was put aside.
    if (cycle.isArchived) {
      status = 'archived';
      statusLabelFa = 'بایگانی شده';
    } else if (cycle.reportRead) {
      status = 'completed';
      statusLabelFa = 'تکمیل‌شده';
    } else {
      status = 'ready_for_court';
      statusLabelFa = 'آمادهٔ مرور پایان فصل';
    }
  } else {
    status = 'active';
    statusLabelFa = 'فصل فعال';
  }

  // Elapsed and remaining days. The span is the cycle's real range: an early-ended
  // cycle (ADR-023 §4) is shorter than its planned length and has no days remaining.
  const spanDays = Math.min(lengthDays, Math.max(1, daysBetween(cycleStartDate, cycleEndDate) + 1));
  let elapsedDays = 0;
  if (logicalToday < cycleStartDate) {
    elapsedDays = 0;
  } else if (logicalToday > cycleEndDate) {
    elapsedDays = spanDays;
  } else {
    elapsedDays = Math.min(spanDays, Math.max(1, daysBetween(cycleStartDate, logicalToday) + 1));
  }
  const remainingDays = Math.max(0, spanDays - elapsedDays);

  // Build full synthesized timeline up to logicalToday or cycleEndDate.
  // Missing past rows are unlogged (virtual) — not failure (S2 §5.2).
  const effectiveEnd = logicalToday > cycleEndDate ? cycleEndDate : logicalToday;
  const synthesizedList: { log: DailyLog; computed: DailyComputed }[] = [];
  
  if (status !== 'upcoming') {
    let curr = cycleStartDate;
    while (curr <= effectiveEnd) {
      let existingLog = cycleLogs.find(l => l.date === curr);
      if (!existingLog) {
        existingLog = {
          id: `virtual-${curr}`,
          cycleId: cycle.id,
          date: curr,
          wakeUp: false,
          workout: false,
          study: false,
          journal: false,
          isVirtual: true
        };
      }
      synthesizedList.push({
        log: existingLog,
        computed: computeDailyProperties(existingLog, logicalToday, goalFocus(curr))
      });
      curr = addDaysToDate(curr, 1);
    }
  }

  // Rows inside the range but after today (none are written; kept for imported state)
  cycleLogs.forEach(l => {
    if (l.date > effectiveEnd) {
      synthesizedList.push({
        log: l,
        computed: computeDailyProperties(l, logicalToday, goalFocus(l.date))
      });
    }
  });

  const computedList = synthesizedList;

  // A row that reports nothing (only a mission pick, or a tick taken back) is not a logged day.
  const logsCount = cycleLogs.filter(l => !isFactlessLog(l)).length;
  const standardDaysCount = computedList.filter(c => c.computed.isStandard).length;

  // Closed-day ledger metrics: only past days (date < logicalToday).
  const isPastBattleDay = (date: string) => date < logicalToday;
  
  const isUnloggedLog = (log: DailyLog) => isUnloggedDayLog(log);

  // Incomplete past days without optional autopsy review — never a product-debt gate.
  const incompleteUnresolvedCount = computedList.filter(
    c =>
      isPastBattleDay(c.log.date) &&
      c.computed.statusType === 'incomplete' &&
      !isUnloggedLog(c.log)
  ).length;

  // Reviewed incomplete days (optional autopsy closed) — violet in heatmap/archive.
  const incompleteReviewedCount = computedList.filter(
    c =>
      isPastBattleDay(c.log.date) &&
      c.computed.statusType === 'reviewed' &&
      !isUnloggedLog(c.log)
  ).length;

  const unloggedDaysCount = computedList.filter(
    c => isPastBattleDay(c.log.date) && isUnloggedLog(c.log)
  ).length;

  // UI label «ثبت‌نشده» — H=0 past days (virtual + real empty).
  const inactiveDaysCount = computedList.filter(
    c => isPastBattleDay(c.log.date) && c.computed.pillarsDoneCount === 0 && !c.computed.isStandard
  ).length;

  // Honest incomplete = all past real non-standard days (H 0–4), reviewed or not.
  const incompleteDaysCount = computedList.filter(
    c =>
      isPastBattleDay(c.log.date) &&
      !isUnloggedLog(c.log) &&
      !c.computed.isStandard
  ).length;

  const masteryDaysCount = computedList.filter(c => c.computed.isMastery).length;

  const todayLog = computedList.find(c => c.log.date === logicalToday);
  const isTodayCompleted = todayLog
    ? (todayLog.computed.isStandard || hasAutopsyRecord(todayLog.log))
    : false;

  const raw_elapsed = (status === 'active') ? (elapsedDays - 1 + (isTodayCompleted ? 1 : 0)) : elapsedDays;
  const evaluated_days = Math.max(0, raw_elapsed);
  const eligibleDaysCount = evaluated_days;
  const cycleAdherenceRate =
    eligibleDaysCount > 0 ? standardDaysCount / eligibleDaysCount : null;

  let returnAfterMissDays: number | null = null;
  let pendingReturnFrom: string | null = null;
  for (const item of computedList
    .filter((c) => c.log.date < logicalToday || (c.log.date === logicalToday && c.computed.l1Truth === 'completed'))
    .sort((a, b) => a.log.date.localeCompare(b.log.date))) {
    if (item.computed.l1Truth === 'missed' || item.computed.l1Truth === 'unlogged') {
      pendingReturnFrom = item.log.date;
    } else if (item.computed.l1Truth === 'completed' && pendingReturnFrom) {
      returnAfterMissDays = daysBetween(pendingReturnFrom, item.log.date);
      pendingReturnFrom = null;
    }
  }

  // Pure Streak & Max Pure Streak calculation (OCR Page 36 & 53)
  // Walk logs in chronological order up to today
  let currentPureStreak = 0;
  let maxPureStreak = 0;
  let runningStreak = 0;
  
  const pastAndTodayLogs = computedList
    .filter(c => c.log.date <= logicalToday)
    .sort((a, b) => a.log.date.localeCompare(b.log.date));

  for (let i = 0; i < pastAndTodayLogs.length; i++) {
    const item = pastAndTodayLogs[i];
    const isToday = item.log.date === logicalToday;

    // Check gaps with previous log
    if (i > 0) {
      const prev = pastAndTodayLogs[i - 1];
      const gap = daysBetween(prev.log.date, item.log.date) - 1;
      if (gap > 0) {
        runningStreak = 0; // gap breaks streak
      }
    }

    if (item.computed.isStandard) {
      runningStreak += 1;
      if (runningStreak > maxPureStreak) maxPureStreak = runningStreak;
    } else if (isToday && !hasAutopsyRecord(item.log)) {
      // Today is in progress — retain streak accumulated up to yesterday.
    } else {
      // Incomplete past day (with or without autopsy) resets Pure Streak
      runningStreak = 0;
    }
  }
  currentPureStreak = runningStreak;

  const inheritedStreak = cycle.inheritedStreak || 0;
  const globalLiveStreak = inheritedStreak + currentPureStreak;
  const maxGlobalStreak = Math.max(inheritedStreak + maxPureStreak, globalLiveStreak);

  // Failure and Inactive Runs
  let maxFailureRun = 0;
  let currFailureRun = 0;
  let maxInactiveRun = 0;
  let currInactiveRun = 0;
  let maxIncompleteRun = 0;
  let currIncompleteRun = 0;

  pastAndTodayLogs.forEach(item => {
    if (item.computed.l1Truth === 'missed') {
      currFailureRun += 1;
      if (currFailureRun > maxFailureRun) maxFailureRun = currFailureRun;
    } else {
      currFailureRun = 0;
    }

    if (item.computed.pillarsDoneCount === 0 && !item.computed.isStandard) {
      currInactiveRun += 1;
      if (currInactiveRun > maxInactiveRun) maxInactiveRun = currInactiveRun;
    } else {
      currInactiveRun = 0;
    }

    if (item.computed.pillarsDoneCount > 0 && !item.computed.isStandard) {
      currIncompleteRun += 1;
      if (currIncompleteRun > maxIncompleteRun) maxIncompleteRun = currIncompleteRun;
    } else {
      currIncompleteRun = 0;
    }
  });

  // Dominant Failure Reasons and Times
  const reasonCounts: Record<string, number> = {};
  const timeCounts: Record<string, number> = {};

  cycleLogs.forEach(l => {
    if (l.failureReason && l.failureReason.trim()) {
      const reason = normalizeFailureReason(l.failureReason);
      reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;
    }
    if (l.failureTime) {
      timeCounts[l.failureTime] = (timeCounts[l.failureTime] || 0) + 1;
    }
  });

  let dominantFailureReason = 'بدون شکست';
  let maxRCount = 0;
  Object.entries(reasonCounts).forEach(([r, c]) => {
    if (c > maxRCount) {
      maxRCount = c;
      dominantFailureReason = r;
    } else if (c === maxRCount) {
      // Two reasons written equally often: neither is «بیشترین».
      dominantFailureReason = 'بدون شکست';
    }
  });

  let dominantFailureTime = 'بدون شکست';
  let maxTCount = 0;
  Object.entries(timeCounts).forEach(([t, c]) => {
    if (c > maxTCount) {
      maxTCount = c;
      dominantFailureTime = t;
    }
  });

  // Vulnerability Analysis (< 70% success threshold per OCR page 44-45)
  const activeBase = Math.max(1, logsCount);
  const vulnerableHabits: VulnerableHabit[] = [];

  FOUNDATION_HABITS.forEach(h => {
    const successCount = cycleLogs.filter(l => l[h.key]).length;
    const ratePct = Math.round((successCount / activeBase) * 100);
    if (logsCount > 0 && ratePct < 70) {
      vulnerableHabits.push({
        key: h.key,
        titleFa: h.titleFa,
        ratePct,
        successCount,
        totalEvaluated: activeBase,
        icon: h.iconName
      });
    }
  });

  // S2b D9: verdict when the cycle has ended — no debt gate, no min-log gate.
  const isCourtReady = remainingDays === 0;

  // Cycle Coach Behavioral Message — product-debt wording removed (D9 / D11).
  let coachMessage = '';
  if (status === 'overlap_error') {
    coachMessage = 'تداخل تقویمی │ این فصل با یکی از فصل‌های دیگر تداخل زمانی دارد.';
  } else if (status === 'upcoming') {
    coachMessage = 'در انتظار آغاز │ این دوره هنوز فعال نشده است.';
  } else if (status === 'active' && evaluated_days === 0) {
    // ADR-023 §5: no closed day yet → no verdict, no praise.
    coachMessage = 'آغاز فصل │ هنوز روز کاملی ثبت نشده؛ ارزیابی از اولین روز بسته شروع می‌شود.';
  } else if (isCourtReady && status !== 'completed' && status !== 'archived') {
    coachMessage = 'دورهٔ فصل تمام شد │ مرور پایان فصل آماده است.';
  } else {
    // Cycle fact only. The shelved discipline rank stays in the engine and is not spoken.
    // Returning to today's execution is the battlefield due card's job, not this note.
    const parts = [`${toPersianDigits(standardDaysCount)} روز استاندارد`];
    if (incompleteDaysCount > 0) {
      parts.push(`${toPersianDigits(incompleteDaysCount)} روز ناقص`);
    }
    if (unloggedDaysCount > 0) {
      parts.push(`${toPersianDigits(unloggedDaysCount)} روز ثبت‌نشده`);
    }
    coachMessage = `جمع این فصل │ ${parts.join('، ')}.`;
  }

  return {
    cycle,
    status,
    statusLabelFa,
    evaluatedDays: evaluated_days,
    eligibleDaysCount,
    cycleAdherenceRate,
    returnAfterMissDays,
    elapsedDays,
    remainingDays,
    logsCount,
    standardDaysCount,
    incompleteUnresolvedCount,
    incompleteReviewedCount,
    inactiveDaysCount,
    unloggedDaysCount,
    incompleteDaysCount,
    masteryDaysCount,
    pureStreak: currentPureStreak,
    maxPureStreak,
    inheritedStreak,
    globalLiveStreak,
    maxGlobalStreak,
    maxFailureRun,
    maxInactiveRun,
    maxIncompleteRun,
    dominantFailureReason,
    dominantFailureTime,
    vulnerableHabits,
    isCourtReady,
    coachMessage
  };
}
