# ADR-035 — ویژگی منطقی به‌جای فیزیکی و ابزار نام‌دار به‌جای مقدار دلخواه

- **وضعیت:** پذیرفته (سپرده به Claude، ۲۴ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۱۵؛ موج سوم، بخش اول)
- **بر پایهٔ:** [ADR-034](./034-one-interaction-language.md) بخش «خارج از دامنه»، [ADR-030](./030-experience-and-robustness-pass.md) §۲
- **دامنه:** صفر کردن بدهی baseline گارد `lint:design` در لایهٔ محصول، جز `PaymentModal` در زمان این تصمیم.

## تصمیم

1. **منطقی، نه فیزیکی.** `pl/pr`، `left/right`، `text-left` در UI فارسی جای خود را به `ps/pe`، `start/end`، `text-start` دادند. دکمهٔ نمایش رمز فیلد LTR در `AuthLoginPanel`، `AuthRegisterPanel` و `AuthForgotPanel` همچنان در سمت چپ می‌ماند، چون پوشش آن `dir="ltr"` دارد و `start` همان‌جا چپ است. محتوای کد در `ErrorBoundary` با `text-start` درون `dir="ltr"` می‌ماند.
2. **مقدار دلخواه Tailwind ممنوع، مگر پله‌ای در مقیاس باشد.** هر مقدار یا به پلهٔ استاندارد برگشت (`w-px`، `w-18`، `w-22`، `max-w-60`، `max-w-65`، `max-w-3/5`، `min-w-6xl`، `grid-cols-15`، `grid-cols-18`، `leading-relaxed`، `strokeWidth` به‌جای `stroke-[n]`) یا ابزار نام‌دار در `src/index.css` گرفت: `max-h-scroll-list`، `max-w-viewport-gutter`، `aspect-golden`، `transition-enter`. دلیل: نام قصد را می‌گوید و مقدار در یک جا می‌ماند.
3. **`outline-none` فقط با `focus-container`.** سه ظرف که با اسکریپت فوکوس می‌گیرند (دیالوگ، شیت، `main`، مودال ورود و کالبدشکافی) حلقه را فقط برای صفحه‌کلید نشان می‌دهند (`:focus-visible`)، نه برای کلیک یا فوکوس برنامه‌ای. پیش‌تر حلقه برای صفحه‌کلید هم حذف می‌شد (WCAG 2.4.7).
4. **حذف سقف دوباره‌کاری.** `max-h-[90dvh]` در `DisciplineRulesModal` و `max-h-[85dvh]` در فرم `CycleSettingsSheet` حذف یا نسبی شد؛ سقف را `modal-dialog-resilient` (۹۲dvh منهای ناحیهٔ امن و کیبورد) می‌دهد. `transition-[max-height]` روی `line-clamp` بی‌اثر بود (کلامپ انیمیت نمی‌شود) و حذف شد.

## نتیجه

baseline از ۴۰ به ۴ رسید. چهار مورد باقی‌مانده در `PaymentModal` با لغو استثنای دیداری در [ADR-037](./037-native-responsive-design-language.md) بسته شد؛ baseline اکنون صفر است.

## چه چیز راستی‌آزمایی نشد

- اسکرین‌شات پیش/پس برای فرم تنظیمات چرخه با کیبورد باز و حلقهٔ `focus-container` با صفحه‌کلید.
- `!important` (۲۷۶ مورد در `src/styles/tokens.css`) و مهاجرت کلاس‌های قرارداد به پل React در PRهای بعدی همین موج.
