# ۱۴. کامپوننت‌ها

## چه بخشی از کامپوننت زیرساخت است
| زیرساخت (اینجا) | محصول (بیرون) |
|---|---|
| آناتومی، گونه‌ها، اندازه‌ها | متن، داده، جای قرارگیری |
| همهٔ حالت‌ها و توکن هرکدام | منطق کسب‌وکار |
| رفتار صفحه‌کلید، ARIA، ناحیهٔ لمس | چیدمان صفحه |

## قراردادهای API (یکسان در همه)
- `variant`: سبک کنترل (`primary`، `secondary`، `ghost`، `inverse`، `danger`، `danger-bold`).
- `intent`: نیت (`neutral`، `brand`، `info`، `success`، `danger`؛ و برای Badge و Progress: `reward`، `streak`، `resolved`). `warning` منسوخ است.
- `emphasis`: `subtle` یا `bold`.
- `size`: `sm`، `md`، `lg` (کنترل‌هایی که اندازه دارند: Button، IconButton، TextField، Select).
- `error`: رشتهٔ پیام (نه فقط بولین). کامپوننت خودش `aria-invalid` و `aria-describedby` را وصل می‌کند. `hint` راهنمای زیر کنترل است.
- رویداد: کنترل‌های ساخته‌شده روی ورودی بومی (TextField، Textarea، Select، Checkbox، Switch، Slider) `onChange(event)` می‌دهند، مثل HTML. کنترل‌های ترکیبی (Tabs، RadioGroup، SegmentedControl، DatePicker، Pagination، Accordion) `onChange(value)` می‌دهند.
- عنصر تعاملی که مقصد دارد با `href` می‌شود `<a>` و بدون آن `<button>` (Button، Card، ListItem). کارت تعاملی دکمهٔ تو در توی نامعتبر نمی‌سازد.
- در حال انجام (`loading`): اندازه ثابت می‌ماند و `aria-busy` می‌گیرد.
- حالت‌ها با ویژگی‌های استاندارد (`disabled`، `checked`، `value`، `aria-*`). هر کامپوننت هم کنترل‌شده (`value` + `onChange`) و هم آزاد (`defaultValue`) کار می‌کند.
- `forceState`: فقط برای نمایش ایستای حالت در همین مستندات.

## فهرست (۳۷)
| گروه | کامپوننت‌ها |
|---|---|
| Actions | Button، IconButton، Link |
| Display | Icon، Badge، Tag، Avatar، Stat، List (+ ListItem) |
| Surfaces | Card، Divider |
| Data | Table، Progress |
| Forms | TextField، Textarea، Select، Checkbox، RadioGroup، Switch، Slider، OTPInput، DatePicker |
| Navigation | Tabs، SegmentedControl، Breadcrumb، Pagination، Accordion، BottomNav |
| Feedback | Alert، Toast (+ ToastProvider و useToast)، EmptyState، Spinner، Skeleton |
| Overlays | Tooltip، Popover، Menu، Dialog |

## رده‌ها
معیار: «دو محصول کاملاً متفاوت از برند، بدون تغییر معنا، به آن نیاز دارند؟» هر README در خط اول رده‌اش را دارد.

| رده | یعنی | کامپوننت‌ها |
|---|---|---|
| هسته | هر محصولی به آن نیاز دارد | Button، IconButton، Link، Icon، Badge، Card، Divider، List، TextField، Checkbox، RadioGroup، Switch، Alert، Toast، Dialog، Spinner، Tooltip |
| رایج | بیشتر محصولات | Avatar، Tag، Stat، Progress، Skeleton، EmptyState، Table، Textarea، Select، Tabs، SegmentedControl، Breadcrumb، Pagination، Slider، Accordion، Menu، Popover |
| تخصصی | فقط محصولی که بافتش را دارد | OTPInput (ورود پیامکی)، DatePicker (تقویم شمسی)، BottomNav (اپ موبایل) |

**آنچه عمداً نیست:** Combobox و جدول با مرتب‌سازی (منطقشان به داده و محصول بسته است)، AppBar و Sheet (چیدمان صفحه‌اند، نه کنترل). هر کدام با ورودی عمومی و نام بی‌طرف در صورت نیاز دوم اضافه می‌شود.

آنچه معنایش مال یک محصول است (مثل نمودار پیوستگی روزها) کامپوننت سیستم نیست و در همان محصول ساخته می‌شود؛ اگر الگوی عمومی داشت، با نام بی‌طرف و ورودی عمومی اضافه می‌شود.

ابزارهای همراه: `Calendar` (تقویم شمسی جدا از DatePicker)، `Radio` (رادیوی تکی)، `formatJalali`، `toFa` و `toLatinDigits`.

همه با React 18 ساخته شده‌اند (`window.Bushido`). `bundle.css` فقط توکن معنایی می‌خواند. تنها عدد ثابت در آن، `640px` درون شرط media است (= `breakpoint-sm`) که CSS اجازهٔ متغیر نمی‌دهد. هر پیش‌نمایش ماتریس حالت‌ها (ایستا، کنار هم) و نمونهٔ زنده دارد.

## قاعدهٔ افزودن کامپوننت
1. در دو محصول یا بیشتر تکرار شود، وگرنه الگوی محصول است.
2. فقط با توکن معنایی ساخته شود. اگر نقشی کم بود، اول به لایهٔ معنایی اضافه شود.
3. همهٔ حالت‌های بخش ۱۰، کف‌های بخش ۱۱، قراردادهای API بالا، و درستی در RTL و LTR.
4. README: کی، ورودی‌ها، حالت‌ها، دسترس‌پذیری، بایدها و نبایدها.

## الگوهای محصول بوشیدو (بیرون از ۳۷ کامپوننت)
این‌ها فقط در اپ بوشیدو تکرار شده‌اند، پس طبق قاعدهٔ بالا الگوی محصول‌اند، نه کامپوننت سیستم. ولی فقط از نقش‌های همین سیستم ساخته شده‌اند و تنها شکل مجاز همان کار در اپ هستند (تست `ds-patterns`).

| الگو | فایل | کی | قرارداد |
|---|---|---|---|
| `OverflowMenu` | `src/shared/components/overlay/OverflowMenu.tsx` | عمل‌های کم‌کاربرد یک ردیف («⋯») | `role="menu"` و `menuitem`؛ بالا/پایین، Home/End، Tab بستن؛ Esc و کلیک بیرون فقط بالاترین لایه را می‌بندند (پشتهٔ مودال)؛ `surface-overlay` + `shadow-overlay` + `layer-popover`؛ هر گزینه ≥ ۴۴px |
| `InlineNotice` | `src/shared/components/feedback/InlineNotice.tsx` | وضعیت نمای فعلی (روز آینده، تاریخچه، قفل پیش از شروع، بایگانی) | یک شکل برای همه؛ لحن `neutral` (پیش‌فرض؛ بایگانی و قفل هم خنثی‌اند)، `info`، `danger`، `success`؛ آیکون ثابت نیت؛ حداکثر یک عمل |
| `Disclosure` | `src/shared/components/layout/Disclosure.tsx` | بخش اختیاری که بسته شروع می‌شود | دکمه با `aria-expanded` و `aria-controls`؛ پنل با `id` پایدار؛ چرخش آیکون با حرکت کاهش‌پذیر |

### نقش‌های صفحه (ADR-039)

پل: `src/design-system/components/Roles.tsx`؛ شکل در `src/design-system/patterns.css`. صفحه کلاس ریشهٔ نقش را دستی نمی‌نویسد (گارد `design-language`)؛ فقط شیارهای محتوا مثل `ds-row-item__title` و `ds-due-card__actions` را پر می‌کند. کدام نقش در کدام **نوع صفحه** می‌آید در [ADR-039](../docs/decisions/039-design-language-by-page-type.md) §۱ است.

| نقش | جزء | قرارداد |
|---|---|---|
| سرتیتر بخش | `SectionHeader` | آیکون خنثی ۲۰ + عنوان ۱۶ پررنگ؛ `trailing` = شمارنده و حداکثر یک عمل `ghost`؛ ارتفاع ۴۴؛ `sticky` فقط برای فهرست بلندتر از یک صفحه |
| نشانهٔ وضعیت | `StatusMark` | `done` (سبز) / `missed` / `open` (خنثی)؛ یک نشانه در کاشی و ردیف |
| کاشی تیک‌خوردنی | `CheckTile` در `CheckTileGroup` | `aria-pressed`؛ تراشه، نام و نشانه در یک ردیف در همهٔ عرض‌ها؛ انجام = حاشیه و تراشهٔ سبز بی‌سایه؛ `readOnly` برای پیش‌نمایش خوانا؛ گروه با عرض ظرف یک، دو یا چهار ستون ([09-layout](./09-layout.md)) |
| کنترل نوار بالا | `.ds-hub-control` | چرخه، زنجیره، گذرنامه، حساب و مدیر در نوار بالای گوشی و ریل: بی‌پرکردن و بی‌حاشیه در حالت آرام، آیکون ۲۰، هاور فقط اشاره‌گر دقیق؛ زنجیرهٔ جاری فقط رنگ آیکون و عدد را می‌گیرد؛ `data-placement="rail"` همان فرم تمام‌عرض |
| قهرمان | `HeroPanel` | فقط صفحهٔ وضعیت؛ `role="status"` روی بدنه؛ `intent` خنثی/`success`/`reward`؛ تصویر `aria-hidden` |
| فهرست | `List` + `ListRow` (`featured`) + `RowButton layout="item"` | همه درون یک `Card`؛ ردیف ویژه `surface-nested` + یک `Badge`؛ عمل‌های کناری (ستاره، «⋯») هم‌سطح ردیف، نه روی آن |
| کارت سررسید | `DueCard` | آیکون، عنوان، متا، یک خط توضیح، پاسخ‌ها `secondary`؛ «بعداً» فقط X سرتیتر |
| اعلان نما | `InlineNotice` | `.ds-notice` با `data-tone`؛ عمل در ظرف باریک تمام‌عرض |
| سرتیتر صفحه | `PageHeader` | فقط صفحهٔ فهرست، جزئیات و تنظیمات (الف۲)؛ عنوان صفحه، یک خط زیرتیتر، «بازگشت» اختیاری، حداکثر یک یا دو عمل `ghost`؛ بی‌آیکون تزئینی |
| آناتومی دیالوگ | `DialogHeader` + `DialogBody` + `DialogActions` (`Panel.tsx`) | سرتیتر: آیکون خنثی، عنوان، یک خط توضیح، X اختیاری. پایین: اقدام اصلی **اول** (راست در RTL)، «انصراف/بازگشت» `ghost`. محتوای تزئینی سرتیتر (مثل نوار غروب مرور) فقط از شیار `visual` |
| تأیید | `ConfirmDialog` (`src/shared/components/overlay/ConfirmDialog.tsx`) | تنها راه تأیید کار برگشت‌ناپذیر؛ `tone="danger"` = `alertdialog` و فوکوس اول روی «انصراف» |
| منظره | `Landscape` + `SeasonTrail` (`src/shared/components/scene/`) | یک صحنهٔ مشترک برای همهٔ لحظه‌های امضا (`moment`: روز، پیش از طلوع، غروب)؛ `surface` رنگ مه را با سطح زیرین یکی می‌کند؛ `fit="corner"` در قهرمان، `fit="band"` در نوار سرتیتر دیالوگ؛ همیشه `aria-hidden` |
| خانهٔ روز | `.ds-day-cell` با `data-state` | یک شکل در نقشهٔ مسیر و در ردیف روزهای سوابق (تراشهٔ `ds-row-item__chip`)؛ وضعیت با رنگ **و** شکل (نقطه، خط‌چین) |
| پیش‌نمایش تصویر | `.ds-story-preview` (`--pending`) | تصویر ساخته‌شده روی دستگاه (کارت فصل ۹:۱۶) در دیالوگ: نسبت ۹/۱۶، ارتفاع `min(56dvh, 40rem)`، گردی ظرف، حاشیهٔ نازک؛ تا آماده شدن همان قاب خالی (`--pending`) تا چیدمان نپرد (الف۳) |

تکمیل پل در همین گام: `Progress` نام دسترس‌پذیر (`aria-label`) و نوار پله‌ای (`segments`) گرفت؛ `OverflowMenu` با `placement="auto"` (پیش‌فرض) وقتی ماشه در ۴۰٪ پایین پنجره است رو به بالا باز می‌شود؛ `Disclosure` حالت کنترل‌شده (`open`/`onOpenChange`) دارد.

### یک نقش، یک فرم در اپ

صفحه ترتیب محتوا، عرض آزاد، محل کنترل و داده را تعیین می‌کند؛ [پل React](../src/design-system/components/) و [قواعد نمایش](../src/design-system/patterns.css) صاحب شکل، حالت و [تراکم](./09-layout.md) هستند. گزینه‌های بستهٔ مستقل مثل `size` مجوز تغییر دکمهٔ محصول نیستند. برای یک کاربرد تازه ابتدا ببین معنای عمل عوض شده یا فقط جا کم است. در حالت دوم چیدمان را بشکن؛ دکمه را کوچک نکن.

| نقش | استفاده کن | نساز |
|---|---|---|
| اقدام، پیوند | `Button` با `variant`؛ فقط یک `primary` در زمینهٔ فعال؛ برای مقصد بیرونی `ButtonLink`. عمل اصلی بدون سایه، با گردی کنترل، برچسب پررنگ و آیکون هم‌اندازه در همهٔ صفحه‌ها | `size`، سایه، گرادیان، گردی، فونت، فاصلهٔ درونی یا انیمیشن محلی؛ دکمهٔ اصلی برای نشان دادن انتخاب |
| انتخاب و ردیف | `OptionButton` برای `chip/day/tab/tile`، `RowButton` برای `row/detail/inline/menu`، `CardButton` برای باز کردن یک مقصد | رنگ دستی برای انتخاب، دکمهٔ درون دکمه یا hover روی محتوای ایستا |
| قاب و نشان | `Card` سطح اصلی با یک حاشیه؛ `nested` برای سطح داخلی بدون کادر و `flush` برای محتوای لب‌به‌لب؛ `Badge` غیرتعاملی با نیت داده | لایه‌های حاشیه‌دار تو در تو، خواندن رنگ از نام صفحه، نشان به‌جای کنترل |
| ورود و بازخورد | `TextField`، `TextArea`، `SelectField`؛ `EmptyState` برای شروع خالی، `InlineNotice` برای وضعیت، `Spinner` یا `ViewLoadingSkeleton` برای انتظار | جایگزینی برچسب با placeholder، خطای صرفاً رنگی، نمایش صفر به‌جای بارگذاری |
| پنجره و منو | `Dialog` و `Sheet` با بدنهٔ اسکرول‌شونده، دستهٔ عمل و عنوان مشترک؛ `OverflowMenu` با ردیف `menu`؛ سایهٔ overlay فقط برای سطح شناور | پنجرهٔ مطلق محلی، اسکرول زمینه یا از دست رفتن فوکوس پس از بستن |
| صفحه و نماد | `ds-page-stack`، `ds-page-title`، `ds-section-title` و `ds-section-icon`؛ فاصلهٔ درون گروه کمتر از فاصلهٔ دو بخش و متن چندخطی خنثی، از آغاز سطر | تیتر بخش با رنگ وضعیت، فاصلهٔ مخصوص هر صفحه، بریدن توضیح با سه‌نقطه |

**حالت‌ها بر اساس معنا:** پیش‌فرض با سطح و حاشیهٔ نقش؛ هاور فقط برای عمل؛ فشار با حرکت توکن‌شده و بدون جابه‌جایی همسایه؛ فوکوس کیبورد با حلقهٔ خنثی. `disabled` عمل را متوقف می‌کند؛ در `loading` اندازه و نام دکمه می‌ماند و نشانگر روی محتوا می‌آید (`aria-busy`). خطای ورودی با `aria-invalid` و توضیح مرتبط، خطای عمل با پیام و راه اصلاح. انتخاب از `aria-checked`، `aria-pressed`، `aria-selected` یا `aria-current` خوانده می‌شود، نه کلاس رنگ. برای حرکت کاهش‌یافته بازخورد بصری بدون اتکا به حرکت باقی می‌ماند. نشان ایستا حالت فشرده و دکمهٔ ارسال حالت انتخاب ندارد.

### قراردادهای کلاس محصول (آینهٔ کامپوننت‌های همین سیستم)
از ADR-036 صفحه‌های اپ این کلاس‌ها را مستقیم نمی‌نویسند: کامپوننت‌های React پل (`Button`، `OptionButton`، `RowButton`، `CardButton`، `ButtonLink`، `TextField`، `TextArea`، `SelectField`) آن‌ها را اعمال می‌کنند. برای اینکه ظاهر و رفتار با سیستم یکی بماند، هر کنترل یکی از این کلاس‌ها را دارد. هرکدام همان توکن‌های کامپوننت DS را می‌خوانند ([ADR-034](../docs/decisions/034-one-interaction-language.md)):

| کلاس | آینهٔ | حالت‌ها |
|---|---|---|
| `btn-contract-{primary,secondary,ghost,inverse,danger,danger-subtle,danger-ghost}` | Button | هاور با لایهٔ حالت، فشردن `scale-press`، غیرفعال، ناحیهٔ لمس ۴۴ |
| `btn-contract-icon` | IconButton | همان، بی‌پس‌زمینه |
| `btn-contract-link` (`is-quiet`) | Link | زیرخط در هاور، رنگ خنثی |
| `option-contract` | SegmentedControl · Tag انتخابی | انتخاب = `bg-selected` + `border-selected`، فقط از ARIA یا `.is-selected` |
| `card-link-contract` (`is-nested`) | Card تعاملی | هاور = لایهٔ حالت و `border-input-hover` |
| `row-contract` | ردیف List · Accordion | هاور = لایهٔ حالت، انتخاب = `bg-selected` |
| `field-contract` | TextField · Textarea · Select | هاور، فوکوس، `aria-invalid`، غیرفعال، فقط‌خواندنی؛ متن ۱۶px |

نگاشت نیت به کلاس فقط در `src/shared/ui/intent.ts` است؛ داده (`intent: 'reward'`) فام نمی‌گوید.
