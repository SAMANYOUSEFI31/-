# ۳. رنگ

## نیت، نه شغل
هر رنگ یک **نیت** دارد، یعنی معنایی که در هر محصولی ثابت است. کاربرد هر محصول بعداً به یکی از نیت‌ها نگاشت می‌شود: «ظرفیت رو به اتمام» ← `warning`، «پرداخت تأیید شد» ← `success`.

| نیت | معنا | فام | سؤال |
|---|---|---|---|
| `neutral` | ساختار و محتوا (۹۰٪) | zinc | — |
| `brand` | تأکید هویتی و اقدام اصلی | crimson | «مهم‌ترین کار اینجا چیست؟» |
| `danger` | شکست، خطر، عمل مخرب | vermilion | «چیزی خراب شد یا خراب می‌شود؟» |
| `warning` | نیاز به توجه | amber | «اگر کاری نکنم مشکل می‌شود؟» |
| `success` | انجام شد | emerald | «درست پیش رفت؟» |
| `info` | پیام خنثی سیستم | sky | «چیزی هست که بدانم؟» |

**دو محور جدا:** `neutral` و `brand` محور **تأکید**اند (چقدر مهم). چهار نیت دیگر محور **بازخورد**اند (چه اتفاقی افتاد). یک عنصر هرگز هم‌زمان هر دو نیست.

## سرخ برند در برابر رنگ خطا
حدود ۸٪ مردان کوررنگی قرمز-سبز دارند. پس فقط عوض‌کردن فام کافی نیست. بوشیدو چهار لایهٔ تمایز دارد:

| لایه | قاعده |
|---|---|
| ۱. شکل | هر وضعیت آیکون ثابت دارد (خطا = هشت‌ضلعی، هشدار = مثلث، موفقیت = تیک در دایره، اطلاع = i) و برچسب متنی |
| ۲. شیوهٔ حضور | برند به‌صورت **پر** و فوکوس می‌آید. خطا به‌صورت **متن، آیکون و زمینهٔ ملایم**. `danger-bold` فقط در دیالوگ تأیید، جایی که دکمهٔ برند نیست |
| ۳. جای حضور | خطا کنار چیز خراب‌شده می‌آید، برند روی عمل |
| ۴. فام | خطا شنگرف است (`vermilion`، فام ۳۲ تا ۴۵)، دور از سرخ برند (فام ۱۳ تا ۱۸). لینک هم خنثی است، نه سرخ |

| فاصلهٔ رنگ (OKLab × ۱۰۰؛ آستانهٔ تشخیص ≈ ۲) | قرمز معمولی (red) | شنگرف |
|---|---|---|
| پر ۶۰۰ در برابر برند ۶۰۰ | ۳٫۹ | ۶٫۳ |
| متن ۴۰۰ در برابر برند ۴۰۰ | ۲٫۷ | ۸٫۳ |
| متن روشن ۳۰۰ در برابر ۳۰۰ | ۱٫۵ | ۶٫۲ |
| خطا در برابر هشدار (۴۰۰) | — | ۱۸٫۰ |

در شبیه‌سازی دوتراننوپی (Machado 2009) فاصلهٔ پرها حدود ۳٫۹ می‌ماند. پس لایه‌های ۱ تا ۳ الزامی‌اند، نه تزئینی.

## پایه: شش طیف
| طیف | فام OKLCH | ساخت |
|---|---|---|
| `neutral` | ۲۸۶ | zinc؛ سه پلهٔ تنظیم‌شده برای کنتراست: `350` (متن توضیحی)، `450` (کم‌رنگ‌ترین متن)، `500` (کادر ورودی)؛ و `925` (سطح برآمده) |
| `crimson` | ۱۳ تا ۱۸ | rose استاندارد؛ لنگر هویت `crimson-600` = `#e11d48` |
| `vermilion` | ۴۵ (روشن) تا ۳۲ (تیره) | ساخته‌شده در OKLCH با روشنایی و غلظت طیف red؛ پلهٔ ۴۰۰ برای کنتراست روی همهٔ زمینه‌ها تنظیم شده |
| `amber`، `emerald`، `sky` | ۷۰ تا ۸۵ · ۱۶۳ · ۲۳۳ | طیف‌های استاندارد؛ آبی عمومی (blue و indigo) در سیستم نیست |

**نقش ثابت پله‌ها:** ۳۰۰ متن روشن · ۴۰۰ متن و آیکون، و پر برای فام‌های روشن · ۵۰۰ هاور فام‌های روشن · ۶۰۰ پر فام‌های تیره · ۷۰۰ هاور · ۸۰۰ فشرده · ۵۰ تا ۲۰۰ تکمیل طیف (در تم تیره استفاده نمی‌شود).

**شفاف‌ها:** خنثی `white-a8/12/16/24`، پرده `neutral-950-a88`، هر فام `-a12/16/24/40` (ملایم، هاور ملایم، فشردهٔ ملایم، لبهٔ ملایم). هیچ شفاف بی‌مصرفی در سیستم نیست.

## معنایی
**سطح‌ها:** `surface-page` (۰) ← `surface-raised` (۱، کارت) ← `surface-overlay` (۲، دیالوگ و منو). `surface-sunken` فقط درون سطح برآمده یا شناور است.

**پرکردن (`bg-*`):**
| | ملایم | پر | متن روی پر |
|---|---|---|---|
| neutral | `white-a8` | `neutral-100` | `text-on-neutral` |
| brand | crimson ۱۲٪ | `crimson-600` | `text-on-brand` (سفید) |
| danger | vermilion ۱۲٪ | `vermilion-600` | `text-on-danger` (سفید) |
| warning | amber ۱۲٪ | `amber-400` | `text-on-warning` (جوهر) |
| success | emerald ۱۲٪ | `emerald-400` | `text-on-success` (جوهر) |
| info | sky ۱۲٪ | `sky-400` | `text-on-info` (جوهر) |

هر کدام `-hover` و `-pressed` دارند. کمکی‌ها: `bg-input`، `bg-selected` (+ hover)، `bg-disabled`، `bg-skeleton`، `bg-scrim`، `bg-selection`. عنصر بی‌پرکردن با `interaction-hover` و `interaction-pressed` واکنش می‌دهد.

**متن:** `text-default` > `text-subtle` > `text-subtlest` > `text-disabled`؛ `text-link` (+ hover)؛ `text-{نیت}`؛ `text-on-{نیت}`.
**آیکون:** `icon-default`، `icon-subtle`، `icon-disabled`، `icon-on-neutral`، `icon-{نیت}`.
**کادر:** تزئینی (`border-subtle` < `border-default` < `border-default-hover` < `border-bold`) و معنادار (`border-input` و hover، `border-focus`، `border-selected`، `border-{نیت}`)؛ `border-{نیت}-subtle` لبهٔ ظرف ملایم است.
**نمودار:** `chart-categorical-1..5`، `chart-sequential-0..4` (بخش ۱۳).

## کنتراست: ۴۹۶ جفت، همه قبول
هر متن، آیکون و کادر معنادار روی **۱۸ زمینه** سنجیده شده: سه سطح، و پنج پرکردن تعاملی (`bg-neutral-subtle`، hover آن، `bg-selected`، `bg-input`، `interaction-hover`) روی هر سه سطح. به‌علاوهٔ هر متن نیت روی زمینهٔ ملایم خودش، و هر `text-on-*` روی هر سه حالت پرش. فرمول WCAG، با ترکیب واقعی رنگ‌های شفاف.

| توکن | کمترین کنتراست | بدترین زمینه | لازم |
|---|---|---|---|
| `text-default` | ۱۱٫۳:۱ | `bg-selected/surface-overlay` | ۴٫۵:۱ |
| `text-subtle` | ۶٫۶۷:۱ | `bg-selected/surface-overlay` | ۴٫۵:۱ |
| `text-subtlest` | ۴٫۵۷:۱ | `bg-selected/surface-overlay` | ۴٫۵:۱ |
| `text-link` | ۱۱٫۳:۱ | `bg-selected/surface-overlay` | ۴٫۵:۱ |
| `text-brand` | ۴٫۶۲:۱ | `bg-selected/surface-overlay` | ۴٫۵:۱ |
| `text-danger` | ۴٫۵۸:۱ | `bg-selected/surface-overlay` | ۴٫۵:۱ |
| `text-warning` | ۸٫۶۲:۱ | `bg-selected/surface-overlay` | ۴٫۵:۱ |
| `text-success` | ۸٫۱۵:۱ | `bg-selected/surface-overlay` | ۴٫۵:۱ |
| `text-info` | ۷٫۴۵:۱ | `bg-selected/surface-overlay` | ۴٫۵:۱ |
| `icon-default` | ۱۱٫۳:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `icon-subtle` | ۴٫۸۵:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `icon-brand` | ۳٫۳۸:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `icon-danger` | ۴٫۵۸:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `icon-warning` | ۷٫۴۴:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `icon-success` | ۶٫۴۶:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `icon-info` | ۵٫۸:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `border-input` | ۳٫۰۵:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `border-focus` | ۳٫۳۸:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `border-selected` | ۱۱٫۳:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `border-danger` | ۴٫۵۸:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `border-brand` | ۳٫۳۸:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `border-success` | ۶٫۴۶:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `border-warning` | ۷٫۴۴:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `border-info` | ۵٫۸:۱ | `bg-selected/surface-overlay` | ۳:۱ |
| `text-on-danger` | ۴٫۸:۱ | `bg-danger-bold` | ۴٫۵:۱ |
| `text-on-warning` | ۶٫۲۴:۱ | `bg-warning-bold-pressed` | ۴٫۵:۱ |
| `text-on-success` | ۵٫۲۸:۱ | `bg-success-bold-pressed` | ۴٫۵:۱ |
| `text-on-info` | ۴٫۸۶:۱ | `bg-info-bold-pressed` | ۴٫۵:۱ |
| `text-on-brand` | ۴٫۷:۱ | `bg-brand-bold` | ۴٫۵:۱ |
| `text-on-neutral` | ۱۳٫۴۶:۱ | `bg-neutral-bold-pressed` | ۴٫۵:۱ |

کادرهای تزئینی (`border-subtle`، `border-default`) عمداً زیر ۳:۱ هستند. هیچ کنترلی فقط با آن‌ها شناخته نمی‌شود.

## قواعد
- متن رنگی همیشه `text-{نیت}`. پر رنگی همیشه با `text-on-{نیت}`.
- رنگ هرگز تنها حامل معنا نیست.
- یک دکمهٔ `primary` در هر نما. دکمهٔ پر دوم `inverse` یا `secondary` است.
- `bg-neutral-bold` تنها سطح روشن است: تول‌تیپ، دکمهٔ `inverse`، Badge پررنگ خنثی. هرگز بلوک بزرگ.
