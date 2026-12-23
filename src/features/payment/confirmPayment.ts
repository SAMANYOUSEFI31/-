import type { UserProfile } from '../../../shared/types';
import { PAYMENT_NOT_PAID_CODE } from '../../../shared/config/paymentReturn';
import { readSessionToken } from '../../shared/auth/sessionTokenStore';
import { validateAuthoritativePaymentResponse, type AuthoritativePaymentReceipt } from './paymentValidation';
import { clearPendingPayment } from './pendingPayment';

export type PaymentConfirmation =
  | { status: 'paid'; user: UserProfile; receipt: AuthoritativePaymentReceipt }
  /** Settled without a purchase: the gateway saw no payment, rejected it, or it is not this account's. */
  | { status: 'not_paid' | 'rejected'; messageFa: string }
  /** Nobody knows yet: the same purchase can be asked about again. */
  | { status: 'unknown'; messageFa: string };

const SETTLED_REFUSALS = new Set(['TRANSACTION_ALREADY_FAILED', 'NOT_FOUND', 'FORBIDDEN']);

/** Ask the server what happened to one purchase. Never throws; a settled answer drops the reminder. */
export async function confirmPayment(authority: string, userProfile: UserProfile): Promise<PaymentConfirmation> {
  const token = readSessionToken();
  if (!token) return { status: 'unknown', messageFa: 'نشست تمام شده است؛ دوباره وارد حساب شو.' };
  try {
    const res = await fetch('/api/payment/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ authority })
    });
    const data = await res.json();
    if (data?.code === PAYMENT_NOT_PAID_CODE) {
      clearPendingPayment(userProfile.id);
      return { status: 'not_paid', messageFa: data.messageFa };
    }
    if (res.status >= 400 && res.status < 500 && (data?.retryable === false || SETTLED_REFUSALS.has(data?.code))) {
      clearPendingPayment(userProfile.id);
      return { status: 'rejected', messageFa: data.messageFa || 'این پرداخت تأیید نشد.' };
    }

    // Strict server-authoritative validation (Phase 5A WP1)
    const validation = validateAuthoritativePaymentResponse(
      { data, currentUserId: userProfile.id, expectedAuthority: authority },
      userProfile
    );
    if (!validation.valid || !validation.validatedUser || !validation.receipt) {
      return { status: 'unknown', messageFa: validation.errorMessageFa || 'پاسخ تأیید تراکنش نامعتبر است.' };
    }
    clearPendingPayment(userProfile.id);
    return { status: 'paid', user: validation.validatedUser, receipt: validation.receipt };
  } catch (err) {
    console.error('Verify error:', err);
    return { status: 'unknown', messageFa: 'پاسخ تأیید پرداخت نرسید؛ اینترنت را بررسی کن و دوباره امتحان کن.' };
  }
}
