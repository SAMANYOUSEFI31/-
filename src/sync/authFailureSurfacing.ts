import type { SyncRunOutcome } from './syncOrchestrator';

/** Persian copy for expired / revoked session — keep stoic and actionable. */
export const AUTH_SESSION_EXPIRED_MESSAGE_FA =
  'نشست منقضی شده؛ لطفاً دوباره وارد شوید.';

/**
 * Background sync / offline replay stopped because the server rejected auth (401).
 * Guest skips use stoppedDueToAuth too, but their status is SKIPPED_GUEST_OR_ANONYMOUS
 * and never reach App via onResult today — only FAILED auth stops should surface UI.
 */
export function shouldSurfaceAuthFailure(outcome: Pick<SyncRunOutcome, 'stoppedDueToAuth' | 'status'>): boolean {
  return outcome.stoppedDueToAuth === true && outcome.status === 'FAILED';
}

/**
 * Direct mutation helpers return AUTH_REQUIRED when a write hits HTTP 401.
 */
export function isAuthRequiredMutationStatus(status: string | undefined | null): boolean {
  return status === 'AUTH_REQUIRED';
}
