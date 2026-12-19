import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  memoryStore,
  setPrismaState,
  createUser,
} from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';
import {
  configureAnalytics,
  trackProductEvent,
  resetAnalyticsEmitterForTests,
  loadAnalyticsBuffer,
  clearAnalyticsBuffer,
} from '../../src/shared/analytics/index.js';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';

describe('Security: product events validation, rate limit, guest, emitter safety', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';
  const userId = 'user-events-sec-001';
  const knownHash = hashPassword('SecretPass123!');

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
    resetAnalyticsEmitterForTests();
  });

  beforeEach(async () => {
    setPrismaState(null, false);
    clearRateLimitStore();
    memoryStore.users = [];
    memoryStore.productEvents = [];
    resetAnalyticsEmitterForTests();
    clearAnalyticsBuffer();
    process.env.APP_ENV = 'test';
    delete process.env.FEATURE_FLAG_ANALYTICS_EVENTS;

    await createUser({
      phoneNumber: '09126667788',
      name: 'امنیت',
      passwordHash: knownHash,
      tier: 'free',
      isVip: false,
      isAdmin: false,
    });
    const user = memoryStore.users.find((u) => u.phoneNumber === '09126667788');
    assert.ok(user);
    user.id = userId;
  });

  afterEach(() => {
    clearRateLimitStore();
    resetAnalyticsEmitterForTests();
  });

  function token() {
    return generateToken({
      userId,
      phoneNumber: '09126667788',
      isVip: false,
      tier: 'free',
      isAdmin: false,
      tokenVersion: 0,
    });
  }

  async function postBatch(body: unknown, auth = true) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (auth) headers.Authorization = `Bearer ${token()}`;
    return fetch(`${baseUrl}/api/events/batch`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  }

  it('rejects unauthenticated batch', async () => {
    const res = await postBatch(
      {
        events: [
          {
            name: 'app_opened',
            props: { daysSinceLastBucket: '0' },
            clientTs: new Date().toISOString(),
          },
        ],
      },
      false
    );
    assert.ok(res.status === 401 || res.status === 403);
    assert.equal(memoryStore.productEvents.length, 0);
  });

  it('rejects free-text / long string props', async () => {
    const long = 'x'.repeat(65);
    const res = await postBatch({
      events: [
        {
          name: 'app_opened',
          props: { note: long },
          clientTs: new Date().toISOString(),
        },
      ],
    });
    assert.equal(res.status, 400);
    const body: any = await res.json();
    assert.equal(body.code, 'VALIDATION_ERROR');
    assert.equal(memoryStore.productEvents.length, 0);
  });

  it('rejects nested props objects', async () => {
    const res = await postBatch({
      events: [
        {
          name: 'app_opened',
          props: { nested: { a: 1 } },
          clientTs: new Date().toISOString(),
        },
      ],
    });
    assert.equal(res.status, 400);
    assert.equal(memoryStore.productEvents.length, 0);
  });

  it('rejects disallowed event name prefix and bad regex', async () => {
    const badPrefix = await postBatch({
      events: [
        {
          name: 'offer_paywall_viewed',
          props: {},
          clientTs: new Date().toISOString(),
        },
      ],
    });
    assert.equal(badPrefix.status, 400);

    const badRegex = await postBatch({
      events: [
        {
          name: 'AppOpened',
          props: {},
          clientTs: new Date().toISOString(),
        },
      ],
    });
    assert.equal(badRegex.status, 400);
    assert.equal(memoryStore.productEvents.length, 0);
  });

  it('rate-limits repeated event batches', async () => {
    const payload = {
      events: [
        {
          name: 'app_opened',
          props: { daysSinceLastBucket: '0' },
          clientTs: new Date().toISOString(),
        },
      ],
    };
    let saw429 = false;
    for (let i = 0; i < 40; i++) {
      const res = await postBatch(payload);
      if (res.status === 429) {
        saw429 = true;
        const body: any = await res.json();
        assert.equal(body.code, 'RATE_LIMIT_EXCEEDED');
        break;
      }
      assert.ok(res.status === 201 || res.status === 204, `unexpected ${res.status}`);
    }
    assert.equal(saw429, true);
  });

  it('guest emitter never buffers events', () => {
    configureAnalytics({
      isAuthenticated: false,
      authToken: null,
      analyticsOptOut: false,
      featureFlags: resolveFeatureFlags({ APP_ENV: 'test' }),
    });
    trackProductEvent({ name: 'app_opened', props: { daysSinceLastBucket: '0' } });
    assert.equal(loadAnalyticsBuffer().length, 0);
  });

  it('opt-out emitter never buffers events', () => {
    configureAnalytics({
      isAuthenticated: true,
      authToken: 'fake-token',
      analyticsOptOut: true,
      featureFlags: resolveFeatureFlags({ APP_ENV: 'test' }),
    });
    trackProductEvent({ name: 'app_opened', props: { daysSinceLastBucket: '0' } });
    assert.equal(loadAnalyticsBuffer().length, 0);
  });

  it('emitter failure never throws into caller', () => {
    configureAnalytics({
      isAuthenticated: true,
      authToken: 'fake-token',
      analyticsOptOut: false,
      featureFlags: resolveFeatureFlags({ APP_ENV: 'test' }),
    });
    assert.doesNotThrow(() => {
      trackProductEvent({ name: 'not-a-valid-name!!!', props: { x: 1 } });
      trackProductEvent({ name: 'app_opened', props: { daysSinceLastBucket: '0' } });
      // Force a pathological props shape — emitter sanitizes / no-throw
      trackProductEvent({
        name: 'return_next_move_shown',
        props: { broken: { nested: true } as unknown as string },
      });
    });
    // Valid event should be buffered; invalid name dropped
    const buf = loadAnalyticsBuffer();
    assert.ok(buf.some((e) => e.name === 'app_opened'));
    assert.ok(!buf.some((e) => e.name.includes('!')));
  });
});
