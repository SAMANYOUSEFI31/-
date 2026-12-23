import type { Cycle as PrismaCycle, Prisma } from '@prisma/client';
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
import { adoptionTargetOnCycleDelete } from '../../shared/engine/cycleDayRange.js';
import type { Cycle, DailyLog } from '../../shared/types.js';
import { earliestSeasonStart, lateWindowLogicalToday, seasonStartCeilingDay } from '../utils/logDateWindow.js';
import {
  latestSeasonStartDate,
  SEASON_START_TOO_EARLY_FA,
  SEASON_START_TOO_LATE_FA,
} from '../../shared/engine/dayEditWindow.js';
import { resolveInheritedStreakForStart } from '../../shared/engine/bushidoCalculations.js';
import { getUserDailyLogs } from './logs.js';
import { passAfterDeleting, withSeasonLedger, type SeasonLedger } from './seasonLedger.js';
import {
  decideSeasonContinue,
  decideSeasonStart,
  monthsToReturn,
  returnPassMonths,
  spendPassMonths,
  type MonthRefusal,
  type PassGateReason,
} from '../../shared/offer/entitlement.js';
import { SEASON_DAYS } from '../../shared/engine/seasonMonths.js';

/** An open transaction to work in; null = the plain client (or memory). */
type Tx = Prisma.TransactionClient | null;

/** Prisma row → DBCycle; timestamps become the ISO strings every other mapper returns. */
function mapPrismaCycle(row: PrismaCycle): DBCycle {
  return {
    ...row,
    revision: row.revision ?? 1,
    rules: Array.isArray(row.rules) ? row.rules : [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Product rule (domain-rules.md, ADR-026 §3, ADR-046 §4): two seasons may not share a calendar
 * day, archived or not. Same predicate as the client form (findOverlappingCycle — One Base); the
 * server never trusts the client here.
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
      `این بازه با فصل «${conflict.title}» هم‌پوشانی دارد؛ هر روز فقط به یک فصل تعلق دارد.`,
      { code: 'CYCLE_OVERLAP' }
    );
  }
}

/**
 * The planned end only remembers where an early-ended season was going to end; it is the ceiling
 * `endDate` may return to. Raising it would lengthen a season past what was admitted (ADR-044).
 */
function assertPlannedEndNotRaised(existing: DBCycle, safeData: any): void {
  if (typeof safeData.plannedEndDate !== 'string') return;
  const planned = existing.plannedEndDate ?? existing.endDate;
  const ceiling = planned > existing.endDate ? planned : existing.endDate;
  if (safeData.plannedEndDate > ceiling) {
    throw new ValidationError('پایان برنامه‌ریزی‌شدهٔ فصل را نمی‌شود دیرتر کرد.');
  }
}

/**
 * A season closed early may hold fewer months than the device remembers (they went back to the
 * pass), so its plan and its «بازگشت به فصل» are lowered to what it holds instead of refused.
 */
function lowerToHeldRange(existing: DBCycle, safeData: any): void {
  if (!existing.endedEarlyAt || !existing.plannedEndDate) return;
  const ceiling = existing.plannedEndDate > existing.endDate ? existing.plannedEndDate : existing.endDate;
  for (const key of ['endDate', 'plannedEndDate'] as const) {
    if (typeof safeData[key] === 'string' && safeData[key] > ceiling) safeData[key] = ceiling;
  }
}

/**
 * A season is closed early only with its `endedEarlyAt` mark. A lower end without it is an old copy
 * of the season (another device, before a month was opened) inside some other edit: never a close.
 */
function dropStaleEnd(existing: DBCycle, safeData: any): void {
  if (existing.endedEarlyAt || safeData.endedEarlyAt) return;
  if (typeof safeData.endDate === 'string' && safeData.endDate >= existing.startDate && safeData.endDate < existing.endDate) {
    delete safeData.endDate;
  }
}

/** ADR-023 §4: an end date may only shorten the cycle or restore its planned end. */
function assertCycleEndDateAllowed(existing: DBCycle, safeData: any): void {
  lowerToHeldRange(existing, safeData);
  dropStaleEnd(existing, safeData);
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

/**
 * ADR-026 §3 on every update («بازگشت به فصل», earlier start): the same overlap predicate as
 * createCycle and the Archives button (findOverlappingCycle — One Base). Only a range that grows
 * is checked: shrinking it, archiving or unarchiving can never create an overlap, so a legacy
 * overlap never blocks them.
 */
export function cycleUpdateNeedsRangeCheck(existing: DBCycle, safeData: any): boolean {
  const next = { ...existing, ...safeData };
  return next.startDate < existing.startDate || next.endDate > existing.endDate;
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

export async function getUserCycles(userId: string, tx: Tx = null): Promise<DBCycle[]> {
  if (isPrismaAvailable && prisma) {
    const cycles = await (tx ?? prisma).cycle.findMany({
      where: { userId },
      orderBy: { startDate: 'asc' }
    });
    return cycles.map(mapPrismaCycle);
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
    return mapPrismaCycle(cycle);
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
    passMonths?: number;
    meaningSource?: string;
    rules?: string[];
    /** Logical day the start is judged at; the route always sets it (server fixtures may omit it). */
    clientLogicalToday?: string;
  },
  tx: Tx = null
): Promise<DBCycle> {
  const targetId = data.id || (data.clientOperationId ? `cyc_${userId}_${data.clientOperationId}` : undefined);
  if (targetId) {
    if (isPrismaAvailable && prisma) {
      const globalCycle = await (tx ?? prisma).cycle.findUnique({
        where: { id: targetId }
      });
      if (globalCycle) {
        if (globalCycle.userId === userId) {
          return mapPrismaCycle(globalCycle);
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
  // logical day when it was made (so a valid offline create is never rejected on replay). ADR-044:
  // nor is it parked in the far future. Every HTTP create is judged (UNKNOWN_DEVICE_DAY = the
  // most lenient day); only server fixtures that set up past seasons call this without it.
  const userCycles = await getUserCycles(userId, tx);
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
        (await getUserDailyLogs(userId, undefined, tx)) as unknown as DailyLog[],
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
    passMonths: data.passMonths ?? 0,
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
      const created = await (tx ?? prisma).cycle.create({
        data: {
          id: newCycle.id,
          userId: newCycle.userId,
          title: newCycle.title,
          startDate: newCycle.startDate,
          endDate: newCycle.endDate,
          targetTheme: newCycle.targetTheme,
          lengthDays: newCycle.lengthDays,
          passMonths: newCycle.passMonths,
          meaningSource: newCycle.meaningSource,
          inheritedStreak: newCycle.inheritedStreak,
          rules: newCycle.rules,
          isArchived: newCycle.isArchived,
          reportRead: newCycle.reportRead,
          revision: 1
        }
      });
      return mapPrismaCycle(created);
    } catch (e: any) {
      if (e?.code === 'P2002' || e?.message?.includes('Unique constraint failed') || e?.message?.includes('P2002')) {
        // A failed insert ends its transaction; nothing more can be read through it.
        if (targetId && !tx) {
          const authoritative = await prisma.cycle.findUnique({
            where: { id: targetId }
          });
          if (authoritative) {
            if (authoritative.userId === userId) {
              return mapPrismaCycle(authoritative);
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

export type SeasonStartInput = Omit<Parameters<typeof createCycle>[1], 'endDate' | 'lengthDays' | 'passMonths'>;

/**
 * The gated season create: decide, insert and spend in one transaction, so a failed create never
 * costs a month and never burns the free window. The server writes the open range.
 */
export async function startSeason(
  userId: string,
  data: SeasonStartInput
): Promise<{ cycle: DBCycle } | { refused: PassGateReason } | null> {
  return withSeasonLedger(userId, async (ledger) => {
    const seasons = (await getUserCycles(userId, ledger.tx)) as unknown as Cycle[];
    // Two sends of one create: the second waited for the first and must not be judged as another season.
    const targetId = data.id || (data.clientOperationId ? `cyc_${userId}_${data.clientOperationId}` : null);
    const decision = decideSeasonStart({
      fields: ledger.user,
      seasons: seasons.filter((c) => c.id !== targetId),
      startDate: data.startDate,
    });
    const isRepeat = seasons.some((c) => c.id === targetId);
    if ('reason' in decision && !isRepeat) return { refused: decision.reason };
    const range = decision.allowed ? decision : { endDate: data.startDate, passMonths: 0 };
    const cycle = await createCycle(
      userId,
      { ...data, endDate: range.endDate, lengthDays: SEASON_DAYS, passMonths: range.passMonths },
      ledger.tx
    );
    if (decision.allowed && !isRepeat) {
      await ledger.save({
        ...spendPassMonths(ledger.user, decision.passMonths, decision.endDate),
        freeSeasonEndsOn: decision.freeSeasonEndsOn,
      });
    }
    return { cycle };
  });
}

/** Move a season's open end forward by `addMonths` pass months. Only the ledger calls this. */
export async function growCycle(
  userId: string,
  cycleId: string,
  grow: { endDate: string; addMonths: number },
  tx: Tx
): Promise<DBCycle> {
  // Going on reopens a season whose end was already reviewed or put aside.
  const open = { endDate: grow.endDate, plannedEndDate: null, isArchived: false, reportRead: false };
  if (isPrismaAvailable && prisma) {
    return mapPrismaCycle(
      await (tx ?? prisma).cycle.update({
        where: { id: cycleId, userId },
        data: { ...open, passMonths: { increment: grow.addMonths }, revision: { increment: 1 } },
      })
    );
  }
  const idx = memoryStore.cycles.findIndex((c) => c.id === cycleId && c.userId === userId);
  const existing = memoryStore.cycles[idx];
  memoryStore.cycles[idx] = {
    ...existing,
    ...open,
    passMonths: (existing.passMonths ?? 0) + grow.addMonths,
    revision: (existing.revision ?? 1) + 1,
    updatedAt: new Date().toISOString(),
  };
  return memoryStore.cycles[idx];
}

/**
 * «ادامهٔ فصل» (ADR-047 §1). `knownEndDate` is the open end the user acted on: when the season
 * already reaches further (a second tap, another device, a payment that opened it), nothing is spent.
 */
export async function continueSeason(
  userId: string,
  cycleId: string,
  knownEndDate?: string
): Promise<{ cycle: DBCycle; opened: boolean } | { refused: MonthRefusal | 'months_needed' } | null> {
  return withSeasonLedger(userId, async (ledger) => {
    const seasons = await getUserCycles(userId, ledger.tx);
    const season = seasons.find((c) => c.id === cycleId);
    if (!season) return null;
    if (knownEndDate && season.endDate > knownEndDate) return { cycle: season, opened: false };
    const decision = decideSeasonContinue({
      season: season as unknown as Cycle,
      seasons: seasons as unknown as Cycle[],
      fields: ledger.user,
      today: ledger.today,
    });
    if ('reason' in decision) return { refused: decision.reason };
    const cycle = await growCycle(userId, cycleId, { endDate: decision.endDate, addMonths: decision.passMonths }, ledger.tx);
    await ledger.save(spendPassMonths(ledger.user, decision.passMonths, decision.endDate));
    return { cycle, opened: true };
  });
}

/**
 * What an accepted range change does to the season's pass months: closing early gives the months
 * not used yet back, and «بازگشت به فصل» takes them again when the pass still has them.
 */
function settleRangeChange(
  ledger: SeasonLedger,
  existing: DBCycle,
  safeData: any,
  seasons: DBCycle[]
): ReturnType<typeof returnPassMonths> | null {
  const season = existing as unknown as Cycle;
  if (safeData.endDate < existing.endDate) {
    const { returned, keptThrough } = monthsToReturn(season, ledger.user.freeSeasonEndsOn, safeData.endDate, ledger.today);
    if (returned === 0) return null;
    safeData.passMonths = (existing.passMonths ?? 0) - returned;
    // «بازگشت به فصل» may only reach the months the season still holds.
    safeData.plannedEndDate = keptThrough > safeData.endDate ? keptThrough : safeData.endDate;
    // «بستن فصل» in a month review ends on the last day of a month the season still holds: nothing
    // was cut short, so «ادامهٔ فصل» stays possible, the same as when no further month was open.
    if (safeData.reportRead === true && keptThrough === safeData.endDate) {
      safeData.endedEarlyAt = null;
      safeData.plannedEndDate = null;
    }
    return returnPassMonths(ledger.user, returned, keptThrough);
  }
  if (existing.endedEarlyAt && safeData.endedEarlyAt === null) {
    const decision = decideSeasonContinue({
      season: { ...season, ...safeData },
      seasons: seasons as unknown as Cycle[],
      fields: ledger.user,
      today: ledger.today,
    });
    if (!decision.allowed) return null;
    safeData.endDate = decision.endDate;
    safeData.passMonths = (existing.passMonths ?? 0) + decision.passMonths;
    return spendPassMonths(ledger.user, decision.passMonths, decision.endDate);
  }
  return null;
}

export async function updateCycle(
  userId: string,
  cycleId: string,
  data: Partial<Omit<DBCycle, 'id' | 'userId' | 'createdAt'>>,
  expectedRevision?: number
): Promise<DBCycle | null> {
  // Enforce mandatory expectedRevision for optimistic concurrency
  if (expectedRevision === undefined || typeof expectedRevision !== 'number' || !Number.isInteger(expectedRevision) || expectedRevision <= 0) {
    throw new PreconditionRequiredError({
      entityType: 'CYCLE',
      entityId: cycleId
    });
  }

  // Explicitly sanitize update payload to prevent foreign userId or immutable field mutations.
  // `lengthDays`, `passMonths` and `inheritedStreak` are server facts (a full-season payload may carry them).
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

  // Only a range change can move pass months; every other edit needs no lock on the user.
  if (safeData.endDate === undefined) return writeCycleUpdate(userId, cycleId, safeData, expectedRevision, null);
  const existing = await getCycleById(userId, cycleId);
  if (!existing) return null;
  return withSeasonLedger(userId, (ledger) => writeCycleUpdate(userId, cycleId, safeData, expectedRevision, ledger));
}

async function writeCycleUpdate(
  userId: string,
  cycleId: string,
  safeData: any,
  expectedRevision: number,
  ledger: SeasonLedger | null
): Promise<DBCycle | null> {
  const tx = ledger?.tx ?? null;

  if (isPrismaAvailable && prisma) {
    const db = tx ?? prisma;
    const row = await db.cycle.findFirst({
      where: { id: cycleId, userId }
    });
    if (!row) return null;
    const existing = mapPrismaCycle(row);
    const conflict = (currentRevision: number) =>
      new ConcurrencyConflictError({ entityType: 'CYCLE', entityId: cycleId, currentRevision, expectedRevision });
    assertCycleEndDateAllowed(existing, safeData);
    const needsRangeCheck = cycleUpdateNeedsRangeCheck(existing, safeData);
    const seasons = ledger || needsRangeCheck ? await getUserCycles(userId, tx) : [];
    if (needsRangeCheck) assertCycleUpdateRangeAllowed(existing, safeData, seasons);
    const pass = ledger ? settleRangeChange(ledger, existing, safeData, seasons) : null;

    const result = await db.cycle.updateMany({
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
      const current = await db.cycle.findFirst({
        where: { id: cycleId, userId }
      });
      throw conflict(current ? (current.revision ?? 1) : existing.revision);
    }
    if (ledger && pass) await ledger.save(pass);

    const updated = await db.cycle.findFirst({
      where: { id: cycleId, userId }
    });
    if (!updated) return null;
    return mapPrismaCycle(updated);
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
  const seasons = memoryStore.cycles.filter(c => c.userId === userId);
  if (cycleUpdateNeedsRangeCheck(existing, safeData)) {
    assertCycleUpdateRangeAllowed(existing, safeData, seasons);
  }
  const pass = ledger ? settleRangeChange(ledger, existing, safeData, seasons) : null;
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
    updatedAt: new Date().toISOString()
  };
  const updated = memoryStore.cycles[idx];
  if (ledger && pass) await ledger.save(pass);
  return updated;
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

  // The season's unused pass months go back in the same transaction (ADR-047 §3).
  return (await withSeasonLedger(userId, (ledger) => removeCycle(ledger, userId, cycleId, expectedRevision))) ?? false;
}

async function removeCycle(
  ledger: SeasonLedger,
  userId: string,
  cycleId: string,
  expectedRevision: number
): Promise<boolean> {
  const giveBackMonths = async (season: DBCycle) => {
    const pass = passAfterDeleting(ledger.user, [season], ledger.today);
    if (pass) await ledger.save(pass);
  };

  if (ledger.tx) {
    const tx: any = ledger.tx;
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
    await giveBackMonths(existing);
    return true;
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
  await giveBackMonths(existing);
  return true;
}
