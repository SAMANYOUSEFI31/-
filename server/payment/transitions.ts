/**
 * Provider-Neutral Payment State Transitions
 * Closed state machine: PENDING -> SUCCESS, PENDING -> FAILED
 * Phase 5A: Work Package 3
 */

import { PaymentStatus } from './types.js';

export class PaymentStateTransitionError extends Error {
  public readonly code = 'PAYMENT_STATE_CONFLICT';
  public readonly currentStatus: string;
  public readonly targetStatus: string;

  constructor(currentStatus: string, targetStatus: string, message?: string) {
    super(
      message ||
        `انتقال نامعتبر وضعیت تراکنش از «${currentStatus}» به «${targetStatus}». وضعیت‌های نهایی برگشت‌ناپذیرند.`
    );
    this.name = 'PaymentStateTransitionError';
    this.currentStatus = currentStatus;
    this.targetStatus = targetStatus;
  }
}

export type PaymentStep = 'apply' | 'noop' | 'refused';

/**
 * The one state machine (PENDING -> SUCCESS | FAILED; both final), as an answer instead of an
 * exception. Repositories branch on it; validateStateTransition throws on 'refused'.
 */
export function paymentStep(rawCurrent: string | null | undefined, rawTarget: string): PaymentStep {
  const current = (rawCurrent || 'PENDING').toUpperCase();
  const target = rawTarget.toUpperCase();
  if (current === target) return 'noop';
  return current === 'PENDING' && (target === 'SUCCESS' || target === 'FAILED') ? 'apply' : 'refused';
}

/**
 * Validates state transition according to Phase 5A closed transition contract:
 * - New payment begins as PENDING.
 * - PENDING may transition to SUCCESS.
 * - PENDING may transition to FAILED.
 * - SUCCESS is terminal.
 * - FAILED is terminal.
 * - SUCCESS cannot become FAILED.
 * - FAILED cannot become SUCCESS.
 * - Repeating an already completed transition is an idempotent no-op.
 * - Unsupported transitions fail closed.
 */
export function validateStateTransition(
  rawCurrent: string | null | undefined,
  rawTarget: string
): { isNoop: boolean; valid: boolean } {
  const current = (rawCurrent || 'PENDING').toUpperCase() as PaymentStatus;
  const target = rawTarget.toUpperCase() as PaymentStatus;

  const step = paymentStep(current, target);
  if (step !== 'refused') return { isNoop: step === 'noop', valid: true };

  // Terminal states cannot transition to another state
  if (current === 'SUCCESS' && target === 'FAILED') {
    throw new PaymentStateTransitionError(current, target, 'تراکنش تایید شده (SUCCESS) قابل تغییر به ناموفق نیست.');
  }

  if (current === 'FAILED' && target === 'SUCCESS') {
    throw new PaymentStateTransitionError(current, target, 'تراکنش رد شده (FAILED) قابل تغییر به تایید شده نیست.');
  }

  throw new PaymentStateTransitionError(current, target);
}
