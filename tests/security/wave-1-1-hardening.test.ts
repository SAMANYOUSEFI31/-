/**
 * Wave 1.1 — log redaction, rate-limit phone buckets, fail-closed auth,
 * OTP reset consume order, admin/OTP validation, tokenVersion, calendar dates.
 */
import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { Request } from 'express';
import {
  sanitizeErrorMessage,
  resolveClientIdentifier,
  authIdentifierRateLimiter,
  clearRateLimitStore,
  AUTH_RATE_LIMIT_POLICY,
} from '../../server/middleware/security.js';
import {
  dateStringSchema,
  updateCycleSchema,
  requestCodeSchema,
  verifyCodeSchema,
  adminUpdateUserSchema,
  createCycleSchema,
} from '../../server/utils/validation.js';
import {
  memoryStore,
  setPrismaState,
  createUser,
  findUserById,
  deleteReviewsForUser,
  deleteGoalsForUser,
  deleteProductEventsForUser,
  deleteGoalLinksForUser,
} from '../../server/db/index.js';
import { generateToken, verifyToken, hashPassword, authMiddleware } from '../../server/auth.js';
import { errorHandler } from '../../server/middleware/security.js';
import { getLastDispatchedOtp, clearSmsHistory } from '../../server/sms/index.js';
import { app } from '../../server.js';

function mockReq(body: Record<string, unknown>): Request {
  return { body, ip: '203.0.113.10' } as unknown as Request;
}

describe('Wave 1.1 security hardening', () => {
  describe('sanitizeErrorMessage redacts secrets without echoing values', () => {
    it('keeps the key for key=value pairs', () => {
      const out = sanitizeErrorMessage('login failed password=SuperSecretPassword123', 'development');
      assert.equal(out.includes('SuperSecretPassword123'), false);
      assert.match(out, /password=\[REDACTED\]/);
    });

    it('redacts JSON secret fields', () => {
      const out = sanitizeErrorMessage('payload {"token": "abc123secret"}', 'test');
      assert.equal(out.includes('abc123secret'), false);
      assert.match(out, /"token":"\[REDACTED\]"/);
    });

    it('redacts Authorization Bearer tokens', () => {
      const out = sanitizeErrorMessage('Authorization: Bearer abc.def.ghi-token', 'staging');
      assert.equal(out.includes('abc.def.ghi-token'), false);
      assert.match(out, /Bearer \[REDACTED_TOKEN\]/);
    });

    it('redacts query-string secrets', () => {
      const out = sanitizeErrorMessage('failed ?token=querySecret&x=1', 'development');
      assert.equal(out.includes('querySecret'), false);
      assert.match(out, /token=\[REDACTED\]/);
    });
  });

  describe('resolveClientIdentifier normalizes Iranian phones', () => {
    it('maps Persian, Arabic, +98, 0098 and dashed forms to one bucket key', () => {
      const canonical = '09123456789';
      const variants = [
        '09123456789',
        '+98 912 345 6789',
        '00989123456789',
        '989123456789',
        '۰۹۱۲۳۴۵۶۷۸۹',
        '٠٩١٢٣٤٥٦٧٨٩',
        '0912-345-6789',
      ];
      for (const phone of variants) {
        assert.equal(resolveClientIdentifier(mockReq({ phoneNumber: phone })), canonical, phone);
      }
    });

    it('rotating equivalent phone spellings share the identifier ceiling', async () => {
      clearRateLimitStore();
      const invoke = (phone: string) =>
        new Promise<{ status: number; nextCalled: boolean }>((resolve) => {
          const res: any = {
            statusCode: 200,
            headersSent: false,
            writableEnded: false,
            setHeader() { return this; },
            status(code: number) { this.statusCode = code; return this; },
            json() { this.headersSent = true; this.writableEnded = true; resolve({ status: this.statusCode, nextCalled: false }); return this; },
          };
          authIdentifierRateLimiter(mockReq({ phoneNumber: phone }), res, () => {
            resolve({ status: 200, nextCalled: true });
          });
        });

      for (let i = 0; i < AUTH_RATE_LIMIT_POLICY.identifierMax; i++) {
        const phone = i % 2 === 0 ? '09121110000' : '+989121110000';
        const result = await invoke(phone);
        assert.equal(result.nextCalled, true);
      }
      const blocked = await invoke('۰۹۱۲۱۱۱۰۰۰۰');
      assert.equal(blocked.nextCalled, false);
      assert.equal(blocked.status, 429);
    });
  });

  describe('calendar dates and closed write schemas', () => {
    it('rejects impossible calendar days and accepts leap days', () => {
      assert.equal(dateStringSchema.safeParse('2026-02-31').success, false);
      assert.equal(dateStringSchema.safeParse('2026-04-31').success, false);
      assert.equal(dateStringSchema.safeParse('2026-02-29').success, false);
      assert.equal(dateStringSchema.safeParse('2024-02-29').success, true);
      assert.equal(dateStringSchema.safeParse('2026-12-19').success, true);
    });

    it('createCycleSchema rejects a non-existent startDate', () => {
      const parsed = createCycleSchema.safeParse({
        title: 'فصل',
        startDate: '2026-02-31',
        endDate: '2026-05-31',
        targetTheme: 'معنای کافی',
      });
      assert.equal(parsed.success, false);
    });

    it('updateCycleSchema drops verdict instead of accepting arbitrary JSON', () => {
      const parsed = updateCycleSchema.safeParse({
        title: 'فصل',
        verdict: { grade: 'A+', injected: true },
        expectedRevision: 1,
      });
      assert.equal(parsed.success, true);
      if (parsed.success) {
        assert.equal('verdict' in parsed.data, false);
      }
    });

    it('sign-in code schemas and adminUpdateUserSchema reject extra or unbounded input', () => {
      assert.equal(requestCodeSchema.safeParse({ phoneNumber: '09121234567' }).success, true);
      assert.equal(requestCodeSchema.safeParse({ phoneNumber: '02188776655' }).success, false);
      assert.equal(requestCodeSchema.safeParse({ phoneNumber: '09121234567', extra: 1 }).success, false);
      assert.equal(verifyCodeSchema.safeParse({ phoneNumber: '09121234567', code: '12345' }).success, true);
      assert.equal(verifyCodeSchema.safeParse({ phoneNumber: '09121234567', code: '12345', isAdmin: true }).success, false);

      assert.equal(adminUpdateUserSchema.safeParse({ grantPassMonths: 3 }).success, true);
      assert.equal(adminUpdateUserSchema.safeParse({ revokePass: true }).success, true);
      assert.equal(adminUpdateUserSchema.safeParse({ tier: 'vip_samurai' }).success, false);
      assert.equal(adminUpdateUserSchema.safeParse({ isVip: true }).success, false);
      assert.equal(adminUpdateUserSchema.safeParse({ grantPassMonths: Number.POSITIVE_INFINITY }).success, false);
      assert.equal(adminUpdateUserSchema.safeParse({ grantPassMonths: 1.5 }).success, false);
      assert.equal(adminUpdateUserSchema.safeParse({ grantPassMonths: 121 }).success, false);
      assert.equal(adminUpdateUserSchema.safeParse({ name: 'ن'.repeat(81) }).success, false);
    });
  });

  describe('fail-closed persistence', () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
      process.env = { ...originalEnv };
      setPrismaState(null, false);
    });

    it('auth findUserById is the fail-closed wrapper', async () => {
      process.env.NODE_ENV = 'production';
      process.env.APP_ENV = 'production';
      setPrismaState(null, false);
      await assert.rejects(
        () => findUserById('anyone'),
        (err: any) => err.code === 'SERVICE_UNAVAILABLE' && err.statusCode === 503
      );
      const authSrc = fs.readFileSync(path.resolve('server/auth.ts'), 'utf8');
      assert.match(authSrc, /from '\.\/db\/index\.js'/);
      assert.doesNotMatch(authSrc, /from '\.\/db'/);
    });

    it('delete helpers refuse memory fallback when durable DB is required', async () => {
      process.env.NODE_ENV = 'production';
      process.env.APP_ENV = 'production';
      setPrismaState(null, false);
      const is503 = (err: any) => err.code === 'SERVICE_UNAVAILABLE' && err.statusCode === 503;
      await assert.rejects(() => Promise.resolve(deleteProductEventsForUser('u1')), is503);
      await assert.rejects(() => deleteReviewsForUser('u1'), is503);
      await assert.rejects(() => deleteGoalsForUser('u1'), is503);
      await assert.rejects(() => deleteGoalLinksForUser('u1'), is503);
    });
  });
});

describe('Wave 1.1 HTTP auth hardening', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';

  before(async () => {
    process.env.APP_ENV = 'test';
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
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
    process.env = { ...originalEnv };
    process.env.APP_ENV = 'test';
    setPrismaState(null, false);
    memoryStore.users = [];
    memoryStore.otpCodes = [];
    clearSmsHistory();
    clearRateLimitStore();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    setPrismaState(null, false);
  });

  it('authMiddleware forwards 503 instead of 401 when durable persistence is down', async () => {
    process.env.JWT_SECRET = 'wave-1-1-test-secret-key-32chars!!';
    const user = await createUser({
      phoneNumber: '09120001122',
      passwordHash: hashPassword('SecretPass123!'),
      name: 'جنگجو',
    });
    const token = generateToken({
      userId: user.id,
      phoneNumber: user.phoneNumber,
      isAdmin: false,
      tokenVersion: user.tokenVersion ?? 0,
    });

    process.env.APP_ENV = 'staging';
    setPrismaState(null, false);

    const req: any = {
      headers: { authorization: `Bearer ${token}` },
      method: 'GET',
      path: '/api/auth/me',
    };
    let statusCode = 200;
    let body: any = null;
    const res: any = {
      status(code: number) { statusCode = code; return this; },
      json(payload: any) { body = payload; return this; },
      setHeader() { return this; },
      getHeader() { return undefined; },
    };

    await authMiddleware(req, res, (err?: unknown) => {
      errorHandler(err, req, res, () => {});
    });

    assert.equal(statusCode, 503);
    assert.equal(body.code, 'SERVICE_UNAVAILABLE');
    assert.notEqual(statusCode, 401);
  });

  it('password-reset OTP stays usable until the password write succeeds', async () => {
    const phone = '09123334466';
    const user = await createUser({
      phoneNumber: phone,
      passwordHash: hashPassword('OriginalPass123!'),
      isAdmin: false,
    });

    await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phone }),
    });
    const otp = getLastDispatchedOtp(phone, 'PASSWORD_RESET');
    assert.ok(otp);

    memoryStore.users = memoryStore.users.filter((u) => u.id !== user.id);

    const missingUserRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phone, code: otp, newPassword: 'BrandNewPassword123!' }),
    });
    assert.equal(missingUserRes.status, 404);

    memoryStore.users.push(user);

    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phone, code: otp, newPassword: 'BrandNewPassword123!' }),
    });
    assert.equal(resetRes.status, 200);
  });

  it('quick-login tokens carry the current tokenVersion', async () => {
    const res = await fetch(`${baseUrl}/api/auth/quick-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'test_user' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    const decoded = verifyToken<{ tokenVersion?: number; userId: string }>(body.token);
    assert.ok(decoded);
    const stored = memoryStore.users.find((u) => u.id === decoded!.userId);
    assert.equal(decoded!.tokenVersion, stored?.tokenVersion ?? 0);
  });
});
