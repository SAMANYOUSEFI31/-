/**
 * The guide lessons that need a Cycle Pass (ADR-040, ADR-044). Server only: nothing here may be
 * imported by `src/` or `shared/`, or the text would ship in the public client bundle
 * (tests/contracts/guide-lessons-not-in-client.test.ts). Titles come from the shared outline.
 */
import { canReadGuideDay, type GuideAccess } from '../../shared/offer/entitlement.js';
import {
  getGuideProgram,
  guideLesson,
  isGuideLesson,
  type GuideHabitFocus,
  type GuideProgramContent,
} from '../../shared/offer/guideProgram.js';

interface PassLesson {
  summary: string;
  extra: string;
  habitFocus?: GuideHabitFocus[];
}

const PASS_LESSONS: Record<number, PassLesson> = {
  2: {
    summary: 'ثبات ساعت بیداری مهم‌تر از شدت یک روز است.',
    extra: 'گزارش بیداری را نزدیک ساعت اعلام‌شده ثبت کن. مدت خواب تقریبی هم کافی است.',
  },
  3: {
    summary: 'حداقل ۳۰ دقیقه فعالیت متناسب با توان بدنی؛ روز سبک هم اگر معیار را پر کند معتبر است.',
    extra: 'نوع و مدت را شفاف بنویس.',
  },
  4: {
    summary: 'حداقل ۱۰ صفحه با یک نکتهٔ قابل‌بیان.',
    extra: 'نام منبع، تعداد صفحات و یک نکته برای خودت کافی است.',
  },
  5: {
    summary: 'هر روز چند دقیقه برای نوشتن فکر یا تجربه بگذار.',
    extra: 'متن خصوصی لازم نیست عمومی شود؛ خودِ نوشتن مهم است.',
  },
  6: {
    summary: 'چهار پایه ثابت‌اند؛ معیار هر کدام را خودت روشن نگه دار.',
    extra: 'اگر یکی انجام نشد، بقیهٔ پایه‌ها را حفظ کن و علت را کوتاه یادداشت کن.',
  },
  7: {
    summary: 'یک عادت هدفِ سررسید امروز، مأموریت امروز توست.',
    extra: 'بگو چه کاری انجام شد و چه پیشرفتی ساخت — کوتاه و واقعی.',
    habitFocus: ['wakeUp', 'workout', 'study', 'journal', 'goalMission'],
  },
  8: {
    summary: 'عادت هدف را مثل یک تعهد اجرا کن؛ تعریف مبهم یعنی معیار مبهم.',
    extra: 'اگر انجام شد تیک بزن. اگر نه، روز را با چهار پایه صادقانه ببند.',
  },
  9: {
    summary: 'ثبت دیر یا ناقص را با خودت روراست نگه دار.',
    extra: 'اگر کار انجام شد ولی ثبت نشد، همان روز یادداشت کوتاه بگذار.',
  },
  10: {
    summary: 'بدون پایین آوردن استاندارد، مانع پرتکرار را پیدا کن.',
    extra: 'یک مانع را نام ببر و یک حرکت بعدی کوتاه برای فردا انتخاب کن.',
  },
  11: {
    summary: 'خواب کافی بخشی از انضباط است، نه پاداش بعد از کار.',
    extra: 'ساعت خواب شب قبل و بیداری امروز را دقیق‌تر ثبت کن.',
  },
  12: {
    summary: 'ثبات بر شدت هیجانی می‌چربد.',
    extra: 'همان حداقل معتبر را اجرا کن؛ اگر توان بیشتر داری جداگانه یادداشت کن.',
  },
  13: {
    summary: 'ده صفحه با نکته بهتر از ورق‌زدن بی‌خروجی است.',
    extra: 'نکته را اگر ممکن است به معنای فصل وصل کن.',
  },
  14: {
    summary: 'نوشتن برای دیدن واقعیت است، نه تولید محتوا.',
    extra: 'یک جمله دربارهٔ آنچه امروز مانع اجرا شد — اختیاری و کوتاه.',
  },
  15: {
    summary: 'مأموریت امروز باید قدم واقعی بسازد، نه گزارش تزئینی.',
    extra: 'خروجی قابل‌مشاهده را مشخص کن.',
    habitFocus: ['wakeUp', 'workout', 'study', 'journal', 'goalMission'],
  },
  16: {
    summary: 'کمبود وقت یا شرایط بیرونی بهانهٔ ناپدید شدن کل روز نیست.',
    extra: 'حداقل پایه‌های اصلی را حفظ کن. حرکت بعدی را کوتاه نگه دار.',
  },
  17: {
    summary: 'به‌جای وسواس عدد، الگوی تکرارشوندهٔ لغزش را ببین.',
    extra: 'الگوی خودت را بدون سخنرانی نام ببر.',
  },
  18: {
    summary: 'مقایسهٔ ناسالم با دیگران لازم نیست؛ مسیر خودت را اندازه بگیر.',
    extra: 'حضور مفید یعنی اجرای واقعی و ثبت صادقانه.',
  },
  19: {
    summary: 'متن‌های خصوصی‌ات مال توست؛ لازم نیست همه را نمایش بدهی.',
    extra: 'فقط آنچه برای خودت مفید است نگه دار.',
  },
  20: {
    summary: 'وضعیت هدف ماهانه را برای خودت جمع کن.',
    extra: 'رسیده / نزدیک / هنوز فاصله — صادقانه.',
  },
  21: {
    summary: 'این یک ایستگاه مرور است، نه پایان محصول.',
    extra: 'عادت‌های اصلی را ببند و تصمیم بگیر چه چیزی را در ماه بعد نگه می‌داری.',
    habitFocus: ['wakeUp', 'workout', 'study', 'journal', 'goalMission', 'review'],
  },
};

/** The program as this reader may see it: full lessons where readable, titles elsewhere. */
export function guideProgramFor(access: GuideAccess): GuideProgramContent {
  const outline = getGuideProgram();
  return {
    ...outline,
    days: outline.days.map((day) => {
      const lesson = PASS_LESSONS[day.dayIndex];
      if (isGuideLesson(day) || !lesson || !canReadGuideDay(access, Boolean(day.isPreview))) return day;
      return guideLesson(day.dayIndex, day.title, lesson.summary, lesson.extra, lesson.habitFocus);
    }),
  };
}
