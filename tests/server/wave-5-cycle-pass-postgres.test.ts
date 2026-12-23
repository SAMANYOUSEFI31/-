/**
 * Cycle Pass on a real PostgreSQL (ADR-047). Runs the production Prisma paths on a scratch schema
 * built from every migration (including 20261226_season_months).
 *
 * Proves:
 *  - the free month is used once and a pass month is spent once even under concurrent writes from
 *    several connections; user B (two-account isolation) is never touched;
 *  - a failed start rolls everything back;
 *  - a verified purchase adds its months once (duplicate verify adds nothing), for the payer only,
 *    and opens the running season in the same transaction, also while «ادامه» is being tapped;
 *  - reset keeps the account-level free window and gives unused months back;
 *  - the migration turns a pass that still runs into whole months.
 *
 * Skips when no local/CI PostgreSQL is reachable (same URL rules as m4-reset-postgres).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { getPaymentAdapter, reconcilePendingPayments, setPaymentAdapterOverride, settlePayment } from '../../server/payment/index.js';
import { PrismaClient } from '@prisma/client';
import {
  setPrismaState,
  startSeason,
  continueSeason,
  createSubscriptionRecord,
  completeSubscription,
  resetUserTrainingData,
} from '../../server/db/index.js';
import { passGateToday } from '../../shared/offer/entitlement.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';

const ROOT = process.cwd();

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

const schema = `w5_pass_${process.pid}_${Date.now()}`;
const url = withSchema(baseUrl(), schema);
let available = false;
let db: PrismaClient;

describe('Cycle Pass — real PostgreSQL', () => {
  before(async () => {
    available = await reachable(baseUrl());
    if (!available) return;
    const res = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
      cwd: ROOT, env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: '1' }, encoding: 'utf-8',
    });
    if (res.status !== 0) throw new Error(`migrate deploy failed: ${(res.stderr || res.stdout).slice(-800)}`);
    db = new PrismaClient({ datasourceUrl: url });
    await db.user.create({ data: { id: 'pA', phoneNumber: '09120000201', name: 'pA' } });
    await db.user.create({ data: { id: 'pB', phoneNumber: '09120000202', name: 'pB' } });
    setPrismaState(db, true);
  });

  after(async () => {
    setPrismaState(null, false);
    if (!available) return;
    await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
    await db.$disconnect().catch(() => undefined);
  });

  const user = async (id: string) => (await db.user.findUnique({ where: { id } }))!;
  const today = () => passGateToday();
  /** The user's free first season as it stands on its `day`-th day. */
  async function freeSeason(userId: string, id: string, day: number) {
    const startDate = addDaysToDate(today(), 1 - day);
    const endDate = addDaysToDate(startDate, 29);
    await db.cycle.create({ data: { id, userId, title: 'فصل', startDate, endDate, targetTheme: 'معنا', lengthDays: 90, rules: [] } });
    await db.user.update({ where: { id: userId }, data: { freeSeasonEndsOn: endDate, passMonthsLeft: 0, passExpiresAt: null } });
    return { startDate, endDate };
  }
  const input = (id: string, offset: number) => ({
    id, title: 'فصل', startDate: addDaysToDate(today(), offset), targetTheme: 'معنای کافی', clientLogicalToday: today(),
  }) as Parameters<typeof startSeason>[1];

  it('concurrent first starts: one free month; the pass months left are spent once', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const results = await Promise.all([0, 5, 10, 30].map((offset, i) => startSeason('pA', input(`s${i}`, offset)).catch((e) => e)));
    assert.equal(results.filter((r: any) => r?.cycle).length, 1);
    assert.equal(await db.cycle.count({ where: { userId: 'pA' } }), 1);
    assert.ok((await user('pA')).freeSeasonEndsOn);
    assert.equal((await user('pB')).freeSeasonEndsOn, null);
  });

  it('a failed start rolls back: no month spent, no window opened', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    await db.user.update({ where: { id: 'pB' }, data: { passMonthsLeft: 3 } });
    const taken = (await db.cycle.findFirst({ where: { userId: 'pA' } }))!.id;
    await assert.rejects(() => startSeason('pB', input(taken, 0)));
    const b = await user('pB');
    assert.deepEqual([b.passMonthsLeft, b.freeSeasonEndsOn], [3, null]);
    await db.user.update({ where: { id: 'pB' }, data: { passMonthsLeft: 0 } });
  });

  it('two devices tap «ادامه» at once: one month spent, one opened', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    await db.cycle.deleteMany({ where: { userId: 'pA' } });
    const { startDate, endDate } = await freeSeason('pA', 'go-on', 31);
    await db.user.update({ where: { id: 'pA' }, data: { passMonthsLeft: 1 } });
    const taps = (await Promise.all(Array.from({ length: 6 }, () => continueSeason('pA', 'go-on', endDate)))) as any[];
    assert.equal(taps.filter((r) => r.opened === true).length, 1);
    assert.equal(taps.filter((r) => r.opened === false).length, 5);
    const c = (await db.cycle.findUnique({ where: { id: 'go-on' } }))!;
    assert.deepEqual([c.endDate, c.passMonths, (await user('pA')).passMonthsLeft], [addDaysToDate(startDate, 59), 1, 0]);
    // Without the known end, concurrent taps still never go below zero or past what was held.
    await db.user.update({ where: { id: 'pA' }, data: { passMonthsLeft: 1 } });
    await Promise.all(Array.from({ length: 4 }, () => continueSeason('pA', 'go-on')));
    const after = (await db.cycle.findUnique({ where: { id: 'go-on' } }))!;
    assert.deepEqual([after.endDate, after.passMonths, (await user('pA')).passMonthsLeft], [addDaysToDate(startDate, 89), 2, 0]);
  });

  it('purchase: the payer gets its months once and the running season opens with it; B is untouched', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    await db.cycle.deleteMany({ where: { userId: 'pA' } });
    const { startDate, endDate } = await freeSeason('pA', 'bought', 31);
    await createSubscriptionRecord({ userId: 'pA', planId: 'cycle_pass_annual', amount: 590000, authority: 'W5-PG-AUTH' });
    // The gateway's answer arrives twice while the user taps «ادامه».
    const [first, second] = await Promise.all([
      completeSubscription('W5-PG-AUTH', 'REF-1', 'CARD'),
      completeSubscription('W5-PG-AUTH', 'REF-1', 'CARD'),
      continueSeason('pA', 'bought', endDate),
    ]);
    assert.deepEqual([first?.status, second?.status], ['SUCCESS', 'SUCCESS']);
    const c = (await db.cycle.findUnique({ where: { id: 'bought' } }))!;
    const a = await user('pA');
    assert.deepEqual([c.endDate, c.passMonths, a.passMonthsLeft, a.passPlanId], [addDaysToDate(startDate, 89), 2, 10, 'cycle_pass_annual']);
    assert.ok(a.passExpiresAt);
    const b = await user('pB');
    assert.deepEqual([b.passPlanId, b.passMonthsLeft, b.passExpiresAt], [null, 0, null]);
  });

  it('ADR-049 sweep: the gateway return and the sweep at once still give one pass; a deleted payer is skipped', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    // Hold the gateway's answer until both paths have asked, so they always overlap: otherwise the
    // return can finish before the sweep lists its rows, and there is no race left to test.
    let asked = 0;
    let release = () => {};
    const bothAsked = new Promise<void>((resolve) => { release = resolve; });
    setPaymentAdapterOverride({
      name: 'test', mode: 'provider-test',
      requestPayment: async () => { throw new Error('unused'); },
      buildRedirectUrl: (a) => a,
      readReturnAuthority: () => null,
      verifyPayment: async () => {
        asked += 1;
        if (asked === 2) release();
        await bothAsked;
        return { success: true, status: 'SUCCESS', refId: 'REF-SWEEP' };
      },
      normalizeProviderError: () => ({ code: 'X', messageFa: 'x', retryable: true }),
    });
    try {
      const sub = await createSubscriptionRecord({ userId: 'pB', planId: 'cycle_pass_90d', amount: 189000, authority: 'W5-SWEEP' });
      const hourAgo = new Date(Date.now() - 3_600_000);
      await db.subscription.update({ where: { authority: 'W5-SWEEP' }, data: { createdAt: hourAgo } });
      await db.subscription.create({ data: { planId: 'cycle_pass_90d', amount: 189000, authority: 'W5-GONE', createdAt: hourAgo } });
      const [summary] = await Promise.all([reconcilePendingPayments(), settlePayment(sub, getPaymentAdapter()!)]);
      assert.equal(summary.checked, 1);
      const b = (await db.user.findUnique({ where: { id: 'pB' } }))!;
      assert.equal(b.passMonthsLeft, 3);
      assert.equal((await db.subscription.findUnique({ where: { authority: 'W5-GONE' } }))!.status, 'PENDING');
    } finally {
      setPaymentAdapterOverride(null);
    }
  });

  it('reset keeps the free window and gives unused months back', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    await db.cycle.deleteMany({ where: { userId: 'pA' } });
    const { endDate } = await freeSeason('pA', 'to-reset', 5);
    await db.user.update({ where: { id: 'pA' }, data: { passMonthsLeft: 3 } });
    await continueSeason('pA', 'to-reset', endDate);
    assert.equal((await user('pA')).passMonthsLeft, 1);
    await resetUserTrainingData('pA');
    const a = await user('pA');
    assert.deepEqual([a.passMonthsLeft, a.freeSeasonEndsOn], [3, endDate]);
  });

  it('migration: a running or paused pass becomes whole months, an ended one none', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);
    const rows = [
      ['m-run', inDays(61), null, 3], ['m-short', inDays(3), null, 1], ['m-ended', inDays(-2), null, 0],
      ['m-paused', inDays(-1), inDays(-10), 1], ['m-none', null, null, 0],
    ] as const;
    for (const [id, passExpiresAt, passPausedAt] of rows) {
      await db.user.create({ data: { id, phoneNumber: `0912000${id}`, name: id, passExpiresAt, passPausedAt } });
    }
    const sql = fs.readFileSync(path.join(ROOT, 'prisma/migrations/20261226_season_months/migration.sql'), 'utf8');
    const backfill = sql.slice(sql.indexOf('UPDATE "User"'));
    // The connection's search_path is the scratch schema.
    await db.$executeRawUnsafe(backfill);
    for (const [id, , , months] of rows) assert.equal((await user(id)).passMonthsLeft, months, id);
  });
});
