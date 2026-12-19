import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  memoryStore,
  setPrismaState,
  createGoal,
  createGoalHabit,
  updateGoal,
  updateGoalHabit,
  upsertGoalCheckin,
  deleteGoalCheckin,
  getGoalById,
  getGoalHabitById,
  getUserGoalCheckins,
} from '../../server/db/index.js';
import { PRODUCT_LIMITS } from '../../shared/config/limits.js';

const userId = 'user-wave-12-goals';

function resetMemory() {
  memoryStore.goals = [];
  memoryStore.goalHabits = [];
  memoryStore.goalCheckins = [];
  memoryStore.goalHabitLinks = [];
  memoryStore.goalPillarLinks = [];
}

function isConflict(err: unknown): boolean {
  const e = err as { name?: string; code?: string };
  return e?.name === 'ConcurrencyConflictError' || e?.code === 'CONFLICT';
}

async function settlePair<T>(a: Promise<T>, b: Promise<T>) {
  const results = await Promise.allSettled([a, b]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  return { results, fulfilled, rejected };
}

type Row = Record<string, unknown>;

function matchesWhere(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
      const nested = value as Row;
      if ('gte' in nested || 'lte' in nested) {
        const current = String(row[key] ?? '');
        if (typeof nested.gte === 'string' && current < nested.gte) return false;
        if (typeof nested.lte === 'string' && current > nested.lte) return false;
        return true;
      }
    }
    return row[key] === value;
  });
}

function applyData(row: Row, data: Row) {
  for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === 'object' && value !== null && 'increment' in (value as Row)) {
      row[key] = Number(row[key] ?? 0) + Number((value as { increment: number }).increment);
    } else {
      row[key] = value;
    }
  }
}

function makeTable(rows: Row[]) {
  return {
    findMany: async ({ where, orderBy }: { where?: Row; orderBy?: Record<string, string> } = {}) => {
      let out = rows.filter((row) => matchesWhere(row, where)).map((row) => ({ ...row }));
      if (orderBy?.createdAt === 'asc') {
        out = out.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      }
      if (orderBy?.date === 'asc') {
        out = out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      }
      return out;
    },
    findFirst: async ({ where }: { where?: Row } = {}) => {
      const row = rows.find((item) => matchesWhere(item, where));
      return row ? { ...row } : null;
    },
    findUnique: async ({ where }: { where: { id: string } }) => {
      const row = rows.find((item) => item.id === where.id);
      return row ? { ...row } : null;
    },
    create: async ({ data }: { data: Row }) => {
      const now = new Date();
      const row: Row = {
        createdAt: now,
        updatedAt: now,
        revision: 1,
        ...data,
      };
      rows.push(row);
      return { ...row };
    },
    updateMany: async ({ where, data }: { where?: Row; data: Row }) => {
      let count = 0;
      for (const row of rows) {
        if (!matchesWhere(row, where)) continue;
        applyData(row, data);
        count += 1;
      }
      return { count };
    },
    deleteMany: async ({ where }: { where?: Row } = {}) => {
      const before = rows.length;
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (matchesWhere(rows[i], where)) rows.splice(i, 1);
      }
      return { count: before - rows.length };
    },
  };
}

function makeGoalsPrismaFake() {
  const goals: Row[] = [];
  const habits: Row[] = [];
  const checkins: Row[] = [];
  const habitLinks: Row[] = [];
  return {
    goal: makeTable(goals),
    goalHabit: makeTable(habits),
    goalCheckin: makeTable(checkins),
    goalHabitLink: makeTable(habitLinks),
    goalPillarLink: makeTable([]),
  };
}

describe('Wave 1.2 goals atomic revision, idempotency, Prisma miss', () => {
  beforeEach(() => {
    setPrismaState(null, false);
    resetMemory();
  });

  afterEach(() => {
    setPrismaState(null, false);
    resetMemory();
  });

  it('concurrent updateGoal with the same expectedRevision yields one success and one 409', async () => {
    const goal = await createGoal(userId, {
      title: 'هدف همزمان',
      startDate: '2026-01-01',
      endDate: '2026-01-14',
    });

    const { fulfilled, rejected } = await settlePair(
      updateGoal(userId, goal.id, { title: 'نویسنده الف', expectedRevision: 1 }),
      updateGoal(userId, goal.id, { title: 'نویسنده ب', expectedRevision: 1 })
    );

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(isConflict((rejected[0] as PromiseRejectedResult).reason), true);
    const current = await getGoalById(userId, goal.id);
    assert.equal(current?.revision, 2);
  });

  it('concurrent updateGoalHabit with the same expectedRevision yields one success and one 409', async () => {
    const goal = await createGoal(userId, {
      title: 'هدف عادت',
      startDate: '2026-01-01',
      endDate: '2026-01-14',
    });
    const habit = await createGoalHabit(userId, goal.id, { title: 'عادت همزمان' });

    const { fulfilled, rejected } = await settlePair(
      updateGoalHabit(userId, habit.id, { title: 'عادت الف', expectedRevision: 1 }),
      updateGoalHabit(userId, habit.id, { title: 'عادت ب', expectedRevision: 1 })
    );

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(isConflict((rejected[0] as PromiseRejectedResult).reason), true);
    const current = await getGoalHabitById(userId, habit.id);
    assert.equal(current?.revision, 2);
  });

  it('concurrent upsertGoalCheckin with the same expectedRevision yields one success and one 409', async () => {
    const goal = await createGoal(userId, {
      title: 'هدف چک‌این',
      startDate: '2026-01-01',
      endDate: '2026-01-14',
    });
    const habit = await createGoalHabit(userId, goal.id, { title: 'عادت چک‌این' });
    await upsertGoalCheckin(userId, {
      goalHabitId: habit.id,
      date: '2026-01-05',
      state: 'done',
    });

    const { fulfilled, rejected } = await settlePair(
      upsertGoalCheckin(userId, {
        goalHabitId: habit.id,
        date: '2026-01-05',
        state: 'missed',
        expectedRevision: 1,
        clientOperationId: 'op-a',
      }),
      upsertGoalCheckin(userId, {
        goalHabitId: habit.id,
        date: '2026-01-05',
        state: 'done',
        expectedRevision: 1,
        clientOperationId: 'op-b',
      })
    );

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(isConflict((rejected[0] as PromiseRejectedResult).reason), true);
    const rows = await getUserGoalCheckins(userId, { goalHabitId: habit.id, date: '2026-01-05' });
    assert.equal(rows[0]?.revision, 2);
  });

  it('stale deleteGoalCheckin after a concurrent revision bump returns 409 and keeps the row', async () => {
    const goal = await createGoal(userId, {
      title: 'هدف حذف',
      startDate: '2026-01-01',
      endDate: '2026-01-14',
    });
    const habit = await createGoalHabit(userId, goal.id, { title: 'عادت حذف' });
    await upsertGoalCheckin(userId, {
      goalHabitId: habit.id,
      date: '2026-01-06',
      state: 'done',
    });
    await upsertGoalCheckin(userId, {
      goalHabitId: habit.id,
      date: '2026-01-06',
      state: 'missed',
      expectedRevision: 1,
    });

    await assert.rejects(
      () =>
        deleteGoalCheckin(userId, {
          goalHabitId: habit.id,
          date: '2026-01-06',
          expectedRevision: 1,
        }),
      (err: unknown) => isConflict(err)
    );
    const rows = await getUserGoalCheckins(userId, { goalHabitId: habit.id, date: '2026-01-06' });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.revision, 2);
  });

  it('createGoal retry after the last allowed item returns the prior row, not LIMIT_EXCEEDED', async () => {
    const limits = { ...PRODUCT_LIMITS, maxGoals: 1 };
    const first = await createGoal(userId, {
      title: 'آخرین هدف',
      startDate: '2026-01-01',
      endDate: '2026-01-07',
      clientOperationId: 'op-goal-last',
      limits,
    });
    const retry = await createGoal(userId, {
      title: 'آخرین هدف',
      startDate: '2026-01-01',
      endDate: '2026-01-07',
      clientOperationId: 'op-goal-last',
      limits,
    });
    assert.equal(retry.id, first.id);
    await assert.rejects(
      () =>
        createGoal(userId, {
          title: 'هدف تازه',
          startDate: '2026-02-01',
          endDate: '2026-02-07',
          clientOperationId: 'op-goal-new',
          limits,
        }),
      (err: { code?: string }) => err.code === 'LIMIT_EXCEEDED'
    );
  });

  it('createGoalHabit retry after the last allowed item returns the prior row, not LIMIT_EXCEEDED', async () => {
    const goal = await createGoal(userId, {
      title: 'هدف سقف عادت',
      startDate: '2026-01-01',
      endDate: '2026-01-14',
    });
    const limits = { ...PRODUCT_LIMITS, maxHabitsPerGoal: 1 };
    const first = await createGoalHabit(userId, goal.id, {
      title: 'آخرین عادت',
      clientOperationId: 'op-habit-last',
      limits,
    });
    const retry = await createGoalHabit(userId, goal.id, {
      title: 'آخرین عادت',
      clientOperationId: 'op-habit-last',
      limits,
    });
    assert.equal(retry.id, first.id);
    await assert.rejects(
      () =>
        createGoalHabit(userId, goal.id, {
          title: 'عادت تازه',
          clientOperationId: 'op-habit-new',
          limits,
        }),
      (err: { code?: string }) => err.code === 'LIMIT_EXCEEDED'
    );
  });

  it('Prisma concurrent updateGoal uses revision in the write and returns 409 to the loser', async () => {
    const fake = makeGoalsPrismaFake();
    setPrismaState(fake, true);

    const goal = await createGoal(userId, {
      title: 'هدف پریزما',
      startDate: '2026-01-01',
      endDate: '2026-01-14',
    });

    const { fulfilled, rejected } = await settlePair(
      updateGoal(userId, goal.id, { title: 'پریزما الف', expectedRevision: 1 }),
      updateGoal(userId, goal.id, { title: 'پریزما ب', expectedRevision: 1 })
    );

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(isConflict((rejected[0] as PromiseRejectedResult).reason), true);
    const current = await getGoalById(userId, goal.id);
    assert.equal(current?.revision, 2);
  });

  it('deleteGoalCheckin with Prisma active does not fall back to memoryStore on a miss', async () => {
    memoryStore.goalCheckins = [
      {
        id: 'leaked-checkin',
        userId,
        goalHabitId: 'habit-leak',
        date: '2026-01-05',
        state: 'done',
        revision: 1,
        lastClientOperationId: null,
        createdAt: '2026-01-05T00:00:00.000Z',
        updatedAt: '2026-01-05T00:00:00.000Z',
      },
    ];
    setPrismaState(
      {
        goalCheckin: {
          findFirst: async () => null,
          deleteMany: async () => ({ count: 0 }),
        },
      },
      true
    );

    const result = await deleteGoalCheckin(userId, {
      id: 'leaked-checkin',
      goalHabitId: 'habit-leak',
      date: '2026-01-05',
      expectedRevision: 1,
    });

    assert.equal(result.deleted, false);
    assert.equal(result.missing, true);
    assert.equal(memoryStore.goalCheckins.length, 1);
    assert.equal(memoryStore.goalCheckins[0]?.id, 'leaked-checkin');
  });
});
