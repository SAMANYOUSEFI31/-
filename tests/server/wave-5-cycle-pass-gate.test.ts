/**
 * The Cycle Pass gate over HTTP, on two accounts (ADR-047).
 * - Only POST /api/cycles, POST /api/cycles/:id/continue and POST /api/goals can answer 402.
 * - The first month is free once; the window can neither be doubled nor stretched.
 * - Everything else stays open for a user without a pass, on day 31, 45 and 90 too.
 * - A purchase opens the running season on the server; one month is never spent twice.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  memoryStore, setPrismaState, createUser, findUserById, createSubscriptionRecord, completeSubscription, resetUserTrainingData,
} from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { passGateToday } from '../../shared/offer/entitlement.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { computeCycleMetrics } from '../../shared/engine/bushidoCalculations.js';
import { app } from '../../server.js';
import { grantTestPass } from './pass-test-helper.js';

const A = { id: 'user-pass-gate-a', phone: '09121117701' };
const B = { id: 'user-pass-gate-b', phone: '09121117702' };
/** Calendar days counted from the day the gates judge by. */
const isoDay = (offset: number) => addDaysToDate(passGateToday(), offset);

describe('Cycle Pass gate (memory backend, two accounts)', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';

  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
        resolve();
      })
    );
  });
  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.env = { ...originalEnv };
  });
  beforeEach(async () => {
    setPrismaState(null, false);
    clearRateLimitStore();
    Object.assign(memoryStore, { users: [], cycles: [], dailyLogs: [], goals: [], goalHabits: [], goalCheckins: [], reviews: [] });
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    process.env.FEATURE_FLAG_GOALS = 'true';
    for (const u of [A, B]) {
      await createUser({ phoneNumber: u.phone, name: u.id, passwordHash: hashPassword('Pass12345!'), isAdmin: false });
      memoryStore.users.find((x) => x.phoneNumber === u.phone)!.id = u.id;
    }
  });

  async function api(userId: string, method: string, p: string, body?: unknown) {
    const token = generateToken({ userId, phoneNumber: '0912', isAdmin: false, tokenVersion: 0 });
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, json: (await res.json().catch(() => null)) as any };
  }

  /** What a client sends: no range of its own (an old client's `endDate` is ignored). */
  const start = (userId: string, id: string, offset = 0, extra = {}) =>
    api(userId, 'POST', '/api/cycles', {
      id, title: 'فصل', startDate: isoDay(offset), targetTheme: 'معنای کافی برای ساخت فصل', ...extra,
    });
  const goOn = (userId: string, id: string, knownEndDate?: string) =>
    api(userId, 'POST', `/api/cycles/${id}/continue`, knownEndDate ? { knownEndDate } : {});
  const goal = (id: string) => ({ id, title: 'هدف', dimension: 'body', startDate: isoDay(0), endDate: isoDay(20) });
  const row = (userId: string) => memoryStore.users.find((u) => u.id === userId)!;

  /** The free first season as it stands on its `day`-th day. */
  function seedFreeSeason(userId: string, id: string, day: number, over = {}) {
    const startDate = isoDay(1 - day);
    const now = new Date().toISOString();
    memoryStore.cycles.push({
      id, userId, title: 'فصل', startDate, endDate: addDaysToDate(startDate, 29), targetTheme: 'معنا', lengthDays: 90,
      passMonths: 0, inheritedStreak: 0, rules: [], isArchived: false, reportRead: false, revision: 1,
      createdAt: now, updatedAt: now, ...over,
    } as any);
    row(userId).freeSeasonEndsOn = addDaysToDate(startDate, 29);
    return startDate;
  }
  const cycle = (id: string) => memoryStore.cycles.find((c) => c.id === id)!;
  async function buy(userId: string, authority: string, planId = 'cycle_pass_90d') {
    await createSubscriptionRecord({ userId, planId, amount: 189000, authority });
    return completeSubscription(authority, `REF-${authority}`, 'CARD');
  }

  it('the first month is free; the server writes the range whatever the client asks for', async () => {
    const first = await start(A.id, 'c-a-1', 0, { endDate: isoDay(400), lengthDays: 90, passMonths: 9 });
    assert.equal(first.status, 200, JSON.stringify(first.json));
    assert.deepEqual([first.json.cycle.endDate, first.json.cycle.lengthDays, first.json.cycle.passMonths], [isoDay(29), 90, 0]);
    assert.equal((await findUserById(A.id))?.freeSeasonEndsOn, isoDay(29));

    const second = await start(A.id, 'c-a-2', 30);
    assert.equal(second.status, 402);
    assert.equal(second.json.code, 'PASS_REQUIRED');
    assert.equal(second.json.reason, 'free_season_used');
    assert.match(second.json.messageFa, /سوابق/);

    // Account B is untouched by A's free month.
    assert.equal((await start(B.id, 'c-b-1')).status, 200);
    grantTestPass(A.id, 3);
    const paid = await start(A.id, 'c-a-2', 30);
    assert.deepEqual([paid.status, paid.json.cycle.endDate, paid.json.cycle.passMonths], [200, isoDay(119), 3]);
    assert.equal(row(A.id).passMonthsLeft, 0);
  });

  it('a replay of an existing season is not a new season and spends nothing', async () => {
    grantTestPass(A.id, 4);
    assert.equal((await start(A.id, 'c-a-1')).json.cycle.passMonths, 2);
    const replay = await start(A.id, 'c-a-1');
    assert.equal(replay.status, 200);
    assert.equal(replay.json.deduplicated, true);
    assert.equal(row(A.id).passMonthsLeft, 2);
  });

  it('a failed start costs nothing: no month, no free window', async () => {
    // Reserved sample id: refused by createCycle after the decision.
    grantTestPass(A.id, 3);
    assert.equal((await start(A.id, 'cycle-1')).status, 400);
    assert.equal((await findUserById(A.id))?.freeSeasonEndsOn ?? null, null);
    assert.equal(row(A.id).passMonthsLeft, 3);
    assert.equal((await start(A.id, 'c-a-1')).status, 200);
  });

  it('two concurrent first seasons: exactly one uses the free month', async () => {
    const [x, y] = await Promise.all([start(A.id, 'c-a-x'), start(A.id, 'c-a-y', 30)]);
    assert.deepEqual([x.status, y.status].sort(), [200, 402]);
    assert.equal(memoryStore.cycles.filter((c) => c.userId === A.id).length, 1);
  });

  it('delete and start again inside the free window: free, and the window stays where it was', async () => {
    const startDate = seedFreeSeason(A.id, 'c-old', 11);
    const windowEnd = addDaysToDate(startDate, 29);
    for (const id of ['c-again', 'c-third']) {
      const old = memoryStore.cycles.find((c) => c.userId === A.id)!;
      assert.equal((await api(A.id, 'DELETE', `/api/cycles/${old.id}?expectedRevision=1`)).status, 200);
      const again = await start(A.id, id);
      assert.deepEqual([again.status, again.json.cycle.endDate], [200, windowEnd], id);
      assert.equal(row(A.id).freeSeasonEndsOn, windowEnd);
    }
  });

  it('a pass bought on day 1, 5, 30, 31 or 33 gives the same season, opened by the server alone', async () => {
    for (const day of [1, 5, 30, 31, 33]) {
      memoryStore.cycles = [];
      Object.assign(row(A.id), { passMonthsLeft: 0, passPlanId: null, passExpiresAt: null });
      const startDate = seedFreeSeason(A.id, 'c-a', day);
      await buy(A.id, `AUTH-${day}`);
      assert.deepEqual([cycle('c-a').endDate, cycle('c-a').passMonths, row(A.id).passMonthsLeft], [addDaysToDate(startDate, 89), 2, 1], `day ${day}`);
    }
    assert.equal(row(B.id).passMonthsLeft ?? 0, 0);
  });

  it('bought on day 45 it waits for «ادامه», which then gives the same season', async () => {
    const startDate = seedFreeSeason(A.id, 'c-a', 45);
    await buy(A.id, 'AUTH-45');
    assert.deepEqual([cycle('c-a').passMonths, row(A.id).passMonthsLeft], [0, 3]);
    const res = await goOn(A.id, 'c-a', addDaysToDate(startDate, 29));
    assert.deepEqual([res.status, res.json.opened, res.json.cycle.endDate], [200, true, addDaysToDate(startDate, 89)]);
    assert.equal(row(A.id).passMonthsLeft, 1);
  });

  it('a verified payment counted twice adds its months once', async () => {
    await buy(A.id, 'AUTH-X');
    await completeSubscription('AUTH-X', 'REF-2', 'CARD');
    assert.equal(row(A.id).passMonthsLeft, 3);
  });

  it('«ادامه»: 402 without a month, and a second tap or a late replay spends nothing', async () => {
    const known = addDaysToDate(seedFreeSeason(A.id, 'c-a', 31), 29);
    const refused = await goOn(A.id, 'c-a', known);
    assert.deepEqual([refused.status, refused.json.code, refused.json.reason], [402, 'PASS_REQUIRED', 'months_needed']);
    grantTestPass(A.id, 1);
    const taps = await Promise.all([goOn(A.id, 'c-a', known), goOn(A.id, 'c-a', known), goOn(A.id, 'c-a', known)]);
    assert.deepEqual(taps.map((r) => r.status), [200, 200, 200]);
    assert.deepEqual(taps.map((r) => r.json.opened).sort(), [false, false, true]);
    assert.deepEqual([cycle('c-a').passMonths, row(A.id).passMonthsLeft], [1, 0]);
    // Another account can neither see nor open it.
    grantTestPass(B.id, 3);
    assert.equal((await goOn(B.id, 'c-a')).status, 404);
    assert.equal(row(B.id).passMonthsLeft, 3);
  });

  it('«ادامه» that no pass could help is a 409, never a 402, and spends nothing', async () => {
    grantTestPass(A.id, 3);
    seedFreeSeason(A.id, 'c-a', 61);
    const late = await goOn(A.id, 'c-a');
    assert.deepEqual([late.status, late.json.code, late.json.reason], [409, 'SEASON_NOT_CONTINUABLE', 'month_passed']);
    assert.equal(row(A.id).passMonthsLeft, 3);
  });

  it('a device clock cannot open a month: the day it sends is not read by the gate', async () => {
    seedFreeSeason(A.id, 'c-a', 31);
    for (const claimed of [isoDay(-40), isoDay(60)]) {
      const res = await api(A.id, 'POST', '/api/cycles/c-a/continue', { clientLogicalToday: claimed, endDate: isoDay(89) });
      assert.notEqual(res.status, 200, claimed);
      const next = await start(A.id, `c-${claimed}`, 0, { clientLogicalToday: claimed });
      assert.notEqual(next.status, 200, claimed);
    }
    assert.equal(cycle('c-a').endDate, isoDay(-1));
    assert.equal(memoryStore.cycles.length, 1);
    const put = await api(A.id, 'PUT', '/api/cycles/c-a?expectedRevision=1', { endDate: isoDay(29) });
    assert.equal(put.status, 400, 'an open end is never raised by an edit');
  });

  it('going on keeps the days logged in between and the streak', async () => {
    const startDate = seedFreeSeason(A.id, 'c-a', 33);
    for (let n = 25; n <= 33; n++) {
      memoryStore.dailyLogs.push({
        id: `l${n}`, userId: A.id, cycleId: 'c-a', date: addDaysToDate(startDate, n - 1),
        wakeUp: true, workout: true, study: true, journal: true, revision: 1,
      } as any);
    }
    const before = JSON.stringify(memoryStore.dailyLogs);
    grantTestPass(A.id, 2);
    assert.equal((await goOn(A.id, 'c-a')).status, 200);
    assert.equal(JSON.stringify(memoryStore.dailyLogs), before);
    const logs = memoryStore.dailyLogs as any[];
    const m = computeCycleMetrics(cycle('c-a') as any, logs, [cycle('c-a')] as any, isoDay(0), NO_GOAL_FOCUS);
    assert.equal(m.pureStreak, 9);
  });

  it('closing early or deleting gives unused months back; returning to the season takes them again', async () => {
    grantTestPass(A.id, 2);
    await start(A.id, 'c-a');
    assert.deepEqual([cycle('c-a').endDate, row(A.id).passMonthsLeft], [isoDay(89), 0]);
    const closed = await api(A.id, 'PUT', '/api/cycles/c-a?expectedRevision=1', {
      endDate: isoDay(0), plannedEndDate: isoDay(89), endedEarlyAt: new Date().toISOString(),
    });
    assert.equal(closed.status, 200, JSON.stringify(closed.json));
    assert.deepEqual([closed.json.cycle.passMonths, closed.json.cycle.plannedEndDate, row(A.id).passMonthsLeft], [0, isoDay(29), 2]);
    // The client may still name the old planned end; it gets what the season holds plus the pass.
    const back = await api(A.id, 'PUT', '/api/cycles/c-a?expectedRevision=2', { endDate: isoDay(89), plannedEndDate: null, endedEarlyAt: null });
    assert.deepEqual([back.status, back.json.cycle.endDate, back.json.cycle.passMonths, row(A.id).passMonthsLeft], [200, isoDay(89), 2, 0]);
    assert.equal((await api(A.id, 'DELETE', '/api/cycles/c-a?expectedRevision=3')).status, 200);
    assert.equal(row(A.id).passMonthsLeft, 2);
    // Reset is a deletion of every season: same months, and the free window stays used.
    const window = row(A.id).freeSeasonEndsOn;
    await start(A.id, 'c-b');
    await resetUserTrainingData(A.id);
    assert.deepEqual([row(A.id).passMonthsLeft, row(A.id).freeSeasonEndsOn], [2, window]);
  });

  it('«بستن فصل» of a month review: the opened month goes back whole, and «ادامه» can still follow', async () => {
    seedFreeSeason(A.id, 'c-a', 32);
    grantTestPass(A.id, 1);
    assert.equal((await goOn(A.id, 'c-a')).status, 200);
    assert.deepEqual([cycle('c-a').passMonths, row(A.id).passMonthsLeft], [1, 0]);
    const monthEnd = addDaysToDate(cycle('c-a').startDate, 29);
    const revision = cycle('c-a').revision;
    const closed = await api(A.id, 'PUT', `/api/cycles/c-a?expectedRevision=${revision}`, {
      endDate: monthEnd, plannedEndDate: cycle('c-a').endDate, endedEarlyAt: new Date().toISOString(), reportRead: true,
    });
    assert.equal(closed.status, 200, JSON.stringify(closed.json));
    // Closed on the last day of a month it holds: complete, not cut short.
    assert.deepEqual([closed.json.cycle.endDate, closed.json.cycle.endedEarlyAt ?? null, row(A.id).passMonthsLeft], [monthEnd, null, 1]);
    const again = await goOn(A.id, 'c-a', monthEnd);
    assert.deepEqual([again.status, again.json.cycle.passMonths, row(A.id).passMonthsLeft], [200, 1, 0]);
  });

  it('the month review is open on day 31 without a pass, and its note has the ordinary ceiling', async () => {
    const startDate = seedFreeSeason(A.id, 'c-a', 31);
    const review = (note: string) =>
      api(A.id, 'POST', '/api/reviews', { scope: 'monthly', cycleId: 'c-a', periodStart: startDate, periodEnd: addDaysToDate(startDate, 29), decision: 'continue', note });
    assert.equal((await review('ا'.repeat(281))).status, 400);
    const saved = await review('خواب زودتر');
    assert.ok(saved.status === 200 || saved.status === 201, JSON.stringify(saved.json));
    assert.equal((await api(A.id, 'GET', '/api/reviews?scope=monthly')).json.length, 1);
  });

  it('an old copy of the season in another edit never closes the months opened since', async () => {
    seedFreeSeason(A.id, 'c-a', 5);
    const old = cycle('c-a').endDate;
    await buy(A.id, 'AUTH-STALE');
    const opened = cycle('c-a').endDate;
    assert.ok(opened > old);
    const res = await api(A.id, 'PUT', '/api/cycles/c-a?expectedRevision=2', { title: 'نام تازه', endDate: old, plannedEndDate: null, endedEarlyAt: null });
    assert.deepEqual([res.status, res.json.cycle.title, res.json.cycle.endDate, res.json.cycle.passMonths], [200, 'نام تازه', opened, 2]);
    assert.equal(row(A.id).passMonthsLeft, 1);
  });

  it('goals: free while a season is open, 402 after it, open again with a pass', async () => {
    seedFreeSeason(A.id, 'c-a', 5);
    seedFreeSeason(B.id, 'c-b', 5);
    assert.equal((await api(A.id, 'POST', '/api/goals', goal('g-a-1'))).status, 201);
    memoryStore.cycles = memoryStore.cycles.filter((c) => c.userId !== A.id);
    seedFreeSeason(A.id, 'c-a', 31);
    const refused = await api(A.id, 'POST', '/api/goals', goal('g-a-2'));
    assert.equal(refused.status, 402);
    assert.equal(refused.json.code, 'PASS_REQUIRED');
    assert.match(refused.json.messageFa, /تیک اهداف فعلی/);
    // Replay of the goal that exists is not a new goal.
    assert.equal((await api(A.id, 'POST', '/api/goals', goal('g-a-1'))).status, 201);
    // B is unaffected.
    assert.equal((await api(B.id, 'POST', '/api/goals', goal('g-b-1'))).status, 201);
    grantTestPass(A.id);
    assert.equal((await api(A.id, 'POST', '/api/goals', goal('g-a-2'))).status, 201);
  });

  for (const day of [31, 45, 90]) {
    it(`records are never hostage: on day ${day} without a pass everything but the three writes is open`, async () => {
      seedFreeSeason(A.id, 'c-a', day);
      const date = isoDay(0);
      const log = await api(A.id, 'POST', '/api/logs', { cycleId: 'c-a', date, wakeUp: true, clientLogicalToday: date });
      assert.equal(log.status, 200, JSON.stringify(log.json));
      const responses = [
        await api(A.id, 'POST', '/api/logs', { cycleId: 'c-a', date: isoDay(-1), workout: true, clientLogicalToday: date }),
        // The same writes arriving late, as the offline queue sends them.
        await api(A.id, 'POST', '/api/logs', { cycleId: 'c-a', date, study: true, expectedRevision: 1, clientLogicalToday: date, clientOperationId: `op-${day}` }),
        await api(A.id, 'PUT', '/api/cycles/c-a?expectedRevision=1', { title: 'نام تازه' }),
        await api(A.id, 'POST', '/api/reviews', {
          scope: 'cycle_end', cycleId: 'c-a', periodStart: cycle('c-a').startDate, periodEnd: cycle('c-a').endDate, decision: 'stop',
        }),
        await api(A.id, 'GET', '/api/cycles'),
        await api(A.id, 'GET', '/api/logs'),
        await api(A.id, 'GET', '/api/goals'),
        await api(A.id, 'GET', '/api/reviews'),
        await api(A.id, 'PUT', '/api/auth/profile', { name: 'نام' }),
      ];
      for (const [k, r] of responses.entries()) assert.ok(r.status < 300, `${k}: ${r.status} ${JSON.stringify(r.json)}`);
    });
  }
});
