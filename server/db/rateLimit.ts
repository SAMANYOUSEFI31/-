/**
 * Fixed-window counters for rate limits and the SMS budget (ADR-044).
 *
 * On serverless every instance has its own memory, so a counter that must hold for the whole
 * product (sign-in attempts, SMS cost) lives in Postgres: one atomic upsert per hit. Without a
 * database (dev, test) or when that query fails, the same window runs in this process's memory,
 * so a database hiccup weakens the limit but never removes it and never blocks sign-in.
 *
 * Keys are HMACs: neither a phone number nor an IP address is stored.
 */
import crypto from 'crypto';
import { prisma, isPrismaAvailable } from './base.js';
import { getJwtSecret } from '../config/security.js';

export interface RateLimitHit {
  /** Hits in the current window, this one included. */
  count: number;
  /** Epoch ms when the window ends. */
  resetTime: number;
}

const memoryBuckets = new Map<string, RateLimitHit>();

const sweepInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of memoryBuckets.entries()) {
    if (now > entry.resetTime) memoryBuckets.delete(key);
  }
}, 60_000);
if (typeof sweepInterval === 'object' && sweepInterval && 'unref' in sweepInterval) sweepInterval.unref();

/** Test/ops helper: wipe the in-memory buckets. */
export function clearMemoryBuckets(): void {
  memoryBuckets.clear();
}

export function memoryBucketCount(): number {
  return memoryBuckets.size;
}

export function hitMemoryBucket(key: string, windowMs: number, now: number = Date.now()): RateLimitHit {
  const record = memoryBuckets.get(key);
  if (!record || now > record.resetTime) {
    const fresh = { count: 1, resetTime: now + windowMs };
    memoryBuckets.set(key, fresh);
    return { ...fresh };
  }
  record.count += 1;
  return { ...record };
}

/** True when hits are counted in Postgres (shared by every instance). */
export function hasSharedBuckets(): boolean {
  return Boolean(isPrismaAvailable && prisma);
}

function storedKey(key: string): string {
  return crypto.createHmac('sha256', getJwtSecret()).update(`rate-limit:${key}`).digest('hex');
}

/** Expired rows are swept by a small share of the hits, so no scheduler is needed. */
const SWEEP_SHARE = 0.01;

/** Housekeeping only: a failed sweep must not discard the hit that was just counted. */
export async function sweepExpiredBuckets(now: number = Date.now()): Promise<void> {
  if (!prisma || !hasSharedBuckets()) return;
  try {
    await prisma.rateLimitBucket.deleteMany({ where: { resetAt: { lt: new Date(now) } } });
  } catch (error) {
    console.warn(
      JSON.stringify({ event: 'rate_limit_sweep_failed', errorName: (error as Error)?.name || 'Error', timestamp: new Date(now).toISOString() })
    );
  }
}

let lastFallbackLogAt = 0;
function logFallback(error: unknown): void {
  const now = Date.now();
  if (now - lastFallbackLogAt < 60_000) return;
  lastFallbackLogAt = now;
  console.warn(
    JSON.stringify({ event: 'rate_limit_store_fallback', errorName: (error as Error)?.name || 'Error', timestamp: new Date(now).toISOString() })
  );
}

/** Count one hit and return the window's state. */
export async function hitBucket(key: string, windowMs: number, now: number = Date.now()): Promise<RateLimitHit> {
  if (!prisma || !hasSharedBuckets()) return hitMemoryBucket(key, windowMs, now);
  try {
    // UTC text, not a Date parameter: "resetAt" has no zone, so a session time zone may not shift it.
    const nowUtc = new Date(now).toISOString().slice(0, 23);
    const resetUtc = new Date(now + windowMs).toISOString().slice(0, 23);
    const rows: Array<{ count: number; resetAt: Date }> = await prisma.$queryRaw`
      INSERT INTO "RateLimitBucket" ("key", "count", "resetAt")
      VALUES (${storedKey(key)}, 1, ${resetUtc}::timestamp)
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimitBucket"."resetAt" < ${nowUtc}::timestamp THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" < ${nowUtc}::timestamp THEN EXCLUDED."resetAt" ELSE "RateLimitBucket"."resetAt" END
      RETURNING "count", "resetAt"`;
    if (Math.random() < SWEEP_SHARE) await sweepExpiredBuckets(now);
    return { count: Number(rows[0].count), resetTime: new Date(rows[0].resetAt).getTime() };
  } catch (error) {
    logFallback(error);
    return hitMemoryBucket(key, windowMs, now);
  }
}

/** Give one hit back (the counted thing did not happen, e.g. the SMS was never sent). */
export async function releaseBucketHit(key: string): Promise<void> {
  if (prisma && hasSharedBuckets()) {
    try {
      await prisma.rateLimitBucket.updateMany({
        where: { key: storedKey(key), count: { gt: 0 } },
        data: { count: { decrement: 1 } },
      });
      return;
    } catch (error) {
      logFallback(error);
    }
  }
  const record = memoryBuckets.get(key);
  if (record && record.count > 0) record.count -= 1;
}
