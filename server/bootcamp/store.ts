import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  DBBootcampProgress,
} from '../db/base.js';
import { findUserById } from '../db/index.js';
import { requiresDurableDatabase } from '../security.js';
import {
  resolveBootcampEntitlement,
  BOOTCAMP_MONTHLY_PLAN_ID,
} from '../../src/features/bootcamp/entitlement.js';
import { getBootcampProgram } from '../../src/features/bootcamp/content/guide21.js';
import { calculateRenewalExpiration } from '../payment/renewal.js';
import { isBootcampPlan } from '../../src/config/plans.js';

export function mapPrismaBootcampProgress(row: any): DBBootcampProgress {
  return {
    id: row.id,
    userId: row.userId,
    programId: row.programId,
    dayIndex: row.dayIndex,
    completed: Boolean(row.completed),
    completedAt: row.completedAt instanceof Date ? row.completedAt.toISOString() : row.completedAt ?? null,
    note: row.note ?? null,
    revision: row.revision ?? 1,
    lastClientOperationId: row.lastClientOperationId ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export async function getBootcampEntitlementForUser(userId: string) {
  const user = await findUserById(userId);
  if (!user) return null;
  return {
    user,
    entitlement: resolveBootcampEntitlement({
      isVip: user.isVip,
      vipExpiresAt: user.vipExpiresAt,
      bootcampExpiresAt: user.bootcampExpiresAt,
    }),
    program: getBootcampProgram(),
  };
}

function assertBootcampPersistence(operationName: string): void {
  if (requiresDurableDatabase() && (!isPrismaAvailable || !prisma)) {
    const err: any = new Error(
      `Database persistence unavailable in a deployed environment (${operationName}). Authoritative PostgreSQL datasource required.`
    );
    err.code = 'SERVICE_UNAVAILABLE';
    err.statusCode = 503;
    throw err;
  }
}

export async function listBootcampProgress(userId: string, programId: string): Promise<DBBootcampProgress[]> {
  assertBootcampPersistence('listBootcampProgress');
  if (isPrismaAvailable && prisma) {
    const rows = await prisma.bootcampProgress.findMany({
      where: { userId, programId },
      orderBy: { dayIndex: 'asc' },
    });
    return rows.map(mapPrismaBootcampProgress);
  }
  if (!Array.isArray(memoryStore.bootcampProgress)) memoryStore.bootcampProgress = [];
  return memoryStore.bootcampProgress
    .filter((row) => row.userId === userId && row.programId === programId)
    .sort((a, b) => a.dayIndex - b.dayIndex)
    .map((row) => ({ ...row }));
}

export async function upsertBootcampProgress(input: {
  userId: string;
  programId: string;
  dayIndex: number;
  completed: boolean;
  note?: string | null;
  revision?: number;
  lastClientOperationId?: string | null;
}): Promise<DBBootcampProgress> {
  assertBootcampPersistence('upsertBootcampProgress');
  const now = new Date();
  const nowIso = now.toISOString();

  if (isPrismaAvailable && prisma) {
    const row = await prisma.bootcampProgress.upsert({
      where: {
        userId_programId_dayIndex: {
          userId: input.userId,
          programId: input.programId,
          dayIndex: input.dayIndex,
        },
      },
      create: {
        userId: input.userId,
        programId: input.programId,
        dayIndex: input.dayIndex,
        completed: input.completed,
        completedAt: input.completed ? now : null,
        note: input.note ?? null,
        revision: input.revision ?? 1,
        lastClientOperationId: input.lastClientOperationId ?? null,
      },
      update: {
        completed: input.completed,
        completedAt: input.completed ? now : null,
        note: input.note ?? null,
        revision: { increment: 1 },
        lastClientOperationId: input.lastClientOperationId ?? null,
      },
    });
    return mapPrismaBootcampProgress(row);
  }

  if (!Array.isArray(memoryStore.bootcampProgress)) memoryStore.bootcampProgress = [];
  const idx = memoryStore.bootcampProgress.findIndex(
    (row) =>
      row.userId === input.userId &&
      row.programId === input.programId &&
      row.dayIndex === input.dayIndex
  );

  if (idx >= 0) {
    const prev = memoryStore.bootcampProgress[idx];
    memoryStore.bootcampProgress[idx] = {
      ...prev,
      completed: input.completed,
      completedAt: input.completed ? nowIso : null,
      note: input.note ?? null,
      revision: (prev.revision || 1) + 1,
      lastClientOperationId: input.lastClientOperationId ?? null,
      updatedAt: nowIso,
    };
    return { ...memoryStore.bootcampProgress[idx] };
  }

  const created: DBBootcampProgress = {
    id: `bcprog-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    userId: input.userId,
    programId: input.programId,
    dayIndex: input.dayIndex,
    completed: input.completed,
    completedAt: input.completed ? nowIso : null,
    note: input.note ?? null,
    revision: input.revision ?? 1,
    lastClientOperationId: input.lastClientOperationId ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  memoryStore.bootcampProgress.push(created);
  return { ...created };
}

/**
 * Extend bootcamp and/or VIP expiry after a successful payment.
 * Bootcamp-only plans do not force isVip; VIP plans also extend bootcamp (union).
 */
export function applyPlanEntitlementsToUser(
  user: {
    isVip: boolean;
    tier: string;
    vipSince?: string | null;
    vipExpiresAt?: string | null;
    bootcampExpiresAt?: string | null;
    paymentRefId?: string | null;
  },
  planId: string,
  durationDays: number,
  tier: string,
  refId: string,
  now: Date = new Date()
) {
  const nowIso = now.toISOString();
  const next = { ...user };

  if (isBootcampPlan(planId) || planId === BOOTCAMP_MONTHLY_PLAN_ID) {
    const bootExpires = calculateRenewalExpiration(user.bootcampExpiresAt, durationDays, now);
    next.bootcampExpiresAt = bootExpires.toISOString();
    if (next.tier === 'free') next.tier = 'bootcamp';
    next.paymentRefId = refId;
    return next;
  }

  // VIP (and any other non-bootcamp paid plan): elevate VIP and union-unlock Bootcamp
  const vipExpires = calculateRenewalExpiration(user.vipExpiresAt, durationDays, now);
  next.isVip = true;
  next.tier = tier || 'vip_samurai';
  next.vipSince = user.vipSince || nowIso;
  next.vipExpiresAt = vipExpires.toISOString();
  next.bootcampExpiresAt = calculateRenewalExpiration(user.bootcampExpiresAt ?? user.vipExpiresAt, durationDays, now).toISOString();
  next.paymentRefId = refId;
  return next;
}

export { BOOTCAMP_MONTHLY_PLAN_ID };
