import type { AdminUserItem } from '../../../shared/types';
import { hasUsablePass, resolveOfferStatus } from '../../../shared/offer/entitlement';

/** Admin lists read the same pass status as the product (ADR-040, One Base). */
export function holdsPass(user: Pick<AdminUserItem, 'passExpiresAt' | 'passPausedAt' | 'passPlanId'>): boolean {
  return hasUsablePass(resolveOfferStatus(user));
}

/** Effective pass end (pause included), or null without a pass. */
export function passEndsAt(user: Pick<AdminUserItem, 'passExpiresAt' | 'passPausedAt' | 'passPlanId'>): string | null {
  return resolveOfferStatus(user).endsAt;
}
