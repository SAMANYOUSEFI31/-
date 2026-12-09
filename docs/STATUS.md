# وضعیت ساختار کد (اسنپ‌شات مستندات)

> **تاریخ اسنپ‌شات:** ۹ دسامبر ۲۰۲۶ (Asia/Tehran)  
> **مرجع `main`:** `641e9ca` (پس از merge #60 — بازنشستگی stubها)  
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
| seamهای cycle-journey | **عمداً باز** | کامنت‌های extension در `server/routes/*`؛ بدون پیاده‌سازی رویداد محصول |
| حذف بدهی (S2b / D9) | **انجام‌شده روی شاخه S2b** | بدون شمارنده/gate بدهی؛ حکم با `remainingDays===0`؛ واژگان UI = روز ناقص |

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
