/**
 * Wave 5 (ADR-040): the Cycle Pass gate over HTTP, on two accounts.
 * - Only POST /api/cycles and POST /api/goals can answer 402 PASS_REQUIRED.
 * - The free first season is claimed once, atomically, and given back if the create fails.
 * - Everything else stays open for a user without a pass ("records are never hostage").
 * - Pause: only between seasons, once per gap; a new season ends it.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { memoryStore, setPrismaState, createUser, createCycle, findUserById } from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { FREE_SEASON_DAYS } from '../../shared/offer/entitlement.js';
import { app } from '../../server.js';
import { grantTestPass } from './pass-test-helper.js';

const A = { id: 'user-pass-gate-a', phone: '09121117701' };
const B = { id: 'user-pass-gate-b', phone: '09121117702' };
const DAY = 86_400_000;
const isoDay = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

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

  const season = (id: string, start: number, days: number) => ({
    id,
    title: 'فصل',
    startDate: isoDay(start),
    endDate: isoDay(start + days - 1),
    targetTheme: 'معنای کافی برای ساخت فصل',
    lengthDays: days === 30 ? 30 : 90,
  });
  const goal = (id: string) => ({ id, title: 'هدف', dimension: 'body', startDate: isoDay(0), endDate: isoDay(20) });

  it('first season is free once; the second season needs a pass, for that account only', async () => {
    const first = await api(A.id, 'POST', '/api/cycles', season('c-a-1', 0, FREE_SEASON_DAYS));
    assert.equal(first.status, 200);
    assert.equal((await findUserById(A.id))?.freeSeasonEndsOn, isoDay(FREE_SEASON_DAYS - 1));

    const second = await api(A.id, 'POST', '/api/cycles', season('c-a-2', FREE_SEASON_DAYS, 30));
    assert.equal(second.status, 402);
    assert.equal(second.json.code, 'PASS_REQUIRED');
    assert.equal(second.json.reason, 'free_season_used');
    assert.match(second.json.messageFa, /سوابق/);

    // Account B is untouched by A's free season.
    assert.equal((await api(B.id, 'POST', '/api/cycles', season('c-b-1', 0, 30))).status, 200);

    grantTestPass(A.id);
    assert.equal((await api(A.id, 'POST', '/api/cycles', season('c-a-2', FREE_SEASON_DAYS, 90))).status, 200);
  });

  it(`a first season longer than ${FREE_SEASON_DAYS} days needs a pass and does not use the free season`, async () => {
    const long = await api(A.id, 'POST', '/api/cycles', season('c-a-long', 0, 90));
    assert.equal(long.status, 402);
    assert.equal(long.json.reason, 'free_season_length');
    assert.equal((await findUserById(A.id))?.freeSeasonEndsOn ?? null, null);
  });

  it('a replay of an existing season is not a new season (no 402)', async () => {
    await api(A.id, 'POST', '/api/cycles', season('c-a-1', 0, 30));
    const replay = await api(A.id, 'POST', '/api/cycles', season('c-a-1', 0, 30));
    assert.equal(replay.status, 200);
    assert.equal(replay.json.deduplicated, true);
  });

  it('a failed create gives the free season back', async () => {
    // Reserved sample id: refused by createCycle after the claim.
    const bad = await api(A.id, 'POST', '/api/cycles', season('cycle-1', 0, 30));
    assert.equal(bad.status, 400);
    assert.equal((await findUserById(A.id))?.freeSeasonEndsOn ?? null, null);
    assert.equal((await api(A.id, 'POST', '/api/cycles', season('c-a-1', 0, 30))).status, 200);
  });

  it('two concurrent first seasons: exactly one uses the free season', async () => {
    const [x, y] = await Promise.all([
      api(A.id, 'POST', '/api/cycles', season('c-a-x', 0, 30)),
      api(A.id, 'POST', '/api/cycles', season('c-a-y', 40, 30)),
    ]);
    assert.deepEqual([x.status, y.status].sort(), [200, 402]);
    assert.equal(memoryStore.cycles.filter((c) => c.userId === A.id).length, 1);
  });

  it('goals: free during the first season, 402 after it ends, open again with a pass', async () => {
    for (const u of [A, B]) memoryStore.users.find((x) => x.id === u.id)!.freeSeasonEndsOn = isoDay(29);
    assert.equal((await api(A.id, 'POST', '/api/goals', goal('g-a-1'))).status, 201);
    memoryStore.users.find((u) => u.id === A.id)!.freeSeasonEndsOn = '2020-01-01';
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

  it('records are never hostage: a lapsed user keeps logging, editing, archiving and restoring', async () => {
    const created = await createCycle(A.id, { title: 'فصل باز', startDate: isoDay(-5), endDate: isoDay(24) });
    const u = memoryStore.users.find((x) => x.id === A.id)!;
    u.freeSeasonEndsOn = '2020-01-01';
    u.passPlanId = 'cycle_pass_90d';
    u.passExpiresAt = new Date(Date.now() - 100 * DAY).toISOString();

    const responses = [
      await api(A.id, 'POST', '/api/logs', { cycleId: created.id, date: isoDay(0), wakeUp: true, clientLogicalToday: isoDay(0) }),
      await api(A.id, 'PUT', `/api/cycles/${created.id}?expectedRevision=${(created as any).revision ?? 1}`, { title: 'نام تازه' }),
      await api(A.id, 'GET', '/api/cycles'),
      await api(A.id, 'GET', '/api/logs'),
      await api(A.id, 'GET', '/api/goals'),
      await api(A.id, 'GET', '/api/pass'),
      await api(A.id, 'PUT', '/api/auth/profile', { name: 'نام' }),
    ];
    for (const r of responses) assert.notEqual(r.status, 402, JSON.stringify(r.json));
    assert.equal(responses[0].status, 200, JSON.stringify(responses[0].json));
    assert.equal(responses[1].status, 200, JSON.stringify(responses[1].json));
  });

  it('pause: refused while a season is open, allowed between seasons once, ended by a new season', async () => {
    grantTestPass(A.id, 60);
    await createCycle(A.id, { title: 'فصل باز', startDate: isoDay(-5), endDate: isoDay(24) });
    const open = await api(A.id, 'POST', '/api/pass/pause', {});
    assert.equal(open.status, 409);
    assert.equal(open.json.reason, 'season_open');

    memoryStore.cycles = [];
    await createCycle(A.id, { title: 'فصل تمام', startDate: isoDay(-40), endDate: isoDay(-11) });
    const paused = await api(A.id, 'POST', '/api/pass/pause', {});
    assert.equal(paused.status, 200, JSON.stringify(paused.json));
    assert.equal(paused.json.offer.pass, 'paused');
    // B's pass (none) is untouched.
    assert.equal((await findUserById(B.id))?.passPausedAt ?? null, null);

    assert.equal((await api(A.id, 'POST', '/api/pass/resume', {})).json.offer.pass, 'active');
    const again = await api(A.id, 'POST', '/api/pass/pause', {});
    assert.equal(again.status, 409);
    assert.equal(again.json.reason, 'paused_this_gap');

    // A season created while paused ends the pause.
    const user = memoryStore.users.find((x) => x.id === A.id)!;
    user.passLastPauseAt = null;
    assert.equal((await api(A.id, 'POST', '/api/pass/pause', {})).json.offer.pass, 'paused');
    assert.equal((await api(A.id, 'POST', '/api/cycles', season('c-a-new', 0, 90))).status, 200);
    const after = await findUserById(A.id);
    assert.equal(after?.passPausedAt ?? null, null);
  });

  it('pause: refused without a usable pass', async () => {
    const res = await api(A.id, 'POST', '/api/pass/pause', {});
    assert.equal(res.status, 409);
    assert.equal(res.json.reason, 'not_active');
  });
});
