# لایهٔ فروش، اشتراک و دسترسی (Offer SSOT)

> **آخرین هم‌ترازی با کد:** ۲۳ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۱۴ (تأییدشده از `src/config/plans.ts`، `server/routes/payment.routes.ts`، `server/routes/bootcamp.routes.ts`، `server/payment/*` و `server/db/subscriptions.ts`)
>
> **منبع حقیقت برای:** تفکیک Offer از Product، کاتالوگ پلن‌ها و قیمت‌ها، منطق دسترسی راهنمای ماهانه/VIP و قرارداد تجاری پرداخت.
>
> **آنچه در این سند نیست:** هویت و حلقهٔ هستهٔ محصول (`product.md`)، جزئیات اندپوینت‌های HTTP (`api.md`) و تصمیم حقوقی نگهداری سوابق مالی پس از حذف حساب (`data-retention.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **تفکیک کامل از هسته (**`ADR-004`**):** انقضا یا نداشتن اشتراک هرگز ثبت روزانه، چرخه، اهداف یا مرورها را قفل نمی‌کند.
2. **هویت دیجیتال ماهانه:** راهنمای دیجیتال به‌عنوان اشتراک ماهانه عرضه می‌شود؛ هویت «کوهورت ۲۱ روزه»، اقتصاد جون/دونیت و داوری گروهی تلگرام به اپ منتقل نمی‌شود. تعداد درس‌ها داده‌محور از برنامه خوانده می‌شود.
3. **مرجعیت مطلق سرور در قیمت و پلن:** مبلغ تراکنش منحصراً از کاتالوگ سرور خوانده می‌شود؛ هرگونه مغایرت مبلغ ارسالی کلاینت با خطای `400 AMOUNT_MISMATCH` رد می‌شود.
4. **ایمنی مالی و Fail-Closed در پروداکشن:**
   - در محیط `production` (یا `APP_ENV` نامعتبر)، آداپتور شبیه‌ساز هرگز برگردانده نمی‌شود؛ در غیاب درگاه واقعی، پرداخت با `503 PAYMENT_UNAVAILABLE` متوقف می‌شود.
   - تغییر وضعیت تراکنش یک ماشین وضعیت بسته است: `PENDING → SUCCESS` یا `PENDING → FAILED`. وضعیت‌های نهایی برگشت‌ناپذیرند و تکرار تأیید تراکنش موفق ایدمپوتنت است (اشتراک دو بار تمدید نمی‌شود).
   - خطای شبکه، تایم‌اوت یا پاسخ مبهم درگاه در مرحلهٔ `verify` هرگز تراکنش را `FAILED` نمی‌کند و VIP فعال نمی‌کند؛ تراکنش در وضعیت `PENDING` می‌ماند.
   - تکمیل تراکنش و ارتقای دسترسی کاربر در یک تراکنش اتمیک دیتابیس (`prisma.$transaction`) انجام می‌شود و خطاهای Prisma هرگز بی‌صدا به حافظهٔ موقت سقوط نمی‌کنند.
5. **شفافیت پرداخت بازار ایران:** ارز تومان (IRR/Toman) و مدل تمدید دستی و پیش‌پرداخت است (بدون برداشت خودکار دوره‌ای).

## ۲. وضعیت فعلی (Current State)

### کاتالوگ پلن‌های فعال در کد (`src/config/plans.ts`)

| شناسهٔ پلن (`planId`) | عنوان در کد                                   | رده (`tier`)  | مدت     | قیمت فعلی در کد (تومان) |
| --------------------- | --------------------------------------------- | ------------- | ------- | ----------------------- |
| `bootcamp_monthly`    | اشتراک ماهانه راهنمای بوشیدو *(پیشنهاد اصلی)* | `bootcamp`    | ۳۰ روز  | ۲۴۹٬۰۰۰                 |
| `samurai_90days`      | فصل ۹۰ روزه سامورایی VIP                      | `vip_samurai` | ۹۰ روز  | ۱۹۹٬۰۰۰                 |
| `samurai_annual`      | عضویت سالانه بوشیدو                           | `vip_samurai` | ۳۶۵ روز | ۵۹۰٬۰۰۰                 |

### منطق ارزیابی دسترسی راهنمای ماهانه (`/bootcamp`)

```mermaid
flowchart TD
    START["Check User Entitlement"] --> Q1{"Active VIP? (isVip & valid vipExpiresAt)"}
    Q1 -- "Yes" --> ENT["ENTITLED (Full Access + Sync + Offline Cache)"]
    Q1 -- "No" --> Q2{"bootcampExpiresAt in future?"}
    Q2 -- "Yes" --> ENT
    Q2 -- "No" --> Q3{"Expired within last 3 days? (Grace Period)"}
    Q3 -- "Yes" --> GRACE["GRACE (Read-Only Access)"]
    Q3 -- "No" --> PREV["PREVIEW_ONLY (Day 1 + Rules)"]

```

### ماشین وضعیت تراکنش پرداخت

```mermaid
stateDiagram-v2
    [*] --> PENDING: POST /api/payment/request
    PENDING --> SUCCESS: Provider confirmed + valid refId (Atomic TX)
    PENDING --> FAILED: Definitive non-retryable rejection
    PENDING --> PENDING: Network / Timeout / Ambiguous error (503)
    SUCCESS --> SUCCESS: Repeat verify (Idempotent, HTTP 200 status 101)
    FAILED --> [*]
    SUCCESS --> [*]

```

### معماری درگاه پرداخت (Provider-Neutral)

- **جداسازی ارائه‌دهنده:** لایهٔ پرداخت پشت رابط خنثی `PaymentGatewayAdapter` قرار دارد تا تغییر ارائه‌دهنده به هستهٔ برنامه نشت نکند.
- **محیط‌های غیراصیل:** در `development` و `test` (و در `staging` فقط با فعال بودن میانبرها)، `ProviderNeutralSimulatorAdapter` فعال است.
- **مرز مالکیت و شواهد:** مالکیت تراکنش هنگام `verify` چک می‌شود (کاربر فقط می‌تواند تراکنش خودش را تأیید کند) و وجود `refId` معتبر از درگاه برای فعال‌سازی دسترسی الزامی است.
- **آفلاین:** پرداخت فقط آنلاین انجام می‌شود و هرگز وارد صف آفلاین نمی‌شود.

## ۳. نقشه کد (Code Map)

| بخش                                       | مسیر کد                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| کاتالوگ پلن‌ها (منبع مشترک کلاینت و سرور) | `src/config/plans.ts` · `server/config/plans.ts`                                   |
| روت‌های پرداخت و راهنمای ماهانه           | `server/routes/payment.routes.ts` · `server/routes/bootcamp.routes.ts`             |
| آداپتور، ماشین وضعیت و منطق تمدید         | `server/payment/adapter.ts` · `transitions.ts` · `renewal.ts` · `types.ts`         |
| تراکنش اتمیک اشتراک و اعمال دسترسی        | `server/db/subscriptions.ts` · `server/bootcamp/store.ts`                          |
| رابط کاربری پرداخت و راهنمای ماهانه       | `src/features/payment/PaymentModal.tsx` · `src/features/bootcamp/BootcampView.tsx` |
| محاسبهٔ دسترسی و کش آفلاین راهنما         | `src/features/bootcamp/entitlement.ts` · `bootcampOfflineCache.ts`                 |
| محتوای برنامه (نام فایل میراثی)           | `src/features/bootcamp/content/guide21.ts`                                         |

## ۴. موارد باز، فرض‌ها و ناهماهنگی‌های کشف‌شده (Open Questions & Discrepancies)

1. **ناهمخوانی قیمت‌گذاری (نیاز به تصمیم فوری مالک):** در کد فعلی (`src/config/plans.ts`)، پلن ۳۰ روزهٔ راهنما (`bootcamp_monthly` = ۲۴۹٬۰۰۰ تومان) از پلن ۹۰ روزهٔ VIP (`samurai_90days` = ۱۹۹٬۰۰۰ تومان) گران‌تر است، در حالی که پلن VIP خودش راهنمای ماهانه را هم برای ۹۰ روز باز می‌کند.
2. **مغایرت کپی کد با واقعیت محصول در** `plans.ts`**:** در لیست امکانات `samurai_90days` هنوز دو ادعای منسوخ وجود دارد: «تعریف و بایگانی نامحدود چرخه‌های ۹۰ روزه» (هیچ سقفی برای کاربر رایگان نیست) و «خروجی داده» (خروجی JSON طبق تصمیم مالک #۸ حذف شده است).
3. **واژهٔ حذف‌شده در کد بک‌اند:** پیام خطای `INVALID_PLAN` در `server/routes/payment.routes.ts` هنوز از عبارت «طرح‌های معتبر دیوان» استفاده می‌کند (نقض `ADR-025`).
4. **سیاست Union در برابر SKU جدا:** پیش‌فرض فعلی این است که VIP دسترسی راهنمای ماهانه را هم باز کند؛ این تصمیم هنوز در وضعیت «پیش‌فرض غیرمسدودکننده» است و تأیید نهایی مالک را می‌خواهد.
5. **وضعیت پیاده‌سازی درگاه زنده:** ارائه‌دهندهٔ نهایی پرداخت برای پروداکشن هنوز انتخاب و متصل نشده است (درگاه پروداکشن فعلاً Fail-Closed است).
6. **کد تمیزکاری در** `subscriptions.ts`**:** توابع `validateStateTransition` و `calculateRenewalExpiration` در `server/db/subscriptions.ts` ایمپورت شده‌اند ولی مستقیماً فراخوانی نمی‌شوند.