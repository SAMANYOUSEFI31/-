import { safeGetLocalStorage, safeSetLocalStorage } from '../../sync/storageUtils';
import type { BootcampProgramContent } from '../../../shared/offer/guideProgram';

const PROGRAM_KEY = 'bushido_bootcamp_program_cache_v1';
const PROGRESS_KEY = 'bushido_bootcamp_progress_cache_v1';
const ENTITLEMENT_KEY = 'bushido_bootcamp_entitlement_cache_v1';

export interface CachedBootcampProgress {
  programId: string;
  dayIndex: number;
  completed: boolean;
  completedAt?: string | null;
  note?: string | null;
  revision: number;
  pendingSync?: boolean;
}

export interface CachedEntitlement {
  entitled: boolean;
  expiresAt: string | null;
  reason: string;
  cachedAt: string;
}

export function cacheBootcampProgram(program: BootcampProgramContent): void {
  safeSetLocalStorage(PROGRAM_KEY, JSON.stringify(program));
}

export function readCachedBootcampProgram(): BootcampProgramContent | null {
  const raw = safeGetLocalStorage(PROGRAM_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BootcampProgramContent;
  } catch {
    return null;
  }
}

export function cacheBootcampEntitlement(entitlement: CachedEntitlement): void {
  safeSetLocalStorage(ENTITLEMENT_KEY, JSON.stringify(entitlement));
}

export function readCachedBootcampEntitlement(): CachedEntitlement | null {
  const raw = safeGetLocalStorage(ENTITLEMENT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CachedEntitlement;
  } catch {
    return null;
  }
}

export function upsertCachedProgress(entry: CachedBootcampProgress): CachedBootcampProgress[] {
  const list = readCachedProgressList().filter(
    (item) => !(item.programId === entry.programId && item.dayIndex === entry.dayIndex)
  );
  list.push(entry);
  safeSetLocalStorage(PROGRESS_KEY, JSON.stringify(list));
  return list;
}

export function readCachedProgressList(): CachedBootcampProgress[] {
  const raw = safeGetLocalStorage(PROGRESS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CachedBootcampProgress[]) : [];
  } catch {
    return [];
  }
}

export function enqueueBootcampProgressMutation(entry: CachedBootcampProgress): void {
  const queued = upsertCachedProgress({ ...entry, pendingSync: true });
  const queueRaw = safeGetLocalStorage('bushido_offline_queue_v1');
  let queue: any[] = [];
  try {
    queue = queueRaw ? JSON.parse(queueRaw) : [];
    if (!Array.isArray(queue)) queue = [];
  } catch {
    queue = [];
  }
  queue.push({
    type: 'bootcamp.progress.upsert',
    payload: entry,
    createdAt: new Date().toISOString(),
  });
  safeSetLocalStorage('bushido_offline_queue_v1', JSON.stringify(queue));
  void queued;
}
