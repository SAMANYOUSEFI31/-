# صف آفلاین و همگام‌سازی

منبع کد: `src/sync/` (به‌ویژه `offlineQueueUtils.ts`, `directMutationUtils.ts`, `syncOrchestrator.ts`, `syncReconciliation.ts`, `visibilitySyncUtils.ts`).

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
| Bootcamp progress | همان الگوی revision + صف (کش برنامه جدا) |

## اینواریانت‌های تست‌شده

پوشش در تست‌های `offline-queue-*`, `phase-2b-offline-resilience`, `phase-3b3-replay-*`, `phase-3c3-sync-*`, `phase-4-conflict-*`, `phase-6-*`, `sync-orchestrator`, `sync-reconciliation`, `visibility-refetch`.

## چه چیزی عمداً کامل نیست

کمال تعارض چنددستگاهی فراتر از قرارداد فعلی در [`mvp-scope.md`](./mvp-scope.md) به تعویق افتاده. ماژول‌بندی داخلی فایل‌های بزرگ sync هنوز در صف refactor است ([`STATUS.md`](./STATUS.md)).
