# معماری سیستم، توپولوژی ریپو و Feature Flags (Architecture SSOT)

> **آخرین هم‌ترازی با کد:** ۲ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۳ (موج F7: جدا شدن حساب از `App.tsx`؛ حذف پرچم `cycleLength30`، [ADR-047](../decisions/047-pass-opens-season-months.md)؛ [ADR-043](../decisions/043-postgres-aggregates-and-scale.md)) · پیش از آن ۲۹ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۲۰ (موتور: حقیقت L1، نرخ پایبندی، بازگشت آرام؛ موج ۵: لایهٔ ریشهٔ `shared/` و حذف شیم‌های ریشهٔ `server/`؛ تأییدشده از `shared/*`، `server.ts`، `api/index.js`، `server/db/*`، `server/auth.ts`، `server/routes/*`، `src/App.tsx` و `shared/config/featureFlags.ts`)
>
> **منبع حقیقت برای:** ساختار پوشه‌ها، لایه‌های معماری فرانت‌اند و بک‌اند، الگوی Dual-Backend، مرز کد مشترک و پرچم‌های ویژگی (`Feature Flags`).
>
> **آنچه در این سند نیست:** فهرست مسیرهای API (`api.md`)، جداول دیتابیس (`data-model.md`)، گیت‌های CI (`testing-ci.md`) و جزئیات استقرار (`deployment-pwa.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **جدایی هستهٔ خالص از لایهٔ نمایش و زیرساخت:** قوانین محاسباتی و دامنه در `shared/engine/*` بدون وابستگی به React، DOM یا Express نوشته می‌شوند تا کلاینت و سرور یک منبع حقیقت واحد داشته باشند (One Base).
2. **Fail-Closed برای دیتابیس:** هر جا `requiresDurableDatabase()` درست است (`NODE_ENV=production` مثل هر استقرار Vercel، یا `APP_ENV` برابر `production`/`staging`/نامعتبر؛ `server/config/security.ts`)، نبود اتصال PostgreSQL/Prisma هرگز به `memoryStore` سقوط نمی‌کند و عملیات با `503 SERVICE_UNAVAILABLE` متوقف می‌شود. وقتی Prisma فعال است، در **هر** محیطی تنها منبع است: خطای Prisma بالا می‌رود و «پیدا نشد» در Prisma یعنی پیدا نشد (هیچ جست‌وجو یا نوشتن موازی در `memoryStore`؛ فاز ۲A). `deleteGoalCheckin` هم اگر Prisma ردیف را پیدا نکند همان «پیدا نشد» را برمی‌گرداند و به `memoryStore.goalCheckins` نمی‌افتد. میان‌افزار احراز هویت (`server/auth.ts`) فقط `findUserById` پیچیده‌شده در `server/db/index.ts` را صدا می‌زند؛ قطع دیتابیس در این مسیر `503` است نه `401`، تا نشست کاربر پاک نشود. توابع حذف `deleteProductEventsForUser`، `deleteReviewsForUser`، `deleteGoalsForUser` و `deleteGoalLinksForUser` هم همان `assertPersistenceAvailable` را دارند. پیشرفت راهنما (`listBootcampProgress` / `upsertBootcampProgress`) و اسنپ‌شات KPI (`loadDisciplineKpiSnapshot`) هم در محیط ماندگار بدون Prisma به `503` می‌روند و به حافظه نمی‌افتند.
3. **حذف کامل فایل JSON محلی (**`ADR-027 §6`**):** سرور هیچ فایل JSON محلی (`bushido_local_db.json`) روی دیسک نمی‌خواند و نمی‌نویسد؛ `memoryStore` صرفاً برای توسعه و تست بدون دیتابیس است و در هر راه‌اندازی خالی شروع می‌شود.
4. **مرجعیت سرور برای پرچم‌های ویژگی:** کلاینت وضعیت نهایی `FeatureFlags` را از `GET /api/auth/me` دریافت می‌کند و سرور روی مسیرهای محافظت‌شده (اهداف، مرورها، رویدادها) در صورت خاموش بودن فلگ، پاسخ `403 FEATURE_DISABLED` برمی‌گرداند. بوت مهمان وقتی توکن خالی است `/api/auth/me`، `/api/cycles` و `/api/logs` را صدا نمی‌زند.
5. **وابستگی یک‌طرفه با لایهٔ ریشهٔ `shared/` (موج ۵.۳):** کد دامنهٔ مشترک کلاینت و سرور (`shared/engine/*`، `shared/config/*`، `shared/utils/*`، `shared/data/habitBank.ts`، `shared/offer/*`، `shared/types.ts`) در پوشهٔ ریشهٔ `shared/` است. `shared/` هیچ چیزی از `src/` یا `server/` و هیچ وابستگی UI (React، motion، آیکون، `localStorage`/DOM) نمی‌گیرد؛ `server/`، `server.ts` و `api/` هیچ ایمپورتی از `src/` ندارند؛ `src/` هیچ ایمپورتی از `server/` ندارد. حالت دستگاه (مثل قفل روز باز `src/shared/utils/logicalDayLock.ts`) در `src/` می‌ماند. شیم‌های سازگاری ریشهٔ `server/db.ts`، `server/plans.ts` و `server/security.ts` حذف شدند؛ مصرف‌کننده‌ها مستقیم از `server/config/security.ts`، `server/config/plans.ts` و `server/db/*` می‌خوانند. گارد: `tests/contracts/shared-layer-boundary.test.ts` · `tests/server/server-config-dedupe.test.ts`.
6. **عدم تکثیر تب در پنل مدیریت:** پنل ادمین (`/admin`) محدود به ۳ تب (`analytics`، `users`، `subscriptions`) است و KPIهای جدید داخل همان تب تحلیل اضافه می‌شوند.

## ۲. وضعیت فعلی (Current State)

### نمای کلان لایه‌های سیستم

```mermaid
flowchart TD
    subgraph CLIENT["Client SPA / PWA (React + Vite)"]
        SHELL["App Shell (src/App.tsx, src/app/*)"]
        FEAT["Feature Slices (src/features/* - 16 domains)"]
        ENG["Shared Domain Layer (shared/* — engine, config, offer, types)"]
        SYNC["Offline-First & Live Sync (src/sync/*)"]
        UI["Shared UI & Design System (src/shared/*, src/design-system/*)"]
        SHELL --> FEAT
        FEAT --> ENG
        FEAT --> UI
        SHELL --> SYNC
    end

    subgraph SERVER["Server API (Express + TypeScript)"]
        WRAP["Vercel Wrapper (api/index.js) / server.ts"]
        MW["Security & Rate Limit Middleware"]
        ROUTES["12 Modular Route Clusters (server/routes/*)"]
        DB["Dual-Backend Data Layer (server/db/*)"]
        DB --> ENG
        ADAPT["Provider-Neutral Adapters (payment / otp)"]
        WRAP --> MW --> ROUTES
        ROUTES --> DB
        ROUTES --> ADAPT
    end

    subgraph PERSIST["Persistence"]
        PG[("PostgreSQL via Prisma 6.4.0 (Production Authoritative)")]
        MEM[("In-Memory Store (Dev / Test Only)")]
    end

    SYNC <--> |"HTTPS /api/* + BroadcastChannel"| WRAP
    DB --> PG
    DB -. "Non-Prod Fallback" .-> MEM

```

### توپولوژی پوشه‌های کد

| لایه / پوشه                           | مسئولیت اصلی                                                                                                                                                                                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/app/`                            | میزبان تب‌ها (`AppTabShell`)، میزبان مودال‌ها (`AppModalHost`)، روتر تاریخچه (`routing/`) و هوک‌های هماهنگ‌کننده (`useAppGoalsOrchestration`، `useAppCycleEnd`، `useAppReset`، `useLiveSync`، `useAppProfileActions`).                                                         |
| `src/features/`                       | ۱۶ برش دامنهٔ مستقل (`battlefield`، `goals`، `dashboard`، `archives`، `autopsy`، `reviews`، `cycles`، `habits`، `return-path`، `tour`، `auth`، `profile`، `payment`، `bootcamp`، `admin`، `court`) با بارگذاری تنبل (`React.lazy`) برای تب‌های ثانویه. |
| `shared/engine/`                         | موتورهای خالص محاسباتی بدون وابستگی به UI (امتیاز، حقیقت L1، نرخ پایبندی، زنجیره، فصل، اهداف، مرورها، ورود اول، بازگشت آرام، نمونه و مربی محلی).                                                                                                      |
| `src/sync/`                           | لایهٔ Offline-First شامل صف `write-ahead`، قفل پخش، `keyedLatestWriter`، آشتی داده و همگام‌سازی زنده.                                                                                                                                                  |
| `shared/config/` **و** `shared/data/`    | تنظیمات مرکزی (پلن‌ها، فلگ‌ها، سقف‌ها، کپی مرورها، آنالیتیکس) و بانک عادت؛ مشترک کلاینت و سرور.                                                                                                                                                         |
| `shared/offer/` · `shared/utils/` · `shared/types.ts` | منطق دسترسی Offer و محتوای راهنما، ابزار تاریخ/رقم خالص، و تایپ‌های دامنه.                                                                                                                                                                       |
| `src/data/`                           | دادهٔ ثابت فقط-کلاینت (حالت اولیه، متن «آشنایی با اپ» و پشتیبانی).                                                                                                                                                                                                      |
| `server/routes/`                      | ۱۲ فایل روت ماژولار که مستقیماً روی `app` ثبت می‌شوند (`health`، `auth`، `events`، `reviews`، `goals`، `account`، `sync`، `cycles`، `logs`، `bootcamp`، `payment`، `admin`). مسیر `/api/ai/autopsy` حذف شد؛ کالبدشکافی فقط محلی است. |
| `server/db/`                          | لایهٔ دسترسی داده با پشتیبانی دوگانه (Prisma + `memoryStore`) و خطاهای تایپ‌شده (`RepoError`). گزارش‌های ادمین با aggregate در Postgres حساب می‌شوند (ADR-043).                                                                                                                                                         |
| `server/payment/` **و** `server/otp/` | آداپتورهای خنثی برای جداسازی ارائه‌دهندگان بیرونی از هستهٔ برنامه.                                                                                                                                                                                     |

### پرچم‌های ویژگی (`shared/config/featureFlags.ts`)

در محیط‌های توسعه/تست همهٔ فلگ‌ها روشن‌اند. در پروداکشن و استیجینگ نیز پس از موج S4 همهٔ فلگ‌ها به‌طور پیش‌فرض روشن هستند (`PRODUCTION_DEFAULT_OFF_FLAGS` خالی است) و تنها با مقدار صریح `false` در متغیر محیطی خاموش می‌شوند:

| کلید فلگ          | متغیر محیطی سرور                | اثر خاموش شدن                                                            |
| ----------------- | ------------------------------- | ------------------------------------------------------------------------ |
| `goals`           | `FEATURE_FLAG_GOALS`            | مخفی شدن تب `/goals`، بلوک «اهداف امروز» و کارت پایان هدف (`403` در API) |
| `goalHierarchy`   | `FEATURE_FLAG_GOAL_HIERARCHY`   | غیرفعال شدن ساخت هدف فرزند (`parentId`)                                  |
| `habitBank`       | `FEATURE_FLAG_HABIT_BANK`       | غیرفعال شدن انتخاب از بانک عادت (فقط عادت سفارشی)                        |
| `weeklyReview`    | `FEATURE_FLAG_WEEKLY_REVIEW`    | مخفی شدن کارت مرور هفتگی و مرور ماهِ وسط فصل و مسدود شدن ثبت مرورهای فصل                    |
| `analyticsEvents` | `FEATURE_FLAG_ANALYTICS_EVENTS` | رد ارسال رویدادها در `/api/events/batch`                                 |

## ۳. نقشه کد (Code Map)

| بخش                                           | مسیر کد                                    |
| --------------------------------------------- | ------------------------------------------ |
| نقطهٔ ورود فرانت‌اند و هماهنگ‌کنندهٔ اصلی     | `src/main.tsx` · `src/App.tsx` · هوک‌های `src/app/` (`useAppBootSync`، `useAppLogActions`، `useAppCycleActions`، `useAppAccountActions`، `useAppToasts`، …) |
| نقطهٔ ورود سرور و رپر Vercel                  | `server.ts` · `api/index.js`               |
| دارایی برند و قلم زمان اجرا                   | `public/brand/` · `public/icon-*` · `@fontsource-variable/vazirmatn` (کپی‌های بستهٔ طراحی در `design-system/` سرو نمی‌شوند؛ [`01-brand.md`](../../design-system/01-brand.md)، [`04-typography.md`](../../design-system/04-typography.md)) |
| مدیریت Dual-Backend و اتصال Prisma            | `server/db/index.ts` · `server/db/base.ts` |
| سیاست محیط‌ها (`APP_ENV`) و قابلیت‌های امنیتی | `server/config/security.ts`                |
| تعریف و ارزیابی Feature Flags                 | `shared/config/featureFlags.ts`            |
| لایهٔ مشترک دامنه (کلاینت + سرور)             | `shared/*`                                 |

## ۴. موارد باز و بدهی‌های معماری کشف‌شده (Open Questions & Technical Debt)

1. ~~وابستگی معکوس `server/` به `src/`~~ — **حل‌شده در موج ۵.۳:** کد مشترک به پوشهٔ ریشهٔ `shared/` رفت و گارد `tests/contracts/shared-layer-boundary.test.ts` صفر ایمپورت معکوس را قفل می‌کند (اصل ۵ بالا).
2. ~~سقوط خاموش به `memoryStore` هنگام خطای Prisma~~ — **حل‌شده در فاز ۲A:** در `users`، `goals`، `reviews`، `otp`، `events` و KPIهای ادمین خطای Prisma بالا می‌رود و هیچ کپی/جست‌وجوی موازی در `memoryStore` نیست (OTP دیگر در حافظه آینه نمی‌شود؛ روی serverless نسخهٔ حافظه می‌توانست چالشِ مصرف‌شده در نمونهٔ دیگر را دوباره بپذیرد). نشت باقی‌ماندهٔ `deleteGoalCheckin` (جست‌وجوی حافظه پس از miss در Prisma) در موج ۱.۲ بسته شد. حفرهٔ پیشرفت راهنما و اسنپ‌شات KPI در موج ۱.۵ بسته شد. تست: `tests/server/phase-2a-fail-closed-and-guards.test.ts` · `tests/server/wave-1-2-goals-concurrency.test.ts` · `tests/features/wave-1-5-blind-spots.test.ts`.
3. ~~شیلد `isMaster` فقط روی `memoryStore`~~ — **حل‌شده:** `updateUser` کاربر را از منبع فعال می‌خواند و هر دو شیلد از یک تابع `isMasterUser` استفاده می‌کنند.
4. ~~فراخوانی `baseLoadLocalStore()`~~ — **حذف شد.**
5. ~~ناهماهنگی `isProduction()` و `isPublicProduction()`~~ — **حل‌شده با یک گزارهٔ واحد** `requiresDurableDatabase()` (اصل ۲ بالا). جایگزینی صرف با `isPublicProduction()` عمداً انجام نشد: staging روی Vercel (`NODE_ENV=production`, `APP_ENV=staging`) آن‌وقت بی‌صدا روی حافظه می‌افتاد و دادهٔ تسترها گم می‌شد.
6. **تورم فایل** `src/App.tsx` **(موج ۵: از ۲۱۵۴ خط؛ پس از F7 حدود ۹۵۰):** بوت و همگام (`useAppBootSync`)، نوشتن روز (`useAppLogActions`)، جهش‌های فصل (`useAppCycleActions`) ، توست‌ها (`useAppToasts`) و ورود، خروج و جانشینی ادمین (`useAppAccountActions`) به `src/app/` رفتند و رفتارشان دست نخورد. `App.tsx` هنوز وضعیت ریشه و سیم‌کشی همگام‌سازی را نگه می‌دارد و حدود ۵۰ پراپ به `AppTabShell` و `AppModalHost` پاس می‌دهد؛ گروه‌بندی پراپ‌ها قدم بعدی است. تست‌های سیم‌کشی متن `App.tsx` به‌اضافهٔ `src/app/` را با `tests/contracts/appShellSource.ts` می‌خوانند و `tests/features/app-goals-decompose.test.ts` سقف ۱۲۰۰ خط را نگه می‌دارد.
7. ~~درخواست خودکار `quick-login` در بوت پروداکشن~~ — **حل‌شده در فاز ۲A:** فقط در بیلد توسعهٔ Vite (`import.meta.env.DEV`) فرستاده می‌شود (`src/app/bootAutoLogin.ts`)؛ هیچ بیلد production یا staging آن را نمی‌فرستد. دکمه‌های دستی ورود سریع همچنان با `isQuickLoginEnabled()` سرور کنترل می‌شوند.