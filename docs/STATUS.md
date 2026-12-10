# وضعیت ساختار کد (اسنپ‌شات مستندات)

> **تاریخ اسنپ‌شات:** ۲۰ آذر ۱۴۰۵ / ۱۰ دسامبر ۲۰۲۶ (Asia/Tehran)  
> **مرجع:** پس از merge S0–S6 + D0–D3 + PWA update روی `main`؛ تأیید نهایی D4  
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
| Slim کردن shell از `App.tsx` | **انجام‌شده + D3** | `AppTabShell` / `AppModalHost` / `AppImpersonationBanner` + hooks اهداف/مودال/shell در `src/app/`؛ `App.tsx` ≈ ۲۰۵۹ خط (قبل از D3 ≈ ۲۳۸۶) |
| تجزیهٔ `BattlefieldView` | **انجام‌شده** | `BattlefieldDayNavigator` / `HabitCard` / `CoachBanner` / `ScoreHeader`؛ view هماهنگ‌کننده ≈ ۱۲۷۷ خط |
| facadesی `BushidoContext` | **انجام‌شده** | `useBushidoSession` / `Cycle` / `SyncStatus` / `Ui`؛ `useBushido` پایدار؛ context ≈ ۱۲۳۴ خط |
| ماژول‌بندی داخلی `src/sync` | **انجام‌شده** | `offlineQueue/{replayLock,queueState,replay}` و `directMutation/{helpers,dailyLogMutation,cycleMutations}` پشت barrel عمومی |
| بازنشستگی stubهای سازگاری | **انجام‌شده** | `src/components/` حذف؛ stubهای re-export در `src/utils/` حذف؛ باقی‌ماندهٔ واقعی: `audioEffects` / `haptics` / `cycleValidation` |

## عمداً معوق (تصمیم کاربر / موج جدا)

| حوزه | وضعیت | یادداشت |
|---|---|---|
| Prisma ۷ | **عمداً معوق** | قفل روی ۶.۴.۰ — [`adr/001-prisma-hold-at-6.4.0.md`](./adr/001-prisma-hold-at-6.4.0.md) |
| Express ۵ / Vite major | **عمداً معوق** | خارج از مسیر سبز فعلی |
| Node ۲۴ | **عمداً معوق** | engines: `>=22 <23` |
| اعلان/یادآور (S6) | **طراحی آمادهٔ تأیید؛ اجرا معوق** | ممیزی+طرح در [`plans/notifications.md`](./plans/notifications.md) — بدون کد/schema تا پاسخ سامان به بخش ج |
| حذف بدهی (S2b / D9) | **انجام‌شده روی `main`** | بدون شمارنده/gate بدهی؛ حکم با `remainingDays===0`؛ واژگان UI = روز ناقص؛ قفل تیک بازنمی‌گردد |
| جاروی legacy (بدون کاربر) | **PR #101** | ADR-020؛ حذف اثرانگشت معنا؛ rename `debt`/`burned_*` → `alert`/`incomplete`/`reviewed`؛ purge بدون adopt |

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
| W1 قصد اجرا روی عادت هدف | PR جاری | فیلدهای اختیاری `intention*` · قالب بانک `focus_if_then` · ADR-019 · بدون تغییر موتور امتیاز |
| S6 اعلان‌ها (طراحی) | طرح روی `main` | [`plans/notifications.md`](./plans/notifications.md) — اجرا فقط پس از تأیید |
| PWA update gating / self-heal | انجام‌شده روی `main` (#90) | تشخیص نسخه روی open/resume؛ بنر پس از صف واقعی؛ `skipWaiting` self-heal — [`deployment-pwa.md`](./deployment-pwa.md) |
| PWA update model A/B/D | در حال PR | پل sync→safety؛ auto-apply idle/nav؛ `forceUpdate`/`minClientBuild`؛ C (skipWaiting شرطی) عمداً نه — [`deployment-pwa.md`](./deployment-pwa.md) |
| D0 نقشهٔ صفحه / اصول طراحی | انجام‌شده روی `main` (#87) | [`design/screen-map.md`](./design/screen-map.md) · [`design/principles.md`](./design/principles.md) · [`design/roots.md`](./design/roots.md) · [`design/audit-baseline.md`](./design/audit-baseline.md) |
| D1 نگهبان مکانیکی / ratchet | انجام‌شده روی `main` (#88) | `npm run lint:design` · [`design/guards/baseline.json`](./design/guards/baseline.json) · alignment + glossary tests · [`design/screens.md`](./design/screens.md) اختیاری |
| D2 اصلاح UI یافته‌های ۱–۵ | انجام‌شده روی `main` (#89) | تب چهارم Goals · تک‌ستون میدان · جلالی CreateGoal · glossary · baseline ۲۸۰ |
| D3 سخت‌سازی کیفیت کد | انجام‌شده روی `main` (#91) | typed `RepoError` · shrink App · KPI window+index · [`plans/db-dual-backend-options.md`](./plans/db-dual-backend-options.md) · finding 6/7 |
| D4 تأیید نهایی + گزارش | PR جاری | گیت‌ها سبز · اسکرین ۳۲۰/۳۹۰/۱۴۴۰/۱۹۲۰ · baseline ۲۷۶ · leftovers فهرست‌شده |

### D4 — اضافات تأیید نهایی

| گیت / سنجه | نتیجه روی `main` (پیش از PR D4) |
|---|---|
| `prisma generate` + `lint` + `lint:design-tokens` + `lint:design` + `docs:check-links` + `test` + `build` | همه OK |
| تست‌ها | ۱۲۴۹ pass / ۱ skip / ۰ fail (۱۲۵۰) |
| نقض design ratchet | **۲۷۶** (= baseline) |
| `screens.mjs` | `misalign=0` · `overflow=0` در ۳۲۰/۳۹۰/۱۴۴۰/۱۹۲۰ |
| اسکرین واقعی | `/opt/cursor/artifacts/d4/*.png` (۲۰ فایل) |

### فایل‌های باقی‌مانده > ۸۰۰ خط (اسنپ‌شات D4) و توصیه

| فایل | خطوط | توصیهٔ یک‌خطی |
|---|---:|---|
| `src/App.tsx` | ≈۲۰۵۹ | ادامهٔ استخراج orchestration (نه صف آفلاین/providers) — سؤال د.۳ |
| `src/sync/offlineQueue/queueState.ts` | ≈۱۹۷۲ | تجزیه فقط با تست قرارداد replay |
| `src/features/battlefield/BattlefieldView.tsx` | ≈۱۲۷۷ | استخراج بلوک‌های روز/اهداف امروز باقی‌مانده |
| `src/context/BushidoContext.tsx` | ≈۱۲۳۴ | facades هست؛ slim بیشتر فقط با حفظ `useBushido` |
| `src/sync/storageUtils.ts` | ≈۱۱۵۸ | جدا کردن storage خالص از صف/اکانت |
| `src/sync/offlineQueue/replay.ts` | ≈۱۰۶۵ | قفل قرارداد قبل از لمس |
| `src/features/admin/AdminView.tsx` | ≈۱۰۵۱ | انتقال منطق تب‌ها به `Admin*Tab` کامل‌تر |
| `src/sync/directMutation/cycleMutations.ts` | ≈۹۵۹ | نگه تا قرارداد mutation پایدار شود |
| `src/sync/syncOrchestrator.ts` | ≈۹۳۷ | تجزیهٔ trigger/policy جدا از اجرا |
| `server/db/goals.ts` | ≈۹۳۷ | استخراج `GoalsRepository` (طرح dual-backend — سؤال د.۱) |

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


## بستن شکاف اسناد (docs-only)

روی شاخهٔ docs gap-closure: فهرست `docs/README`، واژه‌نامه، `docs/decisions/` (۰۰۹–۰۱۵ + اسنپ‌شات دفترچه)، هم‌ترازی architecture/api/testing/DESIGN_SYSTEM با S3–D4، پورت مشخصات store (رقبا-شکاف / motion / responsive). بخش‌های PWA در این فایل و `deployment-pwa`/`RUNBOOK` توسط این کار دست نخورده‌اند.

### همگام‌سازی store → docs (۲۰ آذر ۱۴۰۵ شب / ۱۰ دسامبر ۲۰۲۶)

- اسنپ‌شات دفترچه: بخش‌های **ذ / ض / ط** + جدول تأیید/باز
- پورت: `design/information-architecture.md` · `research/design-direction-research.md` · `product/workbook-ideas-evaluation.md` · `product/bushido-mvp-summary.md`
- گزارش‌های موج (هم‌تراز `main`): `archive/security-review-report.md` · `archive/bug-hunt-report.md` · `archive/frontend-qa-report.md`
- ADR-018: تغییر نام فایل به `018-shell-docked-flat.md` (محتوای docked/flat؛ شناور دسکتاپ باطل)
- عمداً نیاورده: PDFهای uploads · یادداشت‌های `internal/` · `responsive-pr*` · `discipline-loop-open-questions` (پاسخ‌داده‌شده در ت) · `ux-copy-guide` / `analytics-kpi-plan` (نسخهٔ ریپو جلوتر است) · `documentation-audit` (مقطعی و بخشاً بسته‌شده)
