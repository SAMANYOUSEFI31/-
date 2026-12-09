import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineMutation,
  getOfflineQueue,
  clearOfflineQueue,
  buildDedupKey,
} from '../../src/sync/offlineQueue/queueState.js';

describe('S2 offline CREATE_REVIEW queue rules', () => {
  const ownerId = 'user-review-offline-001';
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
    if (hadWindow) {
      (globalThis as any).window = origWindow;
    } else {
      delete (globalThis as any).window;
    }
    if (hadLocalStorage) {
      (globalThis as any).localStorage = origLocalStorage;
    } else {
      delete (globalThis as any).localStorage;
    }
  });

  it('enqueues CREATE_REVIEW with stable dedup key', () => {
    const payload = {
      id: 'review-1',
      scope: 'weekly',
      cycleId: 'cycle-a',
      periodStart: '2026-09-01',
      periodEnd: '2026-09-07',
      decision: 'continue',
      note: 'یادداشت محلی',
    };
    const item = enqueueOfflineMutation(ownerId, {
      type: 'CREATE_REVIEW',
      payload,
    });
    assert.equal(item.type, 'CREATE_REVIEW');
    assert.equal(item.payload.scope, 'weekly');
    assert.equal(item.persisted, true);
    assert.equal(
      buildDedupKey(ownerId, { type: 'CREATE_REVIEW', payload }),
      `review:create:weekly:2026-09-01:2026-09-07:review-1`
    );
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
  });

  it('compacts duplicate CREATE_REVIEW for same window', () => {
    enqueueOfflineMutation(ownerId, {
      type: 'CREATE_REVIEW',
      payload: {
        id: 'review-1',
        scope: 'weekly',
        cycleId: 'cycle-a',
        periodStart: '2026-09-01',
        periodEnd: '2026-09-07',
        decision: 'continue',
      },
    });
    enqueueOfflineMutation(ownerId, {
      type: 'CREATE_REVIEW',
      payload: {
        id: 'review-1',
        scope: 'weekly',
        cycleId: 'cycle-a',
        periodStart: '2026-09-01',
        periodEnd: '2026-09-07',
        decision: 'adjust',
        note: 'بازتنظیم',
      },
    });
    const queue = getOfflineQueue(ownerId);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].payload.decision, 'adjust');
    assert.equal(queue[0].payload.note, 'بازتنظیم');
  });
});
