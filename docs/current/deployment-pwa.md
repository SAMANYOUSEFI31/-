# استقرار، پیکربندی محیط‌ها و به‌روزرسانی PWA (Deployment & PWA SSOT)

> **آخرین هم‌ترازی با کد:** ۲ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۳ ([ADR-045](../decisions/045-app-recovers-by-itself.md)، [ADR-050](../decisions/050-update-moments-no-question.md)؛ اصلاح‌های کلاینت `mode-one`، دفتر ۶۳؛ [ADR-044](../decisions/044-server-decides-gate-and-limits.md)؛ تأییدشده مستقیم از `public/sw.js`، بنر نصب، `src/shared/pwa/{swUpdateManager,updateSafety,formDrafts}.ts` و `ADR-028`)
>
> **منبع حقیقت برای:** فرآیند بیلد و استقرار روی Vercel، پیکربندی Staging برای تسترها، چک‌لیست پروداکشن و مدل به‌روزرسانی خاموش PWA.
>
> **آنچه در این سند نیست:** دستورات پرفلایت، مایگریشن و بکاپ/بازیابی دیتابیس (`database-ops.md`) و جزئیات سیاست امنیتی (`../../SECURITY.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **ممنوعیت کامل میانبرهای تستی در پروداکشن:** در `APP_ENV=production` متغیرهای `ALLOW_TEST_SHORTCUTS`، `ENABLE_OTP_DEBUG` و `ENABLE_QUICK_LOGIN` کاملاً بی‌اثر و قفل هستند.
2. **الزام** `JWT_SECRET` **و PostgreSQL پایدار:** در `staging` و `production` کلید `JWT_SECRET` (حداقل ۳۲ کاراکتر) و اتصال PostgreSQL (`DATABASE_URL`) اجباری است؛ در غیر این صورت سرور بالا نمی‌آید یا `503` می‌دهد.
3. **سیاست کش ضد-تایم‌تراول برای PWA:** فایل‌های `/sw.js`، `/`، `/index.html`، `/manifest.json` و مسیرهای SPA باید همیشه بدون کش (`no-cache` / `no-store`) سرو شوند و فقط `/assets/*` با `immutable` کش شوند.
4. **به‌روزرسانی بدون اختلال (**`ADR-028`**):** Service Worker جدید در `install` منتظر می‌ماند و هرگز خودکار `skipWaiting` نمی‌کند؛ اعمال نسخهٔ جدید فقط با فرمان صفحه و در لحظهٔ امن انجام می‌شود.
5. **صداقت کانال وب:** بنر نصب و راهنمای iOS یادآور آفلاین در تب Safari وعده نمی‌دهند. راهنمای صفحهٔ اصلی فقط پس از اولین تیک واقعی می‌آید.

## ۲. وضعیت فعلی (Current State)

### فرآیند بیلد و استقرار روی Vercel

- **بیلد (**`npm run build`**):** بیلد کلاینت با Vite (و مهر زدن `__BUSHIDO_BUILD_ID__` در `sw.js`) ← باندل سرور با `esbuild` به `dist/server.cjs` ← تولید کلاینت با `prisma generate`. در Vercel اسکریپت `scripts/vercel-build.mjs` مایگریشن‌های Prisma را نیز اجرا می‌کند.
- **اجرا:** روی سرور مستقل با `npm start` (`server.ts`)، و روی Vercel از طریق تابع Serverless در `api/index.js` با Rewriteهای `vercel.json` (`/api/*` به `?path=` و سایر مسیرها به `index.html`).
- **هدر امنیتی صفحه:** CDN ورسل صفحه، `sw.js` و فایل‌ها را بدون عبور از Express می‌دهد، پس `vercel.json` همان هدرهای پروداکشن را می‌فرستد (CSP، HSTS، قاب، دسترسی‌ها). پاسخ‌های `/api` هدر خود سرور را دارند. تغییر یکی بدون دیگری تست را قرمز می‌کند. نوار ابزار پیش‌نمایش Vercel با این CSP بار نمی‌شود؛ آزمون مرورگری: `node scripts/pwa-two-build-repro.mjs` و `node scripts/app-recovery-repro.mjs`.
- **زمان‌بند:** `vercel.json` روزی یک بار (۰۱:۳۰ UTC، حدود ۵ صبح تهران) `/api/payment/reconcile` را صدا می‌زند. فقط روی Production اجرا می‌شود و بی `CRON_SECRET` خاموش است. اجرای بیش از روزی یک بار روی پلن Hobby دیپلوی را رد می‌کند (تست دارد). `APP_ORIGIN` باید دامنهٔ اصلی باشد، چون نشانی بازگشت درگاه از آن ساخته می‌شود.

### پیکربندی محیط Staging برای تسترها (بدون پیامک واقعی)

1. اتصال دیتابیس PostgreSQL (مانند پلن رایگان Neon در Vercel Storage).
2. تنظیم متغیرهای محیطی در Vercel:
   - `APP_ENV=staging`
   - `ALLOW_TEST_SHORTCUTS=true`
   - `ENABLE_OTP_DEBUG=true` *(نمایش کد ۵ رقمی تأیید روی صفحه)*
   - `JWT_SECRET` *(رشتهٔ تصادفی حداقل ۳۲ کاراکتر)*
   - برای مدیر: `SUPER_ADMIN_PHONE` و `SUPER_ADMIN_PASS`. حساب مدیر فقط با رمز باز می‌شود، نه با کد روی صفحه ([ADR-051](../decisions/051-one-door-sign-in.md) §۵)
   - **تذکر مهم:** متغیر `ENABLE_QUICK_LOGIN` را روی Staging تنظیم نکنید تا کسی بدون رمز وارد حساب ادمین نشود (`owner-decisions.md` #21).

### چک‌لیست انتشار پروداکشن عمومی

- تنظیم `APP_ENV=production` و حذف کامل `ALLOW_TEST_SHORTCUTS`، `ENABLE_OTP_DEBUG` و `ENABLE_QUICK_LOGIN`.
- تنظیم `JWT_SECRET` (≥ ۳۲ کاراکتر)، `DATABASE_URL` پایدار و `SUPER_ADMIN_PASS` قوی (≥ ۱۲ کاراکتر).
- پیکربندی ارائه‌دهندهٔ واقعی پیامک (`SMS_API_KEY`) و درگاه پرداخت.
- راستی‌آزمایی پس از دیپلوی با `GET /api/health` (`200 OK`) و `GET /api/ready` (`status: "ready"`).

### استراتژی‌های کش Service Worker (`public/sw.js`)

| نوع درخواست                        | استراتژی                             | رفتار آفلاین                                   |
| ---------------------------------- | ------------------------------------ | ---------------------------------------------- |
| `/sw.js`                           | `no-store` (هرگز کش نمی‌شود)         | —                                              |
| `/api/*`                           | فقط شبکه (Network Only)              | پاسخ JSON با وضعیت `503` و `{ offline: true }` |
| صفحات HTML (`mode === 'navigate'`) | شبکه-اول (Network-First، `no-store`) | پوستهٔ ذخیره‌شده؛ همین‌طور با ۵xx یا ۵ ثانیه بی‌جوابی |
| باندل‌های هش‌شده (`/assets/*`)     | کش-اول؛ همهٔ JS و CSS بیلد (جز بخش مدیریت) هنگام نصب ذخیره می‌شود | همهٔ بخش‌ها باز می‌شوند |
| `manifest.json`                    | شبکه-اول (`no-cache`)                | بازگشت به کش یا `{}`                           |
| مدیا و آیکون‌ها (فونت‌ها محلی‌اند) | Stale-While-Revalidate               | پاسخ از کش + به‌روزرسانی پس‌زمینه              |

### فصل به‌روزرسانی خاموش PWA (`swUpdateManager.ts` و `updateSafety.ts`)

```mermaid
flowchart TD
    DEP["New Deploy (Stamped SW_VERSION)"]
    CHK["Check: Launch / Resume (60s throttle) / Every 15m"]
    WAIT["New SW Installed & Waiting (CHECK_VERSION)"]
    Q1{"waitingBuild == pageBuild?"}
    ACT["SKIP_WAITING silently (No reload)"]
    Q2{"Already reloaded for target in session?"}
    NONE["No Action (Prevent reload loop)"]
    Q3{"Safe? (!in-flight & !form-input & !overlay-open)"}
    Q4{"App Hidden?"}
    SILENT["SKIP_WAITING + Background Reload"]
    Q5{"Just returned untouched / idle 10m / section change after 30m?"}

    DEP --> CHK --> WAIT --> Q1
    Q1 -- "Yes" --> ACT
    Q1 -- "No" --> Q2
    Q2 -- "Yes" --> NONE
    Q2 -- "No" --> Q3
    Q3 -- "No" --> NONE
    Q3 -- "Yes" --> Q4
    Q4 -- "Yes" --> SILENT
    Q4 -- "No" --> Q5
    Q5 -- "Yes" --> SILENT
    Q5 -- "No" --> NONE

```

- **گیت ایمنی (**`updateSafety.ts`**):** بلاکرها: متن نوشته‌شده‌ای که هنوز در فیلدی روی صفحه است یا فیلد پری که خالی شده (`typedText.ts`؛ جعبهٔ جستجو حساب نیست)، فرم dirty (فقط یادداشت روز، تا لحظهٔ ذخیره‌اش)، خروجی در حال انجام، جهش در پرواز (`getRuntimeInFlightCount() > 0`)، فوکوس داخل فیلد متنی (`INPUT`/`TEXTAREA`/`SELECT`/`contenteditable`)، و باز بودن مودال/شیت (`isAnyOverlayOpen()`). صف آفلاین در `localStorage` ذخیره است و بلاکر نیست.
- **حالت توسعه (**`!import.meta.env.PROD`**):** تمام Service Workerها و کش‌های `bushido-*` خودکار پاک می‌شوند تا Vite HMR تمیز بماند.

## ۳. نقشه کد (Code Map)

| بخش                              | مسیر کد                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------- |
| تنظیمات استقرار Vercel و بیلد    | `vercel.json` · `scripts/vercel-build.mjs` · `server.ts`                         |
| Service Worker و مانیفست PWA     | `public/sw.js` · `public/manifest.json`                                          |
| مدیر به‌روزرسانی و گیت ایمنی PWA | `src/shared/pwa/{swUpdateManager,updateSafety,formDrafts,appBuildInfo}.ts`       |
| جبران فایل گمشده و خرابی (ADR-045) | `src/shared/pwa/chunkRecovery.ts` · `src/shared/components/feedback/{lazyView,SectionBoundary,ErrorBoundary}.tsx` · `public/boot-shell.js` |
| بنرهای نصب         | `src/shared/components/pwa/{PwaInstallBanner,IosInstallTip}.tsx` |
| پیکربندی Capacitor (خارج از MVP) | `capacitor.config.json`                                                          |

## ۴. موارد باز و فرض‌ها (Open Questions & Assumptions)

- **آزمون روی گوشی واقعی:** مدل به‌روزرسانی خاموش PWA در ۱۳ سناریو روی Chromium (`scripts/pwa-two-build-repro.mjs`) تأیید شده، اما هنوز روی دستگاه واقعی iOS و Android آزموده نشده است.
- گیت ایمنی علاوه بر فوکوس، in-flight و مودال، فرم dirty سطح صفحه و خروجی در حال انجام را هم ناامن می‌داند. پیش‌نویس‌ها با کلید `bushido_draft:<user>:<entity>` جدا می‌شوند. `/api/` کش نمی‌شود و کش بیلد قبلی در `activate` پاک می‌شود.
- **انتشار استور بومی (Capacitor):** فایل `capacitor.config.json` در ریشه وجود دارد اما انتشار اپلیکیشن بومی خارج از دامنهٔ MVP فعلی است.