/**
 * «افت ظرفیت» (ADR-042 §2): an autopsy reason for illness, travel or a crisis. A label, not an
 * exemption: the day stays «ناقص» and no rate, streak or denominator changes.
 */
import type { FailureReason } from '../types';

export const CAPACITY_DROP_REASON = 'افت ظرفیت' satisfies FailureReason;
/** The label of the same option before ADR-042; stored rows keep it. */
const LEGACY_CAPACITY_DROP_REASON = 'دلایل شخصی' satisfies FailureReason;

export function isCapacityDropReason(reason: string | null | undefined): boolean {
  const value = reason?.trim();
  return value === CAPACITY_DROP_REASON || value === LEGACY_CAPACITY_DROP_REASON;
}

/** One name per reason in forms and counts; every other reason passes through. */
export function normalizeFailureReason<T extends string>(reason: T): T | typeof CAPACITY_DROP_REASON {
  return isCapacityDropReason(reason) ? CAPACITY_DROP_REASON : reason;
}
