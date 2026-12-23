# ۰۲ — موجودیت‌ها و حالت‌هایشان

[← فهرست](./README.md)

## ۰) خلاصه

1. محصول یک هسته دارد، ولی سنجش دو بخش جداست: **خانه** (فصل + روز + چهار پایه + زنجیره) و **اهداف** (هدف + عادت + ثبت عادت). اهداف هیچ اثری روی روز استاندارد، نرخ پایبندی و زنجیرهٔ خانه ندارند و می‌توانند پایه‌های خانه را **بخوانند**. تنها پل «مأموریت امروز» است: روز استاندارد + انجام عادت هدفِ مأموریت = «روز پیشرو» ([ADR-038](../../decisions/038-four-pillars-daily-mission-day-window.md)). امتیاز عددی روز وجود ندارد.
2. «حالت» بیشتر موجودیت‌ها ذخیره نمی‌شود بلکه **از تاریخ امروز و چند فیلد محاسبه می‌شود** (مثلاً «آمادهٔ مرور پایان فصل» یا «ثبت‌نشده»). پس با گذشت زمان، حالت بدون هیچ نوشتنی عوض می‌شود.
3. «امروز» یعنی **روز منطقی**: پیش از ساعت کات‌آف (پیش‌فرض ۳ بامداد، بازهٔ ۰ تا ۴) هنوز دیروز است (`getLogicalTodayDate` در `shared/utils/dateUtils.ts`).
4. همهٔ تاریخ‌ها رشتهٔ `YYYY-MM-DD` میلادی‌اند و در UI جلالی نشان داده می‌شوند.
5. هر جدول به `userId` محدود است؛ حذف کاربر همه را آبشاری پاک می‌کند (حذف حساب از «حساب» با احراز مجدد؛ سابقهٔ مالی ناشناس می‌ماند، [`../data-retention.md`](../data-retention.md)).

## ۱) مدل داده

منبع: `prisma/schema.prisma`.

```mermaid
erDiagram
  User ||--o{ Cycle : "دارد"
  User ||--o{ DailyLog : "دارد"
  Cycle ||--o{ DailyLog : "روزهایش"
  User ||--o{ Goal : "دارد"
  Goal ||--o{ Goal : "والد (عمق ≤ ۲)"
  User ||--o{ GoalHabit : "دارد"
  Goal ||--o{ GoalHabitLink : "پیوند"
  GoalHabit ||--o{ GoalHabitLink : "پیوند"
  Goal ||--o{ GoalPillarLink : "پیوند به پایهٔ خانه"
  GoalHabit ||--o{ GoalCheckin : "ثبت روزانه"
  User ||--o{ Review : "مرور"
  User ||--o{ Subscription : "پرداخت"
  User ||--o{ OtpCode : "کد تأیید"
  User ||--o{ BootcampProgress : "پیشرفت راهنما"
  User ||--o{ ProductEvent : "رویداد بی‌متن"

  Cycle {
    string startDate
    string endDate
    int lengthDays "90 (قدیمی: 30)"
    string targetTheme "معنا"
    int inheritedStreak "زنجیرهٔ ارثی"
    string plannedEndDate "پایان برنامه‌ریزی‌شده (پس از پایان زودهنگام)"
    datetime endedEarlyAt
    bool isArchived
    bool reportRead
  }
  DailyLog {
    string date "یکتا برای هر کاربر"
    bool wakeUp
    bool workout
    bool study
    bool journal
    string focusGoalHabitId "مأموریت امروز (اختیاری)"
    string failureReason "کالبدشکافی"
    string failureTime
    string autopsyNotes
    string countermeasure "اقدام فردا"
    string notes "یادداشت روز"
    string returnMove "حرکت بازگشت (اختیاری)"
    bool returnMoveDone
  }
  Goal {
    string startDate
    string endDate "حداکثر start+89"
    string status "active completed stopped archived"
    string parentId
  }
  GoalHabit {
    int[] daysOfWeek
    datetime archivedAt
  }
  GoalHabitLink {
    string countFrom
    datetime unlinkedAt
    string unlinkedOn
    json pastPeriods
  }
  GoalCheckin {
    string date
    string state "done یا missed"
  }
  Review {
    string scope "weekly monthly goal_end cycle_end"
    string decision
    string periodStart
    string periodEnd
    string note "≤280, cycle_end ≤1500"
  }
```

نکته‌های مهم مدل:
- `DailyLog` روی `[userId, date]` یکتاست: **یک روز تقویمی فقط مال یک فصل است.** دو فصل نمی‌توانند هم‌پوشان باشند: فرم ساخت جلویش را می‌گیرد و سرور هم با همان `findOverlappingCycle` در ساخت و بزرگ‌شدن بازه، با حساب کردن فصل‌های بایگانی‌شده، `400 CYCLE_OVERLAP` می‌دهد ([دفتر ردیف ۳۰](../../decisions/owner-decisions.md)، `server/db/cycles.ts`).
- `Review` به `Cycle`/`Goal` کلید خارجی ندارد (فقط شناسهٔ متنی)؛ حذف فصل مرورهایش را صریحاً پاک می‌کند (`server/db/cycles.ts`).
- عادت هدف ستون هدف ندارد؛ پیوندها (`GoalHabitLink`) تنها راه رسیدن هدف به عادت‌اند (ستون قدیمی `goalId` در موج ۵ حذف شد).

## ۲) فصل (`Cycle`)

منبع: `computeCycleMetrics` در `shared/engine/bushidoCalculations.ts`، `shared/engine/cycleEnd.ts`.

حالت فصل ذخیره نمی‌شود؛ هر بار از این ترتیب محاسبه می‌شود (اولین شرط درست برنده است):

| ترتیب | شرط | حالت (`status`) | برچسب UI |
|---|---|---|---|
| ۱ | با فصل واقعی دیگری (بایگانی‌شده یا نه) هم‌پوشانی دارد | `overlap_error` | تداخل تقویمی فصل |
| ۲ | امروز < شروع | `upcoming` | فصل آینده |
| ۳ | امروز > پایان یا `endedEarlyAt` دارد، و `isArchived` | `archived` | بایگانی شده |
| ۴ | همان، و `reportRead` | `completed` | تکمیل‌شده |
| ۵ | همان، بی‌مرور | `ready_for_court` | آمادهٔ مرور پایان فصل |
| ۶ | بقیه | `active` | فصل فعال |

```mermaid
stateDiagram-v2
  direction LR
  state "آینده (upcoming)" as Upcoming
  state "فعال (active)" as Active
  state "آمادهٔ مرور پایان فصل (ready_for_court)" as Ready
  state "تکمیل‌شده (completed)" as Completed
  state "بایگانی (archived)" as Archived
  state "حذف دائمی" as Deleted

  [*] --> Upcoming: ساخت با شروع در آینده
  [*] --> Active: ساخت با شروع امروز یا گذشته
  Upcoming --> Active: رسیدن روز شروع
  Active --> Ready: گذشتن روز آخر (روز ۹۱ یا ۳۱)
  Active --> Ready: تأیید پایان زودهنگام (endDate = امروز)
  Ready --> Completed: ثبت مرور پایان فصل (هر سه تصمیم)
  Completed --> Archived: «بایگانی» (دستی)
  Ready --> Archived: «بایگانی» (دستی)
  Archived --> Completed: خروج از بایگانی، اگر مرور ثبت شده
  Archived --> Ready: خروج از بایگانی، بی‌مرور
  Ready --> Active: «بازگشت به فصل» (فقط زودبسته)
  Completed --> Active: «بازگشت به فصل» (فقط زودبسته)
  Archived --> Active: «بازگشت به فصل» (فقط زودبسته)
  Upcoming --> Deleted: حذف
  Active --> Deleted: حذف
  Ready --> Deleted: حذف
  Completed --> Deleted: حذف
  Archived --> Deleted: حذف
  Deleted --> [*]
```

- **پایان زودهنگام** بایگانی نمی‌کند؛ فقط `endDate` را امروز می‌کند، پایان قبلی را در `plannedEndDate` نگه می‌دارد و `endedEarlyAt` می‌زند. ثبت مرور پایان، فصل را تکمیل می‌کند (`reportRead`).
- **بایگانی و خروج از آن** فقط `isArchived` را عوض می‌کند و فقط برای فصل تمام‌شده یا زودبسته در دسترس است. روزها، مرور و تاریخ‌ها دست نمی‌خورند.
- **بازگشت به فصل** (`resolveReturnToSeason`) فقط پایان زودهنگام را برمی‌گرداند، تا وقتی پایان برنامه‌ریزی‌شده نگذشته و فصل دیگری آن روزها را نگرفته است.
- `overlap_error` در عمل نباید رخ دهد، چون فرم ساخت فصل تداخل را پیش از ذخیره رد می‌کند؛ ولی اگر داده از راه دیگری برسد (مثلاً دو دستگاه)، این حالت ظاهر می‌شود.

## ۳) روز (`DailyLog` یا ردیف مجازی)

منبع: `computeDailyProperties`، `computeCycleMetrics`.

| حالت | شرط | رنگ/برچسب |
|---|---|---|
| آینده | تاریخ > امروز | قفل؛ «ثبت عملکردها صرفاً در روز موعود فعال خواهد شد» |
| در جریان | تاریخ = امروز | هیچ‌جا «ناقص» یا «ثبت‌نشده» شمرده نمی‌شود |
| استاندارد | هر چهار پایه تیک | سبز؛ «۴ از ۴ پایه» |
| روز پیشرو | استاندارد + چک‌این `done` عادتِ «مأموریت امروز» | کهربایی |
| ناقص | ردیف واقعی هست، کمتر از چهار پایه، کالبدشکافی ندارد | قرمز؛ «n از ۴ پایه». L1 = `missed` |
| مرورشده | ناقص + هر فیلد کالبدشکافی پر | بنفش. L1 همچنان `missed` است |
| ثبت‌نشده | هیچ ردیفی نیست، یا ردیف هیچ واقعیتی ندارد: نه پایه، نه یادداشت، نه کالبدشکافی (فقط «مأموریت امروز»، فقط «حرکت بازگشت» حتی انجام‌شده، یا پایه‌ای که زده و برداشته شده) (گذشته) | خاکستری؛ ردیف مجازی `virtual-<date>`. L1 = `unlogged`، نه `missed` |

```mermaid
stateDiagram-v2
  state "آینده" as Future
  state "در جریان (امروز)" as Today
  state "بسته" as Closed {
    state "استاندارد ۴ از ۴" as Std
    state "روز پیشرو" as Perfect
    state "ناقص" as Inc
    state "مرورشده" as Rev
    state "ثبت‌نشده" as Unl
    Inc --> Rev: کالبدشکافی (حتی خالی)
    Unl --> Inc: تیک با تأخیر کمتر از ۴ پایه (داخل پنجره)
    Unl --> Std: تیک با تأخیر هر ۴ پایه (داخل پنجره)
    Inc --> Std: تیک با تأخیر پایهٔ باقی‌مانده (داخل پنجره)
    Std --> Perfect: انجام مأموریت امروز
  }
  Future --> Today: رسیدن روز
  Today --> Closed: گذشتن کات‌آف شبانه
```

- L1 سه حقیقت جدا دارد: `completed` فقط با چهار پایه؛ `missed` فقط با ردیف واقعی گذشته و کمتر از چهار پایه؛ `unlogged` با نبود ردیف یا ردیفی که فقط انتخاب مأموریت دارد (انتخاب نیت است، نه گزارش؛ م۳). روز ناقص `completed` نمی‌شود. این سه مقدار در اسکیما ذخیره نمی‌شوند.
- وضعیت روز ساختاری است، نه عددی: `pillarsDoneCount` (۰..۴)، `isStandard` و `isMastery`. مأموریت مؤثر: صفر عادت هدف سررسید ← ندارد (چهار پایه روز را کامل می‌کند، بی‌جریمه)؛ یک عادت ← همان؛ چند عادت ← `focusGoalHabitId` اگر سررسید باشد. روز بسته سررسید و مأموریتش را از همان روز نگه می‌دارد (فرمول کامل: [`domain-rules.md`](../domain-rules.md) §۲.۱).
- **ثبت با تأخیر فقط در پنجره:** پایه‌ها، مأموریت و چک‌این عادت هدف برای امروز و دو روز منطقی قبل باز است (برچسب «ثبت با تأخیر»)؛ روز قدیمی‌تر برای این واقعیت‌ها بسته است ولی یادداشت و کالبدشکافی‌اش باز می‌ماند. آینده و نمونه هم قفل‌اند؛ پایان، تکمیل یا بایگانی فصل چیزی را قفل نمی‌کند (۰۳ §۵، [`domain-rules.md`](../domain-rules.md) §۲.۸).
- «بستن پرونده» در کالبدشکافی حتی بدون هیچ ورودی، متن «مواجهه ثبت شد» را در `autopsyNotes` می‌نویسد، پس روز «مرورشده» می‌شود (`AutopsyModal.tsx`).

## ۴) هدف (`Goal`)

منبع: `shared/engine/goalsEngine.ts`، `src/app/useAppGoalsOrchestration.ts`، `src/features/goals/*`. جزئیات کامل در [۰۵](./05-goals.md).

```mermaid
stateDiagram-v2
  state "فعال — در بازه" as Running
  state "فعال — آینده (شروع بعد از امروز)" as NotYet
  state "فعال — بازه تمام، منتظر مرور" as Due
  state "تمام‌شده (completed)" as Completed
  state "متوقف (stopped)" as Stopped
  state "بایگانی (archived)" as Archived

  [*] --> Running: ساخت (شروع امروز یا گذشته)
  [*] --> NotYet: ساخت با شروع آینده
  NotYet --> Running: رسیدن شروع
  Running --> Due: گذشتن روز پایان
  Due --> Completed: «تمام شد»
  Due --> Completed: «ادامه» (+ پیش‌نویس هدف تازه با همان پیوندها)
  Due --> Stopped: «پایان»
  Due --> Completed: «تنظیم مسیر» (+ پیش‌نویس هدف تازه با همان عنوان، چرایی و پیوندها)
  Due --> Due: «بعداً» (کارت ۲۴ ساعت پنهان)
  Running --> Archived: «بایگانی هدف»
  NotYet --> Archived: «بایگانی هدف»
  Due --> Archived: «بایگانی هدف»
  Completed --> Archived: «بایگانی هدف»
  Archived --> Completed: «بازگرداندن» (بازه گذشته)
  Archived --> Running: «بازگرداندن» (بازه باز)
  Stopped --> Archived: «بایگانی هدف»
```

- **«تنظیم مسیر»** بازه را می‌بندد (`completed`) و فرم ساخت هدف را با همان عنوان، چرایی، بُعد، والد و پیوندها باز می‌کند تا کاربر پیش از ذخیره اصلاح کند. پیش از این PR هدف را `active` ولی بی‌سررسید رها می‌کرد (۰۹ D4).
- **بایگانی هدف** یک ضربه است و ۱۰ ثانیه «بازگردانی» دارد که حالت قبلی را برمی‌گرداند (۰۹ D5). پس از آن، هدف در بخش جمع‌شدهٔ «بایگانی‌شده» ته فهرست اهداف می‌ماند و از جزئیاتش «بازگرداندن» دارد (۰۹ D12).
- **«بردن زیر هدف دیگر»** هم به `archived` می‌رسد: گام از امروز زیر هدف مقصد است و هدف تک‌گامی با تاریخچه‌اش بایگانی می‌شود ([۰۵ §۴](./05-goals.md)).

## ۵) عادت هدف (`GoalHabit`)

| حالت | شرط | کجا دیده می‌شود |
|---|---|---|
| پیوسته | حداقل یک پیوند فعال به هدفی که `active` است | «اهداف امروز» در روزهای برنامه؛ جزئیات هر هدف |
| بدون هدف فعال | هیچ پیوند فعالی ندارد (همهٔ هدف‌هایش تمام شده/بایگانی/جدا شده) | بخش «بدون هدف فعال» در فهرست اهداف، با منوی پیوند دوباره |
| بایگانی | `archivedAt` پر | بخش «بایگانی‌شده» ته فهرست اهداف با «بازگرداندن» (۰۹ D6، D12)؛ در شمارش هیچ هدفی حساب نمی‌شود |

- در جزئیات هدف: اگر عادت به هدف دیگری هم وصل است، دکمه «جدا کردن از این هدف» است؛ اگر فقط مال همین هدف است، «بایگانی عادت». هر دو «بازگردانی» دارند.
- روزهای هفته (`daysOfWeek`): اگر خالی باشد یعنی هر روز.

## ۶) پیوند (`GoalHabitLink` و `GoalPillarLink`)

```mermaid
stateDiagram-v2
  state "فعال" as On
  state "جداشده (unlinkedAt)" as Off
  state "غیرفعال به‌خاطر پایان هدف" as GoalDone
  [*] --> On: پیوند (countFrom = امروز؛ یا شروع هدف اگر هم‌زمان با ساخت هدف)
  On --> Off: «جدا کردن» (unlinkedOn = امروز، انحصاری)
  Off --> On: Undo یا پیوند دوباره در همان روز ← همان دوره ادامه می‌یابد
  Off --> On: پیوند دوباره در روز بعد ← دورهٔ قبلی در pastPeriods، دورهٔ تازه از امروز
  On --> GoalDone: هدف completed/stopped/archived شد (مشتق، چیزی نوشته نمی‌شود)
```

- **فاصله‌ها هرگز «ثبت‌نشده» شمرده نمی‌شوند**: پیوندی که دیر اضافه شده روزهای قبلش را بدهکار نمی‌کند (`linkCountFromFor`).
- پیوند پایهٔ خانه فقط **می‌خواند**: روزی که ردیف خانه دارد و پایه تیک خورده = «انجام»؛ ردیف دارد و پایه تیک نخورده = «نشد» (فقط برای روزهای گذشته)؛ ردیف ندارد = «ثبت‌نشده».

## ۷) ثبت عادت هدف (`GoalCheckin`)

```mermaid
stateDiagram-v2
  state "ثبت‌نشده (بدون ردیف)" as None
  state "انجام شد" as Done
  state "نشد" as Missed
  [*] --> None
  None --> Done: ضربه روی عادت
  Done --> None: ضربهٔ دوباره (ردیف حذف می‌شود)
  None --> Missed: منوی «⋯» ← «نشد»
  Missed --> Done: ضربه روی عادت
```

- از «نشد» مستقیم به «ثبت‌نشده» راهی نیست؛ باید اول «انجام» و بعد برداشت.
- صدا و لرزش فقط هنگام «انجام».

## ۸) مرور (`Review`)

| scope | تصمیم‌ها (`decision`) | اثر | جزئیات |
|---|---|---|---|
| `weekly` | `continue`، `adjust`، `stop` (فقط پس از تأیید پایان زودهنگام) | کارت آن هفته می‌رود؛ `adjust` تنظیمات فصل را باز می‌کند. «بعداً» ذخیره نمی‌شود و ۲۴ ساعت پنهان می‌کند | ۰۶ §۵ |
| `monthly` | `continue`، `adjust` («بستن فصل» به‌جایش `cycle_end` ثبت می‌کند) | کارت آن ماه می‌رود؛ `adjust` تنظیمات فصل را باز می‌کند | ۰۶ §۷ |
| `goal_end` | `complete`، `continue`، `adjust`، `stop` | وضعیت هدف عوض می‌شود (۰۵ §۸). «بعداً» ذخیره نمی‌شود | ۰۶ §۶ |
| `cycle_end` | `continue`، `adjust`، `stop` («فعلاً نه») | فصل تکمیل‌شده می‌شود | ۰۶ §۷.۱، ۰۴ §۶ |

`later` و `reset` در فهرست مجاز سرور هستند ولی UI فعلی آن‌ها را نمی‌نویسد.

## ۹) حساب و نشست

```mermaid
stateDiagram-v2
  state "مهمان (بدون حساب)" as Guest
  state "واردشده" as Signed
  state "ادمین در نقش کاربر (impersonation)" as Imp
  state "نشست منقضی" as Expired
  [*] --> Guest
  Guest --> Signed: ورود یا ثبت‌نام با کد
  Signed --> Guest: خروج (bushido_explicit_logout در sessionStorage)
  Signed --> Expired: پاسخ 401 از سرور
  Expired --> Signed: ورود دوباره؛ صف آفلاین همان حساب تکرار می‌شود
  Signed --> Imp: ادمین «ورود به‌جای کاربر»
  Imp --> Signed: خروج از نقش
```

- **دادهٔ محلی برای هر حساب جداست** (کلیدهای localStorage با شناسهٔ مالک)؛ مهمان پارتیشن خودش را دارد. خروج صریح پارتیشن همان حساب را پاک می‌کند؛ انقضای نشست آن را برای بازیابی نگه می‌دارد.
- مهمان فقط نمونه و صفحهٔ وعده دارد؛ «شروع فصل» و «افزودن هدف» اول ورود را باز می‌کنند (۰۷ §۲).
- نقش ذخیره‌شده: `FREE` یا `ADMIN` (دسترسی ادمین با `isAdmin`). گذرنامهٔ فصل نقش نیست؛ فیلدهای `pass*` و `freeSeasonEndsOn` روی حساب‌اند (۰۷ §۵، [`offer.md`](../offer.md)).
