/**
 * Provider-Neutral Payment Gateway Adapter Core
 * Phase 5A: Work Package 7
 *
 * NOTE: The final payment provider has not been selected.
 * This adapter layer establishes a provider-neutral boundary:
 * - Application-owned domain inputs and outputs
 * - No dependency on any single provider's raw payload
 * - Development simulator clearly isolated from production
 * - Production fails closed when no provider is active
 */

import {
  PaymentGatewayAdapter,
  PaymentRequestParams,
  PaymentRequestResult,
  PaymentVerifyParams,
  PaymentVerificationResult,
  NormalizedPaymentError
} from './types.js';
import { isPublicProduction, getAppEnvironment, isMockPaymentEnabled } from '../config/security.js';

export const SIMULATOR_MODE = 'provider-simulator-dev';

export class ProviderNeutralSimulatorAdapter implements PaymentGatewayAdapter {
  public readonly name = 'Provider Neutral Dev Simulator';
  public readonly mode = 'provider-simulator-dev';

  async requestPayment(params: PaymentRequestParams): Promise<PaymentRequestResult> {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000).toString();
    const authority = `A${Date.now()}${randomSuffix}`;
    const paymentUrl = `/mock-gateway?authority=${authority}&amount=${params.amount}`;

    return {
      authority,
      paymentUrl,
      amount: params.amount,
      planId: params.planId,
      mode: this.mode
    };
  }

  buildRedirectUrl(authority: string): string {
    return `/mock-gateway?authority=${encodeURIComponent(authority)}`;
  }

  readReturnAuthority(params: Record<string, unknown>): string | null {
    return typeof params.authority === 'string' && params.authority ? params.authority : null;
  }

  async verifyPayment(params: PaymentVerifyParams): Promise<PaymentVerificationResult> {
    const randomRef = Math.floor(10000000 + Math.random() * 90000000).toString();
    const randomPan = `6037-99**-****-${Math.floor(1000 + Math.random() * 9000)}`;

    return {
      success: true,
      status: 'SUCCESS',
      refId: `REF-${randomRef}`,
      cardPan: randomPan
    };
  }

  normalizeProviderError(error: unknown): NormalizedPaymentError {
    if (error && typeof error === 'object' && 'code' in error && 'messageFa' in error) {
      const err = error as any;
      const retryable = Boolean(err.retryable);
      return {
        code: String(err.code || 'PAYMENT_FAILED'),
        messageFa: String(err.messageFa || 'خطا در ارتباط با درگاه پرداخت.'),
        retryable,
        failureClassification: err.failureClassification || (retryable ? 'RETRYABLE_ERROR' : 'AMBIGUOUS_RESULT')
      };
    }
    const rawMsg = error instanceof Error ? error.message : String(error);
    const isNetworkOrTimeout = /timeout|econnrefused|econnreset|etimedout|socket|network|unreachable|unavailable|temporary/i.test(rawMsg);
    if (isNetworkOrTimeout) {
      return {
        code: 'PAYMENT_TEMPORARY_ERROR',
        messageFa: 'خطای موقت در ارتباط با درگاه پرداخت. لطفاً پس از چند لحظه دوباره تلاش کنید.',
        retryable: true,
        failureClassification: 'RETRYABLE_ERROR'
      };
    }
    return {
      code: 'PAYMENT_UNRESOLVED',
      messageFa: 'پاسخ قطعی از درگاه دریافت نشد. وضعیت تراکنش در انتظار بررسی باقی ماند.',
      retryable: true,
      failureClassification: 'AMBIGUOUS_RESULT'
    };
  }
}

let activeAdapterOverride: PaymentGatewayAdapter | null = null;

/**
 * Set an explicit payment gateway adapter (restricted strictly to non-production testing environments).
 * In public production or invalid environments, setting an adapter override is rejected/ignored regardless of ALLOW_TEST_SHORTCUTS.
 * Clearing the override (passing null) is always permitted for test cleanup.
 */
export function setPaymentAdapterOverride(adapter: PaymentGatewayAdapter | null): void {
  if (adapter !== null && (isPublicProduction() || getAppEnvironment() === 'production' || getAppEnvironment() === 'invalid')) {
    // Fail closed: Never allow simulator/mock override in production or invalid environment
    return;
  }
  activeAdapterOverride = adapter;
}

/**
 * Resolves the active payment gateway adapter based on environment.
 * In public production or invalid environments, a simulator or test override must NEVER be returned,
 * and production without a configured real provider must return null.
 * In staging, simulated payment is returned only when staging shortcuts are explicitly enabled.
 */
export function getPaymentAdapter(): PaymentGatewayAdapter | null {
  const env = getAppEnvironment();
  // Absolute production and invalid environment isolation: fail closed
  if (env === 'production' || env === 'invalid') {
    return null;
  }

  // Staging isolation: fail closed unless staging shortcuts are explicitly enabled
  if (env === 'staging' && !isMockPaymentEnabled()) {
    return null;
  }

  if (activeAdapterOverride) {
    return activeAdapterOverride;
  }

  // Development / test simulator (or staging when shortcuts enabled)
  return new ProviderNeutralSimulatorAdapter();
}
