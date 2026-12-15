# تعریف محصول بوشیدو (S0 — بخش‌های A تا H؛ بازبه‌روزرسانی پس از S5)

> برای سامان (بدون پیش‌زمینهٔ برنامه‌نویسی) و عامل‌های بعدی: نقشهٔ کامل و خوانا.  
> زبان: فارسی روان؛ شناسه‌ها/مسیرها انگلیسی.  
> برچسب‌ها: `[verified in code]` · `[claimed in docs only]` · `[decided: D#]` · `[proposal]` · `[undecided]`  
> **S5 (۲۰ آذر ۱۴۰۵):** Goals/بانک/مرور/KPI روی کد هستند؛ قفل تیک و «Goal Tree deferred» دیگر ادعا نیست. تصمیم‌های قطعی سامان در store `docs/product-decisions.md` (منبع زنده) و اسنپ‌شات ریپو [`../decisions/product-decisions.store-snapshot-2026-12-10.md`](../decisions/product-decisions.store-snapshot-2026-12-10.md).

فرمت کارت: **نام** | هدف | وضعیت فعلی | تعارض‌ها | تصمیم | سنجش

---

## A. هسته (Core)

### وعدهٔ محصول (۳–۵ خط)

بوشیدو سیستم‌عامل انضباط شخصی است: معنا را به تعهد روزانه وصل می‌کند، استاندارد ثابت می‌گذارد، اجرا را صادق ثبت می‌کند، و بعد از لغزش مسیر بازگشت می‌دهد — نه با بازی‌وارسازی یا تعمیر مصنوعی زنجیره. تمایز باید از **حلقهٔ بستهٔ انضباط** بیاید (روز / هفته / دورهٔ هدف / چرخه) به‌علاوهٔ دادهٔ صادق برای یادگیری سریع و چرخش ارزان. `[decided: §0]` · هم‌راستا با `[claimed in docs only]` در `docs/overview.md` (هویت)، با این اصلاح که «قفل بدهی» دیگر تمایز کد نیست.

### غیرقابل‌مذاکره (§0 + docs)

| اصل | محدودیت روی بخش‌های بعدی | وضعیت |
|---|---|---|
| حقیقت صادق: «بدون ثبت» را شکست نخوان؛ معنای پنهان نگذار؛ استریک را مصنوعی تعمیر نکن | C–E (unlogged، معنا، استریک) | `[decided: §0]` |
| اصطکاک روزانه کم: تیک عادت هدف = یک ضربه؛ بدون مودال روی تیک | E–F | `[decided: §0]` |
| برگشت‌پذیر و pivot-ready: مایگریشن افزودنی، فلگ، رویداد فقط برای تصمیم | D, H, I | `[decided: §0]` |
| اندازه‌گیری تصمیم‌محور | H | `[decided: §0]` |
| Derive قبل از log | H | `[decided: §0]` |
| بدون عدد قرضی بدون برچسب | Register + H | `[decided: §0]` |
| Offline-first روی هر write جدید | E, I | `[decided: §0]` · ADR-005 |
| امتیاز خانه عوض نشود (۵+۲+۳=۱۰) | D | `[decided: §0]` |
| بدون فریز روز، اقتصاد جون، لیدربورد عمومی، امتیاز برای Goals، تب ۴ ادمین، ارتقای Prisma | کل مراحل | `[decided]` + ADR-003 (فریز) |
| برند: تعهد، گزارش صادق، سختی واقعی نه نمایشی، استاندارد ثابت | G (مربی) | `[decided: §0]` |

---

## B. واژگان (Vocabulary)

| مفهوم | واژه‌های پراکنده | پیشنهاد نام معیار فارسی `[proposal]` | کجا دیده می‌شود | وضعیت |
|---|---|---|---|---|
| Cycle | چرخه، دوره، فصل ۹۰روزه، campaign | **چرخه** | UI CreateCycle/Dashboard؛ مدل `Cycle` | `[undecided]` نام رسمی واحد |
| Standard day | روز استاندارد، ۸/۱۰، ۵/۵ | **روز استاندارد** | موتور، هیرو امتیاز، کپی | نزدیک؛ docs گاهی ۸/۱۰ تنها |
| Mastery day | کمال تعهد، ۱۰/۱۰، Mastery | **کمال تعهد** | موتور، AGENTS amber | `[proposal]` |
| Foundation habits | پایه‌ها، ارکان، فونداسیون ۵گانه | **پایه‌های پنج‌گانه** | `FOUNDATION_HABITS` | `[proposal]` |
| Personal 5th | عادت پنجم، کار سخت، hardTask | **عادت پنجم** | UI درست؛ docs قدیمی «کار سخت» | `[verified in code]` عنوان UI |
| Special mission | ماموریت ویژه، specialMission | **ماموریت ویژه** | Battlefield | هم‌راستا |
| Meaning / theme | معنا، هدف چرخه، `targetTheme` | **معنا یا چرایی چرخه** (Home)؛ «هدف» فقط Goals | CreateCycle؛ فیلد DB هنوز targetTheme | `[decided: Saman ت#۳]` |
| Pure streak | زنجیره خالص، Pure Streak، Flame | **زنجیرهٔ خالص** | Navbar، موتور | `[proposal]` |
| Verdict / court | دیوان، دادگاه بوشیدو، حکم، Court | **مرور پایان چرخه** | `CycleEndReview`؛ واژه‌های دادگاه از UI حذف شد (M3) | `[decided: ADR-025]` |
| Autopsy | کالبدشکافی، مرور روز سوخته | **کالبدشکافی** | AutopsyModal | هم‌راستا |
| Return path / NextMove | حرکت بعدی، return-path | **حرکت بعدی** | `features/return-path` | `[proposal]` |
| Goal | هدف (جدید)؛ قبلاً با معنای چرخه قاطی | **هدف** (Goals) در برابر **معنای چرخه** | هنوز UI ندارد | `[decided: §2.2]` تفکیک |
| Umbrella / parent goal | هدف ریشه، umbrella | **هدف ریشه** | — | `[proposal]` |
| Review | مرور، Review Point | **مرور** (هفتگی / پایان‌هدف / پایان‌چرخه) | هنوز نیست | `[decided: §2.5]` |
| Habit bank | بانک عادت‌ها | **بانک عادت‌ها** | — | `[decided: §2.3]` |
| Dimension | بُعد، tag | **بُعد** (فقط برچسب) | — | `[decided: D5]` نام‌های پیش‌نویس |
| Coach / Sensei | مربی، Sensei، coachVerdict | **مربی** | `deterministicSensei`, CoachBanner | `[undecided]` Sensei در برند بماند؟ |
| Incomplete | روز ناقص، incomplete (legacy key) | **روز ناقص** (بدون بدهی user-facing) | موتور، هیتمپ، داشبورد | `[decided: D9]` S2b shipped |
| Unlogged | ثبت‌نشده، غیبت تقویمی، isVirtual | **ثبت‌نشده** | هیتمپ tooltip؛ موتور هنوز جدا نیست | `[decided: §5.2]` |
| تنظیم خواب vs سحرخیزی | wakeUp، Early Rise | **تنظیم خواب** | `FOUNDATION_HABITS` درست؛ Sensei/seed کهنه | `[verified in code]` + جاروی S2 |

D10: تغییر انبوه نام user-facing خارج از جاروی کهنه ممنوع؛ پیشنهادها فقط `[proposal]` / `[undecided]`. `[decided: D10]`

---

## C. موجودیت‌ها و روابط

### وضعیت فعلی `[verified in code]`

```mermaid
flowchart TB
  User --> Cycle
  User --> DailyLog
  Cycle --> DailyLog
  User --> Subscription
  User --> BootcampProgress
  User --> OtpCode
```

| رابطه | کاردینالیتی | چرخهٔ عمر / وضعیت |
|---|---|---|
| User → Cycle | 1:N | isArchived؛ overlap ممنوع برای فعال‌ها |
| Cycle → DailyLog | 1:N | boolean ticks؛ failure* اختیاری؛ revision |
| User → DailyLog | 1:N | unique per date |
| User → Subscription / BootcampProgress | 1:N | Offer |

### ساختار هدف پس از S1–S3 `[decided: §4]`

```mermaid
flowchart TB
  User --> Cycle
  Cycle --> DailyLog
  User --> Goal
  Goal -->|parentId اختیاری| Goal
  Goal --> GoalHabit
  GoalHabit --> GoalCheckin
  User --> Review
  User --> ProductEvent
  subgraph Home["خانه (Home)"]
    Cycle
    DailyLog
  end
  subgraph GoalsTree["اهداف"]
    Goal
    GoalHabit
    GoalCheckin
  end
```

| موجودیت | وضعیت‌ها | یادداشت |
|---|---|---|
| Goal | active \| completed \| stopped \| archived | بدون hard-delete API `[decided: D7]` |
| GoalCheckin.state | done \| missed | نبود ردیف = unlogged |
| Review.scope | weekly \| goal_end \| cycle_end | decision: continue/adjust/later/complete/stop/reset |
| ProductEvent | — | props بدون متن آزاد |
| Cycle افزوده | lengthDays؛ meaningSource؛ customHabitBankId? | S2 |
| User افزوده | analyticsOptOut | S1 |

---

## D. قواعد و موتورها (یک کارت برای هر کدام)

### امتیاز روزانه (۵+۲+۳=۱۰)
| | |
|---|---|
| هدف | استاندارد ثابت بدون مذاکره در لحظه |
| فعلی | `habitsCount + mission(2) + bonus(3 if 5 habits)`; سقف ۱۰ — `bushidoCalculations.computeDailyProperties` |
| تعارض | `BUSINESS_LOGIC…` هنوز عنوان «سحرخیزی» |
| تصمیم | **keep** امتیاز خانه `[decided: §0]` |
| سنجش | `tests/engine/engine.test.ts` |

### استریک خالص
| | |
|---|---|
| هدف | پیوستگی صادق؛ بدون تعمیر مصنوعی |
| فعلی | شکستن با روز غیر استاندارد (از جمله virtual/غیبت) `[verified in code]` |
| تعارض | — |
| تصمیم | **keep**؛ unlogged هم می‌شکند (صادق) `[decided: §5.2]` |
| سنجش | engine tests |

### روز استاندارد / کمال
| | |
|---|---|
| هدف | ۸/۱۰ = ۵ پایه؛ ۱۰/۱۰ = +ماموریت |
| فعلی | isStandard = H==5؛ mastery با specialMission |
| تصمیم | **keep** `[decided]` |
| سنجش | engine + UI badge |

### مرز روز منطقی (night owl)
| | |
|---|---|
| هدف | شب‌زنده‌دار قبل از cutoff هنوز «دیروز» ببیند |
| فعلی | `getLogicalTodayDate(cutoffHour=4)`؛ `User.nightOwlCutoffHour`؛ Settings |
| وابسته امروز | امتیاز «امروز»، بدهی گذشته، هیتمپ، مرور ازدست‌رفته، فیلتر تاریخ Battlefield |
| اگر حذف شود | همهٔ مقایسه‌های date با تقویم محلی نیمه‌شب؛ شب‌زنده‌دار جریمه می‌شود |
| تصمیم | **keep**؛ پیش‌فرض ۴ = working default `[decided: D8]`؛ بدون onboarding |
| سنجش | `logical-today-cutoff.test.ts`؛ بعداً `ticks_by_hour_bucket` |

### ثبت‌نشده در برابر ناقص
| | |
|---|---|
| هدف | غیاب ثبت ≠ شکست اعلام‌شده |
| فعلی | بدون ردیف → virtual → مسیر burned/بدهی؛ UI «ثبت نشده (غیبت تقویمی)» |
| تعارض | پرامپت: unlogged جدا؛ نه failure/debt |
| تصمیم | **change** در S2 `[decided: §5.2]` |
| سنجش | قرارداد debt-autopsy + phase1 پس از به‌روزرسانی عمدی |

### بدهی و حذف آن (D9) — S2b shipped (گزینه B)
| | |
|---|---|
| هدف قدیم | پاسخگویی پس از لغزش با شمارندهٔ بدهی |
| فعلی | بدون state/شمارندهٔ بدهی؛ روز ناقص؛ کالبدشکافی اختیاری؛ بنفش برای مرور‌شده؛ **بدون قفل تیک**؛ کلیدهای legacy `burned_*` در موتور |
| تصمیم | گزینهٔ B اعمال شد؛ A/C در ADR برای برگشت `[decided: D9]` |
| سنجش | هیچ «بدهی» user-visible نماند (جز docs/archive)؛ revert = `git revert` PR S2b |

### شرایط دیوان / حکم
| | |
|---|---|
| فعلی | `remainingDays===0` فقط (بدون gate بدهی / حداقل‌لاگ) `[decided: D9]` |
| گزارش | completed / incomplete / unlogged صادق برای ۳۰ و ۹۰ |
| تصمیم | **change** S2b `[decided: D9]` |
| سنجش | engine ۳۰ و ۹۰ |

### تداخل چرخه
| | |
|---|---|
| فعلی | overlap → `overlap_error`؛ ساخت با پیام تداخل |
| تصمیم | **keep** `[verified in code]` |
| سنجش | `cycle-overlap-archived.test.ts` |

### طول چرخه
| | |
|---|---|
| فعلی | همیشه ۹۰ (۸۹+start) |
| تصمیم | **change** انتخاب ۳۰\|۹۰؛ پیش‌فرض ۹۰؛ قدیمی‌ها ۹۰ `[decided: §2.1]` |
| سنجش | S2 engine ۳۰/۹۰ |

### کالبدشکافی
| | |
|---|---|
| هدف | بستن پروندهٔ روز ناقص بدون اجبار دلیل |
| فعلی | AutopsyModal؛ هر فیلد/بستن کافی؛ ۴ دلیل آماده؛ رنگ debt نه amber/emerald |
| تصمیم | پس از D9: دعوت اختیاری بدون شمارندهٔ فشار `[decided: D9]`؛ دلیل اختیاری **keep** ADR-006 |
| سنجش | incomplete-autopsy-contract |

### مسیر بازگشت (Next Move)
| | |
|---|---|
| هدف | یک اقدام کوتاه پس از لغزش |
| فعلی | `NextMoveCard`؛ accept/dismiss/custom؛ غیر هسته |
| تصمیم | **keep**؛ رویدادهای return_* در S1 |
| سنجش | next-move tests؛ رویدادها |

### مرور هفتگی
| | |
|---|---|
| هدف | تصمیم آگاهانه خارج از لحظهٔ ضعف روزانه |
| فعلی | وجود ندارد |
| تصمیم | **add** کارت غیرمسدود؛ continue/adjust/later؛ snooze ۲۴س `[decided: §5.3]` · `[decided: D6]` |
| سنجش | `review_decided_vs_shown` |

### مرور پایان هدف
| | |
|---|---|
| فعلی | نیست |
| تصمیم | **add** S4 `[decided: §5.4]` |
| سنجش | badge + کارت + تصمیم‌ها |

### قواعد جای‌گذاری هدف
| | |
|---|---|
| تصمیم | validateGoalPlacement؛ عمق≤۲؛ فرزند داخل والد؛ بدون cycle والد `[decided: §5.5]` |
| سنجش | `goalsEngine` tests S3 |

### سقف‌ها (limits)
| | |
|---|---|
| تصمیم | `src/config/limits.ts`؛ null=نامحدود `[decided]` |
| سنجش | تست enforcement اگر set |

### بانک — کپی هنگام انتخاب
| | |
|---|---|
| تصمیم | ذخیره bankItemId+version؛ ویرایش بانک بعدی دادهٔ کاربر را عوض نکند `[decided: §2.3]` |
| سنجش | S3 unit |

### opt-out تحلیلات
| | |
|---|---|
| تصمیم | پیش‌فرض رویداد ON؛ Settings toggle `[decided: D1]` |
| سنجش | security tests: opt-out و guest بدون event |

---

## E. جریان‌ها

### آنبوردینگ و اولین ارزش
ورود → تور/عهد → CreateCycle (عنوان، معنا، عادت پنجم) → Battlefield → اولین تیک.  
لبه: مهمان؛ چرخه بدون نام عادت پنجم → CustomHabitPrompt قابل رد.  
S2: معنا اجباری ≥۳ کاراکتر غیر فاصله؛ بدون پیش‌فرض پنهان. `[decided]`

### چک‌این روزانه (خانه + اهداف)
Battlefield: خانه اول؛ زیر آن «اهداف امروز» (S4). تیک خانه و هدف = یک ضربه؛ صدا فقط روی done.  
لبه: آینده غیرتعاملی؛ گذشته قابل ویرایش `[decided: D2]`.

### ویرایش روز گذشته
ناوبری تاریخ بی‌صدا؛ تیک self-attested؛ رویداد `daysFromToday`. `[decided: D2]`

### روز ازدست‌رفته / ثبت‌نشده و بازگشت
امروز: MissedDayReviewCard (incomplete + unlogged). NextMove اختیاری. S2b: بدون شمارندهٔ بدهی.

### مرور هفتگی
ورود: ۷ روز داده از شروع چرخه یا آخرین مرور. خروج: continue / adjust / later. لبه: یک مرور در هر پنجره؛ note≤۲۸۰. `[decided: §5.3]`

### پایان چرخه و چرخهٔ بعد
دیوان وقتی `remainingDays===0`. چرخهٔ بعد معنا را دوباره می‌پرسد؛ «همین را ادامه می‌دهم». `[decided]`

### ساخت / پایان / ادامهٔ هدف
S4: دو مرحله ساخت؛ پایان با complete/continue/adjust/stop؛ continue دورهٔ جدید با پرسش دوبارهٔ معنا/عنوان.

### نوشتن آفلاین و تعارض
write-ahead → صف → replay؛ revision + lastClientOperationId. Goals باید همان الگو (S3). لبه: حذف هدف، فرزندان pending را هرس کند.

### حذف حساب
cascade موجود + جداول جدید در inventory retention (S1 flag برای انسان روی docs حقوقی). `[decided: D1]`

---

## F. صفحه‌ها و ناوبری

| مسیر / شل | مفهوم/جریان | داده R/W | فلگ | یادداشت |
|---|---|---|---|---|
| `/` · `/battlefield` | اجرای روزانه خانه (+ اهداف امروز S4) | Cycle, DailyLog, (+ Goal*) | — / `goals` برای بلوک اهداف | هسته |
| `/dashboard` · `/cycle` | مرور چرخه، هیتمپ، آنالیتیکس شخصی | metrics مشتق | — | |
| `/bootcamp` | Offer راهنما | BootcampProgress | entitlement | Product≠Offer |
| `/more` · `/profile` · `/settings` | تنظیمات، cutoff، VIP، (S1 opt-out؛ S4 ورودی Goals) | User | — | |
| `/archives` (+ aliases court/database) | تاریخچه، حکم، چرخه جدید | Cycle, logs, verdict | — | |
| `/admin` | analytics/users/subscriptions | همه | admin | بدون تب ۴ |
| `/goals` (جدید S4) | درخت هدف، ساخت، جزئیات | Goal* | `goals` | `[decided: D4]` |
| مودال‌ها: Auth, CreateCycle, Autopsy, Payment, Rules, … | جریان‌های جانبی | مربوطه | — | Dialog + scroll lock |

صفحهٔ بدون جریان محصول: ندارد در shell اصلی؛ Coach روی Battlefield بخشی از Confront است نه صفحهٔ جدا.

---

## G. مربی و لحن

| | |
|---|---|
| چیست | توابع قطعی در `src/engine/deterministicSensei.ts`: کالبدشکافی، پاسخ سؤال، حکم دیوان؛ پیام‌های وضعیت در `computeDailyProperties` / `computeCycleMetrics.coachMessage`؛ UI `BattlefieldCoachBanner` |
| ورودی | عادات ازدست‌رفته، سؤال کاربر، درصد انضباط، روز ناقص، … |
| خروجی | رشته‌های فارسی ثابت (قالب‌دار) |
| نقش | بازتاب استاندارد محصول، نه چت AI زنده |
| نباید | احساس گناه اضافی، آمار جعلی، نصیحت خارج از استاندارد محصول، معنای پنهان |
| کپی | `docs/copy-guidelines.md`؛ AGENTS رنگ معنایی |
| ارزیابی `[proposal]` | پیام «N پایه مانده» مفید؛ پیام‌های بدهی در S2b حذف شدند. ارزش مربی متوسط. |
| تصمیم رفتار | audit + naming + حذف واژگان بدهی انجام شد `[decided: D11]` |

---

## H. اندازه‌گیری

### رویدادهای حداقلی (پیاده‌سازی S1+) `[decided: §7.1]`

| رویداد | تصمیم متبوع |
|---|---|
| `app_opened` {daysSinceLastBucket} | آیا بازگشت فعال‌سازی نیاز به اهرم دارد؟ |
| `review_shown` {scope} | آیا مرور دیده می‌شود؟ |
| `unlogged_prompt_shown` / `unlogged_resolved` | آیا جریان بازیابی ثبت‌نشده لازم است؟ |
| `return_next_move_shown\|accepted\|dismissed\|custom` | آیا NextMove لیفت دارد؟ |
| `goal_create_started` / `goal_create_abandoned` {step} | اصطکاک ساخت هدف کجاست؟ |
| `bank_opened` {context} | بانک استفاده می‌شود؟ |

بقیه از جداول مشتق می‌شود.

### KPIهای مشتق (S5 روی کد) `[verified in code]`

محاسبه: `server/db/analyticsKpis.ts` · نمایش: تب analytics · جدول tripwire کامل: [`../current/analytics-kpi.md`](../current/analytics-kpi.md).

| متریک | تصمیم متبوع | tripwire |
|---|---|---|
| time_to_first_tick | فعال‌سازی واقعی چیست؟ | مقایسه (بدون آستانهٔ مطلق) |
| ticks_in_first_7_days | همان | مقایسه |
| return_48h_after_miss | بازیابی پس از لغزش | ≥۲۵٪ `[working default — unverified, hypothesis]` + اقدام تعریف‌شده |
| review_decided_vs_shown | مرور را ساده کنیم یا نگه داریم؟ | اگر عمدتاً dismiss → ساده‌سازی |
| goals_per_active_user / habits_per_goal / bank_vs_custom_ratio / goal_with_parent_rate | Goals/بانک/سلسله‌مراتب ارزش دارند؟ | مقایسه flag on/off |
| unlogged_resolution_mix | جریان unlogged | اکتشافی |
| goal_habit_vs_home_habit_tick_counts | اهداف با خانه رقابت می‌کنند؟ | مقایسه سهم |
| dimension_distribution | کدام ابعاد؟ | اکتشافی |
| ticks_by_hour_bucket | آیا پیش‌فرض cutoff=۴ درست است؟ | اکتشافی Asia/Tehran |

بازبینی tripwire: اولین کوهورت ۳۰روزه یا ۱۰۰ کاربر فعال (دیرتر). `[decided: Saman #8]`

---

## ده سؤال باز برتر (پس از تصمیم‌های قطعی ۱۴۰۵/۰۹/۱۹)

موارد ۱–۱۰ قبلی با پاسخ سامان در store `product-decisions.md` بخش ت **بسته** شدند. بازهای باقی‌مانده با بیشترین اثر:

1. نام و نقش نهایی مربی در جلسهٔ تعریف محصول چیست؟ `[undecided]` (فعلاً بماند؛ بدون آمار جعلی)
2. نام‌های دقیق user-facing «معنا/چرایی چرخه» در برابر «هدف» چیست؟ `[undecided]` (جدا ماندن واژگان قطعی است؛ برچسب دقیق نه)
3. ورود Goals: **تب چهارم** ناوبری (تصمیم سامان خ.۲ / D2) — `[decided]`؛ میانبر «بیشتر» و بلوک میدان باقی است.
4. آستانه‌های tripwire پس از خط پایهٔ اولین کوهورت چه عددی می‌شوند؟ `[undecided]`
5. آیا reminder/push اصلاً ساخته شود و با چه حداقل نسخه‌ای؟ `[undecided]` — طرح امکان‌سنجی: [`../plans/notifications.md`](../plans/notifications.md) (S6؛ اجرا نشده)
6. آیا `nightOwlCutoffHour=4` پس از `ticks_by_hour_bucket` عوض شود؟ `[undecided]`
7. آیا محدودیت null اهداف برای همیشه بماند؟ `[decided: Saman #5]` فعلاً null — بازبینی فقط با شواهد
8. آیا تراز مرور با هفتهٔ شمسی آزمایش A/B شود اگر نرخ تصمیم پایین بود؟ `[undecided]` (پیش‌فرض غلتان قطعی است)
9. متن حقوقی/حریم برای ProductEvent کی به‌روز شود؟ `[undecided]` (پرچم برای انسان)
10. آیا رنگ بنفش کالبدشکافی در QA بصری تأیید نهایی شد؟ `[undecided]` (قرارداد AGENTS قطعی است)
