/**
 * ADR-027 §5 (owner decision «همه‌جا، حساب بماند»): permanent reset of one user's training data.
 * Deletes every row this user owns in the training tables, in one transaction, always scoped by
 * userId. Pass months the deleted seasons had not used go back to the pass (ADR-047 §3). Account (User), Subscription, OTP codes, bootcamp progress and text-free ProductEvent
 * rows stay. Keep RESET_DATA_TABLES in sync with any new user-owned training table
 * (tests/server/m4-reset-data-api.test.ts scans every memory-store table).
 */
import { prisma, isPrismaAvailable, memoryStore } from './base.js';
import { getUserCycles } from './cycles.js';
import { openMemoryLedger, openSeasonLedger, passAfterDeleting } from './seasonLedger.js';

/** Memory-store tables cleared by a reset, in FK-safe order (children first). */
export const RESET_DATA_TABLES = [
  'goalCheckins',
  'goalHabitLinks',
  'goalPillarLinks',
  'goalHabits',
  'goals',
  'reviews',
  'dailyLogs',
  'cycles',
] as const;

/** Tables a reset deliberately keeps (with the reason in ADR-027 §5). */
export const RESET_KEPT_TABLES = ['users', 'subscriptions', 'otpCodes', 'bootcampProgress', 'productEvents'] as const;

export type ResetDataCounts = Record<(typeof RESET_DATA_TABLES)[number], number> & {
  datasetGeneration: number;
};

export async function resetUserTrainingData(userId: string): Promise<ResetDataCounts> {
  if (!userId) throw new Error('resetUserTrainingData requires a userId');

  if (isPrismaAvailable && prisma) {
    return prisma.$transaction(async (tx: any) => {
      const where = { where: { userId } };
      const ledger = await openSeasonLedger(tx, userId);
      const pass = ledger && passAfterDeleting(ledger.user, await getUserCycles(userId, tx), ledger.today);
      if (ledger && pass) await ledger.save(pass);
      const goalCheckins = (await tx.goalCheckin.deleteMany(where)).count;
      const goalHabitLinks = (await tx.goalHabitLink.deleteMany(where)).count;
      const goalPillarLinks = (await tx.goalPillarLink.deleteMany(where)).count;
      const goalHabits = (await tx.goalHabit.deleteMany(where)).count;
      const goals = (await tx.goal.deleteMany(where)).count;
      const reviews = (await tx.review.deleteMany(where)).count;
      const dailyLogs = (await tx.dailyLog.deleteMany(where)).count;
      const cycles = (await tx.cycle.deleteMany(where)).count;
      const user = await tx.user.update({
        where: { id: userId },
        data: { datasetGeneration: { increment: 1 } },
        select: { datasetGeneration: true },
      });
      return {
        goalCheckins,
        goalHabitLinks,
        goalPillarLinks,
        goalHabits,
        goals,
        reviews,
        dailyLogs,
        cycles,
        datasetGeneration: user.datasetGeneration,
      };
    });
  }

  const ledger = openMemoryLedger(userId);
  const pass = ledger && passAfterDeleting(ledger.user, await getUserCycles(userId), ledger.today);
  if (ledger && pass) await ledger.save(pass);
  const counts = { datasetGeneration: 1 } as ResetDataCounts;
  const store = memoryStore as unknown as Record<string, Array<{ userId?: string | null }>>;
  for (const table of RESET_DATA_TABLES) {
    const rows = Array.isArray(store[table]) ? store[table] : [];
    const kept = rows.filter((row) => row.userId !== userId);
    counts[table] = rows.length - kept.length;
    store[table] = kept;
  }
  const user = memoryStore.users.find((u) => u.id === userId);
  if (user) {
    user.datasetGeneration = (user.datasetGeneration ?? 1) + 1;
    counts.datasetGeneration = user.datasetGeneration;
  }
  return counts;
}
