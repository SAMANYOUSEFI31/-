<!-- پورت از Project store (مشخصات حرکت/UX). SSOT بصری همچنان DESIGN_SYSTEM + design/principles است. -->

# مشخصات حرکت، زبان بصری و ممیزی UI/UX بوشیدو

> **بازنگری ۲۰۲۶-۱۲-۲۱:** مدل روز این سند (پنج پایه با عادت پنجم، «ماموریت ویژه»، امتیاز ۸/۱۰ و ۱۰/۱۰) با PRD مستقل مالک جایگزین شد: چهار پایهٔ ثابت، «مأموریت امروز» از عادت‌های هدف، «روز پیشرو»، بدون امتیاز عددی. حقیقت فعلی: [ADR-038](../decisions/038-four-pillars-daily-mission-day-window.md) و [`domain-rules.md`](../current/domain-rules.md) §۲.۱.

**تاریخ:** ۱۸ آذر ۱۴۰۴ (Asia/Tehran)  
**نوع سند:** تصمیم طراحی + مشخصات حرکت + ممیزی اولویت‌دار  
**مالک اجرا:** BA-21 (Product UI/UX and motion upgrade)  
**مراجع الزامی:**  
`DESIGN_SYSTEM.md` · `design-system/08-motion.md` · `design-system/tokens.json` ·  
`../copy-guidelines.md (نزدیک‌ترین SSOT لحن در ریپو؛ نسخهٔ store: ux-copy-guide)` ·  
`../cycle-journey-spec.md` ·  
`USER_JOURNEY_AND_UX.md` · Product Brief (هویت sahandthegoat)

**قانون برند یک‌خطی:** آرام، جدی، محترم — حقیقت رادیکال بدون ملودرام. زنده باشد، کارتونی نشود.

---

## ۰) خلاصهٔ اجرایی

محصول امروز توکن و هویت قوی دارد، اما حرکت و روکش‌ها یکدست نیستند: بعضی مودال‌ها فقط ورود دارند و خروج ندارند؛ Toast و تب‌ها هنوز `spring` جهشی می‌زنند؛ مدت‌ها و منحنی‌ها بین `easeOut`، `ease-spring` و توکن‌های رسمی `ease-enter/exit` پراکنده‌اند؛ کپی بعضی empty/errorها هنوز بلند یا مبهم است.

**تصمیم قطعی زبان حرکت:**  
**حرکت کارکردیِ مهارشده (Restrained Functional Motion)** — الگوی «ضربهٔ شمشیر»: ورود قاطع با `ease-enter`، خروج تمیز با `ease-exit`، بدون فنر، جهش، کانفتی و چرخش تزئینی. مقیاس مدت از `design-system/tokens.json`؛ پل توکن اپ باید با همان هم‌تراز شود.

پیاده‌سازی در PRهای کوچک و قابل‌ادغام جداگانه، به ترتیب بخش ۸ این سند.

---

## ۱) ارزیابی گزینه‌ها و رکورد تصمیم

### ۱.۱ گزینه‌های بررسی‌شده

| گزینه | ایده | تناسب برند | انسجام محصول | حکم |
|---|---|---|---|---|
| **الف) حرکت کارکردی مهارشده** | مدت کوتاه، فقط opacity/transform/رنگ، enter/exit متقارن معنایی، بدون overshoot | عالی — وقار رواقی، «زنده» بدون نمایش | عالی — با `08-motion.md` و هویت سامورایی یکی است | **انتخاب شد** |
| ب) حرکت بیانی/احساسی (expressive) | فنر، stagger زیاد، shared-element پررنگ، بزرگ‌نمایی هیجانی | ضعیف — حس اپ انگیزشی/گیمی | ضعیف — با ممنوعیت کانفتی و جشن کارتونی برخورد دارد | رد |
| ج) Material Motion کامل (emphasized easing + shared axis همه‌جا) | مقیاس استاندارد گوگل، shared-axis عمودی/افقی | متوسط — بخشی از easing مفید است، ولی shared-axis همه‌جا شلوغ و «اپ اندرویدی» می‌شود | متوسط — با RTL و ساختار تب فعلی اصطکاک دارد | فقط اصول مدت/ease وام گرفته شد؛ الگو به‌عنوان سیستم رد |
| د) IBM Carbon motion | مدت کوتاه، حرکت کم‌حرف سازمانی | خوب از نظر خویشتنداری | خوب، ولی واژگان و مقیاس با توکن‌های موجود بوشیدو یکی نیست | رد به‌عنوان سیستم؛ خویشتنداری‌اش تأیید شد |
| ه) Apple HIG کامل | spring فیزیکی، sheet بزرگ، blur غلیظ | متوسط — sheet موبایل مفید است؛ spring جهشی خلاف «بی‌جهش» است | متوسط | sheet از پایین در موبایل قبول؛ spring رد |
| و) Fade خالص بدون جابه‌جایی | فقط opacity | خوب برای reduced-motion | ضعیف برای حس «زنده بودن» در حالت عادی | فقط به‌عنوان رفتار `prefers-reduced-motion` |
| ز) Shared-element همه‌جا | Morph کارت به مودال | ضعیف در اپ تب‌محور؛ ریسک جرک و هزینهٔ perf | ضعیف | رد برای MVP ارتقا؛ بعداً فقط اگر یک جریان واحد ثابت شد |
| ح) نمودار ستونی وایرفریمی / رنگین‌کمانی | میله‌های تیز، پالت شلوغ | ممنوع در DESIGN_SYSTEM | ممنوع | رد قطعی |
| ط) نمودار اسپلاین نرم + heatmap ترتیبی | منحنی بزیه، گرادیان ملایم، سری محدود | عالی | عالی — همین مسیر فعلی TrendCurved است | **تأیید برای داده** |

### ۱.۲ تصمیم نهایی (Decision Record)

**ت۲۲۴ — زبان حرکت بوشیدو = Restrained Functional Motion**

- **انتخاب:** گزینهٔ الف، با وام‌گیری مدت‌ها از Material/Carbon و الگوی sheet موبایل از HIG، بدون spring فیزیکی.
- **رد صریح:** spring با overshoot، bounce، کانفتی، چرخش تزئینی، `transition: all`، متحرک‌کردن width/height، shared-element سراسری، نمودار میله‌ای قفس‌سیمی.
- **منبع حقیقت توکن حرکت:** `design-system/tokens.json` → `design-system/tokens.css` → پل اپ (`src/styles/tokens.css`). نام‌های canonical: `duration-*`، `ease-enter` / `ease-exit` / `ease-move` / `ease-linear`.
- **کتابخانه:** `motion` (Motion One / Framer Motionsuccessor) **همین حالا در bundle هست** — برای enter/exit و `useReducedMotion` نگه داشته می‌شود. کتابخانهٔ سنگین جدید اضافه نمی‌شود مگر با اندازهٔ bundle و دلیل قوی. ترجیح برای میکرو‌ترنزیشن‌های ساده: CSS/Tailwind + توکن.
- **هم‌ترازی بدهی:** `--ease-spring` و `type: 'spring'` در کد فعلی بدهی فنی‌اند و در موج مهاجرت به `ease-enter`/`ease-exit`/`ease-move` تبدیل می‌شوند. الیاس `--duration-regular` ↔ `--duration-normal` و `--duration-deliberate` ↔ `--duration-slow` تا پایان مهاجرت مجاز است.

---

## ۲) مشخصات حرکت (Motion Spec)

### ۲.۱ مقیاس مدت

| توکن | مقدار | کاربرد |
|---|---|---|
| `duration-none` | ۰ms | `prefers-reduced-motion` |
| `duration-instant` | ۱۰۰ms | فشردن، تیک، تغییر رنگ فوری |
| `duration-fast` | ۱۵۰ms | هاور، خروج کوچک، tooltip، منوی فشرده |
| `duration-normal` | ۲۰۰ms | تب، آکاردئون، تعویض کارت داخلی، toast |
| `duration-slow` | ۳۰۰ms | ورود Dialog / Sheet / Drawer |
| `duration-slower` | ۵۰۰ms | سقف مطلق؛ فقط لحظهٔ برند نادر (مثلاً اولین عهد) — پیش‌فرض استفاده نکن |
| `duration-stagger` | ۵۰ms | فاصلهٔ ورود لیست؛ حداکثر ۶ آیتم |
| `duration-spin` | ۸۰۰ms | یک دور اسپینر |
| `duration-pulse` | ۱۶۰۰ms | اسکلت بارگذاری |

**قانون خروج:** مدت خروج ≈ ⅔ ورود همان سطح (مثلاً Dialog ورود ۳۰۰ms → خروج ~۲۰۰ms / `duration-normal`).

### ۲.۲ مقیاس easing

| توکن | منحنی | کاربرد |
|---|---|---|
| `ease-enter` | `cubic-bezier(0.16, 1, 0.3, 1)` | ورود |
| `ease-exit` | `cubic-bezier(0.7, 0, 0.84, 0)` | خروج |
| `ease-move` | `cubic-bezier(0.2, 0, 0, 1)` | جابه‌جایی روی صفحه، تب‌اندیکاتور، اسلاید تاریخ |
| `ease-linear` | `linear` | فقط پیشرفت و چرخش اسپینر |

**فاصله و فشار:** `distance-sm` = ۸px · `distance-md` = ۱۶px · `scale-press` = ۰٫۹۷

### ۲.۳ الگوهای Enter / Exit به‌ازای نوع کامپوننت

| نوع | ورود | خروج | نکات |
|---|---|---|---|
| **Dialog (دسکتاپ / تأیید)** | fade + scale از ۰٫۹۶→۱ + اختیاری translateY `distance-sm`؛ `duration-slow` + `ease-enter` | fade + scale به ۰٫۹۶؛ `duration-normal` + `ease-exit` | backdrop: فقط opacity؛ ESC، focus trap، قفل اسکرول بدنه |
| **Sheet (موبایل، تمام‌قد یا نیم‌صفحه)** | slide از پایین (`distance` بزرگ‌تر، تا ۱۰۰٪ ارتفاع شیت)؛ `duration-slow` + `ease-enter` | slide به پایین؛ `duration-normal` + `ease-exit` | در RTL محور عمودی است — قرینهٔ افقی لازم نیست |
| **Toast** | fade + translateY از `distance-md`؛ `duration-normal` + `ease-enter` | همان مسیر معکوس کوتاه‌تر؛ `duration-fast` + `ease-exit` | بدون spring؛ هاور/فوکوس تایمر را نگه می‌دارد |
| **Menu / Popover / Dropdown** | fade + scale ۰٫۹۸→۱ از نقطهٔ لنگر؛ `duration-fast` | fade سریع؛ `duration-fast` | در RTL جهت باز شدن منطقی (`start`/`end`) |
| **تب / Segmented / Navbar pill** | اندیکاتور با `ease-move` و `duration-normal` روی `transform`/`layout` | — | بدون spring mass؛ reduced-motion = پرش آنی |
| **تعویض صفحه / ویو** | fade کوتاه (`duration-normal`)؛ اختیاری translateX منطقی ۸–۱۲px در جهت ناوبری | fade موازی | `AnimatePresence mode="wait"`؛ بدون morph |
| **تعویض روز میدان** | fade فقط یا translate خیلی کوتاه؛ **بی‌صدا** | همان | صدا و haptic برای تاریخ‌گردی ممنوع |
| **میکروفیدبک دکمه/تیک** | `scale-press` در `duration-instant` | بازگشت | رنگ از توکن معنایی |
| **Skeleton / Spinner** | pulse / spin با توکن‌های spin/pulse | قطع آنی وقتی داده رسید | reduced-motion: اسکلت ایستا، بدون pulse |

### ۲.۴ Reduced motion

با `prefers-reduced-motion: reduce`:

1. همهٔ جابه‌جایی و scale حذف می‌شود → فقط قطع/وصل یا fade بسیار کوتاه (`duration-none` تا حداکثر `duration-instant`).
2. `useReducedMotion()` در primitives اجباری است.
3. اسپینر می‌تواند به متن «در حال انجام…» + `aria-busy` تقلیل یابد؛ pulse اسکلت خاموش.
4. معنا هرگز فقط از حرکت فهمیده نشود (رنگ + متن + آیکون شکل‌متفاوت).

### ۲.۵ قواعد سخت حرکت

1. فقط `opacity`، `transform`، `color`/`background-color`/`border-color`.  
2. ممنوع: `transition: all`، animate کردن `width`/`height`/`top`/`left` (به‌جز اندیکاتور تب که با transform جابه‌جا می‌شود).  
3. حرکت تزئینی یا تکراری که توجه را از تعهد روز بدزدد ممنوع.  
4. صدا فقط برای تعهد آگاهانه (تیک عادت، کمال، تسویه بدهی، خطا) — نه ناوبری و نه سوایپ تاریخ.  
5. در RTL، محور افقی قرینه است؛ «بعدی» از inline-start منطقی وارد می‌شود.

### ۲.۶ قواعد نمودار و داده

- فقط اسپلاین/ناحیهٔ منحنی نرم یا heatmap ترتیبی با توکن‌های `chart-*`.  
- حداکثر ۵ سری دسته‌ای؛ سری اصلی پررنگ، بقیه آرام (۹۰-۸-۲).  
- هر نمودار: خلاصهٔ متنی فارسی + برچسب؛ رنگ تنها حامل معنا نیست.  
- انیمیشن رسم: در صورت وجود، `duration-slow` یک‌بار؛ بدون bounce. reduced-motion = رسم آنی.  
- Loading: `ChartLoadingFallback` با اسکلت هم‌ارتفاع، بدون پرش چیدمان.  
- Tooltip نمودار: fade `duration-fast`؛ کپی کوتاه عددی فارسی.

---

## ۳) قرارداد primitives (هدف موج ۱)

یک لایهٔ مشترک در اپ (نه بازآفرینی per-modal):

| Primitive | مسئولیت |
|---|---|
| `Modal` / `Dialog` | backdrop، enter/exit، ESC، focus trap، بازگردانی فوکوس، `useBodyScrollLock`، `aria-modal` |
| `Sheet` | همان دسترسی؛ الگوی موبایل از پایین؛ دسکتاپ می‌تواند به Dialog مرکز‌چین فallback کند |
| `Toast` (+ provider موجود) | صف، مدت، pause on hover/focus، آیکون نیت، بدون spring |
| هوک‌های موجود | `useModalAccessibility` و `useBodyScrollLock` مصرف اجباری داخل primitives — منطق را دوباره ننویس |

**پل توکن:** هر مدت/ease جدید فقط از مسیر `tokens.json` → تولید `design-system/tokens.css` → هم‌ترازی `src/styles/tokens.css`. هگز و مدت خام در ویوها ممنوع؛ `lint:design-tokens` باید سبز بماند.

---

## ۴) ممیزی اولویت‌دار (Audit)

سطح شدت: **P0** مسدودکنندهٔ کیفیت برند/دسترسی · **P1** ناهماهنگی محسوس · **P2** پرداخت و یکدستی · **P3** جلای بعدی

### ۴.۱ زیرساخت حرکت و روکش‌ها — P0/P1

| ID | یافته | شدت | اقدام |
|---|---|---|---|
| M-01 | مقیاس مدت/ease در `src/styles/tokens.css` با `design-system` یکی نیست (`regular/deliberate` + `ease-spring/tactical` در برابر `normal/slow` + `ease-enter/exit`) | P0 | هم‌ترازی پل توکن + الیاس سازگار |
| M-02 | Toast با `type: 'spring'` — خلاف «بی‌جهش» | P0 | مهاجرت به ease-enter/exit |
| M-03 | Navbar / SubTabBar اندیکاتور با spring | P1 | `ease-move` + duration-normal |
| M-04 | بسیاری مودال‌ها فقط `animate-in` ورود دارند؛ خروج AnimatePresence ندارند (CreateCycle، Rules، Reset، آرشیو) | P0 | Primitive مشترک با enter+exit |
| M-05 | مودال‌های Auth/Autopsy/Payment motion دستی ناهمگون (`easeOut` ۰٫۲s) | P1 | مصرف Dialog primitive |
| M-06 | آرشیو: چند overlay بدون focus trap کامل / الگوی دسترس‌پذیری یکسان | P0 | مهاجرت به primitive |
| M-07 | نبود Sheet استاندارد برای موبایل؛ مودال‌های بلند روی موبایل مرکز‌چین و سخت | P1 | Sheet در موج primitives |
| M-08 | `transition: all` در بخش‌هایی از `tokens.css` / کلاس‌های دکمه | P1 | محدودکردن به خواص مجاز |

### ۴.۲ کپی فارسی و لحن — P0/P1

| ID | یافته | شدت | اقدام |
|---|---|---|---|
| C-01 | بعضی emptyها هنوز توضیحی بلند یا فیچرپرانی دارند (داشبورد آسیب‌پذیری، ادمین تراکنش) | P1 | کوتاه‌سازی طبق ux-copy-guide §۶ |
| C-02 | CreateCycle: آیکون هدر کهربایی برای «شروع چرخه» — کهربا برای Mastery/VIP/Sensei رزرو است | P0 | سرخ برند / خنثی طبق DESIGN_SYSTEM |
| C-03 | تمایز UI «ثبت نشد» ≠ «انجام نشد» هنوز کامل نیست (شکاف cycle-journey) | P1 | وضعیت و کپی جدا در میدان و کالبدشکافی |
| C-04 | Toastهای موفقیت گاه جشن‌گونه‌اند یا با milestone تکراری‌اند | P1 | حذف toastهای اضافی برای ۸/۱۰ و ۱۰/۱۰؛ هیرو کافی است |
| C-05 | پیام‌های خطا گاه فنی/کلی‌اند | P2 | یک خط حقیقت + فعل بعدی |

### ۴.۳ صفحات و جریان‌ها

| سطح | یافته‌های کلیدی | شدت |
|---|---|---|
| **آنبوردینگ / تور** | تور motion نسبتاً خوب؛ کپی را با عهدنامهٔ کوتاه guide هم‌تراز کن؛ بدون ایموجی | P1 |
| **میدان نبرد** | تعویض روز motion دارد ولی مدت/ease ناهمگون؛ قفل بدهی باید همیشه CTA روشن «انجام کالبدشکافی» داشته باشد؛ سوایپ بی‌صدا حفظ شود | P1 |
| **اتاق فرماندهی** | تب‌ها AnimatePresence دارند؛ empty state آسیب‌پذیری را کوتاه کن؛ نمودارها اسپلاین بمانند | P1 |
| **آرشیو / دیوان** | مودال‌های توکار زیاد؛ دسترس‌پذیری و خروج ضعیف؛ حکم خالی را یک قدم بعدی بده | P0 |
| **پروفایل** | toast بالای صفحه جدا از سیستم Toast؛ به primitive واحد وصل شود | P1 |
| **پرداخت** | motion و کپی پی‌وال را صادق نگه دار (چه چیزی باز می‌شود)؛ حالت loading/success واضح | P1 |
| **ادمین** | ۳ تب درست؛ اسکلت/خالی را یکدست کن؛ از میله‌ای وایرفریم اجتناب | P2 |
| **Navbar** | منو `animate-in` بدون exit متقارن؛ ارتفاع h-8/h-9 حفظ | P1 |
| **Loading / Error / Empty** | چند اسکلت محلی؛ قرارداد واحد EmptyState + ViewLoadingSkeleton سراسری نیست | P1 |

### ۴.۴ دسترس‌پذیری، RTL، موبایل، کنتراست، عملکرد

| ID | یافته | شدت |
|---|---|---|
| A-01 | Focus trap و ESC در مودال‌های shared خوب است؛ در overlayهای آرشیو و بعضی تأییدها ناقص | P0 |
| A-02 | فوکوس اولیه گاهی روی دکمهٔ بستن می‌افتد قبل از فیلد معنادار — هوک درست است اگر primitive همه جا استفاده شود | P1 |
| A-03 | کنتراست کلی روی Z0–Z3 خوب است؛ متن اشباع‌رنگی در بدنهٔ مودال‌ها را خنثی نگه دار (قانون ۹ AGENTS) | P1 |
| A-04 | ناحیهٔ لمس ۴۴px در بیشتر کنترل‌ها رعایت شده؛ بررسی دکمه‌های میکرو در heatmap | P2 |
| A-05 | RTL: بیشتر منطقی است؛ فلش‌ها و slide افقی را در مهاجرت ویوها دوباره چک کن | P1 |
| A-06 | عملکرد: `motion` از قبل هست — OK. از افزودن Lottie/Rive/canvas اضافه پرهیز. Chart را lazy نگه دار | P1 |
| A-07 | `prefers-reduced-motion` سراسری در CSS هست؛ همهٔ springهای JS باید به آن وصل شوند | P0 |

### ۴.۵ انسجام زبان طراحی

| شکاف | اقدام |
|---|---|
| دو منبع حقیقت حرکت (DESIGN_SYSTEM قدیمی vs design-system pack) | pack = canonical؛ DESIGN_SYSTEM.md در موج جدا توسط مالک docs سیستم به‌روز شود — این کارگر ساختار `docs/` ریپو را دست نمی‌زند |
| کلاس‌های `animate-in` بدون توکن | به کلاس‌های motion توکن‌دار یا primitive برس |
| رنگ وضعیت در هدرهای ثابت | آیکون سکشن خنثی؛ رنگ فقط برای وضعیت واقعی |

---

## ۵) اولویت اجرا (نقشهٔ PRها)

ترتیب ثابت — هر PR کوچک، rebase روی آخرین `main`، بدون دست زدن به server routes و بدون تغییر ساختار پوشهٔ `docs/` ریپو.

| موج | محتوا | معیار پذیرش |
|---|---|---|
| **PR1** | هم‌ترازی motion tokens در پل اپ + primitives: `Dialog`/`Modal`، `Sheet`، `Toast` با enter/exit، focus trap، ESC، backdrop، reduced-motion | `lint`، `lint:design-tokens`، تست دسترسی مودال سبز؛ بدون تغییر گستردهٔ کپی صفحات |
| **PR2** | مهاجرت مودال‌ها/توست‌های موجود به primitives + اصلاح کپی فارسی طبق guide | همهٔ روکش‌های اصلی exit دارند؛ CreateCycle بدون کهربای نابجا |
| **PR3** | ترنزیشن صفحه/حالت + میکروفیدبک (تب، روز، دکمه‌ها) بدون spring | ناوبری و تب با ease-move؛ تاریخ بی‌صدا |
| **PR4** | نمودارها/داده: یکدستی اسپلاین، loading، tooltip، خلاصهٔ متنی | بدون میلهٔ وایرفریم؛ reduced-motion آنی |
| **PR5** | باقی‌ماندهٔ ممیزی: empty/error، آرشیو، ادمین، پرداخت، پروفایل | بستن آیتم‌های P1 باز |

---

## ۶) چیزهایی که عمداً انجام نمی‌دهیم

- بازنویسی کامل Design System pack یا تغییر ساختار `docs/` ریپو  
- اضافه کردن کتابخانهٔ انیمیشن دوم  
- گیمیفیکیشن، کانفتی، لیگ، تعمیر مصنوعی زنجیره، فریز در کپی یا UI  
- shared-element سراسری و لحظه‌های برند ۵۰۰ms به‌عنوان پیش‌فرض  
- دست زدن به server routes یا فایل‌های در حال شکستن توسط کارگران دیگر مگر rebase/conflict حداقلی  

---

## ۷) چک‌لیست پیش از هر PR این برنامه

- [ ] rebase روی `main` تازه  
- [ ] فقط توکن معنایی؛ `npm run lint:design-tokens`  
- [ ] `npm run lint` و تست‌های مرتبط  
- [ ] enter **و** exit برای روکش جدید  
- [ ] `useReducedMotion` / media query  
- [ ] کپی: بدون ایموجی تزئینی، فعل دکمه = نتیجه، بدون فریز/تعمیر  
- [ ] RTL و ناحیهٔ لمس ۴۴px  
- [ ] گزارش کوتاه فارسی به هماهنگ‌کننده پس از باز شدن PR  

---

## ۸) پیوست — نگاشت سریع نام‌های قدیمی → canonical

| قدیمی (اپ) | canonical (pack) |
|---|---|
| `--duration-regular` | `--duration-normal` (الیاس بماند) |
| `--duration-deliberate` | `--duration-slow` (الیاس بماند) |
| `--ease-spring` | منسوخ → `--ease-enter` یا `--ease-move` |
| `--ease-tactical` | نزدیک به move؛ ترجیح `--ease-move` برای جابه‌جایی، `--ease-enter` برای ورود |
| `type: 'spring'` در JS | `{ duration, ease: [0.16,1,0.3,1] }` یا معادل exit |
| `animate-in zoom-in-95` فقط ورود | Primitive با AnimatePresence دوطرفه |

---

**پایان سند.** اجرای موج ۱ (tokens + primitives) بلافاصله پس از تأیید مسیر توسط هماهنگ‌کننده / ادامهٔ مأموریت BA-21.
