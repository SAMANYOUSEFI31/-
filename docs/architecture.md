# معماری فعلی

> اسنپ‌شات هم‌تراز [`STATUS.md`](./STATUS.md). ادعاها با درخت فایل روی `main@641e9ca` (پس از #60) چک شده‌اند.

## لایه‌ها

```mermaid
flowchart TB
  UI["features/* + shared UI"] --> CTX["BushidoContext + facades"]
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
| Shell | `src/App.tsx`, `src/app/*` | orchestration، TabShell، ModalHost، routing |
| Features | `src/features/*` | برش دامنه (battlefield، admin، bootcamp، …) |
| Shared | `src/shared/*` | Navbar، charts، PWA، hooks، utils |
| Context | `src/context/` | `BushidoContext` + facadesی session/cycle/sync/ui |
| Sync | `src/sync/*` | صف آفلاین، mutation، reconciliation (ماژول‌های داخلی) |
| Engine | `src/engine/*` | امتیاز، استریک، Sensei قطعی |
| API | `server/routes/*` | خوشه‌های Express |
| Data | `server/db/*`, `prisma/` | persistence |
| Edge | `api/index.js`, `vercel.json` | نرمال‌سازی `?path=` |

## نقشهٔ پوشهٔ فرانت (پس از موج PR1–PR15)

```
src/
  app/
    AppTabShell.tsx
    AppModalHost.tsx
    AppImpersonationBanner.tsx
    routing/            # routerUtils, authTabNavigation
  features/
    admin/              # AdminView + 3 tab components
    archives/           # ArchivesView + panels/modals
    auth/               # AuthModal + login/register/forgot panels
    autopsy/
    battlefield/        # View هماهنگ‌کننده + DayNavigator/HabitCard/Coach/Score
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
    hooks/ utils/ motion/
  sync/
    offlineQueue/       # replayLock, queueState, replay
    directMutation/     # helpers, dailyLogMutation, cycleMutations
    *Utils.ts           # barrel / orchestrator / storage / diagnostics
  engine/
  context/
    BushidoContext.tsx
    facades/            # useBushidoSession/Cycle/SyncStatus/Ui
  utils/                # audioEffects, haptics, cycleValidation (واقعی)
```

Stubهای `src/components/*` و re-exportهای سازگاری `src/utils/*` **حذف شده‌اند** (#60).

## بک‌اند

```
server.ts                 # security headers, mountApiRoutes, Vite/static (~220 خط)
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
server/config/            # security.ts, plans.ts (canonical)
server/middleware/        # HTTP security middleware
server/db/                # users, cycles, logs, otp, subscriptions, base
server/sms/ payment/ otp/ bootcamp/ utils/
server/security.ts        # barrel → config/security
server/plans.ts           # barrel → config/plans
```

مسیرها مستقیماً روی `app` ثبت می‌شوند (نه nested Router) تا قرارداد تست stack و Vercel برقرار بماند — [`API_ROUTING.md`](./API_ROUTING.md).

## تست‌ها

```
tests/
  contracts/
  engine/
  features/
  security/
  server/
  sync/
```

ریشهٔ `tests/` دیگر فایل flat ندارد؛ runner از قبل recursive است.

## اینواریانت‌های معماری

1. بدون بازنویسی منطق sync/tick در PRهای صرفاً جابه‌جایی فایل.
2. بدون دست زدن به `api/index.js` / قانون `?path=` مگر با تست قرارداد.
3. Admin دقیقاً ۳ تب — تب چهارم retention ممنوع.
4. SMS و Payment آداپتور خنثی؛ بدون credential → sandbox/mock یا Fail-Closed در production.
5. Prisma در بیلد فقط `generate`؛ هرگز `db push --accept-data-loss` در CI/build.

## کار باقی‌مانده

نگاه کنید به [`STATUS.md`](./STATUS.md) — بخش «عمداً معوق». موج اجباری PR1–PR15 روی `main` کامل است؛ ادامهٔ toolchain (Prisma ۷، Express ۵، Vite major) فقط با تصمیم صریح کاربر.
