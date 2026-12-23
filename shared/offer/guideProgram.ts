/**
 * Digitized guided curriculum (Offer layer).
 * Lesson count is data-driven from `days.length` — not a product identity claim.
 * This file ships in the public client bundle, so it holds only what everyone may read: the
 * titles, the rules and the preview lesson. The other lessons live on the server
 * (server/bootcamp/guideLessons.ts) and reach a device through GET /api/bootcamp/me (ADR-044).
 * Discipline OS (Battlefield) remains the Product core; reading a lesson never logs a day.
 */
import { toPersianDigits } from '../utils/numberUtils';

export type GuideHabitFocus =
  | 'wakeUp'
  | 'workout'
  | 'study'
  | 'journal'
  | 'goalMission'
  | 'review';

/** What everyone may see of a lesson: its number and title. */
export interface GuideDayOutline {
  dayIndex: number;
  title: string;
  isPreview?: boolean;
}

/** A readable lesson. */
export interface GuideDayContent extends GuideDayOutline {
  summary: string;
  body: string;
  checklist: string[];
  habitFocus: GuideHabitFocus[];
}

export function isGuideLesson(day: GuideDayOutline | GuideDayContent): day is GuideDayContent {
  return typeof (day as GuideDayContent).body === 'string';
}

export interface GuideProgramContent {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  durationDays: number;
  version: string;
  rulesOverview: string[];
  standardSummary: string[];
  /** Full lessons where the reader has access, outlines elsewhere. */
  days: Array<GuideDayOutline | GuideDayContent>;
}

const CORE_CHECKLIST = [
  'چهار پایه را اجرا و ثبت کن (تنظیم خواب، ورزش روزانه، مطالعه، ژورنال‌نویسی).',
  'اگر هدفی داری، مأموریت امروز را (یک عادت هدفِ سررسید امروز) انجام بده.',
];

/** Builds one lesson; the server uses it for the lessons that need a pass. */
export function guideLesson(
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
    body: `${summary}\n\n${extra}\n\nدر محصول دیجیتال، روز استاندارد یعنی چهار پایهٔ میدان؛ روز پیشرو یعنی چهار پایه به‌علاوهٔ مأموریت امروز.`,
    checklist: CORE_CHECKLIST,
    habitFocus,
    isPreview,
  };
}

const PREVIEW_LESSON = guideLesson(1, 'شروع شفاف', 'چارچوب شخصی‌ات را روشن کن: چهار پایه و یک هدف برای این فصل.', 'یک هدف قابل‌اندازه‌گیری برای این فصل بساز و برایش یک عادت روزانه تعریف کن.', ['wakeUp', 'workout', 'study', 'journal', 'goalMission'], true);

const DAYS: Array<GuideDayOutline | GuideDayContent> = [
  PREVIEW_LESSON,
  { dayIndex: 2, title: 'ریتم بیداری' },
  { dayIndex: 3, title: 'حداقل ورزش معتبر' },
  { dayIndex: 4, title: 'مطالعه با خروجی' },
  { dayIndex: 5, title: 'ژورنال کوتاه' },
  { dayIndex: 6, title: 'چهار پایه به‌عنوان تعهد' },
  { dayIndex: 7, title: 'مأموریت امروز — قدم واقعی' },
  { dayIndex: 8, title: 'عمق روی عادت هدف' },
  { dayIndex: 9, title: 'صداقت در ثبت' },
  { dayIndex: 10, title: 'نیمه‌راه — کم کردن اصطکاک' },
  { dayIndex: 11, title: 'تمرکز خواب' },
  { dayIndex: 12, title: 'تمرکز ورزش' },
  { dayIndex: 13, title: 'تمرکز مطالعه' },
  { dayIndex: 14, title: 'تمرکز ژورنال' },
  { dayIndex: 15, title: 'پیوند هدف و مأموریت' },
  { dayIndex: 16, title: 'روز سخت — حفظ استاندارد' },
  { dayIndex: 17, title: 'بازبینی الگو' },
  { dayIndex: 18, title: 'احترام به مسیر خودت' },
  { dayIndex: 19, title: 'حریم شخصی' },
  { dayIndex: 20, title: 'آماده‌سازی جمع‌بندی' },
  { dayIndex: 21, title: 'مرور و ادامه' },
];

export const GUIDE_PROGRAM: GuideProgramContent = {
  id: 'guide-v1',
  slug: 'bushido-monthly-guide',
  title: 'راهنمای انضباط بوشیدو',
  subtitle: `${toPersianDigits(DAYS.length)} درس کوتاه، با سرعت خودت`,
  durationDays: DAYS.length,
  version: '1.1.0',
  rulesOverview: [
    'این راهنما لایهٔ محتوایی محصول دیجیتال است؛ هستهٔ اجرا همان میدان است.',
    'چهار پایهٔ ثابت برای همه مشترک است: تنظیم خواب، ورزش روزانه، مطالعه، ژورنال‌نویسی.',
    'مأموریت امروز: یکی از عادت‌های هدفِ سررسید امروز؛ اگر فقط یکی سررسید باشد، همان است.',
    'ثبت‌نشده با انجام‌نشده یکی نیست؛ معیار پیشرفت، اجرای واقعی و ثبت صادقانه است.',
  ],
  standardSummary: [
    'وضعیت روز فقط بازتاب اجرای واقعی پایه‌هاست؛ عدد امتیازی در کار نیست.',
    'روز استاندارد: چهار پایهٔ میدان.',
    'روز پیشرو: چهار پایه به‌علاوهٔ انجام مأموریت امروز.',
  ],
  days: DAYS,
};

export function getGuideProgram(): GuideProgramContent {
  return GUIDE_PROGRAM;
}

/**
 * «درس بعدی»: the first lesson not marked read, whatever the season's day is (ADR-047 §5). A pass
 * is usually bought on day 30, so a lesson tied to the day would leave its buyer with none.
 * `null` once every lesson is read.
 */
export function nextUnreadLesson(
  isRead: (dayIndex: number) => boolean,
  program: GuideProgramContent = GUIDE_PROGRAM
): GuideDayOutline | null {
  return program.days.find((d) => !isRead(d.dayIndex)) ?? null;
}

/** Longest note on a lesson-read mark (form and server). */
export const GUIDE_NOTE_MAX_CHARS = 2000;
