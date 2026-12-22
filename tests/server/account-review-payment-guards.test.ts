/**
 * ADR-043 over HTTP, on two accounts: account deletion counts guesses like sign-in, answers a wait
 * with 429 and ends the session cookie; a review only points at the caller's own season or goal;
 * a payment request is a strict body.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { memoryStore, setPrismaState, createUser, createCycle } from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { AUTH_RATE_LIMIT_POLICY, clearRateLimitStore } from '../../server/middleware/security.js';
import { paymentRequestSchema } from '../../server/utils/validation.js';
import { app } from '../../server.js';

const A = { id: 'user-guards-a', phone: '09121117721' };
const B = { id: 'user-guards-b', phone: '09121117722' };
const PASSWORD = 'Pass12345!';

describe('account, review and payment guards (memory backend)', () => {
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
    Object.assign(memoryStore, { users: [], cycles: [], dailyLogs: [], goals: [], reviews: [], otpCodes: [] });
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    process.env.FEATURE_FLAG_GOALS = 'true';
    process.env.FEATURE_FLAG_WEEKLY_REVIEW = 'true';
    for (const u of [A, B]) {
      await createUser({ phoneNumber: u.phone, name: u.id, passwordHash: hashPassword(PASSWORD), isAdmin: false });
      memoryStore.users.find((x) => x.phoneNumber === u.phone)!.id = u.id;
    }
  });

  async function api(userId: string, method: string, p: string, body?: unknown) {
    const token = generateToken({ userId, phoneNumber: '0912', isAdmin: false, tokenVersion: 0 });
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, headers: res.headers, json: (await res.json().catch(() => null)) as any };
  }

  it('deletion guesses stop at the sign-in limit, even with the right password after it', async () => {
    for (let i = 0; i < AUTH_RATE_LIMIT_POLICY.identifierMax; i += 1) {
      const wrong = await api(A.id, 'POST', '/api/me/delete-account', { confirm: 'DELETE_ACCOUNT', password: `wrong-${i}` });
      assert.equal(wrong.status, 401);
    }
    const blocked = await api(A.id, 'POST', '/api/me/delete-account', { confirm: 'DELETE_ACCOUNT', password: PASSWORD });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.get('retry-after'));
    assert.ok(memoryStore.users.some((u) => u.id === A.id));
  });

  it('a second deletion code inside the cooldown is a wait: 429 with the seconds left', async () => {
    assert.equal((await api(A.id, 'POST', '/api/me/delete-account/send-otp')).status, 200);
    const again = await api(A.id, 'POST', '/api/me/delete-account/send-otp');
    assert.equal(again.status, 429);
    assert.equal(again.json.code, 'COOLDOWN_ACTIVE');
    assert.ok(again.json.retryAfterSeconds > 0);
  });

  it('a deleted account leaves no session cookie; the other account is untouched', async () => {
    const done = await api(A.id, 'POST', '/api/me/delete-account', { confirm: 'DELETE_ACCOUNT', password: PASSWORD });
    assert.equal(done.status, 200);
    const cookie = done.headers.get('set-cookie') || '';
    assert.match(cookie, /(Max-Age=0|Expires=Thu, 01 Jan 1970)/);
    assert.ok(!memoryStore.users.some((u) => u.id === A.id));
    assert.ok(memoryStore.users.some((u) => u.id === B.id));
  });

  it('a review needs its season, and only the caller\'s own', async () => {
    const mine = await createCycle(A.id, { title: 'من', startDate: '2026-09-01', endDate: '2026-09-30' });
    const theirs = await createCycle(B.id, { title: 'دیگری', startDate: '2026-09-01', endDate: '2026-09-30' });
    const body = { periodStart: '2026-09-01', periodEnd: '2026-09-07', decision: 'continue' };
    for (const scope of ['weekly', 'cycle_end']) {
      assert.equal((await api(A.id, 'POST', '/api/reviews', { ...body, scope })).status, 400, `${scope} without a season`);
      assert.equal((await api(A.id, 'POST', '/api/reviews', { ...body, scope, cycleId: theirs.id })).status, 404, `${scope} of another account`);
      assert.equal((await api(A.id, 'POST', '/api/reviews', { ...body, scope, cycleId: 'missing' })).status, 404);
      assert.equal((await api(A.id, 'POST', '/api/reviews', { ...body, scope, cycleId: mine.id })).status, 201);
    }
    assert.ok(memoryStore.reviews.every((r) => r.cycleId === mine.id));
  });

  it('a payment request takes the known fields only, and the app sends only those', () => {
    const ok = { planId: 'cycle_pass_90d', amount: 189000, description: 'ارتقا' };
    assert.equal(paymentRequestSchema.safeParse(ok).success, true);
    assert.equal(paymentRequestSchema.safeParse({ ...ok, userEmail: 'a@b.c' }).success, false);
    assert.equal(paymentRequestSchema.safeParse({ ...ok, userId: B.id }).success, false);
    const modal = fs.readFileSync('src/features/payment/PaymentModal.tsx', 'utf8');
    const at = modal.indexOf("fetch('/api/payment/request'");
    assert.doesNotMatch(modal.slice(at, modal.indexOf('});', at)), /userEmail|userId/);
  });
});
