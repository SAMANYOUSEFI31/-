<!-- پورت از Project store (ریسپانسیو/adaptive). هم‌تراز با screen-map و D2/D4. -->

# مشخصات طراحی واکنش‌گرا و تطبیقی بوشیدو

**تاریخ:** ۱۹ آذر ۱۴۰۴ (Asia/Tehran)  
**نوع سند:** رکورد تصمیم + مشخصات layout / navigation / PWA دسکتاپ  
**مالک اجرا:** BA-24 (Responsive and adaptive app design)  
**مراجع الزامی:**  
`DESIGN_SYSTEM.md` · `design-system/09-layout.md` · `design-system/tokens.json` ·  
`ui-ux-motion-spec.md (همین پوشه؛ پورت از store)` ·  
`../cycle-journey-spec.md` ·  
`USER_JOURNEY_AND_UX.md`

**قانون برند یک‌خطی:** آرام، جدی، منضبط — طراحی واقعی برای هر کلاس دستگاه؛ نه یک ستون موبایل که روی دسکتاپ کش بیاید. هرگز کارتونی نشود.

**هم‌ترازی با BA-21 (حرکت/UI):** primitivesی `Dialog` / `Sheet` / `Toast` از موج motion مصرف می‌شوند؛ این سند فقط *کجا* Sheet و *کجا* Dialog و *چگونه* پوستهٔ ناوبری/عرض تغییر می‌کند را تعریف می‌کند. منطق enter/exit و easing در سند motion است.

---

## ۰) خلاصهٔ اجرایی

امروز اپ «موبایل‌اول با چند کلاس Tailwind» است، نه «تطبیقی اصولی»:

- موبایل: نوار پایین کپسولی + هاب بالای فشرده — نزدیک به هدف، ولی بدون مدل size-class نام‌دار و بدون تفکیک pointer/hover.
- تبلت / افقی: هنوز همان پوستهٔ موبایل تا `lg` (۱۰۲۴)؛ ریل یا ستون میانی وجود ندارد.
- دسکتاپ: تب‌های افقی در هدر به‌جای sidebar/rail؛ محتوا عمدتاً تک‌ستونه با `max-w-5xl` / `max-w-7xl` — حس «موبایل کشیده‌شده».
- PWA: `standalone` و shortcuts هست؛ `window-controls-overlay` اعلام شده ولی CSS/UI ندارد؛ `orientation: portrait-primary` افقی را محدود می‌کند؛ `maximum-scale=1` زوم ۲۰۰٪ را می‌بندد.
- Electron / Tauri / Capacitor: Capacitor اسکلت دارد؛ برای «مثل exe» مسیر اصلی **PWA-first** است؛ دسکتاپ نیتیو فقط گزینهٔ مستند آینده.

**تصمیم قطعی پوسته:**  
**Adaptive Shell سه‌کلاسه (Compact / Medium / Expanded)** با ناوبری پایین در Compact، Navigation Rail در Medium و Expanded، و محتوای چندستونه فقط از Medium به بالا — آرام و جدی، بدون کپسول شناور روی دسکتاپ عریض.

پیاده‌سازی در PRهای کوچک جدا (بخش ۸).

---

## ۱) ممیزی عرض‌ها و افقی (کد + قرارداد فعلی)

روش: بررسی پوسته (`App.tsx`، `Navbar.tsx`)، نماهای اصلی، توکن‌ها، مانیفست و CSS؛ نقاط شکست فعلی: `sm 640 / md 768 / lg 1024 / xl 1280 / 2xl 1536` در `design-system`؛ سوئیچ ناوبری عملیاتی فقط در `lg`.

### ۱.۱ ماتریس نقص‌ها

| عرض / حالت | نما / پوسته | نقص‌های مشاهده‌شده | شدت |
|---|---|---|---|
| **۳۶۰** | پوسته + Battlefield | هاب بالا شلوغ (بدهی/streak/VIP/کاربر)؛ برچسب بدهی کوتاه می‌شود؛ `pb-32` فضای مرده زیاد؛ کپسول پایین OK ولی ۳ تب فقط | P1 |
| **۳۶۰** | Dashboard / Admin KPI | شبکهٔ KPI فشرده؛ `grid-cols-2` روی ادمین تنگ؛ نمودارها قابل‌قبول با overflow | P2 |
| **۳۶۰** | Archives | جدول دسکتاپ مخفی، کارت موبایل OK؛ فیلترها `overflow-x` | P2 |
| **۳۶۰** | مودال‌ها | تقریباً همه Dialog مرکز‌چین؛ Sheet استاندارد نیست (بدهی مشترک با BA-21) | P1 |
| **۳۹۰** | همه | مشابه ۳۶۰ با کمی تنفس؛ touch target عموماً ≥۴۴px رعایت شده | P2 |
| **۷۶۸** portrait | پوسته | هنوز bottom nav (`lg:hidden`)؛ عرض تبلت برای ریل هدر می‌رود؛ محتوا تک‌ستونهٔ پهن — نه medium واقعی | P0 |
| **۷۶۸** landscape | پوسته + Battlefield | ارتفاع کم + کپسول پایین + هاب بالا → محتوای مفید فشرده؛ `dvh`/`svh` جزئی هست ولی layout افقی تعریف نشده | P0 |
| **۱۰۲۴** | پوسته | سوئیچ ناگهانی به تب افقی هدر؛ بدون ریل کناری؛ `pb-16` هنوز بزرگ | P1 |
| **۱۰۲۴** | Dashboard | `lg:grid-cols-12` شروع می‌شود — خوب، اما پوسته هنوز «تب هدر» است نه desktop shell | P2 |
| **۱۲۸۰** | همه | عرض مفید زیر `max-w-5xl`/`7xl` محدود می‌ماند؛ فضای افقی برای rail + دو ستون هدر می‌رود | P1 |
| **۱۴۴۰ / ۱۹۲۰** | Dashboard / Admin / Archives | بدون max-width معناییِ size-class؛ Admin جدول‌محور بدون پنل جزئیات پایدار؛ بدون میانبر کیبورد | P1 |
| **همه** | a11y | `maximum-scale=1, user-scalable=no` مانع زوم ۲۰۰٪؛ بدون `@container`؛ بدون توکن size-class در پل اپ | P0 |
| **PWA** | دسکتاپ | بدون `title`/`theme` پویا برای overlay؛ بدون استایل `env(titlebar-area-*)`؛ orientation قفل portrait | P1 |

### ۱.۲ بدهی‌های سیستمی (فراتر از یک نما)

1. **نبود Window Size Class:** فقط breakpoint پیکسلی Tailwind؛ compact/medium/expanded نام‌دار در کد نیست.  
2. **ناوبری دسکتاپ = نسخهٔ افقی موبایل:** sidebar/rail جدی وجود ندارد.  
3. **عرض محتوا ناسازگار:** `max-w-5xl` (نبرد/داشبورد/آرشیو/پروفایل) در برابر `max-w-7xl` پوسته.  
4. **توکن layout در DS هست، در پل اپ ناقص:** `--breakpoint-*` در `design-system/tokens.css`؛ اپ `--layout-content-max` / `--layout-wide-max` جدا و نام‌گذاری size-class ندارد.  
5. **قابلیت ورودی:** `(pointer: coarse)` فقط برای مخفی‌کردن scrollbar؛ `(hover: hover)` برای حالت‌های هاور دسکتاپ سیستماتیک نیست.  
6. **میانبر کیبورد دسکتاپ:** فقط skip-link و trap مودال؛ پرش تب‌های اصلی نیست.  
7. **Sheet در برابر Dialog:** قرارداد motion آمده؛ مهاجرت هنوز انجام نشده.  
8. **زوم و مقیاس متن:** قفل viewport با استاندارد دسترسی در تضاد است.

---

## ۲) ارزیابی گزینه‌های ناوبری و مدل چیدمان

کلاس‌های مرجع: Material Window Size Classes + اصول Apple HIG (بدون کپی کارتونی iOS).

| گزینه | ایده | برند بوشیدو | کل محصول (نبرد / داشبورد / چرخه / ادمین) | حکم |
|---|---|---|---|---|
| **الف) Adaptive Shell سه‌کلاسه: Bottom Nav + Rail + چندستون** | Compact: کپسول پایین + هاب بالا؛ Medium+: ریل کناری (شروعِ منطقی = راست در RTL)؛ Expanded: ریل + محتوای ۲–۳ ستون | عالی — جدی، آرام، بدون کپسول روی میز کار عریض | عالی — نبرد تک‌ستونه در compact؛ داشبورد/ادمین چندستونه از medium | **انتخاب شد** |
| ب) حفظ وضع موجود (تب هدر lg + کپسول موبایل) | کم‌هزینه | ضعیف روی دسکتاپ — حس اپ موبایل کشیده‌شده | متوسط — محصول عریض را جدی نمی‌کند | رد به‌عنوان هدف نهایی؛ فقط وضعیت گذار |
| ج) Sidebar دائمی از md با برچسب کامل | مثل اپ SaaS | متوسط — سنگین برای عادت‌روزانهٔ stoic | خوب برای ادمین؛ برای نبرد روزمره شلوغ | فقط در Expanded عریض (`xl+`) برچسب کامل ریل مجاز؛ sidebar پهن دائم رد |
| د) Navigation Drawer پنهان + همبرگری همه‌جا | الگوی قدیمی | ضعیف — اصطکاک اضافه، خلاف thumb-reach موبایل | ضعیف برای ۳ مقصد اصلی | رد |
| ه) Dual-pane list/detail همه‌جا | master-detail | خوب برای آرشیو/ادمین؛ غلط برای Battlefield روزانه | فقط برای Archives و Admin Users | وام‌گیری موضعی؛ سیستم سراسری نیست |
| و) Bottom nav تا xl (فقط موبایلِ خیلی پهن) | یک پوسته | ضعیف روی دسکتاپ — غیرحرفه‌ای و خلاف HIG/Material | ضعیف | رد |
| ز) Electron/Tauri الان | پنجرهٔ نیتیو exe | خارج از MVP وب؛ هزینه و توزیع جدا | فعلاً ارزش کم در برابر PWA standalone | **آیندهٔ مستند**؛ الان اجرا نشود |
| ح) فقط Capacitor/native | فروشگاه موبایل | موبایل را پوشش می‌دهد؛ دسکتاپ «مثل exe» را نه | مکمل آینده | خارج از محدودهٔ این برنامه مگر تصمیم محصول جدا |

### ۲.۱ رکورد تصمیم (Decision Record)

**ت۲۲۵ — پوستهٔ تطبیقی بوشیدو = Adaptive Shell (Compact / Medium / Expanded)**

- **انتخاب:** گزینهٔ الف.  
- **Compact** (عرض منطقی < ۷۶۸px، یا ارتفاع افقی کوتاه با `pointer: coarse`): Bottom Navigation کپسولی آرام + Top Hub فشرده؛ Sheet برای روکش‌های بلند؛ اهداف لمسی ≥ ۴۴px؛ `safe-area` و `dvh`/`svh`.  
- **Medium** (۷۶۸–۱۰۲۳): Navigation Rail باریک (آیکون + برچسب کوتاه) در `inline-start` (راست در RTL)؛ بدون کپسول پایین؛ Dialog برای تأییدهای کوتاه؛ شروع شبکه‌های ۲ ستونه.  
- **Expanded** (≥ ۱۰۲۴): همان Rail (از `xl` برچسب کامل‌تر)؛ محتوای چندستونه؛ عرض محتوا با `container-*` و سقف `2xl`؛ hover/focus کامل؛ میانبر کیبورد.  
- **رد صریح:** کپسول *پایین* روی دسکتاپ عریض؛ sidebar پهن همیشه-باز بدون حالت جمع؛ همبرگر سراسری؛ قفل زوم؛ قفل orientation پرتره برای PWA دسکتاپ.  
- **اصلاح ADR-018 (بازبینی ضدسوگیری):** Medium/Expanded = docked/flat (هاب تمام‌عرض + ریل لب‌به‌لب)، نه کپسول/کارت شناور. Compact = پیل پایین شناور می‌ماند (مخلوط). ریل دوحالته جمع/باز با حافظه. اسلات sidePanel خالی در پوسته تا صفحات opt-in کنند.  
- **PWA-first:** مسیر نصب دسکتاپ = Web App Manifest + Service Worker موجود؛ Electron/Tauri فقط پیوست آینده.  
- **هم‌ترازی motion:** Compact → ترجیح Sheet؛ Medium/Expanded → ترجیح Dialog (طبق `ui-ux-motion-spec.md`).

---

## ۳) مشخصات Size Class و Breakpoint

### ۳.۱ توکن‌های نام‌دار (پل اپ + DS)

مقادیر پیکسلی باید با `design-system/tokens.json` یکی بمانند. در media query عدد نوشته می‌شود و نام توکن در توضیح می‌آید (قانون فعلی `09-layout.md`).

| توکن | مقدار | نقش |
|---|---|---|
| `breakpoint-sm` | ۶۴۰px | موبایل افقی / شروع تنظیمات ریز |
| `breakpoint-md` | ۷۶۸px | **آستانهٔ Compact → Medium** |
| `breakpoint-lg` | ۱۰۲۴px | **آستانهٔ Medium → Expanded** |
| `breakpoint-xl` | ۱۲۸۰px | دسکتاپ وسیع؛ برچسب کامل‌تر ریل |
| `breakpoint-2xl` | ۱۵۳۶px | سقف عرض صفحه / ظرف |

**Size class منطقی (Canonical):**

| کلاس | شرط اصلی | شرط کمکی |
|---|---|---|
| `compact` | عرض < `breakpoint-md` | یا `(max-height: 500px) and (orientation: landscape) and (pointer: coarse)` → حالت compact-landscape |
| `medium` | `md` تا زیر `lg` | تبلت portrait/landscape معمولی |
| `expanded` | ≥ `lg` | دسکتاپ و پنجرهٔ PWA عریض |

هوک پیشنهادی: `useWindowSizeClass()` بر اساس `matchMedia` با توکن‌ها؛ خروجی: `'compact' | 'medium' | 'expanded'`.

### ۳.۲ ظرف‌ها و شبکه

| توکن | مقدار | کاربرد |
|---|---|---|
| `layout-container-sm` | ۶۴۰ | فرم / onboarding |
| `layout-container-md` | ۷۶۸ | ستون میانی |
| `layout-container-lg` | ۱۰۲۴ | محتوای استاندارد نبرد/پروفایل |
| `layout-container-xl` | ۱۲۸۰ | داشبورد / ادمین |
| `layout-container-prose` | ۶۷۲ | متن بلند راهنما |
| `grid-columns-sm/md/lg` | ۴ / ۸ / ۱۲ | طبق DS |
| `grid-gutter-*` / `grid-margin-*` | ۱۶ / ۲۴ / ۳۲ | حاشیه و فاصله |

سقف پوستهٔ صفحه در Expanded: `min(100%, breakpoint-2xl)` با حاشیهٔ `grid-margin-lg`.  
عرض ریل: `--layout-rail-width: 4.5rem` (medium) و `--layout-rail-width-expanded: 12rem` (xl+ با برچسب).

### ۳.۳ قابلیت‌های ورودی و محیط (علاوه بر عرض)

| Media | رفتار بوشیدو |
|---|---|
| `pointer: coarse` | اهداف لمسی ≥ ۴۴px؛ بدون اتکا به hover alone |
| `pointer: fine` + `hover: hover` | هاور ریل/ردیف جدول/دکمهٔ ثانویه مجاز |
| `prefers-reduced-motion: reduce` | طبق سند motion — بدون slide تزئینی |
| `orientation: landscape` + compact | مخفی‌کردن بخش‌های تزئینی هاب؛ اولویت به عادات روز |
| `dvh` / `svh` / `lvh` | ارتفاع شیت و پوسته؛ ترجیح `dvh` با fallback |
| Zoom ۲۰۰٪ / مقیاس متن | **حذف `maximum-scale` و `user-scalable=no`**؛ layout باید بدون overflow افقی مخرب جمع شود |
| RTL | ویژگی‌های منطقی؛ ریل در `inset-inline-start` |
| Container queries | برای کارت‌های داشبورد/ادمین داخل ستون (`@container`) در موج نماها — اختیاری ولی توصیه‌شده برای KPI |

---

## ۴) مشخصات پوسته و ناوبری

### ۴.۱ Compact

- **Top Hub:** برند، انتخابگر چرخه، streak، VIP، بدهی، کاربر — ارتفاع `h-8` موبایل طبق AGENTS.md.  
- **Bottom Nav:** ۳ مقصد اصلی (نبرد، داشبورد، پروفایل/تنظیمات)؛ آرشیو از منوی چرخه یا مقصد چهارم فقط اگر محصول تأیید کند — فعلاً ۳ مقصد حفظ شود.  
- **محتوا:** تک‌ستون؛ `padding-bottom` = ارتفاع کپسول + safe-area.  
- **روکش:** Sheet از پایین برای Autopsy بلند، CreateCycle، Payment چندمرحله‌ای (پس از آماده شدن primitive).  
- **افقی کوتاه:** bottom nav می‌تواند به ریل افقی فشرده یا فقط آیکون تبدیل شود؛ محتوا اولویت دارد.

### ۴.۲ Medium

- **بدون Bottom Nav.**  
- **Navigation Rail** در شروع منطقی (راست): آیکون + برچسب کوتاه؛ مقصد ادمین فقط برای ادمین.  
- **Top Hub** ساده‌تر: چرخه + streak + VIP + کاربر (تب‌ها به ریل منتقل شده‌اند).  
- **محتوا:** آغاز `grid` دو ستونه برای داشبورد KPI و آرشیو.

### ۴.۳ Expanded

- همان Rail؛ از `xl` برچسب کامل.  
- **Battlefield:** ستون اصلی عادات + ستون فرعی امتیاز/تقویم روز (اگر جا باشد).  
- **Dashboard:** هیرو + KPI + نمودار در ۱۲ ستون.  
- **Admin:** ترجیح dual-pane (لیست کاربران | جزئیات) در موج نماها.  
- **میانبر کیبورد (پیشنهاد canonical):**  
  - `Alt+1` نبرد · `Alt+2` داشبورد · `Alt+3` پروفایل · `Alt+4` آرشیو · `Alt+0` ادمین (اگر مجاز)  
  - `/` یا `Ctrl+K` رزرو برای فرمان بعدی (پیاده‌سازی اختیاری موج بعد)  
  - درون روکش‌ها: قرارداد motion/a11y حاکم است.

### ۴.۴ Affordance

- دکمه‌های تعاملی: `cursor-pointer`، پس‌زمینهٔ مشخص، scale فشردن فقط در coarse/active.  
- نشان‌های اطلاعاتی: `pointer-events-none select-none`.  
- هاور اشباع‌شده فقط با `(hover:hover)`.

---

## ۵) مشخصات نمابه‌نما (هدف نهایی)

| نما | Compact | Medium / Expanded |
|---|---|---|
| **Battlefield** | پشتهٔ عمودی؛ سوایپ روز؛ امتیاز بالای عادات | عادات + پنل متریک کناری؛ بدون سوایپ اجباری؛ فوکوس کیبورد روی روز |
| **Dashboard** | کارت‌های زیر هم | ۱۲ستون؛ heatmap و trend هم‌عرض‌تر |
| **Archives** | کارت لیست | جدول + پنل جزئیات اختیاری |
| **Profile / Guide** | آکاردئون تک‌ستون | دو ستون تنظیمات \| راهنما در xl |
| **Admin** | تب‌های فشرده؛ جدول scroll افقی | analytics چندستون؛ users master-detail |
| **Onboarding / Tour** | تمام‌عرض فشرده | ظرف `layout-container-sm` مرکزچین — عمداً متمرکز |
| **Bootcamp** | تک‌ستون | `layout-container-lg` |

---

## ۶) PWA دسکتاپ («مثل exe») — PWA-first

### ۶.۱ وضعیت فعلی (قابل حفظ و تکمیل)

- `display: standalone` + `display_override: [standalone, minimal-ui, window-controls-overlay]`  
- `theme_color` / `background_color` `#09090b`  
- shortcuts: نبرد، داشبورد، بایگانی  
- SW و بنر نصب موجود

### ۶.۲ اصلاحات الزامی این برنامه

1. `orientation`: از `portrait-primary` به `any` (یا حذف) تا پنجرهٔ دسکتاپ/افقی قفل نشود.  
2. پشتیبانی CSS از `window-controls-overlay`: استفاده از `env(titlebar-area-x|y|width|height)` روی Top Hub وقتی `display-mode: window-controls-overlay`.  
3. `document.title` هم‌تراز با مقصد فعال (مثلاً «نبرد · بوشیدو»).  
4. آیکون‌های any/maskable یکدست؛ در صورت امکان `screenshots` برای install UI فروشگاهی.  
5. برداشتن قفل زوم از viewport meta (دسترسی).  
6. اطمینان از `id` مانیفست پایدار (در صورت نیاز برای به‌روزرسانی نصب).

### ۶.۳ Electron / Tauri / Capacitor (آینده — اجرا نشود مگر تصمیم محصول)

| مسیر | ارزش | هزینه | حکم |
|---|---|---|---|
| **PWA نصب‌شونده** | پنجرهٔ مستقل، میانبر دسکتاپ، به‌روزرسانی وب | کم — زیرساخت موجود | **انتخاب فعلی** |
| **Capacitor** | اسکلت `capacitor.config.json` هست؛ فروشگاه موبایل | متوسط | موبایل نیتیو آینده؛ جایگزین دسکتاپ exe نیست |
| **Tauri 2** | exe سبک، دسترسی OS | ساخت، امضا، توزیع، فروشگاه | فقط اگر PWA به API سیستم فایل/اتو‌استارت نیاز پیدا کرد |
| **Electron** | اکوسیستم بزرگ | سنگین‌تر از Tauri برای این محصول | آخرین گزینه |

---

## ۷) تست و پذیرش

- Playwright در ریپو نیست → فعلاً **تست‌های سبک Node** روی قرارداد توکن/پل/هوک size-class و اسنپ‌شات کلاس‌های پوسته؛ اگر بعداً e2e اضافه شد، اسکرین viewport در ۳۶۰/۷۶۸/۱۲۸۰.  
- سبز نگه داشتن: `lint` · `lint:design-tokens` · `test` · `build`.  
- چک بصری دستی/ایجنت در عرض‌های ممیزی پس از هر موج پوسته و نما.  
- RTL و `prefers-reduced-motion` در هر موج.

---

## ۸) نقشهٔ PRها (کوچک و جداگانه قابل‌ادغام)

قبل از هر PR: `git fetch origin main && rebase`. دست نزن به server routes و ساختار `docs/` ریپو. مستندات DS فقط در `design-system/` موجود.

| موج | محتوا | معیار پذیرش |
|---|---|---|
| **PR1** | توکن‌های breakpoint/size-class/rail/container در پل اپ + primitives چیدمان (`AppShell`, `useWindowSizeClass`, utilityهای `layout-*`) + تست قرارداد + به‌روزرسانی کوتاه `design-system/09-layout.md` در صورت نیاز هم‌ترازی | lint/token/test/build سبز؛ بدون تغییر بصری اجباری بزرگ |
| **PR2** | پوسته و ناوبری per size class (Bottom Nav فقط compact؛ Rail از medium؛ جابه‌جایی تب‌های هدر) | سوئیچ تمیز در md/lg؛ بدون رگرسیون لمسی موبایل |
| **PR3** | چیدمان نماها: Battlefield / Dashboard / Archives | چندستون مفید در expanded؛ بدون کشیدن موبایل |
| **PR4** | جزئیات PWA دسکتاپ (orientation، overlay، title، viewport zoom، shortcuts در صورت نیاز) | نصب/standalone منطقی؛ تست‌های pwa موجود سبز |
| **PR5** | باقی ممیزی: Admin dual-pane، Profile، افقی، container queries موضعی، میانبر کیبورد | بستن P0/P1 باز |

**هماهنگی:**  
- BA-21 مالک Dialog/Sheet/Toast — مصرف کن، دوباره نساز.  
- کارگران تقسیم `App.tsx` — پوسته را روی مرزهای جدید سوار کن؛ از conflict با splitهای در جریان بپرهیز؛ rebase مکرر.  
- مالک docs ریپو — ساختار `docs/` ریپو دست نخورده؛ این سند فقط در Agent Store.

---

## ۹) چک‌لیست پیش از هر PR این برنامه

- [ ] rebase روی آخرین `main`  
- [ ] بدون تغییر server routes  
- [ ] بدون تغییر ساختار پوشهٔ `docs/` ریپو  
- [ ] مصرف primitives حرکت در صورت روکش  
- [ ] RTL و safe-area  
- [ ] `(hover:hover)` / `pointer` در نظر گرفته شده  
- [ ] `lint` · `lint:design-tokens` · `test` · `build`  
- [ ] گزارش کوتاه فارسی به هماهنگ‌کننده پس از باز شدن PR  

---

**پایان سند.** اجرای موج ۱ (توکن + primitives چیدمان) بلافاصله پس از این مشخصات.
