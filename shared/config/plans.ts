import { SubscriptionPlan } from '../types';

/**
 * Authoritative plan definitions for Bushido.
 * Monthly guided program is the primary Offer (`bootcamp_monthly` id kept for billing continuity).
 * VIP Samurai plans unlock the monthly guide for a longer term (union, offer.md §4.4).
 * Feature lists may only name what the code actually grants: subscriptions never gate the core
 * (ADR-004), so cycles, reviews, archive and autopsy are not plan features.
 */
export const PLANS: readonly SubscriptionPlan[] = [
  {
    id: 'bootcamp_monthly',
    title: 'اشتراک ماهانه راهنمای بوشیدو',
    titleFa: 'دسترسی کامل راهنمای انضباط (۳۰ روز)',
    priceToman: 249000,
    formattedPrice: '۲۴۹,۰۰۰',
    durationMonths: 1,
    durationDays: 30,
    badgeFa: 'پیشنهاد اصلی',
    isPopular: true,
    tier: 'bootcamp',
    features: [
      'دسترسی کامل به راهنمای اجرایی ماهانه',
      'ثبت پیشرفت و همگام‌سازی ابری',
      'کش آفلاین محتوا پس از فعال‌سازی',
      'مرجع قوانین و استاندارد اجرا',
      '۳ روز مهلت مطالعه پس از پایان اشتراک',
    ],
  },
  {
    id: 'samurai_90days',
    title: 'فصل ۹۰ روزه سامورایی VIP',
    titleFa: 'اشتراک یک فصل کامل (۹۰ روز)',
    priceToman: 199000,
    formattedPrice: '۱۹۹,۰۰۰',
    durationMonths: 3,
    durationDays: 90,
    badgeFa: 'سامورایی ویژه',
    isPopular: false,
    tier: 'vip_samurai',
    features: [
      'دسترسی کامل به راهنمای اجرایی ماهانه در تمام ۹۰ روز',
      'ثبت پیشرفت و همگام‌سازی ابری',
      'کش آفلاین محتوا پس از فعال‌سازی',
    ],
  },
  {
    id: 'samurai_annual',
    title: 'عضویت سالانه بوشیدو',
    titleFa: 'اشتراک سالانه (۴ چرخه ۹۰ روزه)',
    priceToman: 590000,
    formattedPrice: '۵۹۰,۰۰۰',
    durationMonths: 12,
    durationDays: 365,
    badgeFa: 'پوشش یک‌ساله',
    isPopular: false,
    tier: 'vip_samurai',
    features: [
      'دسترسی کامل به راهنمای اجرایی ماهانه در تمام ۳۶۵ روز',
      'ثبت پیشرفت و همگام‌سازی ابری',
      'کش آفلاین محتوا پس از فعال‌سازی',
    ],
  },
] as const;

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

export function isBootcampPlan(planId: string): boolean {
  return planId === 'bootcamp_monthly';
}
