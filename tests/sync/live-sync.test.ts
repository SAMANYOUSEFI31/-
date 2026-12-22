/**
 * ADR-031 — live sync across tabs (BroadcastChannel) and devices (cursor poll), plus the
 * server cursor: scoped to the user, moves on create/edit/delete, ignores other users.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  isDataWriteRequest,
  installDataWriteObserver,
  onRemoteDataChange,
  getDataWritesInFlight,
  onLocalDataWrite,
  resetDataWriteObserverForTests,
  startLiveSync,
} from '../../src/sync/liveSync';
import { memoryStore, setPrismaState, RESET_DATA_TABLES, SYNC_CURSOR_TABLES } from '../../server/db/index.js';
import { generateToken } from '../../server/auth.js';
import { app } from '../../server.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

class FakeChannel {
  static all: FakeChannel[] = [];
  onmessage: ((ev: MessageEvent) => void) | null = null;
  constructor() {
    FakeChannel.all.push(this);
  }
  postMessage(data: unknown) {
    for (const c of FakeChannel.all) if (c !== this) c.onmessage?.({ data } as MessageEvent);
  }
  close() {
    FakeChannel.all = FakeChannel.all.filter((c) => c !== this);
  }
}

describe('ADR-031 client — which requests count as data writes', () => {
  it('counts writes to user data, never reads, auth or analytics', () => {
    assert.equal(isDataWriteRequest('POST', '/api/logs/upsert'), true);
    assert.equal(isDataWriteRequest('PUT', '/api/cycles/c1/archive'), true);
    assert.equal(isDataWriteRequest('DELETE', '/api/daily-logs/x'), true);
    assert.equal(isDataWriteRequest('POST', '/api/goal-checkins'), true);
    assert.equal(isDataWriteRequest('POST', '/api/goal-habit-links/unlink'), true);
    assert.equal(isDataWriteRequest('POST', 'https://app.example/api/reviews'), true);
    for (const url of ['/api/pass/pause', '/api/pass/resume', '/api/payment/verify', '/api/bootcamp/progress'])
      assert.equal(isDataWriteRequest('POST', url), true, url);
    assert.equal(isDataWriteRequest('POST', '/api/payment/request'), false);
    assert.equal(isDataWriteRequest('GET', '/api/logs'), false);
    assert.equal(isDataWriteRequest('POST', '/api/auth/login'), false);
    assert.equal(isDataWriteRequest('POST', '/api/events'), false);
    assert.equal(isDataWriteRequest('POST', '/api/logsomething'), false);
  });

  it('tracks in-flight writes and announces only confirmed ones', async () => {
    resetDataWriteObserverForTests();
    let release!: (r: Response) => void;
    const target = {
      fetch: ((url: string) =>
        url.includes('fail')
          ? Promise.resolve(new Response('{}', { status: 409 }))
          : new Promise<Response>((r) => (release = r))) as unknown as typeof fetch,
    };
    installDataWriteObserver(target);
    let announced = 0;
    onLocalDataWrite(() => (announced += 1));
    const p = target.fetch('/api/logs/upsert', { method: 'POST' });
    assert.equal(getDataWritesInFlight(), 1);
    release(new Response('{}', { status: 200 }));
    await p;
    assert.equal(getDataWritesInFlight(), 0);
    assert.equal(announced, 1);
    await target.fetch('/api/logs/fail', { method: 'POST' });
    assert.equal(announced, 1, 'a rejected write is not announced');
    resetDataWriteObserverForTests();
  });
});

describe('ADR-031 client — live sync controller', () => {
  beforeEach(() => {
    FakeChannel.all = [];
    resetDataWriteObserverForTests();
  });

  const base = (overrides: Record<string, unknown> = {}) => ({
    getOwnerId: () => 'u1',
    getToken: () => 't',
    isVisible: () => true,
    isOnline: () => true,
    createChannel: () => new FakeChannel() as any,
    fetchImpl: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch,
    setIntervalImpl: () => 0,
    clearIntervalImpl: () => {},
    ...overrides,
  });

  it('another tab of the same owner refreshes after a confirmed write here', async () => {
    const target = { fetch: (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch };
    installDataWriteObserver(target);
    const seen: string[] = [];
    const a = startLiveSync(base({ onRemoteChange: async () => (seen.push('a'), true) }) as any);
    const b = startLiveSync(base({ onRemoteChange: async () => (seen.push('b'), true) }) as any);
    const c = startLiveSync(base({ getOwnerId: () => 'other', onRemoteChange: async () => (seen.push('c'), true) }) as any);
    await target.fetch('/api/logs/upsert', { method: 'POST' });
    await tick();
    // Each controller in this tab posts once; the other same-owner controller hears it, "other" never does.
    assert.ok(seen.includes('a') && seen.includes('b'));
    assert.equal(seen.includes('c'), false);
    a.stop(); b.stop(); c.stop();
  });

  it('refreshes only when the device cursor moves, and retries if the refresh was skipped', async () => {
    let cursor = 'c1';
    const fetchImpl = (async () => new Response(JSON.stringify({ cursor }), { status: 200 })) as unknown as typeof fetch;
    const results = [false, true];
    let calls = 0;
    let announced = 0;
    const off = onRemoteDataChange(() => (announced += 1));
    const h = startLiveSync(base({ fetchImpl, onRemoteChange: async () => results[calls++] }) as any);
    await tick(); // baseline read on start
    await h.pollNow();
    assert.equal(calls, 0, 'same cursor: no refetch');
    cursor = 'c2';
    await h.pollNow();
    assert.equal(calls, 1, 'moved: refetch');
    await h.pollNow();
    assert.equal(calls, 2, 'skipped refetch is retried on the next tick');
    await h.pollNow();
    assert.equal(calls, 2, 'applied: no more refetch');
    assert.equal(announced, 1, 'views hear only an applied change');
    off();
    h.stop();
  });

  it('does not poll when hidden, offline or signed out', async () => {
    let polls = 0;
    const fetchImpl = (async () => (polls++, new Response('{"cursor":"x"}'))) as unknown as typeof fetch;
    for (const o of [{ isVisible: () => false }, { isOnline: () => false }, { getToken: () => null }]) {
      const h = startLiveSync(base({ fetchImpl, onRemoteChange: async () => true, ...o }) as any);
      await h.pollNow();
      h.stop();
    }
    assert.equal(polls, 0);
  });
});

describe('ADR-031 server — GET /api/sync/cursor', () => {
  let server: http.Server;
  let baseUrl = '';
  const userA = 'live-sync-alpha';
  const userB = 'live-sync-beta';
  const tokenA = generateToken({ userId: userA, phoneNumber: '09120000031' });

  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
        resolve();
      })
    );
  });
  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  beforeEach(() => {
    setPrismaState(null, false);
    const now = new Date().toISOString();
    memoryStore.users = [userA, userB].map((id, i) => ({
      id, phoneNumber: `0912000003${i + 1}`, name: id, email: null, passwordHash: null, isAdmin: false, tokenVersion: 0, nightOwlCutoffHour: 4, accentTheme: 'amber', passPlanId: null, passExpiresAt: null,
      paymentRefId: null, createdAt: now, updatedAt: now,
    })) as any;
    memoryStore.dailyLogs = [
      { id: 'a1', userId: userA, date: '2026-12-01', revision: 1, updatedAt: '2026-12-01T10:00:00.000Z' },
      { id: 'b1', userId: userB, date: '2026-12-01', revision: 1, updatedAt: '2026-12-01T10:00:00.000Z' },
    ] as any;
  });

  const getCursor = async (token: string | null = tokenA) => {
    const res = await fetch(`${baseUrl}/api/sync/cursor`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    return { status: res.status, cursor: res.status === 200 ? (await res.json()).cursor : null };
  };

  it('requires auth', async () => {
    assert.equal((await getCursor(null)).status, 401);
  });

  it('moves on edit, create and delete of own rows; ignores other users', async () => {
    const c0 = (await getCursor()).cursor;
    assert.equal(typeof c0, 'string');

    (memoryStore.dailyLogs as any[]).find((l) => l.id === 'b1').revision = 9;
    assert.equal((await getCursor()).cursor, c0, "B's edit must not move A's cursor");

    const own = (memoryStore.dailyLogs as any[]).find((l) => l.id === 'a1');
    own.revision = 2; // same millisecond, new revision
    const c1 = (await getCursor()).cursor;
    assert.notEqual(c1, c0);

    (memoryStore.dailyLogs as any[]).push({ id: 'a2', userId: userA, date: '2026-12-02', revision: 1, updatedAt: '2026-12-02T10:00:00.000Z' });
    const c2 = (await getCursor()).cursor;
    assert.notEqual(c2, c1);

    memoryStore.dailyLogs = (memoryStore.dailyLogs as any[]).filter((l) => l.id !== 'a2') as any;
    assert.notEqual((await getCursor()).cursor, c2);
  });

  it('moves when the account or guide progress changes on another device', async () => {
    const c0 = (await getCursor()).cursor;
    const me = (memoryStore.users as any[]).find((u) => u.id === userA);
    me.updatedAt = '2027-01-01T00:00:00.000Z';
    const c1 = (await getCursor()).cursor;
    assert.notEqual(c1, c0);
    (memoryStore.bootcampProgress as any[]).push({ id: 'bp1', userId: userA, revision: 1, updatedAt: '2027-01-01T00:00:00.000Z' });
    assert.notEqual((await getCursor()).cursor, c1);
  });

  it('covers every table a reset clears (anything the UI shows)', () => {
    const cursorTables = new Set(SYNC_CURSOR_TABLES.map(([t]) => t as string));
    const missing = RESET_DATA_TABLES.filter((t) => !cursorTables.has(t));
    assert.deepEqual(missing, []);
  });
});
