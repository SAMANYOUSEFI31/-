# قوانین خالص دامنه و موتورهای منطقی (Domain Rules SSOT)

> **آخرین هم‌ترازی با کد:** ۲۹ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۲۰ (L1 سه‌حقیقته، نرخ پایبندی چرخه، بازگشت آرام؛ تأییدشده از `shared/engine/bushidoCalculations.ts`، `returnAbsence.ts`، `cycleEnd.ts`، `firstRun.ts` و `incompleteAutopsy.ts`)
>
> **منبع حقیقت برای:** فرمول‌های ریاضی امتیاز روز، الگوریتم زنجیره، ماشین حالت چرخه و روز، قوانین جایگذاری و پیوند اهداف، و پنجره‌های مرور.
>
> **آنچه در این سند نیست:** جداول دیتابیس (`data-model.md`)، مسیرهای API (`api.md`) و چیدمان رابط کاربری (`ux-shell.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **منبع واحد کلاینت و سرور (One Base):** تمام قوانین خالص دامنه در `shared/engine/*` بدون وابستگی به React/DOM نوشته می‌شوند تا محاسبات کلاینت و اعتبارسنجی سرور هم‌راستا بمانند.
2. **روز منطقی (Logical Today):** «امروز» بر اساس ساعت کات‌آف شبانه (`nightOwlCutoffHour`، پیش‌فرض ۴ بامداد) و قواعد IANA منطقهٔ دستگاه محاسبه می‌شود؛ پیش از ساعت کات‌آف هنوز روز قبل محسوب می‌شود. `DailyLog.date` رشتهٔ مدنی `YYYY-MM-DD` قفل‌شده است و با عوض شدن منطقهٔ زمانی دوباره تفسیر نمی‌شود. تغییر کات‌آف تاریخ روزهای بسته‌شده را بازنویسی نمی‌کند. اگر منطقهٔ دستگاه عوض شود، روز جاری باز تا تأیید کاربر همان تاریخ منطقی قبلی می‌ماند (`logicalDayLock.ts`). ثبت روز گذشتهٔ داخل چرخهٔ بایگانی‌نشده باز است؛ پنجرهٔ ۴۸ ساعته بسته نمی‌شود. روز ثبت‌نشده «نشد» نمی‌شود و روز ناقص «کامل» نمی‌شود.
3. **حقیقت L1 روز خانه:** `completed` فقط وقتی هر پنج پایه تیک خورده باشد؛ `missed` فقط وقتی ردیف واقعی هست و روز گذشته کمتر از پنج پایه است؛ `unlogged` فقط وقتی ردیف واقعی نیست. امروزِ در جریان `open` است. این سه حقیقت از وجود ردیف و قاعدهٔ تکمیل زنده مشتق می‌شوند و در اسکیما enum سه‌مقداری بسته نیستند. `NOT_SCHEDULED` فقط برای عادت هدف با `daysOfWeek` است (`kind === 'off'`)، نه برای پنج پایهٔ خانه.
4. **امروزِ در جریان هرگز شکست نیست (**`ADR-023 §1`**):** روز جاری تا پیش از عبور از کات‌آف، در هیچ شمارشی (نه خانه و نه اهداف) «ناقص» یا «ثبت‌نشده» شمرده نمی‌شود.
5. **جدایی کامل امتیاز خانه از اهداف (**`ADR-008`**):** هیچ تیک یا پیوندی در بخش اهداف بر امتیاز روزانه ($0..10$) یا زنجیرهٔ خالص خانه اثر نمی‌گذارد.
6. **ایزوله‌سازی مطلق دادهٔ نمونه (**`ADR-023 §3`**):** چرخهٔ نمونه فقط‌خواندنی است، هیچ کارت سررسیدی ندارد و هرگز زنجیره یا رکوردی به چرخهٔ واقعی منتقل نمی‌کند.

## ۲. وضعیت فعلی (Current State)

### ۲.۱. فرمول امتیاز روزانه و وضعیت روز (خانه)

هر روز نبرد از ۵ پایهٔ بنیادین (`wakeUp`، `workout`، `study`، `journal`، `hardTask`) و ۱ ماموریت ویژهٔ اختیاری (`specialMission`) تشکیل شده است:

$$H = \sum_{i=1}^{5} \mathbb{I}(\text{habit}_i = \text{true}) \in \{0, 1, 2, 3, 4, 5\}$$$$\text{isStandard} \iff (H = 5)$$$$\text{Score} = \min\Big(10,\; H + 3 \cdot \mathbb{I}(\text{isStandard}) + 2 \cdot \mathbb{I}(\text{specialMission})\Big)$$

- **۰ تا ۴ پایه بدون ماموریت:** امتیاز $0..4$ (ناقص)
- **۰ تا ۴ پایه با ماموریت:** امتیاز $2..6$ (ناقص — ماموریت به‌تنهایی روز را استاندارد نمی‌کند)
- **۵ پایه بدون ماموریت:** امتیاز $8$ (**روز استاندارد**)
- **۵ پایه با ماموریت:** امتیاز $10$ (**کمال تعهد**)

```mermaid
stateDiagram-v2
    [*] --> Future: date > logicalToday
    Future --> InProgress: date == logicalToday
    InProgress --> Standard: H == 5 (Score 8)
    Standard --> Mastery: specialMission == true (Score 10)
    InProgress --> Unlogged: cutoff passed & no row
    InProgress --> Incomplete: cutoff passed & row exists & H < 5
    Incomplete --> Reviewed: any autopsy field filled
    Unlogged --> Incomplete: late tick (H < 5)
    Unlogged --> Standard: late tick (H == 5)
    Incomplete --> Standard: late tick (H == 5)

```

### ۲.۲. نرخ پایبندی چرخه، زنجیرهٔ خالص و زنجیرهٔ ارثی

- **نرخ پایبندی چرخه (**`cycleAdherenceRate`**):** شاخص اصلی فرمان. صورت = `standardDaysCount`؛ مخرج = `eligibleDaysCount` (همان `evaluatedDays`: روزهای بستهٔ واجد شرایط، شامل ثبت‌نشده). ثبت‌نشده نشد شمرده نمی‌شود و جدا می‌ماند. اگر مخرج صفر باشد نرخ `null` است. یک لغزش شمار روز استاندارد را صفر نمی‌کند.
- **سیگنال بازگشت (**`returnAfterMissDays`**):** فاصلهٔ آخرین روز `missed` یا `unlogged` تا روز استاندارد بعدی؛ اگر بازگشتی نبوده `null`.
- **زنجیرهٔ این چرخه (**`pureStreak`**):** پیمایش صعودی روزهای چرخه تا `logicalToday`. هر روز استاندارد $+1$ اضافه می‌کند؛ امروزِ در جریان (بدون کالبدشکافی) زنجیره را حفظ می‌کند؛ هر روز گذشتهٔ غیراستاندارد (ناقص، مرورشده یا شکاف تقویمی) زنجیره را به $0$ برمی‌گرداند. نمایش زنجیره فرعی است؛ محاسبه بدون فریز می‌ماند.
- **زنجیرهٔ کل (**`globalLiveStreak`**):** $\text{inheritedStreak} + \text{pureStreak}$.
- **قانون انتقال زنجیره به چرخهٔ بعد (**`resolveInheritedStreakForStart`**):** مبدأ، آخرین چرخهٔ **واقعی** است که پیش از `startDate` تمام شده است. زنجیره فقط وقتی منتقل می‌شود که چرخهٔ جدید **دقیقاً فردای پایان چرخهٔ مبدأ** شروع شود (`addDays(source.endDate, 1) === startDate`) و `pureStreak > 0` باشد.

### ۲.۳. چرخهٔ عمر چرخه، پایان زودهنگام و انتخاب پیش‌فرض

طول چرخه (`lengthDays`) برابر $30$ یا $90$ روز است و `endDate = startDate + (lengthDays - 1)`. وضعیت چرخه ذخیره نمی‌شود و به این ترتیب محاسبه می‌شود: `overlap_error` ← `archived` ← `upcoming` ← `ready_for_court` (وقتی `logicalToday > endDate` یا `endedEarlyAt` پر است و `reportRead === false`) ← `active`.

```mermaid
stateDiagram-v2
    [*] --> upcoming: startDate > today
    [*] --> active: startDate <= today
    upcoming --> active: startDate reached
    active --> ready_for_review: today > endDate OR early end confirmed
    ready_for_review --> archived: cycle_end review saved
    archived --> active: unarchive (no overlap & range open)
    archived --> ready_for_review: unarchive (no overlap & range past)

```

- **پایان زودهنگام (**`applyEarlyEnd`**):** `plannedEndDate` مقدار قبلی `endDate` را نگه می‌دارد، `endDate` برابر `logicalToday` می‌شود و `endedEarlyAt` ثبت می‌گردد. بایگانی فقط با ثبت مرور پایان چرخه انجام می‌شود.
- **خروج از بایگانی (**`resolveUnarchive`**):** اگر بازهٔ بازیابی‌شده با چرخهٔ فعال دیگری تداخل نکند، `plannedEndDate` برمی‌گردد. سرور همین قاعده را مستقل چک می‌کند (`400 CYCLE_OVERLAP`، [`api.md`](./api.md) §۴).
- **انتخاب چرخهٔ پیش‌فرض (**`pickDefaultCycleId`**):** اولویت ۱: چرخهٔ واقعی زندهٔ پوشش‌دهندهٔ امروز ← ۲: جدیدترین چرخهٔ تمام‌شدهٔ منتظر مرور ← ۳: نزدیک‌ترین چرخهٔ آینده ← ۴: جدیدترین چرخهٔ واقعی بایگانی‌شده ← ۵: نمونه.

### ۲.۴. قوانین اهداف، پیوندها و پیشرفت (`goalsEngine.ts`)

- **جایگذاری هدف (**`validateGoalPlacement`**):** بازه حداکثر ۹۰ روز ($\text{endDate} - \text{startDate} \le 89$)، عمق درخت حداکثر ۲ سطح (ریشه + فرزند)، بازهٔ فرزند کاملاً داخل بازهٔ والد، بدون خود-والدی و بدون حلقه.
- **پیوند چند-به-چند (**`GoalHabitLink`**) و پایهٔ خانه (**`GoalPillarLink`**):**
  - پیوند هم‌زمان با ساخت هدف از `goal.startDate` می‌شمارد؛ پیوندی که بعداً اضافه شود از `max(today, goal.startDate)` می‌شمارد تا روزهای قبل «ثبت‌نشده» نشوند.
  - جدا کردن عادت (`unlink`) رکورد را پاک نمی‌کند؛ `unlinkedAt` و `unlinkedOn` ثبت می‌شود. پیوند دوباره در همان روز (Undo) همان دوره را ادامه می‌دهد؛ در روز بعد دورهٔ قبلی به `pastPeriods` می‌رود و دورهٔ جدید شروع می‌شود.
- **انتخاب از بانک عادت = کپی:** هنگام انتخاب، متن عادت در `GoalHabit` کپی و `bankItemId` و `bankVersion` ذخیره می‌شود؛ ویرایش بعدی بانک دادهٔ کاربر را عوض نمی‌کند.
- **قاعدهٔ سررسید عادت (**`dueGoalsForHabitOn`**):** عادت در روز $D$ سررسید است اگر بایگانی نباشد، روز هفتهٔ $D$ در `daysOfWeek` باشد، و حداقل یک پیوند فعال به هدف `active` داشته باشد که $D$ در بازهٔ هدف و دورهٔ پیوند بیفتد.
- **پیشرفت هدف (**`goalProgress` **—** `ADR-030 §4`**):** بدون سنجهٔ دستی نتیجه؛ شامل روز چندم از بازه (`dayIndex / totalDays`) و درصد اجرای صادق:

$$\text{executionPercent} = \begin{cases} \text{null} & \text{if } \text{expected} = 0 \\ \text{round}\left(\frac{\min(\text{done}, \text{expected}) \times 100}{\text{expected}}\right) & \text{if } \text{expected} > 0 \end{cases}$$

### ۲.۵. قوانین مرورها (`reviewEngine.ts` و `goalsEngine.ts`)

- **مرور هفتگی:** پنجره‌های غلتان ۷ روزه از شروع چرخه (`[start + 7k, start + 7k + 6]`). فقط **آخرین** پنجرهٔ تمام‌شده (`logicalToday > periodEnd`) که مرور کامل ندارد سررسید می‌شود (بدون انباشت هفته‌های قدیمی). مهلت «بعداً» = ۲۴ ساعت.
- **مرور پایان هدف (**`goalReviewDue`**):** هدف `active` با `endDate < today` و بدون مرور `goal_end` (جز `later`).

### ۲.۶. روزهای ارزیابی‌شده

`evaluatedDays` در `computeCycleMetrics` برای نرخ‌های نمای کلی می‌ماند. برای چرخهٔ فعال $\text{evaluated} = \text{elapsedDays} - 1 + \mathbb{I}(\text{امروز کامل})$؛ امروز وقتی کامل است که استاندارد باشد یا کالبدشکافی داشته باشد. شاخص قفسه‌شدهٔ انضباط و مخرج شبح دیگر محاسبه نمی‌شود ([`../plans/shelved-ideas.md`](../plans/shelved-ideas.md)).

### ۲.۷. تحلیل محلی کالبدشکافی (`getDeterministicAutopsy`)

`AutopsyModal` اختیاری و غیرمسدود است: علت یک‌لمسی، یادداشت، اقدام فردا، و پیشنهاد قاعده‌محور محلی. زمان افت از فرم اصلی برداشته شد. `getDeterministicAutopsy` برای روز ناقص بدون سرور این قواعد را اجرا می‌کند (ترتیب مهم است):

1. دلیل «دلایل شخصی» ← پاسخ ثابت «بازگشت به ریتم» و پایان.
2. زمان افت («اول روز» / «وسط روز» / «آخر روز») تله، تحلیل، قانون مقابله و اقدام فردا را تعیین می‌کند.
3. دلیل («نیمه‌کاره رها کردم» / «بی‌برنامه بودم» / «وقتم رو به خوبی مدیریت نکردم») تله، تحلیل و قانون مقابلهٔ مرحلهٔ ۲ را بازنویسی می‌کند؛ اقدام فردا از مرحلهٔ ۲ می‌ماند.
4. نام پایه‌های انجام‌نشده و (در صورت وجود یادداشت) یک جملهٔ ثابت به تحلیل اضافه می‌شود؛ متن یادداشت کاربر در خروجی تکرار نمی‌شود.

## ۳. نقشه کد (Code Map)

| موتور / قانون                                | مسیر کد                             |
| -------------------------------------------- | ----------------------------------- |
| امتیاز روز، حقیقت L1، نرخ پایبندی و متریک‌های چرخه | `shared/engine/bushidoCalculations.ts` |
| پایان چرخه، پایان زودهنگام و خروج از بایگانی | `shared/engine/cycleEnd.ts`            |
| انتخاب چرخهٔ پیش‌فرض                         | `shared/engine/cycleSelection.ts`      |
| قوانین اهداف، پیوندها، شمارش و پیشرفت        | `shared/engine/goalsEngine.ts`         |
| پنجره‌های مرور هفتگی                         | `shared/engine/reviewEngine.ts`        |
| ورود اول و دروازهٔ حساب                      | `shared/engine/firstRun.ts`            |
| تشخیص و پاک‌سازی دادهٔ نمونه                 | `shared/engine/sampleData.ts`          |
| مربی قاعده‌محور محلی                         | `shared/engine/deterministicSensei.ts` |
| روز منطقی IANA و قفل سفر                     | `shared/utils/dateUtils.ts` · `src/shared/utils/logicalDayLock.ts` |
| بازگشت آرام پس از غیبت                       | `shared/engine/returnAbsence.ts` |

## ۴. موارد باز و فرض‌ها (Open Questions & Assumptions)

- ~~روز صفر در `disciplineScore`~~ — **حذف‌شده در موج ۱.۵:** فیلدهای `disciplineScore` / `disciplinePercentage` / `disciplineLevel` و فرمول مخرج شبح از موتور برداشته شدند. `evaluatedDays` برای نرخ نمای کلی ماند.
- ~~تشخیص چرخهٔ نمونه با عنوان~~ — **حل‌شده در فاز ۲A:** نمونه فقط با شناسهٔ رزروشده شناخته می‌شود: `cycle-1` (کلاینت) یا `sample-cycle-<userId>` (seed حافظهٔ سرور). عنوان متن کاربر است و هیچ تصمیمی نمی‌گیرد؛ سرور ساخت چرخه با شناسهٔ رزروشده را با `400` رد می‌کند. ستون بولی لازم نشد، چون شناسهٔ رزروشده همان‌قدر ساختاری است و مهاجرت نمی‌خواهد.
- ~~نقض وابستگی در `cycleEnd.ts`~~ — **حل‌شده ۲۰۲۶-۱۲-۱۵:** منطق روزهای ناقص به `shared/engine/incompleteAutopsy.ts` رفت؛ `engine/` دیگر از `features/` ایمپورت نمی‌کند (تست ایستا در `tests/server/stabilization-server-kpis.test.ts`).
- ~~پل موقت `incompleteAutopsyUtils.ts`~~ — **حذف‌شده ۲۰۲۶-۱۲-۱۶:** `App.tsx` و `BattlefieldView.tsx` مستقیم از `shared/engine/incompleteAutopsy` ایمپورت می‌کنند؛ فایل پل حذف شد.