import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineMutation,
  getOfflineQueue,
  clearOfflineQueue,
  buildDedupKey,
} from '../../src/sync/offlineQueue/queueState.js';

describe('S3 offline Goals queue: order, compaction, archive prune', () => {
  const ownerId = 'user-goals-offline-001';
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
  });

  after(() => {
    if (hadWindow) (globalThis as any).window = origWindow;
    else delete (globalThis as any).window;
    if (hadLocalStorage) (globalThis as any).localStorage = origLocalStorage;
    else delete (globalThis as any).localStorage;
  });

  it('builds stable dedup keys for goal/habit/checkin', () => {
    assert.equal(
      buildDedupKey(ownerId, { type: 'CREATE_GOAL', payload: { id: 'g1' } }),
      'goal:create:g1'
    );
    assert.equal(
      buildDedupKey(ownerId, {
        type: 'CREATE_GOAL_HABIT',
        payload: { id: 'h1', goalId: 'g1' },
      }),
      'goal-habit:create:g1:h1'
    );
    assert.equal(
      buildDedupKey(ownerId, {
        type: 'UPSERT_GOAL_CHECKIN',
        payload: { goalHabitId: 'h1', date: '2026-01-05' },
      }),
      'goal-checkin:h1:2026-01-05'
    );
  });

  it('orders goal -> habit -> checkin with parentOperationId links', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL',
      payload: {
        id: 'g1',
        title: 'هدف',
        startDate: '2026-01-01',
        endDate: '2026-01-14',
      },
    });
    const habit = enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL_HABIT',
      payload: { id: 'h1', goalId: 'g1', title: 'عادت' },
    });
    const checkin = enqueueOfflineMutation(ownerId, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', goalId: 'g1', date: '2026-01-05', state: 'done' },
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 3);
    assert.equal(queue[0].type, 'CREATE_GOAL');
    assert.equal(queue[1].type, 'CREATE_GOAL_HABIT');
    assert.equal(queue[2].type, 'UPSERT_GOAL_CHECKIN');
    assert.equal(habit.parentOperationId, queue[0].id);
    assert.equal(checkin.parentOperationId, queue[1].id);
  });

  it('compacts duplicate UPSERT_GOAL_CHECKIN for same habit/date', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', date: '2026-01-05', state: 'done' },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', date: '2026-01-05', state: 'missed' },
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].payload.state, 'missed');
  });

  it('archiving a pending CREATE_GOAL prunes pending children without enqueueing archive', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL',
      payload: { id: 'g1', title: 'هدف', startDate: '2026-01-01', endDate: '2026-01-14' },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL_HABIT',
      payload: { id: 'h1', goalId: 'g1', title: 'عادت' },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', goalId: 'g1', date: '2026-01-05', state: 'done' },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'ARCHIVE_GOAL',
      payload: { id: 'g1', expectedRevision: 1 },
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 0);
  });

  it('DELETE_GOAL_CHECKIN cancels pending create-only UPSERT without enqueueing delete', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', date: '2026-01-05', state: 'done' },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'DELETE_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', date: '2026-01-05', expectedRevision: 1 },
      expectedRevision: 1,
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 0);
  });

  it('DELETE_GOAL_CHECKIN after revisioned UPSERT becomes delete with prior expectedRevision', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: {
        goalHabitId: 'h1',
        date: '2026-01-05',
        state: 'done',
        expectedRevision: 2,
      },
      expectedRevision: 2,
    });
    enqueueOfflineMutation(ownerId, {
      type: 'DELETE_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', date: '2026-01-05', expectedRevision: 3 },
      expectedRevision: 3,
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].type, 'DELETE_GOAL_CHECKIN');
    // Compaction uses the pre-upsert revision so server delete matches current row.
    assert.equal(queue[0].expectedRevision, 2);
  });

  it('UPSERT after DELETE for same day drops delete and keeps upsert', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'DELETE_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', date: '2026-01-05', expectedRevision: 1 },
      expectedRevision: 1,
    });
    enqueueOfflineMutation(ownerId, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: { goalHabitId: 'h1', date: '2026-01-05', state: 'done' },
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].type, 'UPSERT_GOAL_CHECKIN');
    assert.equal(queue[0].payload.state, 'done');
  });

  // Move a step, take it back, move it again, all offline: the local revision climbs by guesses
  // while the server still has the first one.
  for (const [type, key] of [
    ['UPDATE_GOAL', { id: 'g1' }],
    ['UPDATE_GOAL_HABIT', { id: 'h1' }],
    ['UPSERT_GOAL_CHECKIN', { goalHabitId: 'h1', date: '2026-01-05' }],
  ] as const) {
    it(`${type}: unsent edits keep the revision the server has`, () => {
      for (const expectedRevision of [4, 5, 6]) {
        enqueueOfflineMutation(ownerId, { type, payload: { ...key, state: `s${expectedRevision}`, expectedRevision } });
      }
      const queue = getOfflineQueue(ownerId);
      assert.equal(queue.length, 1);
      assert.equal(queue[0].expectedRevision, 4);
      assert.equal(queue[0].payload.state, 's6');
    });
  }

  it('a tick cleared and set again offline updates the row the server still has', () => {
    const day = { goalHabitId: 'h1', date: '2026-01-05' };
    enqueueOfflineMutation(ownerId, { type: 'DELETE_GOAL_CHECKIN', payload: { ...day, expectedRevision: 3 } });
    enqueueOfflineMutation(ownerId, { type: 'UPSERT_GOAL_CHECKIN', payload: { ...day, state: 'done' } });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].expectedRevision, 3);
  });

  it('UPDATE_GOAL compaction keeps latest payload and expectedRevision', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_GOAL',
      payload: { id: 'g1', title: 'الف', expectedRevision: 2 },
      expectedRevision: 2,
    });
    enqueueOfflineMutation(ownerId, {
      type: 'UPDATE_GOAL',
      payload: { id: 'g1', title: 'ب', expectedRevision: 2 },
      expectedRevision: 2,
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].payload.title, 'ب');
    assert.equal(queue[0].expectedRevision, 2);
  });
});
