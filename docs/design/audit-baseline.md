# خط پایهٔ ممیزی طراحی (D0)

> **روش اندازه‌گیری الان:** اسکریپت یک‌بارمصرف Python + `rg` روی درخت `src/` (۱۰ دسامبر ۲۰۲۶ / ۲۰ آذر ۱۴۰۵).  
> **نگهبان واقعی (`scripts/check-design.mjs` + فایل baseline ratchet) در مرحلهٔ D1 می‌آید** — این سند فقط اسنپ‌شات دستی برای شروع ratchet است؛ اعداد را در D1 با همان اسکریپت رسمی دوباره قفل کنید.

محدوده: `src/**/*.{ts,tsx,css,js,jsx}` مگر خلافش گفته شود.  
`src/styles/tokens.css` و `src/index.css` از شمارش «hex/rgb خارج از توکن» کنار گذاشته شدند (خودِ منبع توکن‌اند).

---

## ۱) جمع کل (اسنپ‌شات D0)

| قاعده | تعداد رخداد | یادداشت |
|---|---:|---|
| مقدار دلخواه Tailwind (`*-\[…\]`) | ۳۲۳ | شامل `min-h-[44px]` مجاز و اندازه‌های تایپ؛ D1 باید allowlist نقش‌دار بسازد |
| `text-right` | ۹۹ | تعارض با اصل منطقی؛ AGENTS برای بدنهٔ توضیحی الزام می‌کند → allowlist D1 |
| `text-left` | ۱۳ | عمدتاً LTR جیب‌ها؛ بررسی تک‌تک در D1 |
| `ml-*` / `mr-*` | ۰ / ۱۴ | فیزیکی؛ هدف مهاجرت به `ms/me` |
| `pl-*` / `pr-*` | ۴ / ۶ | فیزیکی |
| `left-*` / `right-*` (موقعیت) | ۱۶ / ۱۲ | شامل badgeهای absolute |
| `border-l` / `border-r` | ۰ / ۰ | در این اسنپ‌شات |
| **جمع ابزار فیزیکی L/R (بدون text-right/left)** | ≈۵۲ | ml/mr/pl/pr/left/right |
| **جمع فیزیکی با text-*** | ≈۱۶۴ | برای ratchet جداگانه پیشنهاد می‌شود |
| `outline-none` | ۳۳ | فقط اگر جایگزین فوکوس مرئی نباشد نقض است |
| `z-*` عددی / دلخواه | ۴۱ | خام؛ ترجیح توکن لایه |
| `min-h-[Npx]` با N<۴۴ | ۵۳ | هدف لمس؛ بعضی کنترل‌های فشردهٔ دسکتاپ |
| hex خام خارج از tokens/index | ۱۲ | در shared/features |
| `rgb()/rgba()` خارج از tokens/index | ۵ | |
| کلاس پالت شماره‌دار (`text-amber-400` و مشابه) | ۰ | مصرف فعلی بیشتر سمانتیک (`text-amber`, `bg-debt-subtle`) است |
| `text-zinc-*` / `bg-zinc-*` / `border-zinc-*` در ts/tsx | ۷۵ | AGENTS گاهی `border-zinc-800` را مجاز می‌داند؛ D1 تفکیک نقش |
| واژهٔ فارسی «بدهی» در `src` | ۳ فایل | GoalsView (کپی UI)، Archives (alias جستجو)، guide21 (فعل «نمایش بدهی» ≠ مفهوم محصول) |
| اشارهٔ debt در AGENTS.md | ۵ | settlements / Debt alert / Open debts / Debt red / border-debt-subtle |

---

## ۲) تفکیک تقریبی بر پوشهٔ سطح‌۱ `src/`

| پوشه | arbitrary | text-right | min-h&lt;44 | outline-none | z-* | mr/pr/pl/left/right (فیزیکی غیر متن) |
|---|---:|---:|---:|---:|---:|---:|
| `features/` | ۲۴۳ | ۹۱ | ۵۱ | ۳۰ | ۱۱ | غالب mr/pr/pl/left |
| `shared/` | ۷۸ | ۸ | ۲ | ۲ | ۲۸ | left/right badgeها |
| `app/` + `App.tsx` | ۲ | ۰ | ۰ | ۱ | ۲ | جزئی |
| سایر | — | — | — | — | — | — |

اعداد دقیق فایل‌به‌فایل در D1 از خروجی اسکریپت رسمی تولید می‌شود.

---

## ۳) بهداشت مخزن (یافتهٔ ۷)

| مورد | وضعیت D0 |
|---|---|
| `patch.js` در ریشه | **tracked** — وصلهٔ یک‌بارمصرف CSS؛ حذف یا انتقال به `scripts/` در D3 |
| `bushido_local_db.json` | در `.gitignore` خط ۱۰ ✓؛ فایل در درخت کاری لوکال ممکن است ظاهر شود ولی commit نمی‌شود |

---

## ۴) نحوهٔ بازتولید این اسنپ‌شات (موقت)

تا آمدن D1، تقریبی با:

```bash
# مثال: text-right
rg -o --no-filename '(?<![a-zA-Z-])text-right\b' src --glob '*.{tsx,ts}' | wc -l

# مثال: arbitrary utilities
rg -o --no-filename '(?<![a-zA-Z0-9-])[a-zA-Z][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*-\[[^\]]+\]' src --glob '*.{tsx,ts,css}' | wc -l
```

**این دستورها نگهبان CI نیستند.** پس از D1 این بخش به «منبع حقیقت = فایل baseline ratchet» ارجاع می‌دهد.

---

## ۵) هدف ratchet (پیش‌نمایش D1)

- فایل baseline با شمارش per-rule × per-directory commit می‌شود.
- CI فقط اگر شمارش **افزایش** یابد fail می‌شود.
- فایل‌های جدید/تغییریافته در کار Goals/Review/Battlefield این موج باید صفر نقض داشته باشند.
- کاهش شمارش → پیام راهنما برای پایین‌آوردن baseline.
