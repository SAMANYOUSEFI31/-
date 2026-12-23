import { isGuideLesson, type GuideDayContent } from '../../../shared/offer/guideProgram';
import { safeGetLocalStorage, safeSetLocalStorage } from '../../sync/storageUtils';

export const PROGRESS_KEY = 'bushido_bootcamp_progress_cache_v1';

/** Lessons this account may read, kept for offline reading (ADR-044). Wiped on logout. */
export const GUIDE_LESSONS_KEY = 'bushido_guide_lessons_cache_v1';

export type GuideLessonMap = Record<number, GuideDayContent>;

function toLessonMap(days: unknown): GuideLessonMap {
  const map: GuideLessonMap = {};
  if (!Array.isArray(days)) return map;
  for (const day of days) {
    if (day && Number.isInteger(day.dayIndex) && isGuideLesson(day)) map[day.dayIndex] = day;
  }
  return map;
}

export function readCachedLessons(programId: string): GuideLessonMap {
  const raw = safeGetLocalStorage(GUIDE_LESSONS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed?.programId === programId ? toLessonMap(parsed.days) : {};
  } catch {
    return {};
  }
}

/** Replace the kept lessons with what the server returned: only what is readable now stays. */
export function cacheLessonsFromServer(program: { id?: unknown; days?: unknown } | null | undefined): GuideLessonMap | null {
  if (typeof program?.id !== 'string' || !Array.isArray(program.days)) return null;
  const map = toLessonMap(program.days);
  safeSetLocalStorage(GUIDE_LESSONS_KEY, JSON.stringify({ programId: program.id, days: Object.values(map) }));
  return map;
}

export interface CachedGuideProgress {
  programId: string;
  dayIndex: number;
  completed: boolean;
  completedAt?: string | null;
  note?: string | null;
  revision: number;
  /** Marked read on this device and not yet accepted by the server. */
  pendingSync?: boolean;
}

export function readCachedProgressList(): CachedGuideProgress[] {
  const raw = safeGetLocalStorage(PROGRESS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CachedGuideProgress[]) : [];
  } catch {
    return [];
  }
}

/** Lessons of one program marked read, as this device knows them. */
export function readCachedReadDays(programId: string): Set<number> {
  return new Set(
    readCachedProgressList()
      .filter((p) => p.programId === programId && p.completed)
      .map((p) => p.dayIndex)
  );
}

function writeProgressList(list: CachedGuideProgress[]): void {
  safeSetLocalStorage(PROGRESS_KEY, JSON.stringify(list));
}

export function upsertCachedProgress(entry: CachedGuideProgress): CachedGuideProgress[] {
  const list = readCachedProgressList().filter(
    (item) => !(item.programId === entry.programId && item.dayIndex === entry.dayIndex)
  );
  list.push(entry);
  writeProgressList(list);
  return list;
}

function removeCachedProgress(programId: string, dayIndex: number): void {
  writeProgressList(
    readCachedProgressList().filter((item) => !(item.programId === programId && item.dayIndex === dayIndex))
  );
}

export type GuideProgressSendResult = 'saved' | 'rejected' | 'retry';

/** One POST of a lesson-read mark. `rejected` = the server refused it (4xx); `retry` = network/5xx. */
export async function sendGuideProgress(
  authToken: string,
  entry: CachedGuideProgress
): Promise<GuideProgressSendResult> {
  try {
    const { pendingSync: _pending, ...body } = entry;
    const res = await fetch('/api/bootcamp/progress', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) return 'saved';
    return res.status >= 400 && res.status < 500 ? 'rejected' : 'retry';
  } catch {
    return 'retry';
  }
}

/**
 * Sends every mark made offline. The server is the truth: a refused mark is removed locally
 * instead of staying "read" on one device only.
 */
export async function flushPendingGuideProgress(authToken: string): Promise<{ saved: number; rejected: number }> {
  let saved = 0;
  let rejected = 0;
  for (const entry of readCachedProgressList().filter((p) => p.pendingSync)) {
    const result = await sendGuideProgress(authToken, entry);
    if (result === 'saved') {
      upsertCachedProgress({ ...entry, pendingSync: false });
      saved += 1;
    } else if (result === 'rejected') {
      removeCachedProgress(entry.programId, entry.dayIndex);
      rejected += 1;
    }
  }
  return { saved, rejected };
}

/**
 * Bring the server's marks and readable lessons into this device's cache. Marks not yet accepted by the server stay
 * as they are. Returns the response body (the guide screen reads its pass fields), or null when refused.
 */
export async function refreshGuideProgressCache(authToken: string): Promise<Record<string, unknown> | null> {
  const res = await fetch('/api/bootcamp/me', { headers: { Authorization: `Bearer ${authToken}` } });
  if (!res.ok) return null;
  const data = await res.json();
  cacheLessonsFromServer(data?.program);
  const pending = new Set(
    readCachedProgressList().filter((p) => p.pendingSync).map((p) => `${p.programId}:${p.dayIndex}`)
  );
  for (const row of Array.isArray(data?.progress) ? data.progress : []) {
    if (pending.has(`${row.programId}:${row.dayIndex}`)) continue;
    upsertCachedProgress({
      programId: row.programId,
      dayIndex: row.dayIndex,
      completed: Boolean(row.completed),
      completedAt: row.completedAt,
      note: row.note,
      revision: row.revision ?? 1,
    });
  }
  return data;
}
