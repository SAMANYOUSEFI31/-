import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  DBCycle,
  seedUserData,
  ConcurrencyConflictError,
  PreconditionRequiredError,
  newEntityId,
} from './base.js';
import { ValidationError } from './errors.js';
import { isAllowedCycleEndDate } from '../../shared/engine/cycleEnd.js';
import { findOverlappingCycle } from '../../shared/engine/cycleValidation.js';
import { isReservedSampleCycleId } from '../../shared/engine/sampleData.js';
import { adoptionTargetOnCycleDelete, isLiveSeasonRange } from '../../shared/engine/cycleDayRange.js';
import type { Cycle, DailyLog } from '../../shared/types.js';
import { earliestSeasonStart, lateWindowLogicalToday, seasonStartCeilingDay } from '../utils/logDateWindow.js';
import {
  latestSeasonStartDate,
  SEASON_START_TOO_EARLY_FA,
  SEASON_START_TOO_LATE_FA,
} from '../../shared/engine/dayEditWindow.js';
import { resolveInheritedStreakForStart } from '../../shared/engine/bushidoCalculations.js';
import { getUserDailyLogs } from './logs.js';

/**
 * Product rule (domain-rules.md, ADR-026 §3): two live cycles may not share a calendar day.
 * Same predicate as the client form (findOverlappingCycle — One Base): sample, archived and
 * early-ended rules are identical on both sides. The server no longer trusts the client here.
 */
export function assertNewCycleRangeAllowed(
  startDate: string,
  endDate: string,
  existing: DBCycle[]
): void {
  if (endDate < startDate) {
    throw new ValidationError('تاریخ پایان فصل نمی‌تواند قبل از تاریخ شروع باشد.');
  }
  const conflict = findOverlappingCycle(startDate, endDate, existing as unknown as Cycle[]);
  if (conflict) {
    throw new ValidationError(
      `این بازه با فصل «${conflict.title}» هم‌پوشانی دارد؛ دو فصل فعال نمی‌توانند روز مشترک داشته باشند.`,
      { code: 'CYCLE_OVERLAP' }
    );
  }
}

/**
 * The planned end only remembers where an early-ended season was going to end; it is the ceiling
 * `endDate` may return to. Raising it would lengthen a season past what was admitted (ADR-043).
 */
function assertPlannedEndNotRaised(existing: DBCycle, safeData: any): void {
  if (typeof safeData.plannedEndDate !== 'string') return;
  const planned = existing.plannedEndDate ?? existing.endDate;
  const ceiling = planned > existing.endDate ? planned : existing.endDate;
  if (safeData.plannedEndDate > ceiling) {
    throw new ValidationError('پایان برنامه‌ریزی‌شدهٔ فصل را نمی‌شود دیرتر کرد.');
  }
}

/** ADR-023 §4: an end date may only shorten the cycle or restore its planned end. */
function assertCycleEndDateAllowed(existing: DBCycle, safeData: any): void {
  assertPlannedEndNotRaised(existing, safeData);
  if (typeof safeData.endDate !== 'string' || safeData.endDate === existing.endDate) return;
  const ok = isAllowedCycleEndDate(
    { startDate: existing.startDate, endDate: existing.endDate, plannedEndDate: existing.plannedEndDate ?? null },
    safeData.endDate
  );
  if (!ok) {
    throw new ValidationError('تاریخ پایان فصل فقط می‌تواند زودتر شود یا به پایان برنامه‌ریزی‌شده برگردد.');
  }
}

/** A cycle competes for calendar days unless it is archived (an early-ended cycle still owns its days). */
/** Same rule as the pause between seasons (shared/engine/cycleDayRange.ts). */
export const isLiveRange = isLiveSeasonRange;

/**
 * ADR-026 §3 on every update (unarchive, extended end, earlier start): the same overlap
 * predicate as createCycle and the Archives button (findOverlappingCycle — One Base).
 * Only a range that grows, or a cycle that becomes live again, is checked: shrinking a range
 * or archiving can never create an overlap, so a legacy overlap never blocks ending a cycle.
 */
export function cycleUpdateNeedsRangeCheck(existing: DBCycle, safeData: any): boolean {
  const next = { ...existing, ...safeData };
  if (!isLiveRange(next)) return false;
  const becameLive = !isLiveRange(existing);
  const grew = next.startDate < existing.startDate || next.endDate > existing.endDate;
  return becameLive || grew;
}

export function assertCycleUpdateRangeAllowed(existing: DBCycle, safeData: any, allCycles: DBCycle[]): void {
  if (!cycleUpdateNeedsRangeCheck(existing, safeData)) return;
  const next = { ...existing, ...safeData };
  assertNewCycleRangeAllowed(
    next.startDate,
    next.endDate,
    allCycles.filter((c) => c.id !== existing.id)
  );
}

export async function getUserCycles(userId: string): Promise<DBCycle[]> {
  if (isPrismaAvailable && prisma) {
    const cycles = await prisma.cycle.findMany({
      where: { userId },
      orderBy: { startDate: 'asc' }
    });
    return cycles.map((c: any) => ({
      ...c,
      revision: c.revision ?? 1,
      rules: Array.isArray(c.rules) ? c.rules : []
    }));
  }

  const cycles = memoryStore.cycles.filter(c => c.userId === userId);
  return cycles
    .map(c => ({ ...c, revision: c.revision ?? 1 }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export async function getCycleById(userId: string, cycleId: string): Promise<DBCycle | null> {
  if (isPrismaAvailable && prisma) {
    const cycle = await prisma.cycle.findFirst({
      where: { id: cycleId, userId }
    });
    if (!cycle) return null;
    return {
      ...cycle,
      revision: cycle.revision ?? 1,
      rules: Array.isArray(cycle.rules) ? cycle.rules : []
    };
  }

  const cycle = memoryStore.cycles.find(c => c.id === cycleId && c.userId === userId);
  return cycle ? { ...cycle, revision: cycle.revision ?? 1 } : null;
}

export async function createCycle(
  userId: string,
  data: {
    id?: string;
    clientOperationId?: string;
    title: string;
    startDate: string;
    endDate: string;
    targetTheme?: string | null;
    lengthDays?: number;
    meaningSource?: string;
    rules?: string[];
    /** Logical day the start is judged at; the route always sets it (server fixtures may omit it). */
    clientLogicalToday?: string;
  }
): Promise<DBCycle> {
  const targetId = data.id || (data.clientOperationId ? `cyc_${userId}_${data.clientOperationId}` : undefined);
  if (targetId) {
    if (isPrismaAvailable && prisma) {
      const globalCycle = await prisma.cycle.findUnique({
        where: { id: targetId }
      });
      if (globalCycle) {
        if (globalCycle.userId === userId) {
          return {
            ...globalCycle,
            revision: globalCycle.revision ?? 1,
            rules: Array.isArray(globalCycle.rules) ? globalCycle.rules : []
          };
        }
        const err: any = new Error('Cycle ID collision: ID already belongs to another user');
        err.code = 'CYCLE_ID_COLLISION';
        throw err;
      }
    } else {
      const globalStoreCycle = memoryStore.cycles.find(c => c.id === targetId);
      if (globalStoreCycle) {
        if (globalStoreCycle.userId === userId) {
          return { ...globalStoreCycle, revision: globalStoreCycle.revision ?? 1 };
        }
        const err: any = new Error('Cycle ID collision: ID already belongs to another user');
        err.code = 'CYCLE_ID_COLLISION';
        throw err;
      }
    }
  }

  // Sample ids are reserved for the read-only preview (sampleData.ts): a stored cycle may never carry one.
  if (isReservedSampleCycleId(targetId)) {
    throw new ValidationError('این شناسه برای فصل نمونه رزرو شده است.');
  }

  // ت۶: a new season never starts on days that can no longer be logged, judged at the device's
  // logical day when it was made (so a valid offline create is never rejected on replay). ADR-043:
  // nor is it parked in the far future. Every HTTP create is judged (UNKNOWN_DEVICE_DAY = the
  // most lenient day); only server fixtures that set up past seasons call this without it.
  const userCycles = await getUserCycles(userId);
  if (data.clientLogicalToday) {
    if (data.startDate < earliestSeasonStart(Date.now(), data.clientLogicalToday)) {
      throw new ValidationError(SEASON_START_TOO_EARLY_FA);
    }
    if (data.startDate > latestSeasonStartDate(seasonStartCeilingDay(data.clientLogicalToday), userCycles)) {
      throw new ValidationError(SEASON_START_TOO_LATE_FA);
    }
  }

  // After the idempotent replay check above: a retried create of the same cycle is not an overlap.
  assertNewCycleRangeAllowed(data.startDate, data.endDate, userCycles);

  // The streak a season inherits is a fact of the stored days, never a number the client sends.
  const inheritedStreak = userCycles.length
    ? resolveInheritedStreakForStart(
        userCycles as unknown as Cycle[],
        (await getUserDailyLogs(userId)) as unknown as DailyLog[],
        data.startDate,
        lateWindowLogicalToday(data.clientLogicalToday)
      )
    : 0;

  const now = new Date().toISOString();
  const lengthDays = data.lengthDays === 30 ? 30 : 90;
  const meaningSource =
    'user';
  const newCycle: DBCycle = {
    id: targetId || newEntityId('cycle'),
    userId,
    title: data.title,
    startDate: data.startDate,
    endDate: data.endDate,
    targetTheme: data.targetTheme || null,
    lengthDays,
    meaningSource,
    inheritedStreak,
    rules: data.rules || [],
    isArchived: false,
    reportRead: false,
    revision: 1,
    createdAt: now,
    updatedAt: now
  };

  if (isPrismaAvailable && prisma) {
    try {
      const created = await prisma.cycle.create({
        data: {
          id: newCycle.id,
          userId: newCycle.userId,
          title: newCycle.title,
          startDate: newCycle.startDate,
          endDate: newCycle.endDate,
          targetTheme: newCycle.targetTheme,
          lengthDays: newCycle.lengthDays,
          meaningSource: newCycle.meaningSource,
          inheritedStreak: newCycle.inheritedStreak,
          rules: newCycle.rules,
          isArchived: newCycle.isArchived,
          reportRead: newCycle.reportRead,
          revision: 1
        }
      });
      return {
        ...created,
        revision: created.revision ?? 1,
        rules: Array.isArray(created.rules) ? created.rules : []
      };
    } catch (e: any) {
      if (e?.code === 'P2002' || e?.message?.includes('Unique constraint failed') || e?.message?.includes('P2002')) {
        if (targetId) {
          const authoritative = await prisma.cycle.findUnique({
            where: { id: targetId }
          });
          if (authoritative) {
            if (authoritative.userId === userId) {
              return {
                ...authoritative,
                revision: authoritative.revision ?? 1,
                rules: Array.isArray(authoritative.rules) ? authoritative.rules : []
              };
            }
            const err: any = new Error('Cycle ID collision: ID already belongs to another user');
            err.code = 'CYCLE_ID_COLLISION';
            throw err;
          }
        }
        const err: any = new Error('Cycle ID collision: ID already exists');
        err.code = 'CYCLE_ID_COLLISION';
        throw err;
      }
      throw e;
    }
  }

  memoryStore.cycles.push(newCycle);
  return newCycle;
}

export async function updateCycle(
  userId: string,
  cycleId: string,
  data: Partial<Omit<DBCycle, 'id' | 'userId' | 'createdAt'>>,
  expectedRevision?: number
): Promise<DBCycle | null> {
  const now = new Date().toISOString();

  // Enforce mandatory expectedRevision for optimistic concurrency
  if (expectedRevision === undefined || typeof expectedRevision !== 'number' || !Number.isInteger(expectedRevision) || expectedRevision <= 0) {
    throw new PreconditionRequiredError({
      entityType: 'CYCLE',
      entityId: cycleId
    });
  }

  // Explicitly sanitize update payload to prevent foreign userId or immutable field mutations.
  // `lengthDays` and `inheritedStreak` are set once at create (a full-season payload may carry them).
  const safeData: any = {};
  if (typeof data.title === 'string') safeData.title = data.title;
  if (typeof data.startDate === 'string') safeData.startDate = data.startDate;
  if (typeof data.endDate === 'string') safeData.endDate = data.endDate;
  if (data.targetTheme !== undefined) safeData.targetTheme = data.targetTheme;
  if (data.meaningSource !== undefined) {
    safeData.meaningSource = 'user';
  }
  if (Array.isArray(data.rules)) safeData.rules = data.rules;
  if (typeof data.isArchived === 'boolean') safeData.isArchived = data.isArchived;
  if (typeof data.reportRead === 'boolean') safeData.reportRead = data.reportRead;
  if (data.plannedEndDate !== undefined) {
    safeData.plannedEndDate = typeof data.plannedEndDate === 'string' ? data.plannedEndDate : null;
  }
  if (data.endedEarlyAt !== undefined) {
    safeData.endedEarlyAt = data.endedEarlyAt ? new Date(data.endedEarlyAt as any) : null;
  }

  if (isPrismaAvailable && prisma) {
    const existing = await prisma.cycle.findFirst({
      where: { id: cycleId, userId }
    });
    if (!existing) return null;
    assertCycleEndDateAllowed(existing as any, safeData);
    if (cycleUpdateNeedsRangeCheck(existing as any, safeData)) {
      assertCycleUpdateRangeAllowed(existing as any, safeData, await getUserCycles(userId));
    }

    const result = await prisma.cycle.updateMany({
      where: {
        id: cycleId,
        userId,
        revision: expectedRevision
      },
      data: {
        ...safeData,
        revision: { increment: 1 },
        updatedAt: new Date()
      }
    });

    if (result.count === 0) {
      const current = await prisma.cycle.findFirst({
        where: { id: cycleId, userId }
      });
      throw new ConcurrencyConflictError({
        entityType: 'CYCLE',
        entityId: cycleId,
        currentRevision: current ? (current.revision ?? 1) : (existing.revision ?? 1),
        expectedRevision
      });
    }

    const updated = await prisma.cycle.findFirst({
      where: { id: cycleId, userId }
    });
    if (!updated) return null;
    return {
      ...updated,
      revision: updated.revision ?? 1,
      rules: Array.isArray(updated.rules) ? updated.rules : []
    };
  }

  const idx = memoryStore.cycles.findIndex(c => c.id === cycleId && c.userId === userId);
  if (idx === -1) return null;

  const existing = memoryStore.cycles[idx];
  const currentRev = existing.revision ?? 1;

  if (currentRev !== expectedRevision) {
    throw new ConcurrencyConflictError({
      entityType: 'CYCLE',
      entityId: cycleId,
      currentRevision: currentRev,
      expectedRevision
    });
  }

  assertCycleEndDateAllowed(existing, safeData);
  if (cycleUpdateNeedsRangeCheck(existing, safeData)) {
    assertCycleUpdateRangeAllowed(existing, safeData, await getUserCycles(userId));
  }
  const memoryData = {
    ...safeData,
    ...(safeData.endedEarlyAt instanceof Date ? { endedEarlyAt: safeData.endedEarlyAt.toISOString() } : {}),
  };

  const nextRev = currentRev + 1;
  memoryStore.cycles[idx] = {
    ...existing,
    ...memoryData,
    revision: nextRev,
    id: existing.id,
    userId: existing.userId,
    createdAt: existing.createdAt,
    updatedAt: now
  };

  return memoryStore.cycles[idx];
}

export async function archiveCycle(userId: string, cycleId: string, expectedRevision?: number): Promise<DBCycle | null> {
  return updateCycle(userId, cycleId, { isArchived: true }, expectedRevision);
}

export async function restoreCycle(userId: string, cycleId: string, expectedRevision?: number): Promise<DBCycle | null> {
  return updateCycle(userId, cycleId, { isArchived: false }, expectedRevision);
}

export async function deleteCycle(userId: string, cycleId: string, expectedRevision?: number): Promise<boolean> {
  if (expectedRevision === undefined || typeof expectedRevision !== 'number' || !Number.isInteger(expectedRevision) || expectedRevision <= 0) {
    throw new PreconditionRequiredError({
      entityType: 'CYCLE',
      entityId: cycleId
    });
  }

  if (isPrismaAvailable && prisma) {
    return await prisma.$transaction(async (tx: any) => {
      const existing = await tx.cycle.findFirst({
        where: { id: cycleId, userId }
      });
      if (!existing) return false;

      // Between seasons (shared/engine/cycleDayRange.ts): rows written after this cycle's end that
      // another cycle covers are that cycle's days; they move there instead of going with this one.
      if (existing.revision === expectedRevision) {
        const afterEnd = await tx.dailyLog.findMany({ where: { cycleId, userId, date: { gt: existing.endDate } } });
        if (afterEnd.length > 0) {
          const others = await tx.cycle.findMany({ where: { userId, id: { not: cycleId } } });
          const otherLogs = await tx.dailyLog.findMany({
            where: { userId, cycleId: { in: others.map((c: any) => c.id) }, date: { in: afterEnd.map((l: any) => l.date) } },
            select: { cycleId: true, date: true },
          });
          const occupied = new Set(otherLogs.map((l: any) => `${l.cycleId}:${l.date}`));
          for (const log of afterEnd) {
            const target = adoptionTargetOnCycleDelete(log, existing, others, (id, date) => occupied.has(`${id}:${date}`));
            if (!target) continue;
            await tx.dailyLog.update({ where: { id: log.id }, data: { cycleId: target } });
            occupied.add(`${target}:${log.date}`);
          }
        }
      }

      const result = await tx.cycle.deleteMany({
        where: {
          id: cycleId,
          userId,
          revision: expectedRevision
        }
      });

      if (result.count === 0) {
        const current = await tx.cycle.findFirst({
          where: { id: cycleId, userId }
        });
        throw new ConcurrencyConflictError({
          entityType: 'CYCLE',
          entityId: cycleId,
          currentRevision: current ? (current.revision ?? 1) : (existing.revision ?? 1),
          expectedRevision
        });
      }

      await tx.dailyLog.deleteMany({ where: { cycleId, userId } });
      // Permanent delete leaves no trace: the cycle's reviews (and their notes) go too.
      await tx.review.deleteMany({ where: { cycleId, userId } });
      return true;
    });
  }

  const existingIdx = memoryStore.cycles.findIndex(c => c.id === cycleId && c.userId === userId);
  if (existingIdx === -1) return false;

  const existing = memoryStore.cycles[existingIdx];
  const currentRev = existing.revision ?? 1;

  if (currentRev !== expectedRevision) {
    throw new ConcurrencyConflictError({
      entityType: 'CYCLE',
      entityId: cycleId,
      currentRevision: currentRev,
      expectedRevision
    });
  }

  const others = memoryStore.cycles.filter(c => c.userId === userId && c.id !== cycleId);
  for (const log of memoryStore.dailyLogs) {
    if (log.userId !== userId) continue;
    const target = adoptionTargetOnCycleDelete(log, existing, others, (id, date) =>
      memoryStore.dailyLogs.some(l => l.userId === userId && l.cycleId === id && l.date === date));
    if (target) log.cycleId = target;
  }
  memoryStore.cycles.splice(existingIdx, 1);
  memoryStore.dailyLogs = memoryStore.dailyLogs.filter(l => !(l.cycleId === cycleId && l.userId === userId));
  memoryStore.reviews = memoryStore.reviews.filter(r => !(r.cycleId === cycleId && r.userId === userId));
  return true;
}
