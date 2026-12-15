# مصرف سیستم طراحی و لینتر توکن

## منابع

| منبع | نقش |
|---|---|
| [`../../DESIGN_SYSTEM.md`](../../DESIGN_SYSTEM.md) | SSOT متنی ریشه |
| [`../../design-system/`](../../design-system/) | بستهٔ کامل (اسناد ۱–۱۸، کامپوننت‌ها، assets) |
| [`../../AGENTS.md`](../../AGENTS.md) | قواعد ادیت UI برای عامل‌ها |
| [`../../BENCHMARKS.md`](../../BENCHMARKS.md) | لمس، حرکت، RTL |
| `src/styles/tokens.css` · `src/design-system/` | پل توکن در اپ |

## قواعد معنایی که در کد هم باید رعایت شود

- Amber → کمال ۱۰/۱۰، VIP، Sensei، امتیاز کل  
- Emerald → روز استاندارد ۸/۱۰  
- Flame orange → زنجیره خالص (با تم کاربر عوض نمی‌شود)  
- Debt red → بدهی باز  
- Violet → کالبدشکافی تسویه‌شده  
- آبی به‌عنوان حالت «فریز روز» محصولی **نیست**

متن چندخطی بدنه: zinc خنثی — نه رنگ اشباع برای پاراگراف توضیح.

## لینتر

```bash
npm run lint:design-tokens
npm run lint:design
```

اسکریپت‌ها: `scripts/lint-design-tokens.mjs` (سطح سخت برای bootcamp/return-path) · `scripts/check-design.mjs` (ratchet سراسری `src/`، D1)  
هدف فعلی: `src/features/bootcamp`, `src/features/return-path`, `src/design-system` — رد کردن hex/rgb و arbitrary Tailwind رنگ در سورس (به‌جز کامنت).

همراه با:

```bash
npm run lint   # tsc --noEmit
```

## اعداد و RTL

همیشه `toPersianDigits` برای نمایش عدد؛ دکمه‌ها `whitespace-nowrap`؛ جفت آیکن–برچسب با `inline-flex items-center`.
