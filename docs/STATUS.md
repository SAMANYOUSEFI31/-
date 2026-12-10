# وضعیت ساختار کد (اسنپ‌شات مستندات)

> **تاریخ اسنپ‌شات:** ۲۰ آذر ۱۴۰۵ / ۱۰ دسامبر ۲۰۲۶ (Asia/Tehran)  
> **مرجع شاخهٔ S5:** پس از merge S0–S4 روی `main` + کار S5 (KPI / docs / undo checkin)  
> **هدف این فایل:** جلوی توصیف ساختار «هدف» به‌جای «واقعی» را بگیرد. ادعاها با درخت فایل روی همین commit چک شده‌اند.

## موج بازآرایی معماری (PR1–PR15)

| حوزه | وضعیت روی `main` | یادداشت |
|---|---|---|
| بامپ امن deps + قفل Prisma ۶.۴.۰ | **انجام‌شده** | ADR-001؛ Dependabot prisma قفل |
| هم‌ترازی Node 22 LTS | **انجام‌شده** | ADR-002؛ Node ۲۴ معوق |
| `server/routes/*` | **انجام‌شده** | health، auth، cycles، logs، ai، bootcamp، payment، admin؛ `server.ts` ≈ ۲۲۰ خط bootstrap |
| Admin سه تب | **انجام‌شده** | `AdminAnalyticsTab` / `AdminUsersTab` / `AdminSubscriptionsTab` |
| Auth / Archives / Profile | **انجام‌شده** | پنل‌ها و سکشن‌ها زیر `features/*/components` |
| Dashboard + Navbar | **انجام‌شده** | تب‌های Overview/Heatmap/Analytics؛ قطعات hub در `navbar/` |
| دسته‌بندی `tests/` | **انجام‌شده** | ۶ پوشه: `contracts` / `engine` / `features` / `security` / `server` / `sync` (~۸۰ تست؛ ریشه flat خالی) |
| security/config barrels | **انجام‌شده** | canonical در `server/config/*`؛ `server/security.ts` و `server/plans.ts` فقط barrel سازگاری |
| Slim کردن shell از `App.tsx` | **انجام‌شده** | `AppTabShell` / `AppModalHost` / `AppImpersonationBanner` در `src/app/`؛ `App.tsx` هنوز ≈ ۱۸۹۰ خط orchestration |
| تجزیهٔ `BattlefieldView` | **انجام‌شده** | `BattlefieldDayNavigator` / `HabitCard` / `CoachBanner` / `ScoreHeader`؛ view هماهنگ‌کننده ≈ ۱۰۳۹ خط |
| facadesی `BushidoContext` | **انجام‌شده** | `useBushidoSession` / `Cycle` / `SyncStatus` / `Ui`؛ `useBushido` پایدار؛ context ≈ ۱۲۰۸ خط |
| ماژول‌بندی داخلی `src/sync` | **انجام‌شده** | `offlineQueue/{replayLock,queueState,replay}` و `directMutation/{helpers,dailyLogMutation,cycleMutations}` پشت barrel عمومی |
| بازنشستگی stubهای سازگاری | **انجام‌شده** | `src/components/` حذف؛ stubهای re-export در `src/utils/` حذف؛ باقی‌ماندهٔ واقعی: `audioEffects` / `haptics` / `cycleValidation` |

## عمداً معوق (تصمیم کاربر / موج جدا)

| حوزه | وضعیت | یادداشت |
|---|---|---|
| Prisma ۷ | **عمداً معوق** | قفل روی ۶.۴.۰ — [`adr/001-prisma-hold-at-6.4.0.md`](./adr/001-prisma-hold-at-6.4.0.md) |
| Express ۵ / Vite major | **عمداً معوق** | خارج از مسیر سبز فعلی |
| Node ۲۴ | **عمداً معوق** | engines: `>=22 <23` |
| اعلان/یادآور (S6) | **طراحی آمادهٔ تأیید؛ اجرا معوق** | ممیزی+طرح در [`plans/notifications.md`](./plans/notifications.md) — بدون کد/schema تا تأیید سامان |
| حذف بدهی (S2b / D9) | **انجام‌شده روی `main`** | بدون شمارنده/gate بدهی؛ حکم با `remainingDays===0`؛ واژگان UI = روز ناقص؛ قفل تیک بازنمی‌گردد |

## حلقهٔ انضباط (S0–S5 روی مسیر اصلی)

| مرحله | وضعیت | یادداشت |
|---|---|---|
| S0 تعریف/طرح | انجام‌شده | `docs/product/*` · `docs/plans/goals-and-loop-closure.md` · ADR-003 |
| S1 فلگ + رویداد | انجام‌شده | `ProductEvent` · emitter · opt-out |
| S2 Home loop | انجام‌شده | `lengthDays` · معنا اجباری · unlogged · weekly review |
| S2b حذف بدهی | انجام‌شده | D9 گزینه B |
| S3 Goals data + bank | انجام‌شده | Goal/Habit/Checkin · memory parity · offline mutations |
| S4 Goals UI | انجام‌شده | `/goals` · اهداف امروز · bank pickers · goal_end |
| S5 KPI + docs + undo | انجام‌شده روی `main` (#85) | `adminGetDisciplineKpis` · docs sync · `DELETE_GOAL_CHECKIN` |
| S6 اعلان‌ها (طراحی) | طرح روی `main` | [`plans/notifications.md`](./plans/notifications.md) — اجرا فقط پس از تأیید |
| PWA update gating / self-heal | در حال اصلاح | تشخیص نسخه روی open/resume؛ بنر «به‌روزرسانی» بعد از خالی شدن صف؛ `skipWaiting` در install برای PWAهای گیرکرده — [`deployment-pwa.md`](./deployment-pwa.md) |
| D0 نقشهٔ صفحه / اصول طراحی | انجام‌شده روی `main` | [`design/screen-map.md`](./design/screen-map.md) · [`design/principles.md`](./design/principles.md) · [`design/roots.md`](./design/roots.md) · [`design/audit-baseline.md`](./design/audit-baseline.md) |
| D1 نگهبان مکانیکی / ratchet | انجام‌شده روی `main` (#88) | `npm run lint:design` · [`design/guards/baseline.json`](./design/guards/baseline.json) · alignment + glossary tests · [`design/screens.md`](./design/screens.md) اختیاری |
| D2 اصلاح UI یافته‌های ۱–۵ | در حال PR | تب چهارم Goals · تک‌ستون میدان · جلالی CreateGoal · glossary · baseline ↓ |

## ساختار فعلی تأییدشده (خلاصه)

```
server.ts                 # Express bootstrap + Vite + catch-all (~220 خط)
server/routes/            # خوشه‌های API
server/config/            # security + plans (canonical)
server/middleware/        # HTTP security middleware
server/db/                # Prisma + fallback حافظه
src/app/                  # TabShell, ModalHost, ImpersonationBanner, routing/
src/features/             # برش‌های دامنه (+ components داخلی)
src/shared/               # layout، charts، PWA، hooks، utils
src/sync/                 # barrelها + offlineQueue/ + directMutation/
src/context/              # BushidoContext + facades/
src/engine/               # امتیاز و Sensei قطعی
src/utils/                # فقط audioEffects, haptics, cycleValidation (واقعی، نه stub)
tests/{contracts,engine,features,security,server,sync}/
```

جزئیات نقشه: [`architecture.md`](./architecture.md)  
طرح فازها: [`plans/architecture-refactor.md`](./plans/architecture-refactor.md)
