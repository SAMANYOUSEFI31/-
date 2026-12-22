/**
 * Explicit logout wipes this device. Two rules hold together: nothing of the leaving account stays
 * (queue in localStorage and IndexedDB, analytics buffer), and nothing it wrote is burned silently.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { enqueueOfflineMutation, getOfflineQueue, quarantineQueueItems } from '../../src/sync/offlineQueueUtils.js';
import {
  clearIndexedDbQueue,
  hydrateQueueFromIndexedDb,
  isQueueMigratedToIndexedDb,
  persistQueueToIndexedDb,
} from '../../src/sync/offlineQueue/queueIdb.js';
import { countUnsentWrites, hasUnsentWrites } from '../../src/sync/unsentWrites.js';
import { wipeAccountScopedLocalData } from '../../src/sync/logoutWipe.js';
import { ANALYTICS_BUFFER_KEY, ANALYTICS_LAST_OPENED_KEY, ANALYTICS_SESSION_KEY } from '../../src/shared/analytics/buffer.js';
import {
  configureAnalytics,
  flushAnalytics,
  resetAnalyticsEmitterForTests,
  trackProductEvent,
} from '../../src/shared/analytics/emitter.js';
import { upsertCachedProgress } from '../../src/features/bootcamp/bootcampOfflineCache.js';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';

const OWNER = 'usr_logout_01';
const store: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = String(v); },
  removeItem: (k: string) => { delete store[k]; },
  clear: () => { for (const k in store) delete store[k]; },
  get length() { return Object.keys(store).length; },
  key: (i: number) => Object.keys(store)[i] ?? null,
};
const originalFetch = globalThis.fetch;
const originalWindow = (globalThis as any).window;
const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

const enqueueLog = (date: string) =>
  enqueueOfflineMutation(OWNER, { type: 'UPDATE_LOG', payload: { cycleId: 'c1', date, wakeUp: true } } as never);

before(() => {
  Object.defineProperty(globalThis, 'localStorage', { value: mockLocalStorage, configurable: true, writable: true });
  (globalThis as any).window = { localStorage: mockLocalStorage, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; } };
});
after(() => {
  globalThis.fetch = originalFetch;
  (globalThis as any).window = originalWindow;
  if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
  resetAnalyticsEmitterForTests();
});
beforeEach(() => {
  mockLocalStorage.clear();
  resetAnalyticsEmitterForTests();
});

describe('what only this device holds', () => {
  it('counts queued writes, offline lesson marks and creates held for a pass', () => {
    assert.equal(hasUnsentWrites(countUnsentWrites(OWNER)), false);
    enqueueLog('2026-12-20');
    upsertCachedProgress({ programId: 'p', dayIndex: 1, completed: true, revision: 0, pendingSync: true });
    upsertCachedProgress({ programId: 'p', dayIndex: 2, completed: true, revision: 1 });
    quarantineQueueItems([{ id: 'q1', type: 'CREATE_CYCLE', ownerId: OWNER, payload: { id: 'c9' }, classification: 'PASS_REQUIRED' }], 'HTTP 402', OWNER);
    quarantineQueueItems([{ id: 'q2', type: 'UPDATE_LOG', ownerId: OWNER, payload: {}, classification: 'VALIDATION' }], 'HTTP 400', OWNER);
    assert.deepEqual(countUnsentWrites(OWNER), { waiting: 2, heldForPass: 1 });
    assert.deepEqual(countUnsentWrites('usr_other_02').heldForPass, 0);
  });
});

describe('logout leaves nothing of the account on the device', () => {
  it('clears the queue in localStorage and in its durable copy', async () => {
    enqueueLog('2026-12-20');
    await persistQueueToIndexedDb(OWNER, getOfflineQueue(OWNER));
    wipeAccountScopedLocalData(OWNER);
    await clearIndexedDbQueue(OWNER);
    assert.deepEqual(await hydrateQueueFromIndexedDb(OWNER), []);
    assert.deepEqual(Object.keys(store).filter((k) => k.includes(OWNER)), []);
  });

  it('a replay that finishes after the wipe writes no record or key with the account id', async () => {
    wipeAccountScopedLocalData(OWNER);
    await persistQueueToIndexedDb(OWNER, []);
    assert.equal(isQueueMigratedToIndexedDb(OWNER), false);
    assert.deepEqual(Object.keys(store).filter((k) => k.includes(OWNER)), []);
  });

  it('drops the analytics buffer, session id and last-opened time', () => {
    store[ANALYTICS_BUFFER_KEY] = '[{"name":"app_opened"}]';
    store[ANALYTICS_SESSION_KEY] = 's1';
    store[ANALYTICS_LAST_OPENED_KEY] = '1';
    wipeAccountScopedLocalData(OWNER);
    for (const key of [ANALYTICS_BUFFER_KEY, ANALYTICS_SESSION_KEY, ANALYTICS_LAST_OPENED_KEY]) {
      assert.equal(store[key], undefined, key);
    }
  });

  it('a batch in flight at logout is not put back for the next account when it fails', async () => {
    configureAnalytics({
      isAuthenticated: true,
      authToken: 't',
      analyticsOptOut: false,
      featureFlags: { ...resolveFeatureFlags({}), analyticsEvents: true },
    });
    let fail: (e: Error) => void = () => {};
    let sent = 0;
    globalThis.fetch = (() => { sent += 1; return new Promise((_, reject) => { fail = reject; }); }) as never;
    trackProductEvent({ name: 'app_opened', props: {} });
    const flushing = flushAnalytics();
    assert.equal(sent, 1);
    wipeAccountScopedLocalData(OWNER);
    fail(new Error('offline'));
    await flushing;
    assert.equal(store[ANALYTICS_BUFFER_KEY] ?? '[]', '[]');
  });
});

describe('logout never burns unsent writes silently', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  const hook = fs.readFileSync('src/app/useLogout.ts', 'utf8');
  const dialog = fs.readFileSync('src/features/auth/LogoutUnsentDialog.tsx', 'utf8');

  it('every logout in the shell goes through useLogout', () => {
    assert.match(app, /const \{ handleLogout, [^}]*\} = useLogout\(\{/);
    assert.doesNotMatch(app, /onLogout=\{leaveAccount\}/);
    assert.equal(app.match(/\bleaveAccount\b/g)?.length, 2);
  });
  it('sends first, counts again, then asks', () => {
    const send = hook.indexOf('sendWaiting(ownerId, token)');
    const recount = hook.indexOf('const left = countUnsentWrites(ownerId)');
    const ask = hook.indexOf('setUnsentAtLogout(left)');
    assert.ok(send > 0 && send < recount && recount < ask);
    assert.match(hook, /LOGOUT_SEND_TIMEOUT_MS/);
  });
  it('the question names the exact effect and the way to keep the data', () => {
    assert.match(dialog, /<ConfirmDialog/);
    assert.match(dialog, /برای همیشه پاک می‌شوند/);
    assert.match(dialog, /خودش ارسال می‌شود/);
  });
});
