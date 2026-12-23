/**
 * Phase 2A — critical DB/engine fixes (docs/current/architecture.md §4, domain-rules.md §4,
 * api.md). One file per phase so each claim of the PR has a contract test next to it.
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  memoryStore,
  setPrismaState,
  findUserById,
  createUser,
  updateUser,
  createCycle,
  createReview,
} from '../../server/db/index.js';
import * as otpModule from '../../server/db/otp.js';
import * as eventsModule from '../../server/db/events.js';
import { requiresDurableDatabase } from '../../server/config/security.js';
import { upsertDailyLogSchema, upsertGoalCheckinSchema } from '../../server/utils/validation.js';
import { latestLoggableDate, isFutureLogDate } from '../../server/utils/logDateWindow.js';
import { shouldAttemptBootQuickLogin, isDevBuild } from '../../src/app/bootAutoLogin.js';
import { computeCycleMetrics, createEmptyCycleMetrics } from '../../shared/engine/bushidoCalculations.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import {
  isSampleCycle,
  isReservedSampleCycleId,
  sampleCycleIdForUser,
  SAMPLE_CYCLE_ID,
} from '../../shared/engine/sampleData.js';
import { seedUserData } from '../../server/db/base.js';
import type { Cycle } from '../../shared/types.js';
import { readAppShellSource } from '../contracts/appShellSource';

const root = path.resolve(import.meta.dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const boom = () => {
  throw Object.assign(new Error('db down'), { code: 'P1001' });
};

afterEach(() => {
  setPrismaState(null, false);
});

describe('2A-1 boot quick-login is a dev-build convenience only', () => {
  it('never attempts it outside a dev build, with a token, or after explicit logout', () => {
    assert.equal(shouldAttemptBootQuickLogin({ isDevBuild: false, hasToken: false, explicitLogout: false }), false);
    assert.equal(shouldAttemptBootQuickLogin({ isDevBuild: true, hasToken: true, explicitLogout: false }), false);
    assert.equal(shouldAttemptBootQuickLogin({ isDevBuild: true, hasToken: false, explicitLogout: true }), false);
    assert.equal(shouldAttemptBootQuickLogin({ isDevBuild: true, hasToken: false, explicitLogout: false }), true);
  });

  it('outside Vite (no import.meta.env) the build is not dev', () => {
    assert.equal(isDevBuild(), false);
  });

  it('App.tsx boot path sends quick-login only behind shouldAttemptBootQuickLogin', () => {
    const src = readAppShellSource();
    const boot = src.slice(src.indexOf('const syncBootData'), src.indexOf("fetch('/api/auth/me'"));
    assert.match(boot, /shouldAttemptBootQuickLogin\(\{ isDevBuild: isDevBuild\(\)/);
    assert.doesNotMatch(boot, /if \(!currentToken && !isExplicitLogout\)/);
  });
});

describe('2A-2 fail-closed: an active PostgreSQL is the only source', () => {
  it('no Prisma catch in server/db logs-and-falls-back to memoryStore', () => {
    const dir = path.join(root, 'server/db');
    const offenders: string[] = [];
    for (const f of fs.readdirSync(dir)) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      if (/falling back|fall back to local|saving to local store|updating local store|reading local store/i.test(src)) {
        offenders.push(f);
      }
    }
    assert.deepEqual(offenders, []);
  });

  it('users: a Prisma error propagates and nothing is written to memoryStore', async () => {
    const before = memoryStore.users.length;
    setPrismaState({ user: { findUnique: boom, findFirst: boom, create: boom, update: boom } } as any, true);
    await assert.rejects(() => findUserById('u-x'), /db down/);
    await assert.rejects(() => createUser({ phoneNumber: '09125550000', name: 'x', isAdmin: false }), /db down/);
    assert.equal(memoryStore.users.length, before);
  });

  it('users: a Prisma miss is a miss, never a memoryStore hit', async () => {
    memoryStore.users.push({ id: 'ghost-in-memory', createdAt: '', updatedAt: '' } as any);
    setPrismaState({ user: { findUnique: async () => null } } as any, true);
    assert.equal(await findUserById('ghost-in-memory'), null);
    memoryStore.users = memoryStore.users.filter((u) => u.id !== 'ghost-in-memory');
  });

  it('updateUser: Super Admin shield reads the ACTIVE source (memoryStore empty under Prisma)', async () => {
    let written: any = null;
    const masterRow = { id: 'admin-master-001', phoneNumber: null, email: null, isAdmin: true, passPlanId: 'cycle_pass_annual', passExpiresAt: new Date('2099-01-01'), createdAt: new Date(), updatedAt: new Date() };
    setPrismaState({
      user: {
        findUnique: async () => masterRow,
        update: async (args: any) => {
          written = args.data;
          return { ...masterRow, ...args.data };
        },
      },
    } as any, true);
    await updateUser('admin-master-001', { isAdmin: false, name: 'x' } as any);
    assert.equal(written.isAdmin, true);
    assert.equal(written.name, 'x');
  });

  it('reviews / OTP / events: Prisma errors propagate', async () => {
    setPrismaState({
      review: { findUnique: async () => null, findFirst: async () => null, findMany: async () => [], create: boom },
      otpCode: { findFirst: boom, updateMany: boom, create: boom },
      productEvent: { createMany: boom, findMany: boom },
    } as any, true);
    await assert.rejects(
      () => createReview('u-1', { scope: 'home_weekly', periodStart: '2026-12-01', periodEnd: '2026-12-07', decision: 'continue' } as any),
      /db down/
    );
    await assert.rejects(() => otpModule.findActiveOtpChallenge('09120000001', 'register'), /db down/);
    await assert.rejects(() => eventsModule.listProductEventsForUser('u-1'), /db down/);
  });

  it('OTP: an active Prisma never consults or mirrors into memoryStore (no stale challenge reuse)', async () => {
    memoryStore.otpCodes.push({ id: 'stale', identifier: '09120000002', purpose: 'register', verified: false, consumedAt: null, createdAt: new Date().toISOString() } as any);
    setPrismaState({ otpCode: { findFirst: async () => null } } as any, true);
    assert.equal(await otpModule.findActiveOtpChallenge('09120000002', 'register'), null);
    memoryStore.otpCodes = memoryStore.otpCodes.filter((o) => o.id !== 'stale');
  });

  it('dead baseLoadLocalStore() call is gone from initializeDatabase', () => {
    assert.doesNotMatch(read('server/db/index.ts'), /baseLoadLocalStore/);
  });
});

describe('2A-2 durable database requirement follows NODE_ENV OR APP_ENV', () => {
  const saved = { NODE_ENV: process.env.NODE_ENV, APP_ENV: process.env.APP_ENV };
  const set = (nodeEnv?: string, appEnv?: string) => {
    if (nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = nodeEnv;
    if (appEnv === undefined) delete process.env.APP_ENV; else process.env.APP_ENV = appEnv;
  };
  afterEach(() => set(saved.NODE_ENV, saved.APP_ENV));

  it('requires PostgreSQL for production build, APP_ENV production/staging and invalid APP_ENV', () => {
    set('production', undefined);
    assert.equal(requiresDurableDatabase(), true);
    set('production', 'staging'); // every Vercel deploy: NODE_ENV=production
    assert.equal(requiresDurableDatabase(), true);
    set('development', 'production');
    assert.equal(requiresDurableDatabase(), true);
    set('development', 'staging');
    assert.equal(requiresDurableDatabase(), true);
    set('development', 'bogus');
    assert.equal(requiresDurableDatabase(), true);
  });

  it('allows memory only for local development and tests', () => {
    set('development', undefined);
    assert.equal(requiresDurableDatabase(), false);
    set('test', 'test');
    assert.equal(requiresDurableDatabase(), false);
  });

  it('server/db and server boot use the one predicate (not NODE_ENV-only isProduction)', () => {
    assert.doesNotMatch(read('server/db/index.ts'), /isProduction\(\)/);
    assert.match(read('server.ts'), /if \(requiresDurableDatabase\(\)\) \{\s*isDbInitialized = false;/);
  });
});

describe('2A-3 day zero has no discipline verdict', () => {
  const cycle: Cycle = {
    id: 'c-zero',
    title: 'فصل',
    startDate: '2026-12-15',
    endDate: '2027-03-14',
    targetTheme: 'x',
    inheritedStreak: 0,
    isArchived: false,
    reportRead: false,
  } as Cycle;

  it('evaluatedDays 0 → no closed-day rate yet', () => {
    const m = computeCycleMetrics(cycle, [], [cycle], '2026-12-15', NO_GOAL_FOCUS);
    assert.equal(m.evaluatedDays, 0);
    assert.equal('disciplineScore' in m, false);
    assert.equal('disciplinePercentage' in m, false);
    assert.equal('disciplineLevel' in m, false);
    assert.equal('needsIntervention' in m, false); // dead field removed (2026-12-15)
  });

  it('the empty-metrics placeholder carries no shelved discipline fields', () => {
    const m = createEmptyCycleMetrics();
    assert.equal(m.evaluatedDays, 0);
    assert.equal('disciplineScore' in m, false);
    assert.equal('disciplineLevel' in m, false);
  });

  it('once a day is closed evaluatedDays is positive', () => {
    const m = computeCycleMetrics(cycle, [], [cycle], '2026-12-17', NO_GOAL_FOCUS);
    assert.ok(m.evaluatedDays > 0);
  });
});

describe('2A-3 sample cycle is detected by reserved id, never by title', () => {
  it('a real cycle titled «(نمونه)» stays real and writable', () => {
    assert.equal(isSampleCycle({ id: 'cycle-abc', title: 'آزمون (نمونه) من' }), false);
  });

  it('client and server seeds use reserved ids', () => {
    assert.equal(isSampleCycle({ id: SAMPLE_CYCLE_ID }), true);
    assert.equal(seedUserData('u-9').cycle.id, sampleCycleIdForUser('u-9'));
    assert.equal(isSampleCycle(seedUserData('u-9').cycle), true);
  });

  it('the server refuses to store a cycle under a reserved sample id', async () => {
    for (const id of [SAMPLE_CYCLE_ID, sampleCycleIdForUser('u-reserved')]) {
      assert.equal(isReservedSampleCycleId(id), true);
      await assert.rejects(
        () => createCycle('u-reserved', { id, title: 't', startDate: '2026-01-01', endDate: '2026-03-31', targetTheme: 'معنا' }),
        (e: any) => e.code === 'VALIDATION_ERROR'
      );
    }
  });

  it('sampleData.ts no longer reads the title', () => {
    const src = read('shared/engine/sampleData.ts');
    const fn = src.slice(src.indexOf('export function isSampleCycle'), src.indexOf('export function clearSampleRecords'));
    assert.doesNotMatch(fn, /cycle\.title|SAMPLE_TITLE_MARKER/);
  });
});

describe('2A-4 server rejects overlapping cycles', () => {
  const user = 'u-overlap-2a';
  const base = { title: 'فصل اول', targetTheme: 'معنا', lengthDays: 90 };

  afterEach(() => {
    memoryStore.cycles = memoryStore.cycles.filter((c) => c.userId !== user);
  });

  it('400 CYCLE_OVERLAP when a new range shares a day with a live cycle', async () => {
    await createCycle(user, { ...base, id: 'c-a', startDate: '2026-01-01', endDate: '2026-03-31' });
    await assert.rejects(
      () => createCycle(user, { ...base, id: 'c-b', startDate: '2026-03-31', endDate: '2026-06-28' }),
      (e: any) => e.code === 'CYCLE_OVERLAP' && e.status === 400
    );
  });

  it('back-to-back ranges and an idempotent retry are allowed; an archived peer keeps its days', async () => {
    await createCycle(user, { ...base, id: 'c-a', startDate: '2026-01-01', endDate: '2026-03-31' });
    await createCycle(user, { ...base, id: 'c-b', startDate: '2026-04-01', endDate: '2026-06-29' });
    const again = await createCycle(user, { ...base, id: 'c-b', startDate: '2026-04-01', endDate: '2026-06-29' });
    assert.equal(again.id, 'c-b');
    memoryStore.cycles.find((c) => c.id === 'c-b')!.isArchived = true;
    await assert.rejects(
      () => createCycle(user, { ...base, id: 'c-c', startDate: '2026-06-28', endDate: '2026-09-25' }),
      (e: any) => e.code === 'CYCLE_OVERLAP'
    );
  });

  it('end before start is a validation error', async () => {
    await assert.rejects(
      () => createCycle(user, { ...base, id: 'c-z', startDate: '2026-05-01', endDate: '2026-04-01' }),
      (e: any) => e.code === 'VALIDATION_ERROR'
    );
  });
});

describe('2A-4 future log dates are refused server-side', () => {
  const now = Date.parse('2026-12-15T09:00:00Z');

  it('latest loggable date is the Pacific/Kiritimati civil date', () => {
    assert.equal(latestLoggableDate(now), '2026-12-15');
    assert.equal(latestLoggableDate(Date.parse('2026-12-15T10:00:00Z')), '2026-12-16');
    assert.equal(isFutureLogDate('2026-12-15', now), false);
    assert.equal(isFutureLogDate('2026-12-16', now), true);
  });

  it('DailyLog and GoalCheckin schemas reject a day that has not started anywhere', () => {
    const far = '2099-01-01';
    const log = upsertDailyLogSchema.safeParse({ cycleId: 'c', date: far });
    assert.equal(log.success, false);
    const chk = upsertGoalCheckinSchema.safeParse({ goalHabitId: 'h', date: far, state: 'done' });
    assert.equal(chk.success, false);
  });

  it('today is accepted; an old goal check-in only inside the device\'s late-log window (ADR-038)', () => {
    const today = new Date().toISOString().slice(0, 10);
    assert.equal(upsertDailyLogSchema.safeParse({ cycleId: 'c', date: today }).success, true);
    assert.equal(upsertGoalCheckinSchema.safeParse({ goalHabitId: 'h', date: '2026-01-01', state: 'done' }).success, false);
    assert.equal(
      upsertGoalCheckinSchema.safeParse({ goalHabitId: 'h', date: '2026-01-01', state: 'done', clientLogicalToday: '2026-01-03' }).success,
      true
    );
    assert.equal(
      upsertGoalCheckinSchema.safeParse({ goalHabitId: 'h', date: '2026-01-01', state: 'done', clientLogicalToday: '2026-01-04' }).success,
      false
    );
  });
});

describe('admin «فصل فعال» counts seasons running today, not unarchived ones (ADR-046 §4)', () => {
  const user = 'u-f1-active';
  const base = { title: 'فصل', targetTheme: 'معنا', lengthDays: 90 };
  const clear = () => {
    memoryStore.cycles = memoryStore.cycles.filter((c) => c.userId !== user);
  };
  it('a finished, planned or ended-early season is never active; an archive flag changes nothing', async () => {
    setPrismaState(null, false);
    clear();
    const { adminGetOverviewStats } = await import('../../server/db/subscriptions.js');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date());
    const shift = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    const before = (await adminGetOverviewStats()).activeCycles;
    await createCycle(user, { ...base, id: 'f1-past', startDate: shift(-60), endDate: shift(-31) });
    await createCycle(user, { ...base, id: 'f1-now', startDate: shift(-30), endDate: shift(59) });
    await createCycle(user, { ...base, id: 'f1-next', startDate: shift(60), endDate: shift(149) });
    assert.equal((await adminGetOverviewStats()).activeCycles, before + 1);
    const now = memoryStore.cycles.find((c) => c.id === 'f1-now')!;
    now.isArchived = true;
    assert.equal((await adminGetOverviewStats()).activeCycles, before + 1);
    Object.assign(now, { endDate: today, endedEarlyAt: new Date().toISOString() });
    assert.equal((await adminGetOverviewStats()).activeCycles, before);
    clear();
  });
});
