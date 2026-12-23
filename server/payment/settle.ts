/**
 * Settling one PENDING purchase with the gateway's answer (ADR-049). The signed-in verify route, the
 * gateway's return and the daily sweep all come through here, so «paid», «rejected» and «unknown»
 * mean the same thing everywhere:
 * - only a confirmed success with a reference id grants the pass (once, atomically);
 * - only a definitive rejection, or «not paid» on a purchase too old to be paid, closes the row;
 * - anything unclear leaves it PENDING for the next attempt.
 */
import {
  completeSubscription,
  listPendingSubscriptions,
  markSubscriptionFailed,
} from '../db/subscriptions.js';
import type { DBSubscription } from '../db/base.js';
import { resolvePublicAppUrl } from '../config/appUrl.js';
import { withTimeout } from '../utils/withTimeout.js';
import { PAYMENT_NOT_PAID_CODE } from '../../shared/config/paymentReturn.js';
import { getPaymentAdapter, SIMULATOR_MODE } from './adapter.js';
import { logPaymentFault } from './faultLog.js';
import type { PaymentFailureClassification, PaymentGatewayAdapter } from './types.js';

export const PAYMENT_CALLBACK_PATH = '/api/payment/callback';

export function paymentCallbackUrl(): string | null {
  const origin = resolvePublicAppUrl();
  return origin ? `${origin}${PAYMENT_CALLBACK_PATH}` : null;
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const PAYMENT_VERIFY_TIMEOUT_MS = 10_000;
/** «Not paid» closes a purchase only after this: no gateway page stays payable for a day. */
export const PAYMENT_ABANDONED_AFTER_MS = DAY_MS;
/** The sweep leaves fresh purchases alone (the payer may still be at the bank) and very old ones too. */
export const RECONCILE_MIN_AGE_MS = 30 * MINUTE_MS;
export const RECONCILE_MAX_AGE_MS = 30 * DAY_MS;
const RECONCILE_LIMIT = 50;
const RECONCILE_BUDGET_MS = 25_000;

type Completed = NonNullable<Awaited<ReturnType<typeof completeSubscription>>>;

export type SettleResult =
  | { status: 'paid'; completed: Completed }
  | {
      status: 'rejected' | 'not_paid' | 'unresolved' | 'missing';
      httpStatus: number;
      code: string;
      messageFa: string;
      retryable?: boolean;
      failureClassification?: PaymentFailureClassification;
    };

export async function settlePayment(
  sub: DBSubscription,
  adapter: PaymentGatewayAdapter,
  options: { expectedUserId?: string; now?: number; timeoutMs?: number } = {}
): Promise<SettleResult> {
  const { authority } = sub;
  let result;
  try {
    result = await withTimeout(
      adapter.verifyPayment({ authority, expectedAmount: sub.amount }),
      options.timeoutMs ?? PAYMENT_VERIFY_TIMEOUT_MS
    );
  } catch (error) {
    // Timeout, transport drop or an unknown error says nothing about the money: stay PENDING.
    const { code, messageFa, retryable } = adapter.normalizeProviderError(error);
    return { status: 'unresolved', httpStatus: retryable ? 503 : 400, code, messageFa, retryable };
  }

  if (!result || !result.success || result.status !== 'SUCCESS') {
    const failure = result && !result.success ? result : null;

    if (failure?.failureClassification === 'NOT_PAID') {
      const age = (options.now ?? Date.now()) - Date.parse(sub.createdAt);
      if (age >= PAYMENT_ABANDONED_AFTER_MS) await markSubscriptionFailed(authority, 'پرداختی انجام نشد.');
      return {
        status: 'not_paid',
        httpStatus: 400,
        code: PAYMENT_NOT_PAID_CODE,
        messageFa: 'درگاه پرداختی برای این خرید ثبت نکرده است. برای خرید، دوباره انتخاب کن.',
        retryable: false,
      };
    }

    const isRetryable = Boolean(
      failure?.retryable ||
      failure?.failureClassification === 'RETRYABLE_ERROR' ||
      failure?.failureClassification === 'AMBIGUOUS_RESULT'
    );
    if (failure && !isRetryable && (failure.failureClassification === 'DEFINITIVE_REJECTION' || failure.retryable === false)) {
      const messageFa = failure.errorMessageFa || 'تراکنش توسط درگاه تایید نشد.';
      await markSubscriptionFailed(authority, messageFa);
      return { status: 'rejected', httpStatus: 400, code: failure.errorCode || 'PAYMENT_FAILED', messageFa, retryable: false };
    }
    return {
      status: 'unresolved',
      httpStatus: 503,
      code: failure?.errorCode || 'PAYMENT_TEMPORARY_ERROR',
      messageFa: failure?.errorMessageFa || 'پاسخ قطعی از درگاه دریافت نشد. وضعیت تراکنش در انتظار تایید باقی ماند.',
      retryable: true,
    };
  }

  // A success without the gateway's reference id is not evidence.
  const refId = typeof result.refId === 'string' ? result.refId.trim() : '';
  if (!refId) {
    return {
      status: 'unresolved',
      httpStatus: 503,
      code: 'INVALID_PROVIDER_SUCCESS_RESPONSE',
      messageFa: 'پاسخ تایید درگاه فاقد شناسه پیگیری معتبر است. وضعیت تراکنش در انتظار بررسی باقی ماند.',
      retryable: true,
      failureClassification: 'AMBIGUOUS_RESULT',
    };
  }

  // The card number may be absent; never invent one.
  const cardPan = typeof result.cardPan === 'string' && result.cardPan.trim() ? result.cardPan.trim() : null;
  let completed: Completed | null;
  try {
    completed = await completeSubscription(authority, refId, cardPan, { expectedUserId: options.expectedUserId });
  } catch (error) {
    // Paid at the gateway, not recorded here. The row stays PENDING and the sweep asks again.
    logPaymentFault('payment_complete_failed', authority, error, { refId });
    throw error;
  }
  return completed
    ? { status: 'paid', completed }
    : { status: 'missing', httpStatus: 404, code: 'NOT_FOUND', messageFa: 'رکورد تراکنش یافت نشد.' };
}

export interface ReconcileSummary {
  checked: number;
  paid: number;
  closed: number;
  stillPending: number;
}

/** Ask the gateway again about every purchase whose payer never came back. */
export async function reconcilePendingPayments(now: number = Date.now()): Promise<ReconcileSummary> {
  const summary: ReconcileSummary = { checked: 0, paid: 0, closed: 0, stillPending: 0 };
  const adapter = getPaymentAdapter();
  // The simulator confirms everything, so a sweep would hand out passes nobody paid for.
  if (!adapter || adapter.mode === SIMULATOR_MODE) return summary;

  const startedAt = Date.now();
  const rows = await listPendingSubscriptions(
    new Date(now - RECONCILE_MAX_AGE_MS),
    new Date(now - RECONCILE_MIN_AGE_MS),
    RECONCILE_LIMIT
  );
  for (const row of rows) {
    if (Date.now() - startedAt > RECONCILE_BUDGET_MS) break;
    summary.checked += 1;
    try {
      const { status } = await settlePayment(row, adapter, { now });
      const abandoned = status === 'not_paid' && now - Date.parse(row.createdAt) >= PAYMENT_ABANDONED_AFTER_MS;
      if (status === 'paid') summary.paid += 1;
      else if (status === 'rejected' || abandoned) summary.closed += 1;
      else summary.stillPending += 1;
    } catch (error) {
      // One bad row must not stop the others; it stays PENDING for the next sweep.
      logPaymentFault('payment_reconcile_row_failed', row.authority, error);
      summary.stillPending += 1;
    }
  }
  console.log(JSON.stringify({ event: 'payment_reconcile', ...summary }));
  return summary;
}
