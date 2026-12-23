# 🥋 Bushido Discipline OS — سند عملیاتی، توسعه و استقرار

> **نسخه استقرار:** ۳.۱ (MVP: Design System + Bootcamp Monthly)  
> **پشته فنی:** React 19 + Vite + Tailwind CSS + Express (Node.js) + Prisma **۶.۴.۰** / PostgreSQL / In-Memory Fallback · Node **۲۲**  
> **رویکرد داده‌ها:** آفلاین‌محور (Offline-First) با ذخیره‌سازی فوری در `localStorage` و همگام‌سازی ابری  
> **سیستم طراحی:** بستهٔ کامل در `/design-system` (توکن‌ها، کامپوننت‌ها، اسناد ۱–۱۸)

**فهرست کامل مستندات:** [`docs/README.md`](./docs/README.md) · **حقیقت زندهٔ محصول:** [`docs/current/`](./docs/current/) · **هویت محصول:** [`docs/current/product.md`](./docs/current/product.md)

---

## ۱. پیش‌نیازها و راه‌اندازی محلی

### نصب وابستگی‌ها
```bash
npm install
```

Node.js `>=22 <23` (۲۲ LTS) لازم است.

### اجرای تست‌های خودکار
```bash
npm test
```

### بررسی سخت‌گیرانهٔ توکن‌های بصری (سطح MVP)
```bash
npm run lint:design-tokens
npm run lint
```

### اجرای سرور توسعه (Development)
```bash
cp .env.example .env   # در صورت نیاز
npm run dev
```
برنامه روی پورت ۳۰۰۰ اجرا شده و همزمان رابط کاربری (Vite) و API سرور را بالا می‌آورد.

### بیلد پروداکشن
```bash
npm run build
npm start
```

### مایگریشن دیتابیس (اگر PostgreSQL دارید)
```bash
npm run db:migrate:deploy
```
بدون `DATABASE_URL`، سرور روی حافظه/فایل محلی کار می‌کند.

### مسیرهای مهم MVP
- `/battlefield` — میدان نبرد (هستهٔ محصول)
- `/bootcamp` — راهنمای انضباط ماهانه (اشتراک ماهانه)
- `/dashboard` — اتاق فرماندهی
- `/account` — حساب، گذرنامه و فهرست تنظیمات، سوابق، راهنمای انضباط، آشنایی با اپ و پشتیبانی
- سند محدوده: [`docs/current/product.md`](./docs/current/product.md)
- لحن UX: [`docs/current/glossary-copy.md`](./docs/current/glossary-copy.md)

---

## ۲. متغیرهای محیطی (`.env`) و کانفیگ محیط‌ها

پروژه بوشیدو از تفکیک صریح محیط برنامه (`APP_ENV`) با پیش‌فرض‌های امنیتی پشتیبانی می‌کند:
1. **توسعه محلی (`APP_ENV=development`):** تمام قابلیت‌های آزمایشی، شبیه‌سازها و میانبرها فعال هستند.
2. **محیط آزمون (`APP_ENV=test`):** اجرای خودکار تست‌ها و شبیه‌سازهای ایزوله.
3. **محیط تست و استیجینگ (`APP_ENV=staging`):** میانبرهای تستی، ورود سریع و درگاه شبیه‌ساز به صورت پیش‌فرض غیرفعال هستند و تنها در صورت تنظیم صریح `ALLOW_TEST_SHORTCUTS=true` فعال می‌شوند.
4. **پروداکشن عمومی (`APP_ENV=production`):** مصونیت مطلق (Fail-Closed)؛ متغیر `ALLOW_TEST_SHORTCUTS` کاملاً نادیده گرفته می‌شود. میانبرهای تستی، لاگین سریع، دیباگ OTP، سید خودکار کاربران و شبیه‌سازها قفل هستند. کلید `JWT_SECRET` حداقل ۳۲ کاراکتری الزامی است.

| نام متغیر | نوع | شرح و کاربرد |
| :--- | :--- | :--- |
| `APP_ENV` | اختیاری | محیط برنامه: `development`، `test`، `staging`، `production` (در غیاب آن بر اساس `NODE_ENV` تعیین می‌شود). |
| `DATABASE_URL` / `POSTGRES_PRISMA_URL` | اختیاری | آدرس اتصال به PostgreSQL (در صورت عدم تنظیم، از فایل محلی/حافظه استفاده می‌شود). |
| `DIRECT_URL` / `POSTGRES_URL_NON_POOLING` | اختیاری | آدرس مستقیم بدون Connection Pool برای مایگریشن‌های Prisma. |
| `JWT_SECRET` | الزامی در پروداکشن/استیجینگ | کلید امضای توکن‌های نشست احراز هویت (حداقل ۳۲ کاراکتر در پروداکشن و استیجینگ). |
| `ALLOW_TEST_SHORTCUTS` | اختیاری (`true`/`false`) | فعال‌سازی میانبرهای تستی و شبیه‌سازها منحصراً در محیط `staging` (در `production` کاملاً بی‌اثر است). |
| `ENABLE_OTP_DEBUG` | اختیاری (`true`/`false`) | ارسال مقدار کد OTP درون پاسخ API برای تست‌های خودکار (صرفاً در development/staging). |
| `ENABLE_QUICK_LOGIN` | اختیاری (`true`/`false`) | فعال‌سازی دکمه‌های ورود سریع در development/staging. |
| `SUPER_ADMIN_PHONE` / `SUPER_ADMIN_EMAIL` | اختیاری | شماره همراه یا ایمیل مدیر ارشد سیستم. |
| `SUPER_ADMIN_PASS` | اختیاری | کلمه عبور مدیر ارشد سیستم (حداقل ۸ کاراکتر). |
| `ZARINPAL_MERCHANT_ID` | اختیاری | شناسه مرچنت در صورت پیکربندی ارائه‌دهنده درگاه پرداخت زنده. |
| `APP_ORIGIN` | اختیاری | نشانی عمومی محصول؛ نشانی بازگشت درگاه از آن ساخته می‌شود. |
| `CRON_SECRET` | اختیاری | رمز جاروی روزانهٔ پرداخت‌ها؛ خالی یعنی خاموش. |

---

## ۳. شفاف‌سازی در خصوص داده‌های نمونه ۲۴ روزه (Sample Demo Seed)

> ⚠️ **تذکر بسیار مهم برای کاربر و تیم عملیات:**  
> داده‌های نمونه ۲۴ روزه‌ای که در اولین بارگذاری برای حساب مهمان یا کاربر تازه تعریف می‌شوند، **صرفاً یک سناریوی شبیه‌سازی‌شده (Demo Scenario)** جهت نمایش قابلیت‌های ماتریس ۹۰ روزه، تالار رکوردها، نمودار وفاداری و نحوه عملکرد سنسی هوش مصنوعی هستند.  
> 
> - این داده‌ها نباید با دستاورد واقعی کاربر اشتباه گرفته شوند.
> - به محض اینکه کاربر چرخه اختصاصی جدید خود را بسازد یا داده‌ها را بازنشانی کند، روزشمار از صفر و بر اساس تلاش واقعی او محاسبه می‌گردد.
> - موتور ذخیره‌سازی داده‌های واقعی ثبت‌شده توسط کاربر را تحت هیچ شرایطی با داده‌های دمو جایگزین نخواهد کرد.

---

## ۴. استقرار روی Vercel و سرورهای بدون سرور (Serverless)

در محیط‌های سرورلس مانند Vercel:
- اگر پایگاه داده PostgreSQL تنظیم نشده باشد (فقط توسعه و تست)، داده در حافظهٔ فرار است و با هر راه‌اندازی خالی می‌شود؛ تولید بدون پایگاه داده راه نمی‌افتد.
- برای پایداری ۱۰۰٪ داده‌ها در محیط تجاری، توصیه می‌شود متغیر `DATABASE_URL` (مثلاً از دیتابیس رایگان Neon یا Supabase) در تنظیمات پروژه در Vercel قرار گیرد.
- اندپوینت عمومی `/api/health` تنها وضعیت لایونس و زمان سیستم را برمی‌گرداند.
- اندپوینت `/api/admin/diagnostics` (با احراز هویت ادمین) وضعیت کامل قابلیت‌ها، رم و دیتابیس را گزارش می‌دهد.

---

## ۵. راهنمای مایگریشن دیتابیس و عدم استفاده از `accept-data-loss` در بیلد

> ⛔ **قانون حیاتی پایداری داده‌ها (Database Safety Rule):**  
> اجرای دستوراتی مانند `prisma db push --accept-data-loss` یا هرگونه اسکریپت همگام‌سازی ساختار دیتابیس درون فرآیند `build`، `vercel-build` یا خطوط CI/CD **اکیداً ممنوع** است.

### چرا این کار در Build/CI خطرناک است؟
1. **پاک شدن ناخواسته داده‌ها (Data Loss):** پرچم `--accept-data-loss` به Prisma اجازه می‌دهد در صورت تغییر نوع ستون یا حذف فیلد، تمام داده‌های قبلی کاربران در آن ستون یا جدول را بدون هشدار دور بریزد (Drop کند).
2. **شکست بیلد در غیاب دسترسی به شبکه:** در زمان Build روی سرورهای ابری، دسترسی به دیتابیس خارجی الزامی نیست و نباید بیلد نرم‌افزار به پایداری شبکه یا دسترسی به پورت دیتابیس گره بخورد.

### روش استاندارد تغییر Schema و مایگریشن:
- **تولید کلاینت پروداکشن (بدون نیاز به دیتابیس زنده):** در بیلد صرفاً `prisma generate` اجرا می‌شود تا کلاینت تایپ‌سیف تولید گردد.
- **اعمال دستی تغییرات در محیط محلی/استیجینگ:**  
  ```bash
  npm run db:push
  ```
- **مایگریشن کنترل‌شده در پروداکشن:**  
  برای پروداکشن از قابلیت رسمی Prisma Migrate استفاده کنید:
  ```bash
  npx prisma migrate dev --name <migration_name>
  npx prisma migrate deploy
  ```

---

## ۶. مسیریابی کلاینت و مسیرهای مجاز (Client Routing & Canonical Paths)

سامانه بوشیدو از یک روتر بومی و سبک بر بستر History API بدون ریلود کامل صفحه (Client-side Routing) استفاده می‌کند. این سازوکار از کلیدهای Back/Forward مرورگر، ژست‌های سوایپ لبه صفحه در موبایل، میانبرهای PWA (مانند `/` و `/dashboard`) و دیپ‌لینک‌های مستقیم پشتیبانی کامل می‌نماید. مسیرهای ثبت‌شده عبارتند از:
- `/` یا `/battlefield`: میدان نبرد روز جاری و ارزیابی عادات ۵ گانه (مسیر پیش‌فرض `start_url`).
- `/dashboard` (یا نام مستعار `/cycle`): اتاق فرماندهی، ماتریس وفاداری، زنجیره خالص و تحلیل پیشرفت چرخه ۹۰ روزه.
- `/account` (نشانی‌های قدیمی `/more` و `/profile`): حساب. صفحه‌هایش `/settings`، `/help` و `/support`.
- `/archives` (یا `/more/archives` و مسیرهای میراثی `/database` و `/court`): سوابق روزهای گذشته و مرور پایان چرخه. تب پنجم نیست.
- `/admin`: کنسول مدیریت ارشد سامانه (تحلیل‌های رشد، کاربران و اشتراک‌ها).

---

## ۷. اسناد تکمیلی و راهنماهای مرجع

نقطهٔ ورود رسمی و تنها فهرست مستندات: [`docs/README.md`](./docs/README.md). وضعیت فعلی محصول فقط در [`docs/current/`](./docs/current/) است؛ [`docs/archive/`](./docs/archive/) منبع حقیقت نیست.

- **محصول و Offer:** [`docs/current/product.md`](./docs/current/product.md) · [`docs/current/offer.md`](./docs/current/offer.md)
- **رفتار بخش‌ها از دید کاربر:** [`docs/current/flows/`](./docs/current/flows/README.md)
- **قوانین دامنه (امتیاز، زنجیره، چرخه، اهداف):** [`docs/current/domain-rules.md`](./docs/current/domain-rules.md)
- **معماری، داده و API:** [`docs/current/architecture.md`](./docs/current/architecture.md) · [`docs/current/data-model.md`](./docs/current/data-model.md) · [`docs/current/api.md`](./docs/current/api.md) · [`docs/current/offline-sync.md`](./docs/current/offline-sync.md)
- **تست، استقرار و عملیات دیتابیس:** [`docs/current/testing-ci.md`](./docs/current/testing-ci.md) · [`docs/current/deployment-pwa.md`](./docs/current/deployment-pwa.md) · [`docs/current/database-ops.md`](./docs/current/database-ops.md)
- **سنجش و نگهداری داده:** [`docs/current/analytics-kpi.md`](./docs/current/analytics-kpi.md) · [`docs/current/data-retention.md`](./docs/current/data-retention.md)
- **تصمیم‌ها و ADRها (۰۰۱ تا ۰۳۲):** [`docs/decisions/`](./docs/decisions/README.md)
- **سیستم طراحی:** [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) · [`design-system/`](./design-system/README.md)
- **مشارکت و گردش PR:** [`CONTRIBUTING.md`](./CONTRIBUTING.md)
- **امنیت، قواعد عامل و بنچ‌مارک:** [`SECURITY.md`](./SECURITY.md) · [`AGENTS.md`](./AGENTS.md) · [`BENCHMARKS.md`](./BENCHMARKS.md)

بررسی لینک اسناد: `npm run docs:check-links`


