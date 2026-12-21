/**
 * Keep user intent after 409/428.
 * Daily ticks keep a last-change trace. Long notes keep the local copy beside the server copy.
 */
import { safeGetLocalStorage, safeSetLocalStorage, safeRemoveLocalStorage, normalizeQueueOwner } from './storageCore';

export type TickChangeTrace = {
  date: string;
  local: Record<string, unknown>;
  notedAt: number;
};

export type NoteConflictChoice = {
  entity: 'daily-notes' | 'review-note' | 'autopsy-notes';
  entityId: string;
  localText: string;
  serverText: string;
  notedAt: number;
};

const TRACE_PREFIX = 'bushido_tick_trace_';
const NOTE_PREFIX = 'bushido_note_conflict_';

function traceKey(ownerId: string | null | undefined, date: string): string {
  return `${TRACE_PREFIX}${normalizeQueueOwner(ownerId)}_${date}`;
}

function noteKey(ownerId: string | null | undefined, entity: string, entityId: string): string {
  return `${NOTE_PREFIX}${normalizeQueueOwner(ownerId)}_${entity}_${entityId}`;
}

export function recordTickChangeTrace(
  ownerId: string | null | undefined,
  date: string,
  local: Record<string, unknown>
): void {
  const payload: TickChangeTrace = { date, local, notedAt: Date.now() };
  safeSetLocalStorage(traceKey(ownerId, date), JSON.stringify(payload));
}

export function readTickChangeTrace(
  ownerId: string | null | undefined,
  date: string
): TickChangeTrace | null {
  const raw = safeGetLocalStorage(traceKey(ownerId, date));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as TickChangeTrace;
  } catch {
    return null;
  }
}

export function recordNoteConflict(
  ownerId: string | null | undefined,
  conflict: Omit<NoteConflictChoice, 'notedAt'>
): void {
  if (conflict.localText === conflict.serverText) return;
  const payload: NoteConflictChoice = { ...conflict, notedAt: Date.now() };
  safeSetLocalStorage(noteKey(ownerId, conflict.entity, conflict.entityId), JSON.stringify(payload));
}

export function readNoteConflict(
  ownerId: string | null | undefined,
  entity: NoteConflictChoice['entity'],
  entityId: string
): NoteConflictChoice | null {
  const raw = safeGetLocalStorage(noteKey(ownerId, entity, entityId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as NoteConflictChoice;
  } catch {
    return null;
  }
}

export function clearNoteConflict(
  ownerId: string | null | undefined,
  entity: NoteConflictChoice['entity'],
  entityId: string
): void {
  safeRemoveLocalStorage(noteKey(ownerId, entity, entityId));
}

export function notesDiffer(localText: unknown, serverText: unknown): boolean {
  return String(localText ?? '') !== String(serverText ?? '');
}
