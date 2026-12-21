import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  persistQueueToIndexedDb,
  hydrateQueueFromIndexedDb,
  queueCountsMatch,
  clearIndexedDbQueue,
} from '../../src/sync/offlineQueue/queueIdb.js';
import { saveOfflineQueue, getOfflineQueue, clearOfflineQueue } from '../../src/sync/offlineQueue/queueState.js';
import { getScopedOfflineQueueKey } from '../../src/sync/storageCore.js';
import {
  recordTickChangeTrace,
  readTickChangeTrace,
  recordNoteConflict,
  readNoteConflict,
  notesDiffer,
} from '../../src/sync/conflictIntent.js';
import {
  markFormDirty,
  hasDirtyForm,
  setExportInProgress,
  writeNamespacedDraft,
  readNamespacedDraft,
  resetUpdateSafetyRuntimeForTests,
} from '../../src/shared/pwa/formDrafts.js';
import { getUpdateSafetySnapshot } from '../../src/shared/pwa/updateSafety.js';
import { buildExportPayload } from '../../src/sync/dataExport.js';
import { resetRuntimeInFlightState } from '../../src/sync/offlineQueueUtils.js';

const owner = 'user-wave2-queue';

function installStorage(): Record<string, string> {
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
  return storageMock;
}

describe('Wave 2 offline durability and intent', () => {
  beforeEach(() => {
    installStorage();
    resetRuntimeInFlightState();
    resetUpdateSafetyRuntimeForTests();
    clearOfflineQueue(owner);
  });

  it('dual-writes the queue and keeps localStorage until counts match', async () => {
    const items = [{
      id: 'q1',
      type: 'UPDATE_LOG',
      payload: { date: '2026-12-20' },
      ownerId: owner,
      timestamp: Date.now(),
    }] as any;
    saveOfflineQueue(owner, items);
    const persisted = await persistQueueToIndexedDb(owner, items);
    assert.equal(queueCountsMatch(persisted.localCount, persisted.idbCount), true);
    assert.equal(getOfflineQueue(owner).length, 1);
    assert.ok(localStorage.getItem(getScopedOfflineQueueKey(owner)));
  });

  it('restores localStorage from IndexedDB after local eviction without deleting IndexedDB first', async () => {
    const items = [{
      id: 'q2',
      type: 'CREATE_CYCLE',
      payload: { id: 'cycle-restore' },
      ownerId: owner,
      timestamp: Date.now(),
    }] as any;
    await persistQueueToIndexedDb(owner, items);
    localStorage.removeItem(getScopedOfflineQueueKey(owner));
    const restored = await hydrateQueueFromIndexedDb(owner);
    assert.equal(restored?.length, 1);
    assert.equal(getOfflineQueue(owner).length, 1);
    await clearIndexedDbQueue(owner);
  });

  it('keeps a tick last-change trace and a note conflict pair', () => {
    recordTickChangeTrace(owner, '2026-12-20', { wakeUp: true, notes: 'متن من' });
    const trace = readTickChangeTrace(owner, '2026-12-20');
    assert.equal(trace?.local.wakeUp, true);
    assert.equal(notesDiffer('متن من', 'متن سرور'), true);
    recordNoteConflict(owner, {
      entity: 'daily-notes',
      entityId: '2026-12-20',
      localText: 'متن من',
      serverText: 'متن سرور',
    });
    const conflict = readNoteConflict(owner, 'daily-notes', '2026-12-20');
    assert.equal(conflict?.localText, 'متن من');
    assert.equal(conflict?.serverText, 'متن سرور');
  });

  it('blocks silent reload for dirty forms and export, and namespaces drafts', () => {
    markFormDirty('battlefield-notes:2026-12-20', true);
    assert.equal(hasDirtyForm(), true);
    assert.deepEqual(getUpdateSafetySnapshot(null).blockers.includes('dirty-form'), true);
    setExportInProgress(true);
    assert.deepEqual(getUpdateSafetySnapshot(null).blockers.includes('export'), true);
    writeNamespacedDraft(owner, 'daily-notes:2026-12-20', 'پیش‌نویس');
    assert.equal(readNamespacedDraft(owner, 'daily-notes:2026-12-20'), 'پیش‌نویس');
    assert.equal(readNamespacedDraft('other-user', 'daily-notes:2026-12-20'), null);
  });

  it('builds the account backup offline with locked civil dates and every goal table', () => {
    const payload = buildExportPayload({
      cycles: [{ id: 'c1', title: 'فصل' } as any],
      logs: [{ date: '2026-12-19', cycleId: 'c1', notes: 'یادداشت', wakeUp: true } as any],
      goalCheckins: [{ id: 'k1' }],
    });
    assert.equal(payload.civilDatesLocked, true);
    assert.equal(payload.format, 'bushido-account-backup');
    assert.equal(payload.logs[0].date, '2026-12-19');
    assert.equal(payload.goalCheckins.length, 1);
    assert.deepEqual(payload.goalHabits, []);
  });
});
