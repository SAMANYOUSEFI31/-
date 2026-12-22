# طرح گزینه‌ها: دوگانهٔ Prisma + حافظه (بدون بازنویسی در D3)

> **تاریخ:** ۲۰ آذر ۱۴۰۵ / ۱۰ دسامبر ۲۰۲۶ (Asia/Tehran)  
> **وضعیت:** طرح فقط — D3 عمداً بازنویسی نمی‌کند.  
> **زمینه:** هر ماژول `server/db/*` تقریباً دو مسیر دارد: `if (isPrismaAvailable && prisma)` و در غیر این صورت `memoryStore` (+ گاهی fallback پس از خطای Prisma).

## ۱. اندازه‌گیری تکرار (اسنپ‌شات D3 روی `main`+شاخه)

| فایل | خطوط | ارجاع `isPrismaAvailable` | ارجاع `memoryStore` |
|---|---:|---:|---:|
| `server/db/goals.ts` | ۹۳۸ | ۱۶ | ۳۹ |
| `server/db/reviews.ts` | ۱۷۸ | ۶ | ۹ |
| `server/db/events.ts` | ۱۵۰ | ۳ | ۱۲ |
| `server/db/analyticsKpis.ts` | ۷۹۱ | ۲ | ۸ |
| `server/db/cycles.ts` | ۳۶۶ | ۷ | ۱۴ |
| `server/db/logs.ts` | ۶۵۱ | ۸ | ۲۴ |
| `server/db/users.ts` | ۴۱۴ | ۸ | ۴۳ |
| `server/db/subscriptions.ts` | ۵۲۳ | ۸ | ۲۹ |
| `server/db/otp.ts` | ۲۲۰ | ۶ | ۱۳ |

**جمع تقریبی دامنهٔ goals/reviews/events/analytics (S3–S5):** ≈ ۲۰۵۷ خط با الگوی شاخه‌شاخهٔ تکراری (اعتبارسنجی → Prisma try → memory push/save).

الگوی تکراری در هر mutation:

1. نرمال‌سازی ورودی + قوانین دامنه  
2. شاخهٔ Prisma (`create`/`update`/`findMany`) + mapper  
3. catch روی `P2002` / اتصال → fallback حافظه  
4. شاخهٔ حافظه (بدون فایل از M4؛ `saveLocalStore` حذف شد)

KPI (`analyticsKpis.ts`) تکرار را با `computeDisciplineKpis(snapshot)` کم کرده؛ از ۲۰۲۶-۱۲-۲۲ Postgres شمارنده‌ها را با SQL می‌دهد (`collectKpiCountersSql`) و حافظه با TypeScript؛ خروجی از یک تابع خالص (`assembleKpis`) می‌آید و تست برابری دارد — الگوی هدف برای بقیه.

## ۲. رابط پیشنهادی مخزن (هر دو بک‌اند پیاده می‌کنند)

```ts
// server/db/ports.ts (پیشنهادی — هنوز ساخته نشده)
export interface GoalsRepository {
  listGoals(userId: string): Promise<DBGoal[]>;
  getGoal(userId: string, goalId: string): Promise<DBGoal | null>;
  createGoal(userId: string, input: CreateGoalInput): Promise<DBGoal>;
  updateGoal(userId: string, goalId: string, input: UpdateGoalInput): Promise<DBGoal>;
  // … habits / checkins با همان شکل
}

export interface ReviewsRepository { /* … */ }
export interface EventsRepository { /* … */ }
export interface KpiSnapshotSource {
  load(cutoffMs: number | null): Promise<KpiSnapshot>;
}
```

خطاها: فقط `RepoError` از `server/db/errors.ts` (D3) — `NOT_FOUND` / collision / validation / forbidden-delete.

انتخاب بک‌اند در یک factory:

`createDb(): { goals: GoalsRepository; … }` → Prisma اگر آماده، وگرنه Memory.  
مسیرهای Express فقط به port وابسته می‌مانند؛ `assertPersistenceAvailable` همان‌جا می‌ماند.

## ۳. اسکچ سوئیت قرارداد (قابل اجرا روی هر دو)

پوشهٔ پیشنهادی: `tests/contracts/db-repository.contract.test.ts`

```ts
function runGoalsContract(repo: GoalsRepository) {
  it('create then list returns the goal', async () => { /* … */ });
  it('idempotent clientOperationId does not duplicate', async () => { /* … */ });
  it('cross-user id collision → GOAL_ID_COLLISION', async () => { /* … */ });
  it('missing goal update → NOT_FOUND', async () => { /* … */ });
  it('hard delete status → HARD_DELETE_FORBIDDEN', async () => { /* … */ });
}

describe('memory goals repo', () => runGoalsContract(memoryGoals));
describe('prisma goals repo', () => {
  // فقط وقتی DATABASE_URL تست در CI موجود است؛ در غیر این صورت skip
  runGoalsContract(prismaGoals);
});
```

KPI: همان fixture که در `discipline-kpis.test.ts` هویت legacy/indexed را ثابت کرد، روی هر دو `KpiSnapshotSource` هم اجرا شود.

## ۴. ترتیب مهاجرت پیشنهادی

1. **قفل قرارداد با memory** (الان تست‌های S3–S5 عمدتاً memory هستند) — بدون تغییر رفتار.  
2. استخراج mapperها + `RepoError` (D3 شروع کرد برای goals/reviews/events).  
3. جدا کردن `PrismaGoalsRepository` / `MemoryGoalsRepository` پشت port؛ `server/db/goals.ts` نازک شود.  
4. تکرار برای reviews → events → logs/cycles → users/subs.  
5. KPI loaders فقط `KpiSnapshotSource` بمانند (compute خالص است).  
6. در CI job اختیاری Postgres، همان قرارداد را روی Prisma هم سبز کنید.  
7. فقط پس از سبز بودن قرارداد دوگانه، حذف fallback «Prisma fail → memory» در production (جداگانه، پرریسک).

## ۵. توصیه: الان / بعداً / هرگز

| اقدام | توصیه | دلیل |
|---|---|---|
| بازنویسی کامل dual-backend در یک PR | **هرگز** (به‌صورت بیگ‌بنگ) | ریسک رفتار + بدون قرارداد Prisma در CI فعلی |
| استخراج port + قرارداد memory-first برای goals | **بعداً** (پس از D4 / وقتی CI Postgres پایدار است) | D3 خطاهای تایپ‌شده را آماده کرد؛ ارزش بعد از سبز شدن Prisma در تست |
| نگه داشتن memory برای dev/test بدون Postgres | **الان / ادامه** | سرعت تست؛ ADR-001 Prisma را روی ۶.۴ قفل کرده نه حذف memory |
| حذف کامل memory در production path | **بعداً** (با `assertPersistenceAvailable`) | الان در prod الزام Prisma هست؛ memory فقط fallback/dev |
| یکی‌کردن compute KPI (انجام‌شده) + windowed load (D3) | **الان انجام شد** | بدون تغییر خروجی؛ ردیف‌خوانی کمتر |
| تولید کد از schema برای هر دو بک‌اند | **هرگز** در افق نزدیک | پیچیدگی ابزار بیش از سود |

**خلاصهٔ توصیهٔ D3:** طرح را همین‌جا قفل کنید؛ کد dual-backend را بازنویسی نکنید تا سوئیت قرارداد + Postgres تست در CI آماده شود. گام بعدیِ کم‌ریسک پس از D4: استخراج `GoalsRepository` فقط برای `create/list/get` با تست قرارداد memory.
