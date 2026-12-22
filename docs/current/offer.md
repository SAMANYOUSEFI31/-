# لایهٔ فروش، گذرنامهٔ فصل و دسترسی (Offer SSOT)

> **آخرین هم‌ترازی با کد:** ۱ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۲ ([ADR-043](../decisions/043-server-decides-gate-and-limits.md))؛ پیش از آن ۳۰ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۲۱ (الف۳ دفتر ۵۹؛ بریف ب موج ۵: `shared/config/plans.ts`، `shared/offer/entitlement.ts`، `server/offer/passGate.ts`، `server/routes/pass.routes.ts`، مهاجرت `20261222_wave5_cycle_pass`)
>
> **منبع حقیقت برای:** مرز رایگان و پولی، کاتالوگ گذرنامه و قیمت، ماشین وضعیت گذرنامه و مکث، دسترسی راهنما و قرارداد تجاری پرداخت. تصمیم و گزینه‌های ردشده: [ADR-040](../decisions/040-cycle-pass.md).
>
> **آنچه در این سند نیست:** هویت و حلقهٔ هستهٔ محصول (`product.md`)، جزئیات اندپوینت‌های HTTP (`api.md`)، صف آفلاین (`offline-sync.md`) و تصمیم حقوقی نگهداری سوابق مالی پس از حذف حساب (`data-retention.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **سوابق هرگز گروگان نیستند (`ADR-040` §۱):** فقط دو نوشتن ممکن است `402 PASS_REQUIRED` بگیرند: `POST /api/cycles` (فصل تازه) و `POST /api/goals` (هدف تازه)، آن هم پس از فصل اول رایگان. ثبت روز (شامل فصل باز و پنجرهٔ ثبت با تأخیر)، ویرایش و حذف فصل و هدف، تیک عادت هدف موجود، مرورها، مسیر و سوابق، همگام‌سازی، خروجی، بازنشانی و حذف حساب برای هر حساب با هر وضعیت گذرنامه باز است. تکرار ساختِ موجود گیت نمی‌شود.
   - **Guard:** `tests/contracts/core-never-gated.test.ts`. فقط `cycles.routes` و `goals.routes` اجازه دارند `server/offer/passGate.ts` را وارد کنند، هر کدام دقیقاً یک بار در هندلر ساخت. `passGate.ts` تنها `status(402)` را دارد. روت‌ها، `shared/engine` و صفحه‌های هسته هیچ فیلد گذرنامه را نمی‌خوانند.
   - **تست دوطرفهٔ دوحسابه:** `tests/server/wave-5-cycle-pass-gate.test.ts` (HTTP، حافظه) و `tests/server/wave-5-cycle-pass-postgres.test.ts` (Postgres واقعی: رقابت ادعا، خرید یک‌باره، بازنشانی).
2. **One Base:** هر قاعدهٔ گذرنامه یک تابع خالص در `shared/offer/entitlement.ts` است و سرور و کلاینت همان را صدا می‌زنند: `resolveOfferStatus`، `decideCycleCreate`، `decideGoalCreate`، `passGateToday`، `decidePause`، `applyPause`، `applyResume`، `applyPassPurchase`. کلاینت فیلد گذرنامه نمی‌سازد و فقط با `passFieldsFromServer` از پاسخ سرور کپی می‌کند.
3. **مرجعیت مطلق سرور در قیمت و پلن:** مبلغ تراکنش منحصراً از کاتالوگ سرور خوانده می‌شود و مغایرت مبلغ ارسالی کلاینت با `400 AMOUNT_MISMATCH` رد می‌شود.
4. **ایمنی مالی و Fail-Closed در پروداکشن:**
   - در `production` (یا `APP_ENV` نامعتبر) آداپتور شبیه‌ساز هرگز برگردانده نمی‌شود. در غیاب درگاه واقعی، پرداخت با `503 PAYMENT_UNAVAILABLE` متوقف می‌شود.
   - وضعیت تراکنش یک ماشین بسته است: `PENDING → SUCCESS` یا `PENDING → FAILED`. وضعیت‌های نهایی برگشت‌ناپذیرند و تأیید تکراری تراکنش موفق ایدمپوتنت است (گذرنامه دو بار تمدید نمی‌شود).
   - خطای شبکه، تایم‌اوت یا پاسخ مبهم درگاه در `verify` تراکنش را `FAILED` نمی‌کند و گذرنامه نمی‌دهد. تراکنش `PENDING` می‌ماند.
   - تکمیل تراکنش و اعمال گذرنامه در یک تراکنش اتمیک دیتابیس (`prisma.$transaction`) انجام می‌شود.
5. **شفافیت پرداخت بازار ایران:** قیمت‌ها تومان صحیح‌اند. اگر درگاهی ریال بخواهد، تبدیل یک بار در آداپتور با `tomanToRial` انجام می‌شود. هر دو گذرنامه پیش‌پرداخت‌اند، تمدید دستی دارند و برداشت خودکار ندارند.

## ۲. وضعیت فعلی (Current State)

### کاتالوگ (`shared/config/plans.ts`)

| `planId` | عنوان | مدت | قیمت (تومان) | معادل هر ۳۰ روز (`per30DaysToman`) |
|---|---|---|---|---|
| `cycle_pass_90d` | گذرنامهٔ فصل، ۹۰ روز | ۹۰ روز | ۱۸۹٬۰۰۰ | ۶۳٬۰۰۰ |
| `cycle_pass_annual` | گذرنامهٔ فصل، ۳۶۵ روز | ۳۶۵ روز تقویمی | ۵۹۰٬۰۰۰ | حدود ۴۸٬۵۰۰ |

- امکانات هر دو یکی است و فقط ادعای درست دارد: ساخت فصل و هدف تازه پس از فصل اول رایگان، درس‌های راهنما با علامت خواندن، ۱۴ روز خواندن درس‌ها پس از پایان، و مکث تا ۳۰ روز در هر فاصلهٔ بین دو فصل. ثبت، سوابق، مرور، همگام‌سازی و خروجی هرگز امکان پلن نیستند (`tests/features/phase-2b-copy-truth.test.ts`).
- هیچ پلنی پیش‌انتخاب، نشان «پرطرفدار»، شمارش معکوس یا قیمت خط‌خورده ندارد. مبلغ کامل و مدت اول می‌آید، سپس معادل هر ۳۰ روز که قسط نیست. مبنای قیمت: [پژوهش قیمت](../research/pricing-cycle-pass-2026-12-20.md).
- پلن‌های `bootcamp_monthly`، `samurai_90days` و `samurai_annual` و فیلدهای `isVip`، `tier`، `vipSince`، `vipExpiresAt`، `bootcampExpiresAt` حذف شده‌اند ([ADR-020](../decisions/020-no-legacy-compat-without-users.md)). مهاجرت هر پایانی را که قبلاً داده شده بود به `passExpiresAt` منتقل می‌کند.

### فیلدهای گذرنامه روی `User`

| فیلد | معنا |
|---|---|
| `passPlanId` | آخرین پلن خریده یا اعطاشده |
| `passExpiresAt` | پایان ذخیره‌شده، بدون مکثِ باز |
| `passPausedAt` | شروع مکث باز (یا `null`) |
| `passLastPauseAt` | شروع آخرین مکث، برای قاعدهٔ «یک مکث در هر فاصله» |
| `freeSeasonEndsOn` | روز پایان فصل رایگان مصرف‌شده (`YYYY-MM-DD`)، یا `null` اگر هنوز مصرف نشده |

### ماشین وضعیت گذرنامه (`resolveOfferStatus`)

```mermaid
stateDiagram-v2
    [*] --> none: حساب تازه
    none --> active: خرید یا اعطای ادمین
    ended --> active: خرید (از اکنون)
    active --> active: خرید (از پایان فعلی)
    active --> paused: POST /api/pass/pause (بین دو فصل، یک بار در هر فاصله)
    paused --> active: resume، ساخت فصل تازه، یا ۳۰ روز
    paused --> paused: خرید (به پایان افزوده می‌شود)
    active --> ended: رسیدن پایان مؤثر، یا لغو ادمین
```

- **پایان مؤثر** (`effectivePassEndMs`) برابر است با `passExpiresAt` به‌اضافهٔ زمان مکث باز تا سقف ۳۰ روز. اعتبار در مکث نمی‌سوزد.
- **گذرنامهٔ قابل‌استفاده** (`hasUsablePass`) یعنی `active` یا `paused`.
- خروجی برای رابط: `pass`، `planId`، `endsAt`، `daysLeft`، «نزدیک پایان» (۷ روز یا کمتر)، `pauseEndsAt`، دسترسی راهنما و پایان فرود.

### فصل اول رایگان و گیت ساخت

```mermaid
flowchart TD
    C["POST /api/cycles"] --> R{"تکرار فصلِ موجود؟"}
    R -- "بله" --> OK0["پاسخ همان فصل، بدون گیت"]
    R -- "نه" --> P{"گذرنامهٔ قابل‌استفاده؟"}
    P -- "بله" --> OK1["ساخت · فصل رایگان مصرف نمی‌شود · مکث باز پایان می‌یابد"]
    P -- "نه" --> F{"freeSeasonEndsOn پر است؟"}
    F -- "بله" --> X1["402 PASS_REQUIRED · free_season_used"]
    F -- "نه" --> L{"بیش از ۳۰ روز؟"}
    L -- "بله" --> X2["402 PASS_REQUIRED · free_season_length · فصل رایگان مصرف نمی‌شود"]
    L -- "نه" --> CL["ادعای اتمیک freeSeasonEndsOn ← ساخت (شکست ⇐ آزادسازی همان ادعا)"]
```

- **هدف تازه** (`decideGoalCreate`): با گذرنامهٔ قابل‌استفاده آزاد است. بی‌گذرنامه فقط از شروع تا روز آخر فصل رایگان (شامل همان روز) آزاد است. پیش از شروع فصل رایگان `402` با `reason: season_first` و پس از پایانش `402` می‌آید ([ADR-043](../decisions/043-server-decides-gate-and-limits.md) §۱). روز داوری `passGateToday()` است: زودترین روز منطقی روی زمین، یعنی `Etc/GMT+12` منهای بیشترین کات‌آف. کلاینت پیش از ارسال همین را با `goalCreateRefusal` (`src/app/passGateClient.ts`) می‌سنجد.
- پاسخ `402`: `{ code: 'PASS_REQUIRED', reason, messageFa }`. متن‌ها در `PASS_REQUIRED_MESSAGES_FA` هستند و همیشه یادآوری می‌کنند که سوابق و ثبت فصل باز در دسترس‌اند.
- فرم ساخت فصل تا وقتی فصل رایگان مصرف نشده و گذرنامهٔ قابل‌استفاده نیست، با ۳۰ روز باز می‌شود (`defaultSeasonLengthDays` ← `seasonFormDefaultLength` در `AppModalHost`)، تا «شروع» ساده هرگز به `402` نخورد. انتخاب ۹۰ روز در همین حالت پیش از ارسال با پیام `free_season_length` رد می‌شود و ورودی فرم می‌ماند.
- حذف فصل رایگان یا بازنشانی، فصل رایگان را برنمی‌گرداند. حذف حساب همه چیز را پاک می‌کند.

### مکث بین دو فصل (`server/routes/pass.routes.ts`)

- `POST /api/pass/pause` فقط وقتی پذیرفته می‌شود که همهٔ این شرط‌ها برقرار باشد: گذرنامه `active` است. هیچ فصل واقعیِ زنده (نه نمونهٔ رزرو، با قاعدهٔ `isLiveRange`) روز پایانش امروز یا بعد از آن نیست. دست‌کم یک فصل واقعی وجود دارد. و `passLastPauseAt` پیش از `createdAt` جدیدترین فصل است. رد: `409 PAUSE_NOT_ALLOWED` با `reason` یکی از `not_active` · `season_open` · `no_season_yet` · `paused_this_gap`.
- مکث با `POST /api/pass/resume`، ساخت فصل تازه یا رسیدن به ۳۰ روز تمام می‌شود و اعتبارش در `passExpiresAt` تا می‌شود (`applyResume`).
- مکث هیچ اثری روی ثبت، سوابق یا دسترسی راهنما ندارد (در مکث، راهنما `full` است).

### خرید، اعطا و لغو

- `applyPassPurchase`: در مکث، مدت به پایان ذخیره‌شده افزوده می‌شود و مکث ادامه دارد. در غیر این صورت مکث باز تا می‌شود و مدت از دیرترینِ «پایان فعلی» و «اکنون» افزوده می‌شود.
- ادمین (`PUT /api/admin/users/:id`): `grantPassDays` (عدد صحیح ۱ تا ۳۶۵۰) همان قاعدهٔ خرید را اجرا می‌کند (پلن فعلی کاربر، یا `cycle_pass_90d` اگر پلنی ندارد). ساخت کاربر توسط ادمین هم می‌تواند `grantPassDays` بگیرد. `revokePass: true` پایان را «اکنون» می‌گذارد. `tier` و `isVip` با خطای اعتبارسنجی رد می‌شوند.
- بازنشانی داده (`POST /api/me/reset-data`) گذرنامه و `freeSeasonEndsOn` را نگه می‌دارد.

### راهنما

| وضعیت گذرنامه | دسترسی راهنما (`guide`) |
|---|---|
| `active` یا `paused` | `full`: همهٔ درس‌ها و علامت خواندن |
| پایان‌یافته، کمتر از ۱۴ روز (`GUIDE_LANDING_DAYS`) | `landing`: همهٔ درس‌ها خواندنی، علامت خواندن بسته |
| بعد از آن، یا هرگز نخریده | `preview`: درس روز ۱ و قوانین |

- `POST /api/bootcamp/progress` فقط با `guide = full` می‌نویسد. در غیر آن `403 GUIDE_LOCKED` و برای برنامهٔ ناشناخته `400 INVALID_PROGRAM` برمی‌گرداند (`tests/server/wave-5-guide-routes.test.ts`).
- متن درس‌ها فقط در سرور است (`server/bootcamp/guideLessons.ts`) و با `/api/bootcamp/me` به اندازهٔ دسترسی می‌آید. باندل فقط عنوان‌ها، درس نمونه و قوانین را دارد (`tests/contracts/guide-lessons-not-in-client.test.ts`). درس‌های گرفته‌شده روی دستگاه می‌مانند تا آفلاین خوانده شوند و خروج از حساب پاکشان می‌کند؛ اولین خواندن اینترنت می‌خواهد. علامت خواندن روی دستگاه با `pendingSync` می‌ماند و ردِ قطعی سرور (۴xx) علامت محلی را برمی‌دارد (`src/features/bootcamp/bootcampOfflineCache.ts`).
- **پل راهنما به فصل:** صفحهٔ راهنما روز جاری فصل فعال را می‌خواند و درس همان روز را پیشنهاد می‌دهد. اقدام اصلی «ثبت امروز در میدان» است. خواندن درس هرگز روز را ثبت نمی‌کند. فصل نمونه یا بایگانی‌شده پلی نمی‌سازد.

### آفلاین: ساخت ردشده نگه داشته می‌شود

ساخت فصل یا هدفی که در صف آفلاین مانده و هنگام ارسال `402` می‌گیرد، با طبقهٔ `PASS_REQUIRED` قرنطینه می‌شود و همراهش نوشتن‌های وابسته‌ای که به همان شناسه ارجاع می‌دهند. پس از خرید موفق، `requeuePassHeldItems` آن‌ها را به ترتیب زمان به صف برمی‌گرداند و همگام‌سازی اجباری می‌زند. جزئیات: [`offline-sync.md`](./offline-sync.md).

### پنل گذرنامه (بیشتر ← حساب)

`SubscriptionPanel` یک بخش با `SectionHeader` «گذرنامهٔ فصل» است (نوع صفحهٔ تنظیمات: بی‌قهرمان، بی‌کهربایی، بی‌تاج). داخل یک `Card`، ردیف‌های `List`: وضعیت (و «در مکث»)، تاریخ پایان به شمسی، روزهای باقی‌مانده، پایان خودکار مکث، تا کی درس‌ها خواندنی‌اند. در ۷ روز آخر یک `InlineNotice` آرام تمدید دستی را پیشنهاد می‌دهد.

- **مکث:** دکمهٔ «مکث گذرنامه» فقط وقتی `decidePause` اجازه می‌دهد دیده می‌شود، با یک خط توضیح (اعتبار تا ۳۰ روز نمی‌سوزد، ثبت و سوابق دست نمی‌خورند). در مکث، «پایان مکث». اگر در همین فاصله یک بار مکث شده، فقط پیام همان دلیل. واقعیت‌های فصل برای تصمیم مکث در کلاینت و سرور یک تابع است (`pauseSeasonFacts` در `shared/offer/entitlement.ts`، One Base).
- **خرید:** «دیدن گذرنامه‌ها» (اصلی، وقتی گذرنامه‌ای نیست یا پایان یافته) یا «تمدید دستی» (ثانویه). پرداخت پیش از دوره است و برداشت خودکار ندارد.
- بازشوی «بی‌گذرنامه چه چیزی باز است» فهرست همیشه‌رایگان را نشان می‌دهد.

### دیالوگ «گذرنامهٔ فصل لازم است» (پس از `402`)

هر رد گیت (ساخت فصل یا هدف، هم پیش‌سنجی کلاینت هم پاسخ سرور) به‌جای Toast خطا یک `PassRequiredDialog` کوچک باز می‌کند: آیکون بلیت، عنوان «گذرنامهٔ فصل لازم است»، همان `messageFa` سرور، و جملهٔ «آنچه نوشته بودی روی همین دستگاه مانده است.» اقدام‌ها: «دیدن گذرنامه‌ها» (اصلی، مستقیم به `PaymentModal`) و «بعداً» (ghost). برای `season_first` عنوان «اول یک فصل شروع کن» و اقدام اصلی «شروع فصل» است، نه خرید. هیچ عدد `402`، کد انگلیسی یا رنگ خطر نشان داده نمی‌شود، چون این رد نتیجهٔ قاعده است، نه خطا (گارد `tests/features/alef3-pass-ui.test.ts`). فرم هدف ورودی‌اش را نگه می‌دارد.

### دیالوگ پرداخت

`PaymentModal` همان آناتومی دیالوگ‌های سیستم را دارد (`DialogHeader`/`DialogBody`/`DialogActions`، اقدام اصلی اول، رد ghost)؛ آیکون بلیت به‌جای تاج، رسید و صفحهٔ شبیه‌ساز ردیف‌های `List`. منطق پرداخت تغییر نکرد.

### ماشین وضعیت تراکنش پرداخت

```mermaid
stateDiagram-v2
    [*] --> PENDING: POST /api/payment/request
    PENDING --> SUCCESS: Provider confirmed + valid refId (Atomic TX, applyPassPurchase)
    PENDING --> FAILED: Definitive non-retryable rejection
    PENDING --> PENDING: Network / Timeout / Ambiguous error (503)
    SUCCESS --> SUCCESS: Repeat verify (Idempotent, HTTP 200 status 101)
    FAILED --> [*]
    SUCCESS --> [*]
```

### معماری درگاه پرداخت (Provider-Neutral)

- لایهٔ پرداخت پشت رابط خنثی `PaymentGatewayAdapter` است. در `development` و `test` (و `staging` فقط با میانبرهای فعال) `ProviderNeutralSimulatorAdapter` فعال است.
- مالکیت تراکنش هنگام `verify` چک می‌شود و `refId` معتبر برای اعمال گذرنامه الزامی است. پرداخت فقط آنلاین است و هرگز وارد صف آفلاین نمی‌شود.
- **اعتبارسنجی پاسخ تأیید** (`src/features/payment/paymentValidation.ts`): پاسخ فقط وقتی معتبر است که سرور گذرنامهٔ قابل‌استفاده با پلن شناخته‌شده داده باشد. همهٔ فیلدهای گذرنامه از کاربر سرور کپی می‌شوند و کلاینت تاریخ یا پلن نمی‌سازد. پس از تأیید، کلاینت نمایهٔ برگشتی را فقط در وضعیت محلی می‌نشاند، موارد نگه‌داشتهٔ آفلاین را به صف برمی‌گرداند و `PUT /api/user/profile` اضافه نمی‌زند.

## ۳. نقشهٔ کد (Code Map)

| بخش | مسیر کد |
|---|---|
| کاتالوگ (مشترک کلاینت و سرور) | `shared/config/plans.ts` · `server/config/plans.ts` |
| قواعد گذرنامه، مکث، خرید، راهنما | `shared/offer/entitlement.ts` |
| گیت سرور (تنها جای `402`) | `server/offer/passGate.ts` · در `server/routes/cycles.routes.ts` و `goals.routes.ts` |
| مکث و وضعیت | `server/routes/pass.routes.ts` |
| ادعای فصل رایگان و اعمال گذرنامه | `server/db/users.ts` (`claimFreeSeason`، `releaseFreeSeason`) · `server/db/subscriptions.ts` |
| پرداخت | `server/routes/payment.routes.ts` · `server/payment/adapter.ts` · `transitions.ts` · `types.ts` |
| رابط پرداخت، راهنما، پنل، پیش‌سنجی کلاینت | `src/features/payment/PaymentModal.tsx` · `PassRequiredDialog.tsx` · `src/features/bootcamp/BootcampView.tsx` · `src/features/profile/components/SubscriptionPanel.tsx` · `src/app/passGateClient.ts` · `src/app/useAppProfileActions.ts` |
| نگه‌داشت آفلاین `402` | `src/sync/offlineQueue/replay.ts` · `queueState.ts` (`requeuePassHeldItems`) · `src/sync/directMutation/helpers.ts` |
| برنامهٔ راهنما | عنوان‌ها، درس نمونه و قوانین: `shared/offer/guideProgram.ts` · متن درس‌ها: `server/bootcamp/guideLessons.ts` |

## ۴. موارد باز و فرض‌ها

1. **درگاه زنده:** ارائه‌دهندهٔ نهایی پرداخت هنوز انتخاب و متصل نشده است و پروداکشن Fail-Closed است. نیازها: [`live-sms-and-payment.md`](../plans/live-sms-and-payment.md). کارمزدهای پژوهش قیمت بودجه‌اند، نه صورتحساب.
2. **بازبینی قیمت:** قیمت‌ها پیش از دادهٔ خرید واقعی تعیین شده‌اند. قاعدهٔ بازبینی در [`analytics-kpi.md`](./analytics-kpi.md) §گذرنامه است.
3. **رابط (الف۳):** انجام شد (پنل، مکث، دیالوگ پس از `402`، آناتومی پرداخت؛ دفتر #59). باز: فقط آزمون روی گوشی واقعی.
4. **طول فرود نرم:** ۱۴ روز پیش‌فرض کاری در بازهٔ ۱۴ تا ۳۰ روز است.
5. **نام‌های داخلی `bootcamp`:** مسیرهای `/api/bootcamp/*`، مدل `BootcampProgress` و پوشهٔ `src/features/bootcamp` نام قدیمی دارند و متن کاربر «راهنما» است. تغییر نامشان اثر محصولی ندارد و جدا انجام می‌شود.
6. **ثبت‌نام بوت‌کمپ تلگرام ← دسترسی درون اپ:** هنوز تصمیم مالک است. اعطای ادمین (`grantPassDays`) مسیر دستی موجود است.
7. **ماشین وضعیت تکراری در `subscriptions.ts`:** قواعد انتقال درون‌خطی‌اند و `validateStateTransition` را صدا نمی‌زنند (قرارداد بازگشت رکورد در برابر خطاپرتاب). یکی کردنشان یک تغییر جدا با تست پرداخت است.

### حل‌شده در این موج

- تناقض قیمت (۳۰روزه گران‌تر از ۹۰روزه با همان درس‌ها) با دو گذرنامه و شمول درس‌ها حذف شد.
- سیاست Union (VIP راهنما را هم باز کند) موضوعیت ندارد، چون یک دسترسی بیشتر نیست.
- متن موفقیت VIP در `PaymentModal` به گذرنامه تغییر کرد.
