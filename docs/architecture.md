# معماری فعلی

> اسنپ‌شات هم‌تراز [`STATUS.md`](./STATUS.md). ادعاها با درخت فایل روی `main@2cbb3fb` چک شده‌اند.

## لایه‌ها

```mermaid
flowchart TB
  UI["features/* + shared UI"] --> CTX["BushidoContext"]
  CTX --> SYNC["src/sync offline queue + write-ahead"]
  CTX --> ENG["src/engine scoring"]
  SYNC -->|HTTP /api| API["server/routes/*"]
  API --> DB["server/db Prisma + memory fallback"]
  API --> SMS["server/sms adapter"]
  API --> PAY["server/payment adapter"]
  EDGE["api/index.js Vercel"] --> BOOT["server.ts bootstrap"]
  BOOT --> API
```

| لایه | مسیر | نقش |
|---|---|---|
| Shell | `src/App.tsx`, `src/app/routing/` | تب‌ها، مودال‌ها، init همگام‌سازی |
| Features | `src/features/*` | برش دامنه (battlefield، admin، bootcamp، …) |
| Shared | `src/shared/*` | Navbar، charts، PWA، hooks، utils |
| Sync | `src/sync/*` | صف آفلاین، mutation، reconciliation |
| Engine | `src/engine/*` | امتیاز، استریک، Sensei قطعی |
| API | `server/routes/*` | خوشه‌های Express |
| Data | `server/db/*`, `prisma/` | persistence |
| Edge | `api/index.js`, `vercel.json` | نرمال‌سازی `?path=` |

## نقشهٔ پوشهٔ فرانت (پس از موج‌های انجام‌شده)

```
src/
  app/routing/          # routerUtils, authTabNavigation
  features/
    admin/              # AdminView + 3 tab components
    archives/           # ArchivesView + panels/modals
    auth/               # AuthModal + login/register/forgot panels
    autopsy/
    battlefield/        # هنوز یک فایل بزرگ — تجزیه در صف
    bootcamp/           # View + entitlement + content + offline cache
    court/
    cycles/
    dashboard/          # CycleDashboardView + overview/heatmap/analytics tabs
    habits/             # custom habit fields/prompt
    payment/
    profile/            # settings + section components
    return-path/        # NextMoveCard (تمایز غیر هسته)
    tour/
  shared/
    components/layout/navbar/
    components/pwa/     # install + AppUpdateBanner
    pwa/                # swUpdateManager, updateSafety
    hooks/ utils/
  sync/                 # offlineQueueUtils, directMutation, orchestrator, …
  engine/
  context/BushidoContext.tsx
  components/ utils/    # stub re-export — بازنشستگی در صف
```

## بک‌اند

```
server.ts                 # security headers, mountApiRoutes, Vite/static
server/routes/
  health.routes.ts
  auth.routes.ts
  cycles.routes.ts
  logs.routes.ts
  ai.routes.ts
  bootcamp.routes.ts
  payment.routes.ts
  admin.routes.ts
  revision.ts             # helper revision/concurrency
server/db/                # users, cycles, logs, otp, subscriptions, base
server/sms/ payment/ otp/ middleware/ bootcamp/ utils/
```

مسیرها مستقیماً روی `app` ثبت می‌شوند (نه nested Router) تا قرارداد تست stack و Vercel برقرار بماند — [`API_ROUTING.md`](./API_ROUTING.md).

## اینواریانت‌های معماری

1. بدون بازنویسی منطق sync/tick در PRهای صرفاً جابه‌جایی فایل.
2. بدون دست زدن به `api/index.js` / قانون `?path=` مگر با تست قرارداد.
3. Admin دقیقاً ۳ تب — تب چهارم retention ممنوع.
4. SMS و Payment آداپتور خنثی؛ بدون credential → sandbox/mock یا Fail-Closed در production.
5. Prisma در بیلد فقط `generate`؛ هرگز `db push --accept-data-loss` در CI/build.

## کار باقی‌ماندهٔ ساختاری

نگاه کنید به [`STATUS.md`](./STATUS.md) و [`plans/architecture-refactor.md`](./plans/architecture-refactor.md).
