import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  saveLocalStore,
  DBReview,
} from './base.js';
import { CollisionError, isPrismaUniqueConflict } from './errors.js';

interface ReviewRow {
  id: string;
  userId: string;
  scope: string;
  cycleId?: string | null;
  goalId?: string | null;
  periodStart: string;
  periodEnd: string;
  decision: string;
  note?: string | null;
  revision?: number | null;
  lastClientOperationId?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

function mapPrismaReview(row: ReviewRow): DBReview {
  return {
    id: row.id,
    userId: row.userId,
    scope: row.scope,
    cycleId: row.cycleId ?? null,
    goalId: row.goalId ?? null,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    decision: row.decision,
    note: row.note ?? null,
    revision: row.revision ?? 1,
    lastClientOperationId: row.lastClientOperationId ?? null,
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt:
      row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export interface CreateReviewInput {
  id?: string;
  clientOperationId?: string;
  scope: string;
  cycleId?: string | null;
  goalId?: string | null;
  periodStart: string;
  periodEnd: string;
  decision: string;
  note?: string | null;
}

export async function getUserReviews(userId: string): Promise<DBReview[]> {
  if (isPrismaAvailable && prisma) {
    const rows = await prisma.review.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(mapPrismaReview);
  }
  return memoryStore.reviews
    .filter((r) => r.userId === userId)
    .map((r) => ({ ...r, revision: r.revision ?? 1 }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getReviewById(
  userId: string,
  reviewId: string
): Promise<DBReview | null> {
  if (isPrismaAvailable && prisma) {
    const row = await prisma.review.findFirst({
      where: { id: reviewId, userId },
    });
    return row ? mapPrismaReview(row) : null;
  }
  const row = memoryStore.reviews.find((r) => r.id === reviewId && r.userId === userId);
  return row ? { ...row, revision: row.revision ?? 1 } : null;
}

export async function createReview(
  userId: string,
  data: CreateReviewInput
): Promise<DBReview> {
  const targetId =
    data.id ||
    (data.clientOperationId ? `rev_${userId}_${data.clientOperationId}` : undefined);

  if (targetId) {
    const existing = await getReviewById(userId, targetId);
    if (existing) return existing;

    if (isPrismaAvailable && prisma) {
      const global = await prisma.review.findUnique({ where: { id: targetId } });
      if (global && global.userId !== userId) {
        throw new CollisionError(
          'REVIEW_ID_COLLISION',
          'Review ID collision: ID already belongs to another user'
        );
      }
    } else {
      const global = memoryStore.reviews.find((r) => r.id === targetId);
      if (global && global.userId !== userId) {
        throw new CollisionError(
          'REVIEW_ID_COLLISION',
          'Review ID collision: ID already belongs to another user'
        );
      }
    }
  }

  const now = new Date().toISOString();
  const newReview: DBReview = {
    id: targetId || `review-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    userId,
    scope: data.scope,
    cycleId: data.cycleId ?? null,
    goalId: data.goalId ?? null,
    periodStart: data.periodStart,
    periodEnd: data.periodEnd,
    decision: data.decision,
    note: data.note?.trim() ? data.note.trim() : null,
    revision: 1,
    lastClientOperationId: data.clientOperationId ?? null,
    createdAt: now,
    updatedAt: now,
  };

  if (isPrismaAvailable && prisma) {
    try {
      const created = await prisma.review.create({
        data: {
          id: newReview.id,
          userId: newReview.userId,
          scope: newReview.scope,
          cycleId: newReview.cycleId,
          goalId: newReview.goalId,
          periodStart: newReview.periodStart,
          periodEnd: newReview.periodEnd,
          decision: newReview.decision,
          note: newReview.note,
          revision: 1,
          lastClientOperationId: newReview.lastClientOperationId,
        },
      });
      return mapPrismaReview(created);
    } catch (e: unknown) {
      if (isPrismaUniqueConflict(e) && targetId) {
        const authoritative = await prisma.review.findUnique({ where: { id: targetId } });
        if (authoritative && authoritative.userId === userId) {
          return mapPrismaReview(authoritative);
        }
      }
      console.warn('[Database] Prisma createReview failed, falling back to local store:', e);
    }
  }

  memoryStore.reviews.push(newReview);
  saveLocalStore();
  return { ...newReview };
}

export async function deleteReviewsForUser(userId: string): Promise<number> {
  if (isPrismaAvailable && prisma) {
    const result = await prisma.review.deleteMany({ where: { userId } });
    return result.count;
  }
  const before = memoryStore.reviews.length;
  memoryStore.reviews = memoryStore.reviews.filter((r) => r.userId !== userId);
  saveLocalStore();
  return before - memoryStore.reviews.length;
}
