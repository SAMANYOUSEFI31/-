# مرجع API

مسیرها از `server/routes/*.ts` روی `main` خوانده شده‌اند. قرارداد لبه: [`API_ROUTING.md`](./API_ROUTING.md).

همهٔ مسیرها زیر `/api`. در Vercel از طریق `api/index.js` و `?path=` به Express می‌رسند. مسیر ناشناختهٔ `/api/*` → JSON 404 با `NOT_FOUND`.

بسیاری از جهش‌های Goals/Reviews پشت فلگ‌های محصول (`goals` / …) و احراز هویت‌اند؛ جزئیات فلگ در پاسخ `/api/auth/me`.

## Health

| روش | مسیر | احراز |
|---|---|---|
| GET | `/api`, `/api/` | عمومی |
| GET | `/api/health` | عمومی |
| GET | `/api/ready` · `/api/readiness` · `/api/health/ready` | عمومی |
| GET | `/api/admin/diagnostics` | admin |

## Auth

| روش | مسیر | احراز |
|---|---|---|
| POST | `/api/auth/register/request-otp` · `/api/auth/register/send-otp` | عمومی |
| POST | `/api/auth/register/verify-otp` · `/api/auth/register` | عمومی |
| POST | `/api/auth/login` | عمومی |
| POST | `/api/auth/forgot-password` | عمومی |
| POST | `/api/auth/reset-password` | عمومی |
| POST | `/api/auth/send-otp` · `/api/auth/verify-otp` | عمومی |
| POST | `/api/auth/quick-login` | فقط محیط‌های مجاز |
| POST | `/api/auth/logout` | نشست |
| GET | `/api/auth/me` · `/api/me` | کاربر (`featureFlags` + `analyticsOptOut`) |
| PUT | `/api/auth/profile` · `/api/user/profile` | کاربر |

## Cycles

| روش | مسیر | احراز |
|---|---|---|
| GET | `/api/cycles` · `/api/cycles/:id` | کاربر |
| POST | `/api/cycles` | کاربر |
| PUT | `/api/cycles/:id` | کاربر |
| PUT | `/api/cycles/:id/archive` · `/restore` | کاربر |
| DELETE | `/api/cycles/:id` | کاربر |

## Daily logs

نام‌های مستعار `/api/logs` و `/api/daily-logs` هر دو ثبت شده‌اند.

| روش | مسیر | احراز |
|---|---|---|
| GET | `/api/logs` · `/api/logs/:id` | کاربر |
| POST | `/api/logs` · `/api/logs/upsert` | کاربر |
| PUT | `/api/logs/:id` | کاربر |
| DELETE | `/api/logs/:id` | کاربر |
| (معادل) | `/api/daily-logs…` | کاربر |

## Goals (S3–S5)

منبع: `server/routes/goals.routes.ts` · خطاهای تایپ‌شده: `server/db/errors.ts` (`RepoError`).

| روش | مسیر | احراز / یادداشت |
|---|---|---|
| GET | `/api/goals` | کاربر + فلگ `goals` |
| GET | `/api/goals/:id` | کاربر |
| POST | `/api/goals` | کاربر — ساخت هدف |
| PATCH | `/api/goals/:id` | کاربر — به‌روزرسانی |
| POST | `/api/goals/:id/archive` | کاربر — بایگانی (حذف سخت از API ممنوع) |
| GET | `/api/goals/:id/habits` | کاربر |
| POST | `/api/goals/:id/habits` | کاربر |
| PATCH | `/api/goals/:goalId/habits/:habitId` | کاربر |
| GET | `/api/goal-checkins` | کاربر — query بر اساس عادت/بازه |
| POST | `/api/goal-checkins` | کاربر — ایجاد |
| PUT | `/api/goal-checkins` | کاربر — upsert با `expectedRevision` |
| DELETE | `/api/goal-checkins` | کاربر — undo به ثبت‌نشده (S5) |

صف آفلاین متناظر: [`offline-sync.md`](./offline-sync.md).

## Reviews (S2+)

منبع: `server/routes/reviews.routes.ts`.

| روش | مسیر | احراز |
|---|---|---|
| GET | `/api/reviews` | کاربر |
| GET | `/api/reviews/:id` | کاربر |
| POST | `/api/reviews` | کاربر — weekly / goal_end / cycle_end |

## رویدادهای محصولی (S1)

| روش | مسیر | احراز |
|---|---|---|
| POST | `/api/events/batch` | auth + rate limit؛ zod؛ فلگ `analyticsEvents`؛ احترام به `analyticsOptOut` |

جزئیات taxonomy: [`analytics-kpi.md`](./analytics-kpi.md).

## AI (Sensei قطعی / کمک‌متنی)

| روش | مسیر | احراز |
|---|---|---|
| POST | `/api/ai/autopsy` | کاربر |
| POST | `/api/ai/coach` | کاربر |
| POST | `/api/ai/verdict` | کاربر |

## Bootcamp (Offer)

| روش | مسیر | احراز |
|---|---|---|
| GET | `/api/bootcamp/program` | عمومی (کاتالوگ) |
| GET | `/api/bootcamp/me` | کاربر |
| POST | `/api/bootcamp/progress` | کاربر |

## Payment

| روش | مسیر | احراز |
|---|---|---|
| GET | `/api/plans` · `/api/payment/plans` | عمومی |
| POST | `/api/payment/request` · `/api/payment/verify` | کاربر |
| GET | `/api/user/subscriptions` · `/api/subscriptions/my` | کاربر |

## Admin

| روش | مسیر | احراز |
|---|---|---|
| GET | `/api/admin/stats` · `/users` · `/role` · `/subscriptions` | admin |
| GET | `/api/admin/discipline-kpis` | admin — KPI حلقهٔ انضباط (`?range=`؛ S5) |
| PUT | `/api/admin/users/:id` | admin |
| POST | `/api/admin/users/create-test` | admin (محیط مجاز) |
| POST | `/api/admin/impersonate` | admin |
| POST | `/api/admin/impersonate/exit` · `/exit-impersonation` | نشست impersonation |

بدون تب چهارم ادمین — KPI داخل analytics است. فرمول‌ها: [`../ADMIN_METRICS_AND_LOGIC.md`](../ADMIN_METRICS_AND_LOGIC.md) · [`analytics-kpi.md`](./analytics-kpi.md).
