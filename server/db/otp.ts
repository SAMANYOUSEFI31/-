import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  DBOtpCode
} from './base.js';

function mapPrismaOtpCode(record: any): DBOtpCode {
  if (!record) return record;
  return {
    id: record.id,
    identifier: record.identifier,
    purpose: record.purpose || 'PHONE_REGISTRATION',
    codeHash: record.codeHash || '',
    expiresAt: record.expiresAt instanceof Date ? record.expiresAt.toISOString() : record.expiresAt,
    verified: Boolean(record.verified),
    attempts: record.attempts ?? 0,
    maxAttempts: record.maxAttempts ?? 5,
    lastSentAt: record.lastSentAt instanceof Date ? record.lastSentAt.toISOString() : (record.lastSentAt || record.createdAt),
    consumedAt: record.consumedAt instanceof Date ? record.consumedAt.toISOString() : (record.consumedAt || null),
    userId: record.userId || null,
    createdAt: record.createdAt instanceof Date ? record.createdAt.toISOString() : record.createdAt,
    updatedAt: record.updatedAt instanceof Date ? record.updatedAt.toISOString() : (record.updatedAt || record.createdAt)
  };
}

/**
 * Finds active (unverified and unconsumed) OTP challenge
 */
export async function findActiveOtpChallenge(
  phoneNumber: string,
  purpose?: string
): Promise<DBOtpCode | null> {
  if (isPrismaAvailable && prisma) {
    const record = await prisma.otpCode.findFirst({
      where: {
        identifier: phoneNumber,
        ...(purpose ? { purpose } : {}),
        verified: false,
        consumedAt: null
      },
      orderBy: { createdAt: 'desc' }
    });
    return record ? mapPrismaOtpCode(record) : null;
  }

  const found = memoryStore.otpCodes
    .filter(
      o =>
        o.identifier === phoneNumber &&
        (!purpose || o.purpose === purpose) &&
        !o.verified &&
        !o.consumedAt
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

  return found || null;
}

/**
 * Finds most recent OTP challenge for cooldown checks
 */
export async function findLatestOtpChallenge(
  phoneNumber: string,
  purpose: string
): Promise<DBOtpCode | null> {
  if (isPrismaAvailable && prisma) {
    const record = await prisma.otpCode.findFirst({
      where: {
        identifier: phoneNumber,
        purpose,
        verified: false,
        consumedAt: null
      },
      orderBy: { createdAt: 'desc' }
    });
    return record ? mapPrismaOtpCode(record) : null;
  }

  const found = memoryStore.otpCodes
    .filter(
      o =>
        o.identifier === phoneNumber &&
        o.purpose === purpose &&
        !o.verified &&
        !o.consumedAt
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

  return found || null;
}

/** A code lives for minutes; the row (it holds a phone number) is dropped after a day. */
export const OTP_RECORD_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Creates persistent OTP record (supersedes previous unverified challenges for same phone + purpose)
 */
export async function createOtpRecord(data: DBOtpCode): Promise<DBOtpCode> {
  const staleBefore = new Date(Date.now() - OTP_RECORD_TTL_MS);
  if (isPrismaAvailable && prisma) {
    await prisma.otpCode.deleteMany({ where: { expiresAt: { lt: staleBefore } } });
    // Invalidate existing unverified challenges in Prisma
    await prisma.otpCode.updateMany({
      where: {
        identifier: data.identifier,
        purpose: data.purpose,
        verified: false
      },
      data: {
        verified: true,
        consumedAt: new Date()
      }
    });

    const created = await prisma.otpCode.create({
      data: {
        id: data.id,
        identifier: data.identifier,
        purpose: data.purpose,
        codeHash: data.codeHash,
        expiresAt: new Date(data.expiresAt),
        verified: false,
        attempts: data.attempts,
        maxAttempts: data.maxAttempts,
        lastSentAt: new Date(data.lastSentAt),
        userId: data.userId || null
      }
    });

    // No memory mirror: on serverless a per-instance copy could outlive a challenge that
    // another instance already consumed, and then accept the same code again.
    return mapPrismaOtpCode(created);
  }

  // Fallback local memory & file store
  memoryStore.otpCodes = memoryStore.otpCodes.filter(
    o =>
      new Date(o.expiresAt) >= staleBefore &&
      !(o.identifier === data.identifier && o.purpose === data.purpose && !o.verified)
  );
  memoryStore.otpCodes.push(data);
  return data;
}

/**
 * Uses up one attempt if any is left, in one atomic update. Returns how many are used now, or null
 * when the challenge has none left (or is gone).
 */
export async function takeOtpAttempt(id: string, maxAttempts: number): Promise<number | null> {
  if (isPrismaAvailable && prisma) {
    const taken = await prisma.otpCode.updateMany({
      where: { id, attempts: { lt: maxAttempts }, verified: false, consumedAt: null },
      data: { attempts: { increment: 1 }, updatedAt: new Date() }
    });
    if (taken.count === 0) return null;
    // Only for «n attempts left»; the limit itself was decided by the update above.
    const row = await prisma.otpCode.findFirst({ where: { id }, select: { attempts: true } });
    return Number(row?.attempts) || maxAttempts;
  }
  const local = memoryStore.otpCodes.find((o) => o.id === id);
  const used = local?.attempts ?? 0;
  if (!local || used >= maxAttempts) return null;
  local.attempts = used + 1;
  local.updatedAt = new Date().toISOString();
  return local.attempts;
}

/**
 * Updates OTP challenge attempts or consumed status
 */
export async function updateOtpRecord(
  id: string,
  updates: Partial<DBOtpCode>
): Promise<DBOtpCode | null> {
  const now = new Date();
  if (isPrismaAvailable && prisma) {
    const prismaPayload: any = {};
    if (updates.attempts !== undefined) prismaPayload.attempts = updates.attempts;
    if (updates.verified !== undefined) prismaPayload.verified = updates.verified;
    if (updates.consumedAt !== undefined) {
      prismaPayload.consumedAt = updates.consumedAt ? new Date(updates.consumedAt) : null;
    }
    prismaPayload.updatedAt = now;

    const updated = await prisma.otpCode.update({
      where: { id },
      data: prismaPayload
    });

    return mapPrismaOtpCode(updated);
  }

  const local = memoryStore.otpCodes.find(o => o.id === id);
  if (local) {
    Object.assign(local, updates, { updatedAt: now.toISOString() });
    return local;
  }
  return null;
}

/**
 * Deletes or invalidates OTP record (used on failed SMS dispatch to prevent stale cooldown/challenge)
 */
export async function removeOtpRecord(id: string): Promise<void> {
  if (isPrismaAvailable && prisma) {
    await prisma.otpCode.deleteMany({
      where: { id }
    });
    return;
  }

  memoryStore.otpCodes = memoryStore.otpCodes.filter(o => o.id !== id);
}
