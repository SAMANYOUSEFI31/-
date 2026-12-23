# صف آفلاین، کنترل هم‌زمانی و همگام‌سازی زنده (Offline & Sync SSOT)

> **آخرین هم‌ترازی با کد:** ۲ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۳ (موج F5: صف پیوند و بایگانی هدف؛ [ADR-043](../decisions/043-postgres-aggregates-and-scale.md)؛ اصلاح‌های کلاینت `mode-one`، دفتر ۶۳؛ PRD موج ۱: مأموریت امروز و پنجرهٔ ثبت روی صف روز، [ADR-038](../decisions/038-four-pillars-daily-mission-day-window.md)؛ تأییدشده از `src/App.tsx`، `src/sync/offlineQueue/{queueState,queueIdb,replay}.ts`، `src/sync/conflictIntent.ts`، `src/sync/datasetGeneration.ts`، `server/utils/datasetGeneration.ts`، `docs/current/flows/08-offline-sync-update.md` و `ADR-030` / `ADR-031`)
>
> **منبع حقیقت برای:** معماری Offline-First، صف پیش‌نویس (`write-ahead`)، مدیریت تیک‌های پشت‌سرهم، قرنطینه، آشتی داده (Reconciliation) و همگام‌سازی زنده بین تب‌ها و دستگاه‌ها.
>
> **آنچه در این سند نیست:** فهرست کامل مسیرهای HTTP (`api.md`) و فصل به‌روزرسانی PWA (`deployment-pwa.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **نوشتن محلی اول (Write-Ahead):** هر تغییر کاربر (به‌جز احراز هویت، پرداخت، بازنشانی و حذف حساب) ابتدا در صف محلی ذخیره و به‌صورت خوش‌بینانه در UI نمایش داده می‌شود، سپس به سرور ارسال می‌گردد. صف همزمان در `localStorage` می‌ماند و هم‌زمان به IndexedDB (`bushido-offline-queue-v1`) نوشته می‌شود. `localStorage` تا تطبیق شمارش منبع همزمان است و پیش از آن تطبیق پاک نمی‌شود.
2. **جداسازی کامل بر اساس مالک (**`ownerId`**):** کلیدهای وضعیت محلی، صف آفلاین و قرنطینه به شناسهٔ حساب اسکوپ می‌شوند؛ صف حساب A هرگز با توکن حساب B پخش نمی‌شود.
3. **ایمنی در برابر خطای موقت و ۴۰۱:** خطای شبکه، `5xx` و `429` هرگز نوشتهٔ کاربر را پاک نمی‌کنند. پاسخ `401` پخش صف را متوقف می‌کند اما صف را تا ورود مجدد نگه می‌دارد. خروج صریح صف (هر دو نسخه) و قرنطینهٔ همان حساب را از دستگاه پاک می‌کند، ولی اول آن را می‌فرستد و اگر نشد می‌پرسد ([`data-retention.md`](./data-retention.md) §۱). صف خالی هیچ رکوردی در IndexedDB نمی‌گذارد.
4. **یک درخواست در جریان برای هر روز (**`ADR-030 §1`**):** تیک‌های پشت‌سرهم روی یک روز از طریق `keyedLatestWriter` صف‌بندی می‌شوند؛ آخرین نیت کاربر همیشه برنده است و `revision` هرگز هم‌زمان با `expectedRevision` ارسال نمی‌شود.
5. **ممنوعیت بازنویسی تیکِ هنوز در صف یا در جریان (**`ADR-031`**):** در آشتی زنده فقط لاگی که هنوز در صف آفلاین است، یا نوشتنش در جریان است (`getDataWritesInFlight()` / جهش محلی در جریان)، بر خواندن سرور اولویت دارد. لاگی که پخش آن با ۴۰۹، ۴۲۸ یا ۴۰۴ از صف خارج و قرنطینه شده دیگر محافظت نمی‌شود و همان بازخوانی، روز سرور را می‌نشاند. نیت کاربر پاک نمی‌شود: تیک روزانه ردپای آخرین تغییر را نگه می‌دارد؛ یادداشت روزانه و یادداشت مرور نسخهٔ محلی را کنار نسخهٔ سرور برای انتخاب ساده می‌گذارند. متن تایپ‌شده بی‌صدا با متن سرور عوض نمی‌شود.
6. **نسل داده پس از بازنشانی:** `User.datasetGeneration` با هر بازنشانی یکی زیاد می‌شود. ساخت‌های صف دستگاه دیگر با هدر `X-Dataset-Generation` کهنه `409 DATASET_GENERATION_STALE` می‌گیرند و دادهٔ پاک‌شده را زنده نمی‌کنند. نبود هدر تا پیش از اولین بازنشانی برابر نسل ۱ است.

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

- **چه چیزهایی وارد صف می‌شوند:** ثبت و ویرایش روز (`DailyLog`)، ساخت/ویرایش/حذف فصل، مرورها (`weekly`/`monthly`/`goal_end`/`cycle_end`)، کل عملیات اهداف (`CREATE_GOAL`، `UPDATE_GOAL`، `ARCHIVE_GOAL`، `CREATE_GOAL_HABIT`، `UPDATE_GOAL_HABIT`، `UPSERT_GOAL_CHECKIN`، `DELETE_GOAL_CHECKIN`، پیوندها)، و پروفایل. بایگانی هدف یک `UPDATE_GOAL` با `status` است تا «بازگردانی» آفلاین هم به ترتیب بماند؛ `ARCHIVE_GOAL` فقط برای موردهای مانده از نسخهٔ قدیمی بازپخش می‌شود. جدا کردن، «وصل» منتظر در صف را فقط وقتی خنثی می‌کند که هیچ روزی شمرده نشده باشد (`unlinkedOn <= countFrom`)؛ وگرنه هر دو فرستاده می‌شوند. علامت خواندن درس راهنما وارد این صف نمی‌شود و فهرست جدای خودش را دارد (`pendingSync` در `src/features/bootcamp/bootcampOfflineCache.ts`؛ بازارسال هنگام آنلاین شدن، ردِ ۴xx پاک می‌شود؛ [`offer.md`](./offer.md) §۲).
- **خطای پروفایل آنلاین:** `PUT /api/user/profile` اگر `401` بدهد نمایهٔ خوش‌بین برمی‌گردد و نشست منقضی اعلام می‌شود. `400` هم برمی‌گردد و پیام رد نشان داده می‌شود. هیچ‌کدام صف آفلاین یا پیام نبود اینترنت نمی‌سازند. `409`/`428` مثل قبل تعارض ثبت می‌کنند. خطای شبکه و بقیهٔ پاسخ‌های غیرموفق همچنان می‌توانند در صف بمانند.
- **پروفایل در آشتی بوت:** `UPDATE_PROFILE` در انتظار فقط فیلدهای قابل ویرایش را روی نمایهٔ سرور می‌نشاند (`name`، `nightOwlCutoffHour`، `accentTheme`، `analyticsOptOut`؛ همان فهرست `updateProfileSchema` سرور). فیلدهای نقش، هویت و گذرنامه و هر فیلد ناشناخته نادیده گرفته می‌شود (`src/sync/syncReconciliation.ts`).
- **چه چیزهایی هرگز وارد صف نمی‌شوند:** بازنشانی داده‌ها (`POST /api/me/reset-data`)، ورود/ثبت‌نام و پرداخت.
- **«مأموریت امروز» و پنجرهٔ ثبت در صف:** انتخاب مأموریت (`focusGoalHabitId`) فیلدی از همان `DailyLog` است و با همان آیتم `UPDATE_LOG` روز، `expectedRevision` و فشرده‌سازی می‌رود؛ صف یا موجودیت جدا ندارد. هر نوشتن روز و هر `UPSERT_GOAL_CHECKIN` / `DELETE_GOAL_CHECKIN` روز منطقی دستگاه در لحظهٔ ثبت را با خود می‌برد (`clientLogicalToday`) تا سرور پنجرهٔ «امروز و دو روز قبل» را با همان روز بسنجد، نه با زمان پخش. در فشرده‌سازی `UPDATE_LOG` زودترین `clientLogicalToday` می‌ماند. آیتم قدیمیِ بی‌این‌فیلد با زمان پخش سنجیده می‌شود و اگر روزش بسته باشد با `400 LATE_LOG_WINDOW_CLOSED` قرنطینه می‌شود ([`domain-rules.md`](./domain-rules.md) §۲.۸، [ADR-038](../decisions/038-four-pillars-daily-mission-day-window.md) §۳).
- **قواعد ویژهٔ اهداف در صف:** ترتیب وابستگی `Goal ← Habit ← Checkin` با `parentOperationId` حفظ می‌شود. بایگانی هدفی که هنوز به سرور نرسیده، زیرشاخهٔ در انتظار آن را بدون ارسال هرس می‌کند. `DELETE_GOAL_CHECKIN` در صورت `404` سرور ایدمپوتنت موفق تلقی می‌شود. سرور ویرایش/حذف هدف، عادت و چک‌این را با شرط اتمیک `revision` می‌نویسد؛ دو پخش هم‌زمان با یک `expectedRevision` یکی `409` می‌گیرد. تکرار `CREATE_GOAL` / `CREATE_GOAL_HABIT` پیش از سقف محصول همان رکورد را برمی‌گرداند (جزئیات مسیر در [`api.md`](./api.md)). پس از موفقیت پخش، `revision` تأییدشدهٔ `GOAL` / `GOAL_HABIT` / `GOAL_CHECKIN` در همان دور نگه داشته می‌شود تا جهش زنجیره‌ای بعدی همان موجودیت با نسخهٔ کهنه `409`/`428` نگیرد.
- **فرزند از والد جلو نمی‌زند:** تا `CREATE_CYCLE` در صف است، هدف تازه حتی آنلاین پشت آن می‌رود؛ تا `CREATE_GOAL` در صف است، گام و پیوندش پشت آن (`waitsBehind` در `goalsMutations.ts`).
- **پاک‌سازی کش محلی پس از حذف تأییدشده:** `CYCLE_DELETED` هم فصل و هم لاگ‌های همان `cycleId` را از وضعیت محلی برمی‌دارد. `GOAL_CHECKIN_DELETED` چک‌این متناظر را حذف می‌کند. اگر آرایه‌های هدف در همان بلاب باشند، `GOAL_DELETED` / `GOAL_HABIT_DELETED` هم اعمال می‌شوند.
- **ساخت ردشده با `402 PASS_REQUIRED` نگه داشته می‌شود ([ADR-040](../decisions/040-cycle-pass.md) §۸):** `classifyReplayResponse` پاسخ `402` را `PASS_REQUIRED` می‌نامد. آیتم و فرزندانش قرنطینه می‌شوند، و نوشتن‌های بعدی که `404` گرفته‌اند و در `cycleId`، `goalId` یا `id` به شناسهٔ نگه‌داشته ارجاع می‌دهند جزء همان نگه‌داشت حساب می‌شوند. Toast «فصل یا هدف تازه روی همین دستگاه نگه داشته شد؛ با خرید گذرنامهٔ فصل فرستاده می‌شود.» نمایش داده می‌شود. پس از خرید موفق، `requeuePassHeldItems` (`src/sync/offlineQueue/queueState.ts`) آن‌ها را بی‌شمارندهٔ تلاش و به ترتیب زمان به ابتدای صف برمی‌گرداند (ایدمپوتنت، فقط برای همان مالک) و `handleUpgradeSuccess` همگام‌سازی اجباری می‌زند. تست: `tests/sync/wave-5-pass-held-replay.test.ts`.
- **قرنطینهٔ آبشاری:** شکست دائمی `400`/`403`/`404` آیتم و همهٔ فرزندان و نوه‌های `parentOperationId` را قرنطینه می‌کند. `409`/`428` و خطای موقت شبکه این آبشار را اجرا نمی‌کنند. `parseSafeConflictDetails` نوع موجودیت `GOAL`، `GOAL_HABIT`، `GOAL_CHECKIN` و `USER_PROFILE` را جدا از `CYCLE` ثبت می‌کند.
- **قفل پخش و فشرده‌سازی:** `acquireReplayLock` با heartbeat مانع پخش هم‌زمان دو تب می‌شود. چند تغییر پشت‌سرهم روی یک `dedupKey` فشرده می‌شوند (بدون دست زدن به آیتم `InFlight`). اگر `DELETE_CYCLE` در صف باشد، `UPDATE_LOG` / `UPDATE_CYCLE` بعدی همان فصل دور ریخته می‌شود و write-ahead آن را خطای ذخیره‌سازی حساب نمی‌کند. فشرده‌سازی `UPDATE_GOAL` / `UPDATE_GOAL_HABIT` فیلدهای قبلی را نگه می‌دارد، `undefined` را نادیده می‌گیرد و `null` صریح را حفظ می‌کند. `DELETE_CYCLE` مقدار `CREATE_REVIEW` همان فصل را هم هرس می‌کند.

### همگام‌سازی زنده بین تب‌ها و دستگاه‌ها (`ADR-031`)

```mermaid
flowchart TD
    W["Confirmed Write on Server"]
    TAB["Same Browser Tab: BroadcastChannel('bushido-live-sync') (< 0.1s)"]
    DEV["Other Device (Visible): Poll GET /api/sync/cursor every 10s"]
    VIS["Tab Resume: visibilitychange / focus"]
    GUARD{"Any local write in flight? (installDataWriteObserver)"}
    PULL["Refetch Profile, Cycles, Logs, Reviews, Goals & Guide + Reconcile"]
    SKIP["Skip & retry on next tick"]

    W --> TAB --> GUARD
    DEV --> GUARD
    VIS --> GUARD
    GUARD -- "No" --> PULL
    GUARD -- "Yes" --> SKIP

```

- **اثر انگشت (**`GET /api/sync/cursor`**):** با یک کوئری، برای تمام جدول‌های کاربری به‌اضافهٔ خود حساب (نمایه، گذرنامه) و پیشرفت راهنما، تعداد رکورد و بیشینهٔ `updatedAt` را (محدود به `userId`) محاسبه می‌کند تا بدون نیاز به WebSocket روی سرور Serverless ورسل، تغییرها با تأخیر حداکثر ۱۰ ثانیه کشف شوند.
- **مسیرهای نوشتن که خبر می‌دهند (`DATA_WRITE_PATH`):** علاوه بر دادهٔ تمرین، `/api/payment/verify` و `/api/bootcamp/progress`. صفحهٔ راهنما با `onRemoteDataChange` پیشرفت را دوباره می‌خواند.
- **حالت غیرفعال:** وقتی اپ مخفی، آفلاین یا خارج از حساب است، هیچ درخواست پولینگی ارسال نمی‌شود.
- **رد شدن پخش روی صفحهٔ باز:** اگر `UPDATE_LOG` با ۴۰۹ یا ۴۲۸ قرنطینه شود، تیک خوش‌بین همان روز برنده نمی‌ماند. پس از پایان پخش، صفحه جملهٔ «این روز روی دستگاه دیگری هم تغییر کرد؛ وضعیت تازه آمد.» را نشان می‌دهد و بلافاصله روز را از سرور می‌خواند. ردپای آخرین تیک محلی نگه داشته می‌شود. اگر یادداشت دو طرف فرق کند، متن محلی کنار متن سرور می‌ماند تا کاربر یکی را انتخاب کند. اگر هدف نوشته دیگر نیست (۴۰۴، از جمله پس از بازنشانی)، همان روز خوش‌بین همان لحظه از صفحه می‌رود، دوباره ساخته نمی‌شود، و جملهٔ «این روز یا فصلش دیگر وجود ندارد.» می‌آید. ۴۰۰ و ۴۰۳ هم جملهٔ «این تغییر پذیرفته نشد.» را می‌گویند و روز سرور را می‌نشانند. خطای شبکه، ۵xx و ۴۲۹ این کار را نمی‌کنند: تیک می‌ماند و صف هم می‌ماند.

## ۳. نقشه کد (Code Map)

| بخش                                         | مسیر کد                                                                                                        |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| هماهنگ‌کنندهٔ اصلی و آشتی داده              | `src/sync/syncOrchestrator.ts` · `src/sync/syncReconciliation.ts`                                              |
| صف آفلاین، قفل و پخش (Replay)               | `src/sync/offlineQueue/{queueState,queueIdb,replay,replayLock}.ts`                                             |
| نیت تعارض و نسل داده                        | `src/sync/conflictIntent.ts` · `src/sync/datasetGeneration.ts` · `server/utils/datasetGeneration.ts`            |
| جهش‌های مستقیم لاگ و فصل                   | `src/sync/directMutation/{dailyLogMutation,cycleMutations,helpers}.ts`                                         |
| نویسندهٔ سریالی آخرین نیت (تیک پشت‌سرهم)    | `src/sync/keyedLatestWriter.ts`                                                                                |
| همگام‌سازی زنده (BroadcastChannel + Cursor) | `src/sync/liveSync.ts` · `src/app/useLiveSync.ts` · `server/routes/sync.routes.ts` · `server/db/syncCursor.ts` |
| ذخیره‌سازی محلی و بازیابی هنگام بازگشت تب   | `src/sync/storageCore.ts` · `src/sync/storageUtils.ts` · `src/sync/visibilitySyncUtils.ts`                     |
| جهش‌های اهداف                               | `src/features/goals/goalsMutations.ts`                                                                         |
| جهش نمایه، موفقیت پرداخت و تازه‌سازی پروفایل | `src/app/useAppProfileActions.ts`                                                                              |

## ۴. موارد باز و فرض‌ها (Open Questions & Assumptions)

- **چند ویرایش آفلاین یک هدف، عادت یا تیک:** صف آن‌ها را یکی می‌کند و `expectedRevision` اولین ویرایش را نگه می‌دارد، چون شمارهٔ نسخهٔ محلی پس از هر ویرایش فقط حدس است. تیکی که آفلاین برداشته و دوباره زده شود همان ردیف سرور را به‌روز می‌کند.
- **تعارض آفلاین دو دستگاه روی یک روز واحد:** قراردادی که کد اجرا می‌کند این است: آخرین نوشتنی که سرور پذیرفته برنده است، دستگاه بازنده تیک ردشده را نگه نمی‌دارد و روز سرور را بدون بارگذاری دوباره می‌نشاند (ادغام سطح فیلد همچنان رد است، ADR-031). این مسیر با تست `tests/sync/quarantine-optimistic-rollback.test.ts` پوشش دارد؛ دو گوشی واقعی هنوز آزموده نشده.
- **مرورگرهای بدون** `BroadcastChannel` **(مثل Safari iOS قدیمی‌تر از ۱۵.۴):** در این مرورگرها فقط مسیر اثر انگشت (`sync/cursor`) عمل می‌کند.
- **بازنشانی در حضور دستگاه دومِ آفلاین:** `CREATE_*` و upsertهای صف با نسل کهنه `409 DATASET_GENERATION_STALE` می‌گیرند و داده را زنده نمی‌کنند. دو گوشی واقعی هنوز آزموده نشده.
- **حجم فایل‌های صف:** فایل‌های `queueState.ts` (۷۳ KB) و `replay.ts` (۴۵ KB) بسیار بزرگ‌اند و هرگونه بازآرایی آن‌ها نیازمند حفظ کامل تست‌های قرارداد موجود است. شکستنشان بررسی و رد شد ([ADR-043](../decisions/043-postgres-aggregates-and-scale.md) §ردشده‌ها).