# ۹. چیدمان

## نقاط شکست (موبایل‌اول)
`breakpoint-sm` ۶۴۰ · `md` ۷۶۸ · `lg` ۱۰۲۴ · `xl` ۱۲۸۰ · `2xl` ۱۵۳۶. طراحی از ۳۶۰px شروع می‌شود و فقط به بالا گسترش می‌یابد.

## کلاس اندازهٔ پنجره (Size Class)
منطق محصول سه‌کلاسه است (نه فقط کلاس Tailwind):

| کلاس | شرط عرض | ناوبری | چیدمان محتوا |
|---|---|---|---|
| `compact` | زیر `breakpoint-md` (۷۶۸) | Bottom Navigation | تک‌ستون |
| `medium` | از `md` تا زیر `lg` | Navigation Rail باریک (`layout-rail-width`) | آغاز دو ستون |
| `expanded` | از `breakpoint-lg` (۱۰۲۴) | همان Rail؛ از `xl` عرض `layout-rail-width-expanded` | چندستون + سقف `layout-shell-max` |

استثنای compact افقی: ارتفاع ≤ ۵۰۰px و `pointer: coarse` و landscape → همان `compact` (اولویت به محتوای روز).  
هوک اپ: `useWindowSizeClass` · تابع خالص: `resolveWindowSizeClass`.

## شبکه
| بازه | ستون | فاصلهٔ ستون | حاشیه |
|---|---|---|---|
| زیر ۷۶۸ | `grid-columns-sm` ۴ | ۱۶ | ۱۶ |
| ۷۶۸ تا ۱۰۲۴ | `grid-columns-md` ۸ | ۲۴ | ۲۴ |
| از ۱۰۲۴ | `grid-columns-lg` ۱۲ | ۳۲ | ۳۲ |

ستون‌ها از راست شمرده می‌شوند.

## ظرف‌ها
`layout-container-sm` ۶۴۰ (فرم) · `layout-container-md` ۷۶۸ · `layout-container-lg` ۱۰۲۴ · `layout-container-xl` ۱۲۸۰ · `layout-container-prose` ۶۷۲ (متن بلند، ۴۵ تا ۷۵ نویسه).  
سقف پوسته: `layout-shell-max` (= `breakpoint-2xl`). ریل: `layout-rail-width` / `layout-rail-width-expanded`.

## نسبت تصویر
`ratio-square` ۱:۱ · `ratio-portrait` ۴:۵ · `ratio-video` ۱۶:۹ · `ratio-share` ۱۲۰۰×۶۳۰ · `ratio-story` ۹:۱۶. جای تصویر همیشه با نسبت رزرو می‌شود تا صفحه نپرد.

## ناحیهٔ امن
`safe-top` و `safe-bottom` (env safe-area). هر نوار ثابت پایین و هر شیت از `safe-bottom` فاصله می‌گیرد. ارتفاع شیت/پوسته با `dvh`/`svh`.

## قابلیت ورودی
- `pointer: coarse` → اهداف لمسی ≥ ۴۴px؛ بدون اتکا به hover alone.
- `hover: hover` + `pointer: fine` → هاور ریل و ردیف‌ها مجاز.
- `prefers-reduced-motion` → طبق `08-motion.md`.
- زوم ۲۰۰٪ / مقیاس متن باید بدون قفل `user-scalable=no` کار کند (موج PWA).

## RTL
- ویژگی‌های منطقی (`inline-start/end`، `margin-inline`، `inset-inline`) به‌جای چپ و راست.
- ریل ناوبری در `inset-inline-start` (راست در RTL).
- آیکون جهت‌دار (فلش، بعدی) قرینه می‌شود. آیکون غیرجهت‌دار (ساعت، تیک، پخش) نه.
- عدد، کد و آدرس لاتین درون `dir="ltr"`.
- عنصر چسبان: `scroll-padding-top` = ارتفاع نوار، تا عنصر فوکوس‌شده زیر آن نرود (WCAG 2.4.11).

## نقطهٔ شکست در کد
متغیر CSS درون `@media` خوانده نمی‌شود. پس در کد، عدد نقطهٔ شکست (مثلاً `640px` = `breakpoint-sm`) در شرط media نوشته می‌شود و کنارش نام توکن به‌صورت توضیح می‌آید. در Tailwind یا ابزارهای ساخت، همین توکن‌ها به تنظیم screens داده می‌شوند. پل اپ (`src/styles/tokens.css`) باید `--breakpoint-*` و `--layout-rail-*` را به‌صورت نام‌دار در دسترس بگذارد.
