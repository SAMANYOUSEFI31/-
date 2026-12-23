import type { UserProfile } from '../../../shared/types';
import { passFieldsFromServer } from '../../../shared/offer/entitlement';

/** A refusal from the server, or a network failure (`code: 'NETWORK'`), with a sentence to show. */
export class AuthRequestError extends Error {
  constructor(message: string, readonly code: string, readonly retryAfterSeconds = 0) {
    super(message);
  }
}

const OFFLINE_FA = 'ارتباط با سرور برقرار نشد؛ اینترنت را بررسی کن و دوباره بزن.';
const FAILED_FA = 'انجام نشد؛ کمی بعد دوباره امتحان کن.';

export async function postAuth(path: string, body: Record<string, unknown>): Promise<any> {
  const res = await fetch(`/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!res) throw new AuthRequestError(OFFLINE_FA, 'NETWORK');
  const data = await res.json().catch(() => null);
  if (data?.offline) throw new AuthRequestError(OFFLINE_FA, 'NETWORK');
  if (!res.ok || !data?.success) {
    throw new AuthRequestError(data?.messageFa || FAILED_FA, data?.code || 'FAILED', Number(data?.retryAfterSeconds) || 0);
  }
  return data;
}

export function profileFromServer(user: any): UserProfile {
  return {
    id: user.id,
    name: user.name || 'کاربر',
    email: user.email || undefined,
    phoneNumber: user.phoneNumber || undefined,
    isAdmin: Boolean(user.isAdmin),
    ...passFieldsFromServer(user),
    paymentRefId: user.paymentRefId,
  };
}
