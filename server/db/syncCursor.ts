/**
 * ADR-031: one cheap fingerprint of everything a user can see change on another device.
 * The client polls it while visible and refetches only when it moves. Count catches deletes,
 * max(updatedAt) catches creates and edits (every write bumps @updatedAt / revision).
 * Always scoped by userId (core-rules §1).
 */
import { prisma, isPrismaAvailable, memoryStore } from './base.js';

/** Tables whose rows appear in the UI; keep in step with RESET_DATA_TABLES. */
export const SYNC_CURSOR_TABLES = [
  ['cycles', 'cycle'],
  ['dailyLogs', 'dailyLog'],
  ['reviews', 'review'],
  ['goals', 'goal'],
  ['goalHabits', 'goalHabit'],
  ['goalCheckins', 'goalCheckin'],
  ['goalHabitLinks', 'goalHabitLink'],
  ['goalPillarLinks', 'goalPillarLink'],
] as const;

function part(count: number, maxUpdated: unknown): string {
  const ts = maxUpdated ? new Date(maxUpdated as string | Date).getTime() : 0;
  return `${count}.${Number.isFinite(ts) ? ts : 0}`;
}

export async function getUserSyncCursor(userId: string): Promise<string> {
  if (!userId) throw new Error('getUserSyncCursor requires a userId');

  if (isPrismaAvailable && prisma) {
    const parts = await Promise.all(
      SYNC_CURSOR_TABLES.map(async ([, model]) => {
        const agg = await prisma[model].aggregate({
          where: { userId },
          _count: { _all: true },
          _max: { updatedAt: true },
        });
        return part(agg?._count?._all ?? 0, agg?._max?.updatedAt);
      })
    );
    return parts.join('-');
  }

  const store = memoryStore as unknown as Record<string, Array<{ userId?: string | null; updatedAt?: string; revision?: number }>>;
  return SYNC_CURSOR_TABLES.map(([table]) => {
    const rows = (Array.isArray(store[table]) ? store[table] : []).filter((r) => r.userId === userId);
    let max = 0;
    let revisions = 0;
    for (const row of rows) {
      const ts = row.updatedAt ? new Date(row.updatedAt).getTime() : 0;
      if (Number.isFinite(ts) && ts > max) max = ts;
      revisions += typeof row.revision === 'number' ? row.revision : 0;
    }
    // Memory rows may share a millisecond; the revision sum keeps rapid edits distinct.
    return `${rows.length}.${max}.${revisions}`;
  }).join('-');
}
