/**
 * ADR-044: what an SMS costs is capped (per phone and for the whole product), and a code can never
 * be guessed more than OTP_MAX_ATTEMPTS times, however many requests arrive together.
 */
import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore, setPrismaState } from '../../server/db/index.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { createOtpChallenge, verifyOtpChallenge, OTP_MAX_ATTEMPTS } from '../../server/otp/index.js';
import { reserveSms, smsDailyMax, SMS_DAILY_MAX_DEFAULT, SMS_PER_PHONE_DAILY_MAX } from '../../server/sms/budget.js';
import { MockSmsProvider, clearSmsHistory, setSmsProvider, smsDispatchHistory } from '../../server/sms/index.js';

const PHONE = '09121117731';
const DAY = 86_400_000;

describe('SMS budget and OTP attempts', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env = { ...env, APP_ENV: 'test', NODE_ENV: 'test' };
    setPrismaState(null, false);
    clearRateLimitStore();
    clearSmsHistory();
    memoryStore.otpCodes = [];
    setSmsProvider(new MockSmsProvider());
  });
  after(() => {
    process.env = env;
    setSmsProvider(new MockSmsProvider());
  });

  it('reads the whole-product cap from SMS_DAILY_MAX, with a safe default for anything else', () => {
    assert.equal(smsDailyMax({}), SMS_DAILY_MAX_DEFAULT);
    assert.equal(smsDailyMax({ SMS_DAILY_MAX: '50' }), 50);
    assert.equal(smsDailyMax({ SMS_DAILY_MAX: '0' }), 0);
    for (const bad of ['', 'abc', '-1', '1.5']) assert.equal(smsDailyMax({ SMS_DAILY_MAX: bad }), SMS_DAILY_MAX_DEFAULT);
  });

  it('one phone gets a bounded number a day, and the next day starts again', async () => {
    const now = Date.now();
    for (let i = 0; i < SMS_PER_PHONE_DAILY_MAX; i += 1) assert.equal((await reserveSms(PHONE, now)).allowed, true);
    const over = await reserveSms(PHONE, now);
    assert.equal(over.allowed, false);
    assert.equal('scope' in over && over.scope, 'phone');
    assert.equal((await reserveSms('09121117732', now)).allowed, true, 'another phone is not affected');
    assert.equal((await reserveSms(PHONE, now + DAY + 1)).allowed, true);
  });

  it('the product cap stops every SMS; nothing is stored or sent past it', async () => {
    process.env.SMS_DAILY_MAX = '1';
    assert.equal((await createOtpChallenge({ phoneNumber: PHONE, purpose: 'PHONE_REGISTRATION' })).success, true);
    const over = await createOtpChallenge({ phoneNumber: '09121117733', purpose: 'PHONE_REGISTRATION' });
    assert.equal(over.success, false);
    assert.equal('code' in over && over.code, 'SMS_DAILY_LIMIT');
    assert.equal(smsDispatchHistory.length, 1);
    assert.equal(memoryStore.otpCodes.length, 1);
  });

  it('refused requests are not counted: a raised cap works at once, and the alert is logged once', async (t) => {
    const lines: string[] = [];
    t.mock.method(console, 'error', (line: string) => lines.push(String(line)));
    const now = Date.now();
    process.env.SMS_DAILY_MAX = '1';
    const first = await reserveSms('09121117740', now);
    assert.equal(first.allowed, true);
    for (let i = 0; i < 20; i += 1) assert.equal((await reserveSms('09121117741', now)).allowed, false);
    assert.equal(lines.filter((l) => l.includes('sms_daily_cap_reached')).length, 1);
    process.env.SMS_DAILY_MAX = '2';
    assert.equal((await reserveSms('09121117741', now)).allowed, true, 'neither the product nor the phone paid for refusals');
    assert.equal((await reserveSms('09121117742', now)).allowed, false);
    if (first.allowed) await first.release();
    assert.equal((await reserveSms('09121117742', now)).allowed, true, 'a failed send frees its place even after refusals');
  });

  it('refusals of one phone do not outlive a message given back', async () => {
    const now = Date.now();
    const all = [];
    for (let i = 0; i < SMS_PER_PHONE_DAILY_MAX; i += 1) all.push(await reserveSms(PHONE, now));
    for (let i = 0; i < 5; i += 1) assert.equal((await reserveSms(PHONE, now)).allowed, false);
    const last = all[all.length - 1];
    if (last.allowed) await last.release();
    assert.equal((await reserveSms(PHONE, now)).allowed, true);
  });

  it('a failed send costs nothing from the budget', async () => {
    process.env.SMS_DAILY_MAX = '1';
    setSmsProvider({ name: 'down', sendSms: async () => ({ success: false, provider: 'down', error: 'x' }) });
    const failed = await createOtpChallenge({ phoneNumber: PHONE, purpose: 'PHONE_REGISTRATION' });
    assert.equal('code' in failed && failed.code, 'SMS_DISPATCH_FAILED');
    setSmsProvider(new MockSmsProvider());
    assert.equal((await createOtpChallenge({ phoneNumber: PHONE, purpose: 'PHONE_REGISTRATION' })).success, true);
  });

  it('parallel guesses each use an attempt: after the last one even the right code is refused', async () => {
    await createOtpChallenge({ phoneNumber: PHONE, purpose: 'PASSWORD_RESET' });
    const right = smsDispatchHistory[0].otpCode!;
    const wrong = right === '11111' ? '22222' : '11111';
    const results = await Promise.all(
      Array.from({ length: 40 }, () => verifyOtpChallenge({ phoneNumber: PHONE, purpose: 'PASSWORD_RESET', code: wrong }))
    );
    assert.equal(results.filter((r) => 'code' in r && r.code === 'INVALID_CODE').length, OTP_MAX_ATTEMPTS - 1);
    const late = await verifyOtpChallenge({ phoneNumber: PHONE, purpose: 'PASSWORD_RESET', code: right });
    assert.equal(late.success, false);
    assert.equal(memoryStore.otpCodes[0].attempts, OTP_MAX_ATTEMPTS);
  });
});
