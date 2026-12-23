# مدل داده و قوانین پایگاه داده (Data Model SSOT)

> **آخرین هم‌ترازی با کد:** ۲ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۳ (مهاجرت `20261226_season_months`، [ADR-047](../decisions/047-pass-opens-season-months.md)؛ [ADR-043](../decisions/043-postgres-aggregates-and-scale.md)؛ [ADR-044](../decisions/044-server-decides-gate-and-limits.md)؛ اصلاح‌های کلاینت `mode-one`، دفتر ۶۳؛ [ADR-042](../decisions/042-return-capacity-season-end.md)؛ مهاجرت‌های `20261223_logged_on_day`، `20261224_rate_limit_bucket` و `20261225_return_move`؛ موج ۱ PRD مستقل، [ADR-038](../decisions/038-four-pillars-daily-mission-day-window.md): حذف `hardTask`، `specialMission` و `customHabit*`، افزودن `DailyLog.focusGoalHabitId`، کات‌آف پیش‌فرض ۳ با بازهٔ ۰..۴؛ موج ۵: حذف `GoalHabit.goalId`؛ L1 مشتق است و در اسکیما enum سه‌مقداری نیست؛ تأییدشده مستقیم از `prisma/schema.prisma`، پوشهٔ `prisma/migrations/`، `server/utils/validation.ts`، `shared/utils/clientCycleId.ts` و قفل مدنی `DailyLog.date`)
>
> **منبع حقیقت برای:** ساختار ۱۴ مدل و ۴ Enum پایگاه داده، روابط حذف (`Cascade` / `SetNull`)، کلیدهای یکتا، ایندکس‌ها و فهرست کامل مایگریشن‌ها.
>
> **آنچه در این سند نیست:** دستورات بکاپ/بازیابی و پرفلایت (`database-ops.md`)، قرارداد حقوقی حذف حساب (`data-retention.md`) و فرمول‌های موتور (`domain-rules.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **قفل نسخهٔ Prisma (**`ADR-001`**):** نسخهٔ `prisma` و `@prisma/client` روی `6.4.0` قفل است (ارتقا به نسخهٔ ۷ فقط در PR مستقل؛ نادیده‌گرفتن در `.github/dependabot.yml`).
2. **ممنوعیت مطلق تغییر خودکار Schema در بیلد:** در فرآیند `build` و CI فقط `prisma generate` اجرا می‌شود؛ اجرای `prisma db push --accept-data-loss` اکیداً ممنوع است.
3. **مالکیت داده‌ای سخت‌گیرانه:** جداول تمرین به `userId` متصل‌اند و `onDelete: Cascade` به `User` دارند. `Subscription.userId` پس از حذف حساب nullable است و `onDelete: SetNull` دارد تا سابقهٔ مالی ناشناس بماند. `User.datasetGeneration` با بازنشانی زیاد می‌شود.
4. **کنترل هم‌زمانی خوش‌بینانه (**`revision`**):** تمام موجودیت‌های همگام‌سازی‌شده (`Cycle`، `DailyLog`، `BootcampProgress`، `Review`، `Goal`، `GoalHabit`، `GoalCheckin`، `GoalHabitLink`، `GoalPillarLink`) ستون `revision` (پیش‌فرض ۱) دارند.
5. **فرمت تاریخ‌ها:** تمام تاریخ‌های تقویمی دامنه به‌صورت رشتهٔ `YYYY-MM-DD` میلادی ذخیره می‌شوند و فقط در لایهٔ نمایش به جلالی تبدیل می‌شوند. لایهٔ Zod (`dateStringSchema`) روز نامعتبر تقویم مثل `2026-02-31` را رد می‌کند. `DailyLog.date` تاریخ مدنی قفل‌شده است، نه timestamp که با منطقهٔ تازه دوباره خوانده شود. پنج ستون حسابرسی زمان اضافه نشد؛ `createdAt`/`updatedAt` برای زمان سرور کافی است و `date` حقیقت روز می‌ماند.
6. **حقیقت L1 روز خانه ذخیرهٔ بسته نیست:** `DayStatus` فقط `STANDARD` | `INCOMPLETE` می‌ماند. `completed` / `missed` / `unlogged` از وجود ردیف و قاعدهٔ تکمیل زنده مشتق می‌شوند. نبود ردیف = ثبت‌نشده. ستون مکث یا کف در موج ۳ اضافه نشد تا افزودن بعدی مهاجرت مخرب نخواهد.

## ۲. وضعیت فعلی (Current State)

### نمودار روابط موجودیت‌ها (ER Diagram)

```mermaid
erDiagram
    User ||--o{ Cycle : owns
    User ||--o{ DailyLog : owns
    Cycle ||--o{ DailyLog : contains
    User ||--o{ OtpCode : owns
    User |o--o{ Subscription : owns
    User ||--o{ BootcampProgress : owns
    User ||--o{ ProductEvent : emits
    User ||--o{ Review : writes
    User ||--o{ Goal : owns
    Goal ||--o{ Goal : parent_of
    User ||--o{ GoalHabit : owns
    Goal ||--o{ GoalHabitLink : links
    GoalHabit ||--o{ GoalHabitLink : linked_in
    Goal ||--o{ GoalPillarLink : reads_pillar
    GoalHabit ||--o{ GoalCheckin : tracked_by

    User {
        string id PK
        string email UK
        string phoneNumber UK
        UserRole role
        boolean isAdmin
        string passPlanId
        int passMonthsLeft
        datetime passExpiresAt
        datetime passPausedAt
        datetime passLastPauseAt
        string freeSeasonEndsOn
        int tokenVersion
        int nightOwlCutoffHour
        boolean analyticsOptOut
        int datasetGeneration
    }

    Cycle {
        string id PK
        string userId FK
        string startDate
        string endDate
        int lengthDays
        int passMonths
        string targetTheme
        int inheritedStreak
        string plannedEndDate
        datetime endedEarlyAt
        boolean isArchived
        int revision
    }

    DailyLog {
        string id PK
        string userId FK
        string cycleId FK
        string date
        DayStatus status
        boolean wakeUp
        boolean workout
        boolean study
        boolean journal
        string focusGoalHabitId
        string returnMove
        boolean returnMoveDone
        int revision
        string lastClientOperationId
        string loggedOnDay
    }

    Goal {
        string id PK
        string userId FK
        string parentId FK
        string title
        string startDate
        string endDate
        string status
        int revision
    }

    GoalHabit {
        string id PK
        string userId FK
        string title
        int[] daysOfWeek
        datetime archivedAt
        json archivedPeriods "[{from, untilExclusive|null}]"
        int revision
    }

    GoalHabitLink {
        string id PK
        string userId FK
        string goalId FK
        string goalHabitId FK
        string countFrom
        datetime unlinkedAt
        string unlinkedOn
        json pastPeriods
        int revision
    }

    GoalPillarLink {
        string id PK
        string userId FK
        string goalId FK
        string pillarKey
        string countFrom
        datetime unlinkedAt
        json pastPeriods
        int revision
    }

    GoalCheckin {
        string id PK
        string userId FK
        string goalHabitId FK
        string date
        string state
        int revision
        string loggedOnDay
    }

    Review {
        string id PK
        string userId FK
        string scope
        string cycleId
        string goalId
        string decision
        int revision
    }

```

### جدول خلاصهٔ ۱۴ مدل و قیدهای یکتا

| مدل                | کلید یکتا (`@@unique`)               | رفتار حذف (`onDelete`)                | نکات کلیدی                                                                    |
| ------------------ | ------------------------------------ | ------------------------------------- | ----------------------------------------------------------------------------- |
| `User`             | `email`، `phoneNumber`               | ریشهٔ آبشاری                          | دارای `tokenVersion`، `analyticsOptOut`، `datasetGeneration` (پیش‌فرض ۱) و `nightOwlCutoffHour` (پیش‌فرض ۳، بازهٔ ۰..۴ در Zod) |
| `Cycle`            | —                                    | `User → Cascade`                      | دارای `lengthDays` (۹۰؛ فصل‌های پیش از موج F2 شاید ۳۰)، `endDate` = آخرین روز باز، `passMonths` = ماه‌هایی که از گذرنامه آمده، `plannedEndDate` و `endedEarlyAt`. شناسهٔ ساخت کلاینت `cycle-` به‌اضافهٔ UUID است، نه فقط `Date.now()` |
| `DailyLog`         | `(cycleId, date)` و `(userId, date)` | `User` و `Cycle → Cascade`            | `date` رشتهٔ مدنی قفل‌شدهٔ `YYYY-MM-DD` است؛ هر تاریخ فقط مال یک فصل؛ چهار پایهٔ بولی؛ `focusGoalHabitId` (`TEXT` اختیاری، بی‌FK) = انتخاب «مأموریت امروز» بین چند عادت سررسید، که موتور با سررسید همان روز می‌سنجد؛ `DayStatus` فقط `STANDARD` | `INCOMPLETE`؛ `loggedOnDay` (`TEXT` اختیاری) = روز منطقی دستگاه در نخستین نوشتن (`clientLogicalToday`)، فقط برای KPI |
| `OtpCode`          | —                                    | `User → Cascade` (اختیاری)            | چالش ۵ رقمی با سقف ۵ تلاش و `purpose`                                         |
| `Subscription`     | `authority`                          | `User → SetNull`                      | `userId` پس از حذف حساب nullable؛ `anonymizedAt`؛ وضعیت `PENDING` | `SUCCESS` | `FAILED` |
| `BootcampProgress` | `(userId, programId, dayIndex)`      | `User → Cascade`                      | پیشرفت درس‌های راهنمای ماهانه با `revision` و idempotency                     |
| `ProductEvent`     | —                                    | `User → Cascade` (اختیاری)            | رویدادهای بدون متن آزاد؛ ایندکس روی `(name, serverTs)` و `(userId, serverTs)` |
| `Review`           | —                                    | `User → Cascade`                      | `scope` (`weekly`|`monthly`|`goal_end`|`cycle_end`)؛ بدون FK مستقیم به `Cycle`/`Goal`   |
| `Goal`             | —                                    | `User → Cascade`، `parent → SetNull`  | حذف سخت از API ممنوع (فقط `status='archived'`)                                |
| `GoalHabit`        | —                                    | `User → Cascade`                      | عادت مستقل است و ستون هدف ندارد؛ هدف فقط از راه `GoalHabitLink` به عادت می‌رسد (ستون قدیمی `goalId` در مهاجرت `20261220_wave5_drop_goalhabit_goalid` حذف شد؛ پیش از حذف، هر جفت بی‌پیوند همان‌طور که M2 می‌ساخت پیوند گرفت). `archivedAt` = وضعیت فعلی؛ `archivedPeriods` (JSON، پیش‌فرض `[]`) = تاریخچهٔ بایگانی: روزهای پیش از بایگانی در شمارش اهداف می‌مانند (مهاجرت `20261215_habit_archive_periods`) |
| `GoalHabitLink`    | `(goalId, goalHabitId)`              | `User`، `Goal`، `GoalHabit → Cascade` | پیوند چند-به-چند با `pastPeriods` JSON؛ جدا کردن = تغییر وضعیت، نه حذف ردیف   |
| `GoalPillarLink`   | `(goalId, pillarKey)`                | `User`، `Goal → Cascade`              | پیوند فقط‌خواندنی به ۴ پایهٔ خانه (`wakeUp`، `workout`، `study`، `journal`)؛ پیوندهای `hardTask` در مهاجرت موج ۱ PRD پاک شدند |
| `GoalCheckin`      | `(goalHabitId, date)`                | `User`، `GoalHabit → Cascade`         | `state` = `done` | `missed`؛ نبود ردیف = ثبت‌نشده؛ `loggedOnDay` مثل `DailyLog` |
| `RateLimitBucket`  | کلید اصلی `key`                      | ندارد (بی‌ارتباط با `User`)            | شمارندهٔ موقت سقف ورود و پیامک؛ `key` یک HMAC است و شماره یا IP نگه نمی‌دارد؛ پس از `resetAt` پاک می‌شود |

### Enumهای فعال در اسکیما

- `UserRole`**:** `FREE` | `ADMIN` (`VIP` و نوع `UserTier` در مهاجرت `20261222_wave5_cycle_pass` حذف شدند)
- `DayStatus`**:** `STANDARD` | `INCOMPLETE` *(مقادیر قدیمی* `FROZEN` *و* `BURNED` *حذف شده‌اند؛ ثبت‌نشده مقدار ذخیره‌شده نیست)*
- `SubscriptionStatus`**:** `PENDING` | `SUCCESS` | `FAILED`

### زنجیرهٔ ۲۳ مایگریشن موجود (`prisma/migrations/`)

1. `20260901_initial_baseline`
2. `20260903_phase2b_otp_persistence`
3. `20260905_phase4_concurrency_tokens`
4. `20260905_phase4b_durable_idempotency`
5. `20260906_bootcamp_entitlement_and_progress`
6. `20260907_cycle_custom_habit`
7. `20261210_s1_product_events_analytics_opt_out`
8. `20261210_s2_cycle_length_meaning_review`
9. `20261210_s3_goals_habits_checkins`
10. `20261210_w1_habit_implementation_intention`
11. `20261210_x_legacy_cleanup_terminology`
12. `20261211_m2_habit_goal_links`
13. `20261211_z_m3_cycle_early_end`
14. `20261215_habit_archive_periods`
15. `20261220_wave2_generation_deletion`
16. `20261220_wave5_drop_goalhabit_goalid`
17. `20261220_wave5_free_tier_default`
18. `20261221_prd_wave1_four_pillars_focus` — حذف `DailyLog.hardTask`، `DailyLog.specialMission` و `Cycle.customHabit{BankId,Title,Subtitle}`؛ افزودن `DailyLog.focusGoalHabitId`؛ حذف پیوندهای `GoalPillarLink` به `hardTask`؛ پیش‌فرض `User.nightOwlCutoffHour` = ۳ و برگرداندن مقدار بیرون ۰..۴ به ۳ (پیشوند `20261221` فقط برای ترتیب پس از مهاجرت‌های `20261220_wave5_*` است)
19. `20261222_wave5_cycle_pass` — گذرنامهٔ فصل ([ADR-040](../decisions/040-cycle-pass.md)): افزودن `User.passPlanId`، `passExpiresAt`، `passPausedAt`، `passLastPauseAt`، `freeSeasonEndsOn`؛ انتقال هر پایان قبلی VIP یا راهنما به `passExpiresAt`؛ حذف `tier`، `isVip`، `vipSince`، `vipExpiresAt`، `bootcampExpiresAt`، مقدار `VIP` از `UserRole` و نوع `UserTier`
20. `20261223_logged_on_day` — افزودن ستون اختیاری `loggedOnDay` به `DailyLog` و `GoalCheckin`: روز منطقی دستگاه در نخستین نوشتن، تا KPI تیک به‌موقعِ آفلاین را از ثبت تأخیری جدا کند (ممیزی Gemini بند ۶). ردیف‌های قبلی `null` می‌مانند و KPI برایشان قاعدهٔ `createdAt` را نگه می‌دارد
21. `20261224_rate_limit_bucket` — جدول تازهٔ `RateLimitBucket` برای شمارندهٔ مشترک ورود و پیامک ([ADR-044](../decisions/044-server-decides-gate-and-limits.md) §۵). افزایشی است و `five-wave` روی همان دیتابیس بدون تغییر کار می‌کند
22. `20261225_return_move` — افزودن دو ستون اختیاری `returnMove` (`TEXT`، سقف ۱۲۰ نویسه در Zod) و `returnMoveDone` (`BOOLEAN`) به `DailyLog` ([ADR-042](../decisions/042-return-capacity-season-end.md) §۱). فقط افزایشی: کد `five-wave` که این ستون‌ها را نمی‌شناسد روی همین دیتابیس می‌خواند و می‌نویسد و مقدارشان دست نمی‌خورد
23. `20261226_season_months` — گذرنامه با ماه فصل ([ADR-047](../decisions/047-pass-opens-season-months.md) §۳): `User.passMonthsLeft` و `Cycle.passMonths` (هر دو `INTEGER NOT NULL DEFAULT 0`)؛ گذرنامهٔ در جریان یا در مکث به ماه گرد به بالا تبدیل می‌شود. افزایشی است: ستون‌های مکث می‌مانند و دیگر خوانده نمی‌شوند

## ۳. نقشه کد (Code Map)

| بخش                                       | مسیر کد                                                                                                  |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| اسکیمای اصلی و مایگریشن‌ها                | `prisma/schema.prisma` · `prisma/migrations/`                                                            |
| نقطهٔ ورود دیتابیس و Fail-Closed پروداکشن | `server/db/index.ts` · `server/db/base.ts`                                                               |
| خطاهای تایپ‌شدهٔ مخزن (`RepoError`)       | `server/db/errors.ts`                                                                                    |
| ماژول‌های CRUD به تفکیک دامنه             | `server/db/{users,cycles,logs,goals,goalLinks,reviews,subscriptions,otp,events,resetData,syncCursor,adminLists,analyticsKpis,analyticsKpisSql,sqlFragments}.ts` |

## ۴. موارد باز و فرض‌ها (Open Questions & Assumptions)

- **طرح یکسان‌سازی Dual-Backend (**`Prisma` **در برابر** `memoryStore`**):** در حال حاضر هر عملیات در `server/db/*` دو بار پیاده‌سازی شده و یکسان‌سازی آن عمداً معوق است (`ADR-012`، `plans/db-dual-backend-options.md`).
- **ستون مرده و ایندکس‌های تکراری:** `Cycle.verdict` و ایندکس‌های هم‌پوشان عمداً مانده‌اند تا شاخه انتخاب شود ([`after-branch-choice.md`](../plans/after-branch-choice.md)).
- **تأثیر حذف** `Cycle` **روی** `Review`**:** چون `Review.cycleId` کلید خارجی ندارد، پاک‌سازی مرورهای یک فصل هنگام حذف فصل به‌صورت دستی درون تراکنش `deleteCycle` در `server/db/cycles.ts` انجام می‌شود.