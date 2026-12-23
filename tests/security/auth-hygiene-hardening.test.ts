import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import {
  memoryStore,
  setPrismaState,
  createUser
} from '../../server/db/index.js';
import { hashPassword } from '../../server/auth.js';
import { maskPhoneNumber } from '../../server/utils/phone.js';
import { app } from '../../server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const authRoutesSource = fs.readFileSync(
  path.resolve(__dirname, '../../server/routes/auth.routes.ts'),
  'utf8'
);

describe('Security: auth hygiene — no PII logs + anti-enumeration', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';

  const knownPhone = '09123334455';
  const unknownPhone = '09129998877';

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

  beforeEach(async () => {
    setPrismaState(null, false);
    memoryStore.users = [];
    memoryStore.cycles = [];
    memoryStore.dailyLogs = [];
    memoryStore.subscriptions = [];

    await createUser({
      id: 'user-auth-hygiene-001',
      name: 'Hygiene Fighter',
      phoneNumber: knownPhone,
      passwordHash: hashPassword('SecretPass123!'),
      isAdmin: false
    });
  });

  afterEach(() => {
    process.env.APP_ENV = 'test';
  });

  it('does not log raw phone numbers on successful registration', () => {
    assert.equal(
      /console\.log\([\s\S]*phone[\s\S]*\)/i.test(authRoutesSource),
      false,
      'auth.routes.ts must not console.log phone numbers'
    );
    assert.equal(
      authRoutesSource.includes('User registered successfully with phone'),
      false,
      'registration success log with phone must be removed'
    );
  });

  it('forgot-password returns identical success shape for unknown phones (no USER_NOT_FOUND)', async () => {
    const unknownRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: unknownPhone })
    });
    assert.equal(unknownRes.status, 200);
    const unknownBody = await unknownRes.json();
    assert.equal(unknownBody.success, true);
    assert.notEqual(unknownBody.code, 'USER_NOT_FOUND');
    assert.equal(unknownBody.phoneNumber, maskPhoneNumber(unknownPhone));
    assert.match(String(unknownBody.messageFa), /اگر این شماره/);
    assert.equal(Object.prototype.hasOwnProperty.call(unknownBody, 'debugCode'), false);

    const knownRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: knownPhone })
    });
    assert.equal(knownRes.status, 200);
    const knownBody = await knownRes.json();
    assert.equal(knownBody.success, true);
    assert.equal(knownBody.messageFa, unknownBody.messageFa);
    assert.equal(knownBody.phoneNumber, maskPhoneNumber(knownPhone));
    assert.ok(!String(knownBody.phoneNumber).includes(knownPhone.slice(4, 7)));
  });

  it('asking for a sign-in code answers a known and an unknown number alike', async () => {
    const answers = [];
    for (const phoneNumber of [unknownPhone, knownPhone]) {
      const res = await fetch(`${baseUrl}/api/auth/code/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber })
      });
      const body = await res.json();
      assert.equal(body.phoneNumber, maskPhoneNumber(phoneNumber));
      answers.push({ status: res.status, ...body, phoneNumber: null });
    }
    assert.equal(answers[0].status, 200);
    assert.deepEqual(answers[0], answers[1]);
  });
});
