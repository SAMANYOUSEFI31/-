# عملیات پایگاه داده، مایگریشن و بکاپ (Database Ops SSOT)

> **آخرین هم‌ترازی با کد:** ۱ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۲ ([ADR-043](../decisions/043-postgres-aggregates-and-scale.md)) · پیش از آن ۲۹ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۲۰ (تأییدشده مستقیم از `scripts/backup-verify.ts`، `scripts/restore-verify.ts`، `scripts/preflight-assessment.ts` و `scripts/verify-migrations.ts`)
>
> **منبع حقیقت برای:** حاکمیت مایگریشن‌ها، پذیرش بیس‌لاین، گاردریل‌های دیتابیس یکبارمصرف، فرآیند رسمی بکاپ/بازیابی و عیب‌یابی دیتابیس.
>
> **آنچه در این سند نیست:** ساختار جداول و فهرست مایگریشن‌ها (`data-model.md`)، استقرار Vercel و PWA (`deployment-pwa.md`) و قرارداد حقوقی حذف حساب (`data-retention.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **تنها دستور مجاز استقرار شِما:** در تمام محیط‌های مستقر (استیجینگ، پروداکشن، CI) منحصراً دستور `npm run db:migrate:deploy` (`npx prisma migrate deploy`) مجاز است.
2. **خطوط قرمز مطلق روی دیتابیس واقعی:** اجرای `prisma db push`، `prisma migrate reset`، فلگ `--accept-data-loss` یا دستورات مخرب دستی (`DROP TABLE` / `TRUNCATE`) روی محیط‌های حاوی دادهٔ واقعی اکیداً ممنوع است.
3. **پیش‌نیاز الزامی بکاپ دستی:** هیچ اتوماسیون بکاپ داخلی برای پروداکشن در مخزن وجود ندارد؛ پیش از هر مایگریشن روی محیط واقعی، تهیهٔ بکاپ کامل (`pg_dump` یا Snapshot ابری) بر عهدهٔ اپراتور است.
4. **استراتژی Roll-Forward:** برگشت شِما با `migrate down` پشتیبانی نمی‌شود؛ در صورت خطا، استقرار متوقف می‌شود (`503 SERVICE_UNAVAILABLE`) و اصلاح از طریق مایگریشن افزایشی جدید انجام می‌گیرد.
5. **ممانعت از نشت بکاپ به Git:** پوشهٔ `backups/` و پسوندهای `.dump`، `*.manifest.json`، `.tar` و `.sql.gz` در `.gitignore` قفل شده‌اند و بکاپ‌های پروداکشن باید بلافاصله به فضای رمزنگاری‌شدهٔ خارج از سرور (Off-Host) منتقل شوند.

## ۲. وضعیت فعلی (Current State)

### توالی استاندارد استقرار و بازیابی

```mermaid
flowchart TD
    CI["1. Local & CI Verification (db:migrations:verify)"]
    BKP["2. Manual Operator Backup (pg_dump -Fc / Cloud Snapshot)"]
    DEP["3. Deploy Migrations (npm run db:migrate:deploy)"]
    REL["4. Release App Code (Vercel / Server)"]
    CHK["5. Verify Probes (GET /api/health & GET /api/ready -> 200)"]
    FAIL{"Migration Failed?"}
    RF["Stop Release (Fail-Closed 503) -> Roll-Forward Fix"]

    CI --> BKP --> DEP --> FAIL
    FAIL -- "No" --> REL --> CHK
    FAIL -- "Yes" --> RF

```

### پذیرش بیس‌لاین در دیتابیس موجود (فقط با تأیید انسانی)

1. اجرای بازرسی فقط‌خواندنی: `npm run db:migrations:preflight -- --url "<TARGET_DATABASE_URL>"` (در صورت وجود Schema Drift یا مانع، فرآیند مسدود است).
2. تهیه و راستی‌آزمایی بکاپ قابل بازیابی.
3. بررسی تاریخچه و تأیید صریح انسانی.
4. ثبت دستی بیس‌لاین: `npx prisma migrate resolve --applied 20260901_initial_baseline`.
5. اجرای مایگریشن‌های معوق با `npm run db:migrate:deploy`.

*(نکتهٔ ویژهٔ Staging بدون دادهٔ واقعی: در صورت بروز خطای* `P3005`*، طبق تصمیم مالک #۱۹ می‌توان با* `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` *در Neon SQL Editor و سپس Redeploy وضعیت را تمیز کرد.)*

### راستی‌آزمایی خودکار روی دیتابیس یکبارمصرف (`backup-verify.ts` و `restore-verify.ts`)

- **گاردریل‌های سخت‌گیرانه (**`assertSafety`**):** هر دو اسکریپت در صورت وجود `NODE_ENV=production`، `APP_ENV=production|staging`، `VERCEL=1`، نبود فلگ صریح `--disposable-acknowledged` (یا `DISPOSABLE_DB_ACKNOWLEDGED=true`)، هاست غیرمحلی (به‌جز `localhost`/`127.0.0.1`/`::1`) یا کلمات کلیدی ابری (`neon.tech`، `supabase`، `vercel`، `liara`، `render`، `aws`، `rds`، `prod`، `stage` و...) بلافاصله با `SAFETY_VIOLATION` متوقف می‌شوند.
- **راستی‌آزمایی بکاپ (**`backup-verify.ts`**):** پیش از `pg_dump` پیش‌پرواز را اجرا می‌کند (`ALREADY_BASELINED` + `ZERO_DRIFT`)، دایجست SHA-256 قطعی رکوردها را می‌سازد، `pg_dump --format=custom` را بدون shell interpolation اجرا می‌کند، TOC را با `pg_restore --list` چک می‌کند و مانیفست `.manifest.json` می‌نویسد.
- **سید بازیابی همهٔ ستون‌ها را پر می‌کند:** ستونی که در همهٔ ردیف‌ها `NULL` باشد بی‌دلیل برابر درمی‌آید. `assertSeedFillsEveryColumn` برای هر ستون اختیاری دست‌کم یک مقدار می‌خواهد، پس ستون تازه بدون سید CI را قرمز می‌کند.
- **راستی‌آزمایی بازیابی (**`restore-verify.ts`**):** آرشیو را با SHA-256 و اندازه تطبیق می‌دهد، در دیتابیس موقت `bushido_restore_*` بازیابی می‌کند (فقط کد خروج `0` مجاز است)، تطابق جداول، Enumها، کلیدهای خارجی قرارداد (`CASCADE` برای دادهٔ تمرین و `SET NULL` برای `Subscription.userId`)، قیدهای یکتا، مایگریشن‌ها، شمارش سطرها، دایجست رکوردها (`VERIFIED_ZERO_DATA_LOSS`)، `prisma migrate diff` و تست‌های رفتاری (`P2002`، `CASCADE` دادهٔ تمرین، و `SET NULL` برای `Subscription.userId`) را ارزیابی کرده و دیتابیس موقت را پاک می‌کند.

### فرآیند رسمی بکاپ و بازیابی دستی (`pg_dump` / `pg_restore`)

- **بکاپ امن (تزریق رمز از طریق** `PGPASSWORD`**):**
  ```
  pg_dump --format=custom --no-owner --no-privileges \
    --file="./backups/backup_bushido_$(date +%Y%m%d_%H%M%S).dump" \
    "${PGDATABASE}"

  ```
- **راستی‌آزمایی آرشیو:** بررسی هش `sha256sum` و فهرست محتوا با `pg_restore --list`.
- **بازیابی:**
  ```
  pg_restore --no-owner --no-privileges --dbname="bushido_target" ./backups/backup_bushido_*.dump

  ```
- **سیاست نگهداری پیشنهادی بکاپ‌ها:** روزانه ۳۰ روز · هفتگی ۳ ماه · ماهانه ۱ سال (در فضای رمزنگاری‌شدهٔ خارج از سرور).

### ماتریس عیب‌یابی سریع دیتابیس و سرور

| نشانه / خطا                               | علت محتمل                                           | اقدام اصلاحی                                                                                                              |
| ----------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `503 SERVICE_UNAVAILABLE` **در پروداکشن یا staging** | قطعی یا نبود `DATABASE_URL` / `POSTGRES_PRISMA_URL` | بررسی متغیرهای محیطی و سلامت کلاستر Neon/PostgreSQL. هر جا `requiresDurableDatabase()` درست است (`NODE_ENV=production` یا `APP_ENV` = `production`/`staging`/نامعتبر) سرور به حافظهٔ موقت سقوط نمی‌کند؛ با Prisma فعال، خطای Prisma در هر محیطی بالا می‌رود (فاز ۲A). |
| **پروب** `/api/ready` **کد ۵۰۳ می‌دهد**   | دیتابیس آماده نیست یا مایگریشن ناتمام است           | بررسی لاگ‌های Runtime با `X-Request-ID` و تکمیل `db:migrate:deploy`.                                                      |
| **خطای** `500` **غیرمنتظره**              | استثنای داخلی سرور                                  | جستجوی `requestId` (از هدر `X-Request-ID`) در لاگ‌های ساختاری JSON (اسرار و توکن‌ها به‌صورت `[REDACTED]` سانسور شده‌اند). |

## ۳. نقشه کد (Code Map)

| بخش                                 | مسیر کد                                                                                                                                 |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| اسکیما و مایگریشن‌ها                | `prisma/schema.prisma` · `prisma/migrations/`                                                                                           |
| اسکریپت‌های پرفلایت، بکاپ و بازیابی | `scripts/backup-verify.ts` · `scripts/restore-verify.ts` · `scripts/preflight-assessment.ts` · `scripts/preflight-existing-database.ts` |
| پروب‌های سلامت و آمادگی             | `server/routes/health.routes.ts`                                                                                                        |
| لاگ ساختاری خطاها و سانسور اسرار    | `server/middleware/security.ts`                                                                                                         |

## ۴. موارد باز و فرض‌ها (Open Questions & Assumptions)

- **پوشش سید آزمایشی در** `restore-verify.ts`**:** تابع `seedRealisticProductionData` فعلاً فقط ۵ جدول اولیه (`User`، `Cycle`، `DailyLog`، `OtpCode`، `Subscription`) را سید می‌کند و جداول جدیدتر (`Goal*`، `Review`، `BootcampProgress`، `ProductEvent`) را پر نمی‌کند؛ همچنین در لاگ چاپی آن رشتهٔ `/6 unique contracts` به‌صورت ثابت نوشته شده است.
- **مرز آزمون محلی:** اسکریپت‌های `backup-verify` و `restore-verify` صحت باینری، دایجست‌ها و کلیدهای خارجی را روی دیتابیس محلی ثابت می‌کنند، اما تأخیر شبکهٔ ابری یا قفل‌های دیتابیس چندترابایتی را شبیه‌سازی نمی‌کنند.