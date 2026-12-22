# طرح اعلان‌ها و یادآورها (S6 — فقط طراحی)

> مرحلهٔ **S6** — ممیزی امکان‌پذیری + طراحی. **بدون کد محصول، بدون schema، بدون dependency.**  
> مرجع: پرامپت Saman §7.4 / §۸ S6 · تصمیم‌های محصولی ت/ث · `docs/copy-guidelines.md` · کد روی `main` پس از S5 (#85).  
> **جایگزین‌شده در ترتیب کانال‌ها (۱ دی ۱۴۰۵):** [ADR-042](../decisions/042-return-capacity-season-end.md) §۷ و §۱۴ همین سند. بخش‌های Web Push فقط جایگزین احتمالی مرحلهٔ ۲ هستند.

علامت‌گذاری وضعیت: `[verified in code]` · `[claimed in docs only]` · `[decided: D# / §7.4]` · `[proposal]` · `[undecided]` · `[working default — unverified]`

---

## 0. خلاصهٔ اجرایی

| سؤال | پاسخ کوتاه |
|---|---|
| الان اعلان/یادآور داریم؟ | **خیر.** SW فقط کش/آپدیت PWA است؛ هیچ `push` / `notificationclick` / cron / مدل Reminder نیست. `[verified in code]` |
| کانال پیشنهادی v1 | **Web Push روی PWA نصب‌شده** (اندروید + iOS ۱۶.۴+ با Add to Home Screen). SMS و ایمیل برای یادآور **نه**. `[proposal]` |
| زمان‌بندی سرور | **Vercel Cron** روی همان تابع serverless (`api/index.js`)؛ امروز `crons` در `vercel.json` نیست. `[verified in code]` + `[proposal]` |
| آیا الان بسازیم؟ | طراحی آمادهٔ تأیید است؛ پیاده‌سازی پشت فلگ و فقط بعد از تأیید سامان — هم‌راستا با پیشنهاد محصولی «ویجت/یادآور بیرونی فقط اگر بازگشت روز ۳/۷ ضعیف بود». `[undecided]` go/no-go |
| حداقل نسخهٔ پیشنهادی | یک یادآور شبانگاهی «مرور میدان» + یادآور مرور هفتگی (opt-in جدا) + خاموشی سراسری یک‌ضرب؛ بدون تهدید استریک/بدهی/پرومو. `[proposal]` |

---

## 1. وضعیت فعلی کد (ممیزی)

| ادعا | وضعیت | شواهد |
|---|---|---|
| Service Worker بدون Web Push | `[verified in code]` | `public/sw.js` — فقط `install` / `activate` / `message` / `fetch`؛ بدون `push` یا `notificationclick` |
| ثبت SW برای کش/آپدیت | `[verified in code]` | `src/shared/pwa/swUpdateManager.ts` → `register('/sw.js')` |
| Manifest نصب‌پذیر PWA | `[verified in code]` | `public/manifest.json` (`display: standalone`, آیکن‌ها، shortcuts) |
| هدرهای no-cache برای `sw.js` / manifest | `[verified in code]` | `vercel.json` headers |
| هیچ مدل Reminder / PushSubscription در Prisma | `[verified in code]` | `prisma/schema.prisma` — User بدون `timezone`؛ بدون جداول یادآور |
| هیچ dependency وب‌پوش / صف / cron | `[verified in code]` | `package.json` بدون `web-push`، `@capacitor/*`، `node-cron`، صف |
| Capacitor فقط stub کانفیگ | `[verified in code]` | `capacitor.config.json` موجود؛ بدون پکیج/پروژهٔ `android`/`ios`؛ mvp-scope: polish استور بومی خارج از محدوده |
| SMS فقط OTP | `[verified in code]` | `server/sms/index.ts` — `PHONE_REGISTRATION` / `PASSWORD_RESET`؛ mock/fail-closed |
| ایمیل تراکنشی یادآور نیست | `[verified in code]` | `User.email` فیلد هویت/ادمین است؛ فرستنده‌ای برای reminder وجود ندارد |
| زمان‌بندی سرور/cron نیست | `[verified in code]` | `vercel.json` بدون کلید `crons`؛ هیچ route زمان‌بندی‌شده |
| هاستینگ = Vercel serverless | `[verified in code]` | `api/index.js` + `vercel.json` rewrites؛ `docs/deployment-pwa.md` |
| مرز روز منطقی = کات‌آف محلی | `[verified in code]` | `getLogicalTodayDate(cutoffHour)` در `shared/utils/dateUtils.ts` با `Date` محلی مرورگر |
| `User.nightOwlCutoffHour` پیش‌فرض ۴ | `[verified in code]` + `[decided: D8]` | schema + Settings؛ KPI ساعتی با `Asia/Tehran` هاردکد (`server/db/analyticsKpis.ts`) |
| فیلد timezone روی User نیست | `[verified in code]` | schema؛ فرض عملیاتی فعلی ایران‌محور |
| `analyticsOptOut` و فلگ `analyticsEvents` | `[verified in code]` + `[decided: D1]` | schema · emitter · `/api/events/batch` |
| پیشوند رویداد `reminder_` مجاز نیست | `[verified in code]` | `ANALYTICS_CONFIG.allowedNamePrefixes` = `app_ review_ unlogged_ return_ goal_ bank_` |
| اشارهٔ آینده در RUNBOOK | `[claimed in docs only]` | RUNBOOK §۸: Web Push برای کات‌آف شبانه «پس از تأیید S6» — این سند آن تأیید طراحی است، نه مجوز اجرا |
| STATUS: طرح هنوز ننوشته | `[claimed in docs only]` تا این PR | پس از merge این فایل، STATUS باید به «طراحی آمادهٔ تأیید» به‌روز شود |

### آنچه عمداً اعلان نیست

- Toast / بنر اکشن ادمین (`AdminView` «Action Notification Message») — UI درون‌برنامه‌ای، نه push. `[verified in code]`
- بنر نصب PWA و بنر آپدیت — مجوز نصب/آپدیت، نه یادآور تعهد. `[verified in code]`
- صدای تیک عادت — فقط commitment عمدی؛ مرور تاریخ بی‌صدا (AGENTS). اعلان بیرونی هم نباید برای browse پخش شود. `[decided: AGENTS]`
- بنر یادآور روی میدان نبرد — جای v1 فقط تنظیمات/نمایه است (ذ۵ الف). `[decided: owner-decisions]`

---

## 2. هاستینگ و زمان‌بندی (Vercel)

### ۲.۱ آنچه هست

- یک تابع serverless: `api/index.js` → Express (`server.ts`).
- بیلد: `npm run vercel-build` / `npm run build`؛ `prisma generate` فقط (نه `db push`).
- محدودیت‌های عملی serverless برای fan-out یادآور:
  - **Timeout:** روی پلن‌های رایج Vercel تابع معمولاً ۱۰s (Hobby) تا ۶۰s+ (Pro / تنظیم `maxDuration`)؛ اسکن همهٔ کاربران در یک درخواست برای n بزرگ شکننده است. `[proposal]` طراحی باید batch + cursor داشته باشد.
  - **Cold start:** کرون باید idempotent باشد و شکست یک tick نباید امتیاز/لاگ را خراب کند. `[decided: §7.4]`
  - **بدون worker دائم / صف پایدار در ریپو:** هیچ Bull/Redis/Queueی موجود نیست. `[verified in code]`

### ۲.۲ Cron پیشنهادی

| آیتم | پیشنهاد | برچسب |
|---|---|---|
| مکان | `vercel.json` → `crons: [{ path: "/api/cron/reminders", schedule: "*/15 * * * *" }]` | `[proposal]` · فرکانس `[working default — unverified]` |
| امنیت | هدر `Authorization: Bearer $CRON_SECRET` (یا `VERCEL_CRON_SECRET`)؛ بدون آن ۴۰۱ | `[proposal]` |
| کار هر tick | کاربرانی که `local HH:mm` در پنجرهٔ ۱۵دقیقه با `ReminderPreference.timeLocal` جور است + خارج از quiet hours + `globalEnabled` | `[proposal]` |
| مقیاس | صفحهٔ `take` ثابت (مثلاً ۲۰۰) با `cursor`؛ tick بعدی ادامه می‌دهد؛ سقف زمانی تابع را رد نکند | `[proposal]` · اندازهٔ صفحه `[working default — unverified]` |
| جایگزین اگر Cron کافی نبود | صف خارجی / ورکر جدا — **خارج از v1**؛ فقط اگر n و latency مشکل شد | `[undecided]` |

**حد Vercel Cron:** تعداد و حداقل فاصله به پلن وابسته است؛ قبل از اجرا باید پلن واقعی پروژه در داشبورد Vercel چک شود (این ریپو پلن را در کد قفل نکرده). `[undecided]` تا تأیید اپراتور.

---

## 3. کانال‌ها

### ۳.۱ Web Push (پیشنهاد اصلی v1)

| پلتفرم | واقعیت | نتیجه برای بوشیدو |
|---|---|---|
| Android Chrome / Edge / Firefox | Push برای PWA نصب‌شده یا تب پس‌زمینه با SW پایدار رایج است | مسیر اصلی |
| iOS / iPadOS Safari | از ۱۶.۴ فقط اگر به Home Screen اضافه شده باشد؛ مجوز جدا؛ محدودیت‌های OS | پشتیبانی **شرطی**؛ UX نصب PWA پیش‌نیاز است |
| دسکتاپ | کار می‌کند ولی اولویت محصول موبایل است | اختیاری |
| بدون نصب (تب معمولی موبایل) | تحویل غیرقابل‌اتکا | v1 فقط برای «نصب‌شده» وعده بده |

نیازهای فنی (فاز اجرا، نه این PR):

1. کلیدهای VAPID (env سرور؛ public key به کلاینت).
2. `PushSubscription` سمت سرور per-device.
3. هندلرهای `push` + `notificationclick` در `public/sw.js` (باز کردن `/` یا deep link آرام).
4. کتابخانهٔ ارسال (مثلاً `web-push`) — **فقط پس از تأیید**؛ این PR اضافه نمی‌کند.
5. تمدید/حذف subscription روی `pushsubscriptionchange` و ۴۱۰ Gone.

### ۳.۲ Capacitor چه اضافه می‌کند؟

| امروز | اگر بعداً استور بومی بیاید |
|---|---|
| فقط `capacitor.config.json` stub؛ بدون `@capacitor/core` / Local Notifications | `@capacitor/push-notifications` یا Local Notifications برای زمان‌بندی روی دستگاه بدون وابستگی به کرون سرور |
| انتشار استور در `mvp-scope` معوق است | برای v1 وب **الزام نیست**؛ طراحی v1 نباید به Capacitor وابسته شود `[proposal]` |

### ۳.۳ SMS

| مورد | حکم |
|---|---|
| زیرساخت موجود | فقط OTP با قرارداد fail-closed در پروداکشن عمومی `[verified in code]` |
| یادآور روزانه با SMS | **نامناسب** برای v1: هزینه، نرخ آزار، تداخل با اعتماد OTP، متن کوتاه اجباری، بدون rich action `[proposal]` |
| استثنا | هیچ — حتی «یک SMS در روز سوم غیبت» تا وقتی دادهٔ retention خلافش را نشان ندهد `[undecided]` با پیش‌فرض نه |

### ۳.۴ ایمیل

بدون فرستندهٔ تراکنشی و بدون قالب؛ ساخت SMTP/ESP فقط برای یادآور ارزش محصولی ندارد و سطح حمله/پشتیبانی را بالا می‌برد. **خارج از v1.** `[proposal]`

### ۳.۵ تلگرام / بله / ویجت

در `docs/cycle-feature-map.md` و تصمیم محصولی #۸ به‌عنوان P2 بیرونی آمده‌اند. این طرح آن‌ها را **جایگزین Web Push نمی‌کند**؛ اگر retention ضعیف بود، حسگر بیرونی جداگانه ارزیابی شود. `[claimed in docs only]` + هم‌راستا با تصمیم باز #۸.

---

## 4. مدل دادهٔ پیشنهادی (additive؛ اجرا نشده)

همهٔ جداول با `onDelete: Cascade` از `User`؛ آینه در memory store در فاز اجرا. Prisma می‌ماند ۶.۴.۰. `[decided: D12 convention]` / `[proposal]` schema

### ۴.۱ `User` افزوده

| فیلد | نوع | پیش‌فرض | نقش |
|---|---|---|---|
| `timezone` | `String` | `"Asia/Tehran"` | IANA برای کرون سرور |
| `remindersGlobalEnabled` | `Boolean` | `false` | خاموشی سراسری یک‌ضرب (حتی اگر ردیف‌های preference روشن باشند) |
| `quietHoursStart` | `Int?` (۰–۲۳) | `null` یا ۲۲ | `[working default — unverified]` |
| `quietHoursEnd` | `Int?` | `null` یا ۷ | پایان به سبک half-open در timezone کاربر |

> **نکتهٔ مرز روز:** `nightOwlCutoffHour` منطق «امروزِ نبرد» را عوض می‌کند؛ quiet hours و `timeLocal` یادآور باید در **همان timezone ذخیره‌شده** تفسیر شوند و skip «اگر انجام شده» با `getLogicalTodayDate(nightOwlCutoffHour)` هم‌ارز سرور محاسبه شود. بدون `timezone` ذخیره‌شده، کرون سرور نمی‌تواند با کلاینت‌های مسافر هم‌تراز بماند. `[proposal]`

### ۴.۲ `PushSubscription`

| فیلد | نقش |
|---|---|
| `id`, `userId` | مالک |
| `endpoint` (unique) | کلید Push Service |
| `p256dh`, `auth` | کلیدهای رمز |
| `userAgent` کوتاه اختیاری | پشتیبانی؛ نه analytics آزاد |
| `createdAt`, `lastSuccessAt`, `failCount` | پاکسازی ۴۱۰ |

### ۴.۳ `ReminderPreference`

| فیلد | نقش |
|---|---|
| `userId` | مالک |
| `targetType` | `home_evening` \| `home_habit` \| `goal_habit` \| `weekly_review` \| `goal_end_review` |
| `targetId` | اختیاری (مثلاً کلید عادت Home یا `goalHabitId`) |
| `enabled` | پیش‌فرض **false** — بدون default-on `[decided: §7.4]` |
| `timeLocal` | `"HH:mm"` در timezone کاربر |
| `daysOfWeek` | `Int[]` مثل GoalHabit (۰–۶)؛ برای evening پیش‌فرض همه |
| `lastSentAt` / `lastSentLogicalDate` | ضد دوباره‌فرستی |

ایندکس پیشنهادی: `(enabled, timeLocal)` + `userId`.

### ۴.۴ حذف حساب / نگهداری

فاز اجرا باید `PushSubscription` و `ReminderPreference` را به `DATA_RETENTION_AND_ACCOUNT_DELETION.md` و cascade اضافه کند (مثل ProductEvent/Goal). `[proposal]` پرچم بازبینی انسانی متن حقوقی — مشابه D1.

---

## 5. قوانین محصول و موتور (قرارداد رفتار)

قفل‌شده از §7.4 مگر خلافش undecided باشد:

1. **Opt-in per item** در زمان انتخاب‌شدهٔ کاربر؛ هیچ یادآوری پیش‌فرض روشن نیست.
2. فقط برای **تعهدها** (عادت Home، عادت هدف) و **دو مرور** (هفتگی Home، پایان هدف) — نه Offer، نه اجتماعی، نه تهدید از دست رفتن استریک، نه «بدهی».
3. اگر عادت هدف همان روز منطقی **انجام شده** (Home: ستون مربوط در `DailyLog`؛ هدف: `GoalCheckin.state=done`) → **ارسال نشود**.
4. Quiet hours + خاموشی سراسری یک‌ضرب.
5. سقف فرکانس `[working default — unverified]`: حداکثر **۱** push per target per logical day؛ سقف کل **۳** push در روز تقویمی کاربر؛ مرورها جدا ولی مشمول سقف کل.
6. **شکست لایهٔ اعلان هرگز** نباید logging / scoring / sync را بشکند (fire-and-forget؛ خطا فقط لاگ سرور).
7. صدا/هپتیک سیستم‌عامل خارج از کنترل اپ است؛ داخل اپ همچنان فقط روی تیک تعهد طبق AGENTS.

### ۵.۱ هم‌ترازی با مرور موجود

- مرور هفتگی: پنجرهٔ غلتان ۷روزه از شروع چرخه (`reviewEngine.findDueWeeklyWindow`) — یادآور فقط وقتی پنجره **due** است و هنوز تصمیم قطعی ثبت نشده. `[verified in code]` + `[decided: سامان #۶]`
- مرور پایان هدف: `goalReviewDue` — همین منطق. `[verified in code]`

### ۵.۲ هدف‌های Home در v1

حداقل نسخهٔ پیشنهادی **یک** یادآور تجمعی شبانگاهی است نه ۵ push جدا برای پایه‌ها — تا سقف آزار پایین بماند. Opt-in per-habit می‌تواند فاز ۲ باشد. `[proposal]`

---

## 6. UX مجوز و تنظیمات

### ۶.۱ جریان مجوز (آرام)

1. کاربر در تنظیمات (یا از کارت مرور) «یادآور» را روشن می‌کند → توضیح یک‌خطی: چه چیزی، چه زمانی، چگونه خاموش.
2. فقط بعد از gesture صریح → `Notification.requestPermission()`.
3. اگر denied: متن کوتاه بدون التماس؛ لینک راهنمای OS؛ محصول کامل کار می‌کند.
4. اگر PWA روی iOS نصب نشده: اول راهنمای Add to Home Screen (`IosInstallTip` موجود)، بعد مجوز.
5. هرگز permission را در اولین لانچ / وسط تیک عادت نپرس. `[proposal]`

### ۶.۲ صفحهٔ تنظیمات (پیشنهاد IA)

زیر تنظیمات سیستم موجود (`ProfileSystemSection` / کات‌آف شبانه):

- کلید سراسری یادآورها (خاموش = توقف کامل)
- Quiet hours
- Timezone (نمایش IANA؛ پیش‌فرض تهران؛ تغییر دستی)
- ردیف‌ها: مرور میدان (شامگاهی) · مرور هفتگی · (فاز۲) عادت‌ها / اهداف
- وضعیت مجوز مرورگر و وضعیت «حداقل یک دستگاه push»

همهٔ کنترل‌های تعاملی با قرارداد AGENTS (cursor-pointer، نه badge جعلی).

---

## 7. قواعد کپی (آرام، غیرتنبیهی)

منبع لحن: `docs/copy-guidelines.md` — صریحاً **Guilt push notifications** در Don’tهاست.

| بگو | نگو |
|---|---|
| «هنوز چیزی برای امروز ثبت نشده. وقتی آماده‌ای، میدان باز است.» | «دلتنگیم!» / «استریکت می‌سوزد» / «آخرین شانس» |
| «پنجرهٔ مرور هفتگی آماده است.» | «عقب افتادی از بقیه» |
| «یادآورها خاموش شدند.» | «از دست می‌دهی اگر برنگردی» |
| عنوان کوتاه بدون اموجی اجباری | اموجی متراکم، «قهرمان»، تهدید بدهی |

الگوی عنوان/بدنهٔ v1 (پیش‌نویس؛ بازبینی سامان قبل از اجرا):

| کلید | عنوان | بدنه |
|---|---|---|
| `home_evening` | میدان نبرد | اگر چیزی مانده، همان یک تیک کافی است شروع کند. |
| `weekly_review` | مرور هفتگی | پنجرهٔ این هفته آمادهٔ تصمیم است. |
| `goal_end_review` | مرور هدف | یک تصمیم برای بستن یا ادامه. |

بدون ذکر امتیاز، استریک، VIP، Offer. `[proposal]`

---

## 8. فلگ، رول‌آوت، اندازه‌گیری

### ۸.۱ فلگ

| کلید | env | پیش‌فرض production | نقش |
|---|---|---|---|
| `reminders` | `FEATURE_FLAG_REMINDERS` | **OFF** تا تأیید + پیاده‌سازی | مخفی کردن UI تنظیمات یادآور؛ کرون no-op؛ داده دست‌نخورده `[proposal]` |

الگوی موجود: `shared/config/featureFlags.ts` + `/api/me`. `[verified in code]`

### ۸.۲ رویدادها (حداقل؛ فقط آنچه جدول نمی‌گوید)

پیشوند جدید لازم: `reminder_` → باید به `allowedNamePrefixes` و validation سرور اضافه شود **در فاز اجرا**. `[proposal]`

| نام | props (شناسه/عدد؛ بدون متن آزاد) | تصمیم/شاخص |
|---|---|---|
| `reminder_opt_in` | `{ targetType }` | نرخ opt-in |
| `reminder_opt_out` | `{ targetType, daysSinceOptInBucket }` | opt-out پس از هفتهٔ اول |
| `reminder_permission` | `{ result: granted\|denied\|dismissed }` | اصطکاک مجوز |
| `reminder_opened` | `{ targetType }` | از notificationclick (کلاینت) |

**ارسال سرور (`reminder_sent`)** بهتر است به‌صورت ردیف عملیاتی/متریک مشتق از `lastSentAt` باشد نه ProductEvent اجباری — تا با `analyticsOptOut` تداخل معنایی کم شود. اگر event زده شود باید opt-out را مثل بقیه محترم بشمارد و هرگز متن آزاد/عنوان push را در props نگذارد. `[proposal]`

پنجرهٔ «reminder → tick»: `[working default — unverified]` ۹۰ دقیقه پس از `lastSentAt` برای همان `targetType` / logical day؛ از جداول `DailyLog` / `GoalCheckin` + `lastSentAt` مشتق شود.

احترام به D1: مهمان بدون event؛ `analyticsOptOut` ⇒ بدون ingest؛ شکست emitter بی‌صدا.

### ۸.۳ معیارهای go/no-go محصولی

هم‌راستا با پیشنهاد تصمیم #۸ (ویجت/یادآور بیرونی):

1. بعد از کوهورت معنادار، `return_48h_after_miss` و بازگشت روز ۳/۷ را ببین (KPIهای S5).
2. اگر ضعیف بود → پیاده‌سازی v1 پشت فلگ.
3. اگر کافی بود → این طرح بایگانی فعال می‌ماند بدون ساخت.

آستانهٔ عددی **جدید ننویس** (سامان #۸ / tripwire working default). `[decided: سامان #۸]`

---

## 9. حداقل نسخهٔ اول (Recommended MVP)

پس از تأیید سامان و فقط در PR(های) بعدی:

1. فلگ `reminders` (prod OFF).
2. جداول `PushSubscription` + `ReminderPreference` + فیلدهای User (§۴) + memory parity + retention doc.
3. SW: `push` + `notificationclick`؛ ثبت/حذف subscription API.
4. Cron ۱۵دقیقه‌ای امن با batch.
5. UI تنظیمات: سراسری + quiet hours + timezone + دو هدف (`home_evening`, `weekly_review`).
6. Skip اگر Home در روز منطقی حداقل یک ثبت معنادار دارد **یا** (تنظیم سخت‌گیرانه‌تر) اگر هر ۵ پایه+ماموریت کامل است — **پیش‌فرض پیشنهادی:** ارسال `home_evening` فقط وقتی هیچ تیک Home در آن روز منطقی نیست. `[proposal]` نیازمند تأیید
7. رویدادهای §۸.۲ + پیشوند `reminder_`.
8. تست‌ها: security (cron auth، validation)، server (skip-if-done، quiet hours، opt-out analytics)، بدون تضعیف قراردادهای موجود.
9. بدون SMS، ایمیل، Capacitor، پرومو، استریک‌تهدید.

خارج از MVP: per-habit Home، goal_habit reminders، goal_end push، ویجت، تلگرام، local notification بومی.

---

## ۱۰. ریسک‌ها و عدم‌قطعیت‌ها

| ریسک | شدت | کاهش |
|---|---|---|
| iOS بدون نصب Home Screen = صفر تحویل | بالا | کپی صادق + راهنمای نصب موجود |
| Timeout کرون با رشد کاربر | متوسط | batch/cursor؛ مانیتور مدت اجرا |
| Permission fatigue / denial دائمی | بالا | فقط gesture؛ یک‌بار بپرس؛ خاموشی آسان |
| ناهماهنگی timezone مسافران vs `Asia/Tehran` KPI | متوسط | فیلد `User.timezone`؛ مهاجرت پیش‌فرض تهران |
| دوباره‌فرستی به خاطر retry کرون | متوسط | `lastSentLogicalDate` یکتا per target |
| آزاردهنده شدن حتی با لحن آرام | بالا | سقف روزانه؛ default-off؛ اندازه‌گیری opt-out |
| نشت لایهٔ اعلان به مسیر sync | بالا | جدا از offline queue؛ هرگز mutation نسازد `[decided: §7.4]` |
| VAPID/secret mismanagement | متوسط | فقط env؛ چرخش کلید = resubscribe همه |
| تداخل با آپدیت امن SW | متوسط | هندلر push را به SW موجود اضافه کن؛ `skipWaiting` را بی‌ hum تغییر نده |
| ساخت زودهنگام بدون نیاز retention | متوسط | گیت تصمیم #۸ |

---

## ۱۱. نقشهٔ فایل‌های پیشنهادی فاز اجرا (اجرا نشود اینجا)

| مسیر | نقش |
|---|---|
| `src/features/reminders/` | UI تنظیمات + permission helpers |
| `src/shared/pwa/pushClient.ts` | subscribe/unsubscribe |
| `public/sw.js` | `push` / `notificationclick` |
| `server/routes/reminders.routes.ts` | preferences + subscription CRUD |
| `server/routes/cron.routes.ts` | tick محافظت‌شده |
| `server/db/reminders.ts` | Prisma + memory |
| `shared/config/featureFlags.ts` | کلید `reminders` |
| `shared/config/analyticsConfig.ts` | پیشوند `reminder_` |
| `tests/server` / `tests/security` | پوشش قراردادها |

بدون mass-move (D12).

---

## ۱۲. خودممیزی پذیرش S6 (طراحی)

| مورد پذیرش پرامپت | وضعیت | اثبات |
|---|---|---|
| امکان‌سنجی هاست/cron/vercel limits | met | §۲ + `vercel.json` بدون cron امروز |
| Web Push Android/iOS + نقش Capacitor | met | §۳ |
| مناسب بودن SMS | met | §۳.۳ — نه برای یادآور |
| پیشنهاد مدل داده | met | §۴ |
| Permission UX | met | §۶ |
| Copy rules | met | §۷ |
| Event set | met | §۸.۲ |
| Risks | met | §۱۰ |
| Rollout behind flag | met | §۸.۱ |
| Recommended minimal first version | met | §۹ |
| بدون کد محصول / schema / dependency در این مرحله | met | فقط این سند (+ اشارهٔ STATUS) |

---

## ۱۳. فرض‌ها و سؤال‌های باز برای تأیید سامان

هر کدام با یک جمله قابل پاسخ:

1. **Go/no-go:** آیا پیاده‌سازی v1 را به بعد از مشاهدهٔ ضعف `return_48h` / بازگشت ۳–۷ موکول کنیم (تصمیم #۸)، یا همین حالا بعد از تأیید این سند پشت فلگ OFF شروع شود؟ `[undecided]`
2. **Timezone پیش‌فرض `Asia/Tehran` روی User** درست است؟ `[proposal]`
3. **Quiet hours پیش‌فرض ۲۲–۰۷** قابل قبول است یا باید کاملاً خالی بماند تا کاربر ست کند؟ `[working default — unverified]`
4. **MVP فقط `home_evening` + `weekly_review`** کافی است؟ `[proposal]`
5. **شرط skip شامگاهی:** فقط وقتی صفر تیک Home، یا وقتی روز هنوز به ۴ از ۴ پایه (روز استاندارد) نرسیده؟ `[proposal]`
6. **سقف ۳ push/روز و کرون `*/15`**؟ `[working default — unverified]`
7. **پیشوند رویداد `reminder_` و مجموعهٔ چهار نام §۸.۲**؟ `[proposal]`
8. آیا SMS یادآور برای همیشه منتفی است مگر تصمیم صریح بعدی؟ `[proposal]` پیش‌فرض بله
9. آیا کپی پیش‌نویس §۷ از نظر لحن تأیید است یا بازبینی متنی جدا می‌خواهید؟ `[proposal]`
10. آیا یادآور «کات‌آف شبانه» (اشارهٔ RUNBOOK) جدا از `home_evening` لازم است یا همان یکی است؟ `[proposal]` یکی کردن با evening

---

## ۱۴. ترتیب تازهٔ کانال‌ها (ADR-042 §۷، ۱ دی ۱۴۰۵)

### مرحلهٔ ۱: یادآور تقویم
بریف اجرا: [`../design/briefs/N6.md`](../design/briefs/N6.md). بدون سرورِ حالت‌دار، بدون دادهٔ کاربر، تا روز آخر فصل.

**ساخته شد (۲۰۲۶-۱۲-۲۲، موج N6).** رفتار امروز در [`../current/ux-shell.md`](../current/ux-shell.md) و [`../current/api.md`](../current/api.md). باز کردن فایل روی گوشی واقعی آزموده نشده.

### مرحلهٔ ۲: پیام بازگشت با ربات تلگرام (ساخته نشود تا توکن برسد)

| موضوع | تصمیم |
|---|---|
| فعال‌سازی | «بیشتر ← تنظیمات» ← پیوند ربات با کد یک‌بارمصرف کوتاه‌عمر ← کاربر در تلگرام Start می‌زند ← اتصال. شمارهٔ کاربر به تلگرام داده نمی‌شود |
| داده | جدول تازهٔ `ReturnChannel`: `userId` یکتا، شناسهٔ گفتگو، زمان اتصال، زمان خاموشی، تاریخ آخرین غیبتی که پیام گرفت. در حذف حساب پاک می‌شود؛ در سید `restore-verify` و سند `data-retention` می‌آید |
| زمان‌بندی | یک اجرای روزانه. پلن Hobby ورسل بیشتر از روزی یک بار اجازه نمی‌دهد و ساعت دقیق ندارد ([مستند](https://vercel.com/docs/cron-jobs/usage-and-pricing)) |
| شرط ارسال | فصل زنده دارد، از آخرین ثبت ۲۴ تا ۴۸ ساعت گذشته، برای همین غیبت پیامی نرفته، و روز فعلی خالی است |
| متن | یک جملهٔ آرام و پیوند اپ. بدون عدد، نام فصل، زنجیره یا وضعیت روز |
| سقف | یک پیام در هر غیبت؛ دو غیبت پشت‌سرهم بی‌بازگشت ← خاموشی خودکار تا ورود بعدی |
| نرخ | پرسش‌های متداول تلگرام حدود ۳۰ پیام در ثانیه را سقف رایگان می‌گوید ([منبع](https://core.telegram.org/bots/faq)) |
| امنیت | webhook با secret، بدون پردازش متن آزاد کاربر، پشت پرچم خاموش |
| ریسک | نیاز بخشی از کاربران ایران به فیلترشکن؛ اگر میزبان به ایران منتقل شود دسترسی سرور به تلگرام هم باید دوباره سنجیده شود |

**معیار ماندن:** در کاربرانی که فعالش کرده‌اند `return_48h_after_miss` بهتر از دورهٔ پیش از فعال‌سازی خودشان باشد و خاموش کردن زیر ۲۰٪ بماند (عدد فرض کاری است).
