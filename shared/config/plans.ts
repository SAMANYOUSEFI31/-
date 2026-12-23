import { SubscriptionPlan } from '../types';
import { GUIDE_LANDING_DAYS } from '../offer/entitlement';
import { toPersianDigits } from '../utils/numberUtils';

/**
 * Cycle Pass catalog (ADR-047, offer.md §2). Two prepaid passes with manual renewal, counted in
 * season months; the server reads the price from here only (client amounts are checked against it).
 * Prices are whole Toman; a gateway that takes Rial converts once at the adapter (offer.md §1.5).
 *
 * Feature lists may only name what the code grants: opening season months, new goals, the guide
 * lessons, and months that wait between seasons. Logging, history, reviews, sync and export are
 * never plan features — they are always free.
 */
const COMMON_FEATURES = [
  'ماه‌های بعدی همین فصل و فصل‌های بعد، با هدف‌هایشان',
  'ماه‌های بازنشده بین دو فصل می‌مانند و نمی‌سوزند',
  'دسترسی کامل به درس‌های راهنما و علامت خواندن',
  `${toPersianDigits(GUIDE_LANDING_DAYS)} روز خواندن درس‌ها پس از پایان آخرین ماه`,
];

export const PLANS: readonly SubscriptionPlan[] = [
  {
    id: 'cycle_pass_90d',
    title: 'گذرنامهٔ ۹۰روزه',
    titleFa: 'گذرنامهٔ فصل، ۳ ماه',
    priceToman: 189000,
    formattedPrice: '۱۸۹٬۰۰۰',
    seasonMonths: 3,
    badgeFa: '',
    isPopular: false,
    features: [...COMMON_FEATURES],
  },
  {
    id: 'cycle_pass_annual',
    title: 'گذرنامهٔ سالانه',
    titleFa: 'گذرنامهٔ فصل، ۱۲ ماه',
    priceToman: 590000,
    formattedPrice: '۵۹۰٬۰۰۰',
    seasonMonths: 12,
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

/** Equivalent Toman per season month, rounded to the nearest 500 (display only, not an instalment). */
export function perMonthToman(plan: Pick<SubscriptionPlan, 'priceToman' | 'seasonMonths'>): number {
  return Math.round(plan.priceToman / plan.seasonMonths / 500) * 500;
}

/** Gateway amount in Rial for a Toman price (1 Toman = 10 Rial). Converted once, at the adapter. */
export function tomanToRial(toman: number): number {
  return toman * 10;
}
