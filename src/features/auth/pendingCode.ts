import { safeGetLocalStorage, safeRemoveLocalStorage, safeSetLocalStorage } from '../../sync/storageCore';

/**
 * A sign-in code that was sent and not used yet. Reading the SMS means leaving the app, and the
 * page may be dropped meanwhile; most of all in the browser inside Instagram, where even the tab
 * is gone. On return the app opens on the code step by itself, not on a new SMS (ADR-051 §2).
 * localStorage because sessionStorage ends with the tab; it holds the number until the code expires.
 */
export interface PendingCode {
  phone: string;
  /** Epoch ms. */
  expiresAt: number;
  resendAt: number;
  /** Sign-in was the first step of «شروع فصل», so the season form comes after it. */
  forSeason: boolean;
}

const KEY = 'bushido_pending_code';

export function writePendingCode(pending: PendingCode): void {
  safeSetLocalStorage(KEY, JSON.stringify(pending));
}

export function clearPendingCode(): void {
  safeRemoveLocalStorage(KEY);
}

export function readPendingCode(now = Date.now()): PendingCode | null {
  const stored = safeGetLocalStorage(KEY);
  if (!stored) return null;
  try {
    const raw = JSON.parse(stored);
    if (typeof raw?.phone === 'string' && Number(raw.expiresAt) > now) {
      return {
        phone: raw.phone,
        expiresAt: Number(raw.expiresAt),
        resendAt: Number(raw.resendAt) || 0,
        forSeason: raw.forSeason === true,
      };
    }
  } catch {
    // unreadable: same as none
  }
  clearPendingCode();
  return null;
}
