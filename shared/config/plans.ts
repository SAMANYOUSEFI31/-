import { SubscriptionPlan } from '../types';
import { GUIDE_LANDING_DAYS, PASS_PAUSE_MAX_DAYS } from '../offer/entitlement';
import { toPersianDigits } from '../utils/numberUtils';

/**
 * Cycle Pass catalog (ADR-040, offer.md §2). Two prepaid passes with manual renewal; the server
 * reads the price from here only (client amounts are checked against it). Prices are whole
 * Toman; a gateway that takes Rial converts once at the adapter (offer.md §1.5).
 *
 * Feature lists may only name what the code grants: creating new seasons and goals after the
 * free first season, the guide lessons, and the pause between seasons. Logging, history,
 * reviews, sync and export are never plan features — they are always free.
 */
const COMMON_FEATURES = [
  'ساخت فصل تازه و هدف تازه پس از فصل اول رایگان',
  'دسترسی کامل به درس‌های راهنما و علامت خواندن',
  `${toPersianDigits(GUIDE_LANDING_DAYS)} روز خواندن درس‌ها پس از پایان گذرنامه`,
  `مکث تا ${toPersianDigits(PASS_PAUSE_MAX_DAYS)} روز در هر فاصلهٔ بین دو فصل`,
];

export const PLANS: readonly SubscriptionPlan[] = [
  {
    id: 'cycle_pass_90d',
    title: 'گذرنامهٔ ۹۰روزه',
    titleFa: 'گذرنامهٔ فصل، ۹۰ روز',
    priceToman: 189000,
    formattedPrice: '۱۸۹٬۰۰۰',
    durationMonths: 3,
    durationDays: 90,
    badgeFa: '',
    isPopular: false,
    features: [...COMMON_FEATURES],
  },
  {
    id: 'cycle_pass_annual',
    title: 'گذرنامهٔ سالانه',
    titleFa: 'گذرنامهٔ فصل، ۳۶۵ روز',
    priceToman: 590000,
    formattedPrice: '۵۹۰٬۰۰۰',
    durationMonths: 12,
    durationDays: 365,
    badgeFa: '',
    isPopular: false,
    features: [...COMMON_FEATURES],
  },
] as const;

export const CYCLE_PASS_PLAN_IDS = PLANS.map((p) => p.id);

export function getPlanById(planId: string): SubscriptionPlan | null {
  if (!planId || typeof planId !== 'string') return null;
  const normalizedId = planId.trim();
  return PLANS.find((p) => p.id === normalizedId) || null;
}

export function isValidPlanId(planId: string): boolean {
  return getPlanById(planId) !== null;
}

export function getAllPlans(): SubscriptionPlan[] {
  return [...PLANS];
}

/** Equivalent Toman per 30 days of the pass, rounded to the nearest 500 (display only, not an instalment). */
export function per30DaysToman(plan: Pick<SubscriptionPlan, 'priceToman' | 'durationDays'>): number {
  const days = plan.durationDays && plan.durationDays > 0 ? plan.durationDays : 30;
  return Math.round((plan.priceToman * 30) / days / 500) * 500;
}

/** Gateway amount in Rial for a Toman price (1 Toman = 10 Rial). Converted once, at the adapter. */
export function tomanToRial(toman: number): number {
  return toman * 10;
}
