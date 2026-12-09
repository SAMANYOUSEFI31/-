import { SubscriptionPlan } from '../types';

/**
 * Authoritative plan definitions for Bushido.
 * Bootcamp monthly is the primary Offer tied to guide10.
 * VIP Samurai plans remain for deeper OS extras; VIP also unlocks Bootcamp (union).
 */
export const PLANS: readonly SubscriptionPlan[] = [
  {
    id: 'bootcamp_monthly',
    title: 'اشتراک ماهانه بوت‌کمپ بوشیدو',
    titleFa: 'دسترسی کامل بوت‌کمپ ۲۱ روزه (۳۰ روز)',
    priceToman: 249000,
    formattedPrice: '۲۴۹,۰۰۰',
    durationMonths: 1,
    durationDays: 30,
    badgeFa: 'پیشنهاد اصلی دوره',
    isPopular: true,
    tier: 'bootcamp',
    features: [
      'دسترسی کامل به برنامه ۲۱ روزه بوت‌کمپ',
      'ثبت پیشرفت روزانه و همگام‌سازی ابری',
      'کش آفلاین محتوای دوره پس از فعال‌سازی',
      'مرجع قوانین، امتیاز و استاندارد اجرا',
      '۳ روز مهلت ارفاقی پس از پایان اشتراک برای مطالعه',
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
      'شامل دسترسی بوت‌کمپ در مدت اعتبار VIP',
      'دسترسی نامحدود به کالبدشکافی عمیق شکست‌ها',
      'مشاوره راهبردی نامحدود با سنسی بوشیدو',
      'صدور گواهینامه رسمی دیوان پایان دوره با مهر طلایی',
      'امکان تعریف و بایگانی نامحدود چرخه‌های ۹۰ روزه',
      'نشان اختصاصی سامورایی ویژه در پروفایل کاربری',
      'پشتیبان‌گیری ابری و خروجی دیتابیس بدون محدودیت',
    ],
  },
  {
    id: 'samurai_annual',
    title: 'عضویت سالانه دلاوران بوشیدو',
    titleFa: 'اشتراک سالانه (۴ چرخه ۹۰ روزه)',
    priceToman: 590000,
    formattedPrice: '۵۹۰,۰۰۰',
    durationMonths: 12,
    durationDays: 365,
    badgeFa: '۳۰٪ تخفیف طلایی',
    isPopular: false,
    tier: 'vip_samurai',
    features: [
      'شامل تمام امکانات پلن ۹۰ روزه و دسترسی بوت‌کمپ',
      'دسترسی مادام‌العمر به آرشیو تحلیل‌های شکست',
      'اولویت در دریافت امکانات و ابزارهای جدید',
      'نشان افسانه‌ای جنگجوی برتر (Legendary Warrior)',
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
