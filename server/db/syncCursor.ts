/**
 * ADR-031: one cheap fingerprint of everything a user can see change on another device.
 * The client polls it while visible and refetches only when it moves. Count catches deletes,
 * max(updatedAt) catches creates and edits (every write bumps @updatedAt / revision).
 * Always scoped by userId (core-rules §1).
 */
import { prisma, isPrismaAvailable, memoryStore } from './base.js';

/**
 * [memory collection, PostgreSQL table, owner column]. Every table a reset clears, plus the account
 * itself (name, day cutoff, pass, pause) and guide progress, which change on other devices too.
 */
export const SYNC_CURSOR_TABLES = [
  ['cycles', 'Cycle', 'userId'],
  ['dailyLogs', 'DailyLog', 'userId'],
  ['reviews', 'Review', 'userId'],
  ['goals', 'Goal', 'userId'],
  ['goalHabits', 'GoalHabit', 'userId'],
  ['goalCheckins', 'GoalCheckin', 'userId'],
  ['goalHabitLinks', 'GoalHabitLink', 'userId'],
  ['goalPillarLinks', 'GoalPillarLink', 'userId'],
  ['users', 'User', 'id'],
  ['bootcampProgress', 'BootcampProgress', 'userId'],
] as const;

/** One round trip for all tables: each poll used to hold a pooled connection eight times. */
const CURSOR_SQL = `select concat_ws('-', ${SYNC_CURSOR_TABLES.map(
  ([, table, owner]) =>
    `(select count(*) || '.' || coalesce((extract(epoch from max("updatedAt")) * 1000)::bigint, 0) from "${table}" where "${owner}" = $1)`
).join(', ')}) as cursor`;

export async function getUserSyncCursor(userId: string): Promise<string> {
  if (!userId) throw new Error('getUserSyncCursor requires a userId');

  if (isPrismaAvailable && prisma) {
    const [row] = await prisma.$queryRawUnsafe<[{ cursor: string }]>(CURSOR_SQL, userId);
    return row.cursor;
  }

  const store = memoryStore as unknown as Record<string, Array<Record<string, any>>>;
  return SYNC_CURSOR_TABLES.map(([table, , owner]) => {
    const rows = (Array.isArray(store[table]) ? store[table] : []).filter((r) => r[owner] === userId);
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
