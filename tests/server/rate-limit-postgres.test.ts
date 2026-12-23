/**
 * ADR-044 on a real PostgreSQL: rate-limit counters are shared by every instance (they do not live
 * in this process's memory), exact under parallel hits, and store no phone number or IP address.
 * OTP attempts are exact under parallel guesses too.
 *
 * Skips when no local/CI PostgreSQL is reachable (same URL rules as m4-reset-postgres).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { setPrismaState } from '../../server/db/index.js';
import { hitBucket, releaseBucketHit, sweepExpiredBuckets, clearMemoryBuckets, memoryBucketCount } from '../../server/db/rateLimit.js';
import { createOtpRecord, takeOtpAttempt } from '../../server/db/otp.js';
import { deleteUserAccount } from '../../server/db/deleteAccount.js';
import type { DBOtpCode } from '../../server/db/base.js';
import { hashPassword } from '../../server/config/security.js';
import { reserveSms, SMS_PER_PHONE_DAILY_MAX } from '../../server/sms/budget.js';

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

const schema = `rate_limit_${process.pid}_${Date.now()}`;
const url = withSchema(baseUrl(), schema);
const PHONE = '09121117741';
const WINDOW = 60_000;
let available = false;
let db: PrismaClient;

describe('shared rate-limit store on PostgreSQL', () => {
  before(async () => {
    available = await reachable(baseUrl());
    if (!available) return;
    const res = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
      cwd: ROOT, env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: '1' }, encoding: 'utf-8',
    });
    if (res.status !== 0) throw new Error(`migrate deploy failed: ${(res.stderr || res.stdout).slice(-800)}`);
    db = new PrismaClient({ datasourceUrl: url });
    setPrismaState(db, true);
  });

  after(async () => {
    setPrismaState(null, false);
    if (!available) return;
    await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
    await db.$disconnect().catch(() => undefined);
  });

  it('parallel hits are each counted once, and another instance goes on from the same count', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const key = `auth-id:compound:203.0.113.10:${PHONE}`;
    clearMemoryBuckets();
    const hits = await Promise.all(Array.from({ length: 30 }, () => hitBucket(key, WINDOW)));
    assert.deepEqual(hits.map((h) => h.count).sort((a, b) => a - b), Array.from({ length: 30 }, (_, i) => i + 1));
    assert.equal(memoryBucketCount(), 0, 'nothing is counted in this process');
    assert.equal((await hitBucket(key, WINDOW)).count, 31);
    await releaseBucketHit(key);
    assert.equal((await hitBucket(key, WINDOW)).count, 31);
  });

  it('a window ends at its reset time and starts again, whatever the session time zone', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const zonedUrl = new URL(url);
    zonedUrl.searchParams.set('options', '-c timezone=Asia/Tehran');
    const zoned = new PrismaClient({ datasourceUrl: zonedUrl.toString() });
    const [{ TimeZone: zone }] = await zoned.$queryRawUnsafe<{ TimeZone: string }[]>('SHOW TimeZone');
    assert.equal(zone, 'Asia/Tehran');
    setPrismaState(zoned, true);
    try {
      const now = Date.now();
      const first = await hitBucket('window', WINDOW, now);
      assert.equal(first.resetTime, now + WINDOW);
      assert.equal((await hitBucket('window', WINDOW, now + WINDOW - 1)).count, 2);
      const next = await hitBucket('window', WINDOW, now + WINDOW + 1);
      assert.deepEqual(next, { count: 1, resetTime: now + 2 * WINDOW + 1 });
      // The sweep compares in UTC too: a live window stays, an ended one goes.
      const end = next.resetTime;
      await sweepExpiredBuckets(end - 1);
      assert.equal((await hitBucket('window', WINDOW, end - 1)).count, 2);
      const before = await db.rateLimitBucket.count();
      await sweepExpiredBuckets(end + 1);
      assert.ok((await db.rateLimitBucket.count()) < before);
    } finally {
      setPrismaState(db, true);
      await zoned.$disconnect();
    }
  });

  it('a failed sweep keeps the shared count', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    t.mock.method(Math, 'random', () => 0);
    const warn = t.mock.method(console, 'warn', () => undefined);
    await hitBucket('sweep-fails', WINDOW);
    const broken = new Proxy(db, {
      get: (target, prop) =>
        prop === 'rateLimitBucket' ? { deleteMany: async () => { throw new Error('down'); } } : Reflect.get(target, prop),
    });
    setPrismaState(broken, true);
    try {
      assert.equal((await hitBucket('sweep-fails', WINDOW)).count, 2);
      assert.equal(warn.mock.callCount(), 1);
    } finally {
      setPrismaState(db, true);
    }
  });

  it('stores no phone number and no IP address', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const rows = await db.rateLimitBucket.findMany();
    assert.ok(rows.length > 0);
    for (const row of rows) assert.match(row.key, /^[0-9a-f]{64}$/);
  });

  it('the SMS cap holds under parallel requests', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const all = await Promise.all(Array.from({ length: 25 }, () => reserveSms(PHONE)));
    assert.equal(all.filter((r) => r.allowed).length, SMS_PER_PHONE_DAILY_MAX);
  });

  it('parallel guesses use at most the allowed attempts', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    await db.otpCode.create({
      data: { id: 'otp-1', identifier: PHONE, purpose: 'PASSWORD_RESET', codeHash: 'x', expiresAt: new Date(Date.now() + 60_000), attempts: 0, maxAttempts: 5 },
    });
    const taken = await Promise.all(Array.from({ length: 25 }, () => takeOtpAttempt('otp-1', 5)));
    assert.equal(taken.filter((n) => n !== null).length, 5);
    assert.equal((await db.otpCode.findUnique({ where: { id: 'otp-1' } }))?.attempts, 5);
  });

  it('no phone number outlives its account or its day in the code table', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    const code = (id: string, identifier: string, expiresAt: Date) => ({ id, identifier, purpose: 'PHONE_REGISTRATION', codeHash: 'x', expiresAt });
    const GONE = '09120000301';
    await db.user.create({ data: { id: 'gone', phoneNumber: GONE, passwordHash: await hashPassword('Secret-123') } });
    await db.otpCode.createMany({
      data: [
        code('signup', GONE, new Date()), // sign-up codes have no userId: the cascade misses them
        code('old', '09120000302', new Date(Date.now() - 2 * 86_400_000)),
        code('other', '09120000303', new Date()),
      ],
    });
    assert.deepEqual(await deleteUserAccount({ userId: 'gone', password: 'Secret-123' }), { ok: true });
    assert.equal(await db.otpCode.count({ where: { identifier: GONE } }), 0);
    const now = new Date().toISOString();
    await createOtpRecord({
      ...code('new', '09120000304', new Date()), expiresAt: now, verified: false, attempts: 0, maxAttempts: 5,
      userId: null, lastSentAt: now, createdAt: now, updatedAt: now,
    } as DBOtpCode);
    assert.equal(await db.otpCode.findUnique({ where: { id: 'old' } }), null);
    assert.ok(await db.otpCode.findUnique({ where: { id: 'other' } }));
  });

  it('a broken store falls back to memory instead of blocking sign-in', async (t) => {
    if (!available) return t.skip('no local PostgreSQL reachable');
    setPrismaState({ $queryRaw: async () => { throw new Error('down'); } } as never, true);
    clearMemoryBuckets();
    try {
      assert.equal((await hitBucket('fallback', WINDOW)).count, 1);
      assert.equal((await hitBucket('fallback', WINDOW)).count, 2);
    } finally {
      setPrismaState(db, true);
    }
  });
});
