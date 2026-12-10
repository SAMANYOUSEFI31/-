# رجیستر ریشهٔ نقص‌های UI

> یک ردیف برای هر **کلاس** نقص: قاعدهٔ شکسته‌شده، نگهبان، وضعیت.  
> ورودی‌های اول = یافته‌های ۱–۵ بخش ۲ پرامپت هم‌ترازی (+ ۶ و ۷).  
> اصلاح محصولی: **D2** (این سند). نگهبان مکانیکی: **D1**.

| ID | کلاس نقص | قاعدهٔ شکسته‌شده | شواهد | نگهبان | وضعیت |
|---|---|---|---|---|---|
| R-NAV-ALIGN | آیکون و برچسب ریل دسکتاپ هم‌ارتفاع عمودی نیستند / ستون آیکون شکسته | اصول ۱–۲ | `items-start` + `1lh` از فونت والد ≠ برچسب کوچک‌تر | `alignment-contract.test.ts` + `NAV_ITEM_*` + `screens.mjs` | **Fixed BA-64** — `items-center` روی ردیف ریل؛ لبهٔ شروع حفظ شد |
| R-READING-WIDTH | ستون دوم عریض توخالی در میدان نبرد | اصول ۴–۵ (نسخهٔ D2) | aside فقط کارت امتیاز | اسکرین ۱۴۴۰/۱۹۲۰ + screen-map | **Superseded** توسط R-PAGE-COLUMN (BA-64) — بدون زبان بصری تازه |
| R-PAGE-COLUMN | هدر روز تمام‌عرض ظرف، بدنهٔ میدان `max-w-2xl` چسبان به شروع → فضای مرده یک‌طرفه | اصول ۴–۵ (بازنویسی BA-64) | `BattlefieldView` + `max-w-7xl` تکراری در هاب/مین | `PageContainer` + اسکرین ۱۰۲۴…۱۹۲۰ | **Fixed BA-64** — یک `PageContainer` مشترک؛ بدنه هم‌عرض هدر داخل ظرف |
| R-NAV-ROLE | ورود Goals در موبایل شبیه کارت محتوا | اصل ۲۸ | `#more-tab-goals-entry` کارت | قرارداد ناوبری + اسکرین ۳۹۰ | **Fixed D2** — تب چهارم پایین (خ.۲)؛ میانبر بیشتر هم‌سبک ناوبری |
| R-JALALI-DATE | تاریخ هدف فقط میلادی | اصل ۲۳ | CreateGoal بدون معادل جلالی | CreateGoal + اسکرین | **Fixed D2** — `معادل: {formatPersianDate(...)}` مانند چرخه |
| R-ONE-NAME | برچسب چرایی هدف با معنای چرخه قاطی | اصل ۱۸ | برچسب قدیمی | glossary + `GOAL_WHY_LABEL_FA` | **Fixed D2** — «چرایی این بازه (اختیاری)» |
| R-PARENT-DISCOVER | والد بدون ریشه پنهان | اصل ۱۰/۱۲ | شرط `rootParents.length > 0` | CreateGoal | **Fixed D2** — توضیح «اول یک هدف ریشه بساز» |
| R-GLOSSARY-DEBT | کپی/اسناد «بدهی» زنده | اصل ۱۸؛ S2b | GoalsView + AGENTS + آرشیو | glossary banned | **Fixed D2** (UI+AGENTS+alias آرشیو)؛ شناسه‌های داخلی ماندند |
| R-GOALS-BOOT | خطر خالی کاذب پس از fail باندل | اصل ۱۲ | `fetchGoalsBundle` قبلاً روی !ok آرایهٔ خالی می‌داد | پنج حالت Goals + retry؛ `goals-fetch-bundle.test.ts` + API create→GET | **Fixed D3** — throw روی HTTP fail؛ رگرسیون reload |
| R-REPO-HYGIENE | `patch.js` tracked | بهداشت | ریشهٔ مخزن | انتقال به `scripts/` با دلیل | **Fixed D3** — `scripts/patch-role-bg-utils.js` (historical; not in build) |
| R-SCREENS-AUTH | quick-login اسکرین بدون `role` و login تکراری → ۴۰۴/۴۲۹ | اصل ۲۶ | `screens.mjs` | یک login + `storageState` + `role: test_user` | **Fixed D4** |

## تصمیم‌های قطعی سامان (خ — ۱۰ دسامبر ۲۰۲۶)

1. میدان عریض: **گزینهٔ ب** (تک‌ستون خواندن + نوار امتیاز).  
2. Goals موبایل: **تب چهارم** در نوار پایین (با میانبر در بیشتر).  
3. برچسب دلیل هدف: «چرایی این بازه (اختیاری)»؛ چرخه: «معنا یا چرایی چرخه».  
4. بدون ریشه: picker والد با توضیح «اول یک هدف ریشه بساز».  
5. alias «بدهی» در جستجوی آرشیو: **حذف**.

## تأیید D4 (۱۰ دسامبر ۲۰۲۶)

- همهٔ ردیف‌های R-NAV-ALIGN … R-REPO-HYGIENE روی `main` بسته شدند.
- اسکرین هندسه: `misalign=0` · `overflow=0` در ۳۲۰ / ۳۹۰ / ۱۴۴۰ / ۱۹۲۰.
- باقی‌ماندهٔ آگاهانه: مهاجرت `text-right` (ح.۱)، hard-fail لمس (ح.۳)، واژگان «بدهی» در `DESIGN_SYSTEM.md` (سند هویتی قدیمی، نه UI).
