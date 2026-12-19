import test from 'node:test';
import assert from 'node:assert/strict';
import type { DailyLog, OfflineQueueItem } from '../../shared/types.js';
import {
  enqueueOfflineMutation,
  getOfflineQueue,
  clearQuarantine,
  replayAccountOfflineQueue,
  saveOfflineQueue,
  clearAllReplayLocks,
} from '../../src/sync/offlineQueueUtils.js';
import {
  safeMergeReconciledLogs,
  pendingLogDatesFromQueue,
  replayQuarantineOutcome,
  REPLAY_QUARANTINE_COPY,
} from '../../src/sync/directMutationUtils.js';
import { createSyncOrchestrator } from '../../src/sync/syncOrchestrator.js';

const owner = 'user-quarantine-rollback';

function day(partial: Partial<DailyLog> & Pick<DailyLog, 'date'>): DailyLog {
  return {
    id: `log-${partial.date}`,
    cycleId: 'cyc-layer2b',
    wakeUp: false,
    workout: false,
    study: false,
    journal: false,
    hardTask: false,
    specialMission: false,
    revision: 1,
    ...partial,
  };
}

function installStorage(): void {
  const storageMock: Record<string, string> = {};
  const localStorage = {
    getItem: (key: string) => storageMock[key] ?? null,
    setItem: (key: string, val: string) => { storageMock[key] = String(val); },
    removeItem: (key: string) => { delete storageMock[key]; },
    key: (idx: number) => Object.keys(storageMock)[idx] ?? null,
    get length() { return Object.keys(storageMock).length; },
  };
  (globalThis as any).window = { localStorage };
  (globalThis as any).localStorage = localStorage;
}

function jsonResponse(status: number, body: unknown) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
    clone() { return this; },
  };
}

function protectionFromQueue() {
  return {
    pendingLogDates: pendingLogDatesFromQueue(getOfflineQueue(owner)),
    pendingCycleIds: new Set<string>(),
    protectAllUnsynced: false,
  };
}

test('quarantined replay adopts the server day', async (t) => {
  t.beforeEach(() => {
    installStorage();
    clearAllReplayLocks();
    clearQuarantine(owner);
    saveOfflineQueue(owner, []);
  });

  await t.test('409 quarantine clears the optimistic loser and the merge shows the winner', async () => {
    const date = '2026-12-16';
    const loser = day({ date, journal: true, study: false, isSynced: false, revision: 1 });
    enqueueOfflineMutation(owner, {
      type: 'UPDATE_LOG',
      payload: { cycleId: loser.cycleId, date, journal: true, study: false },
      expectedRevision: 1,
    });

    let failed: OfflineQueueItem | null = null;
    const replay = await replayAccountOfflineQueue({
      activeAccountId: owner,
      authToken: 'token',
      force: true,
      fetchFn: async () => jsonResponse(409, {
        code: 'CONFLICT',
        messageFa: 'این گزارش در دستگاه دیگری به‌روزرسانی شده است.',
        currentRevision: 2,
        expectedRevision: 1,
        entityType: 'DAILY_LOG',
        entityId: date,
      }),
      onItemFailure: (item) => { failed = item; },
    });

    assert.equal(replay.failedCount, 1);
    assert.equal(replay.remainingQueueCount, 0);
    assert.equal(getOfflineQueue(owner).length, 0);
    assert.equal(failed?.classification, 'CONFLICT_DEFERRED');

    const outcome = replayQuarantineOutcome(failed!);
    assert.equal(outcome.notice, 'otherDevice');
    assert.equal(outcome.dropLogDate, null);
    assert.equal(
      REPLAY_QUARANTINE_COPY.otherDevice,
      'این روز روی دستگاه دیگری هم تغییر کرد؛ وضعیت تازه آمد.'
    );

    const winner = day({ date, study: true, journal: false, revision: 2, isSynced: true });
    const merged = safeMergeReconciledLogs([loser], [winner], protectionFromQueue());
    assert.equal(merged.length, 1);
    assert.equal(merged[0].study, true, 'winner study tick is kept');
    assert.equal(merged[0].journal, false, 'rejected journal tick is dropped');
    assert.notEqual(merged[0].isSynced, false);
    assert.equal(merged[0].revision, 2);
  });

  await t.test('a day still queued is kept; a quarantined day yields', async () => {
    const queued = day({ date: '2026-12-15', workout: true, isSynced: false, revision: 1 });
    const rejected = day({ date: '2026-12-16', journal: true, isSynced: false, revision: 1 });
    enqueueOfflineMutation(owner, {
      type: 'UPDATE_LOG',
      payload: { cycleId: queued.cycleId, date: queued.date, workout: true },
      expectedRevision: 1,
    });
    const serverQueued = day({ date: queued.date, workout: false, revision: 4, isSynced: true });
    const serverRejected = day({ date: rejected.date, study: true, journal: false, revision: 2, isSynced: true });
    const merged = safeMergeReconciledLogs(
      [queued, rejected],
      [serverQueued, serverRejected],
      protectionFromQueue()
    );
    const kept = merged.find(l => l.date === queued.date);
    const adopted = merged.find(l => l.date === rejected.date);
    assert.equal(kept?.workout, true);
    assert.equal(kept?.isSynced, false);
    assert.equal(adopted?.study, true);
    assert.equal(adopted?.journal, false);
  });

  await t.test('an in-flight write still protects every unsynced day', () => {
    const local = day({ date: '2026-12-16', journal: true, isSynced: false });
    const server = day({ date: '2026-12-16', study: true, journal: false, revision: 3, isSynced: true });
    const merged = safeMergeReconciledLogs([local], [server], {
      pendingLogDates: new Set(),
      protectAllUnsynced: true,
    });
    assert.equal(merged[0].journal, true);
    assert.equal(merged[0].isSynced, false);
  });

  await t.test('404 after reset drops the optimistic day and does not put it back', async () => {
    const date = '2026-12-16';
    const optimistic = day({
      date,
      wakeUp: true,
      journal: true,
      isSynced: false,
      revision: 1,
    });
    enqueueOfflineMutation(owner, {
      type: 'UPDATE_LOG',
      payload: {
        cycleId: optimistic.cycleId,
        date,
        wakeUp: true,
        journal: true,
      },
      expectedRevision: 1,
    });

    let failed: OfflineQueueItem | null = null;
    const replay = await replayAccountOfflineQueue({
      activeAccountId: owner,
      authToken: 'token',
      force: true,
      fetchFn: async () => jsonResponse(404, { code: 'NOT_FOUND' }),
      onItemFailure: (item) => { failed = item; },
    });

    assert.equal(replay.remainingQueueCount, 0);
    assert.equal(failed?.classification, 'ENTITY_MISSING');
    const outcome = replayQuarantineOutcome(failed!);
    assert.equal(outcome.notice, 'missing');
    assert.equal(outcome.dropLogDate, date);
    assert.equal(
      REPLAY_QUARANTINE_COPY.missing,
      'این روز یا چرخه‌اش دیگر وجود ندارد.'
    );

    const dropped = optimistic.date === outcome.dropLogDate
      ? []
      : [optimistic];
    const merged = safeMergeReconciledLogs(dropped, [], protectionFromQueue());
    assert.equal(merged.length, 0, 'reset server has no day, and the rejected tick is not recreated');

    const mergedWithoutExplicitDrop = safeMergeReconciledLogs([optimistic], [], protectionFromQueue());
    assert.equal(mergedWithoutExplicitDrop.length, 0, 'reconcile alone drops a day that left the queue');
  });

  await t.test('a retryable failure is not a quarantine notice', () => {
    const outcome = replayQuarantineOutcome({
      type: 'UPDATE_LOG',
      classification: 'NETWORK_ERROR',
      payload: { date: '2026-12-16' },
    });
    assert.equal(outcome.notice, null);
    assert.equal(outcome.dropLogDate, null);
  });

  await t.test('orchestrator forwards a quarantined failure and hides it after an account switch', async () => {
    let active = owner;
    let seen: OfflineQueueItem | null = null;
    const orchestrator = createSyncOrchestrator({
      currentActiveAccountResolver: () => active,
      isOnlineResolver: () => true,
      replayExecutor: async (options) => {
        options.onItemFailure?.({
          id: 'item-409',
          ownerId: owner,
          type: 'UPDATE_LOG',
          payload: { date: '2026-12-16', journal: true },
          timestamp: 1,
          classification: 'CONFLICT_DEFERRED',
        }, new Error('HTTP 409 Conflict'));
        active = 'someone-else';
        options.onItemFailure?.({
          id: 'item-late',
          ownerId: owner,
          type: 'UPDATE_LOG',
          payload: { date: '2026-12-16' },
          timestamp: 2,
          classification: 'ENTITY_MISSING',
        }, new Error('HTTP 404 Entity Missing'));
        return {
          syncedCount: 0,
          failedCount: 1,
          stoppedDueToAuth: false,
          stoppedDueToAccountChange: true,
          remainingQueueCount: 0,
        };
      },
    });

    await orchestrator.requestSync({
      trigger: 'NETWORK_ONLINE',
      targetOwnerId: owner,
      targetToken: 'token',
      onItemFailure: (item) => { seen = item; },
    });

    assert.equal(seen?.id, 'item-409');
    assert.equal(seen?.classification, 'CONFLICT_DEFERRED');
  });
});
