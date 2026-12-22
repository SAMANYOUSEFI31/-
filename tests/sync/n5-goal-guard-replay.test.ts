/**
 * N5: a goal change made offline carries the device's day, and a refused one (400) is
 * quarantined once, never retried forever.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllReplayLocks,
  replayAccountOfflineQueue,
  getOfflineQueue,
  getQuarantinedItems,
} from '../../src/sync/offlineQueueUtils.js';
import { updateGoalRemote } from '../../src/features/goals/goalsMutations.js';
import type { Goal } from '../../shared/types.js';

const OWNER = 'usr_n5_goal_01';

describe('Offline replay: goal range change', () => {
  const storage: Record<string, string> = {};
  const mockLocalStorage = {
    getItem: (k: string) => storage[k] ?? null,
    setItem: (k: string, v: string) => { storage[k] = String(v); },
    removeItem: (k: string) => { delete storage[k]; },
    clear: () => { for (const k in storage) delete storage[k]; },
    get length() { return Object.keys(storage).length; },
    key: (i: number) => Object.keys(storage)[i] ?? null,
  };
  const originalFetch = globalThis.fetch;
  const goal = { id: 'g1', title: 'هدف', startDate: '2027-01-01', endDate: '2027-02-01', revision: 1 } as Goal;

  before(() => {
    (globalThis as any).localStorage = mockLocalStorage;
    (globalThis as any).window = { localStorage: mockLocalStorage };
  });
  after(() => {
    globalThis.fetch = originalFetch;
  });
  beforeEach(() => {
    for (const k in storage) delete storage[k];
    clearAllReplayLocks();
  });

  it('sends the day of the change and quarantines a 400 once', async () => {
    globalThis.fetch = (async () => { throw new TypeError('offline'); }) as typeof fetch;
    const next = await updateGoalRemote({ ownerId: OWNER, authToken: 't' }, goal, {
      startDate: '2027-01-05',
      clientLogicalToday: '2027-01-10',
    });
    assert.equal('clientLogicalToday' in next, false);
    assert.equal(getOfflineQueue(OWNER).length, 1);

    const bodies: any[] = [];
    globalThis.fetch = (async (_url: any, opts: any) => {
      bodies.push(JSON.parse(opts?.body || '{}'));
      return new Response(JSON.stringify({ code: 'VALIDATION_ERROR', messageFa: 'x' }), { status: 400 });
    }) as typeof fetch;
    await replayAccountOfflineQueue({ activeAccountId: OWNER, authToken: 't' });
    await replayAccountOfflineQueue({ activeAccountId: OWNER, authToken: 't' });

    assert.equal(bodies.length, 1);
    assert.equal(bodies[0].clientLogicalToday, '2027-01-10');
    assert.equal(getOfflineQueue(OWNER).length, 0);
    assert.equal(getQuarantinedItems(OWNER).length, 1);
  });
});
