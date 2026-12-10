# 🛠️ کتابچه عملیاتی و دیباگ (Operational Runbook & Troubleshooting)

> **مخاطب:** تیم فنی، DevOps و پشتیبانی سیستم  
> **سامانه:** Bushido Discipline OS

---

## ۱. ارزیابی سلامت و آمادگی سامانه (Health & Readiness Probes)

سرویس‌های پروب در سرور به دو سطح متمایز و تفکیک‌شده برای کنترل ترافیک و استقرار زیرساخت تقسیم شده‌اند:

### ۱. پروب زنده بودن عمومی (`GET /api/health` - Liveness Probe):
این اندپوینت برای مانیتورینگ عمومی و کانتینرها به کار می‌رود و بدون افشای اطلاعات حساس یا پیکربندی دیتابیس، وضعیت سرویس را اعلام می‌کند.
- **در حالت اتصال موفق دیتابیس (Status 200 OK):**
```json
{
  "status": "ok",
  "ready": true,
  "timestamp": "2026-09-20T12:00:00.000Z"
}
```
- **در صورت قطعی دیتابیس در پروداکشن (Status 503 Degraded):**
```json
{
  "status": "degraded",
  "ready": false,
  "timestamp": "2026-09-20T12:00:00.000Z"
}
```

### ۲. پروب آمادگی دروازه ترافیک (`GET /api/ready` یا `/api/readiness` - Readiness Probe):
این اندپوینت به عنوان Deployment Gate و لودبالانسر عمل می‌کند تا از آماده بودن کامل ذخیره‌سازی مطلع شود.
- **در حالت پایدار و آماده (Status 200 OK):**
```json
{
  "status": "ready",
  "ready": true,
  "timestamp": "2026-09-20T12:00:00.000Z"
}
```
- **در صورت عدم دسترسی به دیتابیس پروداکشن (Status 503 Service Unavailable):**
```json
{
  "status": "unavailable",
  "ready": false,
  "code": "SERVICE_UNAVAILABLE",
  "messageFa": "سرویس پایگاه داده در دسترس نیست.",
  "timestamp": "2026-09-20T12:00:00.000Z"
}
```

### ۳. دیاگنوستیک کامل مدیریتی (`GET /api/admin/diagnostics`):
اطلاعات تفصیلی سیستم (حافظه RSS، مشخصات درایور دیتابیس و زمان آپ‌تایم) منحصراً از طریق اندپوینت محافظت‌شده با توکن و نقش Admin در دسترس است و در پروب‌های عمومی فاش نمی‌شود.

---

## ۲. معماری پایداری داده‌ها و تفکیک محیط‌ها (Fail-Closed Persistence Contract)

### محیط عملیاتی (Production):
- **تنها منبع معتبر (Authoritative):** اتصال پایدار PostgreSQL از طریق Prisma Client الزامی است.
- **رفتار Fail-Closed:** در صورت عدم دسترسی به دیتابیس یا خطای مقداردهی اولیه، برنامه هرگز به حافظه موقت (MemoryStore) یا فایل‌های محلی سوییچ **نمی‌کند**.
- **پاسخ به عملیات نوشتن:** هرگونه عملیات وابسته به پایداری (مانند ثبت لاگ روزانه، ساخت دوره یا تغییر اشتراک) در زمان قطعی دیتابیس با خطای کنترل‌شده `503 SERVICE_UNAVAILABLE` رد می‌شود تا از بروز تضاد، از دست رفتن پنهان داده‌ها یا ایجاد توهم موفقیت جلوگیری گردد.
- **وضعیت Readiness:** تا زمان برقراری مجدد اتصال به دیتابیس مرجع، پروب آمادگی وضعیت ۵۰۳ را برمی‌گرداند.

### محیط توسعه و تست (Development & Test):
- برای توسعهٔ محلی و تست‌های ایزوله، حافظهٔ فرار مجاز است و با هر راه‌اندازی خالی می‌شود. فایل JSON (`bushido_local_db.json`) حذف شده است (تصمیم مالک ۸، ADR-027 §۶). برای دادهٔ ماندگار در توسعه `DATABASE_URL` بده.

---

## ۳. سناریوهای عیب‌یابی متداول (Troubleshooting Matrix)

| نشانه / خطا | علت احتمالی | اقدام اصلاحی |
| :--- | :--- | :--- |
| **خطای ۵۰۳ `SERVICE_UNAVAILABLE` روی روت‌های ثبت داده در پروداکشن** | عدم اتصال به پایگاه داده PostgreSQL / Prisma | متغیر `DATABASE_URL` (یا `POSTGRES_PRISMA_URL`) را در تنظیمات Vercel / سرور بررسی کنید. سلامت کلاستر دیتابیس (مانند Neon Postgres) و دسترسی شبکه را ارزیابی نمایید. پروداکشن بر اساس اصل Fail-Closed عمل کرده و به فایل محلی سوییچ نمی‌کند. |
| **دکمه‌های ورود تستی در پروداکشن کار نمی‌کنند** | رفتار کاملاً طبیعی و امنیتی | این ویژگی در پروداکشن (`APP_ENV=production`) به طور مطلق قفل است. در محیط استیجینگ (`APP_ENV=staging`) با تنظیم `ALLOW_TEST_SHORTCUTS=true` فعال می‌شود. |
| **پروب `/api/ready` کد ۵۰۳ می‌دهد** | عدم اتصال دیتابیس یا در حال انجام بودن migration | لاگ‌های Runtime سرور را بررسی کنید و از اتصال کامل دیتابیس اطمینان حاصل فرمایید تا گیت استقرار باز شود. |
| **خطای CORS یا خطای ۵۰۰ در ورود / OTP** | اشتباه در مقدار متغیرهای احراز هویت یا وب‌سرویس پیامک | متغیرهای `JWT_SECRET` و ارائه‌دهنده SMS را در پنل متغیرهای محیطی بررسی و لاگ‌های ردیابی شده را بررسی کنید. |
| **نسخه جدید UI برای کاربر نمایش داده نمی‌شود (کش PWA)** | SW قدیمی هنوز کنترل می‌کند، یا بنر آپدیت به‌خاطر صف آفلاین/گیتینگ گیر کرده | ۱) اپ را ببند و دوباره از آیکون PWA باز کن (SW جدید با self-heal فعال می‌شود؛ اگر صف خالی باشد خودش reload می‌کند). ۲) اگر بنر «نسخهٔ جدید آماده است» هست و دکمه خاکستری است، متن کنارش را بخوان — بعد از همگام‌سازی صف، «به‌روزرسانی» فعال می‌شود. ۳) در صورت گیر ماندن یک‌بار: در مرورگر همان origin را باز کن → DevTools → Application → Service Workers → Unregister، سپس از لینک محصول دوباره نصب کن. جزئیات: [`docs/deployment-pwa.md`](./docs/deployment-pwa.md). |

---

## ۴. ردیابی خطاها و لاگ‌های ساختاریافته سرور (Operational Observability & Runtime Logs)

### شناسه ردیابی درخواست (`X-Request-ID`):
- تمامی پاسخ‌های ارسالی سرور (موفق یا ناموفق) دارای هدر استاندارد `X-Request-ID` با یک مقدار UUID یکتا و غیرقابل دستکاری کلاینت هستند.
- در صورت بروز خطای سمت کاربر یا دریافت گزارش خطا در استیجینگ/پروداکشن ورسل، مقدار هدر `X-Request-ID` را از تب Network یا پیام خطای کلاینت دریافت کنید.
- در پنل **Vercel Runtime Logs**، شناسه `requestId` را جستجو کنید تا رویداد ساختاریافته مربوطه را بلافاصله بیابید.

### فیلدهای ایمن رویدادهای خطای ۵۰۰ (`server_error`):
هر خطای غیرمنتظره سرور به صورت یک خط JSON ساختاریافته ثبت می‌شود:
```json
{
  "event": "server_error",
  "requestId": "550e8400-e29b-41d4-a716-446655440000",
  "method": "POST",
  "path": "/api/cycles",
  "statusCode": 500,
  "errorCode": "INTERNAL_SERVER_ERROR",
  "environment": "staging",
  "timestamp": "2026-09-20T14:22:00.000Z",
  "errorName": "DatabaseError",
  "message": "An unexpected error occurred."
}
```

### اصل مصونیت و عدم ثبت داده‌های حساس (Redaction Invariant):
- بدنه درخواست‌ها (`request body`)، هدرهای کلاینت (`request headers`)، پارامترهای کوئری استرینگ (`query values`) و کوکی‌ها هرگز در لاگ‌ها ثبت نمی‌شوند.
- کلیدهای احراز هویت (`Authorization`، توکن‌های JWT، کوکی‌ها)، کلمات عبور، کدهای OTP، مقادیر `JWT_SECRET`، آدرس‌های اتصال دیتابیس (`DATABASE_URL`) و اطلاعات پذیرنده پرداخت در صورت بروز در متن پیام خطا، به صورت خودکار با برچسب `[REDACTED]` جایگزین می‌شوند.

---

## ۵. راهنمای عملیاتی پایگاه داده و مدیریت مایگریشن‌ها (Database Migration Governance)

### ۵.۱. دستور معتبر و رسمی استقرار شمای دیتابیس (Authoritative Deployment Command):
- دستور استاندارد و معتبر برای اعمال تغییرات شمای پایگاه داده در تمامی محیط‌های مستقر (استیجینگ، پروداکشن، CI):
  ```bash
  npm run db:migrate:deploy
  # یا معادل آن:
  npx prisma migrate deploy
  ```

### ۵.۲. خطوط قرمز و دستورات اکیداً ممنوعه (Strict Prohibitions):
1. **ممنوعیت قطعی `prisma db push` در پروداکشن و استیجینگ:**
   - اجرای `prisma db push` در محیط‌های پروداکشن، استیجینگ یا هر پایگاه داده حاوی اطلاعات واقعی اکیداً ممنوع است. این دستور بدون ثبت تاریخچه در جدول `_prisma_migrations` عمل کرده و خطر تخریب ناخواسته ستون‌ها، از دست رفتن داده‌ها و ایجاد ناهماهنگی (Schema Drift) را به همراه دارد.
2. **ممنوعیت مطلق `prisma migrate reset`:**
   - دستور `prisma migrate reset` دیتابیس را به طور کامل DROP و بازسازی می‌کند. اجرای آن روی هر دیتابیس واقعی، پروداکشن یا استیجینگ ممنوع بوده و موجب نابودی غیرقابل بازگشت داده‌های کاربران می‌شود.
3. **ممنوعیت فلگ‌های پرخطر:**
   - استفاده از فلگ `--accept-data-loss` یا دستورات مخرب دستی (`DROP TABLE`، `TRUNCATE`) بر روی محیط‌های پایدار ممنوع است.

### ۵.۳. پیش‌نیاز الزامی تهیه پشتیبان (Mandatory Backup Prerequisite):
- قبل از اجرای هرگونه عملیات مایگریشن، اعمال اسکریپت یا تغییر در پایگاه داده‌های واقعی، اپراتور موظف است به صورت دستی یک نسخه پشتیبان کامل (Full Logical Dump از طریق `pg_dump` یا Snapshot ابری تاییدشده ارائه‌دهنده مانند Neon / AWS RDS) تهیه و از سلامت فایل پشتیبان اطمینان حاصل نماید.
- *تذکر شفاف:* هیچ اسکریپت یا اتوماسیون داخلی برای بکاپ در مخزن وجود ندارد؛ تهیه نسخه پشتیبان وظیفه مستقیم اپراتور قبل از استقرار است.

### ۵.۴. توالی استاندارد استقرار (Production Deployment Sequence):
1. **بررسی CI و تست محلی:** گذر موفق تمام گام‌های Lint، تست‌های نرم‌افزاری و راستی‌آزمایی دیتابیس یکبارمصرف (`npm run db:migrations:verify`).
2. **تهیه پشتیبان:** ایجاد اسنپ‌شات یا `pg_dump` از دیتابیس پروداکشن.
3. **اعمال مایگریشن‌ها:** اجرای `npm run db:migrate:deploy` با دسترسی امن به `DATABASE_URL`.
4. **استقرار کد برنامه:** انتشار نسخه جدید سرور و فرانت‌اند (Deploy Release).
5. **ارزیابی سلامت و آمادگی (Post-Deploy Verification):**
   - فراخوانی `GET /api/health` و اطمینان از پاسخ `200 OK` با وضعیت `ready: true`.
   - فراخوانی `GET /api/ready` و اطمینان از باز بودن گیت ترافیک (`status: "ready"`).
   - بررسی لاگ‌های سرور برای اطمینان از عدم وجود استثناهای ساختاری.

### ۵.۴.۱. به‌روزرسانی PWA پس از دیپلوی (Client Update Path):
- هر بیلد، `dist/sw.js` و `bushido-build.json` را با build id یکتا مهر می‌زند تا مرورگر بایت‌های SW را عوض‌شده ببیند.
- کلاینت روی open/resume، focus، و هر ۵ دقیقه `registration.update()` می‌زند و stamp را از `/bushido-build.json` می‌خواند.
- SW جدید روی `install` با `skipWaiting` فعال می‌شود (self-heal برای نصب‌های گیرکرده)؛ **reload** فقط وقتی صف آفلاین خالی و فرم/mutation در پرواز نباشد (سقف ۲ تلاش per build).
- **اعمال خاموش** در لحظهٔ امن: تب مخفی، idle تب مرئی، ناوبری SPA، یا بلافاصله بعد از خالی شدن صف در همان تب (پل sync → PWA).
- بنر: وقتی مسدود است دلیل کنار دکمه؛ وقتی آماده است دکمهٔ کهربایی «اعمال نسخه». برای دیپلوی اجباری: `BUSHIDO_FORCE_UPDATE=1` و/یا `BUSHIDO_MIN_CLIENT_BUILD=<id>` تا `forceUpdate` / `minClientBuild` در stamp بیاید.
- `skipWaiting` شرطی (مدل C) عمداً انجام نشد تا self-heal #90 نشکند — توضیح در [`docs/deployment-pwa.md`](./docs/deployment-pwa.md).
- جزئیات و هدرهای کش: [`docs/deployment-pwa.md`](./docs/deployment-pwa.md).

### ۵.۵. رفتار در زمان بروز خطا و استراتژی Roll-Forward:
- در صورت بروز خطا حین مایگریشن، فرآیند استقرار متوقف شده و سیستم بر اساس الگوی Fail-Closed پاسخ `503 SERVICE_UNAVAILABLE` می‌دهد تا از نوشتن داده در شمای ناقص جلوگیری شود.
- هرگز نباید تلاش شود دیتابیس Reset یا بازگردانی تخریبی شود.
- رفع خطا باید از طریق تحلیل لاگ خطا، اصلاح و ایجاد مایگریشن افزایشی جدید (Roll-Forward)، تست کامل آن روی دیتابیس یکبارمصرف محلی و سپس اعمال مجدد `npm run db:migrate:deploy` صورت گیرد.

### ۵.۶. فرآیند پذیرش بیس‌لاین در پایگاه‌های داده موجود (Existing Database Baseline Adoption):
**توجه فوق‌العاده مهم:** اجرای دستور `prisma migrate resolve --applied 20260901_initial_baseline` هرگز گام اول نیست و نباید کورکورانه اجرا گردد. پذیرش بیس‌لاین یک اقدام حساس و نیازمند تایید صریح انسانی است.

#### مراحل گام‌به‌گام و الزامی اپراتور:
1. **گام اول - اجرای اسکریپت بازرسی فقط‌خواندنی (Read-Only Preflight):**
   قبل از هرگونه اقدام، اسکریپت پرفلایت را بر روی دیتابیس مقصد اجرا کنید:
   ```bash
   npm run db:migrations:preflight -- --url "<TARGET_DATABASE_URL>"
   ```
   - این اسکریپت ۱۰۰٪ فقط‌خواندنی است و هیچ داده یا شمایی را تغییر نمی‌دهد.
   - وضعیت ثبت بیس‌لاین، مایگریشن‌های اعمال‌شده، جداول، ستون‌ها، کلیدهای خارجی، قیدها و انحراف شِما (Schema Drift) را گزارش می‌دهد.
   - **شرط توقف (Blocker):** در صورت وجود هرگونه Schema Drift، جداول مفقود، یا تاریخچه نامشخص مایگریشن، فرآیند پذیرش بیس‌لاین **مسدود (BLOCKED)** است و نباید ادامه یابد.

2. **گام دوم - تهیه و راستی‌آزمایی نسخه پشتیبان قابل بازیابی (Verified Restorable Backup):**
   - اپراتور موظف است نسخه پشتیبان کامل (Logical Dump از طریق `pg_dump` یا Snapshot ابری رسمی) تهیه کرده و قابلیت بازیابی آن را به صورت عملی تایید نماید.

3. **گام سوم - بررسی تاریخچه مایگریشن‌ها و تایید صریح انسانی (Human Review & Explicit Approval):**
   - تطابق کامل شِما و تاریخچه مایگریشن‌ها باید توسط مسئول پایگاه داده بازبینی و تایید شود.
   - پذیرش بیس‌لاین به هیچ عنوان به صورت خودکار یا درون کد انجام نمی‌شود.

4. **گام چهارم - ثبت دستی مایگریشن بیس‌لاین:**
   تنها پس از گذر موفق گام‌های ۱ تا ۳، مایگریشن بیس‌لاین را با دستور زیر به عنوان اعمال‌شده علامت‌گذاری نمایید:
   ```bash
   npx prisma migrate resolve --applied 20260901_initial_baseline
   ```

5. **گام پنجم - استقرار مایگریشن‌های معوق (Deploy Pending Migrations):**
   سپس دستور رسمی استقرار را اجرا فرمایید:
   ```bash
   npm run db:migrate:deploy
   ```
   - **نکته:** پیام `No pending migrations to apply` تنها در صورتی نمایش داده می‌شود که هر سه مایگریشن افزایشی بعدی (`20260903_phase2b_otp_persistence`, `20260905_phase4_concurrency_tokens`, `20260905_phase4b_durable_idempotency`) قبلاً روی آن دیتابیس اعمال شده باشند.
   - در صورتی که مایگریشن‌های بعدی هنوز ثبت نشده باشند، دستور `migrate deploy` آن‌ها را به ترتیب و با حفظ یکپارچگی اعمال خواهد کرد.

### ۵.۷. بیانیه عدم دستکاری محیط‌های راه دور (Remote Non-Mutation Declaration):
- **بیانیه شفاف و قطعی:** در طول انجام این تسک، هیچ‌گونه دستور یا مایگریشن علیه دیتابیس‌های ریموت، Vercel، Neon، Supabase یا پروداکشن اجرا نشده است و بیس‌لاین در هیچ محیط ریموت اعمال نگردیده است. تمامی فرآیندها منحصراً در کانتینر ایزوله محلی و بر روی پایگاه‌های داده یکبارمصرف (`disposable`) تست و اعتبارسنجی شده‌اند. هرگونه تغییر در محیط‌های واقعی نیازمند اجرای گام‌به‌گام فرآیند بند ۵.۶ توسط اپراتور انسانی است.

### ۵.۸. فرآیند راستی‌آزمایی دیتابیس یکبارمصرف (Disposable Database Verification):
برای تست ایزوله مایگریشن‌ها بر روی دیتابیس PostgreSQL محلی بدون ریسک به هیچ محیط دیگری:
```bash
# تنظیم متغیر دیتابیس محلی یکبارمصرف و پرچم تایید صریح:
DISPOSABLE_DATABASE_URL="postgresql://postgres:password@localhost:5432/postgres" \
DISPOSABLE_DB_ACKNOWLEDGED="true" \
npm run db:migrations:verify
```
این اسکریپت موارد زیر را به شکل کاملاً خودکار و ایزوله انجام می‌دهد:
- مسدودسازی هرگونه هاست ریموت، پروداکشن، استیجینگ یا کلمات کلیدی ابری (Neon, Vercel, Supabase و...).
- ساخت یک دیتابیس آزمایشی موقت با نام یکتا (`bushido_disposable_*`).
- اجرای اعتبارسنجی `prisma validate`.
- اعمال تمام زنجیره مایگریشن‌ها از صفر با `prisma migrate deploy`.
- بررسی عدم وجود هرگونه انحراف شماتیک (Schema Drift) با `prisma migrate diff`.
- راستی‌آزمایی وجود تمام جداول، Enumها، ستون‌های بازبینی و همزمانی (`revision`, `lastClientOperationId`, `tokenVersion`).
- آزمایش درج رکوردهای مصنوعی، اعتبارسنجی قیدهای یکتایی (`UNIQUE`) و تست حذف آبشاری (`ON DELETE CASCADE`).
- پاکسازی و DROP کامل پایگاه داده یکبارمصرف پس از پایان تست.

---

### ۵.۹. فرآیند رسمی پشتیبان‌گیری و بازیابی داده‌ها (Documented Backup & Restore Procedure):

این فرآیند تضمین می‌کند که داده‌های واقعی و کامل پایگاه داده بدون ریسک از دست رفتن داده (Zero Data Loss)، نشت اطلاعات یا خرابی روابط آبشاری، پشتیبان‌گیری و بازیابی شوند.

#### ۱. پیش‌نیازهای امنیتی قبل از پشتیبان‌گیری (Pre-Backup Safety Preconditions):
- **محیط امن و احراز هویت بدون درز:** دستورات نباید کلمه عبور را در لیست پروسه‌ها (`ps aux`) افشا کنند. پارامترهای دسترسی باید منحصراً از طریق متغیرهای سیستمی استاندارد پُستگرس (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`) تزریق شوند.
- **تایید انسداد ریموت:** هرگز نباید اسکریپت‌های آزمایشی روی دیتابیس اصلی پروداکشن به صورت ناخواسته اجرا شوند.
- **ثبت متادیتا و شمارش سطرها قبل از دامپ:** قبل از تهیه دامپ، تعداد سطرهای تمامی جداول (`User`, `Cycle`, `DailyLog`, `OtpCode`, `Subscription`, `_prisma_migrations`)، تعداد کلیدهای خارجی با قاعده `CASCADE` و قیدهای یکتایی ثبت می‌گردد.

#### ۲. دستور استاندارد تهیه نسخه پشتیبان (Standard Backup Command):
از فرمت استاندارد باینری فشرده سفارشی پُستگرس (`-Fc` یا `--format=custom`) استفاده می‌شود که قابلیت بازرسی فهرست محتوا (TOC) و بازیابی گزینشی را فراهم می‌سازد:
```bash
# تنظیم متغیرهای محیطی نشست:
export PGHOST="127.0.0.1"
export PGPORT="5432"
export PGUSER="postgres"
export PGPASSWORD="<SECURE_PASSWORD>"
export PGDATABASE="<SOURCE_DATABASE_NAME>"

# اجرای دامپ به صورت Safe و بدون انتساب مالکیت (No Owner / No Privileges):
pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="./backups/backup_bushido_$(date +%Y%m%d_%H%M%S).dump" \
  "${PGDATABASE}"
```

#### ۳. راستی‌آزمایی اصالت آرشیو (Archive Verification):
بلافاصله پس از ایجاد آرشیو:
1. **محاسبه چک‌سام SHA-256:**
   ```bash
   sha256sum ./backups/backup_bushido_*.dump
   ```
2. **بازرسی فهرست محتوای آرشیو (Table of Contents / TOC):**
   ```bash
   pg_restore --list ./backups/backup_bushido_*.dump
   ```
   - اطمینان از وجود تمام ۶ جدول (`User`, `Cycle`, `DailyLog`, `OtpCode`, `Subscription`, `_prisma_migrations`).
   - اطمینان از وجود ۴ نوع Enum (`UserRole`, `UserTier`, `DayStatus`, `SubscriptionStatus`).
   - اطمینان از وجود کلیدهای اصلی و شاخص‌ها.

#### ۴. دستور استاندارد بازیابی نسخه پشتیبان (Standard Restore Command):
برای بازیابی بر روی دیتابیس هدف:
```bash
# ساخت دیتابیس تمیز هدف:
psql -h 127.0.0.1 -p 5432 -U postgres -c 'CREATE DATABASE "bushido_target";'

# اجرای بازیابی از آرشیو باینری:
pg_restore \
  --no-owner \
  --no-privileges \
  --dbname="bushido_target" \
  ./backups/backup_bushido_*.dump
```

#### ۵. پروتکل اعتبارسنجی پس از بازیابی و دروازه پذیرش قطعی (Fail-Closed Acceptance Gate):
بازیابی نسخه پشتیبان تحت یک قرارداد قطعی و سخت‌گیرانه (Fail-Closed) ارزیابی می‌شود. هرگونه هشدار، کد خروج غیرصفر در `pg_restore` یا عدم تطابق در هر یک از ۱۴ شاخص اعتبارسنجی، فرآیند را بلافاصله مسدود کرده و مانع از اعلام موفقیت می‌شود:

1. **کد خروج مطلقاً صفر در `pg_restore`:** کد خروج ۱ (حتی هشدارهای ملایم) پذیرفته نیست و فرآیند با شکست متوقف می‌شود.
2. **اعتبارسنجی چک‌سام SHA-256 و اندازه فایل:** قبل از هرگونه ساخت دیتابیس یا بازیابی، هش SHA-256 و اندازه آرشیو محاسبه و با مانیفست مقایسه می‌شود.
3. **اعتبارسنجی فهرست محتوای آرشیو (TOC Inspection):** تمام ۶ جدول الزامی (`User`, `Cycle`, `DailyLog`, `OtpCode`, `Subscription`, `_prisma_migrations`) و ۴ نوع Enum با دستور `pg_restore --list` بررسی می‌شوند.
4. **تطابق ساختاری جداول و مقادیر شمارشی (Tables & Enums Parity):** تمام اشیای دیتابیس بازیابی‌شده بدون کسری تایید می‌گردند.
5. **اعتبارسنجی ۵ رابطه کلید خارجی با حذف آبشاری (ON DELETE CASCADE):**
   - `Cycle.userId -> User.id [CASCADE]`
   - `DailyLog.userId -> User.id [CASCADE]`
   - `DailyLog.cycleId -> Cycle.id [CASCADE]`
   - `OtpCode.userId -> User.id [CASCADE]`
   - `Subscription.userId -> User.id [CASCADE]`
6. **اعتبارسنجی ۵ قید یکتایی الزامی:**
   - `User(email)`
   - `User(phoneNumber)`
   - `DailyLog(cycleId, date)`
   - `DailyLog(userId, date)`
   - `Subscription(authority)`
7. **تطابق کامل تاریخچه مایگریشن‌ها:** تمام مایگریشن‌ها ثبت شده، دارای وضعیت تکمیل‌شده (`finished_at`) بوده و چک‌سام آن‌ها با مانیفست برابر است.
8. **تطابق ۱۰۰٪ شمارش سطرها (Row Count Parity):** بدون کوچک‌ترین اختلاف در سطرهای تک‌تک جداول.
9. **دسته‌بندی صادقانه عدم اتلاف داده‌ها (Honest Parity Classification):**
   - `VERIFIED_ZERO_DATA_LOSS`: اثبات قطعی عدم اتلاف داده‌ها بر اساس مقایسه عمیق رکوردها با دیتابیس منبع زنده یا از طریق دایجست‌های قطعی SHA-256 جداول موجود در مانیفست.
   - `STRUCTURAL_AND_COUNT_PARITY_ONLY`: تطابق شمارش سطرها و ساختار بدون امکان مقایسه عمیق رکوردها (در صورت نبود دیتابیس زنده و نبود دایجست مانیفست). این وضعیت هرگز ادعای Zero Data Loss نمی‌کند.
   - `DATA_DISCREPANCY_DETECTED`: بروز هرگونه اختلاف در تعداد سطرها یا دایجست رکوردها.
   - `VERIFICATION_INCOMPLETE`: لغو یا عدم اتمام فرآیند راستی‌آزمایی.
10. **اجرای موفق بازرسی فقط‌خواندنی (Preflight Assessment Pass):**
    ```bash
    npm run db:migrations:preflight -- --url "postgresql://postgres:...@127.0.0.1:5432/bushido_target"
    ```
    باید وضعیت `ALREADY_BASELINED` و طبقه‌بندی `FULLY_MIGRATED` با ۰ مانع (0 Blockers) تایید گردد.
11. **بررسی عدم انحراف شِما (Zero Drift Check):**
    دستور `prisma migrate diff` باید با کد خروج ۰ بدون هیچ انحرافی خاتمه یابد.
12. **تایید رفتار عملیاتی قیدهای یکتایی:** بروز خطای P2002 در صورت درج ایمیل یا لاگ تکراری.
13. **تایید رفتار عملیاتی حذف آبشاری:** حذف کاربر منجر به پاکسازی کامل دوره‌ها و لاگ‌ها می‌شود.
14. **دروازه پذیرش نهایی (Acceptance Gate):** تابع خالص `assertRestoreAcceptance(report)` در صورت وجود حتی یک مانع، پرتاب خطا (Throw) کرده و هرگز پیام ۱۰۰٪ موفقیت یا ZERO DATA LOSS صادر نمی‌کند.

---

### ۵.۱۰. اسکریپت‌های خودکار راستی‌آزمایی پشتیبان و بازیابی (Automated Verification Scripts):

#### ۱. اسکریپت راستی‌آزمایی پشتیبان (`scripts/backup-verify.ts`):
```bash
npm run db:backup:verify -- \
  --url "postgresql://postgres@127.0.0.1:54332/postgres" \
  --disposable-acknowledged \
  --out "./backups/test_backup.dump"
```
- **اقدامات پیش‌پرواز پشتیبان (Backup Preflight):** قبل از اجرای `pg_dump`، سلامت شِما، انحراف صفر (`prisma migrate diff`)، وجود تمام ۶ جدول و ۴ Enum، تایید ۵ کلید خارجی و ۵ قید یکتایی، و وضعیت `ALREADY_BASELINED` در دیتابیس منبع احراز می‌شود.
- **محاسبه دایجست قطعی رکوردها (Deterministic Record Digests):** دایجست SHA-256 برای رکوردهای هر جدول با ترتیب قطعی کلیدها و شناسه در مانیفست ذخیره می‌شود تا بازیابی‌های مستقل نیز بدون نیاز به اتصال دیتابیس منبع زنده، امکان اثبات `VERIFIED_ZERO_DATA_LOSS` را داشته باشند.

#### ۲. اسکریپت جامع راستی‌آزمایی بازیابی (`scripts/restore-verify.ts`):
```bash
npm run db:restore:verify -- \
  --url "postgresql://postgres@127.0.0.1:54332/postgres" \
  --disposable-acknowledged \
  --e2e
```
- **گاردریل‌های سخت‌گیرانه:**
  - تطبیق هش SHA-256 و اندازه فایل آرشیو با مانیفست قبل از ساخت دیتابیس.
  - رد قطعی بازیابی‌های خارجی بدون مانیفست معتبر.
  - پذیرش انحصاری کد خروج ۰ در `pg_restore`.
  - اعتبارسنجی ۱۰۰٪ دایجست‌ها، اتوپسی‌ها، ساختارهای JSON و تاریخچه‌ها.
  - پاکسازی قطعی تمام دیتابیس‌ها و فایل‌های موقت آزمایشی.

---

### ۵.۱۱. تمایز دیتاست‌های سنتتیک آزمایشی از دیتابیس پروداکشن واقعی:
- **دیتاست‌های محلی:** در فرآیند تست و راستی‌آزمایی (`npm run test` و `restore-verify.ts`)، یک دیتاست مصنوعی و سنتتیک واقع‌گرایانه (شامل کاربران با سطوح مختلف، چرخه‌ها، ساختارهای JSON اتوپسی، کدهای OTP و تراکنش‌های اشتراک) در دیتابیس‌های یکبارمصرف محلی تزریق می‌شود. این داده‌ها صرفاً ساختار، انواع داده و رفتارهای پروداکشن را شبیه‌سازی می‌کنند و حاوی هیچ‌گونه اطلاعات واقعی یا هویتی کاربران پروداکشن نیستند.
- **حفاظت از محیط پروداکشن:** بر اساس سیاست‌های امنیتی و گاردریل‌های سخت‌افزاری اسکریپت‌ها، اتصال به دیتابیس‌های ابری ریموت، دامنه‌های Neon، Supabase یا ارائه‌دهندگان کلود اکیداً مسدود بوده و پشتیبان‌گیری محلی تنها روی آدرس‌های محلی Loopback مجاز است.

---

### ۵.۱۲. محدودیت‌ها و مرزهای اعتبارسنجی محلی (Boundaries & Limitations of Local Verification):
- اعتبارسنجی محلی صحت ساختار باینری، فرمت کاستوم `pg_dump`، تطابق تاریخچه مایگریشن‌ها، حفظ قیدهای کلید خارجی و سلامت دایجست‌های داده را با قطعیت ریاضی ثابت می‌کند.
- این آزمون‌ها عوامل زیرساختی ابری شامل تاخیر شبکه، محدودیت‌های پهنای باند شبکه ارائه‌دهنده، سیاست‌های قفل شیء در زمان طولانی، یا زمان اسنپ‌شات کلاسترهای چند ترابایتی را شبیه‌سازی نمی‌کنند.

---

### ۵.۱۳. خط‌مشی ذخیره‌سازی خارج از سرور و ممانعت از نشت به گیت (Off-Host Storage & Git Leak Prevention):
1. **انتقال به فضای ذخیره‌سازی ایزوله (Off-Host Storage):**
   نسخه‌های پشتیبان پروداکشن به هیچ عنوان نباید به صورت بلندمدت روی هاست برنامه نگهداری شوند. فایل‌های `.dump` و مانیفست‌های متناظر باید بلافاصله پس از ایجاد به مخازن رمزنگاری‌شده خارج از سرور (مانند AWS S3 با Object Lock یا Google Cloud Storage با Bucket Lock) منتقل شوند.
2. **سیاست نگهداری (Retention Policy):**
   حفظ نسخه‌های روزانه به مدت ۳۰ روز، نسخه‌های هفتگی به مدت ۳ ماه، و نسخه‌های ماهانه به مدت ۱ سال توصیه می‌شود.
3. **ممانعت مطلق از نشت به Git (Git Data-Leak Prevention):**
   پوشه `backups/` و تمامی فایل‌های با پسوند `.dump`، `.dump.manifest.json`، `*.manifest.json`، `*.tar` و `*.sql.gz` به طور صریح در فایل `.gitignore` پروژه مستثنی شده‌اند و ردیابی یا کامیت آن‌ها در گیت غیرممکن است. این الزام توسط آزمون‌های رگرسیون تایید می‌گردد.

---

### ۵.۱۴. معماری و گیت‌های خط لوله معتبر CI (Authoritative CI Architecture & Hardened Gates):

خط لوله معتبر GitHub Actions (`.github/workflows/ci.yml`) به همراه تنظیمات Dependabot (`.github/dependabot.yml`) به عنوان تنها مرجع پذیرش تغییرات، اعتبارسنجی یکپارچگی کد و امنیت زنجیره تامین پیکربندی شده است:

1. **رانر ایزوله و قطعی (Deterministic Runner Image):**
   - به منظور جلوگیری از نوسانات ناشی از مهاجرت خودکار `ubuntu-latest` به اوبونتو ۲۶.۰۴، رانر مستقیماً بر روی نسخه پایدار `ubuntu-24.04` پین شده است.
   - راستی‌آزمایی سازگاری با Ubuntu 26.04 به عنوان یک تسک معوق ثبت گردیده است.
2. **پین‌کردن تغییرناپذیر اکشن‌ها (Full Immutable Commit SHA Pinning):**
   - تمامی اکشن‌های گیت‌هاب با هش کامل ۴۰ کاراکتری کامیت و کامنت خوانای نسخه پین شده‌اند (`actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2`، `actions/setup-node@60edb5dd545a775178f52524783378180af0d1f8 # v4.0.2`، `actions/upload-artifact@5d5d22a31266ced268874388b861e4b58bb5c2f3 # v4.3.1`، `actions/dependency-review-action@3b139cfc5fae8b618d3eae3675e383bb1769c019 # v4.5.0`).
   - ران‌تایم اجرایی پروژه و تست‌ها به صورت صریح بر روی Node.js 22 LTS با قرارداد `engines` در `package.json` (`>=22.0.0 <23.0.0`) و `node-version: 22` در CI قفل گردیده است. مهاجرت به Node.js 24 همچنان معوق است تا وقتی که روی CI بدون ریسک اضافه سبز باشد.
3. **حداقل دسترسی‌های امنیتی (Least-Privilege Permissions):**
   - تمامی ورک‌فلوها دارای `permissions: contents: read` هستند و دسترسی `pull-requests: write` منحصراً به گیت بررسی وابستگی‌ها در PRها تخصیص یافته است.
4. **گیت‌های هفت‌گانه اجباری پذیرش (Authoritative Acceptance Gates):**
   - هر ۷ گیت زیر بدون هیچ‌گونه دور زدن شرطی یا `continue-on-error` اجرا می‌شوند:
     ۱. `npm ci`
     ۲. `npm audit --audit-level=high` (مسدودکننده آسیب‌پذیری‌های High و Critical)
     ۳. `npm run lint`
     ۴. `npm test`
     ۵. `npm run build`
     ۶. `npm run db:migrations:verify`
     ۷. `npm run db:restore:verify -- --url "$DISPOSABLE_DATABASE_URL" --disposable-acknowledged --e2e`
5. **حاکمیت وابستگی‌ها و بازبینی Pull Request:**
   - فرآیند بررسی وابستگی‌ها (`dependency-review-action`) روی کلیه PRها برای ممانعت از ورود پکیج‌های ناامن فعال است.
   - مانیتورینگ هفتگی وابستگی‌ها از طریق Dependabot برای اکوسیستم‌های `npm` و `github-actions` بدون قابلیت Auto-Merge تنظیم شده است.
6. **ثبت آرتیفکت‌های تشخیصی (`ci-diagnostics`):**
   - خط لوله در پوشه `ci-diagnostics` تمامی لاگ‌ها و متادیتا را به همراه سانسور خودکار رمزهای عبور و توکن‌ها ذخیره و آپلود می‌نماید:
     - `metadata.txt`, `environment.txt`, `changed-files.txt`
     - `npm-ci.log`, `audit.log`, `lint.log`, `test-full.log`, `test-failures.log`, `test-summary.txt`
     - `build.log`, `migration.log`, `restore.log`
7. **وضعیت اتوماسیون ساخت اندروید (Android APK Automation Status = DEFERRED):**
   - به دلیل عدم وجود درخت پروژه رهگیری‌شده نیتیو اندروید (`android/`) در مخزن، ورک‌فلو `build-apk.yml` حذف و وضعیت اتوماسیون APK به حالت **DEFERRED** منتقل شد. این ورک‌فلو تنها زمانی مجدداً ایجاد خواهد شد که ساختار نیتیو `android/` و وابستگی‌های قطعی آن در مخزن مستقر گردند.
8. **آیتم‌های معوق غیرمسدودکننده سخت‌سازی زنجیره تامین (Non-blocking Deferred Hardening Items):**
   - موارد زیر به عنوان اقلام معوق و غیرمسدودکننده ثبت شدند (هیچ ادعایی مبنی بر پیاده‌سازی آن‌ها در فاز فعلی وجود ندارد):
     - SBOM (Software Bill of Materials)
     - Artifact Attestation
     - Ubuntu 26.04 compatibility
     - Node.js 24 project-runtime migration
     - Android APK automation after the tracked android/ project exists
     - controlled future GitHub Actions upgrades

---

## ۶. وضعیت نقشه راه و فازهای مهندسی (Engineering Roadmap Status)

| فاز | عنوان رسمی (Canonical Title) | وضعیت | جزئیات و دستاوردهای اعتبارسنجی‌شده |
| :--- | :--- | :---: | :--- |
| **Phase 2C.1** | Migration Integrity & Fresh Database Bootstrap | **CLOSED** | ارزیابی پیش‌پرواز و راستی‌آزمایی مایگریشن‌های دیتابیس یکبارمصرف تکمیل و با تست‌های ایزوله تثبیت شد. |
| **Phase 2C.2** | Backup, Restore & Recovery Proof | **CLOSED** | اعتبارسنجی قطعی پشتیبان‌گیری و بازیابی با اثبات عدم اتلاف داده (`VERIFIED_ZERO_DATA_LOSS`) با موفقیت بسته شد. |
| **Phase 2C.3** | CI Quality Gates & Protected Main | **CLOSED** | **آیتم‌های تکمیل و تایید شده:** خط لوله معتبر CI سبز و پایدار است، آزمون‌های کامل با صفر پرش و شکست پاس شدند، بیلد و لینت تایید شدند، مایگریشن و بازیابی دیتابیس موفق بودند، خط لوله موقت حذف شد، رانر روی `ubuntu-24.04` پین گردید، اکشن‌ها با هش‌های معتبر پین شدند، ران‌تایم پروژه روی Node.js 20 حفظ شد، آرتیفکت‌های `ci-diagnostics` فعال و سانسور اسرار اعمال شد.<br>**تصمیم شاخه محافظت‌شده:** وضعیت Protected Main به منظور سازگاری با فرآیند مستقیم کامیت و پوش (Direct-Push Compatibility) به عنوان **DEFERRED** تعیین و فاز بسته شد. |
| **Phase 2C.4** | Data Retention, Account Deletion & Cascade Safety | **CLOSED FOR CURRENT SCOPE** | **قرارداد فاز 2C.4A بسته شد:** سند جامع سیاست نگهداری داده‌ها، حذف حساب کاربری و مصونیت آبشاری تدوین و تثبیت شد (`docs/DATA_RETENTION_AND_ACCOUNT_DELETION.md`). قراردادهای امنیتی، عدم امکان حذف ادمین ارشد، مصونیت سشن‌های شبیه‌سازی‌شده، پاکسازی کامل کلاینت و جلوگیری از احیای داده‌های آفلاین قفل شدند.<br>**وضعیت تصمیم مالی و پیاده‌سازی:** Financial retention policy = OPEN DECISION (دوره نگهداری لاگ‌های پرداخت اشتراک نیازمند تصمیم حقوقی/مالی است؛ کسکید فعلی `Subscription` دست‌نخورده باقی می‌ماند). Account deletion implementation = DEFERRED (پیاده‌سازی ترنزکشن سرور 2C.4B و تست‌های E2E 2C.4D به فازهای پس از تصمیم‌گیری مالی موکول شد). |
| **Phase 2C.5** | Operational-Failure Invariant Audit | **CLOSED** | ممیزی کامل پوشش خطاهای عملیاتی و ماتریس ۱۵ گانه شکست با موفقیت انجام شد: تمام ۱۵ قاعده قطعی عدم شکست (صداقت در خطای شبکه، پایداری صف آفلاین، هرزروی و تکرارناپذیری، رفتار Fail-Closed دیتابیس، بازگشت خطای ذخیره‌سازی، ایزولاسیون فساد صف، توقف امن احراز هویت، ایمنی تغییر اکانت، ایمنی از دست رفتن قفل، کنترل تایم‌اوت پرداخت، مدیریت پرداخت مبهم، اثبات سروری فعال‌سازی VIP، ایمنی در خطای پیامک، رد خرابی بازیابی و سانسور اسرار دیاگنوستیک) مستند و در تست‌های ایزوله تایید گردیدند. |
| **Phase 2C.6** | Dependency and Supply-Chain Hardening | **CLOSED** | **وضعیت فاز:** فاز رسماً بسته شد (**CLOSED**). الزامات اصلی شامل الزام قطعی `npm ci`، پایداری `package-lock.json`، قرارداد `engines` برای Node.js 20، پین کردن کامل هش‌های ۴۰ کاراکتری اکشن‌های `ci.yml`، حداقل دسترسی‌ها، حاکمیت هفتگی Dependabot، گیت مسدودکننده آسیب‌پذیری‌های بالا با `npm audit`، گیت بررسی وابستگی‌های PR، حذف ورک‌فلو نامعتبر APK اندروید تا زمان استقرار `android/`، و تثبیت تست‌های رگرسیون زنجیره تامین تایید شدند.<br>**آیتم‌های معوق غیرمسدودکننده (Non-blocking Deferred Hardening Items):** ۱. SBOM، ۲. Artifact Attestation، ۳. Ubuntu 26.04 compatibility، ۴. Node.js 24 project-runtime migration، ۵. Android APK automation after the tracked android/ project exists، ۶. controlled future GitHub Actions upgrades (هیچ ادعایی مبنی بر پیاده‌سازی این موارد وجود ندارد). *(تاریخچه گذار: Phase 2C.6 \| **IN PROGRESS** -> **CLOSED**)* |
| **Phase 2D** | Architecture Decomposition & Maintainability | **READY TO START** | آماده شروع (**READY TO START**). تفکیک ساختاری و شکستن فایل‌های بزرگ سیستم (`src/App.tsx`، `server.ts`، `BattlefieldView.tsx`) جهت افزایش نگهداشت‌پذیری پس از تکمیل فازهای زیرساخت و زنجیره تامین در صف آغاز قرار گرفت. *(تاریخچه گذار: Phase 2D \| **NOT STARTED** -> **READY TO START**)* |

---

## ۷. فلگ‌های محصول، مایگریشن حلقهٔ انضباط، و rollback (S5)

### ۷.۱ فلگ‌ها (`src/config/featureFlags.ts`)

| فلگ | env | پیش‌فرض prod/staging | خاموش کردن |
|---|---|---|---|
| `goals` | `FEATURE_FLAG_GOALS` | ON (پس از S4) | `false` → مخفی شدن `/goals` و بلوک امروز؛ داده دست‌نخورده |
| `goalHierarchy` | `FEATURE_FLAG_GOAL_HIERARCHY` | ON | `false` → UI والد/فرزند محدود |
| `habitBank` | `FEATURE_FLAG_HABIT_BANK` | ON | `false` → فقط عادت سفارشی |
| `weeklyReview` | `FEATURE_FLAG_WEEKLY_REVIEW` | ON | `false` → کارت هفتگی مخفی |
| `cycleLength30` | `FEATURE_FLAG_CYCLE_LENGTH_30` | ON | `false` → فقط ۹۰ در ساخت چرخه |
| `analyticsEvents` | `FEATURE_FLAG_ANALYTICS_EVENTS` | ON | `false` → ingest رویدادها ۲۰۴/رد |

توسعه/تست: همه ON مگر env صریح `false`. کلاینت فلگ را از `/api/auth/me` می‌گیرد.

### ۷.۲ مایگریشن‌های افزودنی مرتبط

```
20261210_s1_product_events_analytics_opt_out
20261210_s2_cycle_length_meaning_review
20261210_s3_goals_habits_checkins
```

استقرار: `npm run db:migrate:deploy` (یا `prisma migrate deploy`). تأیید: `npm run db:migrations:verify`.  
S5 KPI و undo چک‌این **مدل جدید ندارند** (فقط خواندن جداول + DELETE روی `GoalCheckin`).

### ۷.۳ Rollback سریع

| سطح | اقدام |
|---|---|
| UI Goals / بانک / مرور | فلگ مربوطه را `false` کن — داده و مایگریشن دست‌نخورده می‌مانند |
| رویدادها | `FEATURE_FLAG_ANALYTICS_EVENTS=false` یا `analyticsOptOut` کاربر |
| حذف بدهی (S2b) | فقط با `git revert` PR مربوط (ستون‌های DB عمداً مانده‌اند) |
| مایگریشن | برگشت schema با migrate down پشتیبانی نمی‌شود؛ rollback محصولی = فلگ OFF + در صورت نیاز revert کد |

KPI ادمین: `GET /api/admin/discipline-kpis?range=7d|30d|90d|1y|all` داخل تب analytics موجود؛ تب چهارم نسازید.

---

## ۸. اهداف و بهینه‌سازی‌های آینده [هدف آینده]

- [هدف آینده] لایه Web Push / یادآور — طرح S6 در `docs/plans/notifications.md`؛ اجرا فقط پس از تأیید سامان (پیشنهاد MVP: یادآور شبانگاهی میدان + مرور هفتگی، نه تهدید استریک).
- [هدف آینده] مهاجرت کامل وب‌سوکت برای همگام‌سازی لحظه‌ای چنددستگاهی در سطح حساب‌های VIP.
