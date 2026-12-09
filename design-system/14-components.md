# ۱۴. کامپوننت‌ها

## چه بخشی از کامپوننت زیرساخت است
| زیرساخت (اینجا) | محصول (بیرون) |
|---|---|
| آناتومی، گونه‌ها، اندازه‌ها | متن، داده، جای قرارگیری |
| همهٔ حالت‌ها و توکن هرکدام | منطق کسب‌وکار |
| رفتار صفحه‌کلید، ARIA، ناحیهٔ لمس | چیدمان صفحه |

## قراردادهای API (یکسان در همه)
- `variant`: سبک کنترل (`primary`، `secondary`، `ghost`، `inverse`، `danger`، `danger-bold`).
- `intent`: نیت (`neutral`، `brand`، `info`، `success`، `warning`، `danger`).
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
