/**
 * One structured line when our side fails after the gateway already knows a transaction, so it can be
 * looked up at the gateway by its id. No user id, phone, card number or error message.
 */
export type PaymentFaultEvent =
  | 'payment_record_failed'
  | 'payment_complete_failed'
  | 'payment_return_failed'
  | 'payment_reconcile_row_failed';

export function logPaymentFault(
  event: PaymentFaultEvent,
  authority: string | null,
  error: unknown,
  details: { requestId?: string; planId?: string; amount?: number; refId?: string } = {}
): void {
  console.error(
    JSON.stringify({
      event,
      // The return address is public: anything can arrive as an id.
      authority: authority?.slice(0, 100) ?? null,
      ...details,
      errorName: error instanceof Error ? error.name : 'unknown',
      timestamp: new Date().toISOString(),
    })
  );
}
