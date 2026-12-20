# طرح بستن حلقهٔ انضباط + اهداف سلسله‌مراتبی (S0)

> **بازنگری ۲۰۲۶-۱۲-۲۱:** مدل روز این سند (پنج پایه با عادت پنجم، «ماموریت ویژه»، امتیاز ۸/۱۰ و ۱۰/۱۰) با PRD مستقل مالک جایگزین شد: چهار پایهٔ ثابت، «مأموریت امروز» از عادت‌های هدف، «روز پیشرو»، بدون امتیاز عددی. حقیقت فعلی: [ADR-038](../decisions/038-four-pillars-daily-mission-day-window.md) و [`domain-rules.md`](../current/domain-rules.md) §۲.۱.

> مرحلهٔ **S0** — فقط ممیزی و طرح؛ بدون کد محصول.  
> مرجع: پرامپت Saman (۲۰۲۶-۱۲-۱۰) · کد روی `main` مرجع حقیقت است اگر با docs تعارض داشته باشد.

علامت‌گذاری وضعیت: `[verified in code]` · `[claimed in docs only]` · `[decided: D#]` · `[proposal]` · `[undecided]`

---

## 1. حقایق تأییدشده در برابر ادعاها

| ادعا | وضعیت | شواهد |
|---|---|---|
| `DailyLog` ستون‌های boolean: wakeUp/workout/study/journal/hardTask/specialMission؛ unique روی `(userId,date)` و `(cycleId,date)` | `[verified in code]` | `prisma/schema.prisma` |
| عادت پنجم = اسلات `hardTask` با `Cycle.customHabitTitle/Subtitle` | `[verified in code]` | schema + `resolveFoundationHabits` |
| `endDate = start + 89` (۹۰ روز) در چند جا هاردکد | `[verified in code]` | بخش ۲ این سند |
| `targetTheme` اختیاری؛ پیش‌فرض پنهان وقتی خالی | `[verified in code]` | `CreateCycleModal.tsx`, `ArchivesView.tsx`, `bushidoCalculations` empty-cycle seed |
| روز بدون ردیف → virtual log، بدهی/غیرفعال | `[verified in code]` | `computeCycleMetrics` + `isVirtual` در `shared/engine/incompleteAutopsy.ts`؛ tooltip هیتمپ «ثبت نشده» |
| قفل رفتاری بدهی حذف شده؛ امروز با بدهی باز هم تیک می‌خورد | `[verified in code]` | `bushidoCalculations.ts` «today is never locked»؛ `BattlefieldView` «Incomplete past days no longer block» |
| docs هنوز قفل بدهی را توصیف می‌کنند | `[claimed in docs only]` vs code | `flows.md`, `cycle-journey-spec.md`, `mvp-scope.md`, `overview.md` |
| قفل بدهی عمداً حذف شده؛ بازنگردد | `[decided: D9 path]` + تأیید Saman ۲۰۲۶-۱۲-۱۰ | پرامپت §1 |
| Review Point دوره‌ای در کد نیست | `[verified in code]` | بدون مدل `Review`؛ بدون کارت weekly |
| `POST /api/events/batch` پیاده نیست | `[verified in code]` + docs | seam در `server/routes/index.ts`؛ `analytics-kpi.md` |
| persistence دوگانه Prisma + memory/file | `[verified in code]` | `server/db/base.ts` |
| offline write-ahead + queue + revision | `[verified in code]` | `src/sync/offlineQueue/*`, `directMutation/*` |
| `isCourtReady = remainingDays===0 && incompleteUnresolvedCount===0 && logsCount>=85` | `[verified in code]` | `bushidoCalculations.ts:553` |
| Goal Manager / درخت هدف deferred در MVP docs | `[claimed in docs only]` | `mvp-scope.md` §4 — با پرامپت تعارض؛ اهداف در S3–S4 می‌آیند `[decided]` |

### تعارض‌های کد ↔ docs ↔ پرامپت (فهرست کامل برای S0)

1. **قفل بدهی:** docs می‌گویند قفل تا کالبدشکافی؛ کد قفل ندارد. اصلاح docs در **S2** (`flows`, `cycle-journey-spec`, `mvp-scope`, `overview`). `[verified in code]`
2. **معنای چرخه:** docs/journey می‌خواهند معنا شفاف؛ کد پیش‌فرض پنهان می‌گذارد. S2 حذف پیش‌فرض + اجباری‌کردن. `[decided]`
3. **ثبت‌نشده ≠ شکست:** کد virtual را مثل بدهی/سوخته حساب می‌کند؛ پرامپت می‌خواهد `unlogged` جدا. S2. `[decided]`
4. **Goal Tree deferred:** `mvp-scope` معوق؛ پرامپت Goals را قفل کرده. S3–S4. `[decided]`
5. **نام عادت اول:** UI/`FOUNDATION_HABITS` = «تنظیم خواب»؛ docs ریشه (`BUSINESS_LOGIC…`, `BENCHMARKS`, `ADMIN_METRICS…`) و Sensei/seed هنوز «سحرخیزی». S2 sweep. `[verified in code]`
6. **آستانه‌های KPI بدون منبع:** `analytics-kpi.md` (≥۴۰٪ day-3 و …) بدون baseline. S5 برچسب working default. `[decided: §7.3]`
7. **شماره ADR:** فایل جدید طبق پرامپت `008-goals-hierarchy-and-events.md` است در حالی که `003-no-day-freeze.md` موجود است. `[proposal]` بعداً به `008` تغییر نام داده شود اگر Saman بخواهد یک‌دست شود؛ فعلاً مسیر پرامپت حفظ شد.

---

## 2. فهرست هر لیترال ۸۹ / ۹۰ مرتبط با طول چرخه

| فایل | کاربرد | یادداشت |
|---|---|---|
| `shared/engine/bushidoCalculations.ts` | `addDaysToDate(..., 89)`؛ `elapsedDays`/`remainingDays` با سقف ۹۰ | هستهٔ موتور |
| `src/features/cycles/CreateCycleModal.tsx` | endDate +۸۹؛ UI «۹۰ روز» | ساخت چرخه |
| `src/features/archives/ArchivesView.tsx` | +۸۹ overlap؛ `elapsedDays >= 90` | بایگانی/چرخه جدید |
| `shared/engine/incompleteAutopsy.ts` | fallback end = start+۸۹ | کالبدشکافی |
| `src/context/BushidoContext.tsx` | +۸۹ create/resolve | context |
| `src/App.tsx` | +۸۹ create/resolve | shell |
| `shared/engine/cycleValidation.ts` | +۸۹ overlap | اعتبارسنجی |
| `src/data/initialData.ts` | +۸۹ دمو | seed کلاینت |
| `src/shared/components/charts/TacticalHeatmap90.tsx` | `length: 90` | هیتمپ |
| `src/shared/components/charts/ChartLoadingFallback.tsx` | اسکلت ۹۰ سلول | UI |
| `src/features/dashboard/CycleDashboardView.tsx` | `/ 90` درصد پیشرفت | داشبورد |
| `src/features/court/BushidoCourtView.tsx` | `logsCount \|\| 90` | دیوان |
| `src/features/archives/ArchivesView.tsx` | `logsCount \|\| 90` | حکم |
| `shared/types.ts` | کامنت start+۸۹ | نوع |
| `shared/config/plans.ts` | `durationDays: 90` پلن VIP | **پلن اشتراک** — جدا از `Cycle.lengthDays` |
| `src/features/admin/*` | تمدید VIP ۹۰ روز؛ فیلتر analytics `90d` | ادمین — جدا از طول چرخه محصول |
| `shared/utils/dateUtils.ts` | آرایهٔ روز ژولیوسی شامل ۹۰ | **تقویم** — دست نزن |

جایگزینی هدف (S2): همهٔ موارد مرتبط با طول **چرخهٔ محصول** → `cycle.lengthDays` (پیش‌فرض ۹۰؛ انتخاب ۳۰|۹۰). `[decided]`

---

## 3. تست‌هایی که در مراحل بعد عوض می‌شوند

| تست | مرحله | دلیل |
|---|---|---|
| `tests/contracts/incomplete-autopsy-contract.test.ts` | S2 / S2b | unlogged؛ حذف بدهی (S2b) |
| `tests/engine/phase1-compliance.test.ts` | S2 / S2b | قرارداد روز/بدهی |
| `tests/engine/engine.test.ts` | S2 | lengthDays ۳۰/۹۰؛ court gate |
| `tests/engine/logical-today-cutoff.test.ts` | — | فقط اگر مرز روز عوض شود (نمی‌شود؛ D8) |
| `tests/features/missed-day-review-prompt.test.ts` | S2 | واریانت unlogged |
| `tests/features/adaptive-shell-nav.test.ts` | S4 | فقط اگر bottom-nav عوض شود — طبق D4 **عمداً عوض نمی‌شود** در compact |
| `tests/features/client-router.test.ts` | S4 | مسیر `/goals` |
| `tests/sync/*` (compaction/ownership) | S3 | mutationهای Goal/Habit/Checkin/Review |
| `tests/server/*` + `tests/security/*` | S1 | events batch، opt-out، free-text reject |
| قراردادهای naming Sensei/API | S2 | سحرخیزی → تنظیم خواب (user-facing) |

قانون: هیچ تستی برای سبز شدن تضعیف/حذف نشود؛ تغییر قرارداد عمدی در PR توضیح داده شود. `[decided: §9]`

---

## 4. تصمیم ناوبری Goals (D4)

**`[decided: D4]`**

| سطح | رفتار |
|---|---|
| مسیر | `/goals` (canonical) + flag `goals` |
| Bottom capsule (compact) | **همان ۳ تب** می‌ماند: میدان نبرد / اتاق فرماندهی / بیشتر — `grid-cols-3` و `adaptive-shell-nav` سبز می‌مانند |
| ورود Goals در compact | بخش «اهداف امروز» روی Battlefield + ردیف در شل «بیشتر» (`profile`) |
| Navigation Rail (medium/expanded) | آیتم چهارم «اهداف» بعد از داشبورد `[proposal]` پیاده‌سازی در S4 |
| Home جدا از Goals | Home = چرخهٔ موجود؛ Goals روی امتیاز/استریک/بدهی خانه اثر ندارد `[decided: §2.2]` |

جایگزین ردشده: ۴ ستون در bottom-nav v1 (ریسک تست/چگالی لمسی).

---

## 5. طرح مایگریشن (افزودنی؛ Prisma ۶.۴.۰)

ترتیب پیشنهادی PRها (هر کدام یک migrate در صورت نیاز):

| مرحله | تغییر schema | memory-store |
|---|---|---|
| S1 | `User.analyticsOptOut`؛ مدل `ProductEvent` | `base.ts` + `server/db/events.ts` |
| S2 | `Cycle.lengthDays`؛ `Cycle.meaningSource`؛ `Cycle.customHabitBankId?` | cycles CRUD |
| S2b | **بدون** حذف ستون؛ فقط موتور/UI | — |
| S3 | `Goal`, `GoalHabit`, `GoalCheckin`, `Review` + back-relations | `goals.ts`, `reviews.ts` |

قانون دادهٔ معنا: چرخه‌هایی که `targetTheme` برابر یکی از رشته‌های پیش‌فرض شناخته‌شده است → `meaningSource='legacy_default'`؛ متن دست نخورده. رشته‌های شناخته‌شدهٔ فعلی `[verified in code]`:

- `انضباط پایدار و تمرکز روی یک هدف واقعی` (`CreateCycleModal`, `ArchivesView`)
- `تسلط بر سحرخیزی و دیسیپلین آهنین` (`bushidoCalculations` empty seed)
- `تسلط بر سحرخیزی، ۱۰۰ ساعت کار عمیق و ثبات در ورزش روزانه` (`initialData`, `server/db/base.ts` seed)

اعتبارسنجی: zod در `server/utils/validation.ts`؛ رد end−start>۸۹، فرزند خارج والد، عمق>۲، parent cycle، self-parent. `[decided: §4]`

---

## 6. ریسک‌ها

| ریسک | شدت | کاهش |
|---|---|---|
| دو بک‌اند (Prisma/memory) از هم دور شوند | بالا | هر entity جدید در هر دو؛ تست server روی هر دو |
| `App.tsx` / `BushidoContext` غول‌پیکر هنگام افزودن Goals | متوسط | feature folders؛ بدون mass-move (D12) |
| ADR شمارهٔ تکراری `003` | پایین | ثبت در README؛ `[proposal]` rename به 008 |
| حذف بدهی (S2b) قرارداد تست وسیع | بالا | PR جدا و revertable |
| رویدادهای محصولی بدون به‌روز کردن متن حقوقی | متوسط | D1: flag برای انسان روی security/retention docs |
| هیتمپ/داشبورد هنوز ۹۰سلولی وقتی lengthDays=۳۰ | متوسط | S2 پارامتریک کردن heatmap |
| `logsCount >= 85` برای چرخهٔ ۳۰ بی‌معنا | بالا (پس از ۳۰روز) | S2b حذف gate حداقل لاگ |

---

## 7. برنامهٔ جاروی نام کهنه («سحرخیزی» / Wake Up)

User-facing و seed (S2؛ کلید DB `wakeUp` پایدار می‌ماند):

| مسیر | نوع |
|---|---|
| `shared/engine/deterministicSensei.ts` | کپی مربی («سحرخیزی») |
| `src/features/cycles/CreateCycleModal.tsx` | دو placeholder |
| `src/data/initialData.ts` | targetTheme دمو |
| `server/db/base.ts` | seed targetTheme |
| `shared/engine/bushidoCalculations.ts` | empty-cycle default theme |
| `src/features/archives/ArchivesView.tsx` | در صورت matching جستجو/کپی |
| `shared/engine/deterministicSensei.ts` | پاسخ/عبارات کالبدشکافی محلی |
| `shared/types.ts` | کامنت نمونه |
| `docs/API_ROUTING.md` | مثال سحرخیزی / Wake Up |
| `BUSINESS_LOGIC_AND_ENGINE.md`, `BENCHMARKS.md`, `ADMIN_METRICS_AND_LOGIC.md`, `DESIGN_SYSTEM.md` | docs زنده با «سحرخیزی» |
| `tests/engine/engine.test.ts`, `tests/contracts/api-routing-contracts.test.ts` | fixture/rules |

`docs/archive/**` تاریخی — دست نخورده `[decided: §8]`.

Grep پایه برای S2: `سحرخیز|Wake Up` (به‌علاوه مرور hitsی `wake` فقط جایی که برچسب UI است، نه کلید فیلد).

---

## 8. نقشهٔ مراحل (یادآوری؛ اجرا از S1)

| مرحله | محتوا | فلگ‌ها |
|---|---|---|
| **S0** (این PR) | طرح + ADR + تعریف محصول + audit ساختار + register اعداد | — |
| S1 | flags + events + opt-out | `analyticsEvents` |
| S2 | lengthDays، معنا اجباری، unlogged، weekly review، naming | `cycleLength30`, `weeklyReview` |
| S2b | حذف بدهی قابل برگشت (D9) | — |
| S3 | Goals/Bank/Review data layer | `goals`, `goalHierarchy`, `habitBank` OFF در prod (تا S4) |
| S4 | Goals UI + reviews + bank pickers | `goals`, `goalHierarchy`, `habitBank` ON در prod (env-overridable) |
| S4 | UI Goals + bank pickers + goal-end review | همان |
| S5 | Admin KPI + docs نهایی | — |
| S6 | فقط طرح اعلان‌ها | — |

---

## 9. Acceptance S0

- [x] `docs/plans/goals-and-loop-closure.md`
- [x] `docs/decisions/008-goals-hierarchy-and-events.md`
- [x] `docs/product/definition.md` (A–H)
- [x] `docs/product/code-structure-audit.md` (I)
- [x] `docs/plans/arbitrary-values-register.md`
- [x] بدون تغییر کد محصول
- [x] هر مفهوم §11 کارت دارد (در definition / audit)
- [x] تعارض‌ها فهرست شده‌اند
