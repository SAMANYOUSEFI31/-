/**
 * SMS cost cap (ADR-044). Every OTP message costs money, and an attacker who can make the server
 * send them («SMS pumping») would spend it. Two daily windows, counted in the shared store:
 * one per phone number, one for the whole product. A refused or failed send costs nothing: each
 * counter holds messages reserved, never attempts, so raising the cap mid-day works at once.
 */
import { hitBucket, releaseBucketHit } from '../db/rateLimit.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export const SMS_PER_PHONE_DAILY_MAX = 10;
export const SMS_DAILY_MAX_DEFAULT = 500;

/** Whole-product cap; `SMS_DAILY_MAX` overrides it (0 stops every SMS). */
export function smsDailyMax(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.SMS_DAILY_MAX?.trim();
  if (!raw) return SMS_DAILY_MAX_DEFAULT;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : SMS_DAILY_MAX_DEFAULT;
}

export type SmsReservation =
  | { allowed: true; release: () => Promise<void> }
  | { allowed: false; scope: 'phone' | 'product'; retryAfterSeconds: number };

const PRODUCT_KEY = 'sms-day:product';
/** One log line per window, however many requests are refused and by whichever instance. */
const CAP_ALERT_KEY = 'sms-day:product-cap-alert';

/** Reserve one message before it is sent; `release()` it when the send fails. */
export async function reserveSms(phoneNumber: string, now: number = Date.now()): Promise<SmsReservation> {
  const phoneKey = `sms-day:phone:${phoneNumber}`;
  const retryAfter = (resetTime: number) => Math.max(1, Math.ceil((resetTime - now) / 1000));

  const phone = await hitBucket(phoneKey, DAY_MS, now);
  if (phone.count > SMS_PER_PHONE_DAILY_MAX) {
    await releaseBucketHit(phoneKey);
    return { allowed: false, scope: 'phone', retryAfterSeconds: retryAfter(phone.resetTime) };
  }

  const product = await hitBucket(PRODUCT_KEY, DAY_MS, now);
  const max = smsDailyMax();
  if (product.count > max) {
    await releaseBucketHit(phoneKey);
    await releaseBucketHit(PRODUCT_KEY);
    // Someone has to look: either real growth (raise SMS_DAILY_MAX) or an attack.
    const alert = await hitBucket(CAP_ALERT_KEY, Math.max(1, product.resetTime - now), now);
    if (alert.count === 1) {
      console.error(JSON.stringify({ event: 'sms_daily_cap_reached', max, timestamp: new Date(now).toISOString() }));
    }
    return { allowed: false, scope: 'product', retryAfterSeconds: retryAfter(product.resetTime) };
  }

  return {
    allowed: true,
    release: async () => {
      await releaseBucketHit(phoneKey);
      await releaseBucketHit(PRODUCT_KEY);
    },
  };
}
