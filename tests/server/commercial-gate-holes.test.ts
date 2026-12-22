/**
 * Commercial gate and season rules the server must decide itself (owner-decisions, ADR-041):
 * - goals need a season first (or a pass): no endless free goals before the free season starts;
 * - a season starts at most SEASON_START_LEAD_DAYS ahead, so the free window cannot be parked years away;
 * - floor and ceiling hold when `clientLogicalToday` is missing;
 * - `lengthDays` matches the range, the inherited streak is computed from the stored days,
 *   and a planned end can never be raised to lengthen a season.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { memoryStore, setPrismaState, createUser, createCycle, findUserById } from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import {
  latestSeasonStartDate,
  SEASON_START_LEAD_DAYS,
  SEASON_START_TOO_EARLY_FA,
  SEASON_START_TOO_LATE_FA,
} from '../../shared/engine/dayEditWindow.js';
import { app } from '../../server.js';
import { grantTestPass } from './pass-test-helper.js';

const A = { id: 'user-gate-holes-a', phone: '09121117711' };
const DAY = 86_400_000;
const isoDay = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

describe('season start ceiling (shared rule)', () => {
  const s = (startDate: string, endDate: string, extra = {}) => ({ id: startDate, startDate, endDate, ...extra });
  it('is today plus the lead, or the running season end plus the lead', () => {
    assert.equal(SEASON_START_LEAD_DAYS, 30);
    assert.equal(latestSeasonStartDate('2027-01-01', []), '2027-01-31');
    assert.equal(latestSeasonStartDate('2027-01-01', [s('2026-12-20', '2027-03-19')]), '2027-04-18');
  });
  it('a planned, archived or sample season never moves it (no endless chain)', () => {
    assert.equal(latestSeasonStartDate('2027-01-01', [s('2027-01-20', '2027-04-19')]), '2027-01-31');
    assert.equal(latestSeasonStartDate('2027-01-01', [s('2026-12-20', '2027-03-19', { isArchived: true })]), '2027-01-31');
    assert.equal(latestSeasonStartDate('2027-01-01', [s('2026-12-20', '2027-03-19', { id: 'cycle-1' })]), '2027-01-31');
  });
});

describe('commercial gate and season rules over HTTP (memory backend)', () => {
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
    await createUser({ phoneNumber: A.phone, name: A.id, passwordHash: hashPassword('Pass12345!'), isAdmin: false });
    memoryStore.users.find((x) => x.phoneNumber === A.phone)!.id = A.id;
  });

  async function api(method: string, p: string, body?: unknown) {
    const token = generateToken({ userId: A.id, phoneNumber: '0912', isAdmin: false, tokenVersion: 0 });
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, json: (await res.json().catch(() => null)) as any };
  }
  const season = (id: string, start: number, days: number, extra = {}) => ({
    id,
    title: 'فصل',
    startDate: isoDay(start),
    endDate: isoDay(start + days - 1),
    targetTheme: 'معنای کافی برای ساخت فصل',
    lengthDays: days,
    ...extra,
  });
  const goal = (id: string) => ({ id, title: 'هدف', dimension: 'body', startDate: isoDay(0), endDate: isoDay(20) });

  it('a goal before the first season is refused with its own reason, and open right after the season is made', async () => {
    const early = await api('POST', '/api/goals', goal('g-early'));
    assert.equal(early.status, 402);
    assert.equal(early.json.code, 'PASS_REQUIRED');
    assert.equal(early.json.reason, 'season_first');
    assert.match(early.json.messageFa, /رایگان/);
    assert.doesNotMatch(early.json.messageFa, /گذرنامه/);
    // The season form's optional mission: season first, then its goal.
    assert.equal((await api('POST', '/api/cycles', season('c1', 0, 30))).status, 200);
    assert.equal((await api('POST', '/api/goals', goal('g-early'))).status, 201);
  });

  it('a lapsed pass with an unused free season does not reopen free goals', async () => {
    const u = memoryStore.users.find((x) => x.id === A.id)!;
    u.passPlanId = 'cycle_pass_90d';
    u.passExpiresAt = new Date(Date.now() - DAY).toISOString();
    assert.equal((await api('POST', '/api/goals', goal('g-lapsed'))).status, 402);
  });

  it('a season parked in the far future is refused and the free season stays unused', async () => {
    const far = await api('POST', '/api/cycles', season('c-far', 1200, 30, { clientLogicalToday: isoDay(0) }));
    assert.equal(far.status, 400);
    assert.equal(far.json.messageFa, SEASON_START_TOO_LATE_FA);
    assert.equal((await findUserById(A.id))?.freeSeasonEndsOn ?? null, null);
    assert.equal((await api('POST', '/api/cycles', season('c-near', 20, 30, { clientLogicalToday: isoDay(0) }))).status, 200);
  });

  it('floor and ceiling hold without clientLogicalToday', async () => {
    const old = await api('POST', '/api/cycles', season('c-old', -20, 30));
    assert.equal(old.status, 400);
    assert.equal(old.json.messageFa, SEASON_START_TOO_EARLY_FA);
    assert.equal((await api('POST', '/api/cycles', season('c-far', 1200, 30))).status, 400);
  });

  it('lengthDays must match the range; a missing one is read from the range', async () => {
    grantTestPass(A.id);
    assert.equal((await api('POST', '/api/cycles', season('c-odd', 0, 30, { lengthDays: 90 }))).status, 400);
    assert.equal((await api('POST', '/api/cycles', season('c-long', 0, 400, { lengthDays: 90 }))).status, 400);
    const derived = await api('POST', '/api/cycles', season('c-derived', 0, 30, { lengthDays: undefined }));
    assert.equal(derived.status, 200);
    assert.equal(derived.json.cycle.lengthDays, 30);
  });

  it('the inherited streak comes from the stored days, never from the request', async () => {
    const forged = await api('POST', '/api/cycles', season('c-forged', 0, 30, { inheritedStreak: 999 }));
    assert.equal(forged.status, 200);
    assert.equal(forged.json.cycle.inheritedStreak, 0);
    const put = await api('PUT', '/api/cycles/c-forged?expectedRevision=1', { inheritedStreak: 999, lengthDays: 90 });
    assert.equal(put.status, 200);
    assert.equal(put.json.cycle.inheritedStreak, 0);
    assert.equal(put.json.cycle.lengthDays, 30);
  });

  it('a real streak is handed over by the server when the next season follows on', async () => {
    grantTestPass(A.id);
    const prev = await createCycle(A.id, { title: 'قبلی', startDate: isoDay(-31), endDate: isoDay(-2), lengthDays: 30 });
    for (const d of [-4, -3, -2]) {
      memoryStore.dailyLogs.push({
        id: `l${d}`, userId: A.id, cycleId: prev.id, date: isoDay(d),
        wakeUp: true, workout: true, study: true, journal: true, revision: 1,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      } as any);
    }
    const next = await api('POST', '/api/cycles', season('c-next', 0, 30, { clientLogicalToday: isoDay(0) }));
    assert.equal(next.status, 200, JSON.stringify(next.json));
    assert.equal(next.json.cycle.inheritedStreak, 3);
  });

  it('a planned end cannot be raised to lengthen a season; early end and its restore still work', async () => {
    assert.equal((await api('POST', '/api/cycles', season('c1', 0, 30))).status, 200);
    const raise = await api('PUT', '/api/cycles/c1?expectedRevision=1', { plannedEndDate: isoDay(900) });
    assert.equal(raise.status, 400);
    const both = await api('PUT', '/api/cycles/c1?expectedRevision=1', { plannedEndDate: isoDay(900), endDate: isoDay(900) });
    assert.equal(both.status, 400);
    const early = await api('PUT', '/api/cycles/c1?expectedRevision=1', {
      endDate: isoDay(0), plannedEndDate: isoDay(29), endedEarlyAt: new Date().toISOString(),
    });
    assert.equal(early.status, 200, JSON.stringify(early.json));
    const back = await api('PUT', '/api/cycles/c1?expectedRevision=2', { endDate: isoDay(29), plannedEndDate: null, endedEarlyAt: null });
    assert.equal(back.status, 200, JSON.stringify(back.json));
    assert.equal(back.json.cycle.endDate, isoDay(29));
  });
});
