/**
 * M2 / ADR-024: habit ↔ goal links (many-to-many) and read-only goal → home pillar links.
 *
 * - Every query is scoped by userId (two-account test + static guard in
 *   tests/server/m2-goal-links-api.test.ts).
 * - Unlink is a state (unlinkedAt/unlinkedOn), never a row delete; Undo = link again.
 * - State transitions come from the pure engine (nextLinkStateOnLink / nextLinkStateOnUnlink)
 *   so the client's optimistic state and the server agree (One Base).
 * - Nothing here touches DailyLog: pillar progress is only read on the client.
 * - Link ops are idempotent state changes, so they carry no expectedRevision precondition;
 *   the offline queue replays them in order.
 */
import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  saveLocalStore,
  DBGoalHabitLink,
  DBGoalPillarLink,
  DBLinkPeriod,
} from './base.js';
import { NotFoundError } from './errors.js';
import {
  nextLinkStateOnLink,
  nextLinkStateOnUnlink,
  type LinkStateFields,
} from '../../src/engine/goalsEngine.js';

function isoNow(): string {
  return new Date().toISOString();
}

function toIso(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function toPeriods(raw: unknown): DBLinkPeriod[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => p && typeof p.from === 'string' && typeof p.untilExclusive === 'string')
    .map((p) => ({ from: p.from, untilExclusive: p.untilExclusive }));
}

function ensureCollections() {
  if (!Array.isArray(memoryStore.goals)) memoryStore.goals = [];
  if (!Array.isArray(memoryStore.goalHabits)) memoryStore.goalHabits = [];
  if (!Array.isArray(memoryStore.goalHabitLinks)) memoryStore.goalHabitLinks = [];
  if (!Array.isArray(memoryStore.goalPillarLinks)) memoryStore.goalPillarLinks = [];
}

interface LinkRowBase {
  id: string;
  userId: string;
  goalId: string;
  countFrom: string;
  unlinkedAt?: Date | string | null;
  unlinkedOn?: string | null;
  pastPeriods?: unknown;
  revision?: number | null;
  lastClientOperationId?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

function mapBase(row: LinkRowBase) {
  return {
    id: row.id,
    userId: row.userId,
    goalId: row.goalId,
    countFrom: row.countFrom,
    unlinkedAt: toIso(row.unlinkedAt),
    unlinkedOn: row.unlinkedOn ?? null,
    pastPeriods: toPeriods(row.pastPeriods),
    revision: row.revision ?? 1,
    lastClientOperationId: row.lastClientOperationId ?? null,
    createdAt: toIso(row.createdAt)!,
    updatedAt: toIso(row.updatedAt)!,
  };
}

function mapHabitLink(row: LinkRowBase & { goalHabitId: string }): DBGoalHabitLink {
  return { ...mapBase(row), goalHabitId: row.goalHabitId };
}

function mapPillarLink(row: LinkRowBase & { pillarKey: string }): DBGoalPillarLink {
  return { ...mapBase(row), pillarKey: row.pillarKey };
}

async function assertOwnedGoal(userId: string, goalId: string): Promise<void> {
  if (isPrismaAvailable && prisma) {
    const row = await prisma.goal.findFirst({ where: { id: goalId, userId }, select: { id: true } });
    if (!row) throw new NotFoundError('Goal not found');
    return;
  }
  if (!memoryStore.goals.some((g) => g.id === goalId && g.userId === userId)) {
    throw new NotFoundError('Goal not found');
  }
}

async function assertOwnedHabit(userId: string, habitId: string): Promise<void> {
  if (isPrismaAvailable && prisma) {
    const row = await prisma.goalHabit.findFirst({ where: { id: habitId, userId }, select: { id: true } });
    if (!row) throw new NotFoundError('Goal habit not found');
    return;
  }
  if (!memoryStore.goalHabits.some((h) => h.id === habitId && h.userId === userId)) {
    throw new NotFoundError('Goal habit not found');
  }
}

function stateOf(link: LinkStateFields): LinkStateFields {
  return {
    countFrom: link.countFrom,
    unlinkedAt: link.unlinkedAt,
    unlinkedOn: link.unlinkedOn,
    pastPeriods: link.pastPeriods,
  };
}

// ---------------------------------------------------------------------------
// Habit links
// ---------------------------------------------------------------------------

export async function getUserGoalHabitLinks(userId: string): Promise<DBGoalHabitLink[]> {
  ensureCollections();
  if (isPrismaAvailable && prisma) {
    const rows = await prisma.goalHabitLink.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
    return rows.map(mapHabitLink);
  }
  return memoryStore.goalHabitLinks
    .filter((l) => l.userId === userId)
    .map((l) => ({ ...l, pastPeriods: toPeriods(l.pastPeriods) }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function findHabitLink(
  userId: string,
  goalId: string,
  goalHabitId: string
): Promise<DBGoalHabitLink | null> {
  if (isPrismaAvailable && prisma) {
    const row = await prisma.goalHabitLink.findFirst({ where: { userId, goalId, goalHabitId } });
    return row ? mapHabitLink(row) : null;
  }
  const row = memoryStore.goalHabitLinks.find(
    (l) => l.userId === userId && l.goalId === goalId && l.goalHabitId === goalHabitId
  );
  return row ? { ...row, pastPeriods: toPeriods(row.pastPeriods) } : null;
}

async function writeHabitLinkState(
  userId: string,
  existing: DBGoalHabitLink,
  next: LinkStateFields,
  clientOperationId?: string
): Promise<DBGoalHabitLink> {
  const updated: DBGoalHabitLink = {
    ...existing,
    ...next,
    revision: existing.revision + 1,
    lastClientOperationId: clientOperationId ?? existing.lastClientOperationId ?? null,
    updatedAt: isoNow(),
  };
  if (isPrismaAvailable && prisma) {
    const res = await prisma.goalHabitLink.updateMany({
      where: { id: existing.id, userId },
      data: {
        countFrom: updated.countFrom,
        unlinkedAt: updated.unlinkedAt ? new Date(updated.unlinkedAt) : null,
        unlinkedOn: updated.unlinkedOn,
        pastPeriods: updated.pastPeriods as unknown as object,
        revision: updated.revision,
        lastClientOperationId: updated.lastClientOperationId,
      },
    });
    if (res.count !== 1) throw new NotFoundError('Goal habit link not found');
    return updated;
  }
  const idx = memoryStore.goalHabitLinks.findIndex((l) => l.id === existing.id && l.userId === userId);
  if (idx < 0) throw new NotFoundError('Goal habit link not found');
  memoryStore.goalHabitLinks[idx] = updated;
  saveLocalStore();
  return { ...updated };
}

export interface LinkGoalHabitInput {
  id?: string;
  clientOperationId?: string;
  goalId: string;
  goalHabitId: string;
  countFrom: string;
}

/** Link (or re-link / Undo an unlink). Idempotent when already active. */
export async function linkGoalHabit(userId: string, data: LinkGoalHabitInput): Promise<DBGoalHabitLink> {
  ensureCollections();
  await assertOwnedGoal(userId, data.goalId);
  await assertOwnedHabit(userId, data.goalHabitId);

  const existing = await findHabitLink(userId, data.goalId, data.goalHabitId);
  const next = nextLinkStateOnLink(existing ? stateOf(existing) : null, data.countFrom);
  if (existing) {
    return next ? writeHabitLinkState(userId, existing, next, data.clientOperationId) : existing;
  }

  const now = isoNow();
  const row: DBGoalHabitLink = {
    id: data.id || `ghlink_${data.goalId}_${data.goalHabitId}`,
    userId,
    goalId: data.goalId,
    goalHabitId: data.goalHabitId,
    ...next!,
    revision: 1,
    lastClientOperationId: data.clientOperationId ?? null,
    createdAt: now,
    updatedAt: now,
  };
  if (isPrismaAvailable && prisma) {
    try {
      const created = await prisma.goalHabitLink.create({
        data: {
          id: row.id,
          userId,
          goalId: row.goalId,
          goalHabitId: row.goalHabitId,
          countFrom: row.countFrom,
          pastPeriods: [],
          lastClientOperationId: row.lastClientOperationId,
        },
      });
      return mapHabitLink(created);
    } catch (e: unknown) {
      // Concurrent create of the same (goalId, goalHabitId): the unique index won; read it.
      const raced = await findHabitLink(userId, data.goalId, data.goalHabitId);
      if (raced) return raced;
      throw e;
    }
  }
  memoryStore.goalHabitLinks.push(row);
  saveLocalStore();
  return { ...row };
}

export interface UnlinkGoalHabitInput {
  clientOperationId?: string;
  goalId: string;
  goalHabitId: string;
  unlinkedOn: string;
}

export async function unlinkGoalHabit(userId: string, data: UnlinkGoalHabitInput): Promise<DBGoalHabitLink> {
  ensureCollections();
  const existing = await findHabitLink(userId, data.goalId, data.goalHabitId);
  if (!existing) throw new NotFoundError('Goal habit link not found');
  const next = nextLinkStateOnUnlink(stateOf(existing), data.unlinkedOn, isoNow());
  return next ? writeHabitLinkState(userId, existing, next, data.clientOperationId) : existing;
}

// ---------------------------------------------------------------------------
// Pillar links (read-only link to a home pillar)
// ---------------------------------------------------------------------------

export async function getUserGoalPillarLinks(userId: string): Promise<DBGoalPillarLink[]> {
  ensureCollections();
  if (isPrismaAvailable && prisma) {
    const rows = await prisma.goalPillarLink.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
    return rows.map(mapPillarLink);
  }
  return memoryStore.goalPillarLinks
    .filter((l) => l.userId === userId)
    .map((l) => ({ ...l, pastPeriods: toPeriods(l.pastPeriods) }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function findPillarLink(userId: string, goalId: string, pillarKey: string): Promise<DBGoalPillarLink | null> {
  if (isPrismaAvailable && prisma) {
    const row = await prisma.goalPillarLink.findFirst({ where: { userId, goalId, pillarKey } });
    return row ? mapPillarLink(row) : null;
  }
  const row = memoryStore.goalPillarLinks.find(
    (l) => l.userId === userId && l.goalId === goalId && l.pillarKey === pillarKey
  );
  return row ? { ...row, pastPeriods: toPeriods(row.pastPeriods) } : null;
}

async function writePillarLinkState(
  userId: string,
  existing: DBGoalPillarLink,
  next: LinkStateFields,
  clientOperationId?: string
): Promise<DBGoalPillarLink> {
  const updated: DBGoalPillarLink = {
    ...existing,
    ...next,
    revision: existing.revision + 1,
    lastClientOperationId: clientOperationId ?? existing.lastClientOperationId ?? null,
    updatedAt: isoNow(),
  };
  if (isPrismaAvailable && prisma) {
    const res = await prisma.goalPillarLink.updateMany({
      where: { id: existing.id, userId },
      data: {
        countFrom: updated.countFrom,
        unlinkedAt: updated.unlinkedAt ? new Date(updated.unlinkedAt) : null,
        unlinkedOn: updated.unlinkedOn,
        pastPeriods: updated.pastPeriods as unknown as object,
        revision: updated.revision,
        lastClientOperationId: updated.lastClientOperationId,
      },
    });
    if (res.count !== 1) throw new NotFoundError('Goal pillar link not found');
    return updated;
  }
  const idx = memoryStore.goalPillarLinks.findIndex((l) => l.id === existing.id && l.userId === userId);
  if (idx < 0) throw new NotFoundError('Goal pillar link not found');
  memoryStore.goalPillarLinks[idx] = updated;
  saveLocalStore();
  return { ...updated };
}

export interface LinkGoalPillarInput {
  id?: string;
  clientOperationId?: string;
  goalId: string;
  pillarKey: string;
  countFrom: string;
}

export async function linkGoalPillar(userId: string, data: LinkGoalPillarInput): Promise<DBGoalPillarLink> {
  ensureCollections();
  await assertOwnedGoal(userId, data.goalId);
  const existing = await findPillarLink(userId, data.goalId, data.pillarKey);
  const next = nextLinkStateOnLink(existing ? stateOf(existing) : null, data.countFrom);
  if (existing) {
    return next ? writePillarLinkState(userId, existing, next, data.clientOperationId) : existing;
  }
  const now = isoNow();
  const row: DBGoalPillarLink = {
    id: data.id || `gplink_${data.goalId}_${data.pillarKey}`,
    userId,
    goalId: data.goalId,
    pillarKey: data.pillarKey,
    ...next!,
    revision: 1,
    lastClientOperationId: data.clientOperationId ?? null,
    createdAt: now,
    updatedAt: now,
  };
  if (isPrismaAvailable && prisma) {
    try {
      const created = await prisma.goalPillarLink.create({
        data: {
          id: row.id,
          userId,
          goalId: row.goalId,
          pillarKey: row.pillarKey,
          countFrom: row.countFrom,
          pastPeriods: [],
          lastClientOperationId: row.lastClientOperationId,
        },
      });
      return mapPillarLink(created);
    } catch (e: unknown) {
      const raced = await findPillarLink(userId, data.goalId, data.pillarKey);
      if (raced) return raced;
      throw e;
    }
  }
  memoryStore.goalPillarLinks.push(row);
  saveLocalStore();
  return { ...row };
}

export interface UnlinkGoalPillarInput {
  clientOperationId?: string;
  goalId: string;
  pillarKey: string;
  unlinkedOn: string;
}

export async function unlinkGoalPillar(userId: string, data: UnlinkGoalPillarInput): Promise<DBGoalPillarLink> {
  ensureCollections();
  const existing = await findPillarLink(userId, data.goalId, data.pillarKey);
  if (!existing) throw new NotFoundError('Goal pillar link not found');
  const next = nextLinkStateOnUnlink(stateOf(existing), data.unlinkedOn, isoNow());
  return next ? writePillarLinkState(userId, existing, next, data.clientOperationId) : existing;
}

/** Account-deletion helper (memory); Prisma cascades from User. */
export async function deleteGoalLinksForUser(userId: string): Promise<{ habitLinks: number; pillarLinks: number }> {
  ensureCollections();
  if (isPrismaAvailable && prisma) {
    const [h, p] = await Promise.all([
      prisma.goalHabitLink.deleteMany({ where: { userId } }),
      prisma.goalPillarLink.deleteMany({ where: { userId } }),
    ]);
    return { habitLinks: h.count, pillarLinks: p.count };
  }
  const bh = memoryStore.goalHabitLinks.length;
  const bp = memoryStore.goalPillarLinks.length;
  memoryStore.goalHabitLinks = memoryStore.goalHabitLinks.filter((l) => l.userId !== userId);
  memoryStore.goalPillarLinks = memoryStore.goalPillarLinks.filter((l) => l.userId !== userId);
  saveLocalStore();
  return { habitLinks: bh - memoryStore.goalHabitLinks.length, pillarLinks: bp - memoryStore.goalPillarLinks.length };
}
