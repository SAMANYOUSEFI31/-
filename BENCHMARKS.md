# بنچ‌مارک‌های قابل‌اندازه‌گیری و مرز سلیقه

> **آخرین هم‌ترازی:** ۲۹ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۲۰  
> این فایل کف قابل‌دفاع را از سلیقه جدا می‌کند. مقدار رنگ، فاصله و کامپوننت مال دیزاین‌سیستم است. رفتار صفحه مال `docs/current/` است. حذف کامل این فایل به‌خاطر حجم انجام نشد.

`AGENTS.md` برای قواعد عامل به همین فایل اشاره می‌کند. اگر این متن با سند SSOT فرق کند، سند SSOT مقدم است.

## کف قابل‌اندازه‌گیری

این بندها آزمون دارند یا عدد ثابت:

| کف | قاعده | منبع حقیقت |
| --- | --- | --- |
| سکوت ناوبری | جابه‌جایی روز، تب، سوایپ و اسکرول بی‌صداست. صدا فقط برای تعهد عمدی موجود می‌ماند. صدای چندسطحی تازه ساخته نمی‌شود. صدای تعهد موجود در این موج حذف نشد. | [`docs/current/ux-shell.md`](./docs/current/ux-shell.md) · [`docs/current/flows/03-battlefield-and-day.md`](./docs/current/flows/03-battlefield-and-day.md) |
| کنتراست WCAG 2.2 AA | متن حداقل ۴٫۵:۱؛ کنترل و مرز حداقل ۳:۱. مقدار از توکن می‌آید، نه از هگز این فایل. | [`design-system/03-color.md`](./design-system/03-color.md) · [`design-system/11-accessibility.md`](./design-system/11-accessibility.md) |
| زوم ۲۰۰٪ و بازچینی | بزرگ‌نمایی مجاز است. در عرض ۳۲۰px اسکرول افقی نباید محتوا را بشکند. | [`design-system/11-accessibility.md`](./design-system/11-accessibility.md) |
| هدف لمس | کنترل اصلی حداقل ۴۴px، یا ناحیهٔ نامرئی هم‌اندازه. | [`docs/current/ux-shell.md`](./docs/current/ux-shell.md) · [`design-system/11-accessibility.md`](./design-system/11-accessibility.md) |
| سوایپ جایگزین دارد | هر سوایپ روز یا تب دکمهٔ تک‌اشاره‌گر دارد. | [`docs/current/flows/03-battlefield-and-day.md`](./docs/current/flows/03-battlefield-and-day.md) |
| کیبورد | Tab به کنترل‌ها می‌رسد. میانبر ناوبری `Alt+رقم` است و هنگام تایپ در فیلد اجرا نمی‌شود. میانبر تک‌حرفی نیست. روی میدان، جهت افقی روز را عوض می‌کند. | [`docs/current/ux-shell.md`](./docs/current/ux-shell.md) |
| اجرای تیک روی up-event | تیک با `click` تمام می‌شود، نه با پایین آمدن اشاره‌گر. | [`docs/current/ux-shell.md`](./docs/current/ux-shell.md) |
| Undo کوتاه | پس از تیک خانه، بازگردانی حدود ۱۰ ثانیه روی همان صفحه هست. تاریخچهٔ Undo جلسه ساخته نمی‌شود. حقیقت روز عوض نمی‌شود. | [`docs/current/flows/03-battlefield-and-day.md`](./docs/current/flows/03-battlefield-and-day.md) |
| قفل اسکرول مودال | مودال اسکرول پس‌زمینه را قفل می‌کند و `Escape` بالاترین لایه را می‌بندد. | [`docs/current/ux-shell.md`](./docs/current/ux-shell.md) |
| توضیح بریده نشود | شرح کارت با `truncate` قطع نمی‌شود. | [`AGENTS.md`](./AGENTS.md) |
| رقم و RTL | ریشه `lang=fa` `dir=rtl` است. عدد نمایشی فارسی است. | [`docs/current/ux-shell.md`](./docs/current/ux-shell.md) |
| وضعیت فراتر از رنگ | روز تقویم و نقشه فقط با رنگ جدا نمی‌شوند. | [`docs/current/ux-shell.md`](./docs/current/ux-shell.md) |
| تمایز روز | ثبت‌نشده نشد نیست. روز ناقص کامل جعل نمی‌شود. | [`docs/current/domain-rules.md`](./docs/current/domain-rules.md) |
| خطای پایدار | شکست ماندگار فقط در Toast گذرا محو نمی‌شود. ورودی تایپ‌شده حفظ می‌شود. | [`docs/current/ux-shell.md`](./docs/current/ux-shell.md) |
| صداقت PWA | کانال وب یادآور آفلاین در تب Safari وعده نمی‌دهد. | [`docs/current/deployment-pwa.md`](./docs/current/deployment-pwa.md) |
| امنیت ورود | خطای ورود وجود حساب را جدا نمی‌گوید. | [`SECURITY.md`](./SECURITY.md) |

## سلیقه؛ مقام کف ندارد

این‌ها ظاهر یا استعاره بودند و دیگر کف اجباری نیستند:

- هگز تیرهٔ اجباری مثل `#09090b` یا کلاس‌های `zinc-*` / `amber-*`. مقدار رنگ فقط در [`design-system/tokens.json`](./design-system/tokens.json) است.
- نام ساز برای صداهای چندسطحی (هیوشیگی، کاسه، ناقوس، کاتانا). گسترش این صداها متوقف است.
- «فریز آبی»، «احکام دادگاه»، «دیوان». فریز در محصول نیست.
- متن شاعرانهٔ وضعیت خالی یا توست.
- اجبار تم تیره به‌عنوان هویت تغییرناپذیر. محصول فعلاً `color-scheme: dark` است چون توکن روشن آماده نیست. بازطراحی تم در این موج انجام نشد. کنتراست قابل‌اندازه‌گیری ماند.
- قانون «حداکثر دو برابر ارتفاع صفحه اسکرول». شغل صفحه در [`docs/current/ux-shell.md`](./docs/current/ux-shell.md) است.

## آنچه این فایل اجازه نمی‌دهد

- بازنویسی حقیقت روز برای زیباتر شدن بازخورد.
- افزودن AI، ویجت بومی، یا صدای چندسطحی تازه.
- تکرار مقدار توکن به‌جای لینک به دیزاین‌سیستم.
