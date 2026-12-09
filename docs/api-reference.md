# مرجع API

مسیرها از `server/routes/*.ts` خوانده شده‌اند. قرارداد لبه: [`API_ROUTING.md`](./API_ROUTING.md).

همهٔ مسیرها زیر `/api`. در Vercel از طریق `api/index.js` و `?path=` به Express می‌رسند.

## Health

| روش | مسیر | احراز |
|---|---|---|
| GET | `/api`, `/api/` | عمومی |
| GET | `/api/health` | عمومی |
| GET | `/api/ready`, `/api/readiness`, `/api/health/ready` | عمومی |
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
| GET | `/api/auth/me` | کاربر |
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
| PUT | `/api/admin/users/:id` | admin |
| POST | `/api/admin/users/create-test` | admin (محیط مجاز) |
| POST | `/api/admin/impersonate` | admin |
| POST | `/api/admin/impersonate/exit` · `/exit-impersonation` | نشست impersonation |

مسیر ناشناختهٔ `/api/*` → JSON 404 با `NOT_FOUND` (در `server.ts`).

## رویدادهای محصولی (S1)

| روش | مسیر | احراز |
|---|---|---|
| POST | `/api/events/batch` | auth + rate limit؛ zod؛ فلگ `analyticsEvents`؛ احترام به `analyticsOptOut` |
| GET | `/api/auth/me` · `/api/me` | auth؛ پاسخ شامل `featureFlags` و `user.analyticsOptOut` |

جزئیات قرارداد نام/props: [`analytics-kpi.md`](./analytics-kpi.md).
