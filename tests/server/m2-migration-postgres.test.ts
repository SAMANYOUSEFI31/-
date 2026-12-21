/**
 * M2 migration on a real PostgreSQL (ADR-024): pre-M2 data → M2 schema → the wave-5 drop of
 * the legacy GoalHabit.goalId column.
 *
 * Proves on a scratch schema (dropped afterwards):
 *  - no Goal / GoalHabit / GoalCheckin / DailyLog row is lost, duplicated or rewritten
 *    (GoalHabit only changes in the nullable goalId constraint, not in data);
 *  - exactly one GoalHabitLink per pre-M2 habit, same user, countFrom = goal.startDate;
 *  - a cross-user (corrupt) habit → goal pointer is NOT linked;
 *  - re-running the migration SQL is a no-op (idempotent);
 *  - every goal summary is identical before and after (engine snapshot);
 *  - the wave-5 migration links any origin pair still missing a link, then drops goalId
 *    without touching any other habit data;
 *  - deleting a goal never deletes a habit (only its links go); deleting a habit removes its
 *    links and checkins (CASCADE).
 *
 * Skips when no local/CI PostgreSQL is reachable (same URL rules as backup-restore-proof).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { goalSummary, goalLinkedSummary } from '../../shared/engine/goalsEngine.js';

const ROOT = process.cwd();
const M2 = '20261211_m2_habit_goal_links';
const DROP_GOAL_ID = '20261220_wave5_drop_goalhabit_goalid';

function baseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  if (process.env.DISPOSABLE_DATABASE_URL) return process.env.DISPOSABLE_DATABASE_URL;
  if (process.env.CI || process.env.GITHUB_ACTIONS) {
    return 'postgresql://postgres:postgrespassword@localhost:5432/postgres';
  }
  return process.env.M2_MIGRATION_TEST_URL || 'postgresql://postgres@127.0.0.1:54332/postgres';
}

function isLoopback(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return ['localhost', '127.0.0.1', '::1'].includes(host);
  } catch {
    return false;
  }
}

function withSchema(url: string, schema: string): string {
  const u = new URL(url);
  u.searchParams.set('schema', schema);
  return u.toString();
}

function prismaCli(args: string[], url: string) {
  const res = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/prisma/build/index.js'), ...args], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
    encoding: 'utf-8',
  });
  if (res.status !== 0) {
    throw new Error(`prisma ${args.join(' ')} failed: ${(res.stderr || res.stdout).slice(-800)}`);
  }
  return res.stdout;
}

async function reachable(url: string): Promise<boolean> {
  if (!isLoopback(url)) return false; // never touch a remote database from tests
  const client = new PrismaClient({ datasourceUrl: url });
  try {
    await Promise.race([
      client.$queryRawUnsafe('SELECT 1'),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000)),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    await client.$disconnect().catch(() => undefined);
  }
}

const schema = `m2_mig_${process.pid}_${Date.now()}`;
const url = withSchema(baseUrl(), schema);
let available = false;
let tmpDir = '';
let db: PrismaClient;

/** Stage every migration whose folder name sorts before `upTo` (or all when null). */
function stageMigrationsBefore(upTo: string | null) {
  const src = path.join(ROOT, 'prisma/migrations');
  const dst = path.join(tmpDir, 'migrations');
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (upTo && name >= upTo) continue;
    fs.cpSync(path.join(src, name), path.join(dst, name), { recursive: true });
  }
}

async function hasGoalIdColumn(): Promise<boolean> {
  const rows = await db.$queryRawUnsafe<Array<unknown>>(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = 'GoalHabit' AND column_name = 'goalId'`
  );
  return rows.length > 0;
}

async function snapshot(table: string, orderBy = 'id') {
  return db.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "${table}" ORDER BY "${orderBy}"`);
}

describe('M2 migration — real PostgreSQL', () => {
  before(async () => {
    available = await reachable(baseUrl());
    if (!available) return;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm2-mig-'));
    fs.copyFileSync(path.join(ROOT, 'prisma/schema.prisma'), path.join(tmpDir, 'schema.prisma'));
    stageMigrationsBefore(M2);
    prismaCli(['migrate', 'deploy', '--schema', path.join(tmpDir, 'schema.prisma')], url);
    db = new PrismaClient({ datasourceUrl: url });
  });

  after(async () => {
    if (!available) return;
    await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
    await db.$disconnect().catch(() => undefined);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('keeps every row, links each habit once, and summaries stay identical', async (t) => {
    if (!available) {
      t.skip('no local PostgreSQL reachable');
      return;
    }

    // --- seed pre-M2 data (goalId NOT NULL at this point) ---
    const now = `'2026-03-01T08:00:00Z'`;
    const exec = (sql: string) => db.$executeRawUnsafe(sql);
    await exec(`INSERT INTO "User" ("id","phoneNumber","updatedAt") VALUES ('uA','09120000001',${now}),('uB','09120000002',${now})`);
    await exec(`INSERT INTO "Goal" ("id","userId","title","startDate","endDate","status","updatedAt") VALUES
      ('gA1','uA','کاهش وزن','2026-03-01','2026-03-31','active',${now}),
      ('gA2','uA','انرژی کار','2026-02-01','2026-02-28','completed',${now}),
      ('gB1','uB','مطالعه','2026-03-05','2026-04-05','active',${now})`);
    await exec(`INSERT INTO "GoalHabit" ("id","userId","goalId","title","daysOfWeek","archivedAt","createdAt","updatedAt") VALUES
      ('hA1','uA','gA1','ورزش ۳۰ دقیقه',ARRAY[0,1,2,3,4,5,6],NULL,'2026-03-03T10:00:00Z',${now}),
      ('hA2','uA','gA2','خواب زود',ARRAY[1,3,5],NULL,'2026-02-01T10:00:00Z',${now}),
      ('hA3','uA','gA1','بایگانی‌شده',ARRAY[0,1,2,3,4,5,6],'2026-03-10T00:00:00Z','2026-03-01T10:00:00Z',${now}),
      ('hB1','uB','gB1','کتاب',ARRAY[0,1,2,3,4,5,6],NULL,'2026-03-05T10:00:00Z',${now}),
      ('hBx','uB','gA1','corrupt cross-user',ARRAY[0,1,2,3,4,5,6],NULL,'2026-03-05T10:00:00Z',${now})`);
    await exec(`INSERT INTO "GoalCheckin" ("id","userId","goalHabitId","date","state","updatedAt") VALUES
      ('c1','uA','hA1','2026-03-01','done',${now}),
      ('c2','uA','hA1','2026-03-02','missed',${now}),
      ('c3','uA','hA2','2026-02-02','done',${now}),
      ('c4','uB','hB1','2026-03-06','done',${now})`);

    const before = {
      Goal: await snapshot('Goal'),
      GoalHabit: await snapshot('GoalHabit'),
      GoalCheckin: await snapshot('GoalCheckin'),
      DailyLog: await snapshot('DailyLog'),
    };

    // --- apply M2 (and nothing after it) ---
    stageMigrationsBefore(`${M2}~`);
    prismaCli(['migrate', 'deploy', '--schema', path.join(tmpDir, 'schema.prisma')], url);

    for (const table of Object.keys(before) as Array<keyof typeof before>) {
      assert.deepEqual(await snapshot(table), before[table], `${table} must be unchanged`);
    }

    const links = await db.$queryRawUnsafe<Array<Record<string, any>>>(
      `SELECT * FROM "GoalHabitLink" ORDER BY "goalHabitId"`
    );
    assert.deepEqual(
      links.map((l) => [l.userId, l.goalId, l.goalHabitId, l.countFrom, l.unlinkedAt, l.unlinkedOn]),
      [
        ['uA', 'gA1', 'hA1', '2026-03-01', null, null],
        ['uA', 'gA2', 'hA2', '2026-02-01', null, null],
        ['uA', 'gA1', 'hA3', '2026-03-01', null, null],
        ['uB', 'gB1', 'hB1', '2026-03-05', null, null],
      ],
      'one link per habit, same user only; the cross-user row is never linked'
    );
    assert.deepEqual(links[0].pastPeriods, []);

    // --- idempotent re-run ---
    const sqlFile = path.join(ROOT, 'prisma/migrations', M2, 'migration.sql');
    prismaCli(['db', 'execute', '--file', sqlFile, '--schema', path.join(tmpDir, 'schema.prisma')], url);
    const [{ n }] = await db.$queryRawUnsafe<Array<{ n: bigint }>>(`SELECT COUNT(*)::bigint AS n FROM "GoalHabitLink"`);
    assert.equal(Number(n), 4, 're-running the migration must not duplicate links');

    // --- summary snapshot (engine) ---
    const goals = before.Goal as Array<any>;
    const habits = (before.GoalHabit as Array<any>).filter((h) => h.id !== 'hBx');
    const checkins = before.GoalCheckin as Array<any>;
    const today = '2026-03-20';
    for (const g of goals) {
      const legacy = goalSummary(g, habits.filter((h) => h.goalId === g.id), checkins, today);
      const linked = goalLinkedSummary(
        g,
        { habits, checkins, links: links.map((l) => ({ ...l, pastPeriods: l.pastPeriods || [] })) as any },
        today
      );
      assert.deepEqual(linked, legacy, `summary for ${g.id} must not change`);
    }

    // --- wave 5: drop GoalHabit.goalId ---
    // A pair that lost its link before the drop is linked again from the goal start.
    await exec(`DELETE FROM "GoalHabitLink" WHERE "goalHabitId" = 'hA3'`);
    const habitCore = `SELECT "id","userId","title","daysOfWeek","archivedAt","createdAt" FROM "GoalHabit" ORDER BY "id"`;
    const habitsBeforeDrop = await db.$queryRawUnsafe<Array<Record<string, unknown>>>(habitCore);
    stageMigrationsBefore(null);
    prismaCli(['migrate', 'deploy', '--schema', path.join(tmpDir, 'schema.prisma')], url);
    assert.equal(await hasGoalIdColumn(), false, 'GoalHabit.goalId is dropped');
    assert.deepEqual(
      await db.$queryRawUnsafe<Array<Record<string, unknown>>>(habitCore),
      habitsBeforeDrop,
      'no habit row is lost or rewritten'
    );
    const linksAfterDrop = await db.$queryRawUnsafe<Array<Record<string, any>>>(
      `SELECT * FROM "GoalHabitLink" ORDER BY "goalHabitId"`
    );
    assert.deepEqual(
      linksAfterDrop.map((l) => [l.userId, l.goalId, l.goalHabitId, l.countFrom, l.unlinkedAt]),
      [
        ['uA', 'gA1', 'hA1', '2026-03-01', null],
        ['uA', 'gA2', 'hA2', '2026-02-01', null],
        ['uA', 'gA1', 'hA3', '2026-03-01', null],
        ['uB', 'gB1', 'hB1', '2026-03-05', null],
      ],
      'the missing origin link is restored; the cross-user pointer is still never linked'
    );
    const dropSql = path.join(ROOT, 'prisma/migrations', DROP_GOAL_ID, 'migration.sql');
    prismaCli(['db', 'execute', '--file', dropSql, '--schema', path.join(tmpDir, 'schema.prisma')], url);

    // --- FK behaviour after the drop ---
    await exec(`DELETE FROM "Goal" WHERE "id" = 'gA1'`);
    const hA1 = await db.$queryRawUnsafe<Array<any>>(`SELECT "id" FROM "GoalHabit" WHERE "id"='hA1'`);
    assert.equal(hA1.length, 1, 'deleting a goal keeps the (possibly shared) habit');
    const linkLeft = await db.$queryRawUnsafe<Array<any>>(`SELECT 1 FROM "GoalHabitLink" WHERE "goalId"='gA1'`);
    assert.equal(linkLeft.length, 0, 'only the goal links go away');
    const checkinsLeft = await db.$queryRawUnsafe<Array<any>>(`SELECT 1 FROM "GoalCheckin" WHERE "goalHabitId"='hA1'`);
    assert.equal(checkinsLeft.length, 2, 'the habit history stays');

    await exec(`DELETE FROM "GoalHabit" WHERE "id" = 'hA2'`);
    const gone = await db.$queryRawUnsafe<Array<any>>(
      `SELECT (SELECT COUNT(*) FROM "GoalCheckin" WHERE "goalHabitId"='hA2')::int AS c,
              (SELECT COUNT(*) FROM "GoalHabitLink" WHERE "goalHabitId"='hA2')::int AS l`
    );
    assert.deepEqual(gone[0], { c: 0, l: 0 }, 'deleting a habit removes its checkins and links');

    // Schema in the migrations matches schema.prisma (no drift).
    const diff = prismaCli(
      ['migrate', 'diff', '--from-url', url, '--to-schema-datamodel', path.join(ROOT, 'prisma/schema.prisma'), '--exit-code'],
      url
    );
    assert.match(diff, /No difference detected|empty migration/i);
  });
});
