# فهرست و طبقه‌بندی اسناد ریپو

طبقه‌ها: **keep** · **update** · **merge** · **archive** (حذف خام پیشنهاد نمی‌شود مگر محتوای تکراریِ بدون ارزش تاریخی).

## ریشهٔ ریپو

| فایل | تصمیم | توضیح |
|---|---|---|
| `README.md` | **update** | به فهرست `docs/` و وضعیت ساختار فعلی لینک شد |
| `AGENTS.md` | **keep** | قرارداد عامل‌ها / سیستم طراحی برای ادیت |
| `DESIGN_SYSTEM.md` | **keep** | SSOT بصری ریشه؛ بستهٔ کامل در `/design-system` |
| `design-system/**` | **keep** | بستهٔ توکن/کامپوننت/اسناد ۱–۱۸ |
| `BENCHMARKS.md` | **keep** | ارگونومی، حرکت، RTL |
| `ADMIN_METRICS_AND_LOGIC.md` | **keep** | فرمول‌های ادمین / قیف |
| `BUSINESS_LOGIC_AND_ENGINE.md` | **keep** | موتور امتیاز و قوانین دامنه |
| `SECURITY.md` | **keep** | سیاست امنیت؛ خلاصه در docs |
| `RUNBOOK.md` | **keep** | عملیات استقرار |
| `COPYWRITING_AND_MICROCOPY_CATALOG.md` | **archive** | کاتالوگ قدیمی با ردپای فریز؛ لحن زنده در `copy-guidelines.md` |
| `USER_JOURNEY_AND_UX.md` | **archive→merge** | محتوا به `flows.md` منتقل/جایگزین؛ اصل در archive |

## `docs/` (فعال)

| فایل | تصمیم |
|---|---|
| `README.md` | **new** — فهرست |
| `STATUS.md` | **new** — اسنپ‌شات mid-refactor |
| `INVENTORY.md` | **new** — همین فایل |
| `overview.md` | **new** — هویت محصول |
| `architecture.md` | **new** — نقشهٔ لایه‌ها پس از refactor |
| `ARCHITECTURE.md` | **update** — اشاره به سند فعلی + وضعیت موج‌ها |
| `flows.md` | **new** — نقشهٔ جریان‌ها + Mermaid |
| `data-model.md` | **new** — Prisma و مایگریشن |
| `api-reference.md` | **new** — مرجع مسیرها |
| `API_ROUTING.md` | **keep** — قرارداد Vercel `?path=` |
| `offline-sync.md` | **new** |
| `auth-payment-bootcamp.md` | **new** |
| `design-system-usage.md` | **new** |
| `analytics-kpi.md` | **new** (از store) |
| `testing.md` | **new** |
| `deployment-pwa.md` | **new** |
| `contributing.md` | **new** |
| `mvp-scope.md` | **keep** |
| `copy-guidelines.md` | **keep** |
| `shelved-ideas.md` | **keep** |
| `ideas-backlog.md` | **keep** |
| `DATA_RETENTION_AND_ACCOUNT_DELETION.md` | **keep** |
| `cycle-journey-spec.md` | **new** (از store) |
| `cycle-feature-map.md` | **new** (از store) |
| `adr/*` | **new** |
| `research/*` | **new** (رقبا، طول چرخه) |
| `plans/*` | **new** — کپی سبک از store plans با لینک وضعیت |

## بایگانی (`docs/archive/`)

ممیزی‌های نقطه‌ای، گزارش واقعیت قدیمی (قبل از استخراج routes)، کاتالوگ کپی با فریز، سفر کاربری قدیمی.

| فایل | دلیل archive |
|---|---|
| `A11Y_U1_U5_STATUS.md` | وضعیت مقطعی a11y |
| `MASTER_TOKENIZATION_AND_STATE_AUDIT.md` | ممیزی توکن |
| `TOKEN_INVENTORY_BATTLEFIELD.md` | موجودی مقطعی |
| `TOKEN_RESIDUAL.md` | باقیمانده توکن |
| `OPERATIONAL_FAILURE_INVARIANT_AUDIT.md` | ممیزی عملیاتی مقطعی |
| `project-reality-report.md` | توصیف «همهٔ routeها در server.ts» دیگر صادق نیست |
| `USER_JOURNEY_AND_UX.md` | جایگزین با `flows.md` |
| `COPYWRITING_AND_MICROCOPY_CATALOG.md` | SSOT لحن = `copy-guidelines.md` |

## پیشنهاد حذف (فقط در صورت تأیید انسان)

هیچ فایلی در این PR حذف سخت نشده. نامزدهای بعدی پس از اطمینان تیم:

1. تکرار کامل `DESIGN_SYSTEM.md` در برابر `design-system/pack-for-ai-studio/DESIGN-SYSTEM.md` اگر دیگر مصرف نشود.
2. ردیف‌های فریز داخل کاتالوگ archive اگر کسی به تاریخچه نیاز ندارد.

## منبع store (پورت‌شده)

| Store | مقصد در ریپو |
|---|---|
| `docs/bushido-mvp-summary.md` | خلاصه در `overview.md` + `mvp-scope.md` |
| `docs/cycle-journey-spec.md` | `docs/cycle-journey-spec.md` |
| `docs/cycle-feature-map.md` | `docs/cycle-feature-map.md` |
| `docs/ux-copy-guide.md` | قبلاً در `copy-guidelines.md` ادغام شده |
| `docs/analytics-kpi-plan.md` | `docs/analytics-kpi.md` |
| `docs/competitor-analysis.md` | `docs/research/competitor-analysis.md` |
| `docs/cycle-length-research.md` | `docs/research/cycle-length-research.md` |
| `plans/architecture-refactor.plan.md` | `docs/plans/architecture-refactor.md` (خلاصه + وضعیت) |
| `plans/cycle-journey.plan.md` | `docs/plans/cycle-journey.md` |
| `internal/*` audits | ارجاع در ADR/STATUS؛ کپی کامل لازم نبود |


## به‌روزرسانی بستن شکاف اسناد (۲۰ آذر ۱۴۰۵)

| فایل / پوشه | تصمیم |
|---|---|
| `docs/glossary.md` | **new** — واژه‌نامهٔ محصول |
| `docs/decisions/*` | **new** — فهرست واحد + ADR ۰۰۹–۰۱۵ + اسنپ‌شات product-decisions |
| `docs/decisions/008-goals-…` | **rename** از ۰۰۳-goals (رفع برخورد شماره) |
| `docs/research/competitor-gap-…` | **new** (پورت store) |
| `docs/design/ui-ux-motion-spec.md` · `responsive-adaptive-spec.md` | **new** (پورت store) |
| `DESIGN_SYSTEM.md` | **update** — حذف واژگان محصولی بدهی/فریز |
| `docs/api-reference.md` · `architecture.md` · `testing.md` | **update** — هم‌تراز S3–D4 |
| `docs/README.md` | **update** — فهرست کامل |
