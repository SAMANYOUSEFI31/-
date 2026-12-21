# ADR-036 — صفحه‌ها فقط کامپوننت React پل را می‌خوانند و لایهٔ محصول `!important` ندارد

- **وضعیت:** پذیرفته (سپرده به Claude، ۲۴ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۱۵؛ موج سوم، بخش دوم)
- **بر پایهٔ:** [ADR-033](./033-design-system-v6-single-source.md) بند بدهی‌ها، [ADR-034](./034-one-interaction-language.md) بخش «خارج از دامنه»، [ADR-035](./035-logical-properties-and-token-utilities.md)
- **دامنه:** ۲۵۴ دکمه و فیلد در ۶۴ فایل `src/**` (در آن زمان جز `PaymentModal`؛ استثنا در [ADR-037](./037-native-responsive-design-language.md) لغو شد).

## تصمیم

1. **یک کامپوننت برای هر نقش، کلاس قرارداد فقط داخل پل.** `Button` (با `variant`: primary، secondary، ghost، inverse، danger، danger-subtle، danger-ghost، mastery، icon، link)، `OptionButton`، `RowButton`، `CardButton`، `ButtonLink`، `TextField`، `TextArea` و `SelectField` در `src/design-system/` کلاس `btn-contract-*`، `option-contract`، `row-contract`، `card-link-contract` و `field-contract` را اعمال می‌کنند. صفحه‌ها این رشته‌ها را نمی‌نویسند. دلیل: تغییر قرارداد یک ویرایش است و گارد می‌تواند کلاس خام را ممنوع کند. پیش‌تر دو زبان در یک کارت بود (`Button` با `bsh-btn` کنار دکمه‌های `btn-contract-*`).
2. **`Button` همان قرارداد دکمه را می‌خواند، نه `bsh-btn`.** انتخاب `size` توسط فراخواننده در [ADR-037](./037-native-responsive-design-language.md) با اندازهٔ واحد مبتنی بر نقش و تراکم جایگزین شد. `type` پیش‌فرض `button` است؛ هر دکمهٔ بی‌`type` درون `<form>` در مهاجرت صریحاً `type="submit"` گرفت تا رفتار فرم نماند.
3. **مهاجرت با codemod روی AST، نه دست.** فقط جایی که نشانهٔ قرارداد در رشتهٔ ایستا بود تبدیل شد؛ ده مورد شرطی (تب‌ها، فیلتر ادمین، دکمهٔ حذف چرخه) دستی به `variant={شرط ? … : …}` رفت. `INLINE_NOTICE_ACTION_CLASS` به کامپوننت `InlineNoticeAction` تبدیل شد.
4. **`!important` از `src/styles/tokens.css` صفر شد (۲۸۸ مورد).** لایهٔ محصول بدون لایهٔ CSS است و از ابزارهای Tailwind (در `@layer utilities`) به ترتیب آبشار جلوتر است؛ زور لازم نبود. در `src/index.css` فقط داخل `forced-colors`، `prefers-contrast`، `prefers-reduced-motion` و پتوی اسکرول‌بار نشانگر درشت (`pointer: coarse`) می‌ماند، چون آنجا قصد «بر هر قاعده‌ای غلبه کن» است.
5. **گارد:** `tests/contracts/ds-patterns.test.ts` کلاس قرارداد خام را بیرون از `src/design-system/` ممنوع می‌کند و هر `input/textarea/select` خام (جز checkbox، radio، hidden، file) را خطا می‌گیرد. `tests/contracts/ds-no-important.test.ts` صفر بودن `!important` در `tokens.css` و محدودیت `index.css` را قفل می‌کند.

## رد شد

- **قرار دادن قراردادها در `@layer components` و حذف زور از آنجا:** ابزارهای فراخواننده (`bg-*`) می‌توانستند قرارداد را بشکنند، یعنی همان رانشی که قرارداد جلویش را می‌گیرد.
- **یک کامپوننت `Pressable` عمومی با `kind`:** نام‌ها نقش را نمی‌گفتند و `variant` دکمه را با انتخاب و ردیف قاطی می‌کرد.

## نتیجه و راستی‌آزمایی

`tsc`، `npm test` (۱۵۹۷ تست)، `lint:design`، `lint:design-tokens`، `docs:check-links` و build سبزند. اسکرین‌شات ۳۹۰ و ۱۲۸۰ از شش صفحه (نبرد، فرمان، اهداف، بیشتر، بایگانی، پروفایل) پیش و پس از مهاجرت و حذف `!important`: بدون تفاوت پیکسلی جز عددهای در حال شمارش.

چه چیز راستی‌آزمایی نشد: حالت‌های هاور، فشرده، غیرفعال و فوکوس، و مودال‌های ورود، کالبدشکافی، تنظیمات چرخه و ادمین در اسکرین‌شات نبودند (فقط تست قرارداد و استدلال آبشار). `PaymentModal` آن زمان کلاس قرارداد خام داشت؛ [`ds-gaps.md`](../design/ds-gaps.md) §۸ اکنون بسته است.
