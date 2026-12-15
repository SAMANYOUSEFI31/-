# معماری سیستم، توپولوژی ریپو و Feature Flags (Architecture SSOT)

> **آخرین هم‌ترازی با کد:** ۲۳ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۱۴ (تأییدشده از `server.ts`، `api/index.js`، `server/db/*`، `server/routes/*`، `src/App.tsx`، `src/config/featureFlags.ts` و درخت فایل‌های ریپو)
>
> **منبع حقیقت برای:** ساختار پوشه‌ها، لایه‌های معماری فرانت‌اند و بک‌اند، الگوی Dual-Backend، مرز کد مشترک و پرچم‌های ویژگی (`Feature Flags`).
>
> **آنچه در این سند نیست:** فهرست مسیرهای API (`api.md`)، جداول دیتابیس (`data-model.md`)، گیت‌های CI (`testing-ci.md`) و جزئیات استقرار (`deployment-pwa.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **جدایی هستهٔ خالص از لایهٔ نمایش و زیرساخت:** قوانین محاسباتی و دامنه در `src/engine/*` بدون وابستگی به React، DOM یا Express نوشته می‌شوند تا کلاینت و سرور یک منبع حقیقت واحد داشته باشند (One Base).
2. **Fail-Closed در پروداکشن برای دیتابیس:** در محیط پروداکشن (`isProduction()`), نبود اتصال فعال PostgreSQL/Prisma هرگز به `memoryStore` سقوط نمی‌کند و عملیات نوشتن/خواندن با خطای `503 SERVICE_UNAVAILABLE` متوقف می‌شود.
3. **حذف کامل فایل JSON محلی (**`ADR-027 §6`**):** سرور هیچ فایل JSON محلی (`bushido_local_db.json`) روی دیسک نمی‌خواند و نمی‌نویسد؛ `memoryStore` صرفاً برای توسعه و تست بدون دیتابیس است و در هر راه‌اندازی خالی شروع می‌شود.
4. **مرجعیت سرور برای پرچم‌های ویژگی:** کلاینت وضعیت نهایی `FeatureFlags` را از `GET /api/auth/me` دریافت می‌کند و سرور روی مسیرهای محافظت‌شده (اهداف، مرورها، رویدادها) در صورت خاموش بودن فلگ، پاسخ `403 FEATURE_DISABLED` برمی‌گرداند.
5. **عدم تکثیر تب در پنل مدیریت:** پنل ادمین (`/admin`) محدود به ۳ تب (`analytics`، `users`، `subscriptions`) است و KPIهای جدید داخل همان تب تحلیل اضافه می‌شوند.

## ۲. وضعیت فعلی (Current State)

### نمای کلان لایه‌های سیستم

```mermaid
flowchart TD
    subgraph CLIENT["Client SPA / PWA (React + Vite)"]
        SHELL["App Shell (src/App.tsx, src/app/*)"]
        FEAT["Feature Slices (src/features/* - 16 domains)"]
        ENG["Pure Domain Engine (src/engine/*)"]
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
        ROUTES["13 Modular Route Clusters (server/routes/*)"]
        DB["Dual-Backend Data Layer (server/db/*)"]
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
| `src/app/`                            | میزبان تب‌ها (`AppTabShell`)، میزبان مودال‌ها (`AppModalHost`)، روتر تاریخچه (`routing/`) و هوک‌های هماهنگ‌کننده (`useAppGoalsOrchestration`، `useAppCycleEnd`، `useAppReset`، `useLiveSync`).                                                         |
| `src/features/`                       | ۱۶ برش دامنهٔ مستقل (`battlefield`، `goals`، `dashboard`، `archives`، `autopsy`، `reviews`، `cycles`، `habits`، `return-path`، `tour`، `auth`، `profile`، `payment`، `bootcamp`، `admin`، `court`) با بارگذاری تنبل (`React.lazy`) برای تب‌های ثانویه. |
| `src/engine/`                         | موتورهای خالص محاسباتی بدون وابستگی به UI (امتیاز، زنجیره، چرخه، اهداف، مرورها، ورود اول، نمونه و مربی محلی).                                                                                                                                          |
| `src/sync/`                           | لایهٔ Offline-First شامل صف `write-ahead`، قفل پخش، `keyedLatestWriter`، آشتی داده و همگام‌سازی زنده.                                                                                                                                                  |
| `src/config/` **و** `src/data/`       | تنظیمات مرکزی (پلن‌ها، فلگ‌ها، سقف‌ها، کپی مرورها، آنالیتیکس) و داده‌های ثابت (بانک عادت).                                                                                                                                                             |
| `server/routes/`                      | ۱۳ فایل روت ماژولار که مستقیماً روی `app` ثبت می‌شوند (`health`، `auth`، `events`، `reviews`، `goals`، `account`، `sync`، `cycles`، `logs`، `ai`، `bootcamp`، `payment`، `admin`).                                                                     |
| `server/db/`                          | لایهٔ دسترسی داده با پشتیبانی دوگانه (Prisma + `memoryStore`) و خطاهای تایپ‌شده (`RepoError`).                                                                                                                                                         |
| `server/payment/` **و** `server/otp/` | آداپتورهای خنثی برای جداسازی ارائه‌دهندگان بیرونی از هستهٔ برنامه.                                                                                                                                                                                     |

### پرچم‌های ویژگی (`src/config/featureFlags.ts`)

در محیط‌های توسعه/تست همهٔ فلگ‌ها روشن‌اند. در پروداکشن و استیجینگ نیز پس از موج S4 همهٔ فلگ‌ها به‌طور پیش‌فرض روشن هستند (`PRODUCTION_DEFAULT_OFF_FLAGS` خالی است) و تنها با مقدار صریح `false` در متغیر محیطی خاموش می‌شوند:

| کلید فلگ          | متغیر محیطی سرور                | اثر خاموش شدن                                                            |
| ----------------- | ------------------------------- | ------------------------------------------------------------------------ |
| `goals`           | `FEATURE_FLAG_GOALS`            | مخفی شدن تب `/goals`، بلوک «اهداف امروز» و کارت پایان هدف (`403` در API) |
| `goalHierarchy`   | `FEATURE_FLAG_GOAL_HIERARCHY`   | غیرفعال شدن ساخت هدف فرزند (`parentId`)                                  |
| `habitBank`       | `FEATURE_FLAG_HABIT_BANK`       | غیرفعال شدن انتخاب از بانک عادت (فقط عادت سفارشی)                        |
| `weeklyReview`    | `FEATURE_FLAG_WEEKLY_REVIEW`    | مخفی شدن کارت مرور هفتگی و مسدود شدن ثبت مرورهای چرخه                    |
| `cycleLength30`   | `FEATURE_FLAG_CYCLE_LENGTH_30`  | محدود شدن ساخت چرخه به ۹۰ روز                                            |
| `analyticsEvents` | `FEATURE_FLAG_ANALYTICS_EVENTS` | رد ارسال رویدادها در `/api/events/batch`                                 |

## ۳. نقشه کد (Code Map)

| بخش                                           | مسیر کد                                    |
| --------------------------------------------- | ------------------------------------------ |
| نقطهٔ ورود فرانت‌اند و هماهنگ‌کنندهٔ اصلی     | `src/main.tsx` · `src/App.tsx`             |
| نقطهٔ ورود سرور و رپر Vercel                  | `server.ts` · `api/index.js`               |
| مدیریت Dual-Backend و اتصال Prisma            | `server/db/index.ts` · `server/db/base.ts` |
| سیاست محیط‌ها (`APP_ENV`) و قابلیت‌های امنیتی | `server/config/security.ts`                |
| تعریف و ارزیابی Feature Flags                 | `src/config/featureFlags.ts`               |

## ۴. موارد باز و بدهی‌های معماری کشف‌شده (Open Questions & Technical Debt)

1. **وابستگی معکوس** `server/` **به** `src/`**:** چندین فایل بک‌اند (`cycles.ts`، `goals.ts`، `goalLinks.ts`، `subscriptions.ts`، `validation.ts`) مستقیماً از `../../src/engine/*` و `../../src/config/*` ایمپورت می‌کنند. انتقال کد مشترک به یک پوشهٔ مستقل `shared/` در ریشه، مرز بیلد را تمیز می‌کند.
2. **سقوط خاموش به** `memoryStore` **هنگام خطای Prisma:** در `server/db/users.ts` و برخی توابع `server/db/goals.ts`، خطای حین اجرای Prisma در بلوک `catch` فقط لاگ هشدار می‌زند و روی `memoryStore` اجرا می‌شود (برخلاف `subscriptions.ts` و `cycles.ts` که خطا را پرتاب می‌کنند).
3. **شیلد** `isMaster` **در** `server/db/users.ts`**:** تابع `updateUser` وضعیت Super Admin را فقط در `memoryStore.users` بررسی می‌کند که هنگام فعال بودن Prisma روی PostgreSQL خالی است (هرچند روت ادمین شیلد جداگانه دارد).
4. **فراخوانی تابع حذف‌شده در** `server/db/index.ts`**:** در بلوک fallback تابع `initializeDatabase` هنوز `baseLoadLocalStore()` صدا زده می‌شود که پس از حذف فایل JSON محلی دیگر وجود ندارد.
5. **ناهماهنگی** `isProduction()` **و** `isPublicProduction()`**:** لایهٔ DB برای الزام به PostgreSQL از `isProduction()` (`NODE_ENV`) استفاده می‌کند نه `isPublicProduction()` (`APP_ENV`).
6. **تورم فایل** `src/App.tsx` **(۸۳.۹ KB):** با وجود استخراج چند هوک به `src/app/`، فایل اصلی همچنان مدیریت احراز هویت، بوت و جهش‌های لاگ/چرخه را نگه داشته و حدود ۵۰ پراپ به `AppTabShell` و `AppModalHost` پاس می‌دهد (فاز ۲D در نقشه راه).
7. **درخواست خودکار** `quick-login` **در بوت پروداکشن:** در `src/App.tsx` (`syncBootData`) هنگام نبود توکن، یک درخواست `POST /api/auth/quick-login` با نقش `admin` ارسال می‌شود که در پروداکشن باعث ثبت خطای `403` در شبکهٔ هر کاربر تازه می‌شود.