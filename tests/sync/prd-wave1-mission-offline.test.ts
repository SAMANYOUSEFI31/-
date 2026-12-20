/**
 * PRD wave 1 (ADR-038): «مأموریت امروز» is `DailyLog.focusGoalHabitId`, so changing it offline
 * rides the existing DailyLog queue path — one compacted UPDATE_LOG item per day, replayed with
 * `expectedRevision` and `clientOperationId`, conflict-checked, and judged by the device's
 * logical day at write time (owner boundary م۲).
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { executeDirectDailyLogMutation } from '../../src/sync/directMutationUtils.js';
import {
  clearAllReplayLocks,
  clearClientConflicts,
  clearQuarantine,
  enqueueOfflineMutation,
  getClientConflicts,
  getOfflineQueue,
  getQuarantinedItems,
  replayAccountOfflineQueue,
  saveOfflineQueue,
} from '../../src/sync/offlineQueueUtils.js';
import { app } from '../../server.js';
import { generateToken } from '../../server/auth.js';
import { createCycle, getDailyLogByDate, memoryStore, setPrismaState, upsertDailyLog } from '../../server/db/index.js';
import type { DailyLog } from '../../shared/types.js';

describe('PRD wave 1: changing today\'s mission offline', () => {
  const storage: Record<string, string> = {};
  const localStorageMock = {
    getItem: (key: string) => storage[key] ?? null,
    setItem: (key: string, val: string) => { storage[key] = String(val); },
    removeItem: (key: string) => { delete storage[key]; },
    clear: () => { for (const k in storage) delete storage[k]; },
    get length() { return Object.keys(storage).length; },
    key: (i: number) => Object.keys(storage)[i] ?? null,
  };

  const user = 'usr_prd_wave1_mission';
  const token = generateToken({ userId: user, phoneNumber: '09120000731', isVip: false, tier: 'free', isAdmin: false });
  const day = '2026-03-10';
  const offline = async () => { throw new Error('Network offline'); };

  let server: http.Server;
  let baseUrl = '';
  let cycleId = '';
  const serverFetch = (url: string | URL | Request, opts?: any) => fetch(`${baseUrl}${url}`, opts);
  /** The reconnect replay: forced, so the backoff left by the failed direct send does not defer it. */
  const replayOnReconnect = () =>
    replayAccountOfflineQueue({ activeAccountId: user, authToken: token, fetchFn: serverFetch as any, force: true });

  before(async () => {
    (globalThis as any).localStorage = localStorageMock;
    (globalThis as any).window = { localStorage: localStorageMock };
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
        resolve();
      });
    });
  });

  after(async () => {
    (server as any).closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(async () => {
    for (const k in storage) delete storage[k];
    clearAllReplayLocks();
    clearClientConflicts(user);
    clearQuarantine(user);
    saveOfflineQueue(user, []);
    setPrismaState(null, false);
    memoryStore.cycles = [];
    memoryStore.dailyLogs = [];
    memoryStore.users = [{
      id: user,
      phoneNumber: '09120000731',
      name: 'Mission Device User',
      passwordHash: 'hashed_pwd_mission',
      tier: 'free',
      isVip: false,
      isAdmin: false,
      tokenVersion: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as any];
    cycleId = (await createCycle(user, { title: 'چرخهٔ مأموریت', startDate: '2026-03-01', endDate: '2026-05-29' })).id;
  });

  async function serverRow(over: Partial<DailyLog> = {}): Promise<DailyLog> {
    const row = await upsertDailyLog(user, { cycleId, date: day, wakeUp: true, ...over });
    return { ...(row as unknown as DailyLog), isSynced: true };
  }

  function changeMissionOffline(existing: DailyLog, focusGoalHabitId: string | null) {
    return executeDirectDailyLogMutation({
      updatedLog: { ...existing, focusGoalHabitId },
      existingLog: existing,
      activeCycleId: cycleId,
      ownerId: user,
      authToken: token,
      clientLogicalToday: day,
      fetchFn: offline as any,
    });
  }

  it('queues the pick on the day\'s DailyLog item, keeps only the latest pick, and replays it with its revision', async () => {
    const existing = await serverRow();
    assert.equal(existing.revision, 1);

    await changeMissionOffline(existing, 'gh-a');
    let queue = getOfflineQueue(user);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].type, 'UPDATE_LOG');
    assert.equal(queue[0].payload.focusGoalHabitId, 'gh-a');
    assert.equal(queue[0].payload.clientLogicalToday, day);
    assert.equal(queue[0].expectedRevision ?? queue[0].payload.expectedRevision, 1);

    await changeMissionOffline(existing, 'gh-b');
    queue = getOfflineQueue(user);
    assert.equal(queue.length, 1, 'a second pick on the same day compacts into the same item');
    assert.equal(queue[0].payload.focusGoalHabitId, 'gh-b');

    const result = await replayOnReconnect();
    assert.equal(result.syncedCount, 1);
    assert.equal(result.failedCount, 0);
    assert.equal(getOfflineQueue(user).length, 0);

    const stored = await getDailyLogByDate(user, day);
    assert.equal(stored?.focusGoalHabitId, 'gh-b');
    assert.equal(stored?.wakeUp, true, 'the pick does not touch the pillar ticks');
    assert.equal(stored?.revision, 2);
  });

  it('clearing the mission offline replays as null', async () => {
    const existing = await serverRow({ focusGoalHabitId: 'gh-a' });
    await changeMissionOffline(existing, null);
    const result = await replayOnReconnect();
    assert.equal(result.syncedCount, 1);
    assert.equal((await getDailyLogByDate(user, day))?.focusGoalHabitId ?? null, null);
  });

  it('a stale offline pick becomes a recorded conflict and never overwrites the other device', async () => {
    const existing = await serverRow();
    await changeMissionOffline(existing, 'gh-a');
    await upsertDailyLog(user, { cycleId, date: day, wakeUp: true, focusGoalHabitId: 'gh-c' }, 1);

    const result = await replayOnReconnect();
    assert.equal(result.failedCount, 1);
    assert.equal(result.syncedCount, 0);
    const conflicts = getClientConflicts(user);
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].statusCode, 409);
    assert.equal(conflicts[0].entityId, day);
    const stored = await getDailyLogByDate(user, day);
    assert.equal(stored?.focusGoalHabitId, 'gh-c');
    assert.equal(stored?.revision, 2);
  });

  it('a pick queued without the device day is judged at replay time and quarantined once the day is closed', async () => {
    const existing = await serverRow();
    enqueueOfflineMutation(user, {
      type: 'UPDATE_LOG',
      payload: { cycleId, date: day, wakeUp: true, focusGoalHabitId: 'gh-a' },
      expectedRevision: existing.revision,
    });
    const result = await replayOnReconnect();
    assert.equal(result.failedCount, 1);
    assert.equal(getQuarantinedItems(user).length, 1);
    assert.equal((await getDailyLogByDate(user, day))?.focusGoalHabitId ?? null, null);
  });

  it('a later note edit compacted into a queued tick keeps the tick\'s device day, so the tick is not refused', async () => {
    const existing = await serverRow();
    await changeMissionOffline(existing, 'gh-a');
    await executeDirectDailyLogMutation({
      updatedLog: { ...existing, focusGoalHabitId: 'gh-a', notes: 'یادداشت بعدی' },
      existingLog: existing,
      activeCycleId: cycleId,
      ownerId: user,
      authToken: token,
      clientLogicalToday: '2026-03-13',
      fetchFn: offline as any,
    });
    const queue = getOfflineQueue(user);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].payload.clientLogicalToday, day, 'the earliest device day wins on compaction');

    const result = await replayOnReconnect();
    assert.equal(result.syncedCount, 1);
    const stored = await getDailyLogByDate(user, day);
    assert.equal(stored?.focusGoalHabitId, 'gh-a');
    assert.equal(stored?.notes, 'یادداشت بعدی');
  });

  it('a goal check-in replay carries the device logical day', async () => {
    enqueueOfflineMutation(user, {
      type: 'UPSERT_GOAL_CHECKIN',
      payload: { goalHabitId: 'gh-a', date: day, state: 'done', clientLogicalToday: day },
    });
    const bodies: any[] = [];
    const capture = async (_url: string, opts?: any) => {
      bodies.push(JSON.parse(opts?.body ?? '{}'));
      return new Response(JSON.stringify({ messageFa: 'خطای موقت' }), { status: 503 });
    };
    await replayAccountOfflineQueue({ activeAccountId: user, authToken: token, fetchFn: capture as any });
    assert.equal(bodies.length, 1);
    assert.equal(bodies[0].clientLogicalToday, day);
    assert.equal(bodies[0].date, day);
  });
});
