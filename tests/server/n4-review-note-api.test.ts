/**
 * N4 (ADR-042 §4): four full answers of a season-end review reach the server whole, straight from
 * the app and from the offline queue. The other two reviews keep their 280 ceiling.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { memoryStore, setPrismaState, createCycle } from '../../server/db/index.js';
import { generateToken } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';
import { composeCycleEndNote } from '../../shared/engine/cycleEndNote.js';
import { CYCLE_END_REVIEW_COPY } from '../../shared/config/reviewStrategicTurnCopy.js';
import { toReviewRequestBody } from '../../src/sync/reviewRequestBody.js';
import { enqueueOfflineMutation, getOfflineQueue } from '../../src/sync/offlineQueue/queueState.js';
import { replayAccountOfflineQueue } from '../../src/sync/offlineQueue/replay.js';
import type { Review } from '../../shared/types.js';

const userId = 'n4-note-user';
const ANSWERS = ['خ', 'د', 'ت', 'ی'].map((c) => c.repeat(280));
const NOTE = composeCycleEndNote(
  [
    CYCLE_END_REVIEW_COPY.questionHappenedFa,
    CYCLE_END_REVIEW_COPY.questionControlFa,
    CYCLE_END_REVIEW_COPY.questionChangeFa,
    CYCLE_END_REVIEW_COPY.notePlaceholderFa,
  ].map((question, i) => ({ question, answer: ANSWERS[i] }))
);

describe('N4 review note over HTTP and the offline queue', () => {
  let server: http.Server;
  let baseUrl = '';
  const token = generateToken({ userId, phoneNumber: '09120000041' });
  const originalFetch = globalThis.fetch;
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  after(async () => {
    globalThis.fetch = originalFetch;
    for (const [key, d] of [['window', originalWindow], ['localStorage', originalStorage]] as const) {
      if (d) Object.defineProperty(globalThis, key, d);
      else delete (globalThis as Record<string, unknown>)[key];
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  beforeEach(() => {
    setPrismaState(null, false);
    clearRateLimitStore();
    const now = new Date().toISOString();
    Object.assign(memoryStore, {
      cycles: [], dailyLogs: [], reviews: [],
      users: [{ id: userId, phoneNumber: '09120000041', name: 'n4', isAdmin: false, tokenVersion: 0, createdAt: now, updatedAt: now }],
    });
    const store = new Map<string, string>();
    const localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() { return store.size; },
    };
    Object.defineProperty(globalThis, 'window', { configurable: true, writable: true, value: { localStorage } });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: localStorage });
  });

  const review = (cycleId: string, over: Partial<Review> = {}): Review => ({
    id: 'review-n4', scope: 'cycle_end', cycleId, periodStart: '2026-11-01', periodEnd: '2026-11-30',
    decision: 'stop', note: NOTE, revision: 1, isSynced: false, ...over,
  });
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const post = (r: Review) =>
    originalFetch(`${baseUrl}/api/reviews`, { method: 'POST', headers, body: JSON.stringify(toReviewRequestBody(r)) });
  const readBack = async () => {
    const list = await (await originalFetch(`${baseUrl}/api/reviews`, { headers })).json();
    return (Array.isArray(list) ? list : list.reviews)[0];
  };

  it('online: stored and read back character for character', async () => {
    const c = await createCycle(userId, { title: 'ف', startDate: '2026-11-01', endDate: '2026-11-30' });
    assert.equal((await post(review(c.id))).status, 201);
    assert.equal((await readBack()).note, NOTE);
  });

  it('offline: the queued review replays whole and leaves the queue', async () => {
    const c = await createCycle(userId, { title: 'ف', startDate: '2026-11-01', endDate: '2026-11-30' });
    enqueueOfflineMutation(userId, { type: 'CREATE_REVIEW', payload: review(c.id) });
    globalThis.fetch = ((url: string, init?: RequestInit) =>
      originalFetch(String(url).startsWith('/') ? `${baseUrl}${url}` : url, init)) as typeof fetch;
    const result = await replayAccountOfflineQueue({ activeAccountId: userId, authToken: token, force: true });
    globalThis.fetch = originalFetch;
    assert.equal(result.syncedCount, 1);
    assert.equal(getOfflineQueue(userId).length, 0);
    assert.equal((await readBack()).note, NOTE);
  });

  it('weekly keeps the 280 ceiling and says so', async () => {
    const c = await createCycle(userId, { title: 'ف', startDate: '2026-11-01', endDate: '2026-11-30' });
    const res = await post(review(c.id, { scope: 'weekly', note: 'x'.repeat(281) }));
    assert.equal(res.status, 400);
    assert.match(await res.text(), /۲۸۰/);
    assert.equal(memoryStore.reviews.length, 0);
  });
});
