# اسناد بوشیدو (Bushido Discipline OS)

فهرست رسمی مستندات ریپو. زبان اسناد محصول/جریان: **فارسی**؛ اصطلاحات فنی کد می‌توانند انگلیسی بمانند.

## شروع سریع

| سند | برای چه کسی |
|---|---|
| [overview.md](./overview.md) | هویت محصول، برند sahandthegoat، محدوده MVP، حذف‌های عمدی |
| [STATUS.md](./STATUS.md) | اسنپ‌شات ساختار کد و بخش‌های mid-refactor |
| [mvp-scope.md](./mvp-scope.md) | قرارداد محدودهٔ پیاده‌سازی |
| [reference/README.md](./reference/README.md) | **مرجع کامل رفتار فعلی محصول** (از روی کد): همهٔ فلوها و حالت‌ها، بخش‌به‌بخش و اتصال بخش‌ها |
| [glossary.md](./glossary.md) | واژه‌نامهٔ محصول |
| [../README.md](../README.md) | راه‌اندازی محلی، env، بیلد |

## تصمیم‌ها

| سند | موضوع |
|---|---|
| [decisions/README.md](./decisions/README.md) | **فهرست واحد** ADR فنی/طراحی/موج‌ها |
| [decisions/product-decisions.store-snapshot-2026-12-10.md](./decisions/product-decisions.store-snapshot-2026-12-10.md) | اسنپ‌شات دفترچهٔ تصمیم (+ ذ/ض/ط؛ جدول تأیید/باز) |
| [adr/](./adr/) | ADRهای پایه (Prisma، Node، فریز، offline، …، Goals=۰۰۸) |

## معماری و داده

| سند | موضوع |
|---|---|
| [architecture.md](./architecture.md) | لایه‌ها و نقشهٔ پوشهٔ فعلی (S3–D3) |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | تاریخچهٔ موج مهاجرت + هدف بلندمدت |
| [data-model.md](./data-model.md) | Prisma، مدل‌ها، قوانین مایگریشن |
| [api-reference.md](./api-reference.md) | مرجع مسیرهای `/api` (شامل Goals/Reviews/KPI) |
| [API_ROUTING.md](./API_ROUTING.md) | قرارداد Vercel `?path=` |
| [offline-sync.md](./offline-sync.md) | صف آفلاین و همگام‌سازی |
| [auth-payment-bootcamp.md](./auth-payment-bootcamp.md) | احراز هویت، پرداخت، entitlement راهنما |

## محصول و جریان

| سند | موضوع |
|---|---|
| [product/definition.md](./product/definition.md) | تعریف محصول A–H |
| [product/code-structure-audit.md](./product/code-structure-audit.md) | ممیزی ساختار کد |
| [product/workbook-ideas-evaluation.md](./product/workbook-ideas-evaluation.md) | ارزیابی ایده‌های دفترچهٔ ۷گامه (بدون متن PDF) |
| [product/bushido-mvp-summary.md](./product/bushido-mvp-summary.md) | خلاصهٔ MVP هم‌تراز `main` (مکمل mvp-scope) |
| [flows.md](./flows.md) | آنبوردینگ، لاگ روزانه، کالبدشکافی، سفر چرخه |
| [cycle-journey-spec.md](./cycle-journey-spec.md) | مشخصات مراحل Goal→Grow |
| [cycle-feature-map.md](./cycle-feature-map.md) | نقشهٔ ویژگی روی مراحل |
| [copy-guidelines.md](./copy-guidelines.md) | لحن و کپی UX |
| [shelved-ideas.md](./shelved-ideas.md) | ایده‌های قفسه‌شده |
| [ideas-backlog.md](./ideas-backlog.md) | بک‌لاگ آگاهانه |

## طراحی

| سند | موضوع |
|---|---|
| [design/macro-architecture.md](./design/macro-architecture.md) | **معماری کلان، فلوهای سرتاسری، اتصال صفحه‌ها، تعیین تکلیف تصمیم‌های باز (M0)** |
| [design/page-architecture.md](./design/page-architecture.md) | **لایهٔ صفحه‌ها: شغل هر صفحه، فلوهای داخلی، اتصال و فلوهای جاافتاده (P0)** |
| [design/briefs/](./design/briefs/) | بریف‌های مستقل اجرای موج‌ها (P1، M2، M3، M4) |
| [taste-review.md](./taste-review.md) | موارد سلیقه‌ای هم‌تراز (غیرقطعی) |
| [knowledge/](./knowledge/) | دانش جهان‌شمول + درس‌های پروژه |
| [design/screen-map.md](./design/screen-map.md) | نقشهٔ صفحه‌ها و حالت‌ها |
| [design/information-architecture.md](./design/information-architecture.md) | معماری اطلاعات / مرز ماژول و ناوبری |
| [design/principles.md](./design/principles.md) | اصول طراحی |
| [design/roots.md](./design/roots.md) | رجیستر ریشهٔ نقص‌ها |
| [design/audit-baseline.md](./design/audit-baseline.md) | خط پایهٔ `lint:design` |
| [design/ui-ux-motion-spec.md](./design/ui-ux-motion-spec.md) | مشخصات حرکت/UX (پورت از store) |
| [design/responsive-adaptive-spec.md](./design/responsive-adaptive-spec.md) | ریسپانسیو/adaptive (پورت از store) |
| [design/screens.md](./design/screens.md) | اسکریپت اسکرین‌شات |
| [design/glossary-banned.json](./design/glossary-banned.json) | واژگان ممنوع |
| [design-system-usage.md](./design-system-usage.md) | مصرف DS و lint توکن |
| [../DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) | SSOT بصری ریشه |
| [../design-system/](../design-system/) | بستهٔ توکن/کامپوننت ۱–۱۸ |
| [../BENCHMARKS.md](../BENCHMARKS.md) | بنچ‌مارک تعامل |
| [../AGENTS.md](../AGENTS.md) | قواعد ادیت عامل‌ها |

## سنجش، کیفیت، امنیت، استقرار

| سند | موضوع |
|---|---|
| [analytics-kpi.md](./analytics-kpi.md) | North Star، KPI، taxonomy رویداد |
| [../ADMIN_METRICS_AND_LOGIC.md](../ADMIN_METRICS_AND_LOGIC.md) | فرمول‌های ادمین |
| [../BUSINESS_LOGIC_AND_ENGINE.md](../BUSINESS_LOGIC_AND_ENGINE.md) | موتور امتیاز |
| [testing.md](./testing.md) | دسته‌ها، اجرا، CI |
| [deployment-pwa.md](./deployment-pwa.md) | استقرار و به‌روزرسانی PWA |
| [security-notes.md](./security-notes.md) · [../SECURITY.md](../SECURITY.md) | امنیت |
| [archive/security-review-report.md](./archive/security-review-report.md) | گزارش موج harden امنیتی (#65–#75) |
| [archive/bug-hunt-report.md](./archive/bug-hunt-report.md) | گزارش شکار باگ عملکردی |
| [archive/frontend-qa-report.md](./archive/frontend-qa-report.md) | گزارش QA فرانت BA-44 |
| [../RUNBOOK.md](../RUNBOOK.md) | عملیات |
| [DATA_RETENTION_AND_ACCOUNT_DELETION.md](./DATA_RETENTION_AND_ACCOUNT_DELETION.md) | نگهداری و حذف حساب |
| [contributing.md](./contributing.md) | مشارکت و گردش PR |

## تحقیق و طرح‌ها

| سند | موضوع |
|---|---|
| [research/competitor-analysis.md](./research/competitor-analysis.md) | تحلیل رقبا (+ به‌روزرسانی Goals/S2b) |
| [research/competitor-gap-and-flow-integration.md](./research/competitor-gap-and-flow-integration.md) | شکاف رقبا↔جریان (پورت store) |
| [research/cycle-length-research.md](./research/cycle-length-research.md) | پژوهش طول چرخه |
| [research/design-direction-research.md](./research/design-direction-research.md) | پژوهش جهت‌گیری پوسته (docked/flat نهایی) |
| [plans/](./plans/) | بازآرایی، سفر چرخه، اهداف، اعلان‌ها، dual-backend |
| [INVENTORY.md](./INVENTORY.md) | طبقه‌بندی keep/update/merge/archive |
| [archive/](./archive/) | اسناد مقطعی و منسوخ |

## بررسی لینک

```bash
npm run docs:check-links
```
