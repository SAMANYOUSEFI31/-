import fs from 'fs';
import path from 'path';
import {
  SUPER_ADMIN_PHONE,
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_PASS,
  SUPER_ADMIN_NAME,
  isSuperAdminIdentifier,
  hashPassword,
  allowTestShortcuts
} from '../security.js';

// Prisma client state management (shared across all db modules)
export let prisma: any = null;
export let isPrismaAvailable = false;

export function setPrismaState(client: any, available: boolean) {
  prisma = client;
  isPrismaAvailable = available;
}

function cleanEnvString(val?: string | null): string | null {
  if (!val || typeof val !== 'string') return null;
  const trimmed = val.trim().replace(/^["']|["']$/g, '');
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return null;
  return trimmed;
}

// Harmonize connection string variables for Prisma & Vercel / Neon / Supabase
export function harmonizeDatabaseEnv(): string | null {
  let dbUrl =
    cleanEnvString(process.env.POSTGRES_PRISMA_URL) ||
    cleanEnvString(process.env.DATABASE_URL) ||
    cleanEnvString(process.env.POSTGRES_URL) ||
    cleanEnvString(process.env.POSTGRES_URL_POOLED) ||
    cleanEnvString(process.env.DATABASE_URL_POOLED) ||
    cleanEnvString(process.env.DIRECT_URL) ||
    cleanEnvString(process.env.PG_CONNECTION_STRING) ||
    null;

  let directUrl =
    cleanEnvString(process.env.POSTGRES_URL_NON_POOLING) ||
    cleanEnvString(process.env.DIRECT_URL) ||
    cleanEnvString(process.env.DATABASE_URL_UNPOOLED) ||
    null;

  // Discrete Postgres environment variable synthesis (e.g. Neon, Render, Supabase)
  if (!dbUrl) {
    const host = cleanEnvString(process.env.POSTGRES_HOST || process.env.PGHOST);
    const user = cleanEnvString(process.env.POSTGRES_USER || process.env.PGUSER);
    const pass = cleanEnvString(process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD);
    const db = cleanEnvString(process.env.POSTGRES_DATABASE || process.env.PGDATABASE);
    const port = cleanEnvString(process.env.POSTGRES_PORT || process.env.PGPORT) || '5432';

    if (host && user && db) {
      const auth = pass ? `${encodeURIComponent(user)}:${encodeURIComponent(pass)}` : encodeURIComponent(user);
      dbUrl = `postgresql://${auth}@${host}:${port}/${db}?sslmode=require`;
    }
  }

  // Neon-specific direct URL derivation if directUrl is missing or identical to pooled URL
  if (dbUrl) {
    // If Neon URL lacks sslmode, ensure sslmode=require
    if (dbUrl.includes('neon.tech') && !dbUrl.includes('sslmode=')) {
      dbUrl += dbUrl.includes('?') ? '&sslmode=require' : '?sslmode=require';
    }

    if (!directUrl) {
      if (dbUrl.includes('-pooler.') && dbUrl.includes('neon.tech')) {
        // Derive Neon unpooled directUrl by stripping -pooler
        directUrl = dbUrl.replace('-pooler.', '.');
      } else {
        directUrl = dbUrl;
      }
    }

    process.env.POSTGRES_PRISMA_URL = dbUrl;
    process.env.DATABASE_URL = dbUrl;
    process.env.POSTGRES_URL = dbUrl;
    process.env.POSTGRES_URL_NON_POOLING = directUrl;
    process.env.DIRECT_URL = directUrl;
    process.env.DATABASE_URL_UNPOOLED = directUrl;
  }

  return dbUrl;
}

// Initial environment harmonization at module load time
harmonizeDatabaseEnv();

// In-Memory / File Persistent Store Fallback (Ensures 100% operational guarantee)
export interface DBUser {
  id: string;
  email?: string | null;
  phoneNumber?: string | null;
  name?: string | null;
  passwordHash?: string | null;
  tier: string;
  isVip: boolean;
  isAdmin?: boolean;
  tokenVersion?: number;
  nightOwlCutoffHour?: number;
  accentTheme?: string;
  analyticsOptOut?: boolean;
  vipSince?: string | null;
  vipExpiresAt?: string | null;
  bootcampExpiresAt?: string | null;
  paymentRefId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DBProductEvent {
  id: string;
  userId?: string | null;
  name: string;
  props: Record<string, boolean | number | string>;
  clientTs: string;
  serverTs: string;
  sessionId?: string | null;
  appVersion?: string | null;
}

export interface DBBootcampProgress {
  id: string;
  userId: string;
  programId: string;
  dayIndex: number;
  completed: boolean;
  completedAt?: string | null;
  note?: string | null;
  revision: number;
  lastClientOperationId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DBCycle {
  id: string;
  userId: string;
  title: string;
  startDate: string;
  endDate: string;
  targetTheme?: string | null;
  lengthDays?: number;
  meaningSource?: string;
  customHabitBankId?: string | null;
  customHabitTitle?: string | null;
  customHabitSubtitle?: string | null;
  inheritedStreak: number;
  rules: string[];
  plannedEndDate?: string | null;
  endedEarlyAt?: string | Date | null;
  isArchived: boolean;
  reportRead: boolean;
  verdict?: any;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface DBReview {
  id: string;
  userId: string;
  scope: string;
  cycleId?: string | null;
  goalId?: string | null;
  periodStart: string;
  periodEnd: string;
  decision: string;
  note?: string | null;
  revision: number;
  lastClientOperationId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DBGoal {
  id: string;
  userId: string;
  parentId?: string | null;
  title: string;
  meaning?: string | null;
  dimension?: string | null;
  startDate: string;
  endDate: string;
  status: string;
  endedAt?: string | null;
  revision: number;
  lastClientOperationId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DBGoalHabit {
  id: string;
  userId: string;
  /** DEPRECATED (M2 / ADR-024): origin goal of pre-M2 rows; read only, never written. */
  goalId?: string | null;
  title: string;
  doneDefinition?: string | null;
  minimumVersion?: string | null;
  bankItemId?: string | null;
  bankVersion?: number | null;
  dimension?: string | null;
  /** Optional implementation intention slots (PR-W1); omit when unused. */
  intentionCue?: string | null;
  intentionAction?: string | null;
  intentionObstacle?: string | null;
  intentionFallback?: string | null;
  daysOfWeek: number[];
  archivedAt?: string | null;
  revision: number;
  lastClientOperationId?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A closed counted period [from, untilExclusive) of a link (M2). */
export interface DBLinkPeriod {
  from: string;
  untilExclusive: string;
}

/** M2 / ADR-024: habit ↔ goal link. Unlink is a state, never a row delete. */
export interface DBGoalHabitLink {
  id: string;
  userId: string;
  goalId: string;
  goalHabitId: string;
  countFrom: string;
  unlinkedAt: string | null;
  unlinkedOn: string | null;
  pastPeriods: DBLinkPeriod[];
  revision: number;
  lastClientOperationId?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** M2 / ADR-024: read-only goal → home pillar link (progress read from DailyLog). */
export interface DBGoalPillarLink {
  id: string;
  userId: string;
  goalId: string;
  pillarKey: string;
  countFrom: string;
  unlinkedAt: string | null;
  unlinkedOn: string | null;
  pastPeriods: DBLinkPeriod[];
  revision: number;
  lastClientOperationId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DBGoalCheckin {
  id: string;
  userId: string;
  goalHabitId: string;
  date: string;
  state: string;
  revision: number;
  lastClientOperationId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DBDailyLog {
  id: string;
  userId: string;
  cycleId: string;
  date: string;
  lastClientOperationId?: string | null;
  wakeUp: boolean;
  workout: boolean;
  study: boolean;
  journal: boolean;
  hardTask: boolean;
  specialMission: boolean;
  failureReason?: string | null;
  failureTime?: string | null;
  autopsyNotes?: string | null;
  countermeasure?: string | null;
  aiFeedback?: string | null;
  notes?: string | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export class ConcurrencyConflictError extends Error {
  code = 'CONFLICT' as const;
  entityType: 'CYCLE' | 'DAILY_LOG' | 'GOAL' | 'GOAL_HABIT' | 'GOAL_CHECKIN';
  entityId: string;
  currentRevision: number;
  expectedRevision?: number;

  constructor(options: {
    entityType: 'CYCLE' | 'DAILY_LOG' | 'GOAL' | 'GOAL_HABIT' | 'GOAL_CHECKIN';
    entityId: string;
    currentRevision: number;
    expectedRevision?: number;
    message?: string;
  }) {
    super(options.message || 'Concurrency conflict: record has been modified by another client');
    this.name = 'ConcurrencyConflictError';
    this.code = 'CONFLICT';
    this.entityType = options.entityType;
    this.entityId = options.entityId;
    this.currentRevision = options.currentRevision;
    this.expectedRevision = options.expectedRevision;
  }
}

export class PreconditionRequiredError extends Error {
  code = 'PRECONDITION_REQUIRED' as const;
  entityType: 'CYCLE' | 'DAILY_LOG' | 'GOAL' | 'GOAL_HABIT' | 'GOAL_CHECKIN';
  entityId?: string;

  constructor(options: {
    entityType: 'CYCLE' | 'DAILY_LOG' | 'GOAL' | 'GOAL_HABIT' | 'GOAL_CHECKIN';
    entityId?: string;
    message?: string;
  }) {
    super(options.message || `Precondition Required: expectedRevision must be provided for ${options.entityType}${options.entityId ? ` (${options.entityId})` : ''}.`);
    this.name = 'PreconditionRequiredError';
    this.code = 'PRECONDITION_REQUIRED';
    this.entityType = options.entityType;
    this.entityId = options.entityId;
  }
}

export interface DBOtpCode {
  id: string;
  identifier: string; // Canonical phone number (09XXXXXXXXX)
  purpose: string;
  codeHash: string;
  expiresAt: string;
  verified: boolean;
  attempts: number;
  maxAttempts: number;
  lastSentAt: string;
  consumedAt?: string | null;
  userId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DBSubscriptionStatus = 'PENDING' | 'SUCCESS' | 'FAILED';

export interface DBSubscription {
  id: string;
  userId: string;
  planId: string;
  amount: number;
  authority: string;
  refId?: string | null;
  cardPan?: string | null;
  status: DBSubscriptionStatus;
  description?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocalStore {
  users: DBUser[];
  cycles: DBCycle[];
  dailyLogs: DBDailyLog[];
  otpCodes: DBOtpCode[];
  subscriptions: DBSubscription[];
  bootcampProgress: DBBootcampProgress[];
  productEvents: DBProductEvent[];
  reviews: DBReview[];
  goals: DBGoal[];
  goalHabits: DBGoalHabit[];
  goalCheckins: DBGoalCheckin[];
  goalHabitLinks: DBGoalHabitLink[];
  goalPillarLinks: DBGoalPillarLink[];
}

/**
 * M2 file-store migration (mirror of prisma/migrations/20261211_m2_habit_goal_links):
 * one link per pre-M2 habit (same user as its goal), countFrom = goal.startDate.
 * Idempotent; never removes or rewrites habits, checkins or goals. Returns links added.
 */
export function migrateLocalStoreGoalLinks(store: Partial<LocalStore>): number {
  if (!Array.isArray(store.goalHabitLinks)) store.goalHabitLinks = [];
  if (!Array.isArray(store.goalPillarLinks)) store.goalPillarLinks = [];
  const goals = Array.isArray(store.goals) ? store.goals : [];
  const habits = Array.isArray(store.goalHabits) ? store.goalHabits : [];
  const goalById = new Map(goals.map((g) => [g.id, g]));
  const existing = new Set(store.goalHabitLinks.map((l) => `${l.goalId}::${l.goalHabitId}`));
  let added = 0;
  for (const h of habits) {
    if (!h.goalId) continue;
    const goal = goalById.get(h.goalId);
    if (!goal || goal.userId !== h.userId) continue;
    const key = `${h.goalId}::${h.id}`;
    if (existing.has(key)) continue;
    existing.add(key);
    store.goalHabitLinks.push({
      id: `ghlink_${h.id}`,
      userId: h.userId,
      goalId: h.goalId,
      goalHabitId: h.id,
      countFrom: goal.startDate,
      unlinkedAt: null,
      unlinkedOn: null,
      pastPeriods: [],
      revision: 1,
      lastClientOperationId: null,
      createdAt: h.createdAt,
      updatedAt: h.createdAt,
    });
    added += 1;
  }
  return added;
}

export function getStorageFilePath(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join('/tmp', 'bushido_local_db.json');
  }
  return path.join(process.cwd(), 'bushido_local_db.json');
}

export const DB_FILE_PATH = getStorageFilePath();

export function loadLocalStore(): LocalStore {
  try {
    const primaryPath = getStorageFilePath();
    if (fs.existsSync(primaryPath)) {
      const data = fs.readFileSync(primaryPath, 'utf-8');
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.cycles)) {
          parsed.cycles.forEach((c: any) => {
            if (typeof c.revision !== 'number' || c.revision < 1) c.revision = 1;
          });
        }
        if (Array.isArray(parsed.dailyLogs)) {
          parsed.dailyLogs.forEach((l: any) => {
            if (typeof l.revision !== 'number' || l.revision < 1) l.revision = 1;
          });
        }
      }
      if (!Array.isArray(parsed.bootcampProgress)) parsed.bootcampProgress = [];
      if (!Array.isArray(parsed.productEvents)) parsed.productEvents = [];
      if (!Array.isArray(parsed.reviews)) parsed.reviews = [];
      if (!Array.isArray(parsed.goals)) parsed.goals = [];
      if (!Array.isArray(parsed.goalHabits)) parsed.goalHabits = [];
      if (!Array.isArray(parsed.goalCheckins)) parsed.goalCheckins = [];
      migrateLocalStoreGoalLinks(parsed);
      if (Array.isArray(parsed.cycles)) {
        parsed.cycles.forEach((c: any) => {
          if (typeof c.lengthDays !== 'number') c.lengthDays = 90;
          if (typeof c.meaningSource !== 'string') c.meaningSource = 'user';
        });
      }
      return parsed;
    }
    // Also check cwd fallback if /tmp doesn't have it yet
    const cwdPath = path.join(process.cwd(), 'bushido_local_db.json');
    if (primaryPath !== cwdPath && fs.existsSync(cwdPath)) {
      const data = fs.readFileSync(cwdPath, 'utf-8');
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.cycles)) {
          parsed.cycles.forEach((c: any) => {
            if (typeof c.revision !== 'number' || c.revision < 1) c.revision = 1;
            if (typeof c.lengthDays !== 'number') c.lengthDays = 90;
            if (typeof c.meaningSource !== 'string') c.meaningSource = 'user';
          });
        }
        if (Array.isArray(parsed.dailyLogs)) {
          parsed.dailyLogs.forEach((l: any) => {
            if (typeof l.revision !== 'number' || l.revision < 1) l.revision = 1;
          });
        }
        if (!Array.isArray(parsed.bootcampProgress)) parsed.bootcampProgress = [];
        if (!Array.isArray(parsed.productEvents)) parsed.productEvents = [];
        if (!Array.isArray(parsed.reviews)) parsed.reviews = [];
        if (!Array.isArray(parsed.goals)) parsed.goals = [];
        if (!Array.isArray(parsed.goalHabits)) parsed.goalHabits = [];
        if (!Array.isArray(parsed.goalCheckins)) parsed.goalCheckins = [];
        migrateLocalStoreGoalLinks(parsed);
      }
      return parsed;
    }
  } catch (e) {
    // Silent safe parse fallback
  }
  return {
    users: [],
    cycles: [],
    dailyLogs: [],
    otpCodes: [],
    subscriptions: [],
    bootcampProgress: [],
    productEvents: [],
    reviews: [],
    goals: [],
    goalHabits: [],
    goalCheckins: [],
    goalHabitLinks: [],
    goalPillarLinks: [],
  };
}

export let memoryStore: LocalStore = loadLocalStore();

let hasWarnedReadOnly = false;

export function saveLocalStore() {
  // If Prisma is active and running, we do not write to local JSON file
  if (isPrismaAvailable && prisma) {
    return;
  }

  try {
    const filePath = getStorageFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(memoryStore, null, 2), 'utf-8');
  } catch (e: any) {
    // Avoid spamming serverless logs on EROFS or permissions issues
    if (!hasWarnedReadOnly) {
      hasWarnedReadOnly = true;
      console.warn('[Database] Local file persistence fallback active in RAM (/tmp or read-only filesystem):', e?.message || e);
    }
  }
}

// -------------------------------------------------------------
// Seed initial starter pack for a new user
// -------------------------------------------------------------
export function seedUserData(userId: string): { cycle: DBCycle; logs: DBDailyLog[] } {
  const now = new Date();
  const todayIso = now.toISOString().split('T')[0];

  const addDays = (dStr: string, days: number) => {
    const [y, m, d] = dStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().split('T')[0];
  };

  const cycleStart = addDays(todayIso, -24);
  const cycleEnd = addDays(cycleStart, 89);

  const starterCycle: DBCycle = {
    id: `cycle-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    userId,
    title: 'چرخه ۱ (نمونه) — پایه‌گذاری انضباط روزانه',
    startDate: cycleStart,
    endDate: cycleEnd,
    lengthDays: 90,
    meaningSource: 'user',
    targetTheme: 'ثبات تنظیم خواب و کار عمیق روزانه',
    inheritedStreak: 0,
    rules: [
      'تنظیم خواب طبق برنامهٔ شخصی بدون بهانه‌تراشی',
      'حداقل یک نوبت تحرک یا ورزش در روز',
      'ثبت صادق روز در میدان نبرد',
      'در صورت لغزش، بازگشت با کالبدشکافی اختیاری'
    ],
    isArchived: false,
    reportRead: false,
    revision: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const starterLogs: DBDailyLog[] = [];

  for (let i = 0; i <= 24; i++) {
    const logDate = addDays(cycleStart, i);
    const isToday = logDate === todayIso;

    if (isToday) {
      starterLogs.push({
        id: `log-${userId}-${logDate}`,
        userId,
        cycleId: starterCycle.id,
        date: logDate,
        wakeUp: true,
        workout: true,
        study: true,
        journal: false,
        hardTask: true,
        specialMission: true,
        notes: 'تمرکز بالا روی وظایف روزانه و شروع عالی صبح',
        revision: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    } else if (i === 18) {
      starterLogs.push({
        id: `log-${userId}-${logDate}`,
        userId,
        cycleId: starterCycle.id,
        date: logDate,
        wakeUp: true,
        workout: false,
        study: false,
        journal: true,
        hardTask: false,
        specialMission: false,
        failureReason: 'دلایل شخصی',
        failureTime: 'وسط روز',
        autopsyNotes: 'سفر کاری اضطراری و عدم دسترسی به امکانات عادی.',
        countermeasure: 'حفظ استانداردهای ذهنی و ژورنال‌نویسی شبانه در شرایط بحران.',
        revision: 1,
        createdAt: new Date(Date.now() - (24 - i) * 86400000).toISOString(),
        updatedAt: new Date().toISOString()
      });
    } else if (i === 11) {
      starterLogs.push({
        id: `log-${userId}-${logDate}`,
        userId,
        cycleId: starterCycle.id,
        date: logDate,
        wakeUp: false,
        workout: true,
        study: true,
        journal: true,
        hardTask: false,
        specialMission: false,
        failureReason: 'وقتم رو به خوبی مدیریت نکردم',
        failureTime: 'آخر روز',
        autopsyNotes: 'اتلاف وقت در شبکه‌های اجتماعی در ساعات اولیه صبح باعث به تعویق افتادن کار سخت شد.',
        countermeasure: 'قانون صفر دسترسی: گوشی قبل از ساعت ۹ صبح در اتاق دیگر قفل می‌شود.',
        aiFeedback: 'افت اصلی ناشی از تصمیم‌گیری واکنشی به جای کنشگرانه بوده است.',
        revision: 1,
        createdAt: new Date(Date.now() - (24 - i) * 86400000).toISOString(),
        updatedAt: new Date().toISOString()
      });
    } else {
      starterLogs.push({
        id: `log-${userId}-${logDate}`,
        userId,
        cycleId: starterCycle.id,
        date: logDate,
        wakeUp: true,
        workout: true,
        study: true,
        journal: true,
        hardTask: true,
        specialMission: i % 3 === 0,
        notes: i % 4 === 0 ? 'انرژی و تمرکز فوق‌العاده. تسلط کامل بر زمان.' : undefined,
        revision: 1,
        createdAt: new Date(Date.now() - (24 - i) * 86400000).toISOString(),
        updatedAt: new Date().toISOString()
      });
    }
  }

  return { cycle: starterCycle, logs: starterLogs };
}

// -------------------------------------------------------------
// Initialize Default Admin & Test Users
// -------------------------------------------------------------
// -------------------------------------------------------------
// Initialize Default Admin & Test Users
// -------------------------------------------------------------
export function ensureDefaultAdminAndUsers() {
  if (!allowTestShortcuts()) {
    return;
  }

  const nowStr = new Date().toISOString();
  const nextYearStr = new Date(Date.now() + 365 * 86400000).toISOString();

  // بدون رمز ادمین معتبر در env، seed ادمین انجام نشود
  if (!SUPER_ADMIN_PASS || String(SUPER_ADMIN_PASS).trim().length < 8) {
    console.warn('[Database] SUPER_ADMIN_PASS خالی یا کوتاه است؛ seed ادمین انجام نشد.');
  }

  const adminHashedPass =
    SUPER_ADMIN_PASS && String(SUPER_ADMIN_PASS).trim().length >= 8
      ? hashPassword(SUPER_ADMIN_PASS)
      : null;

  // 1. Master Admin فقط وقتی SUPER_ADMIN_PASS تنظیم شده باشد
  const existingAdmin = memoryStore.users.find(
    (u) =>
      u.id === 'admin-master-001' ||
      u.phoneNumber === SUPER_ADMIN_PHONE ||
      u.email === SUPER_ADMIN_EMAIL
  );

  if (adminHashedPass && !existingAdmin) {
    const adminUser: DBUser = {
      id: 'admin-master-001',
      email: SUPER_ADMIN_EMAIL || null,
      phoneNumber: SUPER_ADMIN_PHONE || null,
      name: SUPER_ADMIN_NAME,
      passwordHash: adminHashedPass,
      tier: 'vip_samurai',
      isVip: true,
      isAdmin: true,
      nightOwlCutoffHour: 4,
      accentTheme: 'amber',
      vipSince: nowStr,
      vipExpiresAt: nextYearStr,
      paymentRefId: 'REF-ADMIN-MASTER-001',
      createdAt: nowStr,
      updatedAt: nowStr
    };
    memoryStore.users.unshift(adminUser);
  } else if (adminHashedPass && existingAdmin) {
    existingAdmin.id = 'admin-master-001';
    if (SUPER_ADMIN_PHONE) existingAdmin.phoneNumber = SUPER_ADMIN_PHONE;
    if (SUPER_ADMIN_EMAIL) existingAdmin.email = SUPER_ADMIN_EMAIL;
    existingAdmin.name = SUPER_ADMIN_NAME;
    existingAdmin.passwordHash = adminHashedPass;
    existingAdmin.isAdmin = true;
    existingAdmin.isVip = true;
    existingAdmin.tier = 'vip_samurai';
    if (!existingAdmin.vipExpiresAt) existingAdmin.vipExpiresAt = nextYearStr;
  }

  // 2. کاربر تست (برای محیط توسعه / ALLOW_TEST_SHORTCUTS)
  const testHashedPass = hashPassword('test1234');
  const existingTestUser = memoryStore.users.find(
    (u) => u.id === 'test-user-001' || u.email === 'test@bushido.app'
  );
  if (!existingTestUser) {
    const testUser: DBUser = {
      id: 'test-user-001',
      email: 'test@bushido.app',
      phoneNumber: '09121111111',
      name: 'کاربر آزمایشی بوشیدو (دید کاربر)',
      passwordHash: testHashedPass,
      tier: 'free',
      isVip: false,
      isAdmin: false,
      nightOwlCutoffHour: 4,
      accentTheme: 'emerald',
      vipSince: null,
      vipExpiresAt: null,
      paymentRefId: null,
      createdAt: nowStr,
      updatedAt: nowStr
    };
    memoryStore.users.push(testUser);
    const testSeed = seedUserData(testUser.id);
    memoryStore.cycles.push(testSeed.cycle);
    memoryStore.dailyLogs.push(...testSeed.logs);
  } else {
    if (!existingTestUser.passwordHash) {
      existingTestUser.passwordHash = testHashedPass;
    }
  }

  saveLocalStore();
}

// Seed فقط از server.ts یا initializeDatabase صدا زده می‌شود — اینجا خودکار اجرا نشود
