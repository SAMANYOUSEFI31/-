/**
 * M2 (ADR-024): habit ↔ goal links + read-only home pillar links — API, data safety,
 * two-account isolation, file-store migration, and «goal side never writes DailyLog».
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {
  memoryStore,
  setPrismaState,
  createUser,
  createGoal,
  deleteUser,
} from '../../server/db/index.js';
import { migrateLocalStoreGoalLinks } from '../../server/db/base.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';

const A = 'user-m2-aaaa-zx81';
const B = 'user-m2-bbbb-qy72';

describe('M2 links API (memory backend)', () => {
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
      users: [],
      cycles: [],
      dailyLogs: [],
      reviews: [],
      goals: [],
      goalHabits: [],
      goalCheckins: [],
      goalHabitLinks: [],
      goalPillarLinks: [],
      productEvents: [],
    });
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    process.env.FEATURE_FLAG_GOALS = 'true';
    process.env.FEATURE_FLAG_GOAL_HIERARCHY = 'true';
    process.env.FEATURE_FLAG_HABIT_BANK = 'true';
    for (const [id, phone] of [
      [A, '09121110001'],
      [B, '09121110002'],
    ]) {
      await createUser({ phoneNumber: phone, name: id, passwordHash: hashPassword('Pass12345!'), tier: 'free', isVip: false, isAdmin: false });
      memoryStore.users.find((u) => u.phoneNumber === phone)!.id = id;
    }
  });

  function token(uid: string) {
    return generateToken({ userId: uid, phoneNumber: '0912', isVip: false, tier: 'free', isAdmin: false, tokenVersion: 0 });
  }

  async function api(uid: string, p: string, init: { method?: string; body?: unknown } = {}) {
    const res = await fetch(`${baseUrl}${p}`, {
      method: init.method || 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token(uid)}` },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  async function twoGoalsOneHabit(uid = A) {
    const weight = await createGoal(uid, { title: 'کاهش وزن', startDate: '2026-03-01', endDate: '2026-03-31' });
    const energy = await createGoal(uid, { title: 'انرژی کار', startDate: '2026-03-10', endDate: '2026-04-10' });
    const created = await api(uid, `/api/goals/${weight.id}/habits`, {
      method: 'POST',
      body: { id: `h-${uid}`, clientOperationId: `h-${uid}`, title: 'ورزش ۳۰ دقیقه' },
    });
    assert.equal(created.status, 201);
    return { weight, energy, habit: created.body };
  }

  it('creating a habit under a goal makes an independent habit + one link (countFrom = goal start)', async () => {
    const { weight, habit } = await twoGoalsOneHabit();
    assert.equal(habit.goalId ?? null, null, 'goalId is deprecated and never written');
    const links = await api(A, '/api/goal-habit-links');
    assert.equal(links.status, 200);
    assert.equal(links.body.length, 1);
    assert.equal(links.body[0].goalId, weight.id);
    assert.equal(links.body[0].countFrom, '2026-03-01');
  });

  it('links one habit to a second goal; the habit exists once; one tick serves both', async () => {
    const { weight, energy, habit } = await twoGoalsOneHabit();
    const linked = await api(A, '/api/goal-habit-links', {
      method: 'PUT',
      body: { goalId: energy.id, goalHabitId: habit.id, countFrom: '2026-03-12', clientOperationId: 'op-1' },
    });
    assert.equal(linked.status, 200);
    assert.equal(linked.body.countFrom, '2026-03-12');

    const habits = await api(A, '/api/goal-habits');
    assert.equal(habits.body.length, 1, 'one behaviour = one habit row');
    const links = await api(A, '/api/goal-habit-links');
    assert.deepEqual(links.body.map((l: any) => l.goalId).sort(), [energy.id, weight.id].sort());

    // Idempotent replay of the same link.
    const again = await api(A, '/api/goal-habit-links', {
      method: 'PUT',
      body: { goalId: energy.id, goalHabitId: habit.id, countFrom: '2026-03-12', clientOperationId: 'op-1' },
    });
    assert.equal(again.status, 200);
    assert.equal((await api(A, '/api/goal-habit-links')).body.length, 2);

    const tick = await api(A, '/api/goal-checkins', {
      method: 'PUT',
      body: { goalHabitId: habit.id, date: '2026-03-15', state: 'done' },
    });
    assert.equal(tick.status, 200);
    assert.equal(memoryStore.goalCheckins.length, 1);
  });

  it('unlink is a state with Undo; the habit and its history stay', async () => {
    const { weight, habit } = await twoGoalsOneHabit();
    await api(A, '/api/goal-checkins', { method: 'PUT', body: { goalHabitId: habit.id, date: '2026-03-02', state: 'done' } });
    const off = await api(A, '/api/goal-habit-links/unlink', {
      method: 'POST',
      body: { goalId: weight.id, goalHabitId: habit.id, unlinkedOn: '2026-03-05' },
    });
    assert.equal(off.status, 200);
    assert.ok(off.body.unlinkedAt);
    assert.equal(off.body.unlinkedOn, '2026-03-05');
    assert.equal(memoryStore.goalHabits.length, 1);
    assert.equal(memoryStore.goalCheckins.length, 1);
    assert.equal(memoryStore.goalHabitLinks.length, 1, 'unlink never deletes the row');

    const undo = await api(A, '/api/goal-habit-links', {
      method: 'PUT',
      body: { goalId: weight.id, goalHabitId: habit.id, countFrom: '2026-03-05' },
    });
    assert.equal(undo.body.unlinkedAt, null);
    assert.equal(undo.body.countFrom, '2026-03-01', 'Undo continues the same period');
  });

  it('archiving a goal keeps the shared habit and its other link', async () => {
    const { weight, energy, habit } = await twoGoalsOneHabit();
    await api(A, '/api/goal-habit-links', { method: 'PUT', body: { goalId: energy.id, goalHabitId: habit.id, countFrom: '2026-03-12' } });
    const archived = await api(A, `/api/goals/${weight.id}/archive`, { method: 'POST', body: { expectedRevision: 1 } });
    assert.equal(archived.status, 200);
    assert.equal(memoryStore.goalHabits.length, 1);
    assert.equal(memoryStore.goalHabitLinks.length, 2);
    assert.ok(memoryStore.goalHabits[0].archivedAt == null, 'the habit is not archived with the goal');
  });

  it('pillar links: valid keys only, reversible, and never write DailyLog', async () => {
    const weight = await createGoal(A, { title: 'کاهش وزن', startDate: '2026-03-01', endDate: '2026-03-31' });
    const bad = await api(A, '/api/goal-pillar-links', {
      method: 'PUT',
      body: { goalId: weight.id, pillarKey: 'specialMission', countFrom: '2026-03-01' },
    });
    assert.equal(bad.status, 400);
    const logsBefore = JSON.stringify(memoryStore.dailyLogs);
    const ok = await api(A, '/api/goal-pillar-links', {
      method: 'PUT',
      body: { goalId: weight.id, pillarKey: 'workout', countFrom: '2026-03-01' },
    });
    assert.equal(ok.status, 200);
    const off = await api(A, '/api/goal-pillar-links/unlink', {
      method: 'POST',
      body: { goalId: weight.id, pillarKey: 'workout', unlinkedOn: '2026-03-03' },
    });
    assert.equal(off.status, 200);
    assert.ok(off.body.unlinkedAt);
    assert.equal(JSON.stringify(memoryStore.dailyLogs), logsBefore, 'DailyLog untouched');
    assert.equal((await api(A, '/api/goal-pillar-links')).body.length, 1);
  });

  it('two accounts: no read, link, unlink or edit across users', async () => {
    const a = await twoGoalsOneHabit(A);
    const b = await twoGoalsOneHabit(B);

    assert.equal((await api(B, '/api/goal-habits')).body.length, 1);
    assert.equal((await api(B, '/api/goal-habit-links')).body.every((l: any) => l.userId === B), true);

    const cases: Array<[string, string, unknown]> = [
      ['PUT', '/api/goal-habit-links', { goalId: b.weight.id, goalHabitId: a.habit.id, countFrom: '2026-03-12' }],
      ['PUT', '/api/goal-habit-links', { goalId: a.energy.id, goalHabitId: b.habit.id, countFrom: '2026-03-12' }],
      ['POST', '/api/goal-habit-links/unlink', { goalId: a.weight.id, goalHabitId: a.habit.id, unlinkedOn: '2026-03-12' }],
      ['PUT', '/api/goal-pillar-links', { goalId: a.weight.id, pillarKey: 'study', countFrom: '2026-03-12' }],
      ['POST', '/api/goal-pillar-links/unlink', { goalId: a.weight.id, pillarKey: 'study', unlinkedOn: '2026-03-12' }],
      ['PATCH', `/api/goal-habits/${a.habit.id}`, { title: 'hijack', expectedRevision: 1 }],
    ];
    for (const [method, p, body] of cases) {
      const r = await api(B, p, { method, body });
      assert.equal(r.status, 404, `${method} ${p} must not reach another user's data`);
    }
    // A's data is intact.
    const aLinks = memoryStore.goalHabitLinks.filter((l) => l.userId === A);
    assert.equal(aLinks.length, 1);
    assert.equal(aLinks[0].unlinkedAt, null);
    assert.equal(memoryStore.goalHabits.find((h) => h.id === a.habit.id)!.title, 'ورزش ۳۰ دقیقه');
    assert.equal(memoryStore.goalPillarLinks.length, 0);
  });

  it('PATCH /api/goal-habits/:id edits a shared habit without a goal in the URL', async () => {
    const { habit } = await twoGoalsOneHabit();
    const r = await api(A, `/api/goal-habits/${habit.id}`, { method: 'PATCH', body: { title: 'ورزش ۴۵ دقیقه', expectedRevision: 1 } });
    assert.equal(r.status, 200);
    assert.equal(r.body.title, 'ورزش ۴۵ دقیقه');
  });

  it('account deletion leaves no trace of the user in any memory collection (scan)', async () => {
    await twoGoalsOneHabit(A);
    const weight = memoryStore.goals.find((g) => g.userId === A)!;
    await api(A, '/api/goal-pillar-links', { method: 'PUT', body: { goalId: weight.id, pillarKey: 'workout', countFrom: '2026-03-01' } });
    await twoGoalsOneHabit(B);
    await deleteUser(A);
    for (const [name, rows] of Object.entries(memoryStore)) {
      if (!Array.isArray(rows)) continue;
      assert.equal(JSON.stringify(rows).includes(A), false, `memoryStore.${name} still mentions the deleted user`);
    }
    assert.equal(memoryStore.goalHabitLinks.length, 1, "the other user's link stays");
  });
});

describe('M2 file-store migration (bushido_local_db.json)', () => {
  it('adds one link per legacy habit, same user only, idempotent, nothing else changes', () => {
    const store: any = {
      goals: [
        { id: 'g1', userId: 'u1', startDate: '2026-03-01', endDate: '2026-03-31', status: 'active' },
        { id: 'g2', userId: 'u1', startDate: '2026-02-01', endDate: '2026-02-28', status: 'completed' },
      ],
      goalHabits: [
        { id: 'h1', userId: 'u1', goalId: 'g1', createdAt: '2026-03-02T00:00:00Z' },
        { id: 'h2', userId: 'u1', goalId: 'g2', createdAt: '2026-02-01T00:00:00Z' },
        { id: 'hx', userId: 'u2', goalId: 'g1', createdAt: '2026-03-02T00:00:00Z' },
      ],
      goalCheckins: [{ id: 'c1', userId: 'u1', goalHabitId: 'h1', date: '2026-03-02', state: 'done' }],
    };
    const before = JSON.stringify({ goals: store.goals, goalHabits: store.goalHabits, goalCheckins: store.goalCheckins });
    assert.equal(migrateLocalStoreGoalLinks(store), 2);
    assert.equal(migrateLocalStoreGoalLinks(store), 0, 'idempotent');
    assert.deepEqual(
      store.goalHabitLinks.map((l: any) => [l.userId, l.goalId, l.goalHabitId, l.countFrom, l.unlinkedAt]),
      [
        ['u1', 'g1', 'h1', '2026-03-01', null],
        ['u1', 'g2', 'h2', '2026-02-01', null],
      ]
    );
    assert.deepEqual(store.goalPillarLinks, []);
    assert.equal(JSON.stringify({ goals: store.goals, goalHabits: store.goalHabits, goalCheckins: store.goalCheckins }), before);
  });
});

describe('M2 static guards', () => {
  const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf-8');

  it('every Prisma query on link tables is scoped by userId', () => {
    const src = read('server/db/goalLinks.ts');
    const calls = src.match(/prisma\.goal(Habit|Pillar)Link\.\w+\(\{[\s\S]*?\}\)/g) || [];
    assert.ok(calls.length >= 4, 'expected link queries');
    for (const call of calls) {
      if (/\.create\(/.test(call)) {
        assert.match(call, /userId/, `create must set userId: ${call.slice(0, 120)}`);
      } else {
        assert.match(call, /where:\s*\{[^}]*userId/, `query must filter by userId: ${call.slice(0, 160)}`);
      }
    }
  });

  it('no goal-side code path writes DailyLog (home score untouched)', () => {
    const files = [
      'server/db/goals.ts',
      'server/db/goalLinks.ts',
      'server/routes/goals.routes.ts',
      'src/features/goals/goalsMutations.ts',
      'src/app/useAppGoalsOrchestration.ts',
    ];
    for (const f of files) {
      const src = read(f);
      assert.doesNotMatch(src, /dailyLog\.(create|update|upsert|delete)|upsertDailyLog|updateDailyLog|\/api\/logs|memoryStore\.dailyLogs\s*[=.]/i, f);
    }
  });
});

describe('M2 admin KPI — habits_per_goal counts links', () => {
  it('a habit shared by two goals counts for both goals', async () => {
    const { computeDisciplineKpis } = await import('../../server/db/analyticsKpis.js');
    const now = Date.parse('2026-12-10T12:00:00.000Z');
    const at = '2026-12-05T08:00:00.000Z';
    const kpis = computeDisciplineKpis(
      {
        users: [],
        logs: [],
        goals: [
          { id: 'g1', userId: 'u1', parentId: null, dimension: null, status: 'active', createdAt: at },
          { id: 'g2', userId: 'u1', parentId: null, dimension: null, status: 'active', createdAt: at },
        ],
        habits: [{ id: 'h1', userId: 'u1', goalId: null, bankItemId: null, dimension: null, archivedAt: null, createdAt: at }],
        checkins: [],
        reviews: [],
        links: [
          { goalId: 'g1', goalHabitId: 'h1', unlinkedAt: null },
          { goalId: 'g2', goalHabitId: 'h1', unlinkedAt: null },
        ],
        events: [],
      } as any,
      '30d',
      now
    );
    assert.equal(kpis.habits_per_goal.n, 2);
    assert.equal(kpis.habits_per_goal.value, 1);
  });
});
