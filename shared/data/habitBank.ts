/**
 * Habit Bank — static library copied into user habits on choose.
 * Later bank edits never mutate stored user rows (bankItemId + bankVersion).
 *
 * Dimension labels: decided D5.
 * Item copy: working default (prompt §6); Sahand reviews wording before launch.
 * Weekdays: JS getDay() 0-6 (D3).
 */

/** 2: the four steps about leaving something out say what to do instead (ADR-052 §1). */
export const HABIT_BANK_VERSION = 2;

export type HabitDimensionId =
  | 'body'
  | 'mind'
  | 'work'
  | 'money'
  | 'relations'
  | 'meaning'
  | 'order';

export interface HabitDimension {
  id: HabitDimensionId;
  labelFa: string;
}

/** source: decided (D5) */
export const DIMENSIONS: readonly HabitDimension[] = [
  { id: 'body', labelFa: 'سلامت بدن' },
  { id: 'mind', labelFa: 'ذهن و یادگیری' },
  { id: 'work', labelFa: 'کار و مهارت' },
  { id: 'money', labelFa: 'مالی' },
  { id: 'relations', labelFa: 'روابط' },
  { id: 'meaning', labelFa: 'معنا و آرامش' },
  { id: 'order', labelFa: 'محیط و نظم' },
] as const;

export interface HabitBankItem {
  id: string;
  dimension: HabitDimensionId;
  titleFa: string;
  doneFa: string;
  minimumFa: string;
  /** JS getDay() 0-6; omit = every day. source: decided (D3) */
  daysOfWeek?: number[];
  /**
   * Optional implementation-intention template (PR-W1).
   * Copied into GoalHabit on pick; never shown on Battlefield tick UI.
   */
  intentionCue?: string;
  intentionAction?: string;
  intentionObstacle?: string;
  intentionFallback?: string;
}

/** Bank item id for the single if-then intention template (PR-W1). */
export const INTENTION_TEMPLATE_BANK_ID = 'focus_if_then' as const;

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6] as const;

/** source: working default (prompt §6 draft v1) */
export const HABIT_BANK: readonly HabitBankItem[] = [
  // body
  {
    id: 'walk_30',
    dimension: 'body',
    titleFa: 'پیاده‌روی ۳۰ دقیقه',
    doneFa: '۳۰ دقیقه پیاده‌روی، بدون توقف طولانی.',
    minimumFa: '۱۰ دقیقه.',
  },
  {
    id: 'strength_session',
    dimension: 'body',
    titleFa: 'تمرین قدرتی',
    doneFa: 'یک جلسهٔ تمرین با برنامهٔ از پیش‌نوشته.',
    minimumFa: '۱۵ دقیقه از همان برنامه.',
    daysOfWeek: [6, 1, 3], // Sat / Mon / Wed — source: working default (prompt §6)
  },
  {
    id: 'stretch_10',
    dimension: 'body',
    titleFa: 'کشش ۱۰ دقیقه‌ای',
    doneFa: '۱۰ دقیقه کشش پیوسته.',
    minimumFa: '۳ دقیقه.',
  },
  {
    id: 'no_sugary_drinks',
    dimension: 'body',
    titleFa: 'بدون نوشیدنی شیرین',
    doneFa: 'تا پایان روز نوشیدنی شیرین نخوردی.',
    minimumFa: 'تا ظهر.',
    intentionCue: 'هوس نوشیدنی شیرین کردی',
    intentionAction: 'یک لیوان آب یا چای بی‌قند بخور',
  },
  {
    id: 'meal_planned',
    dimension: 'body',
    titleFa: 'وعدهٔ از پیش‌برنامه‌ریزی‌شده',
    doneFa: 'حداقل یک وعده را از قبل تعیین کردی و همان را خوردی.',
    minimumFa: 'یک وعده را شب قبل مشخص کن.',
  },
  // mind
  {
    id: 'read_20_pages',
    dimension: 'mind',
    titleFa: '۲۰ صفحه مطالعه',
    doneFa: '۲۰ صفحه از کتابِ در حال خواندن.',
    minimumFa: '۵ صفحه.',
  },
  {
    id: 'language_20',
    dimension: 'mind',
    titleFa: 'زبان ۲۰ دقیقه',
    doneFa: '۲۰ دقیقه تمرین فعال، نه فقط شنیدن.',
    minimumFa: '۵ دقیقه.',
  },
  {
    id: 'notes_review_15',
    dimension: 'mind',
    titleFa: 'مرور یادداشت‌ها',
    doneFa: '۱۵ دقیقه مرور یادداشت‌های قبلی.',
    minimumFa: '۵ دقیقه.',
  },
  {
    id: 'meditate_10',
    dimension: 'mind',
    titleFa: '۱۰ دقیقه تمرکز بی‌صدا',
    doneFa: '۱۰ دقیقه بدون گوشی و محتوا.',
    minimumFa: '۳ دقیقه.',
  },
  {
    id: 'explain_one_idea',
    dimension: 'mind',
    titleFa: 'توضیح یک ایده',
    doneFa: 'چیزی را که امروز یاد گرفتی در چند جمله نوشتی.',
    minimumFa: 'یک جمله.',
  },
  // work
  {
    id: INTENTION_TEMPLATE_BANK_ID,
    dimension: 'work',
    titleFa: 'بلوک تمرکز با قصد اجرا',
    doneFa: 'یک بلوک ۲۵ دقیقه‌ای بدون اعلان را تمام کردی.',
    minimumFa: '۱۰ دقیقه.',
    intentionCue: 'پشت میز نشستی',
    intentionAction: 'تایمر را روشن کن و فقط همان کار را شروع کن',
    intentionObstacle: 'پیام یا اعلان آمد',
    intentionFallback: 'گوشی را برگردان و یک دقیقه دیگر ادامه بده',
  },
  {
    id: 'deep_work_90',
    dimension: 'work',
    titleFa: '۹۰ دقیقه کار عمیق',
    doneFa: '۹۰ دقیقه کار روی یک کار، بدون اعلان.',
    minimumFa: '۲۵ دقیقه.',
  },
  {
    id: 'plan_tomorrow',
    dimension: 'work',
    titleFa: 'برنامهٔ فردا',
    doneFa: 'سه کار اصلی فردا را نوشتی.',
    minimumFa: 'یک کار.',
  },
  {
    id: 'skill_practice_45',
    dimension: 'work',
    titleFa: 'تمرین مهارت',
    doneFa: '۴۵ دقیقه تمرین هدفمند روی یک مهارت.',
    minimumFa: '۱۵ دقیقه.',
  },
  {
    id: 'ship_small',
    dimension: 'work',
    titleFa: 'یک خروجی کوچک',
    doneFa: 'چیزی را تمام و تحویل یا منتشر کردی.',
    minimumFa: 'یک بخش کوچک را تمام کن.',
  },
  {
    id: 'outreach_3',
    dimension: 'work',
    titleFa: 'سه ارتباط کاری',
    doneFa: 'سه پیام یا تماس کاری فرستادی.',
    minimumFa: 'یک پیام.',
  },
  // money
  {
    id: 'log_expenses',
    dimension: 'money',
    titleFa: 'ثبت هزینه‌ها',
    doneFa: 'همهٔ هزینه‌های امروز ثبت شد.',
    minimumFa: 'بزرگ‌ترین هزینه را ثبت کن.',
  },
  {
    id: 'wait_24h',
    dimension: 'money',
    titleFa: '۲۴ ساعت صبر قبل از خرید غیرضروری',
    doneFa: 'خرید غیرضروری را حداقل ۲۴ ساعت عقب انداختی.',
    minimumFa: 'یک خرید را عقب بینداز.',
    intentionCue: 'چیز غیرضروری دیدی و خواستی بخری',
    intentionAction: 'در فهرست فردا بنویسش',
  },
  {
    id: 'save_fixed',
    dimension: 'money',
    titleFa: 'پس‌انداز مبلغ ثابت',
    doneFa: 'مبلغی را که از قبل تعیین کردی کنار گذاشتی.',
    minimumFa: 'نصف همان مبلغ.',
  },
  {
    id: 'weekly_balance',
    dimension: 'money',
    titleFa: 'مرور هفتگی حساب‌ها',
    doneFa: 'موجودی و هزینه‌های هفته را مرور کردی.',
    minimumFa: 'فقط موجودی را ببین.',
    daysOfWeek: [5], // Friday — source: working default (prompt §6 "one weekday")
  },
  {
    id: 'income_action',
    dimension: 'money',
    titleFa: 'یک اقدام برای درآمد',
    doneFa: 'یک کار مشخص برای افزایش درآمدت انجام شد.',
    minimumFa: '۱۰ دقیقه روی همان کار.',
  },
  // relations
  {
    id: 'call_close_one',
    dimension: 'relations',
    titleFa: 'تماس با یک نفر نزدیک',
    doneFa: 'با یک نفر واقعاً صحبت کردی.',
    minimumFa: 'یک پیام شخصی.',
  },
  {
    id: 'quality_time',
    dimension: 'relations',
    titleFa: '۳۰ دقیقه بدون گوشی',
    doneFa: '۳۰ دقیقه کنار یک نفر، بدون گوشی.',
    minimumFa: '۱۰ دقیقه.',
  },
  {
    id: 'thank_someone',
    dimension: 'relations',
    titleFa: 'قدردانی',
    doneFa: 'به یک نفر دقیق گفتی چه کاری ارزشمند بود.',
    minimumFa: 'یک جمله.',
  },
  {
    id: 'plan_meeting',
    dimension: 'relations',
    titleFa: 'قرار هفتگی',
    doneFa: 'یک دیدار یا تماس بلند برای این هفته گذاشتی.',
    minimumFa: 'یک نفر را برای قرار دعوت کن.',
  },
  {
    id: 'listen_first',
    dimension: 'relations',
    titleFa: 'شنیدن بی‌قضاوت',
    doneFa: 'در یک گفتگو قبل از جواب دادن کامل گوش دادی.',
    minimumFa: 'یک گفتگو.',
  },
  // meaning
  {
    id: 'silence_10',
    dimension: 'meaning',
    titleFa: '۱۰ دقیقه سکوت',
    doneFa: '۱۰ دقیقه بدون محتوا و بدون کار.',
    minimumFa: '۳ دقیقه.',
  },
  {
    id: 'outside_20',
    dimension: 'meaning',
    titleFa: '۲۰ دقیقه فضای باز',
    doneFa: '۲۰ دقیقه بیرون از خانه، بدون کار.',
    minimumFa: '۵ دقیقه.',
  },
  {
    id: 'gratitude_3',
    dimension: 'meaning',
    titleFa: 'سه سپاس',
    doneFa: 'سه چیز مشخص نوشتی.',
    minimumFa: 'یک چیز.',
  },
  {
    id: 'values_review',
    dimension: 'meaning',
    titleFa: 'مرور ارزش‌ها',
    doneFa: 'یک تصمیم این هفته را با ارزش‌هایت سنجیدی.',
    minimumFa: 'یک تصمیم.',
  },
  {
    id: 'screen_off_hour',
    dimension: 'meaning',
    titleFa: 'یک ساعت آخر شب بدون صفحه',
    doneFa: 'یک ساعت قبل از خواب صفحه خاموش بود.',
    minimumFa: '۲۰ دقیقه.',
    intentionCue: 'یک ساعت تا خواب ماند',
    intentionAction: 'گوشی را بیرون از اتاق خواب به شارژ بزن',
  },
  // order
  {
    id: 'desk_10',
    dimension: 'order',
    titleFa: '۱۰ دقیقه مرتب‌سازی',
    doneFa: '۱۰ دقیقه مرتب کردن یک محدودهٔ مشخص.',
    minimumFa: '۳ دقیقه.',
  },
  {
    id: 'phone_free_morning',
    dimension: 'order',
    titleFa: 'یک ساعت اول بدون گوشی',
    doneFa: 'تا یک ساعت بعد از بیداری گوشی را باز نکردی.',
    minimumFa: '۲۰ دقیقه.',
    intentionCue: 'بیدار شدی و دستت سمت گوشی رفت',
    intentionAction: 'اول آب بخور و پنجره را باز کن',
  },
  {
    id: 'home_chore',
    dimension: 'order',
    titleFa: 'یک کار خانه',
    doneFa: 'یک کار خانه را تمام کردی.',
    minimumFa: '۱۰ دقیقه.',
  },
  {
    id: 'declutter_one',
    dimension: 'order',
    titleFa: 'حذف یک چیز اضافه',
    doneFa: 'یک چیز بی‌استفاده را کنار گذاشتی.',
    minimumFa: 'یک کاغذ.',
  },
  {
    id: 'inbox_clear',
    dimension: 'order',
    titleFa: 'خالی کردن صندوق‌ها',
    doneFa: 'ایمیل/پیام‌های معوق را تعیین تکلیف کردی.',
    minimumFa: '۵ پیام.',
  },
] as const;

export function getHabitBankItem(id: string): HabitBankItem | undefined {
  return HABIT_BANK.find((item) => item.id === id);
}

export function listHabitBankByDimension(dimension?: HabitDimensionId): HabitBankItem[] {
  if (!dimension) return [...HABIT_BANK];
  return HABIT_BANK.filter((item) => item.dimension === dimension);
}

export function resolveHabitDaysOfWeek(item: Pick<HabitBankItem, 'daysOfWeek'>): number[] {
  return item.daysOfWeek ? [...item.daysOfWeek] : [...EVERY_DAY];
}
