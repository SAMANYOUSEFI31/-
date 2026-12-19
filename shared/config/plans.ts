import { SubscriptionPlan } from '../types';
import { GUIDE_LANDING_DAYS } from '../offer/entitlement';
import { toPersianDigits } from '../utils/numberUtils';

/**
 * Authoritative plan definitions for Bushido.
 * The monthly guide is the primary Offer. VIP Samurai plans unlock the same guide for a longer
 * term (union, offer.md §4.4). Feature lists may only name what the code actually grants:
 * subscriptions never gate the core (ADR-004), so logging, cycles, sync, reviews, history and
 * export are never plan features. Every plan is prepaid with manual renewal.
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
      'دسترسی کامل به درس‌های راهنمای اجرایی',
      'علامت خواندن درس‌ها',
      'خواندن آفلاین درس‌ها پس از فعال‌سازی',
      `${toPersianDigits(GUIDE_LANDING_DAYS)} روز خواندن درس‌ها پس از پایان اشتراک`,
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
      'دسترسی کامل به درس‌های راهنمای اجرایی در تمام ۹۰ روز',
      'علامت خواندن درس‌ها',
      'خواندن آفلاین درس‌ها پس از فعال‌سازی',
    ],
  },
  {
    id: 'samurai_annual',
    title: 'عضویت سالانه بوشیدو',
    titleFa: 'اشتراک سالانه (۳۶۵ روز)',
    priceToman: 590000,
    formattedPrice: '۵۹۰,۰۰۰',
    durationMonths: 12,
    durationDays: 365,
    badgeFa: 'پوشش یک‌ساله',
    isPopular: false,
    tier: 'vip_samurai',
    features: [
      'دسترسی کامل به درس‌های راهنمای اجرایی در تمام ۳۶۵ روز',
      'علامت خواندن درس‌ها',
      'خواندن آفلاین درس‌ها پس از فعال‌سازی',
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
