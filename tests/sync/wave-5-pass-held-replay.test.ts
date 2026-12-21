/**
 * ADR-040, data safety: a queued season create that the pass gate refuses (402) during offline
 * replay is held on the device with its dependents, never dropped; the rest of the queue keeps
 * flowing; after a purchase the held writes go back into the queue in their original order.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllReplayLocks,
  enqueueOfflineMutation,
  replayAccountOfflineQueue,
  getOfflineQueue,
  getQuarantinedItems,
  requeuePassHeldItems,
  classifyReplayResponse,
} from '../../src/sync/offlineQueueUtils.js';
import { replayQuarantineOutcome, REPLAY_QUARANTINE_COPY } from '../../src/sync/directMutationUtils.js';

const OWNER = 'usr_pass_held_01';
const OTHER = 'usr_pass_held_02';

describe('Offline replay: 402 PASS_REQUIRED holds, never drops', () => {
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

  it('402 is its own classification, shown as "held", not "rejected"', () => {
    assert.equal(classifyReplayResponse(402, 'CREATE_CYCLE'), 'PASS_REQUIRED');
    const outcome = replayQuarantineOutcome({ type: 'CREATE_CYCLE', classification: 'PASS_REQUIRED', payload: {} });
    assert.equal(outcome.notice, 'passHeld');
    assert.match(REPLAY_QUARANTINE_COPY.passHeld, /گذرنامه/);
  });

  it('holds the create and its day, sends the unrelated day, and re-queues the held writes after purchase', async () => {
    enqueueOfflineMutation(OWNER, {
      type: 'CREATE_CYCLE',
      payload: { id: 'c-held', title: 'فصل', startDate: '2027-02-01', endDate: '2027-04-30', targetTheme: 'معنا' },
    } as any);
    enqueueOfflineMutation(OWNER, { type: 'UPDATE_LOG', payload: { cycleId: 'c-held', date: '2027-02-01', wakeUp: true } } as any);
    enqueueOfflineMutation(OWNER, { type: 'UPDATE_LOG', payload: { cycleId: 'c-open', date: '2027-01-20', study: true, revision: 1 } } as any);
    enqueueOfflineMutation(OTHER, { type: 'UPDATE_LOG', payload: { cycleId: 'c-b', date: '2027-01-20', study: true } } as any);
    assert.equal(getOfflineQueue(OWNER).length, 3);

    const seen: string[] = [];
    globalThis.fetch = (async (_url: any, opts: any) => {
      const body = JSON.parse(opts?.body || '{}');
      seen.push(body.cycleId ?? body.id);
      if (body.id === 'c-held' && !body.date) {
        return new Response(JSON.stringify({ code: 'PASS_REQUIRED', reason: 'free_season_used', messageFa: 'x' }), { status: 402 });
      }
      if (body.cycleId === 'c-held') {
        return new Response(JSON.stringify({ code: 'NOT_FOUND' }), { status: 404 });
      }
      return new Response(
        JSON.stringify({ log: { id: 'l1', date: body.date, cycleId: body.cycleId, revision: 2, wakeUp: false, workout: false, study: true, journal: false } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const failures: string[] = [];
    const run = await replayAccountOfflineQueue({
      activeAccountId: OWNER,
      authToken: 'tok',
      force: true,
      onItemFailure: (item: any) => failures.push(item.classification),
    } as any);

    assert.equal(run.syncedCount, 1, "the unrelated day still syncs");
    assert.ok(failures.includes('PASS_REQUIRED'));
    void seen;
    assert.equal(getOfflineQueue(OWNER).length, 0);
    const held = getQuarantinedItems(OWNER).flatMap((g: any) => g.items);
    assert.equal(held.length, 2, 'the create and its day on the same season are both kept');
    assert.equal(held.find((it: any) => it.type === 'CREATE_CYCLE')?.classification, 'PASS_REQUIRED');
    assert.equal(held.find((it: any) => it.type === 'UPDATE_LOG')?.payload?.wakeUp, true, 'the input survives as written');
    assert.equal(getOfflineQueue(OTHER).length, 1, 'the other account is untouched');

    // After a purchase: back in the queue, create first, and nothing left in the hold.
    assert.equal(requeuePassHeldItems(OWNER), 2);
    const queue = getOfflineQueue(OWNER);
    assert.deepEqual(queue.map((q) => q.type), ['CREATE_CYCLE', 'UPDATE_LOG']);
    assert.equal(getQuarantinedItems(OWNER).length, 0);
    assert.equal(requeuePassHeldItems(OWNER), 0, 'idempotent');
    assert.equal(requeuePassHeldItems(OTHER), 0);
  });
});
