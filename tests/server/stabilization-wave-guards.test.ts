/**
 * Owner wave 2026-12-15 items 1 and 5 (server side, memory backend):
 * - a home DailyLog before the cycle's start is refused (400 LOG_BEFORE_CYCLE_START);
 * - a goal habit's archive history (archivedPeriods) round-trips and is shape-checked.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { memoryStore, setPrismaState, createUser, createGoal, createCycle } from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';

const U = 'user-wave-guard-k27q';

describe('stabilization wave — server guards', () => {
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
    Object.assign(memoryStore, {
      users: [], cycles: [], dailyLogs: [], reviews: [], goals: [], goalHabits: [],
      goalCheckins: [], goalHabitLinks: [], goalPillarLinks: [], productEvents: [],
    });
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    process.env.FEATURE_FLAG_GOALS = 'true';
    await createUser({ phoneNumber: '09121119901', name: U, passwordHash: hashPassword('Pass12345!'), tier: 'free', isVip: false, isAdmin: false });
    memoryStore.users.find((u) => u.phoneNumber === '09121119901')!.id = U;
  });

  const token = () => generateToken({ userId: U, phoneNumber: '0912', isVip: false, tier: 'free', isAdmin: false, tokenVersion: 0 });
  async function api(p: string, init: { method?: string; body?: unknown } = {}) {
    const res = await fetch(`${baseUrl}${p}`, {
      method: init.method || 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  it('refuses a home log before the cycle start; accepts the start day', async () => {
    const cycle = await createCycle(U, { title: 'چرخهٔ آزمون', startDate: '2026-03-10', endDate: '2026-06-07' });
    const before = await api('/api/logs', { method: 'POST', body: { cycleId: cycle.id, date: '2026-03-09', clientLogicalToday: '2026-03-10', wakeUp: true } });
    assert.equal(before.status, 400);
    assert.equal(before.body.code, 'LOG_BEFORE_CYCLE_START');
    assert.equal(memoryStore.dailyLogs.some((l) => l.userId === U && l.date === '2026-03-09'), false);
    const onStart = await api('/api/logs', { method: 'POST', body: { cycleId: cycle.id, date: '2026-03-10', clientLogicalToday: '2026-03-10', wakeUp: true } });
    assert.equal(onStart.status, 200);
  });

  it('stores archivedPeriods and refuses a malformed period', async () => {
    const goal = await createGoal(U, { title: 'هدف آزمون', startDate: '2026-03-01', endDate: '2026-03-31' });
    const created = await api(`/api/goals/${goal.id}/habits`, { method: 'POST', body: { title: 'پیاده‌روی', daysOfWeek: [0, 1, 2, 3, 4, 5, 6], countFrom: '2026-03-01' } });
    assert.equal(created.status, 201);
    const habit = created.body;
    const ok = await api(`/api/goal-habits/${habit.id}`, {
      method: 'PATCH',
      body: { archivedAt: '2026-03-05T08:00:00.000Z', archivedPeriods: [{ from: '2026-03-05', untilExclusive: null }], expectedRevision: habit.revision },
    });
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.body.archivedPeriods, [{ from: '2026-03-05', untilExclusive: null }]);
    const bad = await api(`/api/goal-habits/${habit.id}`, {
      method: 'PATCH',
      body: { archivedPeriods: [{ from: '2026-03-08', untilExclusive: '2026-03-05' }], expectedRevision: ok.body.revision },
    });
    assert.equal(bad.status, 400);
  });
});
