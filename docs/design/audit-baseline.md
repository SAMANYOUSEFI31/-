# خط پایهٔ ممیزی طراحی (D4 — تأیید نهایی)

> **منبع حقیقت:** [`guards/baseline.json`](./guards/baseline.json) که با `npm run lint:design` قفل شده است.  
> Allowlist: [`guards/allowlist.json`](./guards/allowlist.json).  
> اسکرین اختیاری: [`screens.md`](./screens.md).

محدوده: `src/**/*.{ts,tsx,css,js,jsx}`.  
فایل‌های منبع توکن از `raw_hex` / `raw_rgb` مستثنی‌اند.  
`leading-relaxed text-right` طبق AGENTS از شمارش `text_right` کم می‌شود.

تاریخ تأیید D4: ۱۰ دسامبر ۲۰۲۶ (Asia/Tehran ۲۰ آذر ۱۴۰۵) · head `main` پس از merge D3 (#91) و PWA (#90)

---

## ۱) جمع کل — مسیر D0 → D1 → D2 → جاری (D4)

| قاعده | D0 اسنپ‌شات¹ | D1 | D2 | جاری (D4) | Δ D1→جاری |
|---|---:|---:|---:|---:|---:|
| `arbitrary_tw` | ۳۲۳ (خام) | ۱۱۳ | ۷۸ | ۷۸ | −۳۵ |
| `touch_target_under_44` | ≈۵۳ | ۶۳ | ۳۲ | ۳۲ | −۳۱ |
| `text_right` | ۹۹ | ۴۶ | ۴۲ | ۴۲ | −۴ |
| `z_index` | ۴۱ | ۴۰ | ۳۲ | ۳۲ | −۸ |
| `physical_inset` | — | ۲۸ | ۲۶ | **۲۲** | −۶ |
| `physical_margin` | — | ۱۹ | ۱۷ | ۱۷ | −۲ |
| `raw_hex` | — | ۱۲ | ۱۲ | ۱۲ | ۰ |
| `physical_padding` | — | ۱۰ | ۹ | ۹ | −۱ |
| `default_palette` | — | ۷ | ۷ | ۷ | ۰ |
| `text_left` | — | ۷ | ۷ | ۷ | ۰ |
| `raw_rgb` | — | ۶ | ۶ | ۶ | ۰ |
| `outline_none` | ۳۳ (همه) | ۵ | ۵ | ۵ | ۰ |
| `icon_margin_nudge` | — | ۵ | ۵ | ۵ | ۰ |
| `non_token_transition` | — | ۲ | ۲ | ۲ | ۰ |
| `physical_border` | — | ۰ | ۰ | ۰ | ۰ |
| **جمع** | — | **۳۶۳** | **۲۸۰** | **۲۷۶** | **−۸۷** |

¹ D0 قبل از نگهبان رسمی بود؛ اعداد خام/دستی از گزارش D0.  
کاهش ۴ تایی D2→جاری (`physical_inset` ۲۶→۲۲) از کار PWA (#90) است، نه D3.

فایل‌های goals / reviews / battlefield / navbar (D2) و استخراج‌های `src/app/` (D3): **صفر نقض** (strict-zero روی فایل‌های تغییرکرده).

---

## ۲) یادداشت مسیر

- **D1:** ratchet + allowlist؛ بدون پاک‌سازی محصولی.
- **D2:** ریل/تب اهداف، تک‌ستون میدان، جلالی CreateGoal، glossary بدهی؛ baseline ۳۶۳→۲۸۰.
- **D3:** بدون افزایش نقض؛ `patch.js` منتقل شد.
- **D4:** تأیید روی `main`؛ `npm run lint:design` = ۲۷۶ = baseline؛ اسکرین ۳۲۰/۳۹۰/۱۴۴۰/۱۹۲۰ با `misalign=0` و `overflow=0`.

## ۳) باقی‌ماندهٔ آگاهانه (خارج از پاک‌سازی D4)

- `text_right` با `leading-relaxed` طبق AGENTS + سؤال ح.۱.
- توکن‌های داخلی `alert-*` / `statusType: incomplete|reviewed` (نه کپی کاربر).
- `touch_target_under_44` در سطوح قدیمی (هدر/آرشیو) — گزارش نرم در `screens.mjs`؛ سؤال ح.۳.
