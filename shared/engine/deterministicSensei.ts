import { isCapacityDropReason } from './capacityDrop';

export interface DeterministicAutopsyResult {
  analysis: string;
  psychologicalTrap: string;
  countermeasure: string;
  tacticalActionTomorrow: string;
}

/**
 * Deterministic Behavioral Engine for Autopsies
 * Replaces external AI with reliable cognitive & behavioral heuristic rules
 */
export function getDeterministicAutopsy(params: {
  date: string;
  missedHabits: string[];
  failureReason: string;
  failureTime: string;
  userNotes?: string;
  cycleTheme?: string;
}): DeterministicAutopsyResult {
  const { missedHabits, failureReason, failureTime, userNotes } = params;

  if (isCapacityDropReason(failureReason)) {
    const smallStep = 'فردا فقط یک پایه را با کوچک‌ترین نسخهٔ معتبرش انجام بده.';
    return {
      analysis: 'این روز ظرفیت کمتری داشتی. بیماری، سفر و بحران پیش می‌آیند؛ روز همان‌طور که بود ثبت می‌ماند و جبران لازم ندارد.',
      psychologicalTrap: 'سرزنش خود برای روزی که توان کمتری داشتی',
      countermeasure: smallStep,
      tacticalActionTomorrow: smallStep
    };
  }

  // Matrix of cognitive traps based on time & reason
  let trap = 'تله توهم کنترل زمان و انباشت اصطکاک‌های خرد';
  let analysis = 'عدم مرزبندی مشخص میان ساعات تمرکز عمیق و فعالیت‌های پراکنده باعث فرسایش اراده شده است.';
  let countermeasure = 'قانون مقابله: مسدودسازی کلیه عوامل حواس‌پرتی تا پایان مهم‌ترین کار روز.';
  let tacticalActionTomorrow = 'تعیین دقیق سنگین‌ترین وظیفه فردا روی کاغذ قبل از خواب امشب.';

  if (failureTime === 'اول روز') {
    trap = 'تله اینرسی صبحگاهی و به تعویق انداختن نخستین ضربه (Friction Gap)';
    analysis = 'شکست در آغاز روز، زنجیره دوپامینی و اعتمادبه‌نفس بقیه روزکاری را مختل کرده است. شروع روز بدون برنامه مکتوب باعث فرار ذهن به فعالیت‌های آسان شد.';
    countermeasure = 'قانون ۳۰ دقیقه اول: ورود مستقیم به روتین پایه‌ها بدون لمس تلفن همراه.';
    tacticalActionTomorrow = 'قرار دادن لباس ورزشی و دفترچه ژورنال کنار تخت قبل از خواب.';
  } else if (failureTime === 'وسط روز') {
    trap = 'تله افت دوپامین پس از ظهر و پذیرش وقفه‌های کاذب (Midday Slump)';
    analysis = 'در میانه روز به دلیل خستگی ذهنی یا گرسنگی، آستانه مقاومت در برابر حواس‌پرتی کاهش یافته و انجام وظایف سخت نیمه‌کاره رها شده است.';
    countermeasure = 'قانون بلوک عمیق ۹۰ دقیقه‌ای: تقسیم مهم‌ترین کار روز به دو بازه متمرکز همراه با ۵ دقیقه استراحت فیزیکی.';
    tacticalActionTomorrow = 'انجام مهم‌ترین کار روز پیش از ساعت ۱۲ ظهر.';
  } else if (failureTime === 'آخر روز') {
    trap = 'تله تخلیه مخزن اراده و اهمال‌کاری تا دقایق پایانی شب (Revenge Bedtime Procrastination)';
    analysis = 'انتقال دادن عادت‌ها (نظیر مطالعه یا ژورنال) به ساعات پایانی شب که مغز در کمترین سطح بازدهی قرار دارد، علت اصلی ثبت شکست بوده است.';
    countermeasure = 'قانون خط قرمز ساعت ۲۱: هیچ عادت پایه‌ای نباید پس از ساعت ۹ شب بدون تیک بماند.';
    tacticalActionTomorrow = 'جابجایی زمان مطالعه و ژورنال به عصر یا بلافاصله پس از کار روزانه.';
  }

  // The user's stated reason is more specific evidence than the time of day, so when it is
  // known it owns the whole chain (analysis → trap → countermeasure → action tomorrow).
  // Before 2026-12-15 the action stayed on the time branch and contradicted the rule.
  if (failureReason === 'نیمه‌کاره رها کردم') {
    trap = 'تله کمال‌گرایی منفی یا خستگی زودهنگام در مواجهه با ابهام وظیفه';
    analysis = 'عدم خرد کردن وظیفه به گام‌های کوچک و شفاف، اصطکاک شناختی ایجاد کرده و منجر به توقف در نیمه راه شد.';
    countermeasure = 'قانون ۵ دقیقه اول: فقط ۵ دقیقه متوالی روی کار تمرکز کن؛ سپس مغز وارد جریان کار می‌شود.';
    tacticalActionTomorrow = 'مهم‌ترین کار فردا را امشب به سه گام کوچک بشکن و فردا فقط ۵ دقیقهٔ اول گام اول را شروع کن.';
  } else if (failureReason === 'بی‌برنامه بودم') {
    trap = 'تله تصمیم‌گیری لحظه‌ای زیر فشار خستگی روزانه';
    analysis = 'وقتی برای روز برنامه‌ریزی قبلی وجود نداشته باشد، ناخودآگاه کوتاه‌ترین مسیر به سمت راحتی و مصرف محتوای سطحی را انتخاب می‌کند.';
    countermeasure = 'قانون شامگاه: ۵ تسک فردا باید شب قبل با زمان‌بندی دقیق ثبت شوند.';
    tacticalActionTomorrow = 'امشب پیش از خواب ۵ کار فردا را با ساعت دقیق روی کاغذ بنویس.';
  } else if (failureReason === 'وقتم رو به خوبی مدیریت نکردم') {
    trap = 'تله نشت زمان در حباب شبکه‌های اجتماعی و کارهای کم‌ارزش';
    analysis = 'ریز‌فعالیت‌های بی‌ثمر زمان ارزشمند کار عمیق را بلعیده‌اند و در پایان روز زمانی برای اجرای تعهدات اصلی باقی نماند.';
    countermeasure = 'قانون حالت هواپیما: تلفن همراه در طول کار عمیق در اتاقی دیگر قرار می‌گیرد.';
    tacticalActionTomorrow = 'فردا پیش از شروع کار عمیق، تلفن همراه را در اتاقی دیگر بگذار.';
  }

  if (missedHabits.length > 0) {
    analysis += ` عدم اجرای «${missedHabits.join('، ')}» مستقیماً انرژی ساختاری روز را تضعیف کرده است.`;
  }

  if (userNotes && userNotes.trim()) {
    analysis += ` نکتهٔ مهم از یادداشتت: اصطکاک ثبت‌شده باید به عنوان درس راهبردی در دستور کار فردا قرار گیرد.`;
  }

  return {
    analysis,
    psychologicalTrap: trap,
    countermeasure,
    tacticalActionTomorrow
  };
}

