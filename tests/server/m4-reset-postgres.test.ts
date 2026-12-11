/**
 * M4 reset on a real PostgreSQL (ADR-027 §5, owner decision 7). Runs the production code path
 * (`resetUserTrainingData` with Prisma) on a scratch schema built from every migration.
 *
 * Proves:
 *  - no row of user A survives in any training table, and A's private text appears in no
 *    table of the schema (full scan of every table via row_to_json);
 *  - A's account, subscription, bootcamp progress and events stay;
 *  - user B (two-account isolation) keeps every row;
 *  - every table with a userId column has an explicit reset decision (reset or kept).
 *
 * Skips when no local/CI PostgreSQL is reachable (same URL rules as m2-migration-postgres).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { setPrismaState, resetUserTrainingData } from '../../server/db/index.js';

const ROOT = process.cwd();
const MARK_A = 'M4-PG-PRIVATE-ALPHA-7319';
const MARK_B = 'M4-PG-PRIVATE-BETA-2264';

/** Prisma table name → reset decision (mirrors RESET_DATA_TABLES / RESET_KEPT_TABLES). */
const RESET_TABLES = ['Cycle', 'DailyLog', 'Review', 'Goal', 'GoalHabit', 'GoalCheckin', 'GoalHabitLink', 'GoalPillarLink'];
const KEPT_TABLES = ['User', 'Subscription', 'OtpCode', 'BootcampProgress', 'ProductEvent'];

function baseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  if (process.env.DISPOSABLE_DATABASE_URL) return process.env.DISPOSABLE_DATABASE_URL;
  if (process.env.CI || process.env.GITHUB_ACTIONS) return 'postgresql://postgres:postgrespassword@localhost:5432/postgres';
  return process.env.M2_MIGRATION_TEST_URL || 'postgresql://postgres@127.0.0.1:54332/postgres';
}
const isLoopback = (url: string) => {
  try { return ['localhost', '127.0.0.1', '::1'].includes(new URL(url).hostname); } catch { return false; }
};
const withSchema = (url: string, schema: string) => { const u = new URL(url); u.searchParams.set('schema', schema); return u.toString(); };

async function reachable(url: string): Promise<boolean> {
  if (!isLoopback(url)) return false; // never touch a remote database from tests
  const client = new PrismaClient({ datasourceUrl: url });
  try {
    await Promise.race([client.$queryRawUnsafe('SELECT 1'), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))]);
    return true;
  } catch { return false; } finally { await client.$disconnect().catch(() => undefined); }
}

const schema = `m4_reset_${process.pid}_${Date.now()}`;
const url = withSchema(baseUrl(), schema);
let available = false;
let db: PrismaClient;

async function seed(userId: string, phone: string, mark: string) {
  await db.user.create({ data: { id: userId, phoneNumber: phone, name: userId } });
  await db.cycle.create({ data: { id: `${userId}-c`, userId, title: `${mark} cycle`, targetTheme: mark, startDate: '2026-12-01', endDate: '2027-02-28' } });
  await db.dailyLog.create({ data: { id: `${userId}-l`, userId, cycleId: `${userId}-c`, date: '2026-12-02', notes: mark, failureReason: mark } });
  await db.review.create({ data: { id: `${userId}-r`, userId, scope: 'cycle_end', cycleId: `${userId}-c`, periodStart: '2026-12-01', periodEnd: '2027-02-28', decision: 'stop', note: mark } });
  await db.goal.create({ data: { id: `${userId}-g`, userId, title: `${mark} goal`, startDate: '2026-12-01', endDate: '2027-01-30' } });
  await db.goalHabit.create({ data: { id: `${userId}-h`, userId, goalId: `${userId}-g`, title: `${mark} habit` } });
  await db.goalCheckin.create({ data: { id: `${userId}-k`, userId, goalHabitId: `${userId}-h`, date: '2026-12-02', state: 'done' } });
  await db.goalHabitLink.create({ data: { id: `${userId}-hl`, userId, goalId: `${userId}-g`, goalHabitId: `${userId}-h`, countFrom: '2026-12-01' } });
  await db.goalPillarLink.create({ data: { id: `${userId}-pl`, userId, goalId: `${userId}-g`, pillarKey: 'study', countFrom: '2026-12-01' } });
  await db.subscription.create({ data: { id: `${userId}-s`, userId, planId: 'p', amount: 1, authority: `${userId}-auth` } });
  await db.bootcampProgress.create({ data: { id: `${userId}-b`, userId, programId: 'p', dayIndex: 1, completed: true } });
  await db.productEvent.create({ data: { id: `${userId}-e`, userId, name: 'review_shown', props: {}, clientTs: new Date() } });
}

async function tableNames(): Promise<string[]> {
  const rows = await db.$queryRawUnsafe<{ table_name: string }[]>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'`,
    schema
  );
  return rows.map((r) => r.table_name).sort();
}

async function countFor(table: string, userId: string): Promise<number> {
  const rows = await db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*)::bigint AS n FROM "${table}" WHERE "userId" = $1`, userId);
  return Number(rows[0].n);
}

describe('M4 reset — real PostgreSQL', () => {
  before(async () => {
    available = await reachable(baseUrl());
    if (!available) return;
    const res = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
      cwd: ROOT, env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: '1' }, encoding: 'utf-8',
    });
    if (res.status !== 0) throw new Error(`migrate deploy failed: ${(res.stderr || res.stdout).slice(-800)}`);
    db = new PrismaClient({ datasourceUrl: url });
    await seed('uA', '09120000101', MARK_A);
    await seed('uB', '09120000102', MARK_B);
    setPrismaState(db, true);
  });

  after(async () => {
    setPrismaState(null, false);
    if (!available) return;
    await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
    await db.$disconnect().catch(() => undefined);
  });

  it('every table with a userId column has a reset decision', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const rows = await db.$queryRawUnsafe<{ table_name: string }[]>(
      `SELECT DISTINCT table_name FROM information_schema.columns WHERE table_schema = $1 AND column_name = 'userId'`,
      schema
    );
    const decided = new Set([...RESET_TABLES, ...KEPT_TABLES]);
    assert.deepEqual(rows.map((r) => r.table_name).filter((n) => !decided.has(n)), []);
  });

  it("deletes A's training data with no trace in any table; B and A's account stay", async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const before: Record<string, number> = {};
    for (const table of [...RESET_TABLES, ...KEPT_TABLES.filter((x) => x !== 'User' && x !== 'OtpCode')]) {
      before[table] = await countFor(table, 'uB');
    }

    const deleted = await resetUserTrainingData('uA');
    assert.equal(deleted.cycles, 1);
    assert.equal(deleted.goals, 1);
    assert.equal(deleted.goalCheckins, 1);

    for (const table of RESET_TABLES) {
      assert.equal(await countFor(table, 'uA'), 0, `${table} still has rows of A`);
    }
    // Full scan: A's private text appears in no table at all.
    for (const table of await tableNames()) {
      const hits = await db.$queryRawUnsafe<{ n: bigint }[]>(
        `SELECT count(*)::bigint AS n FROM "${table}" t WHERE row_to_json(t)::text LIKE $1`,
        `%${MARK_A}%`
      );
      assert.equal(Number(hits[0].n), 0, `${table} still contains A's private text`);
    }
    assert.equal(await db.user.count({ where: { id: 'uA' } }), 1, 'account stays');
    assert.equal(await countFor('Subscription', 'uA'), 1, 'subscription stays');
    assert.equal(await countFor('BootcampProgress', 'uA'), 1, 'bootcamp progress stays');

    for (const [table, n] of Object.entries(before)) {
      assert.equal(await countFor(table, 'uB'), n, `${table}: B lost rows`);
    }
    const bText = await db.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT count(*)::bigint AS n FROM "Cycle" t WHERE row_to_json(t)::text LIKE $1`, `%${MARK_B}%`
    );
    assert.equal(Number(bText[0].n), 1);
  });
});
