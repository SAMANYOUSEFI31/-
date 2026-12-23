import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  memoryStore,
  setPrismaState,
  createUser,
  createGoal,
  createGoalHabit,
  upsertGoalCheckin,
  deleteGoalCheckin,
  updateGoal,
  getUserGoals,
  getUserGoalCheckins,
  deleteGoalsForUser,
} from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';
import { createGoalSchema } from '../../server/utils/validation.js';
import { PRODUCT_LIMITS } from '../../shared/config/limits.js';
import { HABIT_BANK_VERSION } from '../../shared/data/habitBank.js';

describe('S3 Goals API + memory db + flag gating', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';
  const userId = 'user-goals-s3-001';
  const password = 'SecretPass123!';
  const knownHash = hashPassword(password);

  before(async () => {
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    process.env.FEATURE_FLAG_GOALS = 'true';
    process.env.FEATURE_FLAG_GOAL_HIERARCHY = 'true';
    process.env.FEATURE_FLAG_HABIT_BANK = 'true';
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    process.env = { ...originalEnv };
  });

  beforeEach(() => {
    setPrismaState(null, false);
    clearRateLimitStore();
    memoryStore.users = [];
    memoryStore.cycles = [];
    memoryStore.dailyLogs = [];
    memoryStore.reviews = [];
    memoryStore.goals = [];
    memoryStore.goalHabits = [];
    memoryStore.goalCheckins = [];
    memoryStore.productEvents = [];
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    process.env.FEATURE_FLAG_GOALS = 'true';
    process.env.FEATURE_FLAG_GOAL_HIERARCHY = 'true';
    process.env.FEATURE_FLAG_HABIT_BANK = 'true';
  });

  afterEach(() => {
    clearRateLimitStore();
  });

  async function seedUser() {
    await createUser({
      phoneNumber: '09125556677',
      name: 'جنگجوی اهداف',
      passwordHash: knownHash,
      isAdmin: false,
    });
    const user = memoryStore.users.find((u) => u.phoneNumber === '09125556677');
    assert.ok(user);
    user.id = userId;
    // Goals open beside a season (ADR-044, 047).
    memoryStore.cycles.push({ id: 'cyc-open', userId, startDate: '2026-01-01', endDate: '2099-01-01', revision: 1 } as any);
    return user;
  }

  function tokenFor(uid = userId) {
    return generateToken({
      userId: uid,
      phoneNumber: '09125556677',
      isAdmin: false,
      tokenVersion: 0,
    });
  }

  async function api(path: string, init: RequestInit = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenFor()}`,
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { res, body };
  }

  it('zod rejects duration > 89 days', () => {
    const bad = createGoalSchema.safeParse({
      title: 'بلند',
      startDate: '2026-01-01',
      endDate: '2026-04-02',
    });
    assert.equal(bad.success, false);
  });

  it('creates goal, habit, checkin on memory backend', async () => {
    await seedUser();
    const goal = await createGoal(userId, {
      title: 'هدف ریشه',
      startDate: '2026-01-01',
      endDate: '2026-01-14',
      meaning: 'چرایی کوتاه',
      dimension: 'body',
    });
    assert.equal(goal.status, 'active');
    assert.equal(goal.revision, 1);

    const habit = await createGoalHabit(userId, goal.id, {
      bankItemId: 'walk_30',
    });
    assert.equal(habit.title, 'پیاده‌روی ۳۰ دقیقه');
    assert.equal(habit.bankVersion, HABIT_BANK_VERSION);
    assert.deepEqual(habit.daysOfWeek, [0, 1, 2, 3, 4, 5, 6]);

    const checkin = await upsertGoalCheckin(userId, {
      goalHabitId: habit.id,
      date: '2026-01-05',
      state: 'done',
      clientOperationId: 'op-1',
    });
    assert.equal(checkin.state, 'done');

    const again = await upsertGoalCheckin(userId, {
      goalHabitId: habit.id,
      date: '2026-01-05',
      state: 'done',
      clientOperationId: 'op-1',
      expectedRevision: 1,
    });
    assert.equal(again.revision, 1);

    const updated = await upsertGoalCheckin(userId, {
      goalHabitId: habit.id,
      date: '2026-01-05',
      state: 'missed',
      expectedRevision: 1,
      clientOperationId: 'op-2',
    });
    assert.equal(updated.state, 'missed');
    assert.equal(updated.revision, 2);
  });

  it('rejects child outside parent and depth > 2 via db layer', async () => {
    await seedUser();
    const root = await createGoal(userId, {
      title: 'ریشه',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    });
    await assert.rejects(
      () =>
        createGoal(userId, {
          title: 'خارج',
          parentId: root.id,
          startDate: '2025-12-01',
          endDate: '2026-01-10',
        }),
      (err: any) => err.code === 'GOAL_PLACEMENT_INVALID'
    );
    const child = await createGoal(userId, {
      title: 'فرزند',
      parentId: root.id,
      startDate: '2026-01-05',
      endDate: '2026-01-20',
    });
    await assert.rejects(
      () =>
        createGoal(userId, {
          title: 'نوه',
          parentId: child.id,
          startDate: '2026-01-06',
          endDate: '2026-01-10',
        }),
      (err: any) => err.code === 'GOAL_PLACEMENT_INVALID'
    );
  });

  it('archives only (no hard delete) and enforces temporary limits', async () => {
    await seedUser();
    const g = await createGoal(userId, {
      title: 'آرشیو',
      startDate: '2026-01-01',
      endDate: '2026-01-07',
    });
    const archived = await updateGoal(userId, g.id, {
      status: 'archived',
      expectedRevision: 1,
    });
    assert.equal(archived.status, 'archived');
    assert.ok(archived.endedAt);

    await assert.rejects(
      () =>
        createGoal(userId, {
          title: 'سقف',
          startDate: '2026-02-01',
          endDate: '2026-02-07',
          limits: { ...PRODUCT_LIMITS, maxGoals: 1 },
        }),
      (err: any) => err.code === 'LIMIT_EXCEEDED'
    );
  });

  it('HTTP endpoints refuse cleanly when goals flag is OFF', async () => {
    await seedUser();
    process.env.FEATURE_FLAG_GOALS = 'false';
    const { res, body } = await api('/api/goals', {
      method: 'POST',
      body: JSON.stringify({
        title: 'بسته',
        startDate: '2026-01-01',
        endDate: '2026-01-07',
      }),
    });
    assert.equal(res.status, 403);
    assert.equal(body.code, 'FEATURE_DISABLED');
  });

  it('HTTP CRUD works when goals flag ON', async () => {
    await seedUser();
    const created = await api('/api/goals', {
      method: 'POST',
      body: JSON.stringify({
        title: 'هدف API',
        startDate: '2026-01-01',
        endDate: '2026-01-14',
        dimension: 'mind',
      }),
    });
    assert.equal(created.res.status, 201);
    const goalId = created.body.id;

    const habit = await api(`/api/goals/${goalId}/habits`, {
      method: 'POST',
      body: JSON.stringify({ bankItemId: 'read_20_pages' }),
    });
    assert.equal(habit.res.status, 201);

    const checkin = await api('/api/goal-checkins', {
      method: 'POST',
      body: JSON.stringify({
        goalHabitId: habit.body.id,
        date: '2026-01-05',
        clientLogicalToday: '2026-01-05',
        state: 'done',
      }),
    });
    assert.equal(checkin.res.status, 201);

    const review = await api('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({
        scope: 'goal_end',
        goalId,
        periodStart: '2026-01-01',
        periodEnd: '2026-01-14',
        decision: 'complete',
      }),
    });
    assert.equal(review.res.status, 201);

    const archived = await api(`/api/goals/${goalId}/archive`, {
      method: 'POST',
      body: JSON.stringify({ expectedRevision: 1 }),
    });
    assert.equal(archived.res.status, 200);
    assert.equal(archived.body.status, 'archived');
  });

  it('revision-checked DELETE goal-checkin undoes to unlogged (memory)', async () => {
    await seedUser();
    const g = await createGoal(userId, {
      title: 'Undo goal',
      startDate: '2026-01-01',
      endDate: '2026-01-14',
    });
    const h = await createGoalHabit(userId, g.id, { title: 'عادت undo' });
    const created = await upsertGoalCheckin(userId, {
      goalHabitId: h.id,
      date: '2026-01-05',
      state: 'done',
    });
    assert.equal(created.revision, 1);

    await assert.rejects(
      () =>
        deleteGoalCheckin(userId, {
          goalHabitId: h.id,
          date: '2026-01-05',
          expectedRevision: 99,
        }),
      (err: any) => err.name === 'ConcurrencyConflictError' || err.code === 'CONFLICT'
    );

    const deleted = await deleteGoalCheckin(userId, {
      id: created.id,
      goalHabitId: h.id,
      date: '2026-01-05',
      expectedRevision: 1,
      clientOperationId: 'op-del-1',
    });
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.missing, false);
    const remaining = await getUserGoalCheckins(userId, {
      goalHabitId: h.id,
      date: '2026-01-05',
    });
    assert.equal(remaining.length, 0);

    const again = await deleteGoalCheckin(userId, {
      goalHabitId: h.id,
      date: '2026-01-05',
      expectedRevision: 1,
    });
    assert.equal(again.missing, true);
  });

  it('HTTP DELETE /api/goal-checkins undoes with revision and 404 when missing', async () => {
    await seedUser();
    const created = await api('/api/goals', {
      method: 'POST',
      body: JSON.stringify({
        title: 'هدف undo API',
        startDate: '2026-01-01',
        endDate: '2026-01-14',
      }),
    });
    assert.equal(created.res.status, 201);
    const habit = await api(`/api/goals/${created.body.id}/habits`, {
      method: 'POST',
      body: JSON.stringify({ title: 'عادت' }),
    });
    assert.equal(habit.res.status, 201);
    const checkin = await api('/api/goal-checkins', {
      method: 'PUT',
      body: JSON.stringify({
        goalHabitId: habit.body.id,
        date: '2026-01-06',
        clientLogicalToday: '2026-01-06',
        state: 'done',
      }),
    });
    assert.ok(checkin.res.status === 200 || checkin.res.status === 201);

    const conflict = await api('/api/goal-checkins', {
      method: 'DELETE',
      body: JSON.stringify({
        goalHabitId: habit.body.id,
        date: '2026-01-06',
        clientLogicalToday: '2026-01-06',
        expectedRevision: 999,
      }),
    });
    assert.equal(conflict.res.status, 409);

    const del = await api('/api/goal-checkins', {
      method: 'DELETE',
      body: JSON.stringify({
        id: checkin.body.id,
        goalHabitId: habit.body.id,
        date: '2026-01-06',
        clientLogicalToday: '2026-01-06',
        expectedRevision: checkin.body.revision || 1,
      }),
    });
    assert.equal(del.res.status, 200);
    assert.equal(del.body.deleted, true);

    const missing = await api('/api/goal-checkins', {
      method: 'DELETE',
      body: JSON.stringify({
        goalHabitId: habit.body.id,
        date: '2026-01-06',
        clientLogicalToday: '2026-01-06',
        expectedRevision: 1,
      }),
    });
    assert.equal(missing.res.status, 404);
    assert.equal(missing.body.missing, true);
  });

  it('deleteGoalsForUser cascades memory collections', async () => {
    await seedUser();
    const g = await createGoal(userId, {
      title: 'پاک‌سازی',
      startDate: '2026-01-01',
      endDate: '2026-01-07',
    });
    const h = await createGoalHabit(userId, g.id, { title: 'عادت' });
    await upsertGoalCheckin(userId, {
      goalHabitId: h.id,
      date: '2026-01-02',
      state: 'done',
    });
    const counts = await deleteGoalsForUser(userId);
    assert.equal(counts.goals, 1);
    assert.equal(counts.habits, 1);
    assert.equal(counts.checkins, 1);
    assert.equal((await getUserGoals(userId)).length, 0);
  });

  it('D3 finding 6: goal created via API remains listed on a fresh GET (reload)', async () => {
    await seedUser();
    const created = await api('/api/goals', {
      method: 'POST',
      body: JSON.stringify({
        title: 'هدف همگام‌سازی D3',
        startDate: '2026-12-01',
        endDate: '2026-12-20',
        meaning: 'پس از ریلود باید دیده شود',
      }),
    });
    assert.equal(created.res.status, 201);
    assert.ok(created.body?.id);

    // Simulate app reload: new authenticated GET with no client cache.
    const listed = await api('/api/goals');
    assert.equal(listed.res.status, 200);
    assert.ok(Array.isArray(listed.body));
    assert.ok(
      listed.body.some((g: { id: string; title: string }) => g.id === created.body.id),
      'API-created goal must appear in GET /api/goals after reload'
    );
  });
});

