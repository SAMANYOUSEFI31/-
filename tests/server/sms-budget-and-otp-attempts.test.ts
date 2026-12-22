/**
 * ADR-043: what an SMS costs is capped (per phone and for the whole product), and a code can never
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
