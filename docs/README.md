# مستندات بوشیدو (Bushido Discipline OS)

این فایل **تنها نقطهٔ ورود رسمی** به مستندات ریپو است. پیش از خواندن کد یا باز کردن بحث قدیمی، از جدول زیر دقیقاً به سند مربوط بروید.

## قواعد خواندن (برای انسان و عامل‌های هوش مصنوعی)

1. **فقط پوشهٔ** `docs/current/` **و فایل‌های ریشه (**`README.md`**،** `AGENTS.md`**،** `SECURITY.md`**) بیانگر وضعیت فعلی محصول هستند.**
2. **پوشهٔ** `docs/decisions/` دلیل تصمیم‌های قفل‌شده را نگه می‌دارد؛ پیش از پیشنهاد تغییر روی یک قانون موجود، اول [`owner-decisions.md`](./decisions/owner-decisions.md) را بخوانید.
3. **پوشه‌های** `docs/plans/` **و** `docs/research/` طرح‌های ساخته‌نشده یا ورودی پژوهشی هستند، نه وضعیت فعلی کد.
4. **پوشهٔ** `docs/archive/` فقط بایگانی تاریخی است و به‌طور پیش‌فرض نباید به‌عنوان منبع حقیقت خوانده شود.
5. **در ریشهٔ** `docs/` **فقط همین** `README.md` **می‌ماند؛** هر سند تازه در یکی از پوشه‌ها قرار می‌گیرد و `npm run docs:check-links` فایل رها در ریشه را خطا می‌گیرد.

```mermaid
flowchart TD
    ROOT["docs/README.md (Entry Point)"]
    CURR["docs/current/ (Live Truth)"]
    DEC["docs/decisions/ (Why & ADRs)"]
    PLAN["docs/plans/ (Future & Shelved)"]
    RES["docs/research/ (Inputs)"]
    ARC["docs/archive/ (Deprecated)"]

    ROOT --> CURR
    ROOT --> DEC
    ROOT --> PLAN
    ROOT --> RES
    ROOT -. "Do not read by default" .-> ARC

```

## ۱. حقیقت زنده و فعلی (`docs/current/`)

### محصول، فروش و تجربه کاربری

| سند                        | پاسخ به چه سؤالی؟                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------- |
| [`current/product.md`](./current/product.md)       | هویت محصول، وعده، دو جهان خانه/اهداف، دامنهٔ MVP و حذف‌های عمدی                       |
| [`current/offer.md`](./current/offer.md)         | لایهٔ Offer: راهنمای ماهانه، پلن‌های VIP، قیمت‌گذاری، دسترسی و قرارداد پرداخت         |
| [`current/glossary-copy.md`](./current/glossary-copy.md) | واژه‌نامهٔ معیار، واژگان ممنوع UI، لحن و الگوهای کپی‌رایتینگ                          |
| [`current/ux-shell.md`](./current/ux-shell.md)      | معماری اطلاعات، پوسته و ریل (ADR-030/032)، ۵ حالت نما و اتصال به دیزاین‌سیستم         |
| [`current/flows/`](./current/flows/)           | رفتار زندهٔ تمام بخش‌ها از دید کاربر (میدان، چرخه، اهداف، مرورها، حساب، اثرات متقابل) |

### منطق هسته، داده و ارتباطات

| سند                       | پاسخ به چه سؤالی؟                                                            |
| ------------------------- | ---------------------------------------------------------------------------- |
| [`current/domain-rules.md`](./current/domain-rules.md) | فرمول امتیاز روز، زنجیره، پایان چرخه، قوانین پیوند هدف و پنجره‌های مرور      |
| [`current/data-model.md`](./current/data-model.md)   | جداول Prisma، روابط، کلیدهای یکتا، ایندکس‌ها و زنجیرهٔ مایگریشن‌ها           |
| [`current/api.md`](./current/api.md)          | فهرست کامل مسیرهای `/api/*`، کدهای خطا و قرارداد روتینگ Vercel (`?path=`)    |
| [`current/offline-sync.md`](./current/offline-sync.md) | صف آفلاین، `revision`، تیک پشت‌سرهم، قرنطینه و همگام‌سازی زنده (ADR-030/031) |

### معماری، کیفیت، عملیات، سنجش و حاکمیت مستندات

| سند                          | پاسخ به چه سؤالی؟                                                      |
| ---------------------------- | ---------------------------------------------------------------------- |
| [`current/architecture.md`](./current/architecture.md)    | توپولوژی ریپو، لایه‌ها، مرز کد مشترک، Dual-Backend و Feature Flags     |
| [`current/testing-ci.md`](./current/testing-ci.md)      | دسته‌بندی تست‌ها، Design Ratchet، دستورات بررسی محلی و گیت‌های CI      |
| [`current/deployment-pwa.md`](./current/deployment-pwa.md)  | استقرار Vercel/Staging، متغیرهای محیطی و مدل آپدیت خاموش PWA (ADR-028) |
| [`current/database-ops.md`](./current/database-ops.md)    | حاکمیت مایگریشن، پرفلایت، فرآیند بکاپ/بازیابی و عیب‌یابی دیتابیس       |
| [`current/analytics-kpi.md`](./current/analytics-kpi.md)   | North Star، جدول Tripwire، قرارداد `ProductEvent` و KPIهای پنل ادمین   |
| [`current/data-retention.md`](./current/data-retention.md)  | موجودی داده، حذف حساب، و ناشناس‌سازی سوابق مالی                         |
| [`current/docs-governance.md`](./current/docs-governance.md) | فلسفه و قواعد مستندسازی، معیار ساخت سند جدید و قالب ۵بخشی ثابت فایل‌ها |

## ۲. اسناد ریشه و دیزاین‌سیستم

- **راهنمای راه‌اندازی محلی:** [`../README.md`](../README.md) (پیش‌نیازها، `.env` و دستورات بیلد)
- **قواعد ویرایش برای عامل‌ها:** [`../AGENTS.md`](../AGENTS.md) (خط‌قرمزهای اجرایی کد و UI)
- **کف قابل‌اندازه‌گیری در برابر سلیقه:** [`../BENCHMARKS.md`](../BENCHMARKS.md) (لینک به SSOT موجود؛ مقدار رنگ مال دیزاین‌سیستم است)
- **سیاست امنیتی:** [`../SECURITY.md`](../SECURITY.md) (ماتریس `APP_ENV`، Impersonation و زنجیرهٔ تأمین)
- **سیستم طراحی:** [`../design-system/README.md`](../design-system/README.md) (تنها منبع مقدار و قاعده: `tokens.json`، بخش‌های ۰۱–۱۸، مشخصات قابل‌حمل برای Claude Design) · استفاده در اپ: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md)

## ۳. تصمیم‌ها، طرح‌ها، پژوهش و بایگانی

- **دفتر تصمیم‌های مالک:** [`decisions/owner-decisions.md`](./decisions/owner-decisions.md)
- **فهرست یکپارچهٔ ADRها:** [`decisions/README.md`](./decisions/README.md)
- **طرح جاری اجرا (برنچ `mode-one`):** [`plans/mode-one-execution.md`](./plans/mode-one-execution.md) — ماتریس ادعا، موج‌ها و بریف‌ها
- **طرح بعدی، فصل ۹۰روزه و مرور ماه:** [`plans/season-90-execution.md`](./plans/season-90-execution.md) — حکم هر مورد، ایرادهای پیداشده، موج‌ها و ترتیب مرج
- **طرح بعدی، شروع، بازگشت و هم‌رسانی:** [`plans/daily-loop-execution.md`](./plans/daily-loop-execution.md) — موج‌های ساخت ADR-052
- **فهرست آزمون گوشی واقعی:** [`plans/real-phone-test.md`](./plans/real-phone-test.md) — پیش از انتشار، روی iOS و Android
- **آمادگی پیامک و درگاه زنده:** [`plans/live-sms-and-payment.md`](./plans/live-sms-and-payment.md) — چه چیزی آماده است و سامان چه بدهد
- **طرح‌های آینده و قفسه‌شده:** [`plans/`](./plans/)
- **پژوهش‌ها:** [`research/`](./research/)
- **بایگانی اسناد منسوخ:** [`archive/`](./archive/)

## ۴. طراحی و دانش

- **معماری کلان و لایهٔ صفحه:** [`design/macro-architecture.md`](./design/macro-architecture.md)، [`design/page-architecture.md`](./design/page-architecture.md) و بریف‌ها در [`design/briefs/`](./design/briefs/)
- **شکاف‌های دیزاین‌سیستم (کد در برابر DS، پیشنهاد منبع حقیقت واحد):** [`design/ds-gaps.md`](./design/ds-gaps.md)
- **موارد سلیقه‌ای (غیرقطعی):** [`decisions/taste-review.md`](./decisions/taste-review.md)
- **پایگاه دانش (درس‌ها و چک‌لیست‌ها):** [`knowledge/`](./knowledge/)

## راستی‌آزمایی لینک‌ها

```
npm run docs:check-links

```