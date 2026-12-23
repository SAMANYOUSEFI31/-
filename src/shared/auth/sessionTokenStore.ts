/**
 * Session token store (ADR-051 §3).
 *
 * - The JWT of a fresh sign-in or an impersonation lives in this tab only (memory + sessionStorage),
 *   never in localStorage.
 * - After the app is closed and opened again there is no tab token. The HttpOnly cookie still holds
 *   the session, so the tab sends a marker, `device:<account id>`, in place of the token. The server
 *   (server/utils/authCookie.ts) then uses the cookie, and only if it is that account's. The marker
 *   is no secret. Offline it lets the account's own data open and its writes wait in the queue.
 */

import {
  ACTIVE_ACCOUNT_KEY,
  TOKEN_KEY,
  normalizeUserId,
  safeGetLocalStorage,
  safeRemoveLocalStorage,
  safeGetSessionStorage,
  safeSetSessionStorage,
  safeRemoveSessionStorage
} from '../../sync/storageCore';

/** Same prefix as DEVICE_SESSION_PREFIX on the server. */
export const DEVICE_SESSION_PREFIX = 'device:';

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
 * Read the active session token (memory → sessionStorage → device marker). Residual localStorage is purged.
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
  // An account that never logged out here is still signed in by its cookie. Logging out removes
  // the account id, so a cookie that could not be cleared offline is not used again either.
  const owner = normalizeUserId(safeGetLocalStorage(ACTIVE_ACCOUNT_KEY));
  memoryToken = owner ? `${DEVICE_SESSION_PREFIX}${owner}` : null;
  return memoryToken;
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
