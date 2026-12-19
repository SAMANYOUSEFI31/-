import { 
  DailyLog, 
  Cycle, 
  CycleMetrics, 
  DailyComputed, 
  HabitDef, 
  VulnerableHabit, 
  DayStatusType, 
  CycleStatusType,
  L1DayTruth,
} from '../types';
import { addDaysToDate, daysBetween, getLogicalTodayDate } from '../shared/utils/dateUtils';
import {
  cycleEndDateFromStart,
  DEFAULT_CYCLE_LENGTH_DAYS,
  resolveCycleLengthDays,
} from '../config/cycleConfig';
import { toPersianDigits } from '../shared/utils/numberUtils';
import { isSampleCycle } from './sampleData';

/** Presentation-only missing row. Unlogged is not a stored DayStatus. */
export function isUnloggedPresentationLog(
  log: { id?: string; isVirtual?: boolean } | null | undefined
): boolean {
  if (!log) return false;
  return Boolean(log.isVirtual || (typeof log.id === 'string' && log.id.startsWith('virtual-')));
}

/** Optional autopsy fields — any engagement marks the incomplete day as reviewed (violet). */
export function hasAutopsyRecord(log: DailyLog): boolean {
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
  },
  {
    // DB / log key stays `hardTask` for migration safety.
    // User-facing name is «عادت پنجم» (guide10). Telegram «کار سخت روز» is a separate bonus track.
    key: 'hardTask',
    title: 'Fifth Habit',
    titleFa: 'عادت پنجم',
    subtitleFa: 'یک تعهد شخصی محدود — معیارش را خودت روشن نگه دار',
    iconName: 'Briefcase',
    color: 'rose'
  }
];

/**
 * Resolve foundation habit labels for a cycle.
 * The 5th slot (hardTask) can carry a user-defined title/subtitle («عادت پنجم»).
 */
export function resolveFoundationHabits(
  cycle?: Pick<Cycle, 'customHabitTitle' | 'customHabitSubtitle'> | null
): HabitDef[] {
  const customTitle = cycle?.customHabitTitle?.trim();
  if (!customTitle) return FOUNDATION_HABITS;

  return FOUNDATION_HABITS.map((habit) => {
    if (habit.key !== 'hardTask') return habit;
    return {
      ...habit,
      title: 'Fifth Habit',
      titleFa: customTitle,
      subtitleFa:
        cycle?.customHabitSubtitle?.trim() ||
        'عادت پنجم این چرخه — معیارش را خودت روشن نگه دار',
    };
  });
}

export function createEmptyCycleMetrics(): CycleMetrics {
  return {
    cycle: {
      id: '',
      title: 'بدون چرخه فعال',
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
    statusLabelFa: 'بدون چرخه فعال',
    elapsedDays: 0,
    remainingDays: DEFAULT_CYCLE_LENGTH_DAYS,
    logsCount: 0,
    standardDaysCount: 0,
    incompleteUnresolvedCount: 0,
    incompleteReviewedCount: 0,
    inactiveDaysCount: 0,
    unloggedDaysCount: 0,
    incompleteDaysCount: 0,
    totalScore: 0,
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
    coachMessage: 'برای شروع، یک چرخه بساز و ثبت روزانه را آغاز کن.'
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
 * cycle happens to be on screen. A streak is consecutive days, so it carries over only when
 * the new cycle starts the very next day; any gap (days outside every cycle) breaks it.
 */
export function resolveInheritedStreakForStart(
  cycles: Cycle[],
  logs: DailyLog[],
  startDate: string,
  logicalToday: string = getLogicalTodayDate()
): number {
  const source = cycles
    .filter((c) => !isSampleCycle(c) && c.endDate && c.endDate < startDate)
    .sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
  if (!source || addDaysToDate(source.endDate, 1) !== startDate) return 0;
  return resolveInheritedStreakForNewCycle(computeCycleMetrics(source, logs, cycles, logicalToday), source);
}

/**
 * Computes individual daily log properties strictly per Notion Formula 2.0 specs
 */
export function computeDailyProperties(
  log: DailyLog, 
  allCycleLogs: DailyLog[], 
  logicalToday: string = getLogicalTodayDate(),
  cycleStartDate?: string
): DailyComputed {
  const isUnlogged = isUnloggedPresentationLog(log);
  const habitsCount = isUnlogged
    ? 0
    : [
        log.wakeUp,
        log.workout,
        log.study,
        log.journal,
        log.hardTask
      ].filter(Boolean).length;

  const isStandard = !isUnlogged && habitsCount === 5;
  const missionScore = !isUnlogged && log.specialMission ? 2 : 0;
  const bonusScore = isStandard ? 3 : 0;
  const score = Math.min(10, habitsCount + missionScore + bonusScore);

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

  // allCycleLogs / cycleStartDate remain in the signature for call-site compatibility.
  void allCycleLogs;
  void cycleStartDate;

  // Rich coach status label (Disciplined, Stoic & Professional)
  let coachStatusLabel = '';
  const smTag = log.specialMission ? ' + ماموریت ویژه' : '';

  if (log.date > logicalToday) {
    const diff = daysBetween(logicalToday, log.date);
    if (diff === 1) {
      coachStatusLabel = 'فردا هنوز فرا نرسیده است. تمرکز بر فتح روز جاری است.';
    } else {
      coachStatusLabel = `${toPersianDigits(diff)} روز تا این تاریخ باقی است. تمرکز بر روز جاری است.`;
    }
  } else if (log.date < logicalToday) {
    if (l1Truth === 'unlogged') {
      coachStatusLabel = 'این روز ثبت نشده؛ هنوز مشخص نیست.';
    } else if (isStandard) {
      coachStatusLabel = 'روز استاندارد تثبیت شد' + smTag;
    } else if (statusType === 'incomplete') {
      coachStatusLabel = 'روز ناقص؛ کالبدشکافی اختیاری است.';
    } else {
      coachStatusLabel = 'روز ناقص مرور شد؛ پرونده با کالبدشکافی بسته است.';
    }
  } else {
    // Is today
    if (isStandard) {
      coachStatusLabel = log.specialMission
        ? 'کمال تعهد با ۵ پایه و ماموریت ویژه ثبت شد.'
        : 'روز استاندارد با ۵ پایه تثبیت شد.';
    } else if (habitsCount === 4) {
      coachStatusLabel = 'فقط ۱ پایه تا استانداردسازی روز فاصله دارید.' + smTag;
    } else if (habitsCount >= 1 && habitsCount <= 3) {
      coachStatusLabel = `${toPersianDigits(5 - habitsCount)} پایه تا استانداردسازی روز باقی مانده است.` + smTag;
    } else {
      coachStatusLabel = 'روز در جریان است؛ ثبت پایه‌ها را آغاز کن.';
    }
  }

  const displayScore = score === 10 ? 'کمال تعهد: ۱۰ از ۱۰' : `امتیاز ارزش روز: ${toPersianDigits(score)} از ۱۰`;
  const filledChar = '■ ';
  const emptyChar = '□ ';
  const displayProgressBlocks = filledChar.repeat(score) + emptyChar.repeat(Math.max(0, 10 - score));

  return {
    isStandard,
    habitsCount,
    score,
    statusType,
    l1Truth,
    needsAutopsy,
    coachStatusLabel,
    displayScore,
    displayProgressBlocks
  };
}

/**
 * Computes Cycle Metrics strictly adhering to the PDF formulas (OCR pages 27-59)
 */
export function computeCycleMetrics(
  cycle: Cycle,
  logs: DailyLog[],
  allCycles: Cycle[] = [],
  logicalToday: string = getLogicalTodayDate()
): CycleMetrics {
  // Sort logs by date ascending
  const cycleLogs = logs
    .filter(l => l.cycleId === cycle.id || (!l.cycleId && l.date >= cycle.startDate && l.date <= cycle.endDate))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Determine cycle status
  const cycleStartDate = cycle.startDate;
  const lengthDays = resolveCycleLengthDays(cycle);
  const cycleEndDate = cycle.endDate || cycleEndDateFromStart(cycle.startDate, lengthDays);
  
  let status: CycleStatusType = 'active';
  let statusLabelFa = 'چرخه فعال';

  // Check overlap with other *active* (non-archived) cycles only.
  // Archived peers must not poison status into overlap_error / «خطای ساختار».
  const otherCycles = allCycles.filter(c => c.id !== cycle.id && !c.isArchived);
  const hasOverlap = otherCycles.some(oc => {
    const ocLen = resolveCycleLengthDays(oc);
    const ocEnd = oc.endDate || cycleEndDateFromStart(oc.startDate, ocLen);
    return !(cycleEndDate < oc.startDate || cycleStartDate > ocEnd);
  });

  if (hasOverlap) {
    status = 'overlap_error';
    statusLabelFa = 'تداخل تقویمی چرخه';
  } else if (cycle.isArchived) {
    status = 'archived';
    statusLabelFa = 'بایگانی شده';
  } else if (logicalToday < cycleStartDate) {
    status = 'upcoming';
    statusLabelFa = 'چرخه آینده';
  } else if (logicalToday > cycleEndDate || cycle.endedEarlyAt) {
    // Period over, or ended early (ADR-023 §4): no longer «active»; the review is due.
    if (cycle.reportRead) {
      status = 'archived';
      statusLabelFa = 'بایگانی شده';
    } else {
      status = 'ready_for_court';
      statusLabelFa = 'آمادهٔ مرور پایان چرخه';
    }
  } else {
    status = 'active';
    statusLabelFa = 'چرخه فعال';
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
          hardTask: false,
          specialMission: false,
          isVirtual: true
        };
      }
      synthesizedList.push({
        log: existingLog,
        computed: computeDailyProperties(existingLog, cycleLogs, logicalToday, cycleStartDate)
      });
      curr = addDaysToDate(curr, 1);
    }
  }

  // Also include any future logs that might have been created or modified
  cycleLogs.forEach(l => {
    if (l.date > effectiveEnd) {
      synthesizedList.push({
        log: l,
        computed: computeDailyProperties(l, cycleLogs, logicalToday, cycleStartDate)
      });
    }
  });

  const computedList = synthesizedList;

  const logsCount = cycleLogs.length;
  const standardDaysCount = computedList.filter(c => c.computed.isStandard).length;

  // Closed-day ledger metrics: only past days (date < logicalToday).
  const isPastBattleDay = (date: string) => date < logicalToday;
  
  const isUnloggedLog = (log: DailyLog) => isUnloggedPresentationLog(log);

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
    c => isPastBattleDay(c.log.date) && c.computed.habitsCount === 0 && !c.computed.isStandard
  ).length;

  // Honest incomplete = all past real non-standard days (H 0–4), reviewed or not.
  const incompleteDaysCount = computedList.filter(
    c =>
      isPastBattleDay(c.log.date) &&
      !isUnloggedLog(c.log) &&
      !c.computed.isStandard
  ).length;

  const totalScore = computedList.reduce((acc, curr) => acc + curr.computed.score, 0);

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

    if (item.computed.habitsCount === 0 && !item.computed.isStandard) {
      currInactiveRun += 1;
      if (currInactiveRun > maxInactiveRun) maxInactiveRun = currInactiveRun;
    } else {
      currInactiveRun = 0;
    }

    if (item.computed.habitsCount > 0 && !item.computed.isStandard) {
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
      reasonCounts[l.failureReason] = (reasonCounts[l.failureReason] || 0) + 1;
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
    coachMessage = 'تداخل تقویمی │ این چرخه با یکی از چرخه‌های دیگر تداخل زمانی دارد.';
  } else if (status === 'upcoming') {
    coachMessage = 'در انتظار آغاز │ این دوره هنوز فعال نشده است.';
  } else if (status === 'active' && evaluated_days === 0) {
    // ADR-023 §5: no closed day yet → no verdict, no praise.
    coachMessage = 'آغاز چرخه │ هنوز روز کاملی ثبت نشده؛ ارزیابی از اولین روز بسته شروع می‌شود.';
  } else if (isCourtReady) {
    coachMessage = 'دورهٔ چرخه تمام شد │ مرور پایان چرخه آماده است.';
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
    coachMessage = `جمع این چرخه │ ${parts.join('، ')}.`;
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
    totalScore,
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
