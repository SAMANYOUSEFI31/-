import { HabitKey } from '../../shared/types';

export interface HabitPhilosophy {
  key: HabitKey;
  titleFa: string;
  subtitleFa: string;
  iconName: string;
  color: string;
  whyItMatters: string;
  dailyStandard: string;
  commonPitfalls: string;
  tacticalAdvice: string;
}

export const BUSHIDO_HABITS_PHILOSOPHY: HabitPhilosophy[] = [
  {
    key: 'wakeUp',
    titleFa: 'تنظیم خواب',
    subtitleFa: 'پایبندی به ساعت خواب و بیداری ثبت‌شده',
    iconName: 'Sun',
    color: 'amber',
    whyItMatters: 'تنظیم خواب اولین تعهد روز است. کسی که ساعت بیداری را ببازد، کنترل بقیهٔ روز را هم از دست می‌دهد.',
    dailyStandard: 'بیدار شدن در ساعت تعیین‌شده شخصی بدون زدن دکمه اسنوز و خروج فوری از رختخواب.',
    commonPitfalls: 'به تعویق انداختن زنگ بیدارباش، در رختخواب ماندن با گوشی، و نداشتن ساعت خواب شبانه مشخص.',
    tacticalAdvice: 'گوشی یا ساعت زنگ‌دار را دور از دسترس تخت بگذار تا برای خاموش کردنش مجبور به ایستادن شوی.'
  },
  {
    key: 'workout',
    titleFa: 'ورزش روزانه',
    subtitleFa: 'فعالیت بدنی هدفمند و منظم',
    iconName: 'Dumbbell',
    color: 'emerald',
    whyItMatters: 'جسم قوی ابزار اجرای تصمیمات ذهن است. بدون حرکت روزانه، تاب‌آوری اجرای تعهدها پایین می‌آید.',
    dailyStandard: 'حداقل ۳۰ دقیقه تمرین متناسب با توان بدنی؛ روز سبک هم اگر معیار را پر کند معتبر است.',
    commonPitfalls: 'بهانه کمبود وقت، تمرین بدون معیار روشن، یا متوقف کردن به خاطر بی‌حوصلگی.',
    tacticalAdvice: 'لباس تمرین را از شب قبل آماده کن و زمانش را مثل جلسهٔ غیرقابل‌لغو در تقویم بگذار.'
  },
  {
    key: 'study',
    titleFa: 'مطالعه',
    subtitleFa: 'یادگیری با خروجی کوتاه و قابل بیان',
    iconName: 'BookOpen',
    color: 'blue',
    whyItMatters: 'بدون ورودی فکری باکیفیت، ذهن در روزمرگی می‌ماند. مطالعهٔ متمرکز مزیت پایدار می‌سازد.',
    dailyStandard: 'حداقل یک بازه مطالعه متمرکز با خروجی قابل بیان (صفحه، درس، یا نکتهٔ کوتاه).',
    commonPitfalls: 'گشت‌وگذار در شبکه به‌جای مطالعه، حواس‌پرتی، و نداشتن معیار پایان.',
    tacticalAdvice: 'در بازه مطالعه، گوشی را در حالت پرواز و دور از میز کار بگذار.'
  },
  {
    key: 'journal',
    titleFa: 'ژورنال‌نویسی',
    subtitleFa: 'ثبت کوتاه روز برای دیدن واقعیت',
    iconName: 'PenTool',
    color: 'violet',
    whyItMatters: 'ذهن پردازشگر است نه انبار. نوشتن کوتاه، ابهام را به تصمیم قابل‌اجرا تبدیل می‌کند.',
    dailyStandard: 'ثبت کوتاه وقایع کلیدی، ارزیابی اجرا، و یک خط برای فردا.',
    commonPitfalls: 'ثبت نامنظم، کمال‌گرایی در نگارش، یا نگاه تشریفاتی به نوشتن.',
    tacticalAdvice: '۵ تا ۱۰ دقیقه آزاد بنویس — قبل از خواب یا اول صبح، بدون ویرایش سنگین.'
  },
  {
    key: 'hardTask',
    titleFa: 'عادت پنجم',
    subtitleFa: 'تعهد شخصی محدود که خودت نام‌گذاری می‌کنی',
    iconName: 'Briefcase',
    color: 'rose',
    whyItMatters: 'چهار عادت اصلی مشترک‌اند؛ عادت پنجم باید با زندگی و معنای چرخهٔ تو جور باشد. نام مبهم یعنی معیار مبهم.',
    dailyStandard: 'اجرای معتبر همان تعهدی که هنگام ساخت چرخه نام گذاشتی — با معیار کوتاهی که خودت نوشتی.',
    commonPitfalls: 'خالی گذاشتن نام، انتخاب تعهدی که جای عادت اصلی را می‌گیرد، یا معیار انجام‌شدن نامشخص.',
    tacticalAdvice: 'یک تعهد کوچک و روزانه انتخاب کن؛ بعداً از تنظیمات چرخه می‌توانی عوضش کنی.'
  }
];

export interface SupportContactInfo {
  title: string;
  description: string;
  channel: string;
  value: string;
  actionLabel: string;
  link?: string;
  iconName: string;
}

export const SUPPORT_CONTACT_CHANNELS: SupportContactInfo[] = [
  {
    title: 'پشتیبانی آنلاین تلگرام',
    description: 'ارتباط مستقیم با تیم پشتیبانی و دریافت پاسخ سریع',
    channel: 'Telegram',
    value: '@BushidoSupport',
    actionLabel: 'ارسال پیام در تلگرام',
    link: 'https://t.me/BushidoSupport',
    iconName: 'Send'
  },
  {
    title: 'کانال رسمی جامعه بوشیدو',
    description: 'دریافت آپدیت‌ها، نکات انضباطی و راهنماهای چرخه‌های ۹۰ روزه',
    channel: 'Telegram Channel',
    value: '@BushidoDiscipline',
    actionLabel: 'عضویت در کانال',
    link: 'https://t.me/BushidoDiscipline',
    iconName: 'Radio'
  },
  {
    title: 'پشتیبانی ایمیلی',
    description: 'ارسال پیشنهادات، گزارش باگ یا مسائل مربوط به حساب کاربری',
    channel: 'Email',
    value: 'support@bushido.app',
    actionLabel: 'ارسال ایمیل',
    link: 'mailto:support@bushido.app',
    iconName: 'Mail'
  }
];

export interface SystemDisciplineRule {
  id: string;
  title: string;
  badge: string;
  description: string;
  iconName: 'CheckCircle2' | 'Award' | 'AlertOctagon';
  /** DS intent of the rule (ADR-033): a meaning, not a hue. */
  intent: 'success' | 'reward' | 'danger';
}

export const BUSHIDO_SYSTEM_RULES: SystemDisciplineRule[] = [
  {
    id: 'standard-day',
    title: 'قانون روز استاندارد',
    badge: '۸ از ۱۰',
    description: 'تکمیل تمام ۵ پایه روزانه معادل ۸ امتیاز است. هر روزی که به این حد نصاب برسد، یک روز موفق محسوب شده و زنجیره پیشروی می‌کند.',
    iconName: 'CheckCircle2',
    intent: 'success'
  },
  {
    id: 'mastery-day',
    title: 'قانون کمال و تسلط',
    badge: '۱۰ از ۱۰',
    description: 'رسیدن به کمال تعهد نیازمند تکمیل ۵ پایه به علاوه انجام ماموریت ویژه هم‌راستا با معنا یا چرایی چرخه است؛ این بالاترین سطح اجرای روزانه در تالار سوابق است.',
    iconName: 'Award',
    intent: 'reward'
  },
  {
    id: 'incomplete-autopsy',
    title: 'قانون کالبدشکافی روز ناقص',
    badge: 'مواجهه',
    description: 'هر روزی که به حد نصاب نرسد، روز ناقص است. کالبدشکافی دعوت اختیاری است؛ ثبت علت افت بدون فشار و رد کردن هم مجاز است.',
    iconName: 'AlertOctagon',
    intent: 'danger'
  }
];

export interface SpecialMissionPhilosophy {
  title: string;
  subtitle: string;
  howItWorks: string;
  criteria: string;
  tacticalTip: string;
}

export const BUSHIDO_SPECIAL_MISSION_GUIDE: SpecialMissionPhilosophy = {
  title: 'ماموریت ویژه روزانه (جهش معنا یا چرایی چرخه)',
  subtitle: 'پیوند عمیق بین عادات روزانه و دستاورد نهایی چرخه ۹۰ روزه',
  howItWorks: 'در شروع هر چرخه، معنا یا چرایی چرخه را می‌نویسی. هر روزی که علاوه بر ۵ پایه، دست‌کم یک اقدام مشخص در جهت این معنا انجام دهی، تیک «ماموریت ویژه» را می‌زنی تا به کمال تعهد ۱۰ از ۱۰ برسی.',
  criteria: 'معیار ثبت: هر اقدامی که مستقیماً خروجی، پیشرفت ملموس یا گامی عملی در راستای معنای چرخه باشد (مانند نگارش یک بخش، کدنویسی یک ویژگی، یا تمرین تخصصی).',
  tacticalTip: 'ماموریت ویژه را با کارهای روتین اشتباه نگیرید؛ این اقدام، تعیین‌کننده‌ترین گام شما در طول روز برای فتح چرخه ۹۰ روزه است.'
};

