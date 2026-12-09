# وضعیت ساختار کد (اسنپ‌شات مستندات)

> **تاریخ اسنپ‌شات:** ۹ دسامبر ۲۰۲۶ (Asia/Tehran)  
> **مرجع `main`:** `2cbb3fb` (پس از merge PRهای #33–#37)  
> **هدف این فایل:** جلوی توصیف ساختار «هدف» به‌جای «واقعی» را بگیرد. قبل از باز کردن PR مستندات، `main` دوباره چک شد.

## میان‌بازآرایی (mid-refactor)

| حوزه | وضعیت روی `main` | یادداشت |
|---|---|---|
| `server/routes/*` | **انجام‌شده** | health، auth، cycles، logs، ai، bootcamp، payment، admin استخراج شده؛ `server.ts` ≈ ۲۲۰ خط bootstrap |
| Admin سه تب | **انجام‌شده** | `AdminAnalyticsTab` / `AdminUsersTab` / `AdminSubscriptionsTab` |
| Auth / Archives / Profile | **انجام‌شده** | پنل‌ها و سکشن‌ها زیر `features/*/components` |
| Dashboard + Navbar | **انجام‌شده** | تب‌های Overview/Heatmap/Analytics؛ قطعات hub در `navbar/` |
| دسته‌بندی `tests/` | **در صف** | هنوز ~۶۶ فایل flat در ریشهٔ `tests/`؛ runner از قبل recursive است |
| Slim کردن `App.tsx` | **در صف** | هنوز ≈ ۲۰۷۴ خط (shell + sync + modal host) |
| تجزیهٔ `BattlefieldView` | **در صف** | هنوز یک view یکپارچه |
| شکستن `BushidoContext` | **در صف** | facade دامنه‌ای بعدی |
| ماژول‌بندی داخلی `src/sync` | **در صف** | مسیر پوشه منتقل شده؛ فایل‌های بزرگ باقی است |
| بازنشستگی stubهای `src/components` و `src/utils` | **در صف** | re-export برای سازگاری |
| یکپارچه‌سازی `server/security` vs middleware | **در صف** | |
| Prisma 7 | **عمداً معوق** | قفل روی ۶.۴.۰ — ADR-001 |

## ساختار فعلی تأییدشده (خلاصه)

```
server.ts                 # Express bootstrap + Vite + catch-all
server/routes/            # خوشه‌های API
server/db/                # Prisma + fallback حافظه
src/app/routing/          # روتر کلاینت
src/features/             # برش‌های دامنه (battlefield, admin, bootcamp, …)
src/shared/               # layout، charts، PWA، hooks، utils
src/sync/                 # offline queue، write-ahead، reconciliation
src/engine/               # امتیاز و Sensei قطعی
tests/                    # هنوز flat
```

جزئیات نقشه: [`architecture.md`](./architecture.md)  
طرح فازها (خارج از ریپو، منبع هماهنگی): store `plans/architecture-refactor.plan.md`
