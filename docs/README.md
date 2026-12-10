# اسناد بوشیدو (Bushido Discipline OS)

فهرست رسمی مستندات ریپو. زبان اسناد محصول/جریان: **فارسی**؛ اصطلاحات فنی کد می‌توانند انگلیسی بمانند.

## شروع سریع

| سند | برای چه کسی |
|---|---|
| [overview.md](./overview.md) | هویت محصول، برند sahandthegoat، محدوده MVP، حذف‌های عمدی |
| [STATUS.md](./STATUS.md) | اسنپ‌شات ساختار کد و بخش‌های mid-refactor |
| [mvp-scope.md](./mvp-scope.md) | قرارداد محدودهٔ پیاده‌سازی |
| [../README.md](../README.md) | راه‌اندازی محلی، env، بیلد |

## معماری و داده

| سند | موضوع |
|---|---|
| [architecture.md](./architecture.md) | لایه‌ها و نقشهٔ پوشهٔ فعلی |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | تاریخچهٔ موج مهاجرت + هدف بلندمدت |
| [data-model.md](./data-model.md) | Prisma، مدل‌ها، قوانین مایگریشن (قفل ۶.۴.۰، Node 22) |
| [api-reference.md](./api-reference.md) | مرجع مسیرهای `/api` |
| [API_ROUTING.md](./API_ROUTING.md) | قرارداد Vercel `?path=` |
| [offline-sync.md](./offline-sync.md) | صف آفلاین و همگام‌سازی |
| [auth-payment-bootcamp.md](./auth-payment-bootcamp.md) | احراز هویت، پرداخت، entitlement راهنما |

## محصول و جریان

| سند | موضوع |
|---|---|
| [flows.md](./flows.md) | آنبوردینگ، لاگ روزانه، کالبدشکافی، سفر چرخه، بازگشت (Mermaid) |
| [cycle-journey-spec.md](./cycle-journey-spec.md) | مشخصات مراحل Goal→Grow |
| [cycle-feature-map.md](./cycle-feature-map.md) | نقشهٔ ویژگی روی مراحل |
| [copy-guidelines.md](./copy-guidelines.md) | لحن و کپی UX |
| [shelved-ideas.md](./shelved-ideas.md) | ایده‌های قفسه‌شده (مثل امتیاز انضباط UI) |
| [ideas-backlog.md](./ideas-backlog.md) | بک‌لاگ آگاهانه |

## طراحی، سنجش، کیفیت

| سند | موضوع |
|---|---|
| [design/screen-map.md](./design/screen-map.md) | نقشهٔ صفحه‌ها، وایرفریم ۳۹۰/۱۴۴۰، پنج حالت (D0) |
| [design/principles.md](./design/principles.md) | اصول طراحی بوشیدو + نگهبان‌ها (D0) |
| [design/roots.md](./design/roots.md) | رجیستر ریشهٔ نقص‌های UI (D0) |
| [design/audit-baseline.md](./design/audit-baseline.md) | خط پایهٔ رسمی نقض‌ها (`lint:design` + ratchet) |
| [design/guards/](./design/guards/) | allowlist + baseline.json برای ratchet |
| [design/glossary-banned.json](./design/glossary-banned.json) | واژگان ممنوع / مبهم UI |
| [design/screens.md](./design/screens.md) | اسکریپت اسکرین‌شات/هندسهٔ اختیاری |
| [design-system-usage.md](./design-system-usage.md) | مصرف DS و lint توکن |
| [../DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) | SSOT بصری |
| [../BENCHMARKS.md](../BENCHMARKS.md) | بنچ‌مارک تعامل |
| [../AGENTS.md](../AGENTS.md) | قواعد ادیت عامل‌ها |
| [analytics-kpi.md](./analytics-kpi.md) | North Star، KPI، taxonomy رویداد |
| [../ADMIN_METRICS_AND_LOGIC.md](../ADMIN_METRICS_AND_LOGIC.md) | فرمول‌های ادمین |
| [../BUSINESS_LOGIC_AND_ENGINE.md](../BUSINESS_LOGIC_AND_ENGINE.md) | موتور امتیاز |
| [testing.md](./testing.md) | دسته‌ها، اجرا، CI |
| [deployment-pwa.md](./deployment-pwa.md) | استقرار و به‌روزرسانی PWA |
| [security-notes.md](./security-notes.md) · [../SECURITY.md](../SECURITY.md) | امنیت |
| [../RUNBOOK.md](../RUNBOOK.md) | عملیات |
| [DATA_RETENTION_AND_ACCOUNT_DELETION.md](./DATA_RETENTION_AND_ACCOUNT_DELETION.md) | نگهداری و حذف حساب |
| [contributing.md](./contributing.md) | مشارکت و گردش PR |
| [adr/](./adr/) | تصمیم‌های معماری |
| [research/](./research/) | رقبا و طول چرخه |
| [plans/](./plans/) | خلاصهٔ طرح‌های بازآرایی / سفر چرخه |
| [plans/goals-and-loop-closure.md](./plans/goals-and-loop-closure.md) | طرح S0 بستن حلقهٔ انضباط + اهداف |
| [plans/arbitrary-values-register.md](./plans/arbitrary-values-register.md) | رجیستر اعداد و آستانه‌های دلخواه (S0) |
| [plans/notifications.md](./plans/notifications.md) | طرح اعلان‌ها (S6 — اجرا معوق) |
| [plans/db-dual-backend-options.md](./plans/db-dual-backend-options.md) | گزینه‌های dual-backend Prisma/memory (D3) |
| [product/definition.md](./product/definition.md) | تعریف محصول A–H (S0) |
| [product/code-structure-audit.md](./product/code-structure-audit.md) | ممیزی ساختار کد I (S0) |
| [adr/003-goals-hierarchy-and-events.md](./adr/003-goals-hierarchy-and-events.md) | ADR اهداف سلسله‌مراتبی و رویدادها (هم‌شماره با ADR فریز — پیشنهاد تغییر به ۰۰۸) |
| [INVENTORY.md](./INVENTORY.md) | طبقه‌بندی keep/update/merge/archive |
| [archive/](./archive/) | اسناد مقطعی و منسوخ (حذف‌نشده) |

## بررسی لینک

```bash
npm run docs:check-links
```
