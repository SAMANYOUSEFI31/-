/**
 * Staged IndexedDB backing for the durable offline queue.
 * localStorage stays the synchronous source until IndexedDB counts match.
 * The old queue is not deleted until that match is confirmed.
 */
import type { OfflineQueueItem } from '../../../shared/types';
import { getScopedOfflineQueueKey, normalizeQueueOwner, safeGetLocalStorage, safeSetLocalStorage } from '../storageCore';

const DB_NAME = 'bushido-offline-queue-v1';
const STORE = 'queues';
const MIGRATION_PREFIX = 'bushido_offline_queue_idb_migrated_';

type QueueRecord = {
  ownerId: string;
  items: OfflineQueueItem[];
  count: number;
  updatedAt: number;
};

const memoryFallback = new Map<string, QueueRecord>();

function migrationKey(ownerId: string): string {
  return `${MIGRATION_PREFIX}${ownerId}`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'ownerId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLocalQueue(ownerId: string): OfflineQueueItem[] {
  const raw = safeGetLocalStorage(getScopedOfflineQueueKey(ownerId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function idbGet(ownerId: string): Promise<QueueRecord | null> {
  const db = await openDb();
  if (!db) return memoryFallback.get(ownerId) ?? null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(ownerId);
      req.onsuccess = () => resolve((req.result as QueueRecord) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(record: QueueRecord): Promise<boolean> {
  memoryFallback.set(record.ownerId, record);
  const db = await openDb();
  if (!db) return true;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDelete(ownerId: string): Promise<void> {
  memoryFallback.delete(ownerId);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(ownerId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function queueCountsMatch(localCount: number, idbCount: number): boolean {
  return localCount === idbCount;
}

export async function persistQueueToIndexedDb(
  ownerId: string | null | undefined,
  items: OfflineQueueItem[]
): Promise<{ matched: boolean; localCount: number; idbCount: number }> {
  const owner = normalizeQueueOwner(ownerId);
  // An empty queue leaves no record: a row with the account's id would outlive logout, because a
  // replay still finishing after the wipe saves an empty queue.
  if (items.length === 0) {
    await idbDelete(owner);
  } else {
    await idbPut({ ownerId: owner, items, count: items.length, updatedAt: Date.now() });
  }
  const stored = await idbGet(owner);
  const localCount = readLocalQueue(owner).length;
  const idbCount = stored?.count ?? stored?.items.length ?? 0;
  const matched = queueCountsMatch(localCount, idbCount);
  if (matched && idbCount > 0 && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(migrationKey(owner), '1');
    } catch {
      // ignore quota
    }
  }
  return { matched, localCount, idbCount };
}

export async function hydrateQueueFromIndexedDb(
  ownerId: string | null | undefined
): Promise<OfflineQueueItem[] | null> {
  const owner = normalizeQueueOwner(ownerId);
  const localItems = readLocalQueue(owner);
  const stored = await idbGet(owner);
  if (!stored) {
    if (localItems.length > 0) {
      await persistQueueToIndexedDb(owner, localItems);
    }
    return localItems;
  }
  if (queueCountsMatch(localItems.length, stored.count)) {
    return stored.items;
  }
  // localStorage eviction: restore the durable IndexedDB copy. Do not delete either side.
  if (localItems.length === 0 && stored.items.length > 0) {
    safeSetLocalStorage(getScopedOfflineQueueKey(owner), JSON.stringify(stored.items));
    return stored.items;
  }
  // Counts differ: keep localStorage as truth and rewrite IndexedDB. Do not delete local.
  await persistQueueToIndexedDb(owner, localItems);
  return localItems;
}

export async function clearIndexedDbQueue(ownerId: string | null | undefined): Promise<void> {
  const owner = normalizeQueueOwner(ownerId);
  await idbDelete(owner);
  try {
    localStorage.removeItem(migrationKey(owner));
  } catch {
    // ignore
  }
}

export function isQueueMigratedToIndexedDb(ownerId: string | null | undefined): boolean {
  try {
    return localStorage.getItem(migrationKey(normalizeQueueOwner(ownerId))) === '1';
  } catch {
    return false;
  }
}
