import {
  memoryStore,
  ensureDefaultAdminAndUsers as baseEnsureDefaultAdminAndUsers,
  setPrismaState as baseSetPrismaState,
  harmonizeDatabaseEnv
} from './base.js';
import {
  SUPER_ADMIN_PHONE,
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_PASS,
  SUPER_ADMIN_NAME,
  hashPassword,
  allowTestShortcuts,
  requiresDurableDatabase
} from '../config/security.js';

import { DEFAULT_NIGHT_OWL_CUTOFF_HOUR } from '../../shared/utils/dateUtils.js';
import * as usersModule from './users.js';
import * as cyclesModule from './cycles.js';
import * as logsModule from './logs.js';
import * as subsModule from './subscriptions.js';
import * as otpModule from './otp.js';
import * as eventsModule from './events.js';
import * as reviewsModule from './reviews.js';
import * as goalsModule from './goals.js';
import * as goalLinksModule from './goalLinks.js';
import * as analyticsKpisModule from './analyticsKpis.js';
import * as resetDataModule from './resetData.js';
import * as adminListsModule from './adminLists.js';
import * as syncCursorModule from './syncCursor.js';

export let prisma: any = null;
export let isPrismaAvailable = false;

export function isRunningOnVercel(): boolean {
  return Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.NOW_REGION);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function setPrismaState(client: any, available: boolean): void {
  prisma = client;
  isPrismaAvailable = available;
  baseSetPrismaState(client, available);
}

/**
 * Validates whether authoritative database persistence is ready.
 * In production: strictly requires connected PostgreSQL Prisma instance.
 * In dev/test: local file / memory persistence is acceptable.
 */
export function isDatabaseReady(): boolean {
  if (requiresDurableDatabase()) {
    return Boolean(isPrismaAvailable && prisma);
  }
  return true;
}

/**
 * Asserts that database persistence is available in the current environment.
 * Throws sanitized 503 SERVICE_UNAVAILABLE error in production if Prisma is down.
 */
export function assertPersistenceAvailable(operationName?: string): void {
  if (requiresDurableDatabase() && (!isPrismaAvailable || !prisma)) {
    const err: any = new Error(
      `Database persistence unavailable in a deployed environment${operationName ? ` (${operationName})` : ''}. Authoritative PostgreSQL datasource required.`
    );
    err.code = 'SERVICE_UNAVAILABLE';
    err.statusCode = 503;
    throw err;
  }
}

export async function ensurePrismaAdmin(): Promise<void> {
  if (!isPrismaAvailable || !prisma) return;
  if (!SUPER_ADMIN_PASS || String(SUPER_ADMIN_PASS).trim().length < 8) return;

  try {
    const adminHashedPass = hashPassword(SUPER_ADMIN_PASS);
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { id: 'admin-master-001' },
          ...(SUPER_ADMIN_PHONE ? [{ phoneNumber: SUPER_ADMIN_PHONE }] : []),
          ...(SUPER_ADMIN_EMAIL ? [{ email: SUPER_ADMIN_EMAIL }] : [])
        ]
      }
    });

    const nextYear = new Date(Date.now() + 365 * 86400000);

    if (!existing) {
      await prisma.user.create({
        data: {
          id: 'admin-master-001',
          email: SUPER_ADMIN_EMAIL || null,
          phoneNumber: SUPER_ADMIN_PHONE || null,
          name: SUPER_ADMIN_NAME,
          passwordHash: adminHashedPass,
          isAdmin: true,
          nightOwlCutoffHour: DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
          accentTheme: 'amber',
          passPlanId: 'cycle_pass_annual',
          passExpiresAt: nextYear,
          paymentRefId: 'REF-ADMIN-MASTER-001'
        }
      });
      console.log('[Database] Seeded Super Admin user in PostgreSQL datasource.');
    } else {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          passwordHash: adminHashedPass,
          isAdmin: true,
          name: SUPER_ADMIN_NAME,
          ...(existing.passExpiresAt ? {} : { passPlanId: 'cycle_pass_annual', passExpiresAt: nextYear })
        }
      });
    }
  } catch (err: any) {
    console.warn('[Database] ensurePrismaAdmin notice:', err?.message || err);
  }
}

export async function initializeDatabase(): Promise<void> {
  const dbConnectionString = harmonizeDatabaseEnv();
  const onVercel = isRunningOnVercel();

  const isLocalhost =
    !!dbConnectionString &&
    (dbConnectionString.includes('localhost') ||
     dbConnectionString.includes('127.0.0.1') ||
     dbConnectionString.includes('0.0.0.0'));

  if (onVercel && isLocalhost) {
    console.warn('[Database] Localhost Postgres connection string detected in Vercel serverless environment. Skipping connection attempt to unavailable local daemon.');
  }

  // On Vercel / serverless, never attempt to connect to localhost Postgres
  if (dbConnectionString && !(onVercel && isLocalhost)) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const mod = await import('@prisma/client');
        prisma = new mod.PrismaClient({
          log: ['error', 'warn']
        });
        await prisma.$connect();
        isPrismaAvailable = true;
        setPrismaState(prisma, true);
        console.log('[Database] PostgreSQL connected via Prisma datasource.');
        
        // Ensure master admin is configured in PostgreSQL
        await ensurePrismaAdmin();
        break;
      } catch (err: any) {
        console.warn(`[Database] Prisma connection attempt ${attempt} notice:`, err?.message || err);
        if (prisma) {
          try { await prisma.$disconnect(); } catch {}
          prisma = null;
        }
        isPrismaAvailable = false;
        setPrismaState(null, false);
        if (attempt < 3) await wait(300 * attempt);
      }
    }
  } else {
    if (!requiresDurableDatabase()) {
      console.log('[Database] Running in self-hosted persistent file/memory database mode.');
    }
  }

  // Fallback handling
  if (!isPrismaAvailable) {
    setPrismaState(null, false);
    if (requiresDurableDatabase()) {
      // In production: NEVER silently fall back to memory or local JSON storage.
      throw new Error('Production database initialization failed: PostgreSQL datasource required.');
    }
    if (allowTestShortcuts()) {
      baseEnsureDefaultAdminAndUsers();
    }
  }
}

export async function closeDatabase(): Promise<void> {
  if (prisma) {
    try { await prisma.$disconnect(); } catch {}
    prisma = null;
    isPrismaAvailable = false;
    setPrismaState(null, false);
  }
}

export function ensureDefaultAdminAndUsers(): void {
  if (requiresDurableDatabase()) {
    return;
  }
  return baseEnsureDefaultAdminAndUsers();
}

export {
  memoryStore,
  ConcurrencyConflictError,
  PreconditionRequiredError
} from './base.js';
export type { DBSubscriptionStatus, DBSubscription } from './base.js';

// Wrapped database operations ensuring production fail-closed persistence
export const normalizeIdentifier = usersModule.normalizeIdentifier;

export async function findUserById(...args: Parameters<typeof usersModule.findUserById>) {
  assertPersistenceAvailable('findUserById');
  return usersModule.findUserById(...args);
}

export async function findUserByPhoneNumber(...args: Parameters<typeof usersModule.findUserByPhoneNumber>) {
  assertPersistenceAvailable('findUserByPhoneNumber');
  return usersModule.findUserByPhoneNumber(...args);
}

export async function findUserByIdentifier(...args: Parameters<typeof usersModule.findUserByIdentifier>) {
  assertPersistenceAvailable('findUserByIdentifier');
  return usersModule.findUserByIdentifier(...args);
}

export async function createUser(...args: Parameters<typeof usersModule.createUser>) {
  assertPersistenceAvailable('createUser');
  return usersModule.createUser(...args);
}

export async function updateUser(...args: Parameters<typeof usersModule.updateUser>) {
  assertPersistenceAvailable('updateUser');
  return usersModule.updateUser(...args);
}

export async function deleteUser(...args: Parameters<typeof usersModule.deleteUser>) {
  assertPersistenceAvailable('deleteUser');
  return usersModule.deleteUser(...args);
}

export async function adminListUsers(...args: Parameters<typeof adminListsModule.adminListUsers>) {
  assertPersistenceAvailable('adminListUsers');
  return adminListsModule.adminListUsers(...args);
}

export async function adminUpdateUser(...args: Parameters<typeof usersModule.adminUpdateUser>) {
  assertPersistenceAvailable('adminUpdateUser');
  return usersModule.adminUpdateUser(...args);
}

export async function adminCreateTestUser(...args: Parameters<typeof usersModule.adminCreateTestUser>) {
  assertPersistenceAvailable('adminCreateTestUser');
  return usersModule.adminCreateTestUser(...args);
}

export async function claimFreeSeason(...args: Parameters<typeof usersModule.claimFreeSeason>) {
  assertPersistenceAvailable('claimFreeSeason');
  return usersModule.claimFreeSeason(...args);
}

export async function releaseFreeSeason(...args: Parameters<typeof usersModule.releaseFreeSeason>) {
  assertPersistenceAvailable('releaseFreeSeason');
  return usersModule.releaseFreeSeason(...args);
}

// Cycles
export async function getUserCycles(...args: Parameters<typeof cyclesModule.getUserCycles>) {
  assertPersistenceAvailable('getUserCycles');
  return cyclesModule.getUserCycles(...args);
}

export async function getCycleById(...args: Parameters<typeof cyclesModule.getCycleById>) {
  assertPersistenceAvailable('getCycleById');
  return cyclesModule.getCycleById(...args);
}

export async function createCycle(...args: Parameters<typeof cyclesModule.createCycle>) {
  assertPersistenceAvailable('createCycle');
  return cyclesModule.createCycle(...args);
}

export async function updateCycle(...args: Parameters<typeof cyclesModule.updateCycle>) {
  assertPersistenceAvailable('updateCycle');
  return cyclesModule.updateCycle(...args);
}

export async function archiveCycle(...args: Parameters<typeof cyclesModule.archiveCycle>) {
  assertPersistenceAvailable('archiveCycle');
  return cyclesModule.archiveCycle(...args);
}

export async function restoreCycle(...args: Parameters<typeof cyclesModule.restoreCycle>) {
  assertPersistenceAvailable('restoreCycle');
  return cyclesModule.restoreCycle(...args);
}

export async function deleteCycle(...args: Parameters<typeof cyclesModule.deleteCycle>) {
  assertPersistenceAvailable('deleteCycle');
  return cyclesModule.deleteCycle(...args);
}

// Logs
export async function getUserDailyLogs(...args: Parameters<typeof logsModule.getUserDailyLogs>) {
  assertPersistenceAvailable('getUserDailyLogs');
  return logsModule.getUserDailyLogs(...args);
}

export async function getDailyLogById(...args: Parameters<typeof logsModule.getDailyLogById>) {
  assertPersistenceAvailable('getDailyLogById');
  return logsModule.getDailyLogById(...args);
}

export async function getDailyLogByDate(...args: Parameters<typeof logsModule.getDailyLogByDate>) {
  assertPersistenceAvailable('getDailyLogByDate');
  return logsModule.getDailyLogByDate(...args);
}

export async function upsertDailyLog(...args: Parameters<typeof logsModule.upsertDailyLog>) {
  assertPersistenceAvailable('upsertDailyLog');
  return logsModule.upsertDailyLog(...args);
}

export async function updateDailyLog(...args: Parameters<typeof logsModule.updateDailyLog>) {
  assertPersistenceAvailable('updateDailyLog');
  return logsModule.updateDailyLog(...args);
}

export async function deleteDailyLog(...args: Parameters<typeof logsModule.deleteDailyLog>) {
  assertPersistenceAvailable('deleteDailyLog');
  return logsModule.deleteDailyLog(...args);
}

export async function deleteDailyLogByDate(...args: Parameters<typeof logsModule.deleteDailyLogByDate>) {
  assertPersistenceAvailable('deleteDailyLogByDate');
  return logsModule.deleteDailyLogByDate(...args);
}

export const clearDailyLogOperationIds = logsModule.clearDailyLogOperationIds;

// Subscriptions
export const mapPrismaSubscription = subsModule.mapPrismaSubscription;

export async function createSubscriptionRecord(...args: Parameters<typeof subsModule.createSubscriptionRecord>) {
  assertPersistenceAvailable('createSubscriptionRecord');
  return subsModule.createSubscriptionRecord(...args);
}

export async function completeSubscription(...args: Parameters<typeof subsModule.completeSubscription>) {
  assertPersistenceAvailable('completeSubscription');
  return subsModule.completeSubscription(...args);
}

export async function markSubscriptionFailed(...args: Parameters<typeof subsModule.markSubscriptionFailed>) {
  assertPersistenceAvailable('markSubscriptionFailed');
  return subsModule.markSubscriptionFailed(...args);
}

export async function findSubscriptionByAuthority(...args: Parameters<typeof subsModule.findSubscriptionByAuthority>) {
  assertPersistenceAvailable('findSubscriptionByAuthority');
  return subsModule.findSubscriptionByAuthority(...args);
}

export async function getUserSubscriptions(...args: Parameters<typeof subsModule.getUserSubscriptions>) {
  assertPersistenceAvailable('getUserSubscriptions');
  return subsModule.getUserSubscriptions(...args);
}

export async function adminListSubscriptions(...args: Parameters<typeof adminListsModule.adminListSubscriptions>) {
  assertPersistenceAvailable('adminListSubscriptions');
  return adminListsModule.adminListSubscriptions(...args);
}

export async function adminGetGrowth(...args: Parameters<typeof adminListsModule.adminGetGrowth>) {
  assertPersistenceAvailable('adminGetGrowth');
  return adminListsModule.adminGetGrowth(...args);
}

export async function adminGetOverviewStats(...args: Parameters<typeof subsModule.adminGetOverviewStats>) {
  assertPersistenceAvailable('adminGetOverviewStats');
  return subsModule.adminGetOverviewStats(...args);
}

// Discipline-loop KPIs (S5 — analytics tab)
export async function adminGetDisciplineKpis(
  ...args: Parameters<typeof analyticsKpisModule.adminGetDisciplineKpis>
) {
  assertPersistenceAvailable('adminGetDisciplineKpis');
  return analyticsKpisModule.adminGetDisciplineKpis(...args);
}

export {
  computeDisciplineKpis,
  hourInTimezone,
  rangeToDays,
  KPI_TIMEZONE,
  countSnapshotRows,
  loadDisciplineKpiSnapshot,
} from './analyticsKpis.js';
export type {
  DisciplineKpis,
  DisciplineKpiRange,
  CountedValue,
  KpiSnapshot,
  KpiLoadMeta,
} from './analyticsKpis.js';

// OTP
export async function findActiveOtpChallenge(...args: Parameters<typeof otpModule.findActiveOtpChallenge>) {
  assertPersistenceAvailable('findActiveOtpChallenge');
  return otpModule.findActiveOtpChallenge(...args);
}

export async function findLatestOtpChallenge(...args: Parameters<typeof otpModule.findLatestOtpChallenge>) {
  assertPersistenceAvailable('findLatestOtpChallenge');
  return otpModule.findLatestOtpChallenge(...args);
}

export async function createOtpRecord(...args: Parameters<typeof otpModule.createOtpRecord>) {
  assertPersistenceAvailable('createOtpRecord');
  return otpModule.createOtpRecord(...args);
}

export async function takeOtpAttempt(...args: Parameters<typeof otpModule.takeOtpAttempt>) {
  assertPersistenceAvailable('takeOtpAttempt');
  return otpModule.takeOtpAttempt(...args);
}

export async function updateOtpRecord(...args: Parameters<typeof otpModule.updateOtpRecord>) {
  assertPersistenceAvailable('updateOtpRecord');
  return otpModule.updateOtpRecord(...args);
}

export async function removeOtpRecord(...args: Parameters<typeof otpModule.removeOtpRecord>) {
  assertPersistenceAvailable('removeOtpRecord');
  return otpModule.removeOtpRecord(...args);
}

// Product events (analytics)
export async function createProductEvents(...args: Parameters<typeof eventsModule.createProductEvents>) {
  assertPersistenceAvailable('createProductEvents');
  return eventsModule.createProductEvents(...args);
}

export async function listProductEventsForUser(...args: Parameters<typeof eventsModule.listProductEventsForUser>) {
  assertPersistenceAvailable('listProductEventsForUser');
  return eventsModule.listProductEventsForUser(...args);
}

export async function deleteProductEventsForUser(
  ...args: Parameters<typeof eventsModule.deleteProductEventsForUser>
) {
  assertPersistenceAvailable('deleteProductEventsForUser');
  return eventsModule.deleteProductEventsForUser(...args);
}

// Reviews (Home weekly in S2)
export async function getUserReviews(...args: Parameters<typeof reviewsModule.getUserReviews>) {
  assertPersistenceAvailable('getUserReviews');
  return reviewsModule.getUserReviews(...args);
}

export async function getReviewById(...args: Parameters<typeof reviewsModule.getReviewById>) {
  assertPersistenceAvailable('getReviewById');
  return reviewsModule.getReviewById(...args);
}

export async function createReview(...args: Parameters<typeof reviewsModule.createReview>) {
  assertPersistenceAvailable('createReview');
  return reviewsModule.createReview(...args);
}

export async function deleteReviewsForUser(
  ...args: Parameters<typeof reviewsModule.deleteReviewsForUser>
) {
  assertPersistenceAvailable('deleteReviewsForUser');
  return reviewsModule.deleteReviewsForUser(...args);
}

// Goals (S3)
export async function getUserGoals(...args: Parameters<typeof goalsModule.getUserGoals>) {
  assertPersistenceAvailable('getUserGoals');
  return goalsModule.getUserGoals(...args);
}

export async function getGoalById(...args: Parameters<typeof goalsModule.getGoalById>) {
  assertPersistenceAvailable('getGoalById');
  return goalsModule.getGoalById(...args);
}

export async function createGoal(...args: Parameters<typeof goalsModule.createGoal>) {
  assertPersistenceAvailable('createGoal');
  return goalsModule.createGoal(...args);
}

export async function updateGoal(...args: Parameters<typeof goalsModule.updateGoal>) {
  assertPersistenceAvailable('updateGoal');
  return goalsModule.updateGoal(...args);
}

export async function archiveGoal(...args: Parameters<typeof goalsModule.archiveGoal>) {
  assertPersistenceAvailable('archiveGoal');
  return goalsModule.archiveGoal(...args);
}

export async function getGoalHabits(...args: Parameters<typeof goalsModule.getGoalHabits>) {
  assertPersistenceAvailable('getGoalHabits');
  return goalsModule.getGoalHabits(...args);
}

export async function getGoalHabitById(...args: Parameters<typeof goalsModule.getGoalHabitById>) {
  assertPersistenceAvailable('getGoalHabitById');
  return goalsModule.getGoalHabitById(...args);
}

export async function createGoalHabit(...args: Parameters<typeof goalsModule.createGoalHabit>) {
  assertPersistenceAvailable('createGoalHabit');
  return goalsModule.createGoalHabit(...args);
}

export async function updateGoalHabit(...args: Parameters<typeof goalsModule.updateGoalHabit>) {
  assertPersistenceAvailable('updateGoalHabit');
  return goalsModule.updateGoalHabit(...args);
}

export async function getUserGoalCheckins(
  ...args: Parameters<typeof goalsModule.getUserGoalCheckins>
) {
  assertPersistenceAvailable('getUserGoalCheckins');
  return goalsModule.getUserGoalCheckins(...args);
}

export async function upsertGoalCheckin(
  ...args: Parameters<typeof goalsModule.upsertGoalCheckin>
) {
  assertPersistenceAvailable('upsertGoalCheckin');
  return goalsModule.upsertGoalCheckin(...args);
}

export async function deleteGoalCheckin(
  ...args: Parameters<typeof goalsModule.deleteGoalCheckin>
) {
  assertPersistenceAvailable('deleteGoalCheckin');
  return goalsModule.deleteGoalCheckin(...args);
}

export async function deleteGoalsForUser(
  ...args: Parameters<typeof goalsModule.deleteGoalsForUser>
) {
  assertPersistenceAvailable('deleteGoalsForUser');
  return goalsModule.deleteGoalsForUser(...args);
}

export async function deleteGoalLinksForUser(
  ...args: Parameters<typeof goalLinksModule.deleteGoalLinksForUser>
) {
  assertPersistenceAvailable('deleteGoalLinksForUser');
  return goalLinksModule.deleteGoalLinksForUser(...args);
}

// Goals M2 (ADR-024): independent habits + links
export async function getUserGoalHabits(...args: Parameters<typeof goalsModule.getUserGoalHabits>) {
  assertPersistenceAvailable('getUserGoalHabits');
  return goalsModule.getUserGoalHabits(...args);
}

export async function getUserGoalHabitLinks(...args: Parameters<typeof goalLinksModule.getUserGoalHabitLinks>) {
  assertPersistenceAvailable('getUserGoalHabitLinks');
  return goalLinksModule.getUserGoalHabitLinks(...args);
}

export async function linkGoalHabit(...args: Parameters<typeof goalLinksModule.linkGoalHabit>) {
  assertPersistenceAvailable('linkGoalHabit');
  return goalLinksModule.linkGoalHabit(...args);
}

export async function unlinkGoalHabit(...args: Parameters<typeof goalLinksModule.unlinkGoalHabit>) {
  assertPersistenceAvailable('unlinkGoalHabit');
  return goalLinksModule.unlinkGoalHabit(...args);
}

export async function getUserGoalPillarLinks(...args: Parameters<typeof goalLinksModule.getUserGoalPillarLinks>) {
  assertPersistenceAvailable('getUserGoalPillarLinks');
  return goalLinksModule.getUserGoalPillarLinks(...args);
}

export async function linkGoalPillar(...args: Parameters<typeof goalLinksModule.linkGoalPillar>) {
  assertPersistenceAvailable('linkGoalPillar');
  return goalLinksModule.linkGoalPillar(...args);
}

export async function unlinkGoalPillar(...args: Parameters<typeof goalLinksModule.unlinkGoalPillar>) {
  assertPersistenceAvailable('unlinkGoalPillar');
  return goalLinksModule.unlinkGoalPillar(...args);
}


export * from '../config/plans.js';

export {
  RepoError,
  NotFoundError,
  CollisionError,
  ValidationError,
  ForbiddenDeleteError,
  isRepoError,
  isPrismaUniqueConflict,
} from './errors.js';
export type { RepoErrorCode } from './errors.js';

// Reset (ADR-027 §5)
export const RESET_DATA_TABLES = resetDataModule.RESET_DATA_TABLES;
export const RESET_KEPT_TABLES = resetDataModule.RESET_KEPT_TABLES;
export async function resetUserTrainingData(...args: Parameters<typeof resetDataModule.resetUserTrainingData>) {
  assertPersistenceAvailable('resetUserTrainingData');
  return resetDataModule.resetUserTrainingData(...args);
}

export { deleteUserAccount } from './deleteAccount.js';

// Live sync cursor (ADR-031)
export const SYNC_CURSOR_TABLES = syncCursorModule.SYNC_CURSOR_TABLES;
export async function getUserSyncCursor(...args: Parameters<typeof syncCursorModule.getUserSyncCursor>) {
  assertPersistenceAvailable('getUserSyncCursor');
  return syncCursorModule.getUserSyncCursor(...args);
}
