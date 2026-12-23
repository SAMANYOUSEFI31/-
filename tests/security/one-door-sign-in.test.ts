import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { app } from '../../server.js';
import { createUser, findUserById, findUserByPhoneNumber, memoryStore, setPrismaState, updateUser } from '../../server/db/index.js';
import { createOtpChallenge } from '../../server/otp/index.js';
import { MockSmsProvider, clearSmsHistory, getLastDispatchedOtp, setSmsProvider } from '../../server/sms/index.js';
import { ADMIN_SESSION_SECONDS, SESSION_SECONDS, SUPER_ADMIN_PHONE, generateToken, getJwtSecret, hashPassword } from '../../server/config/security.js';
import { AUTH_COOKIE_NAME, buildAuthCookieHeader } from '../../server/utils/authCookie.js';
import { AUTH_CODE_IP_MAX } from '../../server/middleware/security.js';

/** ADR-051: one door for everybody, admins by password only, and an account that stays open. */
const DAY = 24 * 60 * 60;
let server: http.Server;
let base = '';

const call = (path: string, { body, method = body ? 'POST' : 'GET', bearer, cookie }: {
  body?: unknown; method?: string; bearer?: string; cookie?: string;
} = {}) =>
  fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Origin: base,
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(cookie ? { Cookie: `${AUTH_COOKIE_NAME}=${cookie}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

const sentCookie = (res: Response) => res.headers.get('set-cookie')?.match(new RegExp(`${AUTH_COOKIE_NAME}=([^;]*)`))?.[1] ?? null;
const lifetime = (token: string) => {
  const { exp, iat } = jwt.decode(token) as { exp: number; iat: number };
  return exp - iat;
};

async function signIn(phoneNumber: string) {
  await createOtpChallenge({ phoneNumber, purpose: 'SIGN_IN' });
  return call('/api/auth/code/verify', { body: { phoneNumber, code: getLastDispatchedOtp(phoneNumber, 'SIGN_IN') } });
}

/** A session as it was issued `ageSeconds` ago. */
const agedToken = (userId: string, ageSeconds: number, tokenVersion = 0) => {
  const now = Math.floor(Date.now() / 1000);
  const { iat: _i, exp: _e, ...claims } = jwt.decode(generateToken({ userId, tokenVersion })) as Record<string, unknown>;
  return jwt.sign({ ...claims, iat: now - ageSeconds, exp: now - ageSeconds + SESSION_SECONDS }, getJwtSecret());
};

describe('One-door sign-in (ADR-051)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  beforeEach(() => {
    setPrismaState(null, false);
    memoryStore.users = [];
    memoryStore.otpCodes = [];
    clearSmsHistory();
    setSmsProvider(new MockSmsProvider());
  });

  describe('a code opens the account of its number', () => {
    it('makes a plain account the first time and opens the same one the next time', async () => {
      const first = await (await signIn('09121110001')).json();
      assert.equal(first.isNewAccount, true);
      assert.equal(first.user.isAdmin, false);
      const again = await (await signIn('09121110001')).json();
      assert.equal(again.isNewAccount, false);
      assert.equal(again.user.id, first.user.id);
      assert.equal(memoryStore.users.filter((u) => u.phoneNumber === '09121110001').length, 1);
    });

    it('takes the code in Persian digits', async () => {
      await createOtpChallenge({ phoneNumber: '09121110002', purpose: 'SIGN_IN' });
      const code = getLastDispatchedOtp('09121110002', 'SIGN_IN')!.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
      assert.equal((await call('/api/auth/code/verify', { body: { phoneNumber: '۰۹۱۲۱۱۱۰۰۰۲', code } })).status, 200);
    });

    it('a person without a password can set one with a code and then sign in with it', async () => {
      const phoneNumber = '09121110003';
      await signIn(phoneNumber);
      assert.equal((await call('/api/auth/login', { body: { phoneNumber, password: 'NewPass123!' } })).status, 401);
      await call('/api/auth/forgot-password', { body: { phoneNumber } });
      const code = getLastDispatchedOtp(phoneNumber, 'PASSWORD_RESET');
      assert.equal((await call('/api/auth/reset-password', { body: { phoneNumber, code, newPassword: 'NewPass123!' } })).status, 200);
      assert.equal((await call('/api/auth/login', { body: { phoneNumber, password: 'NewPass123!' } })).status, 200);
    });
  });

  describe('a code never opens an admin account (§4)', () => {
    it('refuses an admin and the super admin number, without a session or an account', async () => {
      const admin = await createUser({ phoneNumber: '09121110010', isAdmin: true, passwordHash: hashPassword('AdminPass123!') });
      for (const phone of [admin.phoneNumber!, SUPER_ADMIN_PHONE]) {
        const res = await signIn(phone);
        assert.equal(res.status, 403, phone);
        assert.equal((await res.json()).code, 'ADMIN_PASSWORD_REQUIRED');
        assert.equal(sentCookie(res), null);
      }
      assert.equal(await findUserByPhoneNumber(SUPER_ADMIN_PHONE), null);
    });

    it('refuses to set an admin password by code', async () => {
      const passwordHash = hashPassword('AdminPass123!');
      const admin = await createUser({ phoneNumber: '09121110011', isAdmin: true, passwordHash });
      await call('/api/auth/forgot-password', { body: { phoneNumber: admin.phoneNumber } });
      const code = getLastDispatchedOtp(admin.phoneNumber!, 'PASSWORD_RESET');
      const res = await call('/api/auth/reset-password', { body: { phoneNumber: admin.phoneNumber, code, newPassword: 'Stolen123!' } });
      assert.equal(res.status, 403);
      assert.equal((await findUserById(admin.id))?.passwordHash, passwordHash);
    });

    it('an account without a password cannot be made an admin', async () => {
      const master = await createUser({ phoneNumber: SUPER_ADMIN_PHONE, isAdmin: true, passwordHash: hashPassword('AdminPass123!') });
      const plain = await createUser({ phoneNumber: '09121110012', isAdmin: false });
      const res = await call(`/api/admin/users/${plain.id}`, { method: 'PUT', body: { isAdmin: true }, bearer: generateToken({ userId: master.id, isAdmin: true, tokenVersion: 0 }) });
      assert.equal(res.status, 400);
      assert.equal((await res.json()).code, 'ADMIN_NEEDS_PASSWORD');
    });
  });

  describe('the account stays open after the app is closed (§3)', () => {
    it('lasts 30 days for a person, 7 for an admin, and the cookie as long as its token', async () => {
      const person = await signIn('09121110020');
      assert.equal(lifetime((await person.clone().json()).token), SESSION_SECONDS);
      assert.match(person.headers.get('set-cookie')!, new RegExp(`Max-Age=(${SESSION_SECONDS}|${SESSION_SECONDS - 1});`));
      await createUser({ phoneNumber: '09121110021', isAdmin: true, passwordHash: hashPassword('AdminPass123!') });
      const admin = await call('/api/auth/login', { body: { phoneNumber: '09121110021', password: 'AdminPass123!' } });
      assert.equal(lifetime((await admin.json()).token), ADMIN_SESSION_SECONDS);
      assert.match(buildAuthCookieHeader('not.a.jwt'), /Max-Age=\d+/);
    });

    it('the device marker opens only the account the cookie belongs to', async () => {
      const mine = await (await signIn('09121110022')).json();
      const other = await (await signIn('09121110023')).json();
      const me = await call('/api/auth/me', { bearer: `device:${mine.user.id}`, cookie: mine.token });
      assert.equal(me.status, 200);
      assert.equal((await me.json()).user.id, mine.user.id);
      assert.equal((await call('/api/auth/me', { bearer: `device:${mine.user.id}`, cookie: other.token })).status, 401);
      assert.equal((await call('/api/auth/me', { bearer: `device:${mine.user.id}` })).status, 401);
      assert.equal((await call('/api/auth/me', { bearer: 'device:', cookie: mine.token })).status, 401);
    });

    it('a write with the marker needs this site as its origin', async () => {
      const { user, token } = await (await signIn('09121110024')).json();
      const put = (origin: string) => fetch(`${base}/api/auth/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Origin: origin, Authorization: `Bearer device:${user.id}`, Cookie: `${AUTH_COOKIE_NAME}=${token}` },
        body: JSON.stringify({ name: 'نام تازه' }),
      });
      assert.equal((await put(base)).status, 200);
      assert.equal((await put('https://evil.example')).status, 403);
    });

    it('renews a cookie older than a day; not a fresh, a revoked, another account’s or an admin’s', async () => {
      const user = await createUser({ phoneNumber: '09121110025', isAdmin: false });
      const other = await createUser({ phoneNumber: '09121110026', isAdmin: false });
      const admin = await createUser({ phoneNumber: '09121110027', isAdmin: true, passwordHash: hashPassword('AdminPass123!') });
      const me = (id: string, cookie: string) => call('/api/auth/me', { bearer: generateToken({ userId: id, tokenVersion: 5 }), cookie });

      const renewed = sentCookie(await me(user.id, agedToken(user.id, 2 * DAY)));
      assert.ok(renewed);
      assert.equal(lifetime(renewed), SESSION_SECONDS);
      assert.equal(sentCookie(await me(user.id, agedToken(user.id, 60))), null);
      assert.equal(sentCookie(await me(user.id, agedToken(other.id, 2 * DAY))), null);
      assert.equal(sentCookie(await me(admin.id, agedToken(admin.id, 2 * DAY))), null);
      await updateUser(user.id, { tokenVersion: 1 });
      assert.equal(sentCookie(await me(user.id, agedToken(user.id, 2 * DAY, 0))), null);
    });

    it('leaving the other devices ends them and keeps this one', async () => {
      const here = await (await signIn('09121110028')).json();
      const there = await (await signIn('09121110028')).json();
      const res = await call('/api/auth/logout-others', { method: 'POST', bearer: here.token });
      const { token } = await res.json();
      assert.equal(sentCookie(res), token);
      assert.equal((await call('/api/auth/me', { bearer: token })).status, 200);
      assert.equal((await call('/api/auth/me', { bearer: there.token })).status, 401);
      assert.equal((await call('/api/auth/me', { bearer: `device:${here.user.id}`, cookie: there.token })).status, 401);
    });

    it('an admin who came in with the cookie gets its token back when viewing as a user', async () => {
      const master = await createUser({ phoneNumber: SUPER_ADMIN_PHONE, isAdmin: true, passwordHash: hashPassword('AdminPass123!') });
      const user = await createUser({ phoneNumber: '09121110029', isAdmin: false });
      const token = generateToken({ userId: master.id, isAdmin: true, tokenVersion: 0 });
      const viewAs = { method: 'POST', body: { targetUserId: user.id } };
      const byCookie = await (await call('/api/admin/impersonate', { ...viewAs, bearer: `device:${master.id}`, cookie: token })).json();
      assert.equal(byCookie.adminToken, token);
      const byBearer = await (await call('/api/admin/impersonate', { ...viewAs, bearer: token })).json();
      assert.equal(byBearer.success, true);
      assert.equal(byBearer.adminToken, undefined);
    });
  });

  it('many people behind one carrier address can ask for a code (§5)', () => {
    assert.ok(AUTH_CODE_IP_MAX >= 100);
  });
});
