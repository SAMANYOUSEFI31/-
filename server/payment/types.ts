/**
 * Provider-Neutral Payment Architecture Core - Types & Interfaces
 * Phase 5A: Provider-Neutral Payment Integrity Core
 */

export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED';

export type PaymentFailureClassification =
  | 'DEFINITIVE_REJECTION'
  | 'RETRYABLE_ERROR'
  | 'AMBIGUOUS_RESULT'
  /**
   * The gateway answers clearly that nobody has paid this transaction yet. Not a rejection: the
   * payer may still be on the gateway page, so the row stays PENDING until it is too old to be paid.
   */
  | 'NOT_PAID';

export interface PaymentRequestParams {
  userId: string;
  planId: string;
  /**
   * Whole Toman from the server catalog. A gateway that takes Rial converts once, in its adapter
   * (`tomanToRial` in shared/config/plans.ts), and checks the verify amount in the same unit.
   */
  amount: number;
  description?: string;
  /**
   * Where the gateway sends the payer back (`PAYMENT_CALLBACK_PATH` on this deployment). Null when
   * the public address is unknown: a live adapter must then refuse instead of guessing one.
   */
  callbackUrl?: string | null;
}

export interface PaymentRequestResult {
  authority: string;
  paymentUrl: string;
  amount: number;
  planId: string;
  mode: string;
}

export interface PaymentVerifyParams {
  authority: string;
  expectedAmount: number;
}

export interface SuccessfulPaymentVerificationResult {
  success: true;
  status: 'SUCCESS';
  refId: string;
  cardPan?: string | null;
  errorCode?: never;
  errorMessageFa?: string;
  retryable?: false;
  failureClassification?: never;
}

export interface FailedPaymentVerificationResult {
  success: false;
  status: 'FAILED';
  refId?: never;
  cardPan?: never;
  errorCode?: string;
  errorMessageFa?: string;
  retryable: boolean;
  failureClassification: PaymentFailureClassification;
}

export type PaymentVerificationResult =
  | SuccessfulPaymentVerificationResult
  | FailedPaymentVerificationResult;

export interface NormalizedPaymentError {
  code: string;
  messageFa: string;
  retryable: boolean;
  failureClassification?: PaymentFailureClassification;
}

export interface PaymentGatewayAdapter {
  name: string;
  mode: string;
  requestPayment(params: PaymentRequestParams): Promise<PaymentRequestResult>;
  buildRedirectUrl(authority: string): string;
  /**
   * The transaction id in the gateway's return request (query or form body), or null. Only the id:
   * the «status» a return claims is never trusted, `verifyPayment` is asked instead.
   */
  readReturnAuthority(params: Record<string, unknown>): string | null;
  /**
   * Must answer SUCCESS again for a transaction that was already verified (gateways have a separate
   * code for it): a timeout after the first success is retried through here.
   */
  verifyPayment(params: PaymentVerifyParams): Promise<PaymentVerificationResult>;
  normalizeProviderError(error: unknown): NormalizedPaymentError;
}
