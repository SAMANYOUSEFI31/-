# سیستم طراحی در اپ بوشیدو (لایهٔ محصول)

> **مقدارها و قواعد پایه اینجا نیستند.** همهٔ رنگ‌ها، اندازه‌ها، سایه‌ها، لایه‌ها و کامپوننت‌ها فقط در [`design-system/`](./design-system/README.md) هستند و تنها منبع مقدار [`design-system/tokens.json`](./design-system/tokens.json) است. این سند فقط می‌گوید اپ **چگونه** از آن استفاده می‌کند. تصمیم: [ADR-033](./docs/decisions/033-design-system-v6-single-source.md). نسخهٔ قدیمی این سند (۳٫۰) در [`docs/archive/DESIGN_SYSTEM-v3.md`](./docs/archive/DESIGN_SYSTEM-v3.md) است و منبع حقیقت نیست.

## ۱. زنجیرهٔ منبع
```
design-system/tokens.json ──(npm run tokens:build)──▶ design-system/tokens.css
        │                                                   │
        └──▶ pack-for-ai-studio/ (کپی برای ابزارهای طراحی)   ▼
                                     src/styles/tokens.css (لایهٔ محصول: فقط کلاس‌های نقشی)
                                                            ▼
                                     کامپوننت‌ها و صفحه‌های src/
```
لایهٔ محصول هیچ مقدار، رنگ خام یا نام توکن DS را دوباره تعریف نمی‌کند؛ فقط کلاس‌هایی می‌سازد که یک نقش DS را می‌خوانند. Guardها: بخش ۶.

## ۲. مفهوم محصول ← نیت
| مفهوم در بوشیدو | نیت | آیکون ثابت |
|---|---|---|
| روز پیشرو (روز استاندارد + انجام «مأموریت امروز»)، «مأموریت امروز»، شمار روزهای پیشرو، اشتراک ویژه (VIP) | `reward` | `Award` / `Star` |
| روز استاندارد، انجام شد، ذخیره شد | `success` | `CheckCircle2` |
| رگهٔ بی‌وقفه و رکوردش | `streak` | `Flame` |
| روز ناقص، قفل، شکست، عمل مخرب، همگام‌سازی ناموفق | `danger` | `OctagonAlert` / `XCircle` |
| کالبدشکافی بسته‌شده | `resolved` | `ShieldCheck` |
| پیام سیستم، حالت نمونه، «ذخیرهٔ محلی» | `info` | `Info` |
| تنها اقدام اصلی هر نما (شروع چرخه، ثبت) | `brand` | — |
| بقیه: انتخاب (تب، ناوبری، گزینه)، لینک، فوکوس، لودر، بایگانی، قفل پیش از شروع، رگهٔ صفر، تیتر بخش | خنثی | آیکون خنثی |

- **سه‌گانهٔ انضباط** (رگه، روزهای استاندارد، امتیاز کل) در همهٔ جاها همان آیکون و نیت را دارد.
- **سه‌گانهٔ گرم** (`danger`، `streak`، `reward`) همیشه آیکون و کلمه دارد؛ فقط رنگ کافی نیست.
- **پیش‌فرض رنگ نمی‌گیرد:** فقط استثنا رنگی است (رگهٔ صفر خنثی است، بایگانی خنثی است).
- **Toast:** فقط `success`، `error` (نیت danger) و `info`. نوع «هشدار» وجود ندارد: «شکست یا برگشت» ← `error`، «در دستگاه ذخیره شد و بعداً همگام می‌شود» ← `info`.
- داده نیت می‌گوید، نه فام (`intent: 'reward'`). نگاشت نیت به کلاس فقط در [`src/shared/ui/intent.ts`](./src/shared/ui/intent.ts).

## ۳. واژگان کلاس‌های محصول
همه در [`src/styles/tokens.css`](./src/styles/tokens.css):

| گروه | کلاس‌ها | نقش DS |
|---|---|---|
| سطح | `surface-z0` · `surface-z1` · `surface-z2` · `surface-z3` · `surface-shell` | page · raised · nested · overlay · chrome |
| متن | `text-role-primary` · `-secondary` · `-muted` · `-disabled` | text-default · subtle · subtlest · disabled |
| نیت | `text-{نیت}` · `bg-{نیت}-subtle` · `bg-{نیت}-bold` · `border-{نیت}[-subtle]` · `icon-{نیت}` | هفت نیت بخش ۲ |
| انتخاب | `bg-selected` | bg-selected |
| کادر | `border-standard` (ظرف) · `border-control` (کنترل) · `divide-subtle`؛ با `border-t/-b/-s/-e/-x/-y` فقط همان سمت (خط جداکننده)؛ پسوند شفافیت (`/40`) وجود ندارد | border-subtle · border-default |
| گردی | `radius-indicator` · `radius-control-sm` · `radius-control` · `radius-container` · `radius-overlay` · `radius-pill` | DS 06-shape |
| سایه | `shadow-raised` · `shadow-overlay` | DS 07 |
| لایه | `layer-raised` · `layer-sticky` · `layer-dropdown` · `layer-dialog` · `layer-popover` · `layer-toast` · `layer-skip-link` | DS 07 (نقش هرکدام همان‌جا) |
| کامپوننت React (ADR-036) | صفحه‌ها فقط این‌ها را رندر می‌کنند، نه کلاس قرارداد را: `Button variant=…` · `OptionButton` · `RowButton` · `CardButton` · `ButtonLink` · `TextField` · `TextArea` · `SelectField` از `src/design-system` | پل React بالای کلاس‌های پایین |
| دکمه | `btn-contract-primary` · `-secondary` · `-ghost` · `-inverse` · `-mastery` (reward) · `-danger` · `-danger-subtle` · `-danger-ghost` | DS 14 Button؛ ناحیهٔ لمس ۴۴ با `::after` |
| دکمهٔ آیکونی و لینک | `btn-contract-icon` · `btn-contract-link` (`is-quiet` برای لینک کم‌رنگ) | DS IconButton · Link |
| گزینه | `option-contract`: چیپ، انتخابگر روز، گزینهٔ رادیویی کارتی؛ انتخاب فقط از `aria-pressed`/`aria-checked`/`aria-current`/`aria-selected` یا `.is-selected` (خنثی) | DS SegmentedControl · Tag انتخابی |
| کارت و ردیف تعاملی | `card-link-contract` (`is-nested` درون کارت) · `row-contract` | DS Card تعاملی · ردیف List/Accordion |
| فیلد | `field-contract` برای هر `input`/`textarea`/`select`: متن ۱۶px (بی‌زوم iOS)، خطا با `aria-invalid`، ابزار چیدمان روی آن کار می‌کند | DS TextField · Textarea · Select |
| فوکوس | `focus-ring-neutral` · `focus-ring-tactical` | border-focus (خنثی) |
| عدد | `font-mono` | Vazirmatn + `tabular-nums` (نه قلم تک‌فاصله) |
| سطح و بازخورد | `Card` · `Badge` · `EmptyState` · `Spinner` | [نقش و حالت](./design-system/14-components.md#یک-نقش-یک-فرم-در-اپ) و [تراکم](./design-system/09-layout.md) |

هر `<button>` و هر فیلد بیرون از پل DS باید یکی از قراردادهای بالا را داشته باشد (ADR-034؛ تست `ds-patterns`). رنگ معنایی فقط برای وضعیت است: مبلغ، شمارش، سطح دسترسی و گزینهٔ قابل‌انتخاب خنثی‌اند.

کلاسی که در این جدول و در `tokens.css` نیست، وجود ندارد: Tailwind کلاس ناشناخته را بی‌صدا دور می‌اندازد، پس Guard آن را می‌گیرد.

## ۴. الگوهای مشترک
- `OverflowMenu` برای «⋯» ردیف، `InlineNotice` برای وضعیت نما، `Disclosure` برای بخش بازشونده. قرارداد هرکدام: [design-system/14-components.md](./design-system/14-components.md#الگوهای-محصول-بوشیدو-بیرون-از-۳۷-کامپوننت).
- قراردادها فقط از پل [`src/design-system/`](./src/design-system/) می‌آیند؛ هندسه در `patterns.css` و حالت‌ها در `src/styles/tokens.css` هستند. صفحه از جمله پرداخت فقط جای کنترل را می‌چیند؛ برای تغییرِ یک نقش، خود پل را تغییر بده ([ADR-037](./docs/decisions/037-native-responsive-design-language.md)).

## ۵. قواعد چیدمان و حالت در اپ
- یک ستون محتوا (`--layout-page-max`)، فاصلهٔ سیال کناره، Container Query برای کارت‌ها (ADR-030، ADR-032؛ جزئیات در [docs/current/ux-shell.md](./docs/current/ux-shell.md)).
- کف متن ۱۲px؛ متن رابط ثابت rem؛ فقط `text-2xl` و بزرگ‌تر سیال ([design-system/04-typography.md](./design-system/04-typography.md#در-اپ-لایهٔ-محصول)).
- هدف لمسی ≥ ۴۴px؛ کنترل کوچک با ناحیهٔ لمس نامرئی.
- کارت تودرتو نه: گروه درون کارت `surface-z2`، نه کادر دوم.
- Escape و Back فقط بالاترین لایه را می‌بندند (پشتهٔ مودال).
- فاصله فقط روی مقیاس ۴px؛ نیم‌پله (`gap-1.5`، `p-2.5`) وجود ندارد ([design-system/05-space-sizing.md](./design-system/05-space-sizing.md#در-اپ-لایهٔ-محصول)).
- مودال با باز شدن فقط فیلد اجباری را فوکوس می‌کند؛ وگرنه خود دیالوگ (ADR-034 §۵).

## ۶. Guardها
| دستور | چه چیزی |
|---|---|
| `npm run lint:design-tokens` | منبع واحد، کنتراست ۸۰۰ جفت، رنگ خام و بازتعریف ممنوع، `var()` بی‌تعریف، نام `warning` منسوخ، کلاس نقشی بی‌تعریف یا با پسوند شفافیت |
| `npm run lint:design` | ratchet الگوهای ممنوع با پایهٔ [`docs/design/guards/baseline.json`](./docs/design/guards/baseline.json)؛ پوشه‌های پاک‌شده صفر |
| `tests/contracts/design-tokens-system.test.ts` · `ds-patterns.test.ts` · `responsive-system.test.ts` · `window-size-class.test.ts` · `design-language.test.ts` | در `npm test`؛ از جمله تطابق شکست‌های CSS و رفتار، و منع پوستهٔ محلی در JSX |

بدهی‌های ثبت‌شده (باقی ویژگی‌های فیزیکی، `!important`، مهاجرت کد به پل React؛ نیم‌پله و دکمه/فیلد دست‌ساز در ADR-034 بسته شد): [ADR-033 §ی](./docs/decisions/033-design-system-v6-single-source.md) و [docs/design/ds-gaps.md](./docs/design/ds-gaps.md).
