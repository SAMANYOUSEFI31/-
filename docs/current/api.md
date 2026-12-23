# قرارداد API و روتینگ سرور (API SSOT)

> **آخرین هم‌ترازی با کد:** ۲ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۳ (دفتر ۸۶: شمارش پیامک، بازگشت پرداخت؛ موج F2: ماه‌های فصل، [ADR-047](../decisions/047-pass-opens-season-months.md)؛ موج F1: تکمیل جدا از بایگانی، [ADR-046](../decisions/046-one-season-three-months.md))؛ پیش از آن ۱ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۲ (N5: محافظ روز بسته؛ [ADR-043](../decisions/043-postgres-aggregates-and-scale.md)؛ [ADR-044](../decisions/044-server-decides-gate-and-limits.md)؛ N4: سقف یادداشت مرور؛ N6: یادآور تقویم؛ ممیزی Gemini: `loggedOnDay`؛ الف۲: «فصل»، تب‌ها، کف شروع فصل ت۶؛ پیش از آن موج ۱ PRD مستقل: `focusGoalHabitId`، پنجرهٔ ثبت با تأخیر و `clientLogicalToday`، کات‌آف ۰..۴؛ تأییدشده مستقیم از فایل‌های `server/routes/*.routes.ts`، `server.ts`، `api/index.js`، `server/middleware/security.ts`، `server/utils/validation.ts`، `server/utils/logDateWindow.ts` و `server/db/goals.ts`)
>
> **منبع حقیقت برای:** فهرست کامل مسیرهای `/api/*`، سطح دسترسی، کدهای خطای استاندارد، محدودیت نرخ (Rate Limit) و قرارداد روتینگ Vercel (`?path=`).
>
> **آنچه در این سند نیست:** منطق صف آفلاین کلاینت (`offline-sync.md`)، جداول دیتابیس (`data-model.md`) و سیاست‌های امنیتی محیط‌ها (`../../SECURITY.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **قرارداد روتینگ Vercel (**`ADR-007`**):** تمام درخواست‌های `/api/*` در Vercel به یک تابع Serverless واحد (`api/index.js`) با پارامتر `?path=$1` هدایت می‌شوند و `normalizeVercelUrl` مسیر اصلی را بازسازی می‌کند. مسیرها در Express مستقیماً روی `app` ثبت می‌شوند (نه Routerهای تودرتو).
2. **پاسخ JSON یکپارچه برای مسیرهای ناشناخته:** هر مسیر ناشناخته زیر `/api/*` همیشه JSON با وضعیت `404` و کد `NOT_FOUND` برمی‌گرداند (هرگز HTML صفحهٔ SPA برنمی‌گرداند).
3. **اعتبارسنجی سخت‌گیرانهٔ ورودی:** بدنهٔ درخواست‌ها با اسکیمای Zod (`server/utils/validation.ts`) اعتبارسنجی می‌شود و مسیرهای حساس با `.strict()` فیلدهای اضافی را رد می‌کنند؛ سقف بدنهٔ JSON برابر `256kb` است. تاریخ `YYYY-MM-DD` باید روز تقویمی واقعی باشد (`2026-02-31` رد می‌شود). `PUT /api/admin/users/:id` و `POST /api/auth/send-otp` هم اسکیمای بسته دارند.
4. **کنترل هم‌زمانی با** `expectedRevision`**:** ویرایش و حذف موجودیت‌های همگام‌سازی‌شده بدون `expectedRevision` با `428 PRECONDITION_REQUIRED` و در صورت عدم تطابق نسخه با `409 CONFLICT` رد می‌شود. نوشتن هدف، عادت هدف و چک‌این (`updateGoal`، `updateGoalHabit`، `upsertGoalCheckin`، `deleteGoalCheckin`) شرط `id + userId + revision` را در همان به‌روزرسانی/حذف اعمال می‌کند؛ دو نویسندهٔ هم‌زمان با یک `expectedRevision` یکی موفق می‌شود و دیگری `409` می‌گیرد.
5. **شناسهٔ ردیابی سرورمحور:** هر پاسخ سرور دارای هدر `X-Request-ID` با مقدار UUID یکتا است.

## ۲. وضعیت فعلی (Current State)

### فصل حیات درخواست در Vercel و Express

```mermaid
flowchart TD
    REQ["Client Request: GET /api/health"]
    EDGE["Vercel Edge (vercel.json): /api/(.*) -> /api?path=$1"]
    WRAP["Serverless Wrapper (api/index.js): normalizeVercelUrl(req)"]
    EXP["Express App (server.ts): RequestID -> SecurityHeaders -> RateLimit"]
    ROUTE["Domain Route Handler (server/routes/*.routes.ts)"]
    RES["JSON Response + X-Request-ID"]

    REQ --> EDGE --> WRAP --> EXP --> ROUTE --> RES

```

### محدودیت‌های نرخ (Rate Limiting)

| لایه                | مسیر پوشش                           | سقف مجاز                                          | دامنه                                   |
| ------------------- | ----------------------------------- | ------------------------------------------------- | --------------------------------------- |
| **عمومی API**       | `/api/*`                            | ۶۰۰ درخواست در دقیقه                              | بر اساس IP (`apiRateLimiter`)           |
| **تلاش اعتبارنامه** | `POST /api/auth/*` (به‌جز `logout`) و دو مسیر حذف حساب | ۴۰ در ۱۵ دقیقه (IP) + ۱۰ در ۱۵ دقیقه (IP + شناسه) | ترکیبی (`credentialAttemptRateLimiter`)؛ شماره موبایل پیش از ساخت باکت با `normalizePhoneNumber` یکسان می‌شود |
| **پیامک**           | هر مسیری که OTP می‌فرستد            | ۱۰ در روز برای هر شماره · ۵۰۰ در روز کل (`SMS_DAILY_MAX`) | `server/sms/budget.ts` ← `429 SMS_DAILY_LIMIT` |
| **دستهٔ رویدادها**  | `POST /api/events/batch`            | ۳۰ درخواست در دقیقه                               | ترکیبی (`eventsBatchRateLimiter`)       |

سقف پیامک فقط پیام‌های رزروشده را می‌شمارد، نه درخواست‌های ردشده؛ پس بالا بردن `SMS_DAILY_MAX` وسط روز فوری اثر دارد و رسیدن به سقف کل در هر پنجره یک بار لاگ می‌شود (`sms_daily_cap_reached`).

شمارندهٔ «تلاش اعتبارنامه» و «پیامک» در جدول `RateLimitBucket` است و بین همهٔ نمونه‌های سرور مشترک؛ اگر دیتابیس پاسخ ندهد به حافظهٔ همان نمونه برمی‌گردد. دو سقف دیگر عمداً در حافظه‌اند (`server/db/rateLimit.ts`، [ADR-044](../decisions/044-server-decides-gate-and-limits.md) §۵).

### فهرست کامل مسیرهای `/api/*`

#### سلامت و آمادگی (`health.routes.ts`)

| متد   | مسیر                                                  | دسترسی | کاربرد                                             |
| ----- | ----------------------------------------------------- | ------ | -------------------------------------------------- |
| `GET` | `/api` · `/api/`                                      | عمومی  | متادیتای سرویس و وضعیت آمادگی                      |
| `GET` | `/api/health`                                         | عمومی  | پروب Liveness (`200` یا `503` در قطعی DB پروداکشن) |
| `GET` | `/api/ready` · `/api/readiness` · `/api/health/ready` | عمومی  | پروب Readiness برای گیت ترافیک                     |
| `GET` | `/api/admin/diagnostics`                              | ادمین  | رم، آپ‌تایم، قابلیت‌های امنیتی و درایور دیتابیس    |

#### احراز هویت و نمایه (`auth.routes.ts`)

| متد    | مسیر                                                    | دسترسی      | کاربرد                                                                |
| ------ | ------------------------------------------------------- | ----------- | --------------------------------------------------------------------- |
| `POST` | `/api/auth/register/request-otp` · `/register/send-otp` | عمومی       | گام ۱ ثبت‌نام: ارسال کد ۵ رقمی OTP                                    |
| `POST` | `/api/auth/register/verify-otp` · `/api/auth/register`  | عمومی       | گام ۲ ثبت‌نام: تأیید کد، ساخت کاربر رایگان و صدور توکن                |
| `POST` | `/api/auth/login`                                       | عمومی       | ورود با شماره موبایل + رمز (یا Super Admin)                           |
| `POST` | `/api/auth/forgot-password`                             | عمومی       | گام ۱ بازیابی رمز (ضد شمارش کاربر / Anti-enumeration)                 |
| `POST` | `/api/auth/reset-password`                              | عمومی       | گام ۲ بازیابی رمز + افزایش `tokenVersion`؛ OTP فقط پس از پیدا شدن کاربر و ثبت رمز مصرف می‌شود |
| `POST` | `/api/auth/send-otp`                                    | عمومی       | ارسال OTP فقط برای `PHONE_REGISTRATION` یا `PASSWORD_RESET` (Zod)     |
| `POST` | `/api/auth/verify-otp`                                  | منسوخ       | همیشه `400 DEPRECATED_ROUTE` برمی‌گرداند                              |
| `POST` | `/api/auth/quick-login`                                 | غیرپروداکشن | ورود سریع تستی (در پروداکشن `403`)؛ توکن `tokenVersion` کاربر را دارد |
| `POST` | `/api/auth/logout`                                      | نشست        | پاک‌سازی کوکی نشست؛ کلاینت در خروج صریح پارتیشن محلی همان حساب را هم پاک می‌کند |
| `GET`  | `/api/auth/me` · `/api/me`                              | کاربر       | پروفایل کاربر + `featureFlags` فعال محیط                              |
| `PUT`  | `/api/auth/profile` · `/api/user/profile`               | کاربر       | ویرایش `name`، `nightOwlCutoffHour` (عدد صحیح ۰..۴؛ بیرون بازه `400`)، `accentTheme`، `analyticsOptOut` |

#### فصل‌ها و لاگ روزانه (`cycles.routes.ts` · `logs.routes.ts`)

| متد      | مسیر                                                       | دسترسی | کاربرد                                                             |
| -------- | ---------------------------------------------------------- | ------ | ------------------------------------------------------------------ |
| `GET`    | `/api/cycles` · `/api/cycles/:id`                          | کاربر  | لیست یا جزئیات فصل‌های کاربر                                      |
| `POST`   | `/api/cycles`                                              | کاربر  | ساخت فصل (ایدمپوتنت با `clientOperationId`)؛ پس از ماه رایگان بدون ماه گذرنامه `402 PASS_REQUIRED` (§گذرنامه). `endDate` و `lengthDays` را سرور می‌نویسد و مقدار کلاینت نادیده گرفته می‌شود. `startDate` پیش از «امروز منطقی منهای ۲» یا بیش از ۳۰ روز جلوتر ← `400`؛ بی `clientLogicalToday` با آسان‌گیرترین روز سنجیده می‌شود. `inheritedStreak` کلاینت نادیده گرفته می‌شود ([ADR-044](../decisions/044-server-decides-gate-and-limits.md)) |
| `POST`   | `/api/cycles/:id/continue` | کاربر  | باز کردن ماه بعد همین فصل از گذرنامه ([ADR-047](../decisions/047-pass-opens-season-months.md) §۱). بدنه: `knownEndDate` اختیاری، پایانی که کاربر دیده؛ اگر فصل از آن جلوتر باشد چیزی کم نمی‌شود. پاسخ: `{ cycle, opened }`. بی‌ماه `402` (`months_needed`)؛ وقتی گذرنامه کمکی نمی‌کند `409 SEASON_NOT_CONTINUABLE` با `reason` یکی از `complete`، `ended_early`، `month_passed`، `blocked` |
| `PUT`    | `/api/cycles/:id`                                          | کاربر  | ویرایش فصل / پایان زودهنگام (نیازمند `expectedRevision`)؛ فیلد `verdict` پذیرفته نمی‌شود |
| `PUT`    | `/api/cycles/:id/archive` · `/restore`                     | کاربر  | بایگانی یا خروج از بایگانی؛ فقط پرچم فهرست (نیازمند `expectedRevision`)            |
| `DELETE` | `/api/cycles/:id`                                          | کاربر  | حذف دائمی فصل، لاگ‌ها و مرورهایش (نیازمند `expectedRevision`)     |
| `GET`    | `/api/logs` · `/api/logs/:id` *(+* `/api/daily-logs`*)*    | کاربر  | دریافت لاگ‌های روزانه (فیلتر اختیاری `?cycleId=`)                  |
| `POST`   | `/api/logs` · `/api/logs/upsert` *(+* `/api/daily-logs`*)* | کاربر  | ساخت یا به‌روزرسانی لاگ روزانه با `revision` و `clientOperationId`؛ بدنه: چهار پایهٔ بولی، `focusGoalHabitId` (رشتهٔ ۱..۱۲۰ یا `null`)، `returnMove` (حداکثر ۱۲۰ نویسه) و `returnMoveDone` (نبودِ فیلد = دست‌نخورده، `null` = برداشتن حرکت، متن تازه = بی‌تیک)، یادداشت و کالبدشکافی، و `clientLogicalToday` اختیاری. ردیف با `(userId, date)` پیدا می‌شود و شناسه‌اش را سرور می‌سازد (`log-<userId>-<date>`)؛ `id` ارسالی کلاینت (`log-<date>`، برای همهٔ حساب‌ها یکسان) کلید اصلی نمی‌شود |
| `PUT`    | `/api/logs/:id` *(+* `/api/daily-logs/:id`*)*              | کاربر  | ویرایش لاگ روزانه (نیازمند `expectedRevision`؛ همان فیلدهای `POST`)  |
| `DELETE` | `/api/logs/:id` *(+* `/api/daily-logs/:id`*)*              | کاربر  | حذف لاگ روزانه (نیازمند `expectedRevision`؛ `clientLogicalToday` اختیاری در بدنه) |

#### اهداف، عادت‌ها، پیوندها و چک‌این (`goals.routes.ts` — پشت فلگ `goals`)

| متد                    | مسیر                                 | دسترسی | کاربرد                                                    |
| ---------------------- | ------------------------------------ | ------ | --------------------------------------------------------- |
| `GET`                  | `/api/goals` · `/api/goals/:id`      | کاربر  | فهرست یا جزئیات اهداف                                     |
| `POST`                 | `/api/goals`                         | کاربر  | ساخت هدف (فلگ `goalHierarchy` برای `parentId`؛ ایدمپوتنت با `id`/`clientOperationId` پیش از سقف)؛ بی فصل باز یا در راه و بی‌گذرنامه `402 PASS_REQUIRED` |
| `PATCH`                | `/api/goals/:id`                     | کاربر  | ویرایش هدف (نیازمند `expectedRevision`؛ نوشتن شرطی روی `revision`). تغییر `startDate`/`endDate` که روزی پیش از امروزِ دستگاه را کم یا زیاد کند `400 VALIDATION_ERROR` است؛ «امروز» از `clientLogicalToday` اختیاری بدنه خوانده می‌شود (همان `lateWindowLogicalToday` ثبت روز: آینده یا بدشکل نادیده گرفته می‌شود و بی آن سهل‌گیرانه‌ترین امروزِ روی زمین) |
| `POST`                 | `/api/goals/:id/archive`             | کاربر  | بایگانی هدف (مسیر `DELETE` عمداً وجود ندارد)              |
| `GET`                  | `/api/goals/:id/habits`              | کاربر  | عادت‌های پیوندخورده به یک هدف                             |
| `POST`                 | `/api/goals/:id/habits`              | کاربر  | ساخت عادت و پیوند به هدف (فلگ `habitBank` برای بانک؛ ایدمپوتنت با `id`/`clientOperationId` پیش از سقف) |
| `PATCH`                | `/api/goals/:goalId/habits/:habitId` | کاربر  | ویرایش عادت در بافت هدف؛ مجموعهٔ `daysOfWeek` متفاوت با مقدار فعلی `400 VALIDATION_ERROR` است |
| `GET`                  | `/api/goal-habits`                   | کاربر  | همهٔ عادت‌های مستقل کاربر (M2)                            |
| `PATCH`                | `/api/goal-habits/:habitId`          | کاربر  | ویرایش یا بایگانی عادت مستقل (نیازمند `expectedRevision`؛ بایگانی/بازگرداندن `archivedAt` و `archivedPeriods` را با هم می‌فرستد؛ مجموعهٔ `daysOfWeek` متفاوت رد می‌شود) |
| `GET` / `PUT`          | `/api/goal-habit-links`              | کاربر  | دریافت یا ایجاد/بازگردانی پیوند عادت ↔ هدف                |
| `POST`                 | `/api/goal-habit-links/unlink`       | کاربر  | جدا کردن عادت از هدف (تغییر وضعیت، بدون حذف ردیف)         |
| `GET` / `PUT`          | `/api/goal-pillar-links`             | کاربر  | دریافت یا ایجاد پیوند فقط‌خواندنی هدف → پایهٔ خانه        |
| `POST`                 | `/api/goal-pillar-links/unlink`      | کاربر  | جدا کردن پایهٔ خانه از هدف                                |
| `GET` / `POST` / `PUT` | `/api/goal-checkins`                 | کاربر  | دریافت یا ثبت/ویرایش چک‌این (`done` / `missed`)           |
| `DELETE`               | `/api/goal-checkins`                 | کاربر  | بازگرداندن تیک به ثبت‌نشده (Undo با `expectedRevision`)   |

#### یادآور تقویم (`calendar.routes.ts`)

| متد   | مسیر                        | دسترسی | کاربرد |
| ----- | --------------------------- | ------ | ------ |
| `GET` | `/api/calendar/evening.ics` | عمومی  | فایل `.ics` یادآور شبانه؛ بی‌حساب، بی‌حالت و بدون دیتابیس (پیش از میان‌افزار اتصال دیتابیس رد می‌شود). پارامترهای `time=HH:MM`، `from` و `until` (`YYYY-MM-DD`)؛ `until ≥ from` و فاصله حداکثر ۹۰ روز؛ پارامتر اضافه، تکراری یا نامعتبر `400`. `path` بازنویسی ورسل نادیده گرفته می‌شود. پاسخ `text/calendar; charset=utf-8` با `Content-Disposition: inline; filename="bushido.ics"`. آدرس اپ داخل فایل فقط از پیکربندی سرور (`server/config/appUrl.ts`: `APP_ORIGIN`، `ALLOWED_ORIGINS` یا نشانی ورسل) می‌آید، نه از `Host`؛ اگر پیکربندی نباشد رویداد بی‌توضیح ساخته می‌شود. سقف عمومی API رویش اعمال است |

#### مرورها، رویدادها، همگام‌سازی و بازنشانی

| متد            | مسیر                                    | دسترسی | کاربرد                                                                           |
| -------------- | --------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| `GET` / `POST` | `/api/reviews` · `GET /api/reviews/:id` | کاربر  | دریافت و ثبت مرور (`weekly` / `monthly` / `goal_end` / `cycle_end`). `cycleId` برای `weekly` و `cycle_end` الزامی است و فصل یا هدفی که مال کاربر نیست `404` می‌گیرد. سقف `note`: ۲۸۰ نویسه، برای `cycle_end` ۱۵۰۰ (`reviewNoteCeiling` در `shared/config/reviewConfig.ts`)؛ بلندتر ← `400`                          |
| `POST`         | `/api/events/batch`                     | کاربر  | ارسال دسته‌ای `ProductEvent` (حداکثر ۵۰ رویداد؛ با `analyticsOptOut` پاسخ `204`) |
| `GET`          | `/api/sync/cursor`                      | کاربر  | اثر انگشت داده‌های کاربر برای Live Sync (`Cache-Control: no-store`)              |
| `POST`         | `/api/me/reset-data`                    | کاربر  | پاک‌سازی دائمی داده‌های تمرین؛ `datasetGeneration` یکی زیاد می‌شود                |
| `POST`         | `/api/me/delete-account/send-otp`       | کاربر  | ارسال OTP حذف حساب (`ACCOUNT_DELETION`)؛ فاصله یا سقف پیامک ← `429` با `retryAfterSeconds` |
| `POST`         | `/api/me/delete-account`                | کاربر  | حذف حساب پس از رمز یا OTP؛ تراکنش‌ها ناشناس می‌مانند و کوکی نشست پاک می‌شود |

#### گذرنامهٔ فصل، راهنما، پرداخت و مدیریت (`pass` · `bootcamp` · `payment` · `admin`)

| متد            | مسیر                                                                            | دسترسی          | کاربرد                                                   |
| -------------- | ------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------- |
| `GET` / `POST` | `/api/bootcamp/me` · `/api/bootcamp/progress`                                   | کاربر           | `me`: `offer` (خروجی `resolveOfferStatus`)، پیشرفت و متن درس‌ها به اندازهٔ دسترسی (متن کامل در هیچ مسیر عمومی نیست) · `progress`: علامت خواندن درس، فقط با دسترسی `full`؛ وگرنه `403 GUIDE_LOCKED`، برنامهٔ ناشناخته `400 INVALID_PROGRAM` |
| `GET`          | `/api/plans` · `/api/payment/plans`                                             | عمومی           | کاتالوگ مرجع دو گذرنامه (`cycle_pass_90d`، `cycle_pass_annual`) |
| `POST`         | `/api/payment/request` · `/api/payment/verify`                                  | کاربر           | شروع و راستی‌آزمایی تراکنش پرداخت؛ خریدی که درگاه برایش پرداختی ندارد ← `400 PAYMENT_NOT_PAID`؛ فیلد ناشناخته در `request` ← `400`؛ `user` پاسخ (با فیلدهای گذرنامه) فقط از کاربر سرور می‌آید و مقدار ساختگی ندارد |
| `GET` / `POST` | `/api/payment/callback` | عمومی | بازگشت از درگاه (`POST` فرم هم پذیرفته می‌شود). فقط شناسه خوانده و از خود درگاه پرسیده می‌شود. پاسخ همیشه `303` به `/account?payment=<شناسه>` یا `/account` است و چیزی از خرید فاش نمی‌کند ([ADR-049](../decisions/049-payment-return-and-recheck.md)) |
| `GET` | `/api/payment/reconcile` | زمان‌بند (`Bearer CRON_SECRET`) | جاروی روزانهٔ خریدهای `PENDING`؛ خروجی فقط شمارش: `checked`، `paid`، `closed`، `stillPending`. بی‌رمز یا رمز کوتاه‌تر از ۱۶ نویسه ← `401` |
| `GET`          | `/api/user/subscriptions` · `/api/subscriptions/my`                             | کاربر           | تاریخچهٔ خریدهای گذرنامهٔ کاربر                          |
| `GET`          | `/api/admin/stats` · `/role` · `/discipline-kpis?range=` · `/growth?range=`      | ادمین           | آمار (`activeCycles` = فصلی که امروز را می‌پوشاند و زودبسته نیست)، نقش، KPIهای حلقهٔ انضباط و شاخص‌های رشد (`7d`، `30d`، `90d`، `1y`، `all`) |
| `GET`          | `/api/admin/users?limit&offset&q&pass` · `/api/admin/subscriptions?limit&offset` | ادمین           | فهرست صفحه‌ای: `{ users, total }` و `{ subscriptions, total }`؛ پیش‌فرض ۵۰ و سقف ۵۰۰ ردیف؛ `q` در نام، تماس و شناسه؛ `pass` = `all`، `pass`، `none`. تراکنش حساب حذف‌شده `userId: null` دارد |
| `PUT`          | `/api/admin/users/:id`                                                          | ادمین           | ویرایش کاربر: `isAdmin`، `name`، `grantPassMonths` (عدد صحیح ۱ تا ۱۲۰، قاعدهٔ خرید)، `revokePass` (ماه‌های بازنشده = ۰)؛ `tier` و `isVip` رد می‌شوند؛ شیلد Super Admin |
| `POST`         | `/api/admin/users/create-test`                                                  | ادمین (غیرپرود) | ساخت کاربر آزمایشی (اختیاری `grantPassMonths`)؛ توکن `tokenVersion` کاربر را دارد |
| `POST`         | `/api/admin/impersonate` · `/impersonate/exit` · `/exit-impersonation`          | ادمین           | ورود و خروج امن از حالت شبیه‌سازی کاربر                  |

## ۳. نقشه کد (Code Map)

| بخش                             | مسیر کد                                             |
| ------------------------------- | --------------------------------------------------- |
| هستهٔ سرور Express و میدل‌ویرها | `server.ts` · `server/middleware/security.ts`       |
| رپر Serverless برای Vercel      | `api/index.js` · `vercel.json`                      |
| ثبت‌کنندهٔ مرکزی مسیرها         | `server/routes/index.ts`                            |
| اسکیماهای اعتبارسنجی Zod        | `server/utils/validation.ts`                        |
| نگاشت خطاهای مخزن               | `server/db/errors.ts` · `server/routes/revision.ts` |

## ۴. موارد باز و فرض‌ها (Open Questions & Assumptions)

- **اعتبارسنجی سروری تاریخ‌ها (فاز ۲A):**
  - **گذرنامهٔ فصل ([ADR-047](../decisions/047-pass-opens-season-months.md)):** فقط `POST /api/cycles`، `POST /api/cycles/:id/continue` و `POST /api/goals` ممکن است `402` بدهند، با بدنهٔ `{ code: 'PASS_REQUIRED', reason, messageFa }`. `reason`: فصل `free_season_used`، ادامه `months_needed`، هدف `season_first` یا `free_season_used`. تکرار ساختِ موجود هرگز `402` نمی‌گیرد. هیچ مسیر دیگری به گذرنامه وابسته نیست (`tests/contracts/core-never-gated.test.ts`).
  - `POST /api/cycles`: اگر بازه با فصل دیگری (بایگانی‌شده یا نه) روز مشترک داشته باشد ← `400` با `code: 'CYCLE_OVERLAP'`؛ پایان پیش از شروع یا شناسهٔ رزروشدهٔ نمونه ← `400 VALIDATION_ERROR`. گزارهٔ تداخل همان `findOverlappingCycle` کلاینت است (One Base). تکرار همان ساخت (همان `id`/`clientOperationId`) تداخل نیست و همان فصل برمی‌گردد. صف آفلاین `400` را قرنطینه می‌کند و دوباره نمی‌فرستد.
  - `POST /api/goals` و `POST /api/goals/:id/habits`: تکرار همان ساخت (همان `id`/`clientOperationId`) پیش از `assertWithinLimit` بررسی می‌شود و رکورد ساخته‌شده را برمی‌گرداند، حتی اگر سقف آزمایشی پر باشد.
  - `POST /api/logs` (و نام‌های مستعار) و `POST|PUT /api/goal-checkins`: اگر بدنه `timeZone` معتبر IANA داشته باشد، تاریخی بعد از امروز مدنی همان منطقه ← `400 VALIDATION_ERROR` با «ثبت برای روزی که هنوز نرسیده ممکن نیست.» امروز صادق `Asia/Tehran` پذیرفته می‌شود. بدون `timeZone` مرز پشتیبان تاریخ مدنی `Pacific/Kiritimati` است (قواعد IANA، نه تفریق ثابت ۲۴ ساعت). `timeZone` ذخیره نمی‌شود.
  - **پنجرهٔ ثبت با تأخیر ([ADR-038](../decisions/038-four-pillars-daily-mission-day-window.md) §۳، م۲):** واقعیت‌های روز فقط برای امروز و دو روز منطقی قبل پذیرفته می‌شوند. روز منطقی مبنا `clientLogicalToday` بدنه است (روز منطقی دستگاه در لحظهٔ ثبت؛ فقط هنگام **ساخت** ردیف `DailyLog`/`GoalCheckin` در `loggedOnDay` می‌ماند، برای KPI، `deviceLoggedOnDay`) به شرط آنکه رشتهٔ `YYYY-MM-DD` باشد و جایی روی زمین شروع شده باشد؛ وگرنه زودترین امروزِ منطقی روی زمین (`Etc/GMT+12` با حداکثر کات‌آف ۴). بیرون پنجره ← `400` با `code: 'LATE_LOG_WINDOW_CLOSED'` و `messageFa` «ثبت این روز بسته شده است؛ پایه‌ها، مأموریت و عادت‌های هدف فقط تا دو روز گذشته ثبت می‌شوند.» (`server/utils/logDateWindow.ts`).
    - لاگ روزانه (`POST`/`PUT`/`DELETE /api/logs`): فقط وقتی رد می‌شود که چهار پایه یا `focusGoalHabitId` عوض شوند، یا ردیفی که واقعیت دارد ساخته/حذف شود (`server/db/logs.ts`، `assertDayFactsEditable`). یادداشت و کالبدشکافی روی هر روز گذشته باز است و ساخت ردیف فقط‌یادداشت روی روز قدیمی مجاز است.
    - چک‌این هدف (`POST|PUT|DELETE /api/goal-checkins`): هر نوشتن بیرون پنجره در Zod رد می‌شود (`400 VALIDATION_ERROR` با همان متن فارسی).
    - صف آفلاین `400` را قرنطینه می‌کند؛ چون کلاینت `clientLogicalToday` لحظهٔ ثبت را روی آیتم صف نگه می‌دارد، تیک آفلاینِ معتبر بعداً رد نمی‌شود ([`offline-sync.md`](./offline-sync.md)).
  - `POST /api/logs` (و نام‌های مستعار) و `PUT /api/logs/:id` وقتی `cycleId` عوض می‌شود: تاریخی **پیش از `startDate` فصل** ← `400` با `code: 'LOG_BEFORE_CYCLE_START'` و «این روز پیش از شروع فصل است؛ پایه‌های خانه از روز شروع فصل ثبت می‌شوند.» گزاره همان `isDateBeforeCycleStart` کلاینت است (`shared/engine/cycleDayRange.ts`، One Base). بعد از پایان فصل هنوز فقط در رابط قفل است (موج تثبیت ۲۰۲۶-۱۲-۱۵، بند ۵).
  - `PUT /api/cycles/:id` و `PUT /api/cycles/:id/restore` (از ۲۰۲۶-۱۲-۱۵): اگر بازهٔ فصل بزرگ‌تر شود (شروع زودتر، پایان دیرتر، بازگرداندن پایان برنامه‌ریزی‌شده) و با فصل دیگری، بایگانی‌شده یا نه، روز مشترک پیدا کند ← `400 CYCLE_OVERLAP` و هیچ تغییری ذخیره نمی‌شود. کوتاه کردن، بایگانی و خروج از بایگانی هرگز چک نمی‌شوند تا تداخل قدیمی هیچ‌وقت جلوی پایان دادن را نگیرد (`assertCycleUpdateRangeAllowed` در `server/db/cycles.ts`، همان `findOverlappingCycle`).
  - هنوز چک نمی‌شود: بازهٔ ثبت روز **بعد از پایان** فصل (پیش از شروع از ۲۰۲۶-۱۲-۱۵ رد می‌شود).
- **نسل داده:** ساخت فصل، upsert روز، ساخت هدف/عادت/پیوند، چک‌این و ثبت مرور هدر `X-Dataset-Generation` را با نسل فعلی کاربر مقایسه می‌کنند. نسل کهنه ← `409 DATASET_GENERATION_STALE`. نبود هدر = نسل ۱.
- **حذف حساب:** `POST /api/me/delete-account` جزئیات در [`data-retention.md`](./data-retention.md).