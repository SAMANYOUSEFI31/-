/**
 * Cycle Pass on a real PostgreSQL (ADR-040). Runs the production Prisma paths on a scratch schema
 * built from every migration (including 20261222_wave5_cycle_pass).
 *
 * Proves:
 *  - the free first season is claimed once even under concurrent claims, and only the same claim
 *    is released; user B (two-account isolation) is never touched;
 *  - a verified purchase writes the pass once (duplicate verify adds nothing) for the payer only;
 *  - reset keeps the account-level free-season marker and the pass.
 *
 * Skips when no local/CI PostgreSQL is reachable (same URL rules as m4-reset-postgres).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { getPaymentAdapter, reconcilePendingPayments, setPaymentAdapterOverride, settlePayment } from '../../server/payment/index.js';
import { PrismaClient } from '@prisma/client';
import {
  setPrismaState,
  claimFreeSeason,
  releaseFreeSeason,
  createSubscriptionRecord,
  completeSubscription,
  resetUserTrainingData,
} from '../../server/db/index.js';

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

  it('free season: one winner among concurrent claims; release only undoes the same claim', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const results = await Promise.all(['2027-01-30', '2027-02-28', '2027-03-30', '2027-04-29'].map((d) => claimFreeSeason('pA', d)));
    assert.equal(results.filter(Boolean).length, 1);
    const won = (await db.user.findUnique({ where: { id: 'pA' } }))!.freeSeasonEndsOn!;
    await releaseFreeSeason('pA', won === '2027-01-30' ? '2027-02-28' : '2027-01-30');
    assert.equal((await db.user.findUnique({ where: { id: 'pA' } }))!.freeSeasonEndsOn, won, 'another claim cannot release it');
    assert.equal((await db.user.findUnique({ where: { id: 'pB' } }))!.freeSeasonEndsOn, null);
    await releaseFreeSeason('pA', won);
    assert.equal((await db.user.findUnique({ where: { id: 'pA' } }))!.freeSeasonEndsOn, null);
    assert.equal(await claimFreeSeason('pA', '2027-01-30'), true);
  });

  it('purchase: the payer gets the pass once; B is untouched', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    await createSubscriptionRecord({ userId: 'pA', planId: 'cycle_pass_annual', amount: 590000, authority: 'W5-PG-AUTH' });
    const first = await completeSubscription('W5-PG-AUTH', 'REF-1', 'CARD');
    const second = await completeSubscription('W5-PG-AUTH', 'REF-2', 'CARD');
    assert.equal(first?.status, 'SUCCESS');
    assert.equal(second?.refId, 'REF-1');
    const a = (await db.user.findUnique({ where: { id: 'pA' } }))!;
    assert.equal(a.passPlanId, 'cycle_pass_annual');
    const days = Math.round((a.passExpiresAt!.getTime() - Date.now()) / 86_400_000);
    assert.equal(days, 365);
    const b = (await db.user.findUnique({ where: { id: 'pB' } }))!;
    assert.equal(b.passPlanId, null);
    assert.equal(b.passExpiresAt, null);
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
      assert.equal(Math.round((b.passExpiresAt!.getTime() - Date.now()) / 86_400_000), 90);
      assert.equal((await db.subscription.findUnique({ where: { authority: 'W5-GONE' } }))!.status, 'PENDING');
    } finally {
      setPaymentAdapterOverride(null);
    }
  });

  it('reset keeps the free-season marker and the pass (account level)', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const before = (await db.user.findUnique({ where: { id: 'pA' } }))!;
    await resetUserTrainingData('pA');
    const after = (await db.user.findUnique({ where: { id: 'pA' } }))!;
    assert.equal(after.freeSeasonEndsOn, before.freeSeasonEndsOn);
    assert.equal(after.passExpiresAt?.getTime(), before.passExpiresAt?.getTime());
  });
});
