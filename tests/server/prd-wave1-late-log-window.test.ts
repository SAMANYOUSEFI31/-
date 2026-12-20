/**
 * PRD wave 1 (ADR-038, owner boundary م۲): a day's facts — pillar ticks, «مأموریت امروز», goal
 * check-ins — are writable for today and the two previous logical days. The server judges a
 * write by the device's logical day at write time (`clientLogicalToday`), so a valid offline tick
 * is never refused later. Reflection (note, optional autopsy) stays open on every past day.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { memoryStore, setPrismaState, createUser, createCycle } from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import {
  earliestLoggableDate,
  LATE_LOG_WINDOW_CLOSED,
  LATE_LOG_WINDOW_MESSAGE_FA,
  lateWindowLogicalToday,
  latestLoggableDate,
} from '../../server/utils/logDateWindow.js';
import { addDaysToDate, civilDateInTimeZone } from '../../shared/utils/dateUtils.js';
import { app } from '../../server.js';

const U = 'user-late-window-m2';
const OLD_DAY = '2026-03-05';

describe('late-log window: logical day claim', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');

  it('uses the device logical day when it has started somewhere on Earth', () => {
    assert.equal(lateWindowLogicalToday('2026-03-10', now), '2026-03-10');
    assert.equal(earliestLoggableDate(now, '2026-03-10'), '2026-03-08');
  });

  it('falls back to the earliest logical today on Earth for a missing, malformed or future claim', () => {
    const fallback = civilDateInTimeZone(new Date(now - 4 * 3_600_000), 'Etc/GMT+12');
    assert.equal(lateWindowLogicalToday(undefined, now), fallback);
    assert.equal(lateWindowLogicalToday('not-a-date', now), fallback);
    assert.equal(lateWindowLogicalToday(addDaysToDate(latestLoggableDate(now), 1), now), fallback);
    assert.equal(earliestLoggableDate(now), addDaysToDate(fallback, -2));
  });
});

describe('late-log window: HTTP write path', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';
  let cycleId = '';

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
    Object.assign(memoryStore, { users: [], cycles: [], dailyLogs: [] });
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    await createUser({ phoneNumber: '09121119902', name: U, passwordHash: hashPassword('Pass12345!'), tier: 'free', isVip: false, isAdmin: false });
    memoryStore.users.find((u) => u.phoneNumber === '09121119902')!.id = U;
    cycleId = (await createCycle(U, { title: 'چرخهٔ پنجره', startDate: '2026-03-01', endDate: '2026-05-29' })).id;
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

  it('refuses a pillar tick on a closed day with a typed, Persian error', async () => {
    const res = await api('/api/logs', { method: 'POST', body: { cycleId, date: OLD_DAY, wakeUp: true } });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, LATE_LOG_WINDOW_CLOSED);
    assert.equal(res.body.messageFa, LATE_LOG_WINDOW_MESSAGE_FA);
    assert.equal(memoryStore.dailyLogs.some((l) => l.userId === U && l.date === OLD_DAY), false);
  });

  it('accepts a tick the device made on that day, even when it arrives months later', async () => {
    const res = await api('/api/logs', {
      method: 'POST',
      body: { cycleId, date: OLD_DAY, wakeUp: true, focusGoalHabitId: 'gh-1', clientLogicalToday: OLD_DAY },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.log.wakeUp, true);
    assert.equal(res.body.log.focusGoalHabitId, 'gh-1');
    assert.equal('clientLogicalToday' in res.body.log, false, 'the claim is not stored');
  });

  it('judges the window as today and the two previous logical days of the claim', async () => {
    const inside = await api('/api/logs', {
      method: 'POST',
      body: { cycleId, date: '2026-03-08', study: true, clientLogicalToday: '2026-03-10' },
    });
    assert.equal(inside.status, 200);
    const outside = await api('/api/logs', {
      method: 'POST',
      body: { cycleId, date: '2026-03-07', study: true, clientLogicalToday: '2026-03-10' },
    });
    assert.equal(outside.status, 400);
    assert.equal(outside.body.code, LATE_LOG_WINDOW_CLOSED);
  });

  it('keeps note and autopsy open on a closed day, but not its facts or the mission', async () => {
    const note = await api('/api/logs', { method: 'POST', body: { cycleId, date: OLD_DAY, notes: 'روز سختی بود' } });
    assert.equal(note.status, 200, 'a note on an old day with no row is reflection, not a fact');
    const rev = note.body.log.revision;

    const autopsy = await api('/api/logs', {
      method: 'POST',
      body: { cycleId, date: OLD_DAY, notes: 'روز سختی بود', failureReason: 'خواب', expectedRevision: rev },
    });
    assert.equal(autopsy.status, 200);

    const tick = await api('/api/logs', {
      method: 'POST',
      body: { cycleId, date: OLD_DAY, wakeUp: true, notes: 'روز سختی بود', expectedRevision: autopsy.body.log.revision },
    });
    assert.equal(tick.status, 400);
    assert.equal(tick.body.code, LATE_LOG_WINDOW_CLOSED);

    const mission = await api(`/api/logs/${note.body.log.id}`, {
      method: 'PUT',
      body: { focusGoalHabitId: 'gh-2', expectedRevision: autopsy.body.log.revision },
    });
    assert.equal(mission.status, 400);
    assert.equal(mission.body.code, LATE_LOG_WINDOW_CLOSED);
  });

  it('refuses a goal check-in outside the window and lets the device claim through', async () => {
    process.env.FEATURE_FLAG_GOALS = 'true';
    const refused = await api('/api/goal-checkins', {
      method: 'POST',
      body: { goalHabitId: 'gh-missing', date: OLD_DAY, state: 'done' },
    });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.code, 'VALIDATION_ERROR');
    assert.equal(refused.body.messageFa, LATE_LOG_WINDOW_MESSAGE_FA);
    const claimed = await api('/api/goal-checkins', {
      method: 'POST',
      body: { goalHabitId: 'gh-missing', date: OLD_DAY, state: 'done', clientLogicalToday: OLD_DAY },
    });
    assert.notEqual(claimed.body?.messageFa, LATE_LOG_WINDOW_MESSAGE_FA, 'past the window check; the unknown habit fails later');
  });

  it('refuses deleting a closed day that holds facts; the device claim reopens it', async () => {
    const created = await api('/api/logs', {
      method: 'POST',
      body: { cycleId, date: OLD_DAY, wakeUp: true, clientLogicalToday: OLD_DAY },
    });
    assert.equal(created.status, 200);
    const refused = await api(`/api/logs/${created.body.log.id}`, {
      method: 'DELETE',
      body: { expectedRevision: created.body.log.revision },
    });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.code, LATE_LOG_WINDOW_CLOSED);
    const allowed = await api(`/api/logs/${created.body.log.id}`, {
      method: 'DELETE',
      body: { expectedRevision: created.body.log.revision, clientLogicalToday: OLD_DAY },
    });
    assert.equal(allowed.status, 200);
  });
});
