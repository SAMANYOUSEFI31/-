import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { memoryStore, setPrismaState, createUser, computeDisciplineKpis } from '../../server/db/index.js';
import { REQUIRED_FOREIGN_KEYS } from '../../scripts/preflight-assessment.js';
import { adminGetOverviewStats } from '../../server/db/subscriptions.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { RESET_DATA_CONFIRM_PHRASE } from '../../server/utils/validation.js';
import { app } from '../../server.js';
import type { KpiSnapshot } from '../../server/db/analyticsKpis.js';

describe('Wave 2 generation, deletion, KPI, telemetry', () => {
  let server: http.Server;
  let baseUrl = '';
  const password = 'SecretPass123!';
  // Relative dates: a season may start at most two days back, so fixed ones expire.
  const dayFromNow = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  before(async () => {
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
        resolve();
      });
    });
  });
  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  beforeEach(() => {
    setPrismaState(null, false);
    memoryStore.users = [];
    memoryStore.cycles = [];
    memoryStore.dailyLogs = [];
    memoryStore.subscriptions = [];
    memoryStore.otpCodes = [];
    memoryStore.goals = [];
    memoryStore.goalHabits = [];
    memoryStore.goalHabitLinks = [];
    memoryStore.goalPillarLinks = [];
    memoryStore.goalCheckins = [];
    memoryStore.reviews = [];
    memoryStore.productEvents = [];
    memoryStore.bootcampProgress = [];
  });

  it('reset increments datasetGeneration and stale CREATE_CYCLE is rejected', async () => {
    const user = await createUser({
      phoneNumber: '09121110001',
      name: 'نسل',
      passwordHash: hashPassword(password),
      withStarterCycle: false,
    });
    const token = generateToken({ userId: user.id, phoneNumber: user.phoneNumber });
    const reset = await fetch(`${baseUrl}/api/me/reset-data`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ confirm: RESET_DATA_CONFIRM_PHRASE }),
    });
    assert.equal(reset.status, 200);
    const resetBody = await reset.json();
    assert.equal(resetBody.datasetGeneration, 2);

    const stale = await fetch(`${baseUrl}/api/cycles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Dataset-Generation': '1',
      },
      body: JSON.stringify({
        id: 'cycle-stale-gen',
        title: 'فصل کهنه',
        startDate: dayFromNow(0),
        endDate: dayFromNow(89),
        targetTheme: 'معنای کافی برای ساخت',
        lengthDays: 90,
      }),
    });
    assert.equal(stale.status, 409);
    const staleBody = await stale.json();
    assert.equal(staleBody.code, 'DATASET_GENERATION_STALE');
    assert.equal(memoryStore.cycles.filter((c) => c.userId === user.id).length, 0);

    const fresh = await fetch(`${baseUrl}/api/cycles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Dataset-Generation': '2',
      },
      body: JSON.stringify({
        id: 'cycle-fresh-gen',
        title: 'فصل تازه',
        startDate: dayFromNow(0),
        endDate: dayFromNow(29),
        targetTheme: 'معنای کافی برای ساخت',
        lengthDays: 30,
      }),
    });
    assert.equal(fresh.status, 200);
  });

  it('deletes an account only after re-auth and anonymizes subscriptions', async () => {
    await createUser({
      phoneNumber: '09121110000',
      name: 'اول',
      passwordHash: hashPassword(password),
      withStarterCycle: false,
    });
    const user = await createUser({
      phoneNumber: '09121110002',
      name: 'حذف',
      passwordHash: hashPassword(password),
      withStarterCycle: false,
    });
    memoryStore.subscriptions.push({
      id: 'sub-del-1',
      userId: user.id,
      planId: 'samurai_90days',
      amount: 199000,
      authority: 'AUTH_DEL_1',
      status: 'SUCCESS',
      cardPan: '6037****1111',
      description: 'private',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as any);
    const token = generateToken({ userId: user.id, phoneNumber: user.phoneNumber });

    const noReauth = await fetch(`${baseUrl}/api/me/delete-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ confirm: 'DELETE_ACCOUNT' }),
    });
    assert.equal(noReauth.status, 400);

    const badPass = await fetch(`${baseUrl}/api/me/delete-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ confirm: 'DELETE_ACCOUNT', password: 'wrong-password' }),
    });
    assert.equal(badPass.status, 401);

    const ok = await fetch(`${baseUrl}/api/me/delete-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ confirm: 'DELETE_ACCOUNT', password }),
    });
    assert.equal(ok.status, 200);
    assert.equal(memoryStore.users.some((u) => u.id === user.id), false);
    const sub = memoryStore.subscriptions.find((s) => s.id === 'sub-del-1');
    assert.equal(sub?.userId, null);
    assert.equal(sub?.cardPan, null);
    assert.ok(sub?.anonymizedAt);
  });

  it('preflight requires Subscription.userId SET NULL so backup restore can keep detached financial rows', () => {
    assert.ok(
      REQUIRED_FOREIGN_KEYS.some(
        (fk) => fk.table === 'Subscription' && fk.column === 'userId' && fk.deleteRule === 'SET NULL'
      )
    );
  });

  it('counts live habits linked to a goal even when the habit was created before the window', () => {
    const now = Date.now();
    const snapshot: KpiSnapshot = {
      users: [{ id: 'u1', createdAt: new Date(now - 40 * 86400000).toISOString() }],
      logs: [],
      goals: [{ id: 'g1', userId: 'u1', parentId: null, dimension: null, status: 'active', createdAt: new Date(now - 2 * 86400000).toISOString() }],
      habits: [{ id: 'h-old', userId: 'u1', bankItemId: null, dimension: null, archivedAt: null, createdAt: new Date(now - 40 * 86400000).toISOString() }],
      links: [{ goalId: 'g1', goalHabitId: 'h-old', unlinkedAt: null }],
      checkins: [],
      reviews: [],
      events: [],
    };
    const kpis = computeDisciplineKpis(snapshot, '30d', now);
    assert.equal(kpis.habits_per_goal.value, 1);
  });

  it('admin overview uses Tehran civil today and SUCCESS revenue aggregate on memory path', async () => {
    memoryStore.dailyLogs = [{ date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date()), userId: 'u-today' } as any];
    memoryStore.subscriptions = [
      { status: 'SUCCESS', amount: 1000 },
      { status: 'FAILED', amount: 9000 },
    ] as any;
    const stats = await adminGetOverviewStats();
    assert.equal(stats.activeToday, 1);
    assert.equal(stats.totalRevenueToman, 1000);
  });

  it('sanitizeProps drops nested note objects and source callers do not send notes', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const emitter = fs.readFileSync(path.join(process.cwd(), 'src/shared/analytics/emitter.ts'), 'utf8');
    assert.match(emitter, /typeof value === 'string'/);
    const battlefield = fs.readFileSync(path.join(process.cwd(), 'src/features/battlefield/BattlefieldView.tsx'), 'utf8');
    assert.doesNotMatch(battlefield, /trackProductEvent\([\s\S]*notes:/);
  });
});
