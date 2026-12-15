# صف آفلاین و همگام‌سازی

> مرجع رفتار از دید کاربر (چه می‌بیند، کی، و «تلاش مجدد»): [`../current/flows/08-offline-sync-update.md`](../current/flows/08-offline-sync-update.md).

منبع کد: `src/sync/` — `offlineQueue/{replayLock,queueState,replay}`، `directMutation/{helpers,dailyLogMutation,cycleMutations}`، به‌علاوه `syncOrchestrator.ts` / reconciliation / visibility.

## اصول

1. **نوشتن محلی اول (write-ahead):** تیک عادت و جهش چرخه قبل از تأیید سرور در storage محدود به مالک ذخیره می‌شود.
2. **صف مالک‌دار:** کلیدهای صف/قرنطینه با `ownerId` اسکوپ می‌شوند تا نشست‌ها قاطی نشوند.
3. **Replay با قفل:** `acquireReplayLock` + heartbeat؛ سقف تلاش `MAX_REPLAY_RETRIES = 5`؛ backoff نمایی از ۲s تا ۳۰s.
4. **Idempotency:** `lastClientOperationId` / dedup key روی جهش‌ها.
5. **Revision:** تعارض نسخه از سمت سرور باید بدون از دست دادن صف به‌درستی طبقه‌بندی شود (`classifyReplayResponse`).
6. **Visibility refetch:** با برگشت تب/فوکوس، همگرایی چنددستگاهی بدون دور انداختن صف محلی.

## انواع جهش رایج

| حوزه | رفتار |
|---|---|
| DailyLog | `enqueueDurableDailyLogWriteAhead` |
| Cycle (ساخت/به‌روزرسانی/عادت پنجم) | `enqueueDurableCycleWriteAhead` / `UPDATE_CYCLE` |
| Review | `CREATE_REVIEW` (weekly / goal_end / cycle_end؛ بدنه با `toReviewRequestBody`) |
| Goals (S3–S5) | `CREATE_GOAL` → `CREATE_GOAL_HABIT` → `UPSERT_GOAL_CHECKIN` / `DELETE_GOAL_CHECKIN`؛ `UPDATE_GOAL` / `ARCHIVE_GOAL` / `UPDATE_GOAL_HABIT` |
| Bootcamp progress | همان الگوی revision + صف (کش برنامه جدا) |

### قواعد Goals در صف (S3)

- ترتیب وابستگی: goal → habit → checkin (`parentOperationId` وقتی والد هنوز pending است).
- فشرده‌سازی: آخرین payload برای همان dedupKey؛ آیتم in-flight بازنویسی نمی‌شود.
- `ARCHIVE_GOAL`: فرزندان pending (عادت/چک‌این/به‌روزرسانی/مرور goal_end) هرس می‌شوند؛ اگر `CREATE_GOAL` هرگز به سرور نرسیده، کل زیر‌درخت بدون enqueue آرشیو حذف می‌شود.
- تعارض: `revision` + `lastClientOperationId` (همان قرارداد Cycle/DailyLog).
- S5 undo: `DELETE_GOAL_CHECKIN`؛ create-only pending را بدون DELETE هرس می‌کند؛ ۴۰۴ سرور = موفقیت ایدمپوتنت.

## اینواریانت‌های تست‌شده

پوشش در تست‌های `offline-queue-*`, `phase-2b-offline-resilience`, `phase-3b3-replay-*`, `phase-3c3-sync-*`, `phase-4-conflict-*`, `phase-6-*`, `sync-orchestrator`, `sync-reconciliation`, `visibility-refetch`.

## چه چیزی عمداً کامل نیست

کمال تعارض چنددستگاهی فراتر از قرارداد فعلی در [`mvp-scope.md`](./mvp-scope.md) به تعویق افتاده. ماژول‌بندی داخلی فایل‌های بزرگ sync هنوز در صف refactor است ([`STATUS.md`](./STATUS.md)).
