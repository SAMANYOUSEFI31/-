import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  DBSubscription,
  DBSubscriptionStatus,
  DBUser,
  newEntityId,
} from './base.js';
import { mapPrismaUser, toPrismaPassDates } from './users.js';
import { paymentStep } from '../payment/transitions.js';
import { holdsPass, utcParam } from './sqlFragments.js';
import { getPlanById } from '../config/plans.js';
import { applyPassPurchase, effectivePassEndMs } from '../../shared/offer/entitlement.js';

// -------------------------------------------------------------
// Helper Mappers
// -------------------------------------------------------------
export function mapPrismaSubscription(item: any): DBSubscription {
  return {
    id: item.id,
    userId: item.userId ?? null,
    planId: item.planId,
    amount: item.amount,
    authority: item.authority,
    refId: item.refId ?? null,
    cardPan: item.cardPan ?? null,
    status: (item.status ? String(item.status).toUpperCase() : 'PENDING') as DBSubscriptionStatus,
    description: item.description ?? null,
    expiresAt: item.expiresAt instanceof Date ? item.expiresAt.toISOString() : (item.expiresAt ?? null),
    anonymizedAt: item.anonymizedAt instanceof Date ? item.anonymizedAt.toISOString() : (item.anonymizedAt ?? null),
    createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : (item.createdAt ?? new Date().toISOString()),
    updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : (item.updatedAt ?? new Date().toISOString())
  };
}

export { mapPrismaUser };

// -------------------------------------------------------------
// Subscriptions & Payment Transactions (Phase 5A Core Authority)
// -------------------------------------------------------------

/**
 * Creates a new PENDING subscription record.
 * When Prisma is active, Prisma is the sole financial authority: failures propagate
 * and never silently fallback to memoryStore.
 */
export async function createSubscriptionRecord(data: {
  userId: string;
  planId: string;
  amount: number;
  authority: string;
  description?: string;
}): Promise<DBSubscription> {
  const now = new Date().toISOString();
  const newSub: DBSubscription = {
    id: newEntityId('sub'),
    userId: data.userId,
    planId: data.planId,
    amount: data.amount,
    authority: data.authority,
    refId: null,
    cardPan: null,
    status: 'PENDING',
    description: data.description || 'گذرنامهٔ فصل',
    expiresAt: null,
    createdAt: now,
    updatedAt: now
  };

  if (isPrismaAvailable && prisma) {
    // Work Package 2: Prisma is the sole financial authority. Errors must propagate.
    const created = await prisma.subscription.create({
      data: {
        id: newSub.id,
        userId: newSub.userId,
        planId: newSub.planId,
        amount: newSub.amount,
        authority: newSub.authority,
        refId: newSub.refId,
        cardPan: newSub.cardPan,
        status: newSub.status,
        description: newSub.description,
        expiresAt: newSub.expiresAt ? new Date(newSub.expiresAt) : null
      }
    });
    return mapPrismaSubscription(created);
  }

  // Local fallback mode only
  memoryStore.subscriptions.push(newSub);
  return newSub;
}

/**
 * Completes a subscription and atomically grants the Cycle Pass for the target user.
 * Phase 5A Work Package 4 & 5:
 * - Prisma path: completed in a single ACID transaction via prisma.$transaction.
 * - Idempotent: repeated verify returns confirmed result without re-extending the pass or duplicate side effects.
 * - Concurrency safe: only winning conditional transition applies side effects.
 * - Local fallback: atomic all-or-nothing rollback on any failure.
 */
export async function completeSubscription(
  authority: string,
  refId: string,
  cardPan?: string | null,
  options?: { expectedUserId?: string }
): Promise<(DBSubscription & { user?: DBUser }) | null> {
  if (isPrismaAvailable && prisma) {
    // Work Package 2 & 4: Atomic completion in single database transaction
    return await prisma.$transaction(async (tx) => {
      const match = await tx.subscription.findUnique({
        where: { authority }
      });

      if (!match) {
        return null;
      }

      if (options?.expectedUserId && match.userId !== options.expectedUserId) {
        const err: any = new Error('شما دسترسی به تایید یا مشاهده تراکنش کاربر دیگری را ندارید.');
        err.code = 'FORBIDDEN';
        throw err;
      }

      // userId is null once the account is deleted (the financial row stays): no user to load.
      const withOwner = async (sub: typeof match) => {
        const owner = sub.userId ? await tx.user.findUnique({ where: { id: sub.userId } }) : null;
        return { ...mapPrismaSubscription(sub), user: owner ? mapPrismaUser(owner) : undefined };
      };

      const step = paymentStep(match.status, 'SUCCESS');
      // Idempotent: a settled purchase returns the authoritative record, never a second extension.
      if (step === 'noop') return withOwner(match);
      if (step === 'refused') return null;
      // Nobody is left to receive the pass: leave the row pending instead of marking it paid.
      if (!match.userId) return null;

      // Atomic conditional update: only transition if still PENDING
      const updateResult = await tx.subscription.updateMany({
        where: { authority, status: 'PENDING' },
        data: {
          status: 'SUCCESS',
          refId,
          cardPan: cardPan ?? null,
          updatedAt: new Date()
        }
      });

      if (updateResult.count === 0) {
        // Concurrency loser: re-check and return authoritative result if winner finished
        const recheck = await tx.subscription.findUnique({ where: { authority } });
        return recheck && paymentStep(recheck.status, 'SUCCESS') === 'noop' ? withOwner(recheck) : null;
      }

      // Authoritative pass extension (ADR-040): the plan's days, added exactly once.
      const plan = getPlanById(match.planId);
      if (!plan || !plan.durationDays) {
        throw Object.assign(new Error(`Unknown plan on a pending transaction: ${match.planId}`), { code: 'INVALID_PLAN' });
      }
      const targetUser = await tx.user.findUnique({ where: { id: match.userId } });
      const now = new Date();
      const mappedUser = targetUser ? mapPrismaUser(targetUser) : null;
      const pass = applyPassPurchase(mappedUser ?? {}, plan.id, plan.durationDays, now);
      const calculatedExpiresAt = new Date(effectivePassEndMs(pass, now.getTime()) ?? now.getTime());

      // Persist calculated expiration on subscription
      const updatedSub = await tx.subscription.update({
        where: { authority },
        data: {
          expiresAt: calculatedExpiresAt
        }
      });

      // Atomically apply the pass
      const updatedUser = await tx.user.update({
        where: { id: match.userId },
        data: toPrismaPassDates({ ...pass, paymentRefId: refId })
      });

      return {
        ...mapPrismaSubscription(updatedSub),
        user: mapPrismaUser(updatedUser)
      };
    });
  }

  // Local fallback mode (atomic all-or-nothing with snapshot rollback)
  const idx = memoryStore.subscriptions.findIndex(s => s.authority === authority);
  if (idx === -1) {
    return null;
  }

  const existing = memoryStore.subscriptions[idx];
  if (options?.expectedUserId && existing.userId !== options.expectedUserId) {
    const err: any = new Error('شما دسترسی به تایید یا مشاهده تراکنش کاربر دیگری را ندارید.');
    err.code = 'FORBIDDEN';
    throw err;
  }

  const step = paymentStep(existing.status, 'SUCCESS');

  if (step === 'noop') {
    const u = memoryStore.users.find(u => u.id === existing.userId);
    return {
      ...existing,
      status: 'SUCCESS',
      user: u ? { ...u } : undefined
    };
  }

  if (step === 'refused') {
    return null;
  }

  const userIdx = memoryStore.users.findIndex(u => u.id === existing.userId);
  if (userIdx === -1) {
    return null;
  }

  const targetUser = memoryStore.users[userIdx];
  const plan = getPlanById(existing.planId);
  if (!plan || !plan.durationDays) {
    throw Object.assign(new Error(`Unknown plan on a pending transaction: ${existing.planId}`), { code: 'INVALID_PLAN' });
  }
  const now = new Date();
  const entitled = { ...applyPassPurchase(targetUser, plan.id, plan.durationDays, now), paymentRefId: refId };
  const calculatedExpiresAt = new Date(effectivePassEndMs(entitled, now.getTime()) ?? now.getTime()).toISOString();
  const nowStr = now.toISOString();

  // Snapshot for atomic rollback
  const subSnapshot = { ...memoryStore.subscriptions[idx] };
  const userSnapshot = { ...memoryStore.users[userIdx] };

  try {
    memoryStore.subscriptions[idx] = {
      ...existing,
      status: 'SUCCESS',
      refId,
      cardPan: cardPan ?? null,
      expiresAt: calculatedExpiresAt,
      updatedAt: nowStr
    };

    memoryStore.users[userIdx] = {
      ...targetUser,
      ...entitled,
      updatedAt: nowStr
    };


    return {
      ...memoryStore.subscriptions[idx],
      user: memoryStore.users[userIdx]
    };
  } catch (error) {
    // Rollback snapshot on failure
    memoryStore.subscriptions[idx] = subSnapshot;
    memoryStore.users[userIdx] = userSnapshot;
    throw error;
  }
}

/**
 * Marks a subscription as FAILED.
 * Terminal idempotency: never downgrades a SUCCESS transaction to FAILED.
 * When Prisma is active, Prisma is the sole authority: failures propagate.
 */
export async function markSubscriptionFailed(
  authority: string,
  reason?: string
): Promise<DBSubscription | null> {
  if (isPrismaAvailable && prisma) {
    const match = await prisma.subscription.findUnique({
      where: { authority }
    });
    if (!match) {
      return null;
    }

    // Settled either way: a duplicate FAILED is a no-op and SUCCESS is never downgraded.
    if (paymentStep(match.status, 'FAILED') !== 'apply') return mapPrismaSubscription(match);

    // Conditional write, like activateSubscription: a SUCCESS that lands between the read above
    // and this write must never be downgraded to FAILED (terminal states, transitions.ts).
    const result = await prisma.subscription.updateMany({
      where: { authority, status: 'PENDING' },
      data: {
        status: 'FAILED',
        description: reason ? `[ناموفق] ${reason}` : match.description,
        updatedAt: new Date()
      }
    });
    const authoritative = await prisma.subscription.findUnique({ where: { authority } });
    void result; // count 0 = another request already settled it; the re-read is the truth either way
    return authoritative ? mapPrismaSubscription(authoritative) : null;
  }

  // Local fallback mode
  const idx = memoryStore.subscriptions.findIndex(s => s.authority === authority);
  if (idx === -1) {
    return null;
  }
  const existing = memoryStore.subscriptions[idx];
  if (paymentStep(existing.status, 'FAILED') !== 'apply') return existing;

  memoryStore.subscriptions[idx] = {
    ...existing,
    status: 'FAILED',
    description: reason ? `[ناموفق] ${reason}` : existing.description,
    updatedAt: new Date().toISOString()
  };
  return memoryStore.subscriptions[idx];
}

/**
 * Finds a subscription by authority.
 * When Prisma is active, returns from Prisma or null if not found.
 * Never falls through to memoryStore.
 */
export async function findSubscriptionByAuthority(authority: string): Promise<DBSubscription | null> {
  if (isPrismaAvailable && prisma) {
    const match = await prisma.subscription.findUnique({
      where: { authority }
    });
    return match ? mapPrismaSubscription(match) : null;
  }

  const found = memoryStore.subscriptions.find(s => s.authority === authority);
  return found || null;
}

/** Open purchases of existing accounts started in [from, to), oldest first (payment sweep). */
export async function listPendingSubscriptions(from: Date, to: Date, limit: number): Promise<DBSubscription[]> {
  if (isPrismaAvailable && prisma) {
    const rows = await prisma.subscription.findMany({
      where: { status: 'PENDING', userId: { not: null }, createdAt: { gte: from, lt: to } },
      orderBy: { createdAt: 'asc' },
      take: limit
    });
    return rows.map(mapPrismaSubscription);
  }
  return memoryStore.subscriptions
    .filter(s => {
      const at = Date.parse(s.createdAt);
      return s.status === 'PENDING' && Boolean(s.userId) && at >= from.getTime() && at < to.getTime();
    })
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .slice(0, limit);
}

/**
 * Gets subscriptions belonging to a user.
 * When Prisma is active, queries Prisma directly. Failures propagate.
 */
export async function getUserSubscriptions(userId: string): Promise<DBSubscription[]> {
  if (isPrismaAvailable && prisma) {
    const subs = await prisma.subscription.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
    return subs.map(mapPrismaSubscription);
  }

  return memoryStore.subscriptions
    .filter(s => s.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Admin: Overview statistics.
 * Uses authoritative database counts and revenue calculations.
 */
export async function adminGetOverviewStats(): Promise<{
  totalUsers: number;
  passHolders: number;
  activeToday: number;
  totalRevenueToman: number;
  totalLogs: number;
  activeCycles: number;
}> {
  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  if (isPrismaAvailable && prisma) {
    const [totalUsers, [{ passHolders }], activeToday, revenueAgg, totalLogs, activeCycles] = await Promise.all([
      prisma.user.count(),
      prisma.$queryRawUnsafe<[{ passHolders: number }]>(
        `select count(*)::int as "passHolders" from "User" u where ${holdsPass('u', utcParam(1))}`,
        new Date().toISOString()
      ),
      // One row per user and day (@@unique([userId, date])), so rows = users.
      prisma.dailyLog.count({ where: { date: todayIso } }),
      prisma.subscription.aggregate({ where: { status: 'SUCCESS' }, _sum: { amount: true } }),
      prisma.dailyLog.count(),
      prisma.cycle.count({
        where: { startDate: { lte: todayIso }, endDate: { gte: todayIso }, endedEarlyAt: null }
      })
    ]);

    return {
      totalUsers,
      passHolders,
      activeToday,
      totalRevenueToman: revenueAgg._sum.amount || 0,
      totalLogs,
      activeCycles
    };
  }

  const users = memoryStore.users;
  const passHolders = users.filter(u => (effectivePassEndMs(u) ?? 0) > Date.now()).length;
  const logsToday = memoryStore.dailyLogs.filter(l => l.date === todayIso);
  // todayIso is already Asia/Tehran civil date
  const activeUserIds = new Set(logsToday.map(l => l.userId));
  const completedSubs = memoryStore.subscriptions.filter(
    s => (s.status ? String(s.status).toUpperCase() : '') === 'SUCCESS'
  );
  const totalRevenueToman = completedSubs.reduce((acc, curr) => acc + (curr.amount || 0), 0);

  return {
    totalUsers: users.length,
    passHolders,
    activeToday: activeUserIds.size,
    totalRevenueToman,
    totalLogs: memoryStore.dailyLogs.length,
    activeCycles: memoryStore.cycles.filter(
      c => c.startDate <= todayIso && todayIso <= c.endDate && !c.endedEarlyAt
    ).length
  };
}
