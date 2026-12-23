import type { AdminUserItem } from '../../../shared/types';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { hasUsablePass, resolveOfferStatus } from '../../../shared/offer/entitlement';

/** One step of an admin grant (one 90-day pass), in season months (ADR-047). */
export const ADMIN_GRANT_MONTHS = 3;

type PassOf = Pick<AdminUserItem, 'passMonthsLeft' | 'passExpiresAt' | 'passPlanId'>;

/** Admin lists read the same pass status as the product (One Base). */
export function holdsPass(user: PassOf): boolean {
  return hasUsablePass(resolveOfferStatus(user));
}

/** Season months not opened yet. */
export function passMonths(user: PassOf): number {
  return resolveOfferStatus(user).monthsLeft;
}

/** Last day of the last month a pass opened, in Persian; null when none was opened. */
export function passOpenThroughFa(user: PassOf): string | null {
  const day = resolveOfferStatus(user).openThrough;
  return day ? formatPersianDate(day) : null;
}

/** Both facts in one cell: «۲ ماه، باز تا …». */
export function passBalanceFa(user: PassOf): string {
  const months = passMonths(user);
  const parts = [months > 0 ? `${toPersianDigits(months)} ماه بازنشده` : null, passOpenThroughFa(user) ? `باز تا ${passOpenThroughFa(user)}` : null];
  return parts.filter(Boolean).join('، ') || '—';
}
