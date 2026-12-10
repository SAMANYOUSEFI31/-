/**
 * Session token store — Phase 1 of the HttpOnly migration plan.
 *
 * Goals for this phase (offline sync preserved):
 * 1. Stop persisting JWTs in localStorage (survives browser restart / shared devices).
 * 2. Keep tokens in sessionStorage + in-memory for the active tab (Bearer still used
 *    by offline replay and impersonation until Phase 2 cookie cutover).
 * 3. Purge any residual localStorage token without adopting it (no active users / no legacy compat).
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
 * Purge residual localStorage auth token without adopting it into session.
 */
export function migrateLegacyAuthTokenFromLocalStorage(): string | null {
  if (safeGetLocalStorage(TOKEN_KEY)) {
    safeRemoveLocalStorage(TOKEN_KEY);
  }
  return null;
}

/**
 * Read the active session token (memory → sessionStorage). Residual localStorage is purged.
 */
export function readSessionToken(): string | null {
  if (memoryToken !== undefined) {
    return memoryToken;
  }

  const fromSession = normalizeToken(safeGetSessionStorage(TOKEN_KEY));
  if (fromSession) {
    memoryToken = fromSession;
    if (safeGetLocalStorage(TOKEN_KEY)) {
      safeRemoveLocalStorage(TOKEN_KEY);
    }
    return fromSession;
  }

  // No adopt: drop any leftover durable token.
  migrateLegacyAuthTokenFromLocalStorage();
  memoryToken = null;
  return null;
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
 * Clear all known auth-token storage locations (memory, session, residual local).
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
    sessionStorage: safeGetSessionStorage(TOKEN_KEY),
    localStorage: safeGetLocalStorage(TOKEN_KEY)
  };
}
