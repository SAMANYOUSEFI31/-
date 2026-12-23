/**
 * The purchase that left for the gateway from this device. The address the gateway sends the payer
 * back to names the purchase too; this copy covers the payer who paid and closed the bank page.
 * It is only a reminder to ask the server; the server alone decides what was paid.
 */
import {
  normalizeUserId,
  safeGetLocalStorage,
  safeRemoveLocalStorage,
  safeSetLocalStorage,
} from '../../sync/storageCore';
import { PAYMENT_RETURN_PARAM } from '../../../shared/config/paymentReturn';

export const PENDING_PAYMENT_PREFIX = 'bushido_pending_payment_';
/** After a day the server's sweep owns it, and an unclear purchase must not block a new one here. */
const PENDING_PAYMENT_TTL_MS = 24 * 60 * 60 * 1000;
const AUTHORITY_MAX_CHARS = 200;

const keyFor = (userId?: string | null) => {
  const owner = normalizeUserId(userId);
  return owner ? `${PENDING_PAYMENT_PREFIX}${owner}` : null;
};

export function rememberPendingPayment(userId: string | null | undefined, authority: string, now = Date.now()): void {
  const key = keyFor(userId);
  if (key) safeSetLocalStorage(key, JSON.stringify({ authority, at: now }));
}

export function clearPendingPayment(userId: string | null | undefined): void {
  const key = keyFor(userId);
  if (key) safeRemoveLocalStorage(key);
}

export function readPendingPayment(userId: string | null | undefined, now = Date.now()): string | null {
  const key = keyFor(userId);
  const raw = key ? safeGetLocalStorage(key) : null;
  if (!raw) return null;
  try {
    const { authority, at } = JSON.parse(raw) as { authority?: unknown; at?: unknown };
    if (typeof authority === 'string' && authority && typeof at === 'number' && now - at < PENDING_PAYMENT_TTL_MS) {
      return authority;
    }
  } catch {
    // unreadable: dropped below
  }
  clearPendingPayment(userId);
  return null;
}

/** The purchase named in the address after the gateway's return, or null. */
export function readReturnedPayment(search: string): string | null {
  const authority = new URLSearchParams(search).get(PAYMENT_RETURN_PARAM)?.trim() ?? '';
  return authority && authority.length <= AUTHORITY_MAX_CHARS ? authority : null;
}
