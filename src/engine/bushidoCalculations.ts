import { 
  DailyLog, 
  Cycle, 
  CycleMetrics, 
  DailyComputed, 
  HabitDef, 
  VulnerableHabit, 
  DisciplineLevel, 
  DayStatusType, 
  CycleStatusType 
} from '../types';
import { addDaysToDate, daysBetween, getLogicalTodayDate } from '../shared/utils/dateUtils';
import { toPersianDigits } from '../shared/utils/numberUtils';

/** Optional autopsy fields — any engagement closes the open-debt state. */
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
      targetTheme: 'تسلط بر سحرخیزی و دیسیپلین آهنین',
      rules: [],
      isArchived: false,
      reportRead: false,
      inheritedStreak: 0
    },
    status: 'active',
    statusLabelFa: 'بدون چرخه فعال',
    elapsedDays: 0,
    remainingDays: 90,
    logsCount: 0,
    standardDaysCount: 0,
    burnedDaysCount: 0,
    unresolvedDebtCount: 0,
    resolvedDebtCount: 0,
    inactiveDaysCount: 0,
    incompleteDaysCount: 0,
    totalScore: 0,
    disciplineScore: 0,
    disciplinePercentage: 0,
    disciplineLevel: 'انضباط آهنین',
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
    needsIntervention: false,
    isCourtReady: false,
    coachMessage: 'برای شروع، یک چرخه ۹۰ روزه بساز و ثبت روزانه را آغاز کن.'
  };
}

/**
 * Streak handoff when starting a new cycle.
 * Continuity uses globalLiveStreak (= prior inherited + current pure).
 * If the pure streak is already broken, handoff is 0 — do not re-inflate
 * from a frozen prior-cycle inheritance after a miss.
 */
export function resolveInheritedStreakForNewCycle(
  metrics?: Pick<CycleMetrics, 'pureStreak' | 'globalLiveStreak'> | null
): number {
  if (!metrics) return 0;
  if (metrics.pureStreak <= 0) return 0;
  const live = metrics.globalLiveStreak;
  if (typeof live === 'number' && Number.isFinite(live) && live > 0) {
    return Math.floor(live);
  }
  return Math.floor(metrics.pureStreak);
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
  const habitsCount = [
    log.wakeUp,
    log.workout,
    log.study,
    log.journal,
    log.hardTask
  ].filter(Boolean).length;

  const isStandard = habitsCount === 5;
  const missionScore = log.specialMission ? 2 : 0;
  const bonusScore = isStandard ? 3 : 0;
  const score = Math.min(10, habitsCount + missionScore + bonusScore);

  let statusType: DayStatusType;
  if (isStandard) {
    statusType = 'standard';
  } else if (hasAutopsyRecord(log)) {
    statusType = 'burned_resolved';
  } else {
    statusType = 'burned_unresolved';
  }

  // Past incomplete days without any autopsy engagement remain open debt
  const needsAutopsy = log.date < logicalToday && !isStandard && statusType === 'burned_unresolved';

  // Check if previous days strictly before this date (within the cycle) have unresolved debts
  // Evaluates every calendar day between cycle start and this date/today to ensure absent/missing days are counted
  let pastUnresolvedCount = 0;
  if (cycleStartDate && log.date > cycleStartDate) {
    let checkDate = cycleStartDate;
    while (checkDate < log.date && checkDate < logicalToday) {
      const existing = allCycleLogs.find(
        l => l.date === checkDate && (!log.cycleId || !l.cycleId || l.cycleId === log.cycleId)
      );
      if (!existing) {
        // Missing past calendar day in cycle is automatically an open unresolved debt
        pastUnresolvedCount += 1;
      } else {
        const lCount = [existing.wakeUp, existing.workout, existing.study, existing.journal, existing.hardTask].filter(Boolean).length;
        const lStandard = lCount === 5;
        if (!lStandard && !hasAutopsyRecord(existing)) {
          pastUnresolvedCount += 1;
        }
      }
      checkDate = addDaysToDate(checkDate, 1);
    }
  } else {
    pastUnresolvedCount = allCycleLogs.filter(l => {
      if (log.cycleId && l.cycleId && l.cycleId !== log.cycleId) return false;
      if (l.date >= log.date || l.date >= logicalToday) return false;
      const lCount = [l.wakeUp, l.workout, l.study, l.journal, l.hardTask].filter(Boolean).length;
      const lStandard = lCount === 5;
      if (lStandard || hasAutopsyRecord(l)) return false;
      return true;
    }).length;
  }

  const isLockedDueToPastDebt = log.date === logicalToday && pastUnresolvedCount > 0;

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
    if (isStandard) {
      coachStatusLabel = 'روز استاندارد تثبیت شد' + smTag;
    } else if (statusType === 'burned_unresolved') {
      coachStatusLabel = 'نیازمند کالبدشکافی؛ پرونده روز را ببندید.';
    } else {
      coachStatusLabel = 'پرونده شکست با ثبت کالبدشکافی بسته شد.';
    }
  } else {
    // Is today
    if (isStandard) {
      coachStatusLabel = log.specialMission
        ? 'کمال تعهد با ۵ پایه و ماموریت ویژه ثبت شد.'
        : 'روز استاندارد با ۵ پایه فونداسیون تثبیت شد.';
    } else if (habitsCount === 4) {
      coachStatusLabel = 'فقط ۱ پایه تا استانداردسازی روز فاصله دارید.' + smTag;
    } else if (habitsCount >= 1 && habitsCount <= 3) {
      coachStatusLabel = `${toPersianDigits(5 - habitsCount)} پایه تا استانداردسازی روز باقی مانده است.` + smTag;
    } else {
      coachStatusLabel = 'روز در جریان است؛ ثبت پایه‌های فونداسیون را آغاز کنید.';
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
    needsAutopsy,
    isLockedDueToPastDebt,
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
  const cycleEndDate = cycle.endDate || addDaysToDate(cycle.startDate, 89);
  
  let status: CycleStatusType = 'active';
  let statusLabelFa = 'چرخه فعال';

  // Check overlap with other *active* (non-archived) cycles only.
  // Archived peers must not poison status into overlap_error / «خطای ساختار».
  const otherCycles = allCycles.filter(c => c.id !== cycle.id && !c.isArchived);
  const hasOverlap = otherCycles.some(oc => {
    const ocEnd = oc.endDate || addDaysToDate(oc.startDate, 89);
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
  } else if (logicalToday > cycleEndDate) {
    if (cycle.reportRead) {
      status = 'archived';
      statusLabelFa = 'بایگانی شده';
    } else {
      status = 'ready_for_court';
      statusLabelFa = 'آماده برای قرارگاه بوشیدو';
    }
  } else {
    status = 'active';
    statusLabelFa = 'چرخه فعال';
  }

  // Elapsed and remaining days (capped 0 to 90)
  let elapsedDays = 0;
  if (logicalToday < cycleStartDate) {
    elapsedDays = 0;
  } else if (logicalToday > cycleEndDate) {
    elapsedDays = 90;
  } else {
    elapsedDays = Math.min(90, Math.max(1, daysBetween(cycleStartDate, logicalToday) + 1));
  }
  const remainingDays = Math.max(0, 90 - elapsedDays);

  // Build full synthesized timeline up to logicalToday or cycleEndDate
  // This guarantees absent days (where user didn't log) are accurately recognized as open debts / inactive days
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
  // Today stays open for logging — mirror unresolvedDebtCount's date guard so a
  // morning empty day / same-day autopsy does not inflate inactive/resolved counts.
  const isPastBattleDay = (date: string) => date < logicalToday;
  
  const unresolvedDebtCount = computedList.filter(
    c => isPastBattleDay(c.log.date) && c.computed.statusType === 'burned_unresolved'
  ).length;

  const resolvedDebtCount = computedList.filter(
    c => isPastBattleDay(c.log.date) && c.computed.statusType === 'burned_resolved'
  ).length;

  const burnedDaysCount = unresolvedDebtCount + resolvedDebtCount;

  const inactiveDaysCount = computedList.filter(
    c => isPastBattleDay(c.log.date) && c.computed.habitsCount === 0 && !c.computed.isStandard
  ).length;

  const incompleteDaysCount = computedList.filter(
    c => isPastBattleDay(c.log.date) && c.computed.habitsCount > 0 && !c.computed.isStandard
  ).length;

  const totalScore = computedList.reduce((acc, curr) => acc + curr.computed.score, 0);

  // Discipline Score & Phantom Denominator (Pages 46-47)
  const todayLog = computedList.find(c => c.log.date === logicalToday);
  const isTodayCompleted = todayLog
    ? (todayLog.computed.isStandard || hasAutopsyRecord(todayLog.log))
    : false;

  const validLogs = computedList.filter(c => 
    c.log.date <= logicalToday && (c.log.date < logicalToday || isTodayCompleted)
  );

  const raw_elapsed = (status === 'active') ? (elapsedDays - 1 + (isTodayCompleted ? 1 : 0)) : elapsedDays;
  const evaluated_days = Math.max(0, raw_elapsed);

  const n1 = validLogs.filter(c => c.computed.statusType === 'standard').length;
  const n2 = validLogs.filter(c => c.computed.statusType === 'burned_resolved' && c.computed.habitsCount > 0).length;
  const n3 = validLogs.filter(c => c.computed.statusType === 'burned_resolved' && c.computed.habitsCount === 0).length;
  const n4 = validLogs.filter(c => c.computed.statusType === 'burned_unresolved' && c.computed.habitsCount > 0).length;
  const n5 = validLogs.filter(c => c.computed.statusType === 'burned_unresolved' && c.computed.habitsCount === 0).length;

  const active_valid_count = validLogs.length;
  const missing_days = Math.max(0, evaluated_days - active_valid_count);

  const phantom_denominator = evaluated_days + (0.2 * n3) + (1.5 * n4) + (3.0 * (n5 + missing_days));
  
  let disciplineScore = 1.0;
  if (evaluated_days > 0 && phantom_denominator > 0) {
    disciplineScore = Math.max(0, Math.min(1, n1 / phantom_denominator));
  } else if (evaluated_days === 0) {
    disciplineScore = 1.0;
  }
  const disciplinePercentage = Math.round(disciplineScore * 100);

  let disciplineLevel: DisciplineLevel = 'انضباط آهنین';
  if (status === 'upcoming') {
    disciplineLevel = 'آینده';
  } else if (status === 'overlap_error') {
    disciplineLevel = 'خطای ساختار';
  } else if (disciplineScore >= 0.8) {
    disciplineLevel = 'انضباط آهنین';
  } else if (disciplineScore >= 0.6) {
    disciplineLevel = 'انضباط پایدار';
  } else if (disciplineScore >= 0.4) {
    disciplineLevel = 'انضباط ناپایدار';
  } else {
    disciplineLevel = 'بحران تعهد';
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
    if (item.computed.statusType === 'burned_unresolved' || item.computed.statusType === 'burned_resolved') {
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

  const needsIntervention = status === 'active' && (
    disciplineLevel === 'بحران تعهد' || unresolvedDebtCount >= 2
  );

  const isCourtReady = remainingDays === 0 && unresolvedDebtCount === 0 && logsCount >= 85;

  // Cycle Coach Behavioral Message (OCR Page 50)
  let coachMessage = '';
  if (status === 'overlap_error') {
    coachMessage = 'تداخل تقویمی │ این چرخه با یکی از چرخه‌های دیگر تداخل زمانی دارد.';
  } else if (status === 'upcoming') {
    coachMessage = 'در انتظار آغاز │ این دوره هنوز فعال نشده است.';
  } else if (isCourtReady) {
    coachMessage = 'گزارش میدان نبرد آماده است │ برای دریافت حکم نهایی به دادگاه بوشیدو مراجعه کنید.';
  } else if (remainingDays === 0) {
    coachMessage = 'چرخه منقضی شده │ برای دریافت گزارش نهایی، بررسی‌های باقیمانده را انجام دهید.';
  } else if (disciplineLevel === 'بحران تعهد') {
    coachMessage = 'بحران دیسیپلین │ امتیاز انضباط به پایین‌ترین سطح رسیده است. سریعاً به میدان نبرد برگردید!';
  } else if (unresolvedDebtCount >= 2) {
    coachMessage = `چند پرونده باز │ ${toPersianDigits(unresolvedDebtCount)} روز سوخته هنوز مرور نشده. ثبت امروز باز است؛ مرور اختیاری است.`;
  } else if (unresolvedDebtCount === 1) {
    coachMessage = 'یک پرونده باز │ یک روز سوخته منتظر مرور است. ثبت امروز باز است.';
  } else if (burnedDaysCount > 0 && unresolvedDebtCount === 0 && disciplineLevel !== 'انضباط آهنین') {
    coachMessage = 'دارای پتانسیل جهش │ با تمرکز بیشتر می‌توانید به انضباط آهنین برسید.';
  } else {
    coachMessage = 'انضباط آهنین │ این سطح از تعهد و دیسیپلین را تا پایان چرخه ۹۰ روزه حفظ کن.';
  }

  return {
    cycle,
    status,
    statusLabelFa,
    elapsedDays,
    remainingDays,
    logsCount,
    standardDaysCount,
    burnedDaysCount,
    unresolvedDebtCount,
    resolvedDebtCount,
    inactiveDaysCount,
    incompleteDaysCount,
    totalScore,
    disciplineScore,
    disciplinePercentage,
    disciplineLevel,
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
    needsIntervention,
    isCourtReady,
    coachMessage
  };
}
