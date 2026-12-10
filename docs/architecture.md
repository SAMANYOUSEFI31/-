# معماری فعلی

> اسنپ‌شات هم‌تراز [`STATUS.md`](./STATUS.md) پس از S0–S5، D0–D4، و PWA #90 روی `main`.  
> روایت مهاجرت تاریخی: [`ARCHITECTURE.md`](./ARCHITECTURE.md) (اعداد داخل آن ممکن است تاریخی باشند — این فایل را نقل قول کنید).

## لایه‌ها

```mermaid
flowchart TB
  UI["features/* + shared UI"] --> CTX["BushidoContext + facades"]
  CTX --> SYNC["src/sync offline queue + write-ahead"]
  CTX --> ENG["src/engine scoring + goalsEngine"]
  SYNC -->|HTTP /api| API["server/routes/*"]
  API --> DB["server/db Prisma + memory fallback"]
  API --> SMS["server/sms adapter"]
  API --> PAY["server/payment adapter"]
  EDGE["api/index.js Vercel"] --> BOOT["server.ts bootstrap"]
  BOOT --> API
```

| لایه | مسیر | نقش |
|---|---|---|
| Shell | `src/App.tsx`, `src/app/*` | orchestration نازک‌شده؛ TabShell، ModalHost، hooks اهداف/مودال/shell |
| Features | `src/features/*` | برش دامنه شامل `goals/` و `reviews/` |
| Shared | `src/shared/*` | Navbar، charts، PWA، analytics emitter، hooks |
| Context | `src/context/` | `BushidoContext` + facades |
| Sync | `src/sync/*` | صف آفلاین، mutation، reconciliation |
| Engine | `src/engine/*` | امتیاز Home، استریک، Sensei؛ `goalsEngine` بدون امتیاز Home |
| API | `server/routes/*` | خوشه‌های Express |
| Data | `server/db/*`, `prisma/` | persistence دوگانه Prisma/memory |
| Edge | `api/index.js`, `vercel.json` | نرمال‌سازی `?path=` |

## نقشهٔ پوشهٔ فرانت

```
src/
  app/
    AppTabShell.tsx
    AppModalHost.tsx
    AppImpersonationBanner.tsx
    useAppGoalsOrchestration.ts   # D3
    useAppModalWiring.ts          # D3
    useAppShellRouting.ts         # D3
    goalsLoadHelpers.ts           # D3
    routing/                      # routerUtils, authTabNavigation
  features/
    admin/              # 3 تب + AdminDisciplineKpisPanel
    archives/
    auth/
    autopsy/
    battlefield/
    bootcamp/
    court/
    cycles/
    dashboard/
    goals/              # S4 UI — GoalsView, Today block, bank pickers, CreateGoal
    habits/
    payment/
    profile/
    return-path/
    reviews/            # WeeklyReviewCard (S2+)
    tour/
  shared/
    components/layout/navbar/   # تب چهارم Goals وقتی فلگ روشن است
    components/pwa/
    pwa/                        # swUpdateManager, updateSafety
    analytics/                  # ProductEvent emitter (S1)
    hooks/ utils/ motion/
  sync/
    offlineQueue/               # replayLock, queueState, replay
    directMutation/             # helpers, dailyLogMutation, cycleMutations
  engine/
  context/
    BushidoContext.tsx
    facades/
  utils/                        # audioEffects, haptics, cycleValidation
```

Stubهای `src/components/*` و re-exportهای سازگاری قدیمی `src/utils/*` حذف شده‌اند.

## بک‌اند و لایهٔ داده

```
server.ts
server/routes/
  health.routes.ts
  auth.routes.ts
  cycles.routes.ts
  logs.routes.ts
  goals.routes.ts       # S3–S5
  reviews.routes.ts     # S2+
  events.routes.ts      # S1
  ai.routes.ts
  bootcamp.routes.ts
  payment.routes.ts
  admin.routes.ts       # شامل GET /api/admin/discipline-kpis
  revision.ts
server/db/
  base.ts               # Prisma client + memory-store collections
  errors.ts             # RepoError تایپ‌شده (D3) برای goals/reviews/events
  users.ts · cycles.ts · logs.ts · otp.ts · subscriptions.ts
  events.ts · reviews.ts · goals.ts
  analyticsKpis.ts      # KPI حلقه + پنجره/ایندکس (S5/D3)
  index.ts
server/config/ · middleware/ · sms/ · payment/ · otp/ · bootcamp/
```

- مسیرها مستقیماً روی `app` ثبت می‌شوند — [`API_ROUTING.md`](./API_ROUTING.md).  
- مرجع مسیرها: [`api-reference.md`](./api-reference.md).  
- مدل‌ها و مایگریشن: [`data-model.md`](./data-model.md).  
- طرح آیندهٔ یکسان‌سازی Prisma/memory: [`plans/db-dual-backend-options.md`](./plans/db-dual-backend-options.md) (عمداً اجرا نشده — ADR در [`decisions/`](./decisions/)).

### خطاهای مخزن (D3)

`RepoError` / `NotFoundError` / `CollisionError` / `ValidationError` / `ForbiddenDeleteError` در `server/db/errors.ts`؛ مسیرهای goals/reviews/events با `.code` پایدار نگاشت می‌شوند. بقیهٔ ماژول‌های db هنوز خارج از این قراردادند (عمدی).

## تست‌ها

```
tests/{contracts,engine,features,security,server,sync}/
```

حدود ۱۰۵ فایل `*.test.ts` — جزئیات: [`testing.md`](./testing.md).

## اینواریانت‌های معماری

1. بدون بازنویسی منطق sync/tick در PRهای صرفاً جابه‌جایی فایل.
2. بدون دست زدن به `api/index.js` / قانون `?path=` مگر با تست قرارداد.
3. Admin دقیقاً ۳ تب — KPI داخل analytics؛ تب چهارم retention ممنوع.
4. SMS و Payment آداپتور خنثی؛ بدون credential → sandbox/mock یا Fail-Closed در production.
5. Prisma در بیلد فقط `generate`؛ هرگز `db push --accept-data-loss` در CI/build.
6. Goals روی امتیاز/استریک Home اثر ندارند؛ حذف سخت Goal از API ممنوع.
7. فریز روز و state محصولی «بدهی» حذف شده‌اند (ADR-003 / S2b).

## کار باقی‌مانده

نگاه کنید به [`STATUS.md`](./STATUS.md) — بخش «عمداً معوق» (Prisma ۷، Express ۵، Vite major، اجرای اعلان‌ها، dual-backend).
