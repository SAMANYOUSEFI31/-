# آنالیتیکس، قرارداد رویدادها و KPIهای حلقهٔ انضباط (Analytics & KPI SSOT)

> **آخرین هم‌ترازی با کد:** ۱ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۲ (N6: یادآور تقویم؛ الف۳ دفتر ۵۹؛ ممیزی Gemini: `offline_live_ticks_excluded`؛ سنجه‌های گذرنامهٔ فصل و Tripwire گیت، ADR-040؛ ردیف فقط‌مأموریت لغزش نیست، `server/db/analyticsKpis.ts`؛ تأییدشده مستقیم از `src/shared/analytics/buffer.ts`، `src/shared/analytics/emitter.ts`، `shared/config/analyticsConfig.ts`، `server/routes/events.routes.ts`، `server/db/analyticsKpis.ts`، `server/db/users.ts` و `server/db/subscriptions.ts`)
>
> **منبع حقیقت برای:** متریک ستارهٔ قطبی (North Star)، جدول Tripwire، قرارداد و کلاینت `ProductEvent` و ۱۲ KPI حلقهٔ انضباط در پنل ادمین.
>
> **آنچه در این سند نیست:** قاعدهٔ وضعیت روز کاربر (`domain-rules.md`) و موجودی حقوقی حذف داده (`data-retention.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **ممنوعیت مطلق متن آزاد در رویدادها (**`PII-Free`**):** مقادیر `props` در `ProductEvent` توسط `sanitizeProps` فیلتر می‌شوند و صرفاً شیء تخت از `boolean`، `number` (متناهی) یا رشتهٔ کوتاه (حداکثر ۶۴ کاراکتر) هستند؛ یادداشت‌های کاربر و داده‌های هویتی هرگز ارسال نمی‌شوند.
2. **اول جدول، بعد رویداد (**`Derive-Before-Log`**):** هر متریکی که از جداول اصلی (`DailyLog`، `Goal`، `GoalCheckin`، `Review`) قابل محاسبه است، به‌صورت رویداد ثبت نمی‌شود.
3. **احترام به حریم کاربر و مهمان:** برای کاربران مهمان هیچ رویدادی ارسال نمی‌شود. با فعال شدن `analyticsOptOut` بافر محلی بلافاصله پاک می‌شود و سرور نیز با وضعیت `204` رویداد را ذخیره نمی‌کند. نگاشت کاربر در `server/db/users.ts` و `server/db/subscriptions.ts` هر دو `analyticsOptOut` را نگه می‌دارند تا پاسخ پرداخت یا مسیر اشتراک این ترجیح را حذف نکند.
4. **جدایی کامل از صف آفلاین و عدم پرتاب خطا:** کلاینت آنالیتیکس (`emitter.ts` و `buffer.ts`) هرگز وارد صف جهش‌های آفلاین (`offlineQueue`) نمی‌شود و هیچ خطایی به UI پرتاب نمی‌کند (`never throws`).
5. **منطقهٔ زمانی ثابت و نمایش حجم نمونه (**`n`**):** تمام دسته‌بندی‌های ساعتی KPI بر مبنای `Asia/Tehran` محاسبه می‌شوند و همهٔ اعداد KPI همراه با حجم نمونه (`n`) گزارش می‌گردند.

## ۲. وضعیت فعلی (Current State)

### ستارهٔ قطبی (North Star) و ضد‌متریک

- **ظرفیت اجرای پایدار:** در پنجرهٔ غلتان ۲۸ روزه، سهم کاربرانی که پس از حداقل یک لغزش از روز استاندارد، دوباره به روز استاندارد برمی‌گردند و حداقل ۳ روز ثبت در همان پنجره دارند.
- **ضد‌متریک:** تیک زیاد بدون مواجههٔ صادق با روز ناقص، یا مسدود کردن هستهٔ محصول پشت paywall.

### معماری خط لولهٔ رویدادها و KPIها

```mermaid
flowchart LR
    APP["Client App (Signed-In & !analyticsOptOut)"]
    BUF["buffer.ts (localStorage + RAM mirror, max 500, drop-oldest)"]
    EMIT["emitter.ts (interval + visibilitychange:hidden + pagehide)"]
    API["POST /api/events/batch (max 50/batch, 30 req/min)"]
    PE[("ProductEvent Table")]
    CORE[("Core Tables: User, DailyLog, Goal, GoalHabit, GoalCheckin, Review")]
    KPI["computeDisciplineKpis (Asia/Tehran)"]
    ADMIN["GET /api/admin/discipline-kpis?range=7d|30d|90d|1y|all"]

    APP --> BUF --> EMIT --> API --> PE
    PE --> KPI
    CORE --> KPI
    KPI --> ADMIN

```

### جزئیات کلاینت آنالیتیکس (`buffer.ts` و `emitter.ts`)

- **کلیدهای** `localStorage`**:** `bushido_analytics_event_buffer_v1` (بافر)، `bushido_analytics_last_opened_at_v1` (آخرین باز شدن برای `app_opened`) و `bushido_analytics_session_id_v1` (شناسهٔ نشست). برای حالت Private مرورگر یا تست، آینهٔ حافظه (`memoryBuffer`) نگه داشته می‌شود.
- **رفتار ارسال (**`flushAnalytics`**):** با قفل `flushInFlight` دسته‌ها را یکی‌یکی ارسال می‌کند؛ در صورت شکست شبکه/سرور دستهٔ ناموفق را دوباره به ابتدای بافر برمی‌گرداند و پاسخ `204` (opt-out) را به‌عنوان موفقیت تخلیهٔ بافر تلقی می‌کند.
- **الگوی نام:** `snake_case` انگلیسی (`^[a-z]+(_[a-z0-9]+)+$`) با پیشوندهای مجاز `app_` · `review_` · `unlogged_` · `return_` · `goal_` · `bank_` · `season_`. هر نام رویدادی که کلاینت می‌فرستد باید از همین قاعده بگذرد، وگرنه سرور کل دسته را رد می‌کند (گارد `tests/contracts/product-event-names.test.ts`).
- **مجموعهٔ حداقلی رویدادهای فعال:** `app_opened`، `review_shown`، `unlogged_prompt_shown`، `unlogged_resolved`، `return_next_move_shown`، `return_next_move_accepted`، `return_next_move_dismissed`، `return_next_move_custom`، `goal_create_started`، `goal_create_abandoned`، `bank_opened` و `season_story_saved` (`props.via`: `download` یا `share`؛ ذخیرهٔ کارت استوری فصل، بی هیچ دادهٔ کارت) و `app_calendar_reminder_opened` (`props.target`: `ics` یا `google`؛ زدن دکمهٔ یادآور تقویم، بی ساعت انتخابی؛ اضافه شدن رویداد به تقویم را نشان نمی‌دهد).

### ۱۲ KPI حلقهٔ انضباط در تب Analytics ادمین (`server/db/analyticsKpis.ts`)

| نام KPI                                | واحد / خروجی                       | منبع محاسبه                                | تصمیمی که اطلاع می‌دهد                 |
| -------------------------------------- | ---------------------------------- | ------------------------------------------ | -------------------------------------- |
| `time_to_first_tick`                   | میانه (ساعت)                       | `User` + `DailyLog`/`GoalCheckin`          | اصطکاک آنبوردینگ و فعال‌سازی واقعی     |
| `ticks_in_first_7_days`                | میانه (تعداد)                      | همان                                       | آیا هفتهٔ اول عادت می‌سازد؟            |
| `return_48h_after_miss`                | نرخ (`0..1`)                       | روز `D` با لاگ ۰پایه که روز را گزارش کرده (یادداشت یا کالبدشکافی؛ ردیف بی‌واقعیت `isFactlessLog` ثبت‌نشده است) / `missed` ← هر تیک با `date` = `D+1` یا `D+2` (قاعده در §۲.۱) | کارایی مسیر بازگشت پس از لغزش          |
| `review_decided_vs_shown`              | نرخ به تفکیک `weekly` / `goal_end` | `Review` تقسیم بر `review_shown`           | ساده‌سازی یا نگه داشتن کارت‌های مرور   |
| `goals_per_active_user`                | میانگین                            | `Goal` (غیربایگانی)                        | آیا قابلیت اهداف ارزش دارد؟            |
| `habits_per_goal`                      | میانه                              | پیوند زنده به عادت غیربایگانی، حتی اگر عادت پیش از پنجره ساخته شده باشد | آیا عادت‌های هدف خالی یا سنگین‌اند؟    |
| `bank_vs_custom_ratio`                 | سهم بانک (`bankShare`)             | `GoalHabit.bankItemId`                     | کشف‌پذیری و کارایی بانک عادت           |
| `goal_with_parent_rate`                | نرخ                                | `Goal.parentId`                            | آیا سلسله‌مراتب اهداف استفاده می‌شود؟  |
| `unlogged_resolution_mix`              | شمارش (`edited`/`absent`/`later`)  | رویداد `unlogged_resolved`                 | ضرورت جریان بازیابی روز ثبت‌نشده       |
| `goal_habit_vs_home_habit_tick_counts` | شمارش دوگانه                       | `GoalCheckin` در برابر `DailyLog`          | رقابت یا هم‌افزایی اهداف با خانه       |
| `dimension_distribution`               | فراوانی بُعدها                     | `Goal`/`GoalHabit.dimension`               | اولویت محتوای بانک و کپی               |
| `ticks_by_hour_bucket`                 | ۲۴ سطل ساعتی (`Asia/Tehran`)       | ساعت نخستین نوشتن ردیف، فقط ثبت‌های زنده (§۲.۱) | درستی پیش‌فرض `nightOwlCutoffHour = 4` |

### ۲.۱. قاعدهٔ دقیق زمان در دو KPI حساس به ثبت تأخیری (از ۲۰۲۶-۱۲-۱۵)

کاربر می‌تواند روزهای گذشته را دیرتر ثبت کند (ثبت تأخیری: `date` گذشته، `createdAt` امروز). پیش از این تاریخ هر دو KPI زیر با `createdAt` حساب می‌شدند و ثبت تأخیری آن‌ها را مخدوش می‌کرد:

- **`ticks_by_hour_bucket`:** یک ردیف (`DailyLog` با ≥۱ پایه یا `GoalCheckin` با `done`) فقط وقتی در سطل ساعت نخستین نوشتنش شمرده می‌شود که **روز منطقیِ آن نوشتن** برابر `date` خود ردیف باشد: ساعت و تاریخ در `Asia/Tehran`، و پیش از ساعت ۳ (`KPI_DEFAULT_CUTOFF_HOUR` = `DEFAULT_NIGHT_OWL_CUTOFF_HOUR`، همان پیش‌فرض `nightOwlCutoffHour`) هنوز روز قبل حساب می‌شود (`logicalDateOfWrite` و `isLiveWrite`). پس تیک ساعت ۱:۳۰ بامداد برای «دیروز» در سطل ۱ می‌آید (همان چیزی که این KPI می‌خواهد ببیند)، ولی ثبت ساعت ۱۰ صبح برای هفتهٔ پیش نمی‌آید. ردیف‌های تأخیری حذف بی‌صدا نمی‌شوند: جمعشان در فیلد تازهٔ `backfilled_ticks_excluded` (`home`، `goal`، `n`) برمی‌گردد.
- **تیک به‌موقعِ آفلاین (از ۲۰۲۶-۱۲-۲۱، ممیزی Gemini بند ۶):** وقتی ردیف `loggedOnDay` دارد (روز منطقی دستگاه در نخستین نوشتن، از `clientLogicalToday`)، «به‌موقع بودن» با همان سنجیده می‌شود نه با `createdAt` (`isLiveWrite`). تیکی که روی دستگاه همان روز زده شده ولی روز بعد به سرور رسیده، تأخیری نیست؛ ولی ساعت سرورش ساعت همگام‌سازی است نه ساعت تیک، پس در سطل ساعتی نمی‌آید و در فیلد `offline_live_ticks_excluded` (`home`، `goal`، `n`) شمرده می‌شود (`hourBucketKind`). ردیف‌های پیش از این مهاجرت `loggedOnDay` ندارند و همان قاعدهٔ `createdAt` را دارند.
  - محدودیت ساختاری (راستی‌آزمایی‌نشده با دادهٔ واقعی): زمان هر تیک جدا ذخیره نمی‌شود؛ سطل، ساعت **نخستین نوشتن ردیف** است و تیک‌های بعدی همان روز هم در همان سطل می‌آیند.
- **`return_48h_after_miss`:** «لغزش» = روز `D` با لاگ ۰پایه یا `GoalCheckin` با `missed`. ردیفی که فقط انتخاب «مأموریت امروز» دارد (بی‌پایه، بی‌یادداشت، بی‌کالبدشکافی) لغزش نیست، چون در L1 «ثبت‌نشده» است (`isIntentOnlyLog`، [ADR-038](../decisions/038-four-pillars-daily-mission-day-window.md) §۲، م۳)؛ «بازگشت» = هر تیک (پایهٔ خانه یا `done` عادت هدف) با `date` برابر `D+1` یا `D+2`. مبنا `date` خود ردیف‌هاست، نه `createdAt`؛ پس ثبت یک‌بارهٔ یک هفتهٔ گذشته «بازگشت» شمرده نمی‌شود. فقط لغزش‌های **بالغ** در `n` می‌آیند (`D+2` پیش از امروزِ تهران)، تا لغزش دیروز که هنوز فرصت بازگشت دارد نرخ را پایین نکشد. فیلتر پنجره همچنان با `createdAt` ردیف لغزش است.
  - روز ثبت‌نشده (بدون هیچ ردیف) لغزش شمرده نمی‌شود؛ این KPI فقط لغزش ثبت‌شده را می‌سنجد.

### شاخص‌های کلان پنل ادمین (محاسبهٔ سمت کلاینت در `AdminView.tsx`)

این شاخص‌ها جدا از ۱۲ KPI بالا، روی فهرست کاربران و تراکنش‌ها در مرورگر ادمین حساب می‌شوند. پنجره (`7d`/`30d`/`90d`/`1y`/`all`) غلتان است: $\text{now} - t \le \text{days}$.

- **ثبت‌نام‌ها:** کاربرانی که `createdAt` در پنجره است. **دارندگان گذرنامه:** همان کاربران که گذرنامهٔ قابل‌استفاده دارند (`holdsPass` در `src/features/admin/adminPass.ts`، فعال یا در مکث). **نرخ تبدیل:** $\text{دارنده}/\text{ثبت‌نام} \times 100$ با یک رقم اعشار (۰ اگر ثبت‌نامی نیست).
- **درآمد:** جمع `amount` تراکنش‌های `SUCCESS` در پنجره. **AOV:** درآمد تقسیم بر تعداد آن تراکنش‌ها (اگر صفر بود، بر تعداد دارندگان گذرنامه؛ وگرنه ۰).
- **کاربر فعال:** `logsCount > 0`. **کوهورت‌ها** بر اساس عمر حساب: ≤ ۷ روز، ۷ تا ۳۰، بیش از ۳۰؛ نرخ فعالیت هر کوهورت = درصد گرد شدهٔ کاربران فعال آن.
- **شاخص چسبندگی:** درصد کاربرانی که `logsCount ≥ 3` دارند.
- **نمای کلی سرور** (`adminGetOverviewStats`): `passHolders` با همان قاعدهٔ `effectivePassEndMs > now` در Prisma و حافظه شمرده می‌شود (One Base).
- **تب اشتراک‌ها:** نرخ موفقیت درگاه = موفق / کل تراکنش‌ها (۱۰۰ اگر تراکنشی نیست).

### گذرنامهٔ فصل: سنجه‌های تبدیل و قاعدهٔ بازنگری قیمت (طرح، هنوز ساخته نشده)

این سنجه‌ها از [پژوهش قیمت](../research/pricing-cycle-pass-2026-12-20.md) §ریسک‌ها آمده‌اند و طبق قاعدهٔ «اول جدول، بعد رویداد» همه از جدول‌ها حساب‌پذیرند (`User.freeSeasonEndsOn`، `Subscription` با وضعیت `SUCCESS`، `Cycle`، `DailyLog`). هیچ رویداد تازه‌ای لازم نیست. هنوز در `analyticsKpis.ts` پیاده نشده‌اند و ساختشان پس از اتصال درگاه زنده است.

| سنجه | تعریف |
|---|---|
| `pass_convert_14d` | از حساب‌هایی که ۱۴ روز کامل از پایان فصل رایگانشان (`freeSeasonEndsOn`) گذشته، درصد آن‌هایی که تا پایان همان ۱۴ روز دست‌کم یک خرید تأییدشده داشته‌اند. مخرج همهٔ شروع‌کنندگان فصل رایگان است، حتی آن‌هایی که برنگشتند. |
| `pass_renew_14d` | از گذرنامه‌هایی که پایان مؤثرشان رسیده، درصد آن‌هایی که در ۱۴ روز بعد دستی تمدید شدند. |
| `second_season_start` | درصد دارندگان گذرنامه که فصل دوم را شروع کرده‌اند. ضد‌متریک قیمت است و نباید با تغییر قیمت افت معنادار کند. |
| `return_28d` | بازگشت ۲۸روزه، با همان تعریف لغزش و بازگشت در §۲.۱. |
| `revenue_per_eligible_account` | درآمد پس از کارمزد و هزینهٔ متغیر، تقسیم بر حساب‌های واجد شرایط `pass_convert_14d`، به تفکیک دو پلن. این معیار نهایی تصمیم قیمت است. |

**قاعدهٔ بازنگری:** هر ۹۰ روز بازنگری رسمی. زودتر اگر شاخص کل مرکز آمار ۱۲٪ از مبنای آخرین قیمت (۷۹۷٫۵ ← ۸۹۳٫۲) بالاتر برود یا حاشیهٔ واقعی از ۷۰٪ پایین‌تر بیاید. این‌ها محرک بررسی‌اند، نه افزایش خودکار. با نمونهٔ کم یا نتیجهٔ نامطمئن، قیمت ثابت می‌ماند. هر تغییر حداکثر یک پلهٔ ۱۰٪ است، حداقل ۱۴ روز پیش‌تر اعلام می‌شود و روی اعتبار خریده‌شده یا مکث آن اثری ندارد. دلیل انصراف (عدم نیاز، خطای درگاه، قیمت) جدا ثبت می‌شود.

### جدول Tripwireهای موقت (تصمیم مالک #۸)

بازبینی آستانه‌ها فقط پس از اتمام یک فصل ۳۰ روزه توسط اولین کوهورت یا رسیدن به ۱۰۰ کاربر فعال (هرکدام دیرتر) انجام می‌شود:

- `core_blocked_by_paywall`: باید دقیقاً ۰ باشد (در هر انتشار؛ نقض = رفع فوری). از موج ۵ تعریفش ساختاری است: هر `402` بیرون از `POST /api/cycles` و `POST /api/goals`. همین را `tests/contracts/core-never-gated.test.ts` در CI قفل می‌کند ([ADR-040](../decisions/040-cycle-pass.md)).
- `return_48h_after_miss`: فرضیهٔ موقت ≥ ۲۵٪.
- `guide_paywall_view_rate`: فرضیهٔ موقت ≥ ۱۰٪.
- `pass_convert_14d` (جایگزین `bootcamp_convert_rate`): بدون آستانه تا دادهٔ واقعی برسد. تعریف در §گذرنامهٔ فصل پایین.
- سایر KPIها بدون آستانهٔ مطلق و بر اساس مقایسهٔ کوهورت/فلگ ارزیابی می‌شوند.

## ۳. نقشه کد (Code Map)

| بخش                                | مسیر کد                                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------- |
| تنظیمات و بافر/ارسال‌کنندهٔ کلاینت | `shared/config/analyticsConfig.ts` · `src/shared/analytics/{buffer,emitter,types}.ts` |
| مسیر دریافت دسته‌ای رویدادها       | `server/routes/events.routes.ts` · `server/db/events.ts`                           |
| نگاشت کاربر و حفظ `analyticsOptOut` | `server/db/users.ts` · `server/db/subscriptions.ts`                                |
| موتور محاسبهٔ ۱۲ KPI و مسیر ادمین  | `server/db/analyticsKpis.ts` · `server/routes/admin.routes.ts`                     |
| نمای کلی ادمین (امروز تهران و جمع درآمد) | `server/db/subscriptions.ts` (`adminGetOverviewStats`)                         |
| پنل نمایش KPI در ادمین             | `src/features/admin/components/AdminDisciplineKpisPanel.tsx`                       |

## ۴. موارد باز و فرض‌ها (Open Questions & Assumptions)

- **تفسیر زمانی KPIها (**`createdAt` **در برابر** `date`**):** فیلتر پنجرهٔ همهٔ KPIها هنوز با `createdAt` است. `return_48h_after_miss` و `ticks_by_hour_bucket` از ۲۰۲۶-۱۲-۱۵ قاعدهٔ §۲.۱ را دارند؛ `time_to_first_tick` و `ticks_in_first_7_days` عمداً با `createdAt` می‌مانند چون فعال‌سازی (زمان واقعی استفاده از اپ) را می‌سنجند، نه روز تقویمی.
- **بازبینی حقوقی حریم خصوصی:** ثبت `ProductEvent` (با وجود بی‌متن بودن و وجود کلید `analyticsOptOut`) پیش از انتشار عمومی نیازمند درج در متن حریم خصوصی توسط انسان است.