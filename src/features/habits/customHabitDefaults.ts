/**
 * Canonical copy for the user-defined 5th foundation habit (DB slot: hardTask).
 * guide10 names this «عادت پنجم»; Product Brief does not name a «کار سخت» habit —
 * «کار سخت روز» in the Telegram guide is a separate optional bonus track.
 */

export const FIFTH_HABIT_DEFAULT_TITLE_FA = 'عادت پنجم';
export const FIFTH_HABIT_DEFAULT_SUBTITLE_FA =
  'یک تعهد شخصی محدود — معیار انجام‌شدنش را خودت روشن نگه دار';

export const FIFTH_HABIT_EXAMPLES: ReadonlyArray<{ title: string; subtitle: string }> = [
  { title: 'مدیتیشن ۱۰ دقیقه', subtitle: 'هر روز قبل از ظهر، نشسته و بی‌گوشی' },
  { title: 'تمرین زبان', subtitle: 'حداقل یک درس کوتاه یا ۱۵ دقیقه مرور' },
  { title: 'تماس با مشتری', subtitle: 'یک تماس واقعی هم‌راستا با معنای چرخه' },
  { title: 'بلوک کار عمیق', subtitle: '۴۵ دقیقه تمرکز روی مهم‌ترین پروژه' },
  { title: 'پیاده‌روی عصر', subtitle: 'حداقل ۲۰ دقیقه بیرون از خانه' },
];

export const FIXED_FOUNDATION_TITLE_FA = [
  'تنظیم خواب',
  'ورزش روزانه',
  'مطالعه',
  'ژورنال‌نویسی',
] as const;

export function validateCustomHabitTitle(raw: string): string | null {
  const title = raw.trim();
  if (!title) return null;
  if (title.length > 80) return 'نام عادت حداکثر ۸۰ نویسه است.';
  if (FIXED_FOUNDATION_TITLE_FA.some((fixed) => fixed === title)) {
    return 'این نام مال چهار عادت اصلی است. برای عادت پنجم نام دیگری بگذار.';
  }
  return null;
}
