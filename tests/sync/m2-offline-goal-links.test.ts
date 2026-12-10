/**
 * M2 (ADR-024): link / unlink in the offline queue — ordering, Undo before sync, replay
 * order and endpoints, archive prune that never drops a habit shared with another goal.
 */
import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineMutation,
  getOfflineQueue,
  clearOfflineQueue,
  buildDedupKey,
} from '../../src/sync/offlineQueue/queueState.js';
import { replayAccountOfflineQueue } from '../../src/sync/offlineQueue/replay.js';

describe('M2 offline queue: goal links', () => {
  const ownerId = 'user-m2-offline-links';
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

  const link = (goalId: string, goalHabitId: string, countFrom = '2026-03-12') => ({
    type: 'LINK_GOAL_HABIT' as const,
    payload: { goalId, goalHabitId, countFrom },
  });
  const unlink = (goalId: string, goalHabitId: string, unlinkedOn = '2026-03-12') => ({
    type: 'UNLINK_GOAL_HABIT' as const,
    payload: { goalId, goalHabitId, unlinkedOn },
  });

  it('link and unlink of the same pair share one dedup key', () => {
    assert.equal(buildDedupKey(ownerId, link('g1', 'h1')), 'goal-habit-link:g1:h1');
    assert.equal(buildDedupKey(ownerId, unlink('g1', 'h1')), 'goal-habit-link:g1:h1');
    assert.equal(
      buildDedupKey(ownerId, { type: 'LINK_GOAL_PILLAR', payload: { goalId: 'g1', pillarKey: 'workout' } }),
      'goal-pillar-link:g1:workout'
    );
  });

  it('a link waits for the pending goal and habit it needs (parentOperationId)', () => {
    const goal = enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL',
      payload: { id: 'g2', title: 'انرژی', startDate: '2026-03-10', endDate: '2026-04-10' },
    });
    const l = enqueueOfflineMutation(ownerId, link('g2', 'h1'));
    assert.equal(l.parentOperationId, goal.id);
  });

  it('Undo before sync: link then unlink of the same pair cancels both', () => {
    enqueueOfflineMutation(ownerId, link('g1', 'h1'));
    enqueueOfflineMutation(ownerId, unlink('g1', 'h1'));
    assert.equal(getOfflineQueue(ownerId).length, 0);
  });

  it('Undo before sync: unlink then same-day link cancels both', () => {
    enqueueOfflineMutation(ownerId, unlink('g1', 'h1', '2026-03-12'));
    enqueueOfflineMutation(ownerId, link('g1', 'h1', '2026-03-12'));
    assert.equal(getOfflineQueue(ownerId).length, 0);
  });

  it('unlink then a later-day re-link keeps both in order (the gap must reach the server)', () => {
    enqueueOfflineMutation(ownerId, unlink('g1', 'h1', '2026-03-12'));
    enqueueOfflineMutation(ownerId, link('g1', 'h1', '2026-03-15'));
    assert.deepEqual(getOfflineQueue(ownerId).map((i) => i.type), ['UNLINK_GOAL_HABIT', 'LINK_GOAL_HABIT']);
  });

  it('archiving a goal never prunes a pending habit that another goal links to', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'CREATE_GOAL_HABIT',
      payload: { id: 'h9', goalId: 'g1', title: 'ورزش' },
    });
    enqueueOfflineMutation(ownerId, link('g2', 'h9'));
    enqueueOfflineMutation(ownerId, {
      type: 'ARCHIVE_GOAL',
      payload: { id: 'g1', expectedRevision: 1 },
    });
    const types = getOfflineQueue(ownerId).map((i) => i.type);
    assert.ok(types.includes('CREATE_GOAL_HABIT'), 'shared habit create must survive');
    assert.ok(types.includes('LINK_GOAL_HABIT'));
  });

  it('replays link/unlink in order to the M2 endpoints; unlink 404 is idempotent success', async () => {
    enqueueOfflineMutation(ownerId, link('g1', 'h1', '2026-03-12'));
    enqueueOfflineMutation(ownerId, unlink('g2', 'h1', '2026-03-12'));
    enqueueOfflineMutation(ownerId, {
      type: 'LINK_GOAL_PILLAR',
      payload: { goalId: 'g1', pillarKey: 'workout', countFrom: '2026-03-12' },
    });
    const calls: Array<{ url: string; method: string; body: any }> = [];
    const fetchFn = async (url: string, init: any) => {
      calls.push({ url, method: init.method, body: JSON.parse(init.body) });
      const status = url.endsWith('/unlink') ? 404 : 200;
      return {
        ok: status < 300,
        status,
        json: async () => ({}),
        clone() {
          return this;
        },
      } as any;
    };
    const result = await replayAccountOfflineQueue({
      activeAccountId: ownerId,
      authToken: 't',
      fetchFn: fetchFn as any,
      force: true,
    });
    assert.deepEqual(
      calls.map((c) => `${c.method} ${c.url}`),
      ['PUT /api/goal-habit-links', 'POST /api/goal-habit-links/unlink', 'PUT /api/goal-pillar-links']
    );
    assert.deepEqual(Object.keys(calls[0].body).sort(), ['clientOperationId', 'countFrom', 'goalHabitId', 'goalId']);
    assert.deepEqual(Object.keys(calls[1].body).sort(), ['clientOperationId', 'goalHabitId', 'goalId', 'unlinkedOn']);
    assert.equal(result.syncedCount, 3);
    assert.equal(getOfflineQueue(ownerId).length, 0);
  });
});
