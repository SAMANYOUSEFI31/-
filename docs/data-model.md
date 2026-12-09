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
| `Cycle` | `startDate`/`endDate` رشتهٔ `YYYY-MM-DD`؛ `customHabitTitle`/`Subtitle`؛ `revision`؛ `rules[]`؛ `verdict` JSON |
| `DailyLog` | عادت‌ها: `wakeUp` `workout` `study` `journal` `hardTask` `specialMission`؛ `failureReason` اختیاری؛ `revision`؛ `lastClientOperationId`؛ unique روی `(cycleId,date)` و `(userId,date)` |
| `OtpCode` | چالش OTP با سقف تلاش |
| `Subscription` | `planId`، `authority` یکتا، وضعیت PENDING/SUCCESS/FAILED |
| `BootcampProgress` | پیشرفت درس‌ها با `revision` و idempotency |
| `ProductEvent` | رویداد محصولی (S1): `name`، `props` JSON تخت، `clientTs`/`serverTs`، `sessionId?`، `appVersion?`؛ FK اختیاری به User با Cascade |

`DayStatus.FROZEN` در enum مانده ولی مسیر محصول فریز حذف شده — نباید نوشته شود.

Memory-store: مجموعهٔ `productEvents` در `server/db/base.ts` + CRUD در `server/db/events.ts` هم‌تراز Prisma.

## مایگریشن‌های موجود

```
20260901_initial_baseline
20260903_phase2b_otp_persistence
20260905_phase4b_durable_idempotency
20260905_phase4_concurrency_tokens
20260906_bootcamp_entitlement_and_progress
20260907_cycle_custom_habit
20261210_s1_product_events_analytics_opt_out
```

## قوانین ایمنی

1. در `build` / `vercel-build` فقط `prisma generate` — **نه** `db push` و **نه** `--accept-data-loss`.
2. پروداکشن: `npm run db:migrate:deploy` (یا `prisma migrate deploy`).
3. تأیید مایگریشن روی DB یک‌بارمصرف: `npm run db:migrations:verify` (در CI).
4. بدون `DATABASE_URL` سرور روی حافظه/فایل محلی (در Vercel: `/tmp/bushido_local_db.json`) کار می‌کند — برای دادهٔ پایدار تجاری کافی نیست.
5. هم‌زمانی: فیلد `revision` روی Cycle/DailyLog/BootcampProgress؛ کلاینت write-ahead + replay.

جزئیات حذف حساب: [`DATA_RETENTION_AND_ACCOUNT_DELETION.md`](./DATA_RETENTION_AND_ACCOUNT_DELETION.md).


## S2 additive: Cycle length/meaning + Review

- `Cycle.lengthDays` (Int, default 90; 30|90)
- `Cycle.meaningSource` (`user` | `legacy_default`)
- `Cycle.customHabitBankId` (optional)
- `Review` model: scope/decision/period/note/revision (dual backend)
