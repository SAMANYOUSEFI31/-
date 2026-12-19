import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineMutation,
  enqueueDurableDailyLogWriteAhead,
  enqueueDurableCycleWriteAhead,
  getOfflineQueue,
  clearOfflineQueue,
  markQueueItemInFlight,
  parseSafeConflictDetails,
  recordClientConflict,
  getClientConflicts,
  clearClientConflicts,
  getQuarantinedItems,
  clearQuarantine,
} from '../../src/sync/offlineQueue/queueState.js';
import {
  clearAllReplayLocks,
  resetRuntimeInFlightState,
} from '../../src/sync/offlineQueue/replayLock.js';
import {
  replayAccountOfflineQueue,
  syncConfirmedEntitiesToLocalStorage,
} from '../../src/sync/offlineQueue/replay.js';
import { getScopedStorageKey } from '../../src/sync/storageCore.js';

describe('Wave 1.3 offline queue durability and replay', () => {
  const ownerId = 'user-wave-1-3';
  const storageMock: Record<string, string> = {};
  const hadWindow = 'window' in globalThis;
  const origWindow = (globalThis as any).window;
  const hadLocalStorage = 'localStorage' in globalThis;
  const origLocalStorage = (globalThis as any).localStorage;

  beforeEach(() => {
    for (const k in storageMock) delete storageMock[k];
    (globalThis as any).window = {
      localStorage: {
        getItem: (key: string) => storageMock[key] ?? null,
        setItem: (key: string, val: string) => {
          storageMock[key] = String(val);
        },
        removeItem: (key: string) => {
          delete storageMock[key];
        },
      },
    };
    (globalThis as any).localStorage = (globalThis as any).window.localStorage;
    clearOfflineQueue(ownerId);
    clearClientConflicts(ownerId);
    clearQuarantine(ownerId);
    clearAllReplayLocks();
    resetRuntimeInFlightState();
  });

  after(() => {
    if (hadWindow) (globalThis as any).window = origWindow;
    else delete (globalThis as any).window;
    if (hadLocalStorage) (globalThis as any).localStorage = origLocalStorage;
    else delete (globalThis as any).localStorage;
  });

  const jsonResponse = (status: number, body: any) =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      clone() {
        return this;
      },
    }) as any;

  it('records confirmedRevisions so a chained offline UPDATE_GOAL uses the fresh revision', async () => {
    const first = enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_GOAL',
      payload: { id: 'g1', title: 'اول', expectedRevision: 1 },
      expectedRevision: 1,
    });
    markQueueItemInFlight(ownerId, first.id, true);
    enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_GOAL',
      payload: { id: 'g1', meaning: 'دوم', expectedRevision: 1 },
      expectedRevision: 1,
    });
    markQueueItemInFlight(ownerId, first.id, false);

    const bodies: any[] = [];
    const fetchFn = async (_url: string, init: any) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      const revision = body.expectedRevision === 1 ? 2 : 3;
      return jsonResponse(200, {
        id: 'g1',
        title: body.title || 'اول',
        meaning: body.meaning ?? null,
        startDate: '2026-01-01',
        endDate: '2026-01-14',
        status: 'active',
        revision,
      });
    };

    const result = await replayAccountOfflineQueue({
      activeAccountId: ownerId,
      authToken: 't',
      fetchFn: fetchFn as any,
      force: true,
    });

    assert.equal(result.syncedCount, 2);
    assert.equal(bodies.length, 2);
    assert.equal(bodies[0].expectedRevision, 1);
    assert.equal(bodies[1].expectedRevision, 2);
    assert.equal(getOfflineQueue(ownerId).length, 0);
    assert.equal(getClientConflicts(ownerId).length, 0);
  });

  it('purges logs of a deleted cycle and applies GOAL_CHECKIN_DELETED in local cache', async () => {
    const scopedKey = getScopedStorageKey(ownerId);
    storageMock[scopedKey] = JSON.stringify({
      cycles: [
        { id: 'cycle-gone', title: 'حذف', startDate: '2026-01-01', endDate: '2026-01-30', revision: 1 },
        { id: 'cycle-keep', title: 'بماند', startDate: '2026-02-01', endDate: '2026-03-02', revision: 1 },
      ],
      logs: [
        { date: '2026-01-02', cycleId: 'cycle-gone', wakeUp: true },
        { date: '2026-02-02', cycleId: 'cycle-keep', wakeUp: true },
      ],
      goals: [{ id: 'g-keep', title: 'هدف' }],
      goalHabits: [{ id: 'h1', title: 'عادت' }],
      goalCheckins: [
        { id: 'c1', goalHabitId: 'h1', date: '2026-01-02', state: 'done', revision: 1 },
        { id: 'c2', goalHabitId: 'h1', date: '2026-01-03', state: 'missed', revision: 1 },
      ],
    });

    enqueueOfflineMutation(ownerId, {
      type: 'DELETE_CYCLE',
      payload: { id: 'cycle-gone', expectedRevision: 1 },
      expectedRevision: 1,
    });
    enqueueOfflineMutation(ownerId, {
      type: 'DELETE_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', date: '2026-01-02', expectedRevision: 1 },
      expectedRevision: 1,
    });

    const fetchFn = async (url: string) => {
      if (String(url).includes('/api/cycles/')) return jsonResponse(200, { deleted: true });
      return jsonResponse(200, { deleted: true, missing: false, id: 'c1', revision: 2 });
    };

    const result = await replayAccountOfflineQueue({
      activeAccountId: ownerId,
      authToken: 't',
      fetchFn: fetchFn as any,
      force: true,
    });
    assert.equal(result.syncedCount, 2);

    const parsed = JSON.parse(storageMock[scopedKey]);
    assert.deepEqual(
      parsed.cycles.map((c: any) => c.id),
      ['cycle-keep']
    );
    assert.deepEqual(
      parsed.logs.map((l: any) => l.cycleId),
      ['cycle-keep']
    );
    assert.equal(parsed.goalCheckins.length, 1);
    assert.equal(parsed.goalCheckins[0].date, '2026-01-03');
  });

  it('applies GOAL_DELETED and GOAL_HABIT_DELETED when those cache arrays exist', () => {
    const scopedKey = getScopedStorageKey(ownerId);
    storageMock[scopedKey] = JSON.stringify({
      cycles: [],
      logs: [],
      goals: [
        { id: 'g-gone', title: 'رفته' },
        { id: 'g-keep', title: 'مانده' },
      ],
      goalHabits: [
        { id: 'h-gone', goalId: 'g-gone', title: 'عادت رفته' },
        { id: 'h-keep', goalId: 'g-keep', title: 'عادت مانده' },
      ],
      goalCheckins: [
        { id: 'c-gone', goalHabitId: 'h-gone', date: '2026-01-02', state: 'done' },
        { id: 'c-keep', goalHabitId: 'h-keep', date: '2026-01-02', state: 'done' },
      ],
    });

    const confirmed = new Map<string, any>();
    confirmed.set('GOAL_DELETED:g-gone', true);
    confirmed.set('GOAL_HABIT_DELETED:h-gone', true);
    syncConfirmedEntitiesToLocalStorage(ownerId, confirmed);

    const parsed = JSON.parse(storageMock[scopedKey]);
    assert.deepEqual(
      parsed.goals.map((g: any) => g.id),
      ['g-keep']
    );
    assert.deepEqual(
      parsed.goalHabits.map((h: any) => h.id),
      ['h-keep']
    );
    assert.deepEqual(
      parsed.goalCheckins.map((c: any) => c.id),
      ['c-keep']
    );
  });

  it('drops UPDATE_LOG after DELETE_CYCLE before Rule 1 compaction and keeps durable enqueue successful', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_LOG',
      payload: {
        cycleId: 'cycle-1',
        date: '2026-01-02',
        wakeUp: true,
        workout: false,
        study: false,
        journal: false,
        hardTask: false,
        specialMission: false,
      },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'DELETE_CYCLE',
      payload: { id: 'cycle-1' },
    });

    const durable = enqueueDurableDailyLogWriteAhead(ownerId, {
      type: 'UPDATE_LOG',
      payload: {
        cycleId: 'cycle-1',
        date: '2026-01-02',
        wakeUp: false,
        workout: false,
        study: false,
        journal: false,
        hardTask: false,
        specialMission: false,
      },
    });
    assert.equal(durable.success, true);
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].type, 'DELETE_CYCLE');

    const cycleDurable = enqueueDurableCycleWriteAhead(ownerId, {
      type: 'UPDATE_CYCLE',
      payload: { id: 'cycle-1', title: 'نباید زنده شود' },
    });
    assert.equal(cycleDurable.success, true);
    assert.equal(getOfflineQueue(ownerId).length, 1);
  });

  it('merges UPDATE_GOAL patches, keeps explicit null, and ignores undefined', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_GOAL',
      payload: { id: 'g1', title: 'الف', meaning: 'معنا', expectedRevision: 2 },
      expectedRevision: 2,
    });
    enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_GOAL',
      payload: { id: 'g1', title: 'ب', meaning: null, dimension: undefined, expectedRevision: 2 },
      expectedRevision: 2,
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].payload.title, 'ب');
    assert.equal(queue[0].payload.meaning, null);
    assert.equal(queue[0].payload.dimension, undefined);
  });

  it('merges UPDATE_GOAL_HABIT patches without dropping earlier fields', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_GOAL_HABIT',
      payload: { id: 'h1', title: 'عادت', doneDefinition: 'انجام', expectedRevision: 1 },
      expectedRevision: 1,
    });
    enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_GOAL_HABIT',
      payload: { id: 'h1', minimumVersion: null, expectedRevision: 1 },
      expectedRevision: 1,
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].payload.title, 'عادت');
    assert.equal(queue[0].payload.doneDefinition, 'انجام');
    assert.equal(queue[0].payload.minimumVersion, null);
  });

  it('prunes CREATE_REVIEW when DELETE_CYCLE is queued for the same cycle', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'CREATE_REVIEW',
      payload: {
        id: 'rev-1',
        scope: 'cycle_end',
        cycleId: 'cycle-1',
        periodStart: '2026-01-01',
        periodEnd: '2026-01-30',
      },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'DELETE_CYCLE',
      payload: { id: 'cycle-1' },
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].type, 'DELETE_CYCLE');
  });

  it('does not compact UPDATE_PROFILE over an in-flight profile write', () => {
    const first = enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_PROFILE',
      payload: { name: 'اول' },
    });
    markQueueItemInFlight(ownerId, first.id, true);
    enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_PROFILE',
      payload: { name: 'دوم' },
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 2);
    assert.equal(queue[0].payload.name, 'اول');
    assert.equal(queue[1].payload.name, 'دوم');
  });

  it('quarantines recursive parentOperationId descendants only on permanent 403', async () => {
    const goal = enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL',
      payload: { id: 'g1', title: 'هدف', startDate: '2026-01-01', endDate: '2026-01-14' },
    });
    const habit = enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL_HABIT',
      payload: { id: 'h1', goalId: 'g1', title: 'عادت' },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', goalId: 'g1', date: '2026-01-05', state: 'done' },
    });
    assert.equal(habit.parentOperationId, goal.id);

    const fetchFn = async () => jsonResponse(403, { code: 'FORBIDDEN' });
    const result = await replayAccountOfflineQueue({
      activeAccountId: ownerId,
      authToken: 't',
      fetchFn: fetchFn as any,
      force: true,
    });
    assert.equal(result.failedCount, 1);
    assert.equal(getOfflineQueue(ownerId).length, 0);
    const quarantined = getQuarantinedItems(ownerId).flatMap((g) => g.items);
    assert.equal(quarantined.length, 3);
  });

  it('does not cascade parentOperationId quarantine on 409', async () => {
    enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL',
      payload: { id: 'g1', title: 'هدف', startDate: '2026-01-01', endDate: '2026-01-14' },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL_HABIT',
      payload: { id: 'h1', goalId: 'g1', title: 'عادت' },
    });

    const fetchFn = async (url: string) => {
      if (String(url) === '/api/goals') {
        return jsonResponse(409, {
          code: 'CONFLICT',
          currentRevision: 2,
          expectedRevision: 1,
        });
      }
      return jsonResponse(201, {
        id: 'h1',
        goalId: 'g1',
        title: 'عادت',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        revision: 1,
      });
    };

    const result = await replayAccountOfflineQueue({
      activeAccountId: ownerId,
      authToken: 't',
      fetchFn: fetchFn as any,
      force: true,
    });
    assert.equal(result.failedCount, 1);
    assert.equal(result.syncedCount, 1);
    assert.equal(getOfflineQueue(ownerId).length, 0);
    const conflicts = getClientConflicts(ownerId);
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].entityType, 'GOAL');
  });

  it('parses GOAL, GOAL_HABIT, GOAL_CHECKIN and USER_PROFILE conflict types', () => {
    assert.equal(parseSafeConflictDetails(409, {}, 'GOAL', 'g1').entityType, 'GOAL');
    assert.equal(parseSafeConflictDetails(409, {}, 'UPDATE_GOAL', 'g1').entityType, 'GOAL');
    assert.equal(parseSafeConflictDetails(428, {}, 'GOAL_HABIT', 'h1').entityType, 'GOAL_HABIT');
    assert.equal(parseSafeConflictDetails(409, {}, 'GOAL_CHECKIN', 'h1:2026-01-02').entityType, 'GOAL_CHECKIN');
    assert.equal(parseSafeConflictDetails(409, {}, 'USER_PROFILE', ownerId).entityType, 'USER_PROFILE');
    assert.equal(parseSafeConflictDetails(409, { entityType: 'CYCLE' }, 'GOAL', 'g1').entityType, 'GOAL');

    const recorded = recordClientConflict(ownerId, {
      mutationType: 'UPDATE_PROFILE',
      entityType: 'USER_PROFILE',
      entityId: ownerId,
      statusCode: 409,
    });
    assert.notEqual(recorded, 'ALREADY_RECORDED');
    assert.equal((recorded as any).entityType, 'USER_PROFILE');
  });
});
