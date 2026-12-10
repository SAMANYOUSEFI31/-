import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  memoryStore,
  setPrismaState,
  createUser,
  computeDisciplineKpis,
  hourInTimezone,
  adminGetDisciplineKpis,
} from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';

describe('S5 discipline KPIs (pure + admin API + memory)', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';
  const adminId = 'admin-kpi-s5-001';
  const password = 'SecretPass123!';
  const knownHash = hashPassword(password);

  before(async () => {
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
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
    memoryStore.subscriptions = [];
  });

  afterEach(() => {
    clearRateLimitStore();
  });

  it('hourInTimezone returns Asia/Tehran hour for a known UTC instant', () => {
    // 2026-06-15 12:00 UTC → 15:30 IRDT (UTC+3:30) → hour 15
    const hour = hourInTimezone('2026-06-15T12:00:00.000Z', 'Asia/Tehran');
    assert.equal(hour, 15);
  });

  it('computeDisciplineKpis reports counts with n for activation and goals', () => {
    const now = Date.parse('2026-12-10T12:00:00.000Z');
    const kpis = computeDisciplineKpis(
      {
        users: [
          { id: 'u1', createdAt: '2026-12-01T08:00:00.000Z' },
          { id: 'u2', createdAt: '2026-12-08T08:00:00.000Z' },
        ],
        logs: [
          {
            id: 'l1',
            userId: 'u1',
            date: '2026-12-01',
            wakeUp: true,
            workout: true,
            study: false,
            journal: false,
            hardTask: false,
            specialMission: false,
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:00:00.000Z',
          },
        ],
        goals: [
          {
            id: 'g1',
            userId: 'u1',
            parentId: null,
            dimension: 'body',
            status: 'active',
            createdAt: '2026-12-02T09:00:00.000Z',
          },
          {
            id: 'g2',
            userId: 'u1',
            parentId: 'g1',
            dimension: 'mind',
            status: 'active',
            createdAt: '2026-12-03T09:00:00.000Z',
          },
        ],
        habits: [
          {
            id: 'h1',
            userId: 'u1',
            goalId: 'g1',
            bankItemId: 'walk_30',
            dimension: 'body',
            archivedAt: null,
            createdAt: '2026-12-02T10:00:00.000Z',
          },
          {
            id: 'h2',
            userId: 'u1',
            goalId: 'g2',
            bankItemId: null,
            dimension: 'mind',
            archivedAt: null,
            createdAt: '2026-12-03T10:00:00.000Z',
          },
        ],
        checkins: [
          {
            id: 'c1',
            userId: 'u1',
            goalHabitId: 'h1',
            date: '2026-12-02',
            state: 'done',
            createdAt: '2026-12-02T11:00:00.000Z',
            updatedAt: '2026-12-02T11:00:00.000Z',
          },
          {
            id: 'c2',
            userId: 'u1',
            goalHabitId: 'h1',
            date: '2026-12-04',
            state: 'missed',
            createdAt: '2026-12-04T09:00:00.000Z',
            updatedAt: '2026-12-04T09:00:00.000Z',
          },
          {
            id: 'c3',
            userId: 'u1',
            goalHabitId: 'h1',
            date: '2026-12-05',
            state: 'done',
            createdAt: '2026-12-05T08:00:00.000Z',
            updatedAt: '2026-12-05T08:00:00.000Z',
          },
        ],
        reviews: [
          {
            id: 'r1',
            userId: 'u1',
            scope: 'weekly',
            decision: 'continue',
            createdAt: '2026-12-08T12:00:00.000Z',
          },
        ],
        events: [
          {
            id: 'e1',
            userId: 'u1',
            name: 'review_shown',
            props: { scope: 'weekly' },
            clientTs: '2026-12-08T11:00:00.000Z',
            serverTs: '2026-12-08T11:00:00.000Z',
          },
          {
            id: 'e2',
            userId: 'u1',
            name: 'review_shown',
            props: { scope: 'goal_end' },
            clientTs: '2026-12-09T11:00:00.000Z',
            serverTs: '2026-12-09T11:00:00.000Z',
          },
          {
            id: 'e3',
            userId: 'u1',
            name: 'unlogged_resolved',
            props: { resolution: 'edited' },
            clientTs: '2026-12-05T11:00:00.000Z',
            serverTs: '2026-12-05T11:00:00.000Z',
          },
        ],
      },
      '30d',
      now
    );

    assert.equal(kpis.time_to_first_tick.n, 1);
    assert.ok(kpis.time_to_first_tick.value !== null);
    assert.equal(kpis.ticks_in_first_7_days.n, 2);
    assert.equal(kpis.goal_with_parent_rate.n, 2);
    assert.equal(kpis.goal_with_parent_rate.value, 0.5);
    assert.equal(kpis.bank_vs_custom_ratio.bank, 1);
    assert.equal(kpis.bank_vs_custom_ratio.custom, 1);
    assert.equal(kpis.habits_per_goal.n, 2);
    assert.equal(kpis.habits_per_goal.value, 1);
    assert.equal(kpis.review_decided_vs_shown.weekly.shown, 1);
    assert.equal(kpis.review_decided_vs_shown.weekly.decided, 1);
    assert.equal(kpis.review_decided_vs_shown.goal_end.shown, 1);
    assert.equal(kpis.review_decided_vs_shown.goal_end.decided, 0);
    assert.equal(kpis.unlogged_resolution_mix.edited, 1);
    assert.equal(kpis.unlogged_resolution_mix.n, 1);
    assert.ok(kpis.goal_habit_vs_home_habit_tick_counts.homeTicks >= 2);
    assert.ok(kpis.goal_habit_vs_home_habit_tick_counts.goalTicks >= 1);
    assert.ok(kpis.dimension_distribution.some((d) => d.key === 'body'));
    assert.equal(kpis.return_48h_after_miss.n >= 1, true);
    assert.equal(kpis.timezone, 'Asia/Tehran');
    assert.equal(kpis.ticks_by_hour_bucket.length, 24);
  });

  it('adminGetDisciplineKpis reads memory store when Prisma is off', async () => {
    memoryStore.users = [
      {
        id: 'u-mem',
        phoneNumber: '09120000001',
        name: 'تست',
        passwordHash: knownHash,
        tier: 'free',
        isVip: false,
        isAdmin: false,
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-01T08:00:00.000Z',
      } as any,
    ];
    memoryStore.dailyLogs = [
      {
        id: 'log1',
        userId: 'u-mem',
        cycleId: 'c1',
        date: '2026-12-01',
        wakeUp: true,
        workout: false,
        study: false,
        journal: false,
        hardTask: false,
        specialMission: false,
        revision: 1,
        createdAt: '2026-12-01T12:00:00.000Z',
        updatedAt: '2026-12-01T12:00:00.000Z',
      } as any,
    ];
    const kpis = await adminGetDisciplineKpis('all');
    assert.equal(kpis.time_to_first_tick.n, 1);
    assert.equal(kpis.goal_habit_vs_home_habit_tick_counts.homeTicks, 1);
  });

  it('GET /api/admin/discipline-kpis requires admin and returns kpis', async () => {
    await createUser({
      phoneNumber: '09121112233',
      name: 'ادمین KPI',
      passwordHash: knownHash,
      tier: 'vip_samurai',
      isVip: true,
      isAdmin: true,
    });
    const user = memoryStore.users.find((u) => u.phoneNumber === '09121112233');
    assert.ok(user);
    user.id = adminId;

    const token = generateToken({
      userId: adminId,
      phoneNumber: '09121112233',
      isVip: true,
      tier: 'vip_samurai',
      isAdmin: true,
      tokenVersion: 0,
    });

    const res = await fetch(`${baseUrl}/api/admin/discipline-kpis?range=30d`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.kpis);
    assert.equal(body.kpis.range, '30d');
    assert.equal(body.kpis.timezone, 'Asia/Tehran');
    assert.ok(Array.isArray(body.kpis.ticks_by_hour_bucket));
    assert.equal(body.kpis.ticks_by_hour_bucket.length, 24);

    const nonAdmin = await createUser({
      phoneNumber: '09124445566',
      name: 'عادی',
      passwordHash: knownHash,
      tier: 'free',
      isVip: false,
      isAdmin: false,
    });
    const plain = memoryStore.users.find((u) => u.phoneNumber === '09124445566');
    assert.ok(plain);
    const plainToken = generateToken({
      userId: plain.id,
      phoneNumber: '09124445566',
      isVip: false,
      tier: 'free',
      isAdmin: false,
      tokenVersion: 0,
    });
    const forbidden = await fetch(`${baseUrl}/api/admin/discipline-kpis?range=7d`, {
      headers: { Authorization: `Bearer ${plainToken}` },
    });
    assert.equal(forbidden.status, 403);
    void nonAdmin;
  });
});
