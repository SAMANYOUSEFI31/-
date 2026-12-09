/**
 * Session token store — Phase 1 of the HttpOnly migration plan.
 *
 * Goals for this phase (no mass logout, offline sync preserved):
 * 1. Stop persisting JWTs in localStorage (survives browser restart / shared devices).
 * 2. Keep tokens in sessionStorage + in-memory for the active tab (Bearer still used
 *    by offline replay and impersonation until Phase 2 cookie cutover).
 * 3. One-shot migrate any legacy localStorage token → sessionStorage without signing the user out.
 *
 * Phase 2 (later PR): HttpOnly Secure SameSite cookie becomes primary; client stops
 * reading tokens from JS storage; offline fetch uses credentials: 'include'.
 */

import {
  TOKEN_KEY,
  safeGetLocalStorage,
  safeRemoveLocalStorage,
  safeGetSessionStorage,
  safeSetSessionStorage,
  safeRemoveSessionStorage
} from '../../sync/storageCore';

let memoryToken: string | null | undefined;

function normalizeToken(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * One-shot migration: legacy localStorage → sessionStorage, then purge localStorage.
 * Safe for existing users — does not invalidate the JWT or wipe offline queues.
 */
export function migrateLegacyAuthTokenFromLocalStorage(): string | null {
  const legacy = normalizeToken(safeGetLocalStorage(TOKEN_KEY));
  if (!legacy) return null;

  const existingSession = normalizeToken(safeGetSessionStorage(TOKEN_KEY));
  if (!existingSession) {
    safeSetSessionStorage(TOKEN_KEY, legacy);
  }
  safeRemoveLocalStorage(TOKEN_KEY);
  return existingSession || legacy;
}

/**
 * Read the active session token (memory → sessionStorage → legacy localStorage migrate).
 */
export function readSessionToken(): string | null {
  if (memoryToken !== undefined) {
    return memoryToken;
  }

  const fromSession = normalizeToken(safeGetSessionStorage(TOKEN_KEY));
  if (fromSession) {
    memoryToken = fromSession;
    // Defense-in-depth: never leave a durable copy in localStorage.
    if (safeGetLocalStorage(TOKEN_KEY)) {
      safeRemoveLocalStorage(TOKEN_KEY);
    }
    return fromSession;
  }

  const migrated = migrateLegacyAuthTokenFromLocalStorage();
  memoryToken = migrated;
  return migrated;
}

/**
 * Persist a fresh session token for the current tab only (not localStorage).
 */
export function writeSessionToken(token: string): void {
  const normalized = normalizeToken(token);
  memoryToken = normalized;
  if (normalized) {
    safeSetSessionStorage(TOKEN_KEY, normalized);
  } else {
    safeRemoveSessionStorage(TOKEN_KEY);
  }
  safeRemoveLocalStorage(TOKEN_KEY);
}

/**
 * Clear all known auth-token storage locations (memory, session, legacy local).
 */
export function clearSessionToken(): void {
  memoryToken = null;
  safeRemoveSessionStorage(TOKEN_KEY);
  safeRemoveLocalStorage(TOKEN_KEY);
}

/** Test helper: reset in-memory cache without touching web storage mocks. */
export function resetSessionTokenMemoryForTests(): void {
  memoryToken = undefined;
}

export function getSessionTokenStorageLocations(): {
  memory: string | null | undefined;
  sessionStorage: string | null;
  localStorage: string | null;
} {
  return {
    memory: memoryToken,
    sessionStorage: normalizeToken(safeGetSessionStorage(TOKEN_KEY)),
    localStorage: normalizeToken(safeGetLocalStorage(TOKEN_KEY))
  };
}
