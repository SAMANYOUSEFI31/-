import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  DBGoal,
  DBGoalHabit,
  DBGoalCheckin,
  ConcurrencyConflictError,
  PreconditionRequiredError,
  newEntityId,
} from './base.js';
import {
  CollisionError,
  ForbiddenDeleteError,
  NotFoundError,
  ValidationError,
  isPrismaUniqueConflict,
} from './errors.js';
import {
  validateGoalPlacement,
  isLinkActive,
  changesClosedGoalDays,
  sameWeekdays,
} from '../../shared/engine/goalsEngine.js';
import { lateWindowLogicalToday } from '../utils/logDateWindow.js';
import { linkGoalHabit, getUserGoalHabitLinks, deleteGoalLinksForUser } from './goalLinks.js';
import {
  PRODUCT_LIMITS,
  ProductLimits,
  assertWithinLimit,
} from '../../shared/config/limits.js';
import { HABIT_BANK_VERSION, getHabitBankItem, resolveHabitDaysOfWeek } from '../../shared/data/habitBank.js';

function isoNow(): string {
  return new Date().toISOString();
}

function toIso(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

/** Prisma/memory row shape accepted by goal mappers (no `any`). */
interface GoalRow {
  id: string;
  userId: string;
  parentId?: string | null;
  title: string;
  meaning?: string | null;
  dimension?: string | null;
  startDate: string;
  endDate: string;
  status?: string | null;
  endedAt?: Date | string | null;
  revision?: number | null;
  lastClientOperationId?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

interface HabitRow {
  id: string;
  userId: string;
  title: string;
  doneDefinition?: string | null;
  minimumVersion?: string | null;
  bankItemId?: string | null;
  bankVersion?: number | null;
  dimension?: string | null;
  intentionCue?: string | null;
  intentionAction?: string | null;
  intentionObstacle?: string | null;
  intentionFallback?: string | null;
  daysOfWeek?: unknown;
  archivedAt?: Date | string | null;
  archivedPeriods?: unknown;
  revision?: number | null;
  lastClientOperationId?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

interface CheckinRow {
  id: string;
  userId: string;
  goalHabitId: string;
  date: string;
  state: string;
  revision?: number | null;
  lastClientOperationId?: string | null;
  loggedOnDay?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

function mapGoal(row: GoalRow): DBGoal {
  return {
    id: row.id,
    userId: row.userId,
    parentId: row.parentId ?? null,
    title: row.title,
    meaning: row.meaning ?? null,
    dimension: row.dimension ?? null,
    startDate: row.startDate,
    endDate: row.endDate,
    status: row.status || 'active',
    endedAt: toIso(row.endedAt),
    revision: row.revision ?? 1,
    lastClientOperationId: row.lastClientOperationId ?? null,
    createdAt: toIso(row.createdAt)!,
    updatedAt: toIso(row.updatedAt)!,
  };
}

function mapHabit(row: HabitRow): DBGoalHabit {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    doneDefinition: row.doneDefinition ?? null,
    minimumVersion: row.minimumVersion ?? null,
    bankItemId: row.bankItemId ?? null,
    bankVersion: row.bankVersion ?? null,
    dimension: row.dimension ?? null,
    intentionCue: row.intentionCue ?? null,
    intentionAction: row.intentionAction ?? null,
    intentionObstacle: row.intentionObstacle ?? null,
    intentionFallback: row.intentionFallback ?? null,
    daysOfWeek: Array.isArray(row.daysOfWeek) ? row.daysOfWeek.map(Number) : [0, 1, 2, 3, 4, 5, 6],
    archivedAt: toIso(row.archivedAt),
    archivedPeriods: toArchivePeriods(row.archivedPeriods),
    revision: row.revision ?? 1,
    lastClientOperationId: row.lastClientOperationId ?? null,
    createdAt: toIso(row.createdAt)!,
    updatedAt: toIso(row.updatedAt)!,
  };
}

type ArchivePeriod = { from: string; untilExclusive: string | null };

function toArchivePeriods(raw: unknown): ArchivePeriod[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is ArchivePeriod => Boolean(p) && typeof (p as ArchivePeriod).from === 'string')
    .map((p) => ({ from: p.from, untilExclusive: p.untilExclusive ?? null }));
}

function mapCheckin(row: CheckinRow): DBGoalCheckin {
  return {
    id: row.id,
    userId: row.userId,
    goalHabitId: row.goalHabitId,
    date: row.date,
    state: row.state,
    revision: row.revision ?? 1,
    lastClientOperationId: row.lastClientOperationId ?? null,
    loggedOnDay: row.loggedOnDay ?? null,
    createdAt: toIso(row.createdAt)!,
    updatedAt: toIso(row.updatedAt)!,
  };
}

function ensureMemoryCollections() {
  if (!Array.isArray(memoryStore.goals)) memoryStore.goals = [];
  if (!Array.isArray(memoryStore.goalHabits)) memoryStore.goalHabits = [];
  if (!Array.isArray(memoryStore.goalCheckins)) memoryStore.goalCheckins = [];
  if (!Array.isArray(memoryStore.goalHabitLinks)) memoryStore.goalHabitLinks = [];
  if (!Array.isArray(memoryStore.goalPillarLinks)) memoryStore.goalPillarLinks = [];
}

function placementError(issues: { code: string; message: string }[]) {
  const first = issues[0];
  return new ValidationError(first?.message || 'Goal placement invalid', {
    code: 'GOAL_PLACEMENT_INVALID',
    status: 400,
    issues,
  });
}

function revisionOf(row: { revision?: number | null } | null | undefined): number {
  return row?.revision ?? 1;
}

function throwRevisionConflict(
  entityType: 'GOAL' | 'GOAL_HABIT' | 'GOAL_CHECKIN',
  entityId: string,
  expectedRevision: number,
  currentRevision: number
): never {
  throw new ConcurrencyConflictError({
    entityType,
    entityId,
    currentRevision,
    expectedRevision,
  });
}

export async function getUserGoals(userId: string): Promise<DBGoal[]> {
  ensureMemoryCollections();
  if (isPrismaAvailable && prisma) {
    const rows = await prisma.goal.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(mapGoal);
  }
  return memoryStore.goals
    .filter((g) => g.userId === userId)
    .map((g) => ({ ...g, revision: g.revision ?? 1 }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getGoalById(userId: string, goalId: string): Promise<DBGoal | null> {
  ensureMemoryCollections();
  if (isPrismaAvailable && prisma) {
    const row = await prisma.goal.findFirst({ where: { id: goalId, userId } });
    return row ? mapGoal(row) : null;
  }
  const row = memoryStore.goals.find((g) => g.id === goalId && g.userId === userId);
  return row ? { ...row, revision: row.revision ?? 1 } : null;
}

export interface CreateGoalInput {
  id?: string;
  clientOperationId?: string;
  parentId?: string | null;
  title: string;
  meaning?: string | null;
  dimension?: string | null;
  startDate: string;
  endDate: string;
  status?: string;
  limits?: ProductLimits;
}

export async function createGoal(userId: string, data: CreateGoalInput): Promise<DBGoal> {
  ensureMemoryCollections();

  const targetId =
    data.id ||
    (data.clientOperationId ? `goal_${userId}_${data.clientOperationId}` : undefined);

  if (targetId) {
    const prior = await getGoalById(userId, targetId);
    if (prior) return prior;

    if (isPrismaAvailable && prisma) {
      const global = await prisma.goal.findUnique({ where: { id: targetId } });
      if (global && global.userId !== userId) {
        throw new CollisionError('GOAL_ID_COLLISION', 'Goal ID collision');
      }
    } else {
      const global = memoryStore.goals.find((g) => g.id === targetId);
      if (global && global.userId !== userId) {
        throw new CollisionError('GOAL_ID_COLLISION', 'Goal ID collision');
      }
    }
  }

  const existing = await getUserGoals(userId);
  const limits = data.limits ?? PRODUCT_LIMITS;

  assertWithinLimit('maxGoals', existing.length + 1, limits);
  if (!data.parentId) {
    const activeRoots = existing.filter(
      (g) => !g.parentId && g.status === 'active'
    ).length;
    assertWithinLimit('maxActiveRootGoals', activeRoots + 1, limits);
  }

  const provisionalId = targetId || newEntityId('goal');
  const issues = validateGoalPlacement({
    goal: {
      id: provisionalId,
      parentId: data.parentId ?? null,
      startDate: data.startDate,
      endDate: data.endDate,
    },
    existingGoals: existing,
  });
  if (issues.length) throw placementError(issues);

  if (data.parentId) {
    const parent = existing.find((g) => g.id === data.parentId);
    if (!parent || parent.userId !== userId) {
      throw placementError([{ code: 'PARENT_MISSING', message: 'هدف والد یافت نشد.' }]);
    }
  }

  const now = isoNow();
  const newGoal: DBGoal = {
    id: provisionalId,
    userId,
    parentId: data.parentId ?? null,
    title: data.title.trim(),
    meaning: data.meaning?.trim() ? data.meaning.trim() : null,
    dimension: data.dimension ?? null,
    startDate: data.startDate,
    endDate: data.endDate,
    status: data.status || 'active',
    endedAt: null,
    revision: 1,
    lastClientOperationId: data.clientOperationId ?? null,
    createdAt: now,
    updatedAt: now,
  };

  if (isPrismaAvailable && prisma) {
    try {
      const created = await prisma.goal.create({
        data: {
          id: newGoal.id,
          userId: newGoal.userId,
          parentId: newGoal.parentId,
          title: newGoal.title,
          meaning: newGoal.meaning,
          dimension: newGoal.dimension,
          startDate: newGoal.startDate,
          endDate: newGoal.endDate,
          status: newGoal.status,
          revision: 1,
          lastClientOperationId: newGoal.lastClientOperationId,
        },
      });
      return mapGoal(created);
    } catch (e: unknown) {
      if (isPrismaUniqueConflict(e) && targetId) {
        const authoritative = await prisma.goal.findUnique({ where: { id: targetId } });
        if (authoritative && authoritative.userId === userId) return mapGoal(authoritative);
      }
      throw e; // fail-closed: PostgreSQL is the only source while active (architecture.md §4)
    }
  }

  memoryStore.goals.push(newGoal);
  return { ...newGoal };
}

const CLOSED_GOAL_RANGE_FA =
  'روزهای گذشتهٔ هدف بسته است؛ شروع و پایان را فقط از امروز به بعد می‌شود جابه‌جا کرد.';
const FROZEN_WEEKDAYS_FA = 'برای تغییر روزها، این گام را بایگانی کن و گام تازه بساز.';

export interface UpdateGoalInput {
  clientOperationId?: string;
  title?: string;
  meaning?: string | null;
  dimension?: string | null;
  startDate?: string;
  endDate?: string;
  parentId?: string | null;
  status?: string;
  /** Device logical day of the change; missing or implausible = judged leniently. */
  clientLogicalToday?: string;
  expectedRevision?: number;
  limits?: ProductLimits;
}

export async function updateGoal(
  userId: string,
  goalId: string,
  data: UpdateGoalInput
): Promise<DBGoal> {
  ensureMemoryCollections();
  const current = await getGoalById(userId, goalId);
  if (!current) {
    throw new NotFoundError('Goal not found');
  }

  if (data.expectedRevision === undefined) {
    throw new PreconditionRequiredError({ entityType: 'GOAL', entityId: goalId });
  }
  if (data.expectedRevision !== current.revision) {
    throw new ConcurrencyConflictError({
      entityType: 'GOAL',
      entityId: goalId,
      currentRevision: current.revision,
      expectedRevision: data.expectedRevision,
    });
  }

  // D7: API never hard-deletes; status transitions only.
  const nextStatus = data.status ?? current.status;
  if (data.status === 'deleted') {
    throw new ForbiddenDeleteError('Hard delete via API is not allowed');
  }

  const nextStart = data.startDate ?? current.startDate;
  const nextEnd = data.endDate ?? current.endDate;
  const nextParent =
    data.parentId !== undefined ? data.parentId : current.parentId ?? null;

  const allGoals = await getUserGoals(userId);
  const issues = validateGoalPlacement({
    goal: {
      id: goalId,
      parentId: nextParent,
      startDate: nextStart,
      endDate: nextEnd,
    },
    existingGoals: allGoals,
    isUpdate: true,
  });
  if (issues.length) throw placementError(issues);

  // ADR-042 §6: no day before the device's today may join or leave the range.
  const today = lateWindowLogicalToday(data.clientLogicalToday);
  if (changesClosedGoalDays(current, { startDate: nextStart, endDate: nextEnd }, today)) {
    throw new ValidationError(CLOSED_GOAL_RANGE_FA);
  }

  const now = isoNow();
  const endedAt =
    nextStatus === 'completed' || nextStatus === 'stopped' || nextStatus === 'archived'
      ? current.endedAt || now
      : null;

  const updated: DBGoal = {
    ...current,
    title: data.title !== undefined ? data.title.trim() : current.title,
    meaning:
      data.meaning !== undefined
        ? data.meaning?.trim()
          ? data.meaning.trim()
          : null
        : current.meaning ?? null,
    dimension: data.dimension !== undefined ? data.dimension : current.dimension ?? null,
    startDate: nextStart,
    endDate: nextEnd,
    parentId: nextParent,
    status: nextStatus,
    endedAt,
    revision: current.revision + 1,
    lastClientOperationId: data.clientOperationId ?? current.lastClientOperationId ?? null,
    updatedAt: now,
  };

  if (isPrismaAvailable && prisma) {
    const result = await prisma.goal.updateMany({
      where: { id: goalId, userId, revision: data.expectedRevision },
      data: {
        title: updated.title,
        meaning: updated.meaning,
        dimension: updated.dimension,
        startDate: updated.startDate,
        endDate: updated.endDate,
        parentId: updated.parentId,
        status: updated.status,
        endedAt: updated.endedAt ? new Date(updated.endedAt) : null,
        revision: { increment: 1 },
        lastClientOperationId: updated.lastClientOperationId,
        updatedAt: new Date(updated.updatedAt),
      },
    });
    if (result.count === 0) {
      const latest = await prisma.goal.findFirst({ where: { id: goalId, userId } });
      if (!latest) {
        throw new NotFoundError('Goal not found');
      }
      throwRevisionConflict('GOAL', goalId, data.expectedRevision, revisionOf(latest));
    }
    const row = await prisma.goal.findFirst({ where: { id: goalId, userId } });
    if (!row) {
      throw new NotFoundError('Goal not found');
    }
    return mapGoal(row);
  }

  const idx = memoryStore.goals.findIndex((g) => g.id === goalId && g.userId === userId);
  if (idx < 0) {
    throw new NotFoundError('Goal not found');
  }
  const liveRevision = revisionOf(memoryStore.goals[idx]);
  if (liveRevision !== data.expectedRevision) {
    throwRevisionConflict('GOAL', goalId, data.expectedRevision, liveRevision);
  }
  const committed: DBGoal = { ...updated, revision: liveRevision + 1 };
  memoryStore.goals[idx] = committed;
  return { ...committed };
}

/** Archive only (D7). Never hard-deletes. */
export async function archiveGoal(
  userId: string,
  goalId: string,
  expectedRevision: number,
  clientOperationId?: string
): Promise<DBGoal> {
  return updateGoal(userId, goalId, {
    status: 'archived',
    expectedRevision,
    clientOperationId,
  });
}

/** All habits of the user (M2: habits are independent of goals). */
export async function getUserGoalHabits(userId: string): Promise<DBGoalHabit[]> {
  ensureMemoryCollections();
  if (isPrismaAvailable && prisma) {
    const rows = await prisma.goalHabit.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(mapHabit);
  }
  return memoryStore.goalHabits
    .filter((h) => h.userId === userId)
    .map((h) => ({ ...h, revision: h.revision ?? 1 }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Habits linked to a goal (any link state). */
export async function getGoalHabits(userId: string, goalId: string): Promise<DBGoalHabit[]> {
  const [habits, links] = await Promise.all([getUserGoalHabits(userId), getUserGoalHabitLinks(userId)]);
  const linked = new Set(links.filter((l) => l.goalId === goalId).map((l) => l.goalHabitId));
  return habits.filter((h) => linked.has(h.id));
}

export async function getGoalHabitById(
  userId: string,
  habitId: string
): Promise<DBGoalHabit | null> {
  ensureMemoryCollections();
  if (isPrismaAvailable && prisma) {
    const row = await prisma.goalHabit.findFirst({ where: { id: habitId, userId } });
    return row ? mapHabit(row) : null;
  }
  const row = memoryStore.goalHabits.find((h) => h.id === habitId && h.userId === userId);
  return row ? { ...row, revision: row.revision ?? 1 } : null;
}

export interface CreateGoalHabitInput {
  id?: string;
  clientOperationId?: string;
  title?: string;
  doneDefinition?: string | null;
  minimumVersion?: string | null;
  bankItemId?: string | null;
  bankVersion?: number | null;
  dimension?: string | null;
  intentionCue?: string | null;
  intentionAction?: string | null;
  intentionObstacle?: string | null;
  intentionFallback?: string | null;
  daysOfWeek?: number[];
  /** M2: first counted day of the link to this goal (default: goal start = legacy meaning). */
  countFrom?: string;
  limits?: ProductLimits;
}

/**
 * Create an independent habit and link it to `goalId` (M2). The habit row has no goal of its
 * own; goals reach it only through links. Idempotent by id/clientOperationId (habit and link).
 */
export async function createGoalHabit(
  userId: string,
  goalId: string,
  data: CreateGoalHabitInput
): Promise<DBGoalHabit> {
  ensureMemoryCollections();
  const goal = await getGoalById(userId, goalId);
  if (!goal) {
    throw new NotFoundError('Goal not found');
  }

  const targetId =
    data.id ||
    (data.clientOperationId ? `ghabit_${userId}_${data.clientOperationId}` : undefined);
  const countFrom = data.countFrom || goal.startDate;
  if (targetId) {
    const prior = await getGoalHabitById(userId, targetId);
    if (prior) {
      await linkGoalHabit(userId, { goalId, goalHabitId: prior.id, countFrom, clientOperationId: data.clientOperationId });
      return prior;
    }
  }

  const activeLinks = (await getUserGoalHabitLinks(userId)).filter(
    (l) => l.goalId === goalId && isLinkActive(l, goal)
  );
  assertWithinLimit('maxHabitsPerGoal', activeLinks.length + 1, data.limits ?? PRODUCT_LIMITS);

  let title = data.title?.trim() || '';
  let doneDefinition = data.doneDefinition ?? null;
  let minimumVersion = data.minimumVersion ?? null;
  let dimension = data.dimension ?? null;
  let bankItemId = data.bankItemId ?? null;
  let bankVersion = data.bankVersion ?? null;
  let intentionCue = data.intentionCue?.trim() || null;
  let intentionAction = data.intentionAction?.trim() || null;
  let intentionObstacle = data.intentionObstacle?.trim() || null;
  let intentionFallback = data.intentionFallback?.trim() || null;
  let daysOfWeek =
    Array.isArray(data.daysOfWeek) && data.daysOfWeek.length > 0
      ? data.daysOfWeek.map(Number)
      : [0, 1, 2, 3, 4, 5, 6];

  if (bankItemId) {
    const bankItem = getHabitBankItem(bankItemId);
    if (!bankItem) {
      throw new ValidationError('Bank item not found', { code: 'BANK_ITEM_NOT_FOUND', status: 400 });
    }
    title = title || bankItem.titleFa;
    doneDefinition = doneDefinition ?? bankItem.doneFa;
    minimumVersion = minimumVersion ?? bankItem.minimumFa;
    dimension = dimension ?? bankItem.dimension;
    bankVersion = bankVersion ?? HABIT_BANK_VERSION;
    intentionCue = intentionCue ?? bankItem.intentionCue ?? null;
    intentionAction = intentionAction ?? bankItem.intentionAction ?? null;
    intentionObstacle = intentionObstacle ?? bankItem.intentionObstacle ?? null;
    intentionFallback = intentionFallback ?? bankItem.intentionFallback ?? null;
    if (!data.daysOfWeek) daysOfWeek = resolveHabitDaysOfWeek(bankItem);
  }

  if (!title) {
    throw new ValidationError('Habit title required');
  }

  const now = isoNow();
  const newHabit: DBGoalHabit = {
    id: targetId || newEntityId('ghabit'),
    userId,
    title,
    doneDefinition,
    minimumVersion,
    bankItemId,
    bankVersion,
    dimension,
    intentionCue,
    intentionAction,
    intentionObstacle,
    intentionFallback,
    daysOfWeek,
    archivedAt: null,
    archivedPeriods: [],
    revision: 1,
    lastClientOperationId: data.clientOperationId ?? null,
    createdAt: now,
    updatedAt: now,
  };

  if (isPrismaAvailable && prisma) {
    try {
      const created = await prisma.goalHabit.create({
        data: {
          id: newHabit.id,
          userId,
          title: newHabit.title,
          doneDefinition: newHabit.doneDefinition,
          minimumVersion: newHabit.minimumVersion,
          bankItemId: newHabit.bankItemId,
          bankVersion: newHabit.bankVersion,
          dimension: newHabit.dimension,
          intentionCue: newHabit.intentionCue,
          intentionAction: newHabit.intentionAction,
          intentionObstacle: newHabit.intentionObstacle,
          intentionFallback: newHabit.intentionFallback,
          daysOfWeek: newHabit.daysOfWeek,
          revision: 1,
          lastClientOperationId: newHabit.lastClientOperationId,
        },
      });
      await linkGoalHabit(userId, { goalId, goalHabitId: created.id, countFrom, clientOperationId: data.clientOperationId });
      return mapHabit(created);
    } catch (e: unknown) {
      if (isPrismaUniqueConflict(e) && targetId) {
        const authoritative = await prisma.goalHabit.findUnique({ where: { id: targetId } });
        if (authoritative && authoritative.userId === userId) {
          await linkGoalHabit(userId, { goalId, goalHabitId: authoritative.id, countFrom });
          return mapHabit(authoritative);
        }
      }
      throw e;
    }
  }

  memoryStore.goalHabits.push(newHabit);
  await linkGoalHabit(userId, { goalId, goalHabitId: newHabit.id, countFrom, clientOperationId: data.clientOperationId });
  return { ...newHabit };
}

export interface UpdateGoalHabitInput {
  clientOperationId?: string;
  title?: string;
  doneDefinition?: string | null;
  minimumVersion?: string | null;
  dimension?: string | null;
  intentionCue?: string | null;
  intentionAction?: string | null;
  intentionObstacle?: string | null;
  intentionFallback?: string | null;
  daysOfWeek?: number[];
  archivedAt?: string | null;
  archivedPeriods?: ArchivePeriod[];
  expectedRevision?: number;
}

export async function updateGoalHabit(
  userId: string,
  habitId: string,
  data: UpdateGoalHabitInput
): Promise<DBGoalHabit> {
  ensureMemoryCollections();
  const current = await getGoalHabitById(userId, habitId);
  if (!current) {
    throw new NotFoundError('Goal habit not found');
  }
  if (data.expectedRevision === undefined) {
    throw new PreconditionRequiredError({ entityType: 'GOAL_HABIT', entityId: habitId });
  }
  if (data.expectedRevision !== current.revision) {
    throw new ConcurrencyConflictError({
      entityType: 'GOAL_HABIT',
      entityId: habitId,
      currentRevision: current.revision,
      expectedRevision: data.expectedRevision,
    });
  }

  // ADR-042 §6: a new weekly plan would reread closed days; it needs a new step.
  if (data.daysOfWeek !== undefined && !sameWeekdays(current.daysOfWeek, data.daysOfWeek)) {
    throw new ValidationError(FROZEN_WEEKDAYS_FA);
  }

  const now = isoNow();
  const trimOrNull = (v: string | null | undefined) => {
    if (v == null) return null;
    const t = String(v).trim();
    return t || null;
  };
  const updated: DBGoalHabit = {
    ...current,
    title: data.title !== undefined ? data.title.trim() : current.title,
    doneDefinition:
      data.doneDefinition !== undefined ? data.doneDefinition : current.doneDefinition ?? null,
    minimumVersion:
      data.minimumVersion !== undefined ? data.minimumVersion : current.minimumVersion ?? null,
    dimension: data.dimension !== undefined ? data.dimension : current.dimension ?? null,
    intentionCue:
      data.intentionCue !== undefined
        ? trimOrNull(data.intentionCue)
        : current.intentionCue ?? null,
    intentionAction:
      data.intentionAction !== undefined
        ? trimOrNull(data.intentionAction)
        : current.intentionAction ?? null,
    intentionObstacle:
      data.intentionObstacle !== undefined
        ? trimOrNull(data.intentionObstacle)
        : current.intentionObstacle ?? null,
    intentionFallback:
      data.intentionFallback !== undefined
        ? trimOrNull(data.intentionFallback)
        : current.intentionFallback ?? null,
    daysOfWeek:
      data.daysOfWeek !== undefined ? data.daysOfWeek.map(Number) : current.daysOfWeek,
    archivedAt:
      data.archivedAt !== undefined ? data.archivedAt : current.archivedAt ?? null,
    archivedPeriods:
      data.archivedPeriods !== undefined
        ? toArchivePeriods(data.archivedPeriods)
        : toArchivePeriods(current.archivedPeriods),
    revision: current.revision + 1,
    lastClientOperationId: data.clientOperationId ?? current.lastClientOperationId ?? null,
    updatedAt: now,
  };

  if (isPrismaAvailable && prisma) {
    const result = await prisma.goalHabit.updateMany({
      where: { id: habitId, userId, revision: data.expectedRevision },
      data: {
        title: updated.title,
        doneDefinition: updated.doneDefinition,
        minimumVersion: updated.minimumVersion,
        dimension: updated.dimension,
        intentionCue: updated.intentionCue,
        intentionAction: updated.intentionAction,
        intentionObstacle: updated.intentionObstacle,
        intentionFallback: updated.intentionFallback,
        daysOfWeek: updated.daysOfWeek,
        archivedAt: updated.archivedAt ? new Date(updated.archivedAt) : null,
        archivedPeriods: (updated.archivedPeriods || []) as unknown as object,
        revision: { increment: 1 },
        lastClientOperationId: updated.lastClientOperationId,
        updatedAt: new Date(updated.updatedAt),
      },
    });
    if (result.count === 0) {
      const latest = await prisma.goalHabit.findFirst({ where: { id: habitId, userId } });
      if (!latest) {
        throw new NotFoundError('Goal habit not found');
      }
      throwRevisionConflict('GOAL_HABIT', habitId, data.expectedRevision, revisionOf(latest));
    }
    const row = await prisma.goalHabit.findFirst({ where: { id: habitId, userId } });
    if (!row) {
      throw new NotFoundError('Goal habit not found');
    }
    return mapHabit(row);
  }

  const idx = memoryStore.goalHabits.findIndex((h) => h.id === habitId && h.userId === userId);
  if (idx < 0) {
    throw new NotFoundError('Goal habit not found');
  }
  const liveRevision = revisionOf(memoryStore.goalHabits[idx]);
  if (liveRevision !== data.expectedRevision) {
    throwRevisionConflict('GOAL_HABIT', habitId, data.expectedRevision, liveRevision);
  }
  const committed: DBGoalHabit = { ...updated, revision: liveRevision + 1 };
  memoryStore.goalHabits[idx] = committed;
  return { ...committed };
}

export async function getUserGoalCheckins(
  userId: string,
  filters?: { goalHabitId?: string; date?: string; from?: string; to?: string }
): Promise<DBGoalCheckin[]> {
  ensureMemoryCollections();
  if (isPrismaAvailable && prisma) {
    const rows = await prisma.goalCheckin.findMany({
      where: {
        userId,
        ...(filters?.goalHabitId ? { goalHabitId: filters.goalHabitId } : {}),
        ...(filters?.date ? { date: filters.date } : {}),
        ...(filters?.from || filters?.to
          ? {
              date: {
                ...(filters.from ? { gte: filters.from } : {}),
                ...(filters.to ? { lte: filters.to } : {}),
              },
            }
          : {}),
      },
      orderBy: { date: 'asc' },
    });
    return rows.map(mapCheckin);
  }

  return memoryStore.goalCheckins
    .filter((c) => {
      if (c.userId !== userId) return false;
      if (filters?.goalHabitId && c.goalHabitId !== filters.goalHabitId) return false;
      if (filters?.date && c.date !== filters.date) return false;
      if (filters?.from && c.date < filters.from) return false;
      if (filters?.to && c.date > filters.to) return false;
      return true;
    })
    .map((c) => ({ ...c, revision: c.revision ?? 1 }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface UpsertGoalCheckinInput {
  id?: string;
  clientOperationId?: string;
  goalHabitId: string;
  date: string;
  state: 'done' | 'missed' | string;
  expectedRevision?: number;
  /** Device logical day of this write (deviceLoggedOnDay); stored only when the row is created. */
  loggedOnDay?: string | null;
}

export async function upsertGoalCheckin(
  userId: string,
  data: UpsertGoalCheckinInput
): Promise<DBGoalCheckin> {
  ensureMemoryCollections();
  const habit = await getGoalHabitById(userId, data.goalHabitId);
  if (!habit) {
    throw new NotFoundError('Goal habit not found');
  }

  const existingList = await getUserGoalCheckins(userId, {
    goalHabitId: data.goalHabitId,
    date: data.date,
  });
  const existing = existingList[0] || null;

  if (existing) {
    if (data.expectedRevision === undefined) {
      throw new PreconditionRequiredError({
        entityType: 'GOAL_CHECKIN',
        entityId: existing.id,
      });
    }
    if (data.expectedRevision !== existing.revision) {
      throw new ConcurrencyConflictError({
        entityType: 'GOAL_CHECKIN',
        entityId: existing.id,
        currentRevision: existing.revision,
        expectedRevision: data.expectedRevision,
      });
    }
    // Idempotent replay via lastClientOperationId
    if (
      data.clientOperationId &&
      existing.lastClientOperationId &&
      existing.lastClientOperationId === data.clientOperationId
    ) {
      return existing;
    }

    const now = isoNow();
    const updated: DBGoalCheckin = {
      ...existing,
      state: data.state,
      revision: existing.revision + 1,
      lastClientOperationId: data.clientOperationId ?? existing.lastClientOperationId ?? null,
      updatedAt: now,
    };

    if (isPrismaAvailable && prisma) {
      const result = await prisma.goalCheckin.updateMany({
        where: { id: existing.id, userId, revision: data.expectedRevision },
        data: {
          state: updated.state,
          revision: { increment: 1 },
          lastClientOperationId: updated.lastClientOperationId,
          updatedAt: new Date(updated.updatedAt),
        },
      });
      if (result.count === 0) {
        const latest = await prisma.goalCheckin.findFirst({
          where: { id: existing.id, userId },
        });
        if (!latest) {
          throw new NotFoundError('Goal checkin not found');
        }
        throwRevisionConflict(
          'GOAL_CHECKIN',
          existing.id,
          data.expectedRevision,
          revisionOf(latest)
        );
      }
      const row = await prisma.goalCheckin.findFirst({
        where: { id: existing.id, userId },
      });
      if (!row) {
        throw new NotFoundError('Goal checkin not found');
      }
      return mapCheckin(row);
    }

    const idx = memoryStore.goalCheckins.findIndex((c) => c.id === existing.id && c.userId === userId);
    if (idx < 0) {
      throw new NotFoundError('Goal checkin not found');
    }
    const liveRevision = revisionOf(memoryStore.goalCheckins[idx]);
    if (liveRevision !== data.expectedRevision) {
      throwRevisionConflict('GOAL_CHECKIN', existing.id, data.expectedRevision, liveRevision);
    }
    const committed: DBGoalCheckin = { ...updated, revision: liveRevision + 1 };
    memoryStore.goalCheckins[idx] = committed;
    return { ...committed };
  }

  const now = isoNow();
  const targetId =
    data.id ||
    (data.clientOperationId ? `gcheck_${userId}_${data.clientOperationId}` : undefined);
  const created: DBGoalCheckin = {
    id: targetId || newEntityId('gcheck'),
    userId,
    goalHabitId: data.goalHabitId,
    date: data.date,
    state: data.state,
    revision: 1,
    lastClientOperationId: data.clientOperationId ?? null,
    createdAt: now,
    updatedAt: now,
  };

  if (isPrismaAvailable && prisma) {
    try {
      const row = await prisma.goalCheckin.create({
        data: {
          id: created.id,
          userId,
          goalHabitId: created.goalHabitId,
          date: created.date,
          state: created.state,
          revision: 1,
          lastClientOperationId: created.lastClientOperationId,
          loggedOnDay: created.loggedOnDay,
        },
      });
      return mapCheckin(row);
    } catch (e: unknown) {
      if (isPrismaUniqueConflict(e)) {
        const authoritative = await prisma.goalCheckin.findFirst({
          where: { goalHabitId: data.goalHabitId, date: data.date, userId },
        });
        if (authoritative) return mapCheckin(authoritative);
      }
      throw e; // fail-closed: PostgreSQL is the only source while active (architecture.md §4)
    }
  }

  memoryStore.goalCheckins.push(created);
  return { ...created };
}

export interface DeleteGoalCheckinInput {
  id?: string;
  clientOperationId?: string;
  goalHabitId: string;
  date: string;
  expectedRevision?: number;
}

/**
 * Revision-checked undo: remove GoalCheckin so the day returns to unlogged.
 * Idempotent when the row is already gone (returns deleted:false, missing:true).
 * Same clientOperationId after a successful delete is treated as success.
 */
export async function deleteGoalCheckin(
  userId: string,
  data: DeleteGoalCheckinInput
): Promise<{ deleted: boolean; missing: boolean; id?: string; revision?: number }> {
  ensureMemoryCollections();

  let existing: DBGoalCheckin | null = null;

  if (isPrismaAvailable && prisma) {
    let row: CheckinRow | null = null;
    if (data.id) {
      row = await prisma.goalCheckin.findFirst({ where: { id: data.id, userId } });
    }
    if (!row) {
      row = await prisma.goalCheckin.findFirst({
        where: { userId, goalHabitId: data.goalHabitId, date: data.date },
      });
    }
    if (!row) {
      // Prisma is the only source while active: a miss stays a miss.
      return { deleted: false, missing: true };
    }
    existing = mapCheckin(row);
  } else {
    if (data.id) {
      existing =
        memoryStore.goalCheckins.find((c) => c.id === data.id && c.userId === userId) || null;
    }
    if (!existing) {
      const list = await getUserGoalCheckins(userId, {
        goalHabitId: data.goalHabitId,
        date: data.date,
      });
      existing = list[0] || null;
    }
    if (!existing) {
      // Idempotent undo: already unlogged on server / other device.
      return { deleted: false, missing: true };
    }
  }

  if (!existing) {
    return { deleted: false, missing: true };
  }

  if (data.expectedRevision === undefined) {
    throw new PreconditionRequiredError({
      entityType: 'GOAL_CHECKIN',
      entityId: existing.id,
    });
  }
  if (data.expectedRevision !== existing.revision) {
    throw new ConcurrencyConflictError({
      entityType: 'GOAL_CHECKIN',
      entityId: existing.id,
      currentRevision: existing.revision,
      expectedRevision: data.expectedRevision,
    });
  }

  if (isPrismaAvailable && prisma) {
    const result = await prisma.goalCheckin.deleteMany({
      where: { id: existing.id, userId, revision: data.expectedRevision },
    });
    if (result.count === 0) {
      const current = await prisma.goalCheckin.findFirst({
        where: { id: existing.id, userId },
      });
      if (!current) {
        return { deleted: false, missing: true, id: existing.id };
      }
      throwRevisionConflict(
        'GOAL_CHECKIN',
        existing.id,
        data.expectedRevision,
        revisionOf(current)
      );
    }
    return { deleted: true, missing: false, id: existing.id, revision: existing.revision };
  }

  const idx = memoryStore.goalCheckins.findIndex(
    (c) => c.id === existing.id && c.userId === userId
  );
  if (idx < 0) {
    return { deleted: false, missing: true, id: existing.id };
  }
  const liveRevision = revisionOf(memoryStore.goalCheckins[idx]);
  if (liveRevision !== data.expectedRevision) {
    throwRevisionConflict('GOAL_CHECKIN', existing.id, data.expectedRevision, liveRevision);
  }
  memoryStore.goalCheckins.splice(idx, 1);
  return { deleted: true, missing: false, id: existing.id, revision: existing.revision };
}

/** Memory-store cascade helper used by deleteUser fallback. */
export async function deleteGoalsForUser(userId: string): Promise<{
  goals: number;
  habits: number;
  checkins: number;
}> {
  ensureMemoryCollections();
  await deleteGoalLinksForUser(userId);
  if (isPrismaAvailable && prisma) {
    // Prisma FK cascade from User handles this; counts for inventory reporting.
    const [checkins, habits, goals] = await Promise.all([
      prisma.goalCheckin.deleteMany({ where: { userId } }),
      prisma.goalHabit.deleteMany({ where: { userId } }),
      prisma.goal.deleteMany({ where: { userId } }),
    ]);
    return { goals: goals.count, habits: habits.count, checkins: checkins.count };
  }

  const beforeG = memoryStore.goals.length;
  const beforeH = memoryStore.goalHabits.length;
  const beforeC = memoryStore.goalCheckins.length;
  memoryStore.goalCheckins = memoryStore.goalCheckins.filter((c) => c.userId !== userId);
  memoryStore.goalHabits = memoryStore.goalHabits.filter((h) => h.userId !== userId);
  memoryStore.goals = memoryStore.goals.filter((g) => g.userId !== userId);
  return {
    goals: beforeG - memoryStore.goals.length,
    habits: beforeH - memoryStore.goalHabits.length,
    checkins: beforeC - memoryStore.goalCheckins.length,
  };
}
