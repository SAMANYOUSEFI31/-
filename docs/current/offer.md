# لایهٔ فروش، اشتراک و دسترسی (Offer SSOT)

> **آخرین هم‌ترازی با کد:** ۲۹ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۲۰ (تأییدشده از `shared/config/plans.ts`، `server/routes/payment.routes.ts`، `server/routes/bootcamp.routes.ts`، `server/payment/*`، `server/db/subscriptions.ts` و `src/App.tsx`)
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

### کاتالوگ پلن‌های فعال در کد (`shared/config/plans.ts`)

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
- **پس از تأیید سرور:** کلاینت نمایهٔ برگشتی را فقط در وضعیت محلی می‌نشاند و `PUT /api/user/profile` اضافه نمی‌زند.
- **اعتبارسنجی پاسخ تأیید، آگاه از پلن (`src/features/payment/paymentValidation.ts`):** پلن راهنما فقط `bootcampExpiresAt` می‌دهد و `isVip` را `false` نگه می‌دارد؛ پلن VIP `isVip` و تاریخ‌های VIP را می‌دهد. پاسخ معتبر است اگر سرور یکی از این دو را واقعاً داده باشد؛ هر فیلد دسترسی (`isVip`، `tier`، تاریخ‌ها) از کاربر سرور کپی می‌شود و هیچ‌کدام در کلاینت ساخته نمی‌شود. تاریخ رسید زمان تکمیل همین تراکنش در سرور است، نه `vipSince`.
- **واژگان رده (`tier`):** فقط `free` · `bootcamp` · `vip_samurai` (پیش‌فرض اسکیما `free`؛ نام‌های قدیمی `ronin_free`، `daimyo_master`، `shogun_elite` در مهاجرت `20261220_wave5_free_tier_default` یکی شدند). رده فقط برچسب است؛ دسترسی را `isVip`/`vipExpiresAt`/`bootcampExpiresAt` تعیین می‌کنند.

## ۳. نقشه کد (Code Map)

| بخش                                       | مسیر کد                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| کاتالوگ پلن‌ها (منبع مشترک کلاینت و سرور) | `shared/config/plans.ts` · `server/config/plans.ts`                                   |
| روت‌های پرداخت و راهنمای ماهانه           | `server/routes/payment.routes.ts` · `server/routes/bootcamp.routes.ts`             |
| آداپتور، ماشین وضعیت و منطق تمدید         | `server/payment/adapter.ts` · `transitions.ts` · `renewal.ts` · `types.ts`         |
| تراکنش اتمیک اشتراک و اعمال دسترسی        | `server/db/subscriptions.ts` · `server/bootcamp/store.ts`                          |
| رابط کاربری پرداخت و راهنمای ماهانه       | `src/features/payment/PaymentModal.tsx` · `src/features/bootcamp/BootcampView.tsx` · `src/app/useAppProfileActions.ts` |
| محاسبهٔ دسترسی و کش آفلاین راهنما         | `shared/offer/entitlement.ts` · `bootcampOfflineCache.ts`                 |
| محتوای برنامه (نام فایل میراثی)           | `shared/offer/guideProgram.ts`                                         |

## ۴. موارد باز، فرض‌ها و ناهماهنگی‌های کشف‌شده (Open Questions & Discrepancies)

1. **ناهمخوانی قیمت‌گذاری (نیاز به تصمیم فوری مالک):** در کد فعلی (`shared/config/plans.ts`)، پلن ۳۰ روزهٔ راهنما (`bootcamp_monthly` = ۲۴۹٬۰۰۰ تومان) از پلن ۹۰ روزهٔ VIP (`samurai_90days` = ۱۹۹٬۰۰۰ تومان) گران‌تر است، در حالی که پلن VIP خودش راهنمای ماهانه را هم برای ۹۰ روز باز می‌کند.
2. **فهرست امکانات VIP (حل‌شده، دفتر تصمیم ردیف ۲۷):** امکانات `samurai_90days` و `samurai_annual` فقط چیزی را می‌گویند که کد واقعاً می‌دهد: راهنمای ماهانه در کل مدت، ثبت پیشرفت و کش آفلاین. ادعاهای «بایگانی نامحدود»، «خروجی داده»، «کالبدشکافی و مرور پایان چرخه»، «آرشیو» و «اولویت در امکانات جدید» از فهرست VIP برداشته شد چون هسته هرگز قفل نیست (`ADR-004`). خروجی JSON/CSV رایگان است و مال هسته است، نه VIP. تست `tests/features/phase-2b-copy-truth.test.ts` جلوی برگشتشان را می‌گیرد. پیامد: تفاوت VIP با ماهانه حالا فقط مدت است، که مسئلهٔ قیمت بند ۱ را روشن‌تر می‌کند.
3. **واژهٔ «دیوان» در پیام `INVALID_PLAN` (حل‌شده):** پیام اصلاح شد و تست M3-6 حالا `server/` را هم می‌گردد.
4. **سیاست Union در برابر SKU جدا:** پیش‌فرض فعلی این است که VIP دسترسی راهنمای ماهانه را هم باز کند؛ این تصمیم هنوز در وضعیت «پیش‌فرض غیرمسدودکننده» است و تأیید نهایی مالک را می‌خواهد.
5. **وضعیت پیاده‌سازی درگاه زنده:** ارائه‌دهندهٔ نهایی پرداخت برای پروداکشن هنوز انتخاب و متصل نشده است (درگاه پروداکشن فعلاً Fail-Closed است).
6. **ماشین وضعیت تکراری در** `subscriptions.ts`**:** ایمپورت‌های بی‌استفاده برداشته شد (`calculateRenewalExpiration` از راه `applyPlanEntitlementsToUser` استفاده می‌شود). ولی `server/db/subscriptions.ts` قواعد انتقال وضعیت را چهار بار درون‌خطی تکرار می‌کند به‌جای `validateStateTransition`. این دو جایگزین هم نیستند: نسخهٔ درون‌خطی روی SUCCESS→FAILED و FAILED→SUCCESS بی‌صدا رکورد فعلی یا `null` برمی‌گرداند و تابع خطا پرتاب می‌کند. یکی کردنشان یک تغییر جدا با تست پرداخت است. **بازبینی ۲۰۲۶-۱۲-۱۵:** یکی‌سازی باز هم انجام نشد (خطاپرتاب در برابر بازگشت رکورد، قرارداد مسیر پرداخت و تست‌های فاز ۵A را عوض می‌کند). در عوض یک باگ واقعی بسته شد: `markSubscriptionFailed` در Prisma بعد از خواندن، بی‌شرط می‌نوشت؛ اگر تأیید موفق هم‌زمان می‌رسید، SUCCESS به FAILED برمی‌گشت. اکنون مثل `activateSubscription` فقط `PENDING` را می‌نویسد (`updateMany where status = PENDING`) و رکورد دوباره‌خوانده‌شده را برمی‌گرداند.