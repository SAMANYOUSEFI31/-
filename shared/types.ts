export type HabitKey = 'wakeUp' | 'workout' | 'study' | 'journal' | 'hardTask';

export interface HabitDef {
  key: HabitKey;
  title: string;
  titleFa: string;
  subtitleFa: string;
  iconName: string;
  color: string;
}

export type FailureReason = 
  | 'وقتم رو به خوبی مدیریت نکردم'
  | 'نیمه‌کاره رها کردم'
  | 'بی‌برنامه بودم'
  | 'دلایل شخصی'
  | '';

export type FailureTime = 
  | 'اول روز'
  | 'وسط روز'
  | 'آخر روز'
  | '';

export type DayStatusType = 
  | 'standard'          // تعهد کامل | پایه‌ها اجرا شد
  | 'incomplete' // روز ناقص بدون مرور (legacy key; S2b: not debt)
  | 'reviewed'  // روز ناقص مرور‌شده (کالبدشکافی؛ بنفش)
  | 'unlogged'; // گذشته بدون ردیف واقعی — L2؛ L1 = unlogged

/** L1 day truth. Derived; never stored as a closed 3-value enum. */
export type L1DayTruth = 'completed' | 'missed' | 'unlogged' | 'open';

export type CycleStatusType = 
  | 'active'            // ⚡ چرخه فعال
  | 'upcoming'          // ⏳ چرخه آینده
  | 'ready_for_court'   // period over, cycle-end review pending (ADR-025)
  | 'archived'          // 📦 بایگانی شده
  | 'overlap_error';    // ⚠️ تداخل تقویمی

export interface DailyLog {
  id: string;
  cycleId: string;
  date: string; // YYYY-MM-DD
  createdAt?: string;
  isSynced?: boolean; // نشانگر همگام‌سازی ابری آفلاین به آنلاین
  revision?: number;
  /** Presentation-only: past day with no real DailyLog row (unlogged ≠ failure). */
  isVirtual?: boolean;
  /** Pending offline write for this date — UI shows syncing, never unlogged. */
  isSyncing?: boolean;
  
  // Foundation 5 Core Habits (DB keys stable; UI labels from FOUNDATION_HABITS / resolveFoundationHabits)
  wakeUp: boolean;     // تنظیم خواب
  workout: boolean;    // ورزش روزانه
  study: boolean;      // مطالعه
  journal: boolean;    // ژورنال‌نویسی
  hardTask: boolean;   // عادت پنجم (slot id kept as hardTask)
  
  // Goal-aligned daily action toward the cycle theme (mastery path to 10/10)
  specialMission: boolean;
  
  // Failure Layer (کالبدشکافی شکست)
  failureReason?: FailureReason;
  failureTime?: FailureTime;
  autopsyNotes?: string;    // یادداشت‌های ریشه‌یابی
  countermeasure?: string;  // قانون مقابله و استراتژی فردا
  aiFeedback?: string;      // تحلیل اختصاصی هوش مصنوعی

  // Daily reflection notes
  notes?: string;
}

export interface CycleVerdict {
  verdict: string;
  grade: 'A+' | 'A' | 'B' | 'C' | 'F';
  senseiNotes: string;
  strengths: string[];
  weaknesses: string[];
  bushidoSealDate: string;
  tacticalPlanForNextCycle: string;
}

export interface Cycle {
  id: string;
  title: string;          // مثلا: چرخه‌ ۱ - احیای اراده و دیسیپلین آهنین
  startDate: string;      // YYYY-MM-DD
  endDate: string;        // YYYY-MM-DD (startDate + lengthDays - 1)
  /** معنا یا چرایی چرخه (Home). واژه «هدف» برای Goals رزرو است. */
  targetTheme: string;
  /** 30 | 90; omit/legacy treated as 90 via resolveCycleLengthDays. */
  lengthDays?: number;
  /** Always authored (`user`); no migrated-default fingerprint path. */
  meaningSource?: string;
  customHabitBankId?: string | null;
  /** User-defined title for the 5th foundation habit (hardTask logging slot). */
  customHabitTitle?: string;
  /** Optional short standard for the custom habit. */
  customHabitSubtitle?: string;
  rules?: string[];       // میثاق‌نامه اختصاصی
  inheritedStreak?: number; // استریک به ارث رسیده از چرخه‌های قبل
  /** Planned last day kept when the cycle ends early (ADR-023 §4); restored on unarchive. */
  plannedEndDate?: string | null;
  /** ISO moment the user confirmed an early end; null when the cycle ran its full period. */
  endedEarlyAt?: string | null;
  isArchived?: boolean;
  reportRead?: boolean;   // چک‌پوینت تأیید گزارش
  verdict?: CycleVerdict;
  isSynced?: boolean;     // نشانگر همگام‌سازی ابری آفلاین به آنلاین
  revision?: number;
}

/** Payload for creating a cycle (keeps call sites typed). */
export interface CreateCycleInput {
  title: string;
  startDate: string;
  targetTheme: string;
  lengthDays?: number;
  meaningSource?: string;
  customHabitTitle?: string;
  customHabitSubtitle?: string;
  customHabitBankId?: string | null;
}

/** Decision-bearing review row (weekly Home in S2; goal_end/cycle_end later). */
export interface Review {
  id: string;
  userId?: string;
  scope: 'weekly' | 'goal_end' | 'cycle_end' | string;
  cycleId?: string | null;
  goalId?: string | null;
  periodStart: string;
  periodEnd: string;
  decision: string;
  note?: string | null;
  revision?: number;
  lastClientOperationId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  isSynced?: boolean;
}

/** Hierarchical goal (S3). Max depth 2; Home scoring unaffected. */
export interface Goal {
  id: string;
  userId?: string;
  parentId?: string | null;
  title: string;
  meaning?: string | null;
  dimension?: string | null;
  startDate: string;
  endDate: string;
  status: 'active' | 'completed' | 'stopped' | 'archived' | string;
  endedAt?: string | null;
  revision?: number;
  lastClientOperationId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  isSynced?: boolean;
}

export interface GoalHabit {
  id: string;
  userId?: string;
  /** DEPRECATED (M2 / ADR-024): origin goal of pre-M2 rows. Goals reach habits via links. */
  goalId?: string | null;
  title: string;
  doneDefinition?: string | null;
  minimumVersion?: string | null;
  bankItemId?: string | null;
  bankVersion?: number | null;
  dimension?: string | null;
  /** Optional implementation intention (PR-W1). Not scored; Goals UI only. */
  intentionCue?: string | null;
  intentionAction?: string | null;
  intentionObstacle?: string | null;
  intentionFallback?: string | null;
  /** JS getDay() 0-6 (D3). */
  daysOfWeek: number[];
  archivedAt?: string | null;
  /** Archive history: [from, untilExclusive); untilExclusive null = archived now. */
  archivedPeriods?: Array<{ from: string; untilExclusive: string | null }>;
  revision?: number;
  lastClientOperationId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  isSynced?: boolean;
}

/** M2 / ADR-024: one counted period [from, untilExclusive). */
export interface GoalLinkPeriod {
  from: string;
  untilExclusive: string;
}

/** M2 / ADR-024: habit ↔ goal link. Unlink is a state; Undo = link again. */
export interface GoalHabitLink {
  id?: string;
  userId?: string;
  goalId: string;
  goalHabitId: string;
  countFrom: string;
  unlinkedAt: string | null;
  unlinkedOn: string | null;
  pastPeriods: GoalLinkPeriod[];
  revision?: number;
  createdAt?: string;
  updatedAt?: string;
  isSynced?: boolean;
}

/** M2 / ADR-024: read-only goal → home pillar link (progress read from DailyLog). */
export interface GoalPillarLink {
  id?: string;
  userId?: string;
  goalId: string;
  pillarKey: HabitKey;
  countFrom: string;
  unlinkedAt: string | null;
  unlinkedOn: string | null;
  pastPeriods: GoalLinkPeriod[];
  revision?: number;
  createdAt?: string;
  updatedAt?: string;
  isSynced?: boolean;
}

export interface GoalCheckin {
  id: string;
  userId?: string;
  goalHabitId: string;
  date: string;
  state: 'done' | 'missed' | string;
  revision?: number;
  lastClientOperationId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  isSynced?: boolean;
}

export interface SystemSettings {
  id: string;
  platformName: string;
  centralEngineName: string;
  allTimeMaxStreak: number;
  allTimeMaxScore: number;
  allTimeMaxStandardDays: number;
  nightOwlCutoffHour: number; // 4 am default logical day cutoff
  accentTheme?: AccentTheme;
}

export interface VulnerableHabit {
  key: HabitKey;
  titleFa: string;
  ratePct: number;
  successCount: number;
  totalEvaluated: number;
  icon: string;
}

export interface CycleMetrics {
  cycle: Cycle;
  status: CycleStatusType;
  statusLabelFa: string;
  elapsedDays: number;
  remainingDays: number;
  logsCount: number;
  standardDaysCount: number;
  /** Past incomplete days without optional autopsy review. */
  incompleteUnresolvedCount: number;
  /** Reviewed incomplete days (optional autopsy closed; violet). */
  incompleteReviewedCount: number;
  inactiveDaysCount: number;
  /** Past days with no real log row (unlogged). Subset of inactive when H=0 virtual. */
  unloggedDaysCount: number;
  /** Past real non-standard days (honest incomplete; reviewed or not). */
  incompleteDaysCount: number;
  totalScore: number;
  /** Closed days used by overview rates; 0 = no rate may be shown (ADR-023 §5). */
  evaluatedDays: number;
  /** Eligible closed days: the adherence denominator. Unlogged days stay in this count. */
  eligibleDaysCount: number;
  /** standardDaysCount / eligibleDaysCount; null when no eligible day exists. */
  cycleAdherenceRate: number | null;
  /** Days from the latest miss/unlogged until the next completed day; null if none. */
  returnAfterMissDays: number | null;
  
  // Streaks
  pureStreak: number;            // خالص این چرخه
  maxPureStreak: number;         // رکورد خالص این چرخه
  inheritedStreak: number;       // ارث از چرخه‌های قبل
  globalLiveStreak: number;      // سراسری زنده
  maxGlobalStreak: number;       // بیشترین استریک سراسری این چرخه
  
  // Failure streaks
  maxFailureRun: number;         // طولانی‌ترین سقوط متوالی
  maxInactiveRun: number;        // طولانی‌ترین انفعال متوالی
  maxIncompleteRun: number;      // بیشترین تلاش ناموفق متوالی
  
  // Analysis
  dominantFailureReason: string;
  dominantFailureTime: string;
  vulnerableHabits: VulnerableHabit[];
  isCourtReady: boolean;
  coachMessage: string;
}

export interface DailyComputed {
  isStandard: boolean;
  habitsCount: number;
  score: number;
  statusType: DayStatusType;
  /** L1: completed / missed / unlogged stay separate. Today in progress is open. */
  l1Truth: L1DayTruth;
  needsAutopsy: boolean;
  coachStatusLabel: string;
  displayScore: string;
  displayProgressBlocks: string;
}

// User and Subscription Types
export type UserSubscriptionTier = 'free' | 'bootcamp' | 'vip_samurai';

export type AccentTheme = 'amber' | 'emerald' | 'crimson' | 'cyan';

export interface UserProfile {
  id: string;
  name: string;
  email?: string;
  phoneNumber?: string;
  tier: UserSubscriptionTier;
  isVip: boolean;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  vipSince?: string;
  vipExpiresAt?: string;
  /** Prepaid Bootcamp monthly entitlement expiry (ISO). VIP also unlocks Bootcamp while active. */
  bootcampExpiresAt?: string;
  paymentRefId?: string;
  activeCycleLimit: number;
  nightOwlCutoffHour?: number;
  accentTheme?: AccentTheme;
  /** When true, product analytics events are not sent (D1). Default false = events on. */
  analyticsOptOut?: boolean;
  /** Server dataset generation; queued CREATE_* from an older generation is rejected after reset. */
  datasetGeneration?: number;
}

export interface AuthState {
  isAuthenticated: boolean;
  token: string | null;
  user: UserProfile | null;
}

export type AdminSubTab = 'analytics' | 'users' | 'subscriptions';

export interface AdminUserItem {
  id: string;
  name: string;
  email?: string | null;
  phoneNumber?: string | null;
  tier: string;
  isVip: boolean;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  vipSince?: string | null;
  vipExpiresAt?: string | null;
  paymentRefId?: string | null;
  cyclesCount: number;
  logsCount: number;
  subscriptionsCount: number;
  createdAt: string;
}

export type SubscriptionStatus = 'PENDING' | 'SUCCESS' | 'FAILED';

export interface AdminSubscriptionItem {
  id: string;
  userId: string;
  planId: string;
  amount: number;
  authority: string;
  refId?: string | null;
  cardPan?: string | null;
  status: SubscriptionStatus;
  description?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  totalVipUsers: number;
  totalCycles: number;
  totalDailyLogs: number;
  totalSubscriptions: number;
  totalRevenueToman: number;
  databaseMode: string;
}

/** S5 discipline-loop KPIs from GET /api/admin/discipline-kpis */
export interface DisciplineKpis {
  range: '7d' | '30d' | '90d' | '1y' | 'all';
  rangeDays: number | null;
  timezone: string;
  computedAt: string;
  time_to_first_tick: { n: number; value: number | null; unit: string };
  ticks_in_first_7_days: { n: number; value: number | null; unit: string };
  return_48h_after_miss: { n: number; value: number | null; unit: string };
  review_decided_vs_shown: {
    weekly: { shown: number; decided: number; rate: number | null };
    goal_end: { shown: number; decided: number; rate: number | null };
  };
  goals_per_active_user: { n: number; value: number | null; unit: string };
  habits_per_goal: { n: number; value: number | null; unit: string };
  bank_vs_custom_ratio: {
    bank: number;
    custom: number;
    bankShare: number | null;
    n: number;
  };
  goal_with_parent_rate: { n: number; value: number | null; unit: string };
  unlogged_resolution_mix: {
    edited: number;
    absent: number;
    later: number;
    other: number;
    n: number;
  };
  goal_habit_vs_home_habit_tick_counts: {
    homeTicks: number;
    goalTicks: number;
    n: number;
  };
  dimension_distribution: { key: string; count: number }[];
  ticks_by_hour_bucket: { hour: number; home: number; goal: number; n: number }[];
}

export interface SubscriptionPlan {
  id: string;
  title: string;
  titleFa: string;
  priceToman: number;
  formattedPrice: string;
  durationMonths: number;
  durationDays?: number;
  badgeFa: string;
  features: string[];
  isPopular?: boolean;
  tier?: UserSubscriptionTier;
}

export interface PaymentRequestResponse {
  status: number; // 100 = success in Zarinpal
  authority: string;
  paymentUrl: string;
  feeType?: string;
  amount: number;
  description: string;
}

export interface SystemState {
  cycles: Cycle[];
  logs: DailyLog[];
  settings: SystemSettings;
  userProfile: UserProfile;
}

export interface PaymentVerifyResponse {
  status: number; // 100 = verified, 101 = already verified
  refId: string;
  cardPan?: string;
  message: string;
  tier: UserSubscriptionTier;
}

export type OfflineMutationType = 
  | 'UPDATE_LOG' 
  | 'UPDATE_CYCLE' 
  | 'CREATE_CYCLE' 
  | 'DELETE_CYCLE'
  | 'CREATE_REVIEW'
  | 'CREATE_GOAL'
  | 'UPDATE_GOAL'
  | 'ARCHIVE_GOAL'
  | 'CREATE_GOAL_HABIT'
  | 'UPDATE_GOAL_HABIT'
  | 'UPSERT_GOAL_CHECKIN'
  | 'DELETE_GOAL_CHECKIN'
  | 'LINK_GOAL_HABIT'
  | 'UNLINK_GOAL_HABIT'
  | 'LINK_GOAL_PILLAR'
  | 'UNLINK_GOAL_PILLAR'
  | 'UPDATE_PROFILE'
  | 'UPDATE_SETTINGS';

export type ReplayFailureClassification =
  | 'SUCCESS'
  | 'AUTH_REQUIRED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'CONFLICT_DEFERRED'
  | 'PRECONDITION_REQUIRED'
  | 'RATE_LIMITED'
  | 'SERVER_RETRYABLE'
  | 'NETWORK_ERROR'
  | 'ENTITY_MISSING'
  | 'UNKNOWN_MUTATION'
  | 'INVALID_SUCCESS_RESPONSE';

export interface OfflineQueueItem {
  id: string;
  ownerId: string; // Canonical user ID (e.g. 'admin-master-001', 'user-123') or 'guest'
  type: OfflineMutationType;
  payload: any;
  timestamp: number;
  expectedRevision?: number;
  retryCount?: number;
  nextRetryAt?: number;
  lastError?: string;
  classification?: ReplayFailureClassification;
  dedupKey?: string;
  inFlight?: boolean;
  persisted?: boolean;
  parentOperationId?: string;
}

export type ConflictType = 'CONCURRENCY_CONFLICT' | 'PRECONDITION_REQUIRED';

export interface ClientConflictMetadata {
  id: string;
  recordKind?: 'CLIENT_CONFLICT_RECORD';
  ownerId: string;
  entityType: 'CYCLE' | 'DAILY_LOG' | 'USER_PROFILE' | 'SYSTEM_SETTINGS' | string;
  entityId: string;
  mutationType: OfflineMutationType;
  conflictType: ConflictType;
  statusCode: 409 | 428;
  timestamp: number;
  detectedTimestamp?: number;
  operationId?: string;
  expectedRevision?: number;
  currentRevision?: number;
  messageFa?: string;
  dedupKey?: string;
  sanitizedMutationIntent?: any;
  clientPayload?: any;
  isLegacyInferred?: boolean;
  status?: 'RECORDED' | 'ALREADY_RECORDED';
}

export interface RecordConflictInput {
  id?: string;
  operationId?: string;
  mutationType: OfflineMutationType;
  entityType: 'CYCLE' | 'DAILY_LOG' | string;
  entityId: string;
  conflictType: ConflictType;
  statusCode: 409 | 428;
  expectedRevision?: number;
  currentRevision?: number;
  messageFa?: string;
  clientPayload?: any;
  sanitizedMutationIntent?: any;
  dedupKey?: string;
  timestamp?: number;
  detectedTimestamp?: number;
}

