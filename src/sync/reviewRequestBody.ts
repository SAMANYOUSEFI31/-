import type { Review } from '../../shared/types';

/**
 * POST /api/reviews body: only the contract fields. The server schema is strict, so
 * local-only fields (revision, isSynced, userId, timestamps) must never be sent —
 * sending them made every review POST fail with 400 (found in M3).
 */
export function toReviewRequestBody(review: Review, clientOperationId: string = review.id) {
  const body: Record<string, string> = {
    id: review.id,
    clientOperationId,
    scope: review.scope,
    periodStart: review.periodStart,
    periodEnd: review.periodEnd,
    decision: review.decision,
  };
  if (review.cycleId) body.cycleId = review.cycleId;
  if (review.goalId) body.goalId = review.goalId;
  if (typeof review.note === 'string' && review.note.trim()) body.note = review.note;
  return body;
}
