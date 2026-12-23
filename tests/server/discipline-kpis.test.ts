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
  loadDisciplineKpiSnapshot,
  countSnapshotRows,
  type KpiSnapshot,
} from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';
import { computeDisciplineKpisLegacy } from './discipline-kpis-legacy.js';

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
            bankItemId: 'walk_30',
            dimension: 'body',
            archivedAt: null,
            createdAt: '2026-12-02T10:00:00.000Z',
          },
          {
            id: 'h2',
            userId: 'u1',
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
        links: [
          { goalId: 'g1', goalHabitId: 'h1', unlinkedAt: null },
          { goalId: 'g2', goalHabitId: 'h2', unlinkedAt: null },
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

  it('ADR-038: a row holding only the «مأموریت امروز» pick is not a zero-tick miss', () => {
    const now = Date.parse('2026-12-10T12:00:00.000Z');
    const row = (id: string, date: string, extra: Record<string, unknown>) => ({
      id,
      userId: 'u1',
      date,
      wakeUp: false,
      workout: false,
      study: false,
      journal: false,
      createdAt: `${date}T10:00:00.000Z`,
      updatedAt: `${date}T10:00:00.000Z`,
      ...extra,
    });
    const kpis = computeDisciplineKpis(
      {
        users: [{ id: 'u1', createdAt: '2026-12-01T08:00:00.000Z' }],
        logs: [
          row('pick-only', '2026-12-02', { focusGoalHabitId: 'gh-1' }),
          row('pick-and-note', '2026-12-03', { focusGoalHabitId: 'gh-1', notes: 'روز سخت' }),
          row('zero-row', '2026-12-04', {}),
        ],
        goals: [],
        habits: [],
        checkins: [],
        links: [],
        reviews: [],
        events: [],
      } as KpiSnapshot,
      '30d',
      now
    );
    // A bare zero row reports nothing (a tick taken back): unlogged, not a miss (Gemini audit follow-up).
    assert.equal(kpis.return_48h_after_miss.n, 1, 'only the note row is a miss');
  });

  it('adminGetDisciplineKpis reads memory store when Prisma is off', async () => {
    memoryStore.users = [
      {
        id: 'u-mem',
        phoneNumber: '09120000001',
        name: 'تست',
        passwordHash: knownHash,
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
      isAdmin: true,
    });
    const user = memoryStore.users.find((u) => u.phoneNumber === '09121112233');
    assert.ok(user);
    user.id = adminId;

    const token = generateToken({
      userId: adminId,
      phoneNumber: '09121112233',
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
      isAdmin: false,
    });
    const plain = memoryStore.users.find((u) => u.phoneNumber === '09124445566');
    assert.ok(plain);
    const plainToken = generateToken({
      userId: plain.id,
      phoneNumber: '09124445566',
      isAdmin: false,
      tokenVersion: 0,
    });
    const forbidden = await fetch(`${baseUrl}/api/admin/discipline-kpis?range=7d`, {
      headers: { Authorization: `Bearer ${plainToken}` },
    });
    assert.equal(forbidden.status, 403);
    void nonAdmin;
  });

  it('D3: indexed compute matches nested-loop legacy on a large fixture', () => {
    const now = Date.parse('2026-12-10T12:00:00.000Z');
    const snapshot: KpiSnapshot = {
      users: [],
      logs: [],
      goals: [],
      habits: [],
      checkins: [],
      links: [],
      reviews: [],
      events: [],
    };
    for (let i = 0; i < 80; i += 1) {
      const uid = `u-${i}`;
      const createdAt = new Date(now - (i % 40) * 24 * 60 * 60 * 1000).toISOString();
      snapshot.users.push({ id: uid, createdAt });
      snapshot.logs.push({
        id: `log-${i}-a`,
        userId: uid,
        date: createdAt.slice(0, 10),
        wakeUp: i % 3 !== 0,
        workout: i % 5 === 0,
        study: false,
        journal: false,
        createdAt: new Date(Date.parse(createdAt) + 2 * 60 * 60 * 1000).toISOString(),
        updatedAt: new Date(Date.parse(createdAt) + 2 * 60 * 60 * 1000).toISOString(),
      });
      if (i % 4 === 0) {
        snapshot.logs.push({
          id: `log-${i}-miss`,
          userId: uid,
          date: createdAt.slice(0, 10),
          wakeUp: false,
          workout: false,
          study: false,
          journal: false,
          createdAt: new Date(Date.parse(createdAt) + 4 * 60 * 60 * 1000).toISOString(),
          updatedAt: new Date(Date.parse(createdAt) + 4 * 60 * 60 * 1000).toISOString(),
        });
        snapshot.logs.push({
          id: `log-${i}-return`,
          userId: uid,
          date: createdAt.slice(0, 10),
          wakeUp: true,
          workout: false,
          study: false,
          journal: false,
          createdAt: new Date(Date.parse(createdAt) + 10 * 60 * 60 * 1000).toISOString(),
          updatedAt: new Date(Date.parse(createdAt) + 10 * 60 * 60 * 1000).toISOString(),
        });
      }
      snapshot.goals.push({
        id: `g-${i}`,
        userId: uid,
        parentId: i % 7 === 0 ? `g-${Math.max(0, i - 1)}` : null,
        dimension: i % 2 === 0 ? 'body' : 'mind',
        status: 'active',
        createdAt,
      });
      snapshot.habits.push({
        id: `h-${i}`,
        userId: uid,
        bankItemId: i % 2 === 0 ? 'bank-1' : null,
        dimension: 'body',
        archivedAt: null,
        createdAt,
      });
      snapshot.links.push({ goalId: `g-${i}`, goalHabitId: `h-${i}`, unlinkedAt: null });
      snapshot.checkins.push({
        id: `c-${i}`,
        userId: uid,
        goalHabitId: `h-${i}`,
        date: createdAt.slice(0, 10),
        state: i % 3 === 0 ? 'missed' : 'done',
        createdAt: new Date(Date.parse(createdAt) + 3 * 60 * 60 * 1000).toISOString(),
        updatedAt: new Date(Date.parse(createdAt) + 3 * 60 * 60 * 1000).toISOString(),
      });
      if (i % 5 === 0) {
        snapshot.reviews.push({
          id: `r-${i}`,
          userId: uid,
          scope: i % 10 === 0 ? 'goal_end' : 'weekly',
          decision: 'continue',
          createdAt,
        });
        snapshot.events.push({
          id: `e-${i}`,
          userId: uid,
          name: 'review_shown',
          props: { scope: i % 10 === 0 ? 'goal_end' : 'weekly' },
          clientTs: createdAt,
          serverTs: createdAt,
        });
      }
    }

    const t0 = Date.now();
    const legacy = computeDisciplineKpisLegacy(snapshot, '30d', now);
    const legacyMs = Date.now() - t0;
    const t1 = Date.now();
    const next = computeDisciplineKpis(snapshot, '30d', now);
    const nextMs = Date.now() - t1;

    // The D3 oracle is the pre-2026-12-15 nested loop. Two KPIs changed meaning on purpose that
    // day (return_48h_after_miss by log date; ticks_by_hour_bucket live writes only — see
    // tests/server/stabilization-server-kpis.test.ts), so only the untouched KPIs are compared.
    // The offer KPIs and the month review did not exist then.
    const changedOnPurpose = ['pass_convert_14d', 'pass_renew_14d', 'month_two_open', 'month_two_first_log', 'return_48h_after_miss', 'ticks_by_hour_bucket', 'backfilled_ticks_excluded', 'offline_live_ticks_excluded'];
    const strip = (k: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(k).filter(([key]) => !changedOnPurpose.includes(key)));
    assert.deepEqual(next.review_decided_vs_shown.monthly, { shown: 0, decided: 0, rate: null });
    delete (next.review_decided_vs_shown as any).monthly;
    assert.deepEqual(strip(next as any), strip(legacy as any));
    assert.ok(countSnapshotRows(snapshot) > 400);
    // Soft timing signal for the report (not a hard gate — CI machines vary).
    assert.ok(Number.isFinite(legacyMs) && Number.isFinite(nextMs));
  });

  it('D3: windowed snapshot load reads fewer rows than all-range', async () => {
    const now = Date.parse('2026-12-10T12:00:00.000Z');
    for (let i = 0; i < 30; i += 1) {
      const createdAt = new Date(now - i * 3 * 24 * 60 * 60 * 1000).toISOString();
      memoryStore.users.push({
        id: `kpi-u-${i}`,
        phoneNumber: `0912${String(1000000 + i).slice(0, 7)}`,
        name: `u${i}`,
        passwordHash: knownHash,
        isAdmin: false,
        createdAt,
        updatedAt: createdAt,
      } as any);
      memoryStore.dailyLogs.push({
        id: `kpi-log-${i}`,
        userId: `kpi-u-${i}`,
        cycleId: 'c',
        date: createdAt.slice(0, 10),
        wakeUp: true,
        workout: false,
        study: false,
        journal: false,
        revision: 1,
        createdAt,
        updatedAt: createdAt,
      } as any);
    }

    const all = await loadDisciplineKpiSnapshot('all', now);
    const windowed = await loadDisciplineKpiSnapshot('7d', now);
    assert.ok(all.meta.rowsRead > windowed.meta.rowsRead);
    assert.equal(windowed.meta.cutoffMs, now - 7 * 24 * 60 * 60 * 1000);

    const fromAll = computeDisciplineKpis(all.snapshot, '7d', now);
    const fromWindow = computeDisciplineKpis(windowed.snapshot, '7d', now);
    assert.deepEqual(fromWindow, fromAll);
  });
});
