/**
 * N5 (ADR-042 §6): a closed day keeps its meaning. The server refuses a change of a goal step's
 * weekdays and a goal range change that adds or removes a day before the device's today.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { memoryStore, setPrismaState, createUser } from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { changesClosedGoalDays } from '../../shared/engine/goalsEngine.js';
import { app } from '../../server.js';
import { grantTestPass } from './pass-test-helper.js';

const DAY = 86_400_000;
const isoDay = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const A = { id: 'user-n5-guard', phone: '09121117755' };

describe('changesClosedGoalDays (pure rule)', () => {
  const range = (startDate: string, endDate: string) => ({ startDate, endDate });
  const today = '2027-01-10';
  const changes = (from: [string, string], to: [string, string]) =>
    changesClosedGoalDays(range(...from), range(...to), today);

  it('allows moving the end anywhere from yesterday on', () => {
    assert.equal(changes(['2027-01-01', '2027-01-30'], ['2027-01-01', '2027-01-10']), false);
    assert.equal(changes(['2027-01-01', '2027-01-30'], ['2027-01-01', '2027-01-09']), false);
    assert.equal(changes(['2027-01-01', '2027-01-30'], ['2027-01-01', '2027-03-01']), false);
  });
  it('refuses removing or adding a closed day', () => {
    assert.equal(changes(['2027-01-01', '2027-01-30'], ['2027-01-01', '2027-01-08']), true);
    assert.equal(changes(['2027-01-01', '2027-01-30'], ['2027-01-02', '2027-01-30']), true);
    assert.equal(changes(['2027-01-05', '2027-01-30'], ['2027-01-01', '2027-01-30']), true);
    assert.equal(changes(['2027-01-01', '2027-01-05'], ['2027-01-01', '2027-01-20']), true);
  });
  it('allows any move of a range that has no closed day on either side', () => {
    assert.equal(changes(['2027-01-10', '2027-01-30'], ['2027-01-15', '2027-02-01']), false);
    assert.equal(changes(['2027-01-20', '2027-01-30'], ['2027-01-10', '2027-01-11']), false);
  });
});

describe('closed-day guard over HTTP (memory backend)', () => {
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
      users: [], cycles: [], dailyLogs: [], goals: [], goalHabits: [], goalHabitLinks: [], goalCheckins: [], reviews: [],
    });
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    process.env.FEATURE_FLAG_GOALS = 'true';
    await createUser({ phoneNumber: A.phone, name: A.id, passwordHash: hashPassword('Pass12345!'), isAdmin: false });
    memoryStore.users.find((x) => x.phoneNumber === A.phone)!.id = A.id;
    grantTestPass(A.id);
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

  async function makeGoal(start = -10, end = 20) {
    const res = await api('POST', '/api/goals', {
      id: 'g1', title: 'هدف', dimension: 'body', startDate: isoDay(start), endDate: isoDay(end),
    });
    assert.equal(res.status, 201);
    return res.json;
  }

  it('refuses a new weekday set and accepts the same one', async () => {
    await makeGoal();
    const habit = await api('POST', '/api/goals/g1/habits', { id: 'h1', title: 'گام', daysOfWeek: [1, 3] });
    assert.equal(habit.status, 201);
    for (const path of ['/api/goal-habits/h1', '/api/goals/g1/habits/h1']) {
      const refused = await api('PATCH', path, { daysOfWeek: [1, 4], expectedRevision: 1 });
      assert.equal(refused.status, 400, path);
      assert.equal(refused.json.code, 'VALIDATION_ERROR');
      assert.equal(refused.json.messageFa, 'برای تغییر روزها، این گام را بایگانی کن و گام تازه بساز.');
    }
    const same = await api('PATCH', '/api/goal-habits/h1', { daysOfWeek: [3, 1], title: 'گام تازه', expectedRevision: 1 });
    assert.equal(same.status, 200);
    assert.equal(same.json.title, 'گام تازه');
  });

  it('accepts shortening the end to today and refuses moving a past start', async () => {
    await makeGoal();
    const shorter = await api('PATCH', '/api/goals/g1', {
      endDate: isoDay(0), clientLogicalToday: isoDay(0), expectedRevision: 1,
    });
    assert.equal(shorter.status, 200);
    const moved = await api('PATCH', '/api/goals/g1', {
      startDate: isoDay(-5), clientLogicalToday: isoDay(0), expectedRevision: 2,
    });
    assert.equal(moved.status, 400);
    assert.equal(moved.json.code, 'VALIDATION_ERROR');
    const renamed = await api('PATCH', '/api/goals/g1', { title: 'نام تازه', status: 'completed', expectedRevision: 2 });
    assert.equal(renamed.status, 200);
  });

  it('judges a change that arrives a day later by the day it was made', async () => {
    await makeGoal();
    // Made yesterday on the device: the end is set to the day before that day.
    const late = await api('PATCH', '/api/goals/g1', {
      endDate: isoDay(-2), clientLogicalToday: isoDay(-1), expectedRevision: 1,
    });
    assert.equal(late.status, 200);
  });

  it('ignores an implausible device day and stays lenient without one (old queues)', async () => {
    await makeGoal();
    for (const clientLogicalToday of [isoDay(400), 'x']) {
      const res = await api('PATCH', '/api/goals/g1', {
        startDate: isoDay(-5), clientLogicalToday, expectedRevision: 1,
      });
      assert.equal(res.status, 400, clientLogicalToday);
    }
    const old = await api('PATCH', '/api/goals/g1', { endDate: isoDay(5), expectedRevision: 1 });
    assert.equal(old.status, 200);
    const rewrite = await api('PATCH', '/api/goals/g1', { startDate: isoDay(-5), expectedRevision: 2 });
    assert.equal(rewrite.status, 400);
  });
});
