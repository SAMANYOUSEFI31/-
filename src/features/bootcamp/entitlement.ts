/**
 * Bootcamp access gating — Product (Discipline OS) stays usable free;
 * full curriculum is the monthly Offer. VIP union unlock is the default
 * (see docs/mvp-scope.md open questions).
 */

export const BOOTCAMP_GRACE_DAYS = 3;
export const BOOTCAMP_MONTHLY_PLAN_ID = 'bootcamp_monthly';

export interface BootcampEntitlementInput {
  isVip?: boolean;
  vipExpiresAt?: string | Date | null;
  bootcampExpiresAt?: string | Date | null;
  now?: Date;
}

export interface BootcampEntitlementResult {
  entitled: boolean;
  reason: 'vip' | 'bootcamp_subscription' | 'grace' | 'none';
  expiresAt: string | null;
  inGrace: boolean;
  previewOnly: boolean;
}

function toTime(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const t = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

export function resolveBootcampEntitlement(input: BootcampEntitlementInput): BootcampEntitlementResult {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const graceMs = BOOTCAMP_GRACE_DAYS * 86400000;

  const vipExp = toTime(input.vipExpiresAt);
  const vipActive = Boolean(input.isVip) && (vipExp === null || vipExp > nowMs);
  if (vipActive) {
    return {
      entitled: true,
      reason: 'vip',
      expiresAt: vipExp ? new Date(vipExp).toISOString() : null,
      inGrace: false,
      previewOnly: false,
    };
  }

  const bootExp = toTime(input.bootcampExpiresAt);
  if (bootExp !== null && bootExp > nowMs) {
    return {
      entitled: true,
      reason: 'bootcamp_subscription',
      expiresAt: new Date(bootExp).toISOString(),
      inGrace: false,
      previewOnly: false,
    };
  }

  if (bootExp !== null && bootExp + graceMs > nowMs) {
    return {
      entitled: true,
      reason: 'grace',
      expiresAt: new Date(bootExp).toISOString(),
      inGrace: true,
      previewOnly: false,
    };
  }

  return {
    entitled: false,
    reason: 'none',
    expiresAt: bootExp ? new Date(bootExp).toISOString() : null,
    inGrace: false,
    previewOnly: true,
  };
}

export function canAccessBootcampDay(dayIndex: number, entitled: boolean, isPreviewDay = false): boolean {
  if (entitled) return true;
  return isPreviewDay || dayIndex === 1;
}
