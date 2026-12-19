import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  memoryStore,
  setPrismaState,
  createUser
} from '../../server/db/index.js';
import {
  generateToken,
  hashPassword
} from '../../server/auth.js';
import { toPublicUser, toPublicUsers } from '../../server/utils/publicUser.js';
import { app } from '../../server.js';

function assertNoPasswordHash(payload: unknown, label: string): void {
  const seen = new Set<unknown>();
  const walk = (value: unknown, path: string): void => {
    if (value === null || typeof value !== 'object') return;
    if (seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }
    const record = value as Record<string, unknown>;
    assert.equal(
      Object.prototype.hasOwnProperty.call(record, 'passwordHash'),
      false,
      `${label}: unexpected passwordHash at ${path}`
    );
    for (const [key, nested] of Object.entries(record)) {
      walk(nested, `${path}.${key}`);
    }
  };
  walk(payload, label);
}

describe('Security: passwordHash must never leave the API boundary', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';

  const adminId = 'admin-hash-hygiene-001';
  const userId = 'user-hash-hygiene-001';
  const knownHash = hashPassword('SecretPass123!');

  before(async () => {
    process.env.APP_ENV = 'test';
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
    memoryStore.users = [];
    memoryStore.cycles = [];
    memoryStore.dailyLogs = [];
    memoryStore.subscriptions = [];
  });

  afterEach(() => {
    process.env.APP_ENV = 'test';
    delete process.env.ALLOW_TEST_SHORTCUTS;
  });

  describe('toPublicUser helper', () => {
    it('strips passwordHash while preserving public fields', () => {
      const publicUser = toPublicUser({
        id: 'u1',
        phoneNumber: '09121112233',
        name: 'جنگجو',
        passwordHash: 'salt:hash',
        tier: 'free',
        isVip: false,
        isAdmin: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z'
      });

      assert.ok(publicUser);
      assert.equal(publicUser!.id, 'u1');
      assert.equal(publicUser!.phoneNumber, '09121112233');
      assert.equal(Object.prototype.hasOwnProperty.call(publicUser, 'passwordHash'), false);
    });

    it('maps admin listings without credential material', () => {
      const users = toPublicUsers(
        [
          {
            id: 'a1',
            passwordHash: 'x:y',
            tier: 'vip_samurai',
            isVip: true,
            isAdmin: true,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z'
          }
        ],
        () => ({ isSuperAdmin: true })
      );
      assert.equal(users.length, 1);
      assert.equal(users[0].isSuperAdmin, true);
      assert.equal(Object.prototype.hasOwnProperty.call(users[0], 'passwordHash'), false);
    });
  });

  describe('Auth and admin HTTP responses', () => {
    it('login and /api/auth/me never include passwordHash', async () => {
      await createUser({
        id: userId,
        phoneNumber: '09125554433',
        name: 'کاربر تست',
        passwordHash: knownHash,
        tier: 'free',
        isVip: false,
        isAdmin: false
      });

      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: '09125554433',
          password: 'SecretPass123!'
        })
      });
      assert.equal(loginRes.status, 200);
      const loginBody: any = await loginRes.json();
      assert.ok(loginBody.token);
      assertNoPasswordHash(loginBody, 'login');

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${loginBody.token}` }
      });
      assert.equal(meRes.status, 200);
      const meBody: any = await meRes.json();
      assertNoPasswordHash(meBody, 'auth/me');
    });

    it('admin user listing never includes passwordHash', async () => {
      memoryStore.users = [
        {
          id: adminId,
          phoneNumber: '09120000001',
          name: 'ادمین',
          email: null,
          passwordHash: knownHash,
          tier: 'vip_samurai',
          isVip: true,
          isAdmin: true,
          tokenVersion: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        },
        {
          id: userId,
          phoneNumber: '09125554433',
          name: 'کاربر',
          email: null,
          passwordHash: knownHash,
          tier: 'free',
          isVip: false,
          isAdmin: false,
          tokenVersion: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }
      ];

      const adminToken = generateToken({
        userId: adminId,
        phoneNumber: '09120000001',
        isVip: true,
        tier: 'vip_samurai',
        isAdmin: true,
        tokenVersion: 0
      });

      const res = await fetch(`${baseUrl}/api/admin/users`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert.equal(res.status, 200);
      const body: any = await res.json();
      assert.ok(Array.isArray(body.users));
      assert.ok(body.users.length >= 2);
      assertNoPasswordHash(body, 'admin/users');
    });

    it('create-test is blocked when test shortcuts are disabled (production-like)', async () => {
      process.env.APP_ENV = 'production';
      process.env.JWT_SECRET = 'valid-production-jwt-secret-with-minimum-32-characters!';
      delete process.env.ALLOW_TEST_SHORTCUTS;

      memoryStore.users = [
        {
          id: adminId,
          phoneNumber: '09120000001',
          name: 'ادمین',
          email: null,
          passwordHash: knownHash,
          tier: 'vip_samurai',
          isVip: true,
          isAdmin: true,
          tokenVersion: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }
      ];
      setPrismaState({
        user: {
          findUnique: async ({ where }: { where: { id: string } }) =>
            memoryStore.users.find((u) => u.id === where.id) || null,
        },
      } as any, true);

      const adminToken = generateToken({
        userId: adminId,
        phoneNumber: '09120000001',
        isVip: true,
        tier: 'vip_samurai',
        isAdmin: true,
        tokenVersion: 0
      });

      const res = await fetch(`${baseUrl}/api/admin/users/create-test`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: 'کاربر جعلی',
          phoneNumber: '09129998877'
        })
      });
      assert.equal(res.status, 403);
      const body: any = await res.json();
      assert.equal(body.code, 'TEST_SHORTCUTS_DISABLED');
    });
  });
});
