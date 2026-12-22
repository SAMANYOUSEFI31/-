import { ANALYTICS_CONFIG } from '../../../shared/config/analyticsConfig';
import {
  safeGetLocalStorage,
  safeSetLocalStorage,
  safeRemoveLocalStorage,
} from '../../sync/storageCore';
import type { BufferedAnalyticsEvent } from './types';

export const ANALYTICS_BUFFER_KEY = 'bushido_analytics_event_buffer_v1';
export const ANALYTICS_LAST_OPENED_KEY = 'bushido_analytics_last_opened_at_v1';
export const ANALYTICS_SESSION_KEY = 'bushido_analytics_session_id_v1';

/** In-memory mirror so emitter still works when localStorage is unavailable (tests / private mode). */
let memoryBuffer: BufferedAnalyticsEvent[] = [];
let memorySessionId: string | null = null;
let memoryLastOpenedAt: number | null = null;

function readJsonArray(raw: string | null): BufferedAnalyticsEvent[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof item.name === 'string' &&
        typeof item.clientTs === 'string'
    ) as BufferedAnalyticsEvent[];
  } catch {
    return [];
  }
}

function capBuffer(events: BufferedAnalyticsEvent[]): BufferedAnalyticsEvent[] {
  if (events.length <= ANALYTICS_CONFIG.maxBufferSize) return events;
  return events.slice(events.length - ANALYTICS_CONFIG.maxBufferSize);
}

export function loadAnalyticsBuffer(): BufferedAnalyticsEvent[] {
  const fromLs = readJsonArray(safeGetLocalStorage(ANALYTICS_BUFFER_KEY));
  if (fromLs.length > 0) {
    memoryBuffer = fromLs;
    return fromLs;
  }
  return [...memoryBuffer];
}

export function saveAnalyticsBuffer(events: BufferedAnalyticsEvent[]): void {
  const capped = capBuffer(events);
  memoryBuffer = capped;
  try {
    safeSetLocalStorage(ANALYTICS_BUFFER_KEY, JSON.stringify(capped));
  } catch {
    // Never break UI on storage quota / private mode
  }
}

export function clearAnalyticsBuffer(): void {
  memoryBuffer = [];
  safeRemoveLocalStorage(ANALYTICS_BUFFER_KEY);
}

export function appendAnalyticsEvent(event: BufferedAnalyticsEvent): BufferedAnalyticsEvent[] {
  const next = capBuffer([...loadAnalyticsBuffer(), event]);
  saveAnalyticsBuffer(next);
  return loadAnalyticsBuffer();
}

export function takeAnalyticsBatch(
  max = ANALYTICS_CONFIG.maxBatchSize
): { batch: BufferedAnalyticsEvent[]; remaining: BufferedAnalyticsEvent[] } {
  const all = loadAnalyticsBuffer();
  const batch = all.slice(0, max);
  const remaining = all.slice(batch.length);
  return { batch, remaining };
}

export function getOrCreateAnalyticsSessionId(): string {
  const existing = safeGetLocalStorage(ANALYTICS_SESSION_KEY) || memorySessionId;
  if (existing && existing.trim()) {
    memorySessionId = existing.trim();
    return memorySessionId;
  }
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `sess-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  memorySessionId = id;
  safeSetLocalStorage(ANALYTICS_SESSION_KEY, id);
  return id;
}

export function readLastOpenedAt(): number | null {
  const raw = safeGetLocalStorage(ANALYTICS_LAST_OPENED_KEY);
  if (raw) {
    const n = Number(raw);
    if (Number.isFinite(n)) {
      memoryLastOpenedAt = n;
      return n;
    }
  }
  return memoryLastOpenedAt;
}

export function writeLastOpenedAt(ts = Date.now()): void {
  memoryLastOpenedAt = ts;
  safeSetLocalStorage(ANALYTICS_LAST_OPENED_KEY, String(ts));
}

/** Forget everything tied to the account that just left: events, session id, last-opened time. */
export function clearAnalyticsIdentity(): void {
  clearAnalyticsBuffer();
  memorySessionId = null;
  memoryLastOpenedAt = null;
  safeRemoveLocalStorage(ANALYTICS_SESSION_KEY);
  safeRemoveLocalStorage(ANALYTICS_LAST_OPENED_KEY);
}

/** Test helper */
export function resetAnalyticsBufferMemoryForTests(): void {
  memoryBuffer = [];
  memorySessionId = null;
  memoryLastOpenedAt = null;
}
