# صف آفلاین، کنترل هم‌زمانی و همگام‌سازی زنده (Offline & Sync SSOT)

> **آخرین هم‌ترازی با کد:** ۲۳ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۱۴ (تأییدشده از `src/App.tsx`، `src/app/useLiveSync.ts`، `server/routes/sync.routes.ts`، `docs/current/flows/08-offline-sync-update.md` و `ADR-030` / `ADR-031`)
>
> **منبع حقیقت برای:** معماری Offline-First، صف پیش‌نویس (`write-ahead`)، مدیریت تیک‌های پشت‌سرهم، قرنطینه، آشتی داده (Reconciliation) و همگام‌سازی زنده بین تب‌ها و دستگاه‌ها.
>
> **آنچه در این سند نیست:** فهرست کامل مسیرهای HTTP (`api.md`) و چرخهٔ به‌روزرسانی PWA (`deployment-pwa.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **نوشتن محلی اول (Write-Ahead):** هر تغییر کاربر (به‌جز احراز هویت، پرداخت و بازنشانی) ابتدا در `localStorage` ذخیره و به‌صورت خوش‌بینانه در UI نمایش داده می‌شود، سپس به سرور ارسال می‌گردد.
2. **جداسازی کامل بر اساس مالک (**`ownerId`**):** کلیدهای وضعیت محلی، صف آفلاین و قرنطینه به شناسهٔ حساب اسکوپ می‌شوند؛ صف حساب A هرگز با توکن حساب B پخش نمی‌شود.
3. **ایمنی در برابر خطای موقت و ۴۰۱:** خطای شبکه، `5xx` و `429` هرگز نوشتهٔ کاربر را پاک نمی‌کنند. پاسخ `401` پخش صف را متوقف می‌کند اما صف را تا ورود مجدد نگه می‌دارد.
4. **یک درخواست در جریان برای هر روز (**`ADR-030 §1`**):** تیک‌های پشت‌سرهم روی یک روز از طریق `keyedLatestWriter` صف‌بندی می‌شوند؛ آخرین نیت کاربر همیشه برنده است و `revision` هرگز هم‌زمان با `expectedRevision` ارسال نمی‌شود.
5. **ممنوعیت بازنویسی تیک‌های تأییدنشده (**`ADR-031`**):** در آشتی داده و همگام‌سازی زنده، آیتم‌های موجود در صف آفلاین و نوشتن‌های در جریان (`getDataWritesInFlight() > 0`) همیشه بر دادهٔ خوانده‌شده از سرور اولویت دارند.

## ۲. وضعیت فعلی (Current State)

### مسیر یک نوشتن و حالت‌های آیتم صف

```mermaid
stateDiagram-v2
    [*] --> Pending: User Action (Write-Ahead to localStorage)
    Pending --> InFlight: Replay Lock Acquired
    InFlight --> [*]: HTTP 200/201 (Confirmed)
    InFlight --> Backoff: Network / 5xx / 429 / 408 (2s..30s, max 5)
    Backoff --> InFlight: Timer Elapsed
    InFlight --> Pending: HTTP 401 (Paused until re-auth)
    InFlight --> Quarantine: HTTP 409 / 428 / 400 / 403 / 404 (non-delete)
    Backoff --> Pending: Manual Retry (resets retry counter)

```

- **چه چیزهایی وارد صف می‌شوند:** ثبت و ویرایش روز (`DailyLog`)، ساخت/ویرایش/حذف چرخه، مرورها (`weekly`/`goal_end`/`cycle_end`)، کل عملیات اهداف (`CREATE_GOAL`، `UPDATE_GOAL`، `ARCHIVE_GOAL`، `CREATE_GOAL_HABIT`، `UPDATE_GOAL_HABIT`، `UPSERT_GOAL_CHECKIN`، `DELETE_GOAL_CHECKIN`، پیوندها)، پروفایل و پیشرفت راهنمای ماهانه.
- **چه چیزهایی هرگز وارد صف نمی‌شوند:** بازنشانی داده‌ها (`POST /api/me/reset-data`)، ورود/ثبت‌نام و پرداخت.
- **قواعد ویژهٔ اهداف در صف:** ترتیب وابستگی `Goal ← Habit ← Checkin` با `parentOperationId` حفظ می‌شود. بایگانی هدفی که هنوز به سرور نرسیده، زیرشاخهٔ در انتظار آن را بدون ارسال هرس می‌کند. `DELETE_GOAL_CHECKIN` در صورت `404` سرور ایدمپوتنت موفق تلقی می‌شود.
- **قفل پخش و فشرده‌سازی:** `acquireReplayLock` با heartbeat مانع پخش هم‌زمان دو تب می‌شود. چند تغییر پشت‌سرهم روی یک `dedupKey` فشرده می‌شوند (بدون دست زدن به آیتم `InFlight`).

### همگام‌سازی زنده بین تب‌ها و دستگاه‌ها (`ADR-031`)

```mermaid
flowchart TD
    W["Confirmed Write on Server"]
    TAB["Same Browser Tab: BroadcastChannel('bushido-live-sync') (< 0.1s)"]
    DEV["Other Device (Visible): Poll GET /api/sync/cursor every 10s"]
    VIS["Tab Resume: visibilitychange / focus"]
    GUARD{"Any local write in flight? (installDataWriteObserver)"}
    PULL["Refetch Cycles, Logs, Reviews & Goals + Reconcile"]
    SKIP["Skip & retry on next tick"]

    W --> TAB --> GUARD
    DEV --> GUARD
    VIS --> GUARD
    GUARD -- "No" --> PULL
    GUARD -- "Yes" --> SKIP

```

- **اثر انگشت (**`GET /api/sync/cursor`**):** برای تمام جدول‌های کاربری، تعداد رکورد و بیشینهٔ `updatedAt` را (محدود به `userId`) محاسبه می‌کند تا بدون نیاز به WebSocket روی سرور Serverless ورسل، تغییرها با تأخیر حداکثر ۱۰ ثانیه کشف شوند.
- **حالت غیرفعال:** وقتی اپ مخفی، آفلاین یا خارج از حساب است، هیچ درخواست پولینگی ارسال نمی‌شود.

## ۳. نقشه کد (Code Map)

| بخش                                         | مسیر کد                                                                                                        |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| هماهنگ‌کنندهٔ اصلی و آشتی داده              | `src/sync/syncOrchestrator.ts` · `src/sync/syncReconciliation.ts`                                              |
| صف آفلاین، قفل و پخش (Replay)               | `src/sync/offlineQueue/{queueState,replay,replayLock}.ts`                                                      |
| جهش‌های مستقیم لاگ و چرخه                   | `src/sync/directMutation/{dailyLogMutation,cycleMutations,helpers}.ts`                                         |
| نویسندهٔ سریالی آخرین نیت (تیک پشت‌سرهم)    | `src/sync/keyedLatestWriter.ts`                                                                                |
| همگام‌سازی زنده (BroadcastChannel + Cursor) | `src/sync/liveSync.ts` · `src/app/useLiveSync.ts` · `server/routes/sync.routes.ts` · `server/db/syncCursor.ts` |
| ذخیره‌سازی محلی و بازیابی هنگام بازگشت تب   | `src/sync/storageCore.ts` · `src/sync/storageUtils.ts` · `src/sync/visibilitySyncUtils.ts`                     |
| جهش‌های اهداف                               | `src/features/goals/goalsMutations.ts`                                                                         |

## ۴. موارد باز و فرض‌ها (Open Questions & Assumptions)

- **تعارض آفلاین دو دستگاه روی یک روز واحد:** ادغام دو دستگاه که هر دو در حالت آفلاین روی یک روز نوشته‌اند هنوز روی دو دستگاه واقعی آزموده نشده است (در قرارداد فعلی، آخرین نوشتنِ سازگار با `revision` برنده است و تعارض به قرنطینه می‌رود).
- **مرورگرهای بدون** `BroadcastChannel` **(مثل Safari iOS قدیمی‌تر از ۱۵.۴):** در این مرورگرها فقط مسیر اثر انگشت (`sync/cursor`) عمل می‌کند.
- **بازنشانی در حضور دستگاه دومِ آفلاین:** اگر دستگاه دوم آفلاین باشد و صف داشته باشد، پس از بازنشانی روی دستگاه اول، پخش صف دستگاه دوم ممکن است دادهٔ تازه بسازد (هنوز آزموده نشده).
- **حجم فایل‌های صف:** فایل‌های `queueState.ts` (۷۳ KB) و `replay.ts` (۴۵ KB) بسیار بزرگ‌اند و هرگونه بازآرایی آن‌ها نیازمند حفظ کامل تست‌های قرارداد موجود است.