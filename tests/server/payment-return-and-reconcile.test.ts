/** ADR-049: nobody pays without getting the pass, and nobody gets the pass without paying. */
import { after, afterEach, before, beforeEach, describe, it, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { app } from '../../server.js';
import { generateToken } from '../../server/auth.js';
import { createSubscriptionRecord, findSubscriptionByAuthority, memoryStore, setPrismaState } from '../../server/db/index.js';
import {
  PAYMENT_ABANDONED_AFTER_MS,
  RECONCILE_MAX_AGE_MS,
  RECONCILE_MIN_AGE_MS,
  reconcilePendingPayments,
  setPaymentAdapterOverride,
  settlePayment,
  type PaymentGatewayAdapter,
  type PaymentVerificationResult,
} from '../../server/payment/index.js';
import { sendOtpSms, setSmsProvider, MockSmsProvider } from '../../server/sms/index.js';

const OWNER = 'user-return-a';
const OTHER = 'user-return-b';
const PAID: PaymentVerificationResult = { success: true, status: 'SUCCESS', refId: 'REF-1', cardPan: null };
const NOT_PAID: PaymentVerificationResult = {
  success: false, status: 'FAILED', retryable: false, failureClassification: 'NOT_PAID',
};

let answer: () => Promise<PaymentVerificationResult>;
let asked: string[] = [];
let lastRequest: Record<string, unknown> = {};
const gateway: PaymentGatewayAdapter = {
  name: 'test gateway',
  mode: 'provider-test',
  requestPayment: async (p) => {
    lastRequest = { ...p };
    return { authority: 'AUTH-NEW', paymentUrl: 'https://gateway.test/AUTH-NEW', amount: p.amount, planId: p.planId, mode: 'provider-test' };
  },
  buildRedirectUrl: (a) => `https://gateway.test/${a}`,
  readReturnAuthority: (p) => (typeof p.Authority === 'string' ? p.Authority : null),
  verifyPayment: async ({ authority }) => {
    asked.push(authority);
    return answer();
  },
  normalizeProviderError: () => ({ code: 'PAYMENT_TEMPORARY_ERROR', messageFa: 'موقت', retryable: true }),
};

describe('payment return and sweep (ADR-049)', () => {
  let server: http.Server;
  let baseUrl = '';
  const env = { ...process.env };

  before(async () => {
    process.env.JWT_SECRET = 'test-suite-secure-jwt-secret-key-32-chars-length';
    server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    // The first API request boots the store and reseeds it; do that before the fixtures.
    await fetch(`${baseUrl}/api/plans`);
  });
  after(async () => {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
  });
  beforeEach(() => {
    setPrismaState(null, false);
    setPaymentAdapterOverride(gateway);
    memoryStore.subscriptions = [];
    memoryStore.users = [OWNER, OTHER].map((id, i) => ({
      id, phoneNumber: `0912000000${i}`, name: id, isAdmin: false, tokenVersion: 0,
      passPlanId: null, passExpiresAt: null, paymentRefId: null, nightOwlCutoffHour: 3,
      createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z',
    }));
    answer = async () => PAID;
    asked = [];
  });
  afterEach(() => {
    setPaymentAdapterOverride(null);
    setSmsProvider(new MockSmsProvider());
    process.env.CRON_SECRET = env.CRON_SECRET;
    process.env.APP_ORIGIN = env.APP_ORIGIN;
    if (env.CRON_SECRET === undefined) delete process.env.CRON_SECRET;
    if (env.APP_ORIGIN === undefined) delete process.env.APP_ORIGIN;
  });

  const open = async (authority: string, ageMs = 0) => {
    await createSubscriptionRecord({ userId: OWNER, planId: 'cycle_pass_90d', amount: 189000, authority });
    const row = memoryStore.subscriptions.find((s) => s.authority === authority)!;
    row.createdAt = new Date(Date.now() - ageMs).toISOString();
    return row;
  };
  const pass = (id = OWNER) => memoryStore.users.find((u) => u.id === id)!.passMonthsLeft ?? 0;
  const status = async (a: string) => (await findSubscriptionByAuthority(a))?.status;
  const back = (query: string, init: RequestInit = {}) =>
    fetch(`${baseUrl}/api/payment/callback${query}`, { redirect: 'manual', ...init });

  it('the request tells the gateway where to come back, from server configuration only', async () => {
    process.env.APP_ORIGIN = 'https://bushido.example';
    const res = await fetch(`${baseUrl}/api/payment/request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-Host': 'evil.example',
        Authorization: `Bearer ${generateToken({ userId: OWNER, isAdmin: false, tokenVersion: 0 })}`,
      },
      body: JSON.stringify({ planId: 'cycle_pass_90d' }),
    });
    assert.equal(res.status, 200);
    assert.equal(lastRequest.callbackUrl, 'https://bushido.example/api/payment/callback');
  });

  /** Runs `act` with a store that fails on `method`, and returns the logged payment faults. */
  async function faults(t: TestContext, broken: object, act: () => Promise<unknown>) {
    const lines: string[] = [];
    const mock = t.mock.method(console, 'error', (line: unknown) => lines.push(String(line)));
    setPrismaState(broken as never, true);
    try {
      await act();
    } finally {
      setPrismaState(null, false);
      mock.mock.restore();
    }
    return lines.filter((l) => l.startsWith('{"event":"payment_')).map((l) => JSON.parse(l));
  }
  const down = async () => { throw new Error('secret detail 09120000000'); };

  it('a paid purchase the store could not record leaves its transaction id in the log', async (t) => {
    const sub = await createSubscriptionRecord({ userId: OWNER, planId: 'cycle_pass_90d', amount: 189000, authority: 'LOST-1' });
    const logged = await faults(t, { $transaction: down, subscription: { findUnique: down } }, () =>
      assert.rejects(settlePayment(sub, gateway)));
    assert.equal(logged.length, 1);
    assert.equal(logged[0].event, 'payment_complete_failed');
    assert.equal(logged[0].authority, 'LOST-1');
    assert.equal(logged[0].refId, 'REF-1');
    assert.doesNotMatch(JSON.stringify(logged), /secret|0912|user-return/);
  });

  it('a gateway transaction we could not write down is logged by its id, and the payer gets no address', async (t) => {
    const date = new Date();
    const owner = { ...memoryStore.users[0], createdAt: date, updatedAt: date };
    let body = '';
    const logged = await faults(t, { user: { findUnique: async () => owner }, subscription: { create: down } }, async () => {
      const res = await fetch(`${baseUrl}/api/payment/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${generateToken({ userId: OWNER, isAdmin: false, tokenVersion: 0 })}`,
        },
        body: JSON.stringify({ planId: 'cycle_pass_90d' }),
      });
      assert.equal(res.status, 500);
      body = await res.text();
    });
    assert.doesNotMatch(body, /gateway\.test/);
    assert.equal(logged.length, 1);
    assert.equal(logged[0].event, 'payment_record_failed');
    assert.equal(logged[0].authority, 'AUTH-NEW');
    assert.ok(logged[0].requestId);
    assert.doesNotMatch(JSON.stringify(logged), /secret|0912|user-return/);
  });

  it('settles the purchase for its owner without a session, then sends the browser to the app', async () => {
    await open('A1');
    const res = await back('?path=payment/callback&Authority=A1&Status=OK');
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/account?payment=A1');
    assert.equal(await status('A1'), 'SUCCESS');
    assert.equal(pass(), 3);
    assert.equal(pass(OTHER), 0);
    const months = pass();
    await back('?Authority=A1&Status=OK');
    assert.equal(pass(), months, 'coming back twice adds nothing');
    assert.equal(asked.length, 1);
  });

  it('accepts the form POST some gateways use', async () => {
    await open('A2');
    const res = await back('', { method: 'POST', body: new URLSearchParams({ Authority: 'A2' }) });
    assert.equal(res.status, 303);
    assert.equal(await status('A2'), 'SUCCESS');
  });

  it('never trusts the status in the address', async () => {
    await open('A3');
    answer = async () => NOT_PAID;
    await back('?Authority=A3&Status=OK');
    assert.equal(await status('A3'), 'PENDING');
    assert.equal(pass(), 0);
    answer = async () => PAID;
    await back('?Authority=A3&Status=NOK');
    assert.equal(await status('A3'), 'SUCCESS', 'the gateway is asked even when the address says cancelled');
  });

  it('an unknown or missing purchase only opens the app, never another address', async () => {
    for (const q of ['', '?Authority=nope', '?Authority=//evil.example']) {
      const res = await back(q);
      assert.equal(res.status, 303);
      assert.equal(res.headers.get('location'), '/account');
    }
    assert.equal(asked.length, 0);
  });

  it('a gateway that fails or hangs leaves the purchase open', async () => {
    const row = await open('A4');
    answer = async () => { throw new Error('socket'); };
    assert.equal((await back('?Authority=A4')).headers.get('location'), '/account?payment=A4');
    assert.equal(await status('A4'), 'PENDING');
    answer = () => new Promise(() => {});
    const result = await settlePayment(row, gateway, { timeoutMs: 20 });
    assert.equal(result.status, 'unresolved');
    assert.equal(await status('A4'), 'PENDING');
  });

  it('«not paid» closes a purchase only when it is too old to be paid', async () => {
    answer = async () => NOT_PAID;
    const row = await open('A5');
    const created = Date.parse(row.createdAt);
    assert.equal((await settlePayment(row, gateway, { now: created + PAYMENT_ABANDONED_AFTER_MS - 1 })).status, 'not_paid');
    assert.equal(await status('A5'), 'PENDING');
    await settlePayment(row, gateway, { now: created + PAYMENT_ABANDONED_AFTER_MS });
    assert.equal(await status('A5'), 'FAILED');
  });

  it('the sweep settles purchases nobody came back from, and leaves fresh and ancient ones', async () => {
    await open('FRESH', RECONCILE_MIN_AGE_MS - 60_000);
    await open('PAID', RECONCILE_MIN_AGE_MS + 60_000);
    await open('ANCIENT', RECONCILE_MAX_AGE_MS + 60_000);
    assert.deepEqual(await reconcilePendingPayments(), { checked: 1, paid: 1, closed: 0, stillPending: 0 });
    assert.deepEqual(asked, ['PAID']);
    assert.equal(pass(), 3);
  });

  it('one failing purchase does not stop the sweep', async () => {
    await open('BAD', RECONCILE_MIN_AGE_MS + 120_000);
    await open('GOOD', RECONCILE_MIN_AGE_MS + 60_000);
    let n = 0;
    answer = async () => { if (n++ === 0) throw new Error('x'); return PAID; };
    assert.deepEqual(await reconcilePendingPayments(), { checked: 2, paid: 1, closed: 0, stillPending: 1 });
  });

  it('the simulator is never swept: it would confirm purchases nobody paid for', async () => {
    setPaymentAdapterOverride(null);
    await open('SIM', RECONCILE_MIN_AGE_MS + 60_000);
    assert.equal((await reconcilePendingPayments()).checked, 0);
    assert.equal(await status('SIM'), 'PENDING');
  });

  it('only the scheduler can start the sweep, and without a real secret it is off', async () => {
    const call = (auth?: string) =>
      fetch(`${baseUrl}/api/payment/reconcile`, { headers: auth ? { Authorization: auth } : {} }).then((r) => r.status);
    delete process.env.CRON_SECRET;
    assert.equal(await call('Bearer '), 401);
    assert.equal(await call('Bearer undefined'), 401);
    process.env.CRON_SECRET = 'a-long-enough-cron-secret';
    assert.equal(await call(), 401);
    assert.equal(await call('Bearer wrong'), 401);
    assert.equal(await call('Bearer a-long-enough-cron-secret'), 200);
  });

  it('vercel.json runs the sweep once a day (more often fails to deploy on the Hobby plan)', () => {
    const { crons } = JSON.parse(fs.readFileSync('vercel.json', 'utf8')) as { crons: { path: string; schedule: string }[] };
    assert.equal(crons.length, 1);
    assert.equal(crons[0].path, '/api/payment/reconcile');
    assert.match(crons[0].schedule, /^\d+ \d+ \* \* \*$/);
  });

  it('an SMS provider that throws is a failed send, not a broken sign-up', async () => {
    setSmsProvider({ name: 'broken', sendSms: async () => { throw new Error('down'); } });
    const res = await sendOtpSms('09120000000', '12345', 'PHONE_REGISTRATION');
    assert.equal(res.success, false);
    assert.equal(res.maybeSent, false);
  });
});
