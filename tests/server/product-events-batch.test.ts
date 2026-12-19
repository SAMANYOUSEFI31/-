import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  memoryStore,
  setPrismaState,
  createUser,
  createProductEvents,
  listProductEventsForUser,
} from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';
import { PRODUCT_LIMITS, isWithinLimit } from '../../shared/config/limits.js';

describe('S1: Product events batch + flags + limits', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';
  const userId = 'user-events-s1-001';
  const password = 'SecretPass123!';
  const knownHash = hashPassword(password);

  before(async () => {
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    delete process.env.FEATURE_FLAG_ANALYTICS_EVENTS;
    delete process.env.FEATURE_FLAG_GOALS;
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
    memoryStore.subscriptions = [];
    memoryStore.productEvents = [];
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    delete process.env.FEATURE_FLAG_ANALYTICS_EVENTS;
    delete process.env.FEATURE_FLAG_GOALS;
  });

  afterEach(() => {
    clearRateLimitStore();
  });

  async function seedUser(overrides: Partial<{ analyticsOptOut: boolean }> = {}) {
    await createUser({
      phoneNumber: '09123334455',
      name: 'جنگجوی تست',
      passwordHash: knownHash,
      tier: 'free',
      isVip: false,
      isAdmin: false,
    });
    const user = memoryStore.users.find((u) => u.phoneNumber === '09123334455');
    assert.ok(user);
    // Stabilize id for tokens
    user.id = userId;
    if (typeof overrides.analyticsOptOut === 'boolean') {
      user.analyticsOptOut = overrides.analyticsOptOut;
    }
    return user;
  }

  function tokenFor(uid = userId) {
    return generateToken({
      userId: uid,
      phoneNumber: '09123334455',
      isVip: false,
      tier: 'free',
      isAdmin: false,
      tokenVersion: 0,
    });
  }

  it('feature flags: S4 goals ON in production, analyticsEvents ON', () => {
    const prod = resolveFeatureFlags({
      APP_ENV: 'production',
      NODE_ENV: 'production',
    });
    // Intentional S4 contract change: goals UI ships → production defaults ON.
    assert.equal(prod.goals, true);
    assert.equal(prod.goalHierarchy, true);
    assert.equal(prod.habitBank, true);
    assert.equal(prod.weeklyReview, true);
    assert.equal(prod.cycleLength30, true);
    assert.equal(prod.analyticsEvents, true);

    const dev = resolveFeatureFlags({
      APP_ENV: 'development',
      NODE_ENV: 'development',
    });
    assert.equal(dev.goals, true);
    assert.equal(dev.analyticsEvents, true);

    const forced = resolveFeatureFlags({
      APP_ENV: 'production',
      NODE_ENV: 'production',
      FEATURE_FLAG_GOALS: 'false',
      FEATURE_FLAG_ANALYTICS_EVENTS: 'false',
    });
    assert.equal(forced.goals, false);
    assert.equal(forced.analyticsEvents, false);
  });

  it('limits.ts: null means unlimited', () => {
    assert.equal(PRODUCT_LIMITS.maxGoals, null);
    assert.equal(PRODUCT_LIMITS.maxHabitsPerGoal, null);
    assert.equal(isWithinLimit(null, 10_000), true);
    assert.equal(isWithinLimit(3, 3), true);
    assert.equal(isWithinLimit(3, 4), false);
  });

  it('POST /api/events/batch stores events on memory backend', async () => {
    await seedUser();
    const token = tokenFor();
    const res = await fetch(`${baseUrl}/api/events/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        events: [
          {
            name: 'app_opened',
            props: { daysSinceLastBucket: '1' },
            clientTs: new Date().toISOString(),
          },
          {
            name: 'return_next_move_shown',
            props: { contextId: 'unknown' },
            clientTs: new Date().toISOString(),
          },
        ],
      }),
    });
    assert.equal(res.status, 201);
    const body: any = await res.json();
    assert.equal(body.accepted, 2);
    assert.equal(memoryStore.productEvents.length, 2);
    assert.ok(memoryStore.productEvents.every((e) => e.userId === userId));

    const listed = await listProductEventsForUser(userId);
    assert.equal(listed.length, 2);
  });

  it('/api/auth/me and /api/me include featureFlags + analyticsOptOut', async () => {
    await seedUser({ analyticsOptOut: false });
    const token = tokenFor();
    for (const path of ['/api/auth/me', '/api/me']) {
      const res = await fetch(`${baseUrl}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200, path);
      const body: any = await res.json();
      assert.equal(body.user.analyticsOptOut, false);
      assert.ok(body.featureFlags);
      assert.equal(typeof body.featureFlags.analyticsEvents, 'boolean');
      assert.equal(typeof body.featureFlags.goals, 'boolean');
    }
  });

  it('opt-out returns 204 and stores nothing', async () => {
    await seedUser({ analyticsOptOut: true });
    const token = tokenFor();
    const res = await fetch(`${baseUrl}/api/events/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        events: [
          {
            name: 'app_opened',
            props: { daysSinceLastBucket: '0' },
            clientTs: new Date().toISOString(),
          },
        ],
      }),
    });
    assert.equal(res.status, 204);
    assert.equal(memoryStore.productEvents.length, 0);
  });

  it('profile update can set analyticsOptOut', async () => {
    await seedUser();
    const token = tokenFor();
    const res = await fetch(`${baseUrl}/api/user/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ analyticsOptOut: true }),
    });
    assert.equal(res.status, 200);
    const body: any = await res.json();
    assert.equal(body.user.analyticsOptOut, true);
    const user = memoryStore.users.find((u) => u.id === userId);
    assert.equal(user?.analyticsOptOut, true);
  });

  it('createProductEvents dual-path helper writes memory rows', async () => {
    await seedUser();
    const rows = await createProductEvents([
      {
        userId,
        name: 'return_next_move_accepted',
        props: { contextId: 'fatigue' },
        clientTs: new Date().toISOString(),
      },
    ]);
    assert.equal(rows.length, 1);
    assert.equal(memoryStore.productEvents.length, 1);
  });
});
