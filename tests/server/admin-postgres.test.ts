/**
 * Admin panel, purchase completion and sync cursor on a real PostgreSQL. The memory store hid two crashes
 * (a dropped column in the KPI select, a null owner in the transaction list), so these paths run
 * against the real schema. The SQL aggregates are compared with the TypeScript rules on the same rows.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  setPrismaState,
  memoryStore,
  adminGetDisciplineKpis,
  computeDisciplineKpis,
  reportedDaysOf,
  adminGetGrowth,
  adminGetOverviewStats,
  adminListSubscriptions,
  adminListUsers,
  completeSubscription,
  getUserSyncCursor,
  type KpiSnapshot,
} from '../../server/db/index.js';
import { openScratchDb, type ScratchDb } from './pg-test-helper.js';

const NOW = Date.now();
const DAY = 86_400_000;
const RANGES = ['7d', '30d', '90d', '1y', 'all'] as const;
const at = (daysAgo: number, hours = 0) => new Date(NOW - daysAgo * DAY + hours * 3_600_000);
const day = (daysAgo: number) => at(daysAgo).toISOString().slice(0, 10);
const plain = <T>(v: unknown): T => JSON.parse(JSON.stringify(v));

let scratch: ScratchDb | null = null;
let saved: Record<string, unknown>;

/** Deterministic pseudo-random rows that hit every branch of the rules. */
async function seed(db: ScratchDb['db']) {
  let state = 42;
  const rnd = (n: number) => (state = (state * 1103515245 + 12345) % 2147483648) % n;
  const pick = <T>(...v: T[]): T => v[rnd(v.length)];
  const d: Record<string, any[]> = { user: [], cycle: [], dailyLog: [], goal: [], goalHabit: [], goalHabitLink: [], goalCheckin: [], review: [], productEvent: [], subscription: [] };

  for (let i = 0; i < 40; i += 1) {
    const id = `u${i}`;
    const joined = 1 + rnd(200);
    d.user.push({
      id, name: `کاربر ${i}`, phoneNumber: `0912000${String(i).padStart(4, '0')}`, createdAt: at(joined), updatedAt: at(joined),
      freeSeasonEndsOn: i % 4 ? day(rnd(90) - 10) : null,
      passExpiresAt: i % 3 === 0 ? at(rnd(80) - 20) : null,
      passMonthsLeft: i % 10 === 3 ? 2 : 0,
    });
    for (let k = 0; k < 1 + rnd(2); k += 1)
      d.cycle.push({ id: `c${i}-${k}`, userId: id, title: 'فصل', startDate: day(joined - k * 31), endDate: day(joined - k * 31 - 29), createdAt: at(joined) });
    if (i % 5 === 0) d.cycle.push({ id: `sample-cycle-${id}`, userId: id, title: 'نمونه', startDate: day(joined), endDate: day(joined - 29) });
    for (let k = 0; k < 2; k += 1) {
      d.goal.push({ id: `g${i}-${k}`, userId: id, title: 'هدف', startDate: day(joined), endDate: day(joined - 30), parentId: k && i % 2 ? `g${i}-0` : null, dimension: pick('body', 'mind', null, ''), status: pick('active', 'active', 'archived'), createdAt: at(rnd(joined)) });
      d.goalHabit.push({ id: `h${i}-${k}`, userId: id, title: 'عادت', bankItemId: pick('b1', null), dimension: pick('body', null), archivedAt: pick(null, null, at(1)), createdAt: at(rnd(joined)) });
      d.goalHabitLink.push({ id: `k${i}-${k}`, userId: id, goalId: `g${i}-${k}`, goalHabitId: `h${i}-${k}`, countFrom: day(joined), unlinkedAt: pick(null, null, at(2)) });
    }
    for (let ago = Math.min(joined, 60); ago >= 0; ago -= 1 + rnd(2)) {
      const report = rnd(6);
      const written = { createdAt: at(ago - pick(0, 0, 0, 1, 3), rnd(24) - 12), loggedOnDay: pick(null, day(ago), day(ago - 1)) };
      if (written.createdAt.getTime() > NOW) written.createdAt = at(0);
      const tick = () => report > 1 && rnd(3) > 0;
      d.dailyLog.push({ id: `l${i}-${ago}`, userId: id, cycleId: `c${i}-0`, date: day(ago), wakeUp: tick(), workout: tick(), study: tick(), journal: tick(), notes: pick(null, '  \n', 'یادداشت'), focusGoalHabitId: pick(null, `h${i}-0`), failureReason: pick(null, null, 'خواب'), ...(ago % 3 ? {} : { returnMove: 'حرکت', returnMoveDone: ago % 2 === 0 }), ...written });
      if (rnd(2)) d.goalCheckin.push({ id: `x${i}-${ago}`, userId: id, goalHabitId: `h${i}-0`, date: day(ago), state: pick('done', 'done', 'missed'), ...written });
    }
    d.review.push({ id: `r${i}`, userId: id, scope: pick('weekly', 'goal_end', 'cycle_end', 'monthly'), periodStart: day(9), periodEnd: day(3), decision: 'continue', createdAt: at(rnd(100)) });
    for (let k = 0; k < 4; k += 1)
      d.productEvent.push({ id: `e${i}-${k}`, userId: id, name: pick('review_shown', 'unlogged_resolved', 'app_opened'), props: pick<any>({ scope: 'weekly' }, { scope: 'monthly' }, { scope: 'goal_end' }, { resolution: 'edited' }, { resolution: 'odd' }, {}), clientTs: at(rnd(120)), serverTs: at(rnd(120)) });
    for (let k = 0; k < rnd(4); k += 1) {
      const bought = at(rnd(200));
      d.subscription.push({ id: `s${i}-${k}`, userId: id, planId: 'cycle_pass_90d', amount: 189000, authority: `A${i}-${k}`, status: pick('SUCCESS', 'SUCCESS', 'FAILED'), createdAt: bought, expiresAt: new Date(bought.getTime() + pick(20, 40, 90) * DAY) });
    }
  }
  // Seasons that went on past the free month; every other one with a day reported right after it.
  d.user.filter((u) => u.freeSeasonEndsOn).forEach((u, i) => {
    if (i % 3 === 0) return;
    const freeEnd = Math.round((Date.parse(`${day(0)}T00:00:00Z`) - Date.parse(`${u.freeSeasonEndsOn}T00:00:00Z`)) / DAY);
    d.cycle.push({ id: `mt-${u.id}`, userId: u.id, title: 'فصل', startDate: day(freeEnd + 29), endDate: day(freeEnd - 60), lengthDays: 90, passMonths: i % 3 === 1 ? 2 : 0 });
    if (i % 2) d.goalCheckin.push({ id: `mt-${u.id}`, userId: u.id, goalHabitId: `h${u.id.slice(1)}-1`, date: day(freeEnd - 7), state: 'missed', createdAt: at(Math.max(0, freeEnd - 7)) });
  });
  // Renewals: early, 10 days after the end, and 30 days after it (too late).
  [-5, 10, 30].forEach((gap, i) => {
    for (const [k, bought] of [150, 60 - gap].entries())
      d.subscription.push({ id: `renew${i}-${k}`, userId: `u${i}`, planId: 'cycle_pass_90d', amount: 189000, authority: `R${i}-${k}`, status: 'SUCCESS', createdAt: at(bought), expiresAt: at(bought - 90) });
  });
  // Rows that must not break a report: a deleted account's payment and a malformed day.
  d.subscription.push({ id: 'orphan', userId: null, planId: 'cycle_pass_90d', amount: 189000, authority: 'ORPHAN', status: 'SUCCESS', anonymizedAt: at(1), createdAt: at(2), expiresAt: at(-88) });
  d.subscription.push({ id: 'orphan-pending', userId: null, planId: 'cycle_pass_90d', amount: 189000, authority: 'ORPHAN-P', createdAt: at(2) });
  for (const [model, data] of Object.entries(d)) await (db as any)[model].createMany({ data });
}

async function snapshot(db: ScratchDb['db']): Promise<KpiSnapshot> {
  const [users, logs, goals, habits, checkins, reviews, links, events, subscriptions, cycles] = await Promise.all([
    db.user.findMany(), db.dailyLog.findMany(), db.goal.findMany(), db.goalHabit.findMany(), db.goalCheckin.findMany(),
    db.review.findMany(), db.goalHabitLink.findMany(), db.productEvent.findMany(), db.subscription.findMany(), db.cycle.findMany(),
  ]);
  return plain({ users, logs, goals, habits, checkins, reviews, links, events, subscriptions, cycles });
}

describe('admin and sync on a real PostgreSQL', () => {
  before(async () => {
    scratch = await openScratchDb('admin_pg');
    if (!scratch) return;
    await seed(scratch.db);
    setPrismaState(scratch.db, true);
  });
  after(async () => {
    setPrismaState(null, false);
    await scratch?.drop();
  });
  const pg = (name: string, fn: (db: ScratchDb['db']) => Promise<void>) =>
    it(name, async (t) => (scratch ? fn(scratch.db) : t.skip('no local PostgreSQL reachable')));

  pg('KPIs: SQL equals the TypeScript rules for every range', async (db) => {
    const rows = await snapshot(db);
    for (const range of RANGES) {
      const sql = await adminGetDisciplineKpis(range, NOW);
      const cutoff = sql.rangeDays === null ? 0 : NOW - sql.rangeDays * DAY;
      const recent = <T extends { createdAt: string }>(list: T[]) => list.filter((r) => Date.parse(r.createdAt) >= cutoff);
      const reference = computeDisciplineKpis(
        { ...rows, reportedDays: reportedDaysOf(rows), logs: recent(rows.logs), checkins: recent(rows.checkins) },
        range,
        NOW
      );
      assert.deepEqual(plain(sql), plain(reference), range);
    }
    const all = await adminGetDisciplineKpis('all', NOW);
    for (const kpi of ['return_48h_after_miss', 'pass_convert_14d', 'pass_renew_14d', 'month_two_open', 'month_two_first_log'] as const)
      assert.ok(all[kpi].n > 0 && all[kpi].value! > 0 && all[kpi].value! < 1, `${kpi} must be exercised by the seed: ${JSON.stringify(all[kpi])}`);
    assert.ok(all.offline_live_ticks_excluded.n > 0, 'loggedOnDay reaches the KPI');
    assert.ok(all.backfilled_ticks_excluded.n > 0);
  });

  pg('growth, overview and lists: SQL equals the memory store on the same rows', async (db) => {
    const sql = {
      growth: await Promise.all(RANGES.map((r) => adminGetGrowth(r, NOW))),
      stats: await adminGetOverviewStats(),
      users: await adminListUsers({ limit: 7, offset: 3 }),
      holders: await adminListUsers({ pass: 'pass', limit: 500 }),
      none: await adminListUsers({ pass: 'none', limit: 500 }),
      found: await adminListUsers({ search: 'کاربر ۱۲' }),
      subs: await adminListSubscriptions({ limit: 500 }),
    };
    const rows = await snapshot(db);
    saved = { ...memoryStore };
    Object.assign(memoryStore, { users: rows.users, dailyLogs: rows.logs, cycles: rows.cycles, subscriptions: rows.subscriptions });
    setPrismaState(null, false);
    try {
      const ids = (p: { items: { id: string }[]; total: number }) => ({ total: p.total, ids: p.items.map((x) => x.id) });
      assert.deepEqual(plain(sql.growth), plain(await Promise.all(RANGES.map((r) => adminGetGrowth(r, NOW)))));
      assert.deepEqual(sql.stats, await adminGetOverviewStats());
      const page = await adminListUsers({ limit: 7, offset: 3 });
      const counts = (p: typeof page) => p.items.map((u) => [u.id, u.logsCount, u.cyclesCount, u.subscriptionsCount]);
      assert.deepEqual(counts(sql.users), counts(page));
      assert.deepEqual(ids(sql.holders), ids(await adminListUsers({ pass: 'pass', limit: 500 })));
      assert.deepEqual(ids(sql.subs), ids(await adminListSubscriptions({ limit: 500 })));
    } finally {
      Object.assign(memoryStore, saved);
      setPrismaState(db, true);
    }
    assert.equal(sql.users.total, 40);
    assert.equal(sql.holders.total + sql.none.total, 40);
    assert.ok(sql.users.items.some((u) => u.logsCount > 0), 'the panel gets real day counts');
    assert.ok(sql.users.items.every((u) => !u.passwordHash));
    assert.deepEqual(sql.found.items.map((u) => u.id), ['u12']);
    assert.equal(sql.subs.items.find((s) => s.id === 'orphan')?.userName, 'ناشناس');
  });

  pg('a payment of a deleted account neither crashes nor grants anything', async (db) => {
    assert.equal((await completeSubscription('ORPHAN', 'R'))?.status, 'SUCCESS');
    assert.equal(await completeSubscription('ORPHAN-P', 'R'), null);
    assert.equal((await db.subscription.findUnique({ where: { id: 'orphan-pending' } }))?.status, 'PENDING');
  });

  pg('sync cursor: one query, moves with the account and guide progress, ignores other users', async (db) => {
    let queries = 0;
    (db as any).$on('query', () => (queries += 1));
    const c0 = await getUserSyncCursor('u1');
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(queries, 1);
    assert.equal(c0.split('-').length, 10);
    await db.user.update({ where: { id: 'u2' }, data: { name: 'دیگری' } });
    assert.equal(await getUserSyncCursor('u1'), c0);
    await db.user.update({ where: { id: 'u1' }, data: { passMonthsLeft: 3 } });
    const c1 = await getUserSyncCursor('u1');
    assert.notEqual(c1, c0);
    await db.bootcampProgress.create({ data: { userId: 'u1', programId: 'p', dayIndex: 1, completed: true } });
    const c2 = await getUserSyncCursor('u1');
    assert.notEqual(c2, c1);
    await db.dailyLog.deleteMany({ where: { userId: 'u1', id: (await db.dailyLog.findFirstOrThrow({ where: { userId: 'u1' } })).id } });
    assert.notEqual(await getUserSyncCursor('u1'), c2);
  });
});
