/**
 * Digitized guided curriculum (Offer layer).
 * Lesson count is data-driven from `days.length` — not a product identity claim.
 * Discipline OS (Battlefield) remains the Product core; reading a lesson never logs a day.
 */

export type GuideHabitFocus =
  | 'wakeUp'
  | 'workout'
  | 'study'
  | 'journal'
  | 'fifthHabit'
  | 'specialMission'
  | 'hardTask'
  | 'review';

export interface GuideDayContent {
  dayIndex: number;
  title: string;
  summary: string;
  body: string;
  checklist: string[];
  habitFocus: GuideHabitFocus[];
  isPreview?: boolean;
}

export interface GuideProgramContent {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  durationDays: number;
  version: string;
  rulesOverview: string[];
  scoringSummary: string[];
  days: GuideDayContent[];
}

const CORE_CHECKLIST = [
  'چهار عادت اصلی را اجرا و ثبت کن (تنظیم خواب، ورزش روزانه، مطالعه، ژورنال‌نویسی).',
  'عادت پنجم را اگر نام‌گذاری کرده‌ای، همان روز انجام بده.',
  'یک قدم واقعی در ماموریت ویژهٔ همسو با معنای چرخه بردار.',
];

function day(
  dayIndex: number,
  title: string,
  summary: string,
  extra: string,
  habitFocus: GuideHabitFocus[] = ['wakeUp', 'workout', 'study', 'journal'],
  isPreview = false
): GuideDayContent {
  return {
    dayIndex,
    title,
    summary,
    body: `${summary}\n\n${extra}\n\nدر محصول دیجیتال، روز استاندارد یعنی پنج پایهٔ میدان نبرد. عادت پنجم همان تعهد شخصی است که هنگام ساخت چرخه نام می‌گذاری.`,
    checklist: CORE_CHECKLIST,
    habitFocus,
    isPreview,
  };
}

const DAYS: GuideDayContent[] = [
  day(1, 'شروع شفاف', 'چارچوب شخصی‌ات را روشن کن: تنظیم خواب، عادت پنجم، و هدف ماهانه.', 'عادت پنجم را هنگام ساخت چرخه (یا در تنظیمات) نام‌گذاری کن. یک هدف قابل‌اندازه‌گیری برای این ماه بنویس.', ['wakeUp', 'workout', 'study', 'journal', 'fifthHabit'], true),
  day(2, 'ریتم بیداری', 'ثبات ساعت بیداری مهم‌تر از شدت یک روز است.', 'گزارش بیداری را نزدیک ساعت اعلام‌شده ثبت کن. مدت خواب تقریبی هم کافی است.'),
  day(3, 'حداقل ورزش معتبر', 'حداقل ۳۰ دقیقه فعالیت متناسب با توان بدنی؛ روز سبک هم اگر معیار را پر کند معتبر است.', 'نوع و مدت را شفاف بنویس.'),
  day(4, 'مطالعه با خروجی', 'حداقل ۱۰ صفحه با یک نکتهٔ قابل‌بیان.', 'نام منبع، تعداد صفحات و یک نکته برای خودت کافی است.'),
  day(5, 'ژورنال کوتاه', 'هر روز چند دقیقه برای نوشتن فکر یا تجربه بگذار.', 'متن خصوصی لازم نیست عمومی شود؛ خودِ نوشتن مهم است.'),
  day(6, 'عادت پنجم به‌عنوان تعهد', 'عادت پنجم تعهد توست؛ معیارش را خودت روشن نگه دار.', 'اگر انجام نشد، بقیهٔ پایه‌ها را حفظ کن و علت را کوتاه یادداشت کن.'),
  day(7, 'ماموریت ویژه — قدم واقعی', 'یک اقدام قابل‌مشاهده در راستای معنای چرخه.', 'بگو چه کاری انجام شد و چه پیشرفتی ساخت — کوتاه و واقعی.'),
  day(8, 'عمق روی عادت پنجم', 'عادت پنجم را مثل تعهد اصلی اجرا کن؛ نام مبهم یعنی معیار مبهم.', 'اگر انجام شد تیک بزن. اگر نه، روز را با چهار عادت اصلی صادقانه ببند.'),
  day(9, 'صداقت در ثبت', 'ثبت دیر یا ناقص را با خودت روراست نگه دار.', 'اگر کار انجام شد ولی ثبت نشد، همان روز یادداشت کوتاه بگذار.'),
  day(10, 'نیمه‌راه — کم کردن اصطکاک', 'بدون پایین آوردن استاندارد، مانع پرتکرار را پیدا کن.', 'یک مانع را نام ببر و یک حرکت بعدی کوتاه برای فردا انتخاب کن.'),
  day(11, 'تمرکز خواب', 'خواب کافی بخشی از انضباط است، نه پاداش بعد از کار.', 'ساعت خواب شب قبل و بیداری امروز را دقیق‌تر ثبت کن.'),
  day(12, 'تمرکز ورزش', 'ثبات بر شدت هیجانی می‌چربد.', 'همان حداقل معتبر را اجرا کن؛ اگر توان بیشتر داری جداگانه یادداشت کن.'),
  day(13, 'تمرکز مطالعه', 'ده صفحه با نکته بهتر از ورق‌زدن بی‌خروجی است.', 'نکته را اگر ممکن است به معنای چرخه وصل کن.'),
  day(14, 'تمرکز ژورنال', 'نوشتن برای دیدن واقعیت است، نه تولید محتوا.', 'یک جمله دربارهٔ آنچه امروز مانع اجرا شد — اختیاری و کوتاه.'),
  day(15, 'پیوند هدف و ماموریت', 'ماموریت ویژه باید قدم واقعی بسازد، نه گزارش تزئینی.', 'خروجی قابل‌مشاهده را مشخص کن.'),
  day(16, 'روز سخت — حفظ استاندارد', 'کمبود وقت یا شرایط بیرونی بهانهٔ ناپدید شدن کل روز نیست.', 'حداقل پایه‌های اصلی را حفظ کن. حرکت بعدی را کوتاه نگه دار.'),
  day(17, 'بازبینی الگو', 'به‌جای وسواس امتیاز، الگوی تکرارشوندهٔ لغزش را ببین.', 'الگوی خودت را بدون سخنرانی نام ببر.'),
  day(18, 'احترام به مسیر خودت', 'مقایسهٔ ناسالم با دیگران لازم نیست؛ مسیر خودت را اندازه بگیر.', 'حضور مفید یعنی اجرای واقعی و ثبت صادقانه.'),
  day(19, 'حریم شخصی', 'متن‌های خصوصی‌ات مال توست؛ لازم نیست همه را نمایش بدهی.', 'فقط آنچه برای خودت مفید است نگه دار.'),
  day(20, 'آماده‌سازی جمع‌بندی', 'وضعیت هدف ماهانه را برای خودت جمع کن.', 'رسیده / نزدیک / هنوز فاصله — صادقانه.'),
  day(21, 'مرور و ادامه', 'این یک ایستگاه مرور است، نه پایان محصول.', 'عادت‌های اصلی را ببند و تصمیم بگیر چه چیزی را در ماه بعد نگه می‌داری.', ['wakeUp', 'workout', 'study', 'journal', 'specialMission', 'review']),
];

export const GUIDE_PROGRAM: GuideProgramContent = {
  id: 'guide-v1',
  slug: 'bushido-monthly-guide',
  title: 'راهنمای انضباط بوشیدو',
  subtitle: 'برنامهٔ اجرایی دیجیتال با اشتراک ماهانه',
  durationDays: DAYS.length,
  version: '1.1.0',
  rulesOverview: [
    'این راهنما لایهٔ محتوایی محصول دیجیتال است؛ هستهٔ اجرا همان میدان نبرد است.',
    'چهار عادت اصلی برای همه مشترک است: تنظیم خواب، ورزش روزانه، مطالعه، ژورنال‌نویسی.',
    'عادت پنجم را خودت تعریف می‌کنی و در چرخه ذخیره می‌شود (اسلات ثبت: hardTask).',
    'ماموریت ویژه: یک قدم واقعی هم‌راستا با معنای چرخه.',
    'ثبت‌نشده با انجام‌نشده یکی نیست؛ معیار پیشرفت، اجرای واقعی و ثبت صادقانه است.',
  ],
  scoringSummary: [
    'امتیاز روزانه فقط بازتاب اجرای واقعی عادت‌هاست.',
    'روز استاندارد: پنج پایهٔ میدان نبرد.',
    'کمال تعهد: پایه‌ها + ماموریت ویژه هم‌راستا با معنای چرخه.',
  ],
  days: DAYS,
};

export function getGuideProgram(): GuideProgramContent {
  return GUIDE_PROGRAM;
}

export function getGuideDay(dayIndex: number): GuideDayContent | null {
  return GUIDE_PROGRAM.days.find((d) => d.dayIndex === dayIndex) ?? null;
}

/**
 * Bridge to the cycle: the lesson that matches today's day in the active cycle.
 * `null` before the cycle starts or after the last lesson (the cycle keeps going without it).
 */
export function guideDayForCycleDay(cycleDay: number, program: GuideProgramContent = GUIDE_PROGRAM): number | null {
  if (!Number.isInteger(cycleDay) || cycleDay < 1 || cycleDay > program.durationDays) return null;
  return cycleDay;
}
