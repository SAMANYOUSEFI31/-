# مدل داده و قوانین Prisma

منبع حقیقت: `prisma/schema.prisma` و پوشهٔ `prisma/migrations/`.

## قفل نسخه

| ابزار | نسخه | دلیل |
|---|---|---|
| Prisma / `@prisma/client` | **۶.۴.۰** | Dependabot روی Prisma 6.13+ با `npm audit --audit-level=high` در CI می‌شکند؛ ارتقا به ۷ در PR جدا (ADR-001). Ignore در `.github/dependabot.yml`. |
| Node | **`>=22 <23`** | `package.json` engines + CI `node-version: 22` (ADR-002). |

## مدل‌ها (خلاصه)

| مدل | نکات تأییدشده از schema |
|---|---|
| `User` | phone/email؛ `tier`؛ `bootcampExpiresAt`؛ `vipExpiresAt`؛ `nightOwlCutoffHour`؛ `accentTheme`؛ `tokenVersion`؛ `analyticsOptOut` (S1، پیش‌فرض false) |
| `Cycle` | `startDate`/`endDate`؛ `lengthDays` (۳۰\|۹۰)؛ `meaningSource`؛ `customHabitTitle`/`Subtitle`؛ `customHabitBankId?`؛ `revision`؛ `rules[]`؛ `verdict` JSON |
| `DailyLog` | عادت‌ها: `wakeUp` `workout` `study` `journal` `hardTask` `specialMission`؛ `failureReason` اختیاری؛ `revision`؛ `lastClientOperationId`؛ unique روی `(cycleId,date)` و `(userId,date)` |
| `OtpCode` | چالش OTP با سقف تلاش |
| `Subscription` | `planId`، `authority` یکتا، وضعیت PENDING/SUCCESS/FAILED |
| `BootcampProgress` | پیشرفت درس‌ها با `revision` و idempotency |
| `ProductEvent` | رویداد محصولی (S1): `name`، `props` JSON تخت، `clientTs`/`serverTs`، `sessionId?`، `appVersion?`؛ FK اختیاری به User با Cascade |
| `Review` | مرور تصمیم‌دار (S2): `scope` weekly/goal_end/cycle_end؛ `decision`؛ `note` ≤۲۸۰؛ `revision` |
| `Goal` | هدف سلسله‌مراتبی (S3): `parentId?`؛ `startDate`/`endDate`؛ `status` active/completed/stopped/archived؛ بدون hard-delete از API (D7) |
| `GoalHabit` | عادت هدف: `daysOfWeek` به‌صورت JS getDay 0-6؛ کپی از بانک (`bankItemId`/`bankVersion`)؛ قصد اجرای اختیاری `intentionCue`/`intentionAction`/`intentionObstacle`/`intentionFallback` (PR-W1) |
| `GoalHabitLink` | پیوند چند-به-چند عادت↔هدف (M2، ADR-024): `countFrom`، `unlinkedAt`/`unlinkedOn`، `pastPeriods`؛ unique `(goalId, goalHabitId)`؛ `GoalHabit.goalId` منسوخ و nullable |
| `GoalPillarLink` | پیوند فقط‌خواندنی هدف به پایهٔ خانه (`pillarKey`)؛ ثبت از `DailyLog` خوانده می‌شود و هرگز نوشته نمی‌شود |
| `GoalCheckin` | وضعیت روز: `done`/`missed`؛ نبود ردیف = unlogged؛ unique `(goalHabitId, date)` |

`DayStatus` فقط `STANDARD` | `INCOMPLETE` است (فریز و `BURNED` حذف شدند — ADR-020).

Memory-store: مجموعه‌های `productEvents`، `reviews`، `goals`، `goalHabits`، `goalCheckins`، `goalHabitLinks`، `goalPillarLinks` در `server/db/base.ts` + CRUD در `server/db/{events,reviews,goals}.ts` هم‌تراز Prisma.

## مایگریشن‌های موجود

```
20260901_initial_baseline
20260903_phase2b_otp_persistence
20260905_phase4b_durable_idempotency
20260905_phase4_concurrency_tokens
20260906_bootcamp_entitlement_and_progress
20260907_cycle_custom_habit
20261210_s1_product_events_analytics_opt_out
20261210_s2_cycle_length_meaning_review
20261210_s3_goals_habits_checkins
20261210_w1_habit_implementation_intention
```

## قوانین ایمنی

1. در `build` / `vercel-build` فقط `prisma generate` — **نه** `db push` و **نه** `--accept-data-loss`.
2. پروداکشن: `npm run db:migrate:deploy` (یا `prisma migrate deploy`).
3. تأیید مایگریشن روی DB یک‌بارمصرف: `npm run db:migrations:verify` (در CI).
4. بدون `DATABASE_URL` (فقط توسعه و تست) سرور روی حافظهٔ فرار کار می‌کند که با هر راه‌اندازی خالی است؛ فایل JSON دیگر وجود ندارد (تصمیم مالک ۸، ADR-027 §۶). تولید بدون پایگاه داده راه نمی‌افتد.
5. هم‌زمانی: فیلد `revision` روی Cycle/DailyLog/BootcampProgress؛ کلاینت write-ahead + replay.

جزئیات حذف حساب: [`DATA_RETENTION_AND_ACCOUNT_DELETION.md`](./DATA_RETENTION_AND_ACCOUNT_DELETION.md).


## S2 additive: Cycle length/meaning + Review

- `Cycle.lengthDays` (Int, default 90; 30|90)
- `Cycle.meaningSource` (همیشه `user`؛ مسیر `legacy_default` حذف شد — ADR-020)
- `Cycle.customHabitBankId` (optional)
- `Review` model: scope/decision/period/note/revision (dual backend)

## S3 additive: Goals + GoalHabit + GoalCheckin

- `Goal` / `GoalHabit` / `GoalCheckin` با FK Cascade به User؛ `Goal.parentId` → `Goal.id` با `ON DELETE SET NULL`
- سقف تعداد در `src/config/limits.ts` پیش‌فرض `null` (نامحدود؛ تأیید Saman)
- بانک عادت استاتیک: `src/data/habitBank.ts` (`HABIT_BANK_VERSION = 1`؛ قالب قصد اجرا `focus_if_then`)
- موتور خالص: `src/engine/goalsEngine.ts` (فقط شمارش؛ بدون امتیاز/استریک؛ فیلدهای قصد اجرا در موتور نیستند)

## W1 additive: optional implementation intention on GoalHabit

- ستون‌های nullable: `intentionCue` · `intentionAction` · `intentionObstacle` · `intentionFallback` (اختیاری بودن محصولی؛ بدون shim دادهٔ قدیمی — اپ هنوز کاربر فعال ندارد)
- فقط در UI اهداف/بانک؛ نه میدان نبرد و نه تیک روزانه
- بدون تغییر قوانین امتیاز ۱۰نمره‌ای
- API پشت فلگ `goals` (از S4 در پروداکشن پیش‌فرض ON؛ با `FEATURE_FLAG_GOALS=false` خاموش می‌شود)
- S5: `DELETE /api/goal-checkins` با `expectedRevision` — undo تیک به unlogged؛ صف آفلاین `DELETE_GOAL_CHECKIN`
- S5 KPI: `GET /api/admin/discipline-kpis?range=` از جداول + رویدادها (بدون مدل جدید)


## لایهٔ خطا (D3)

`server/db/errors.ts` — `RepoError` و زیرکلاس‌ها برای goals/reviews/events. طرح یکسان‌سازی کامل دو پشتیبان: [`../plans/db-dual-backend-options.md`](../plans/db-dual-backend-options.md).
