# خط پایهٔ ممیزی طراحی (D2 — پس از اصلاح یافته‌های ۱–۵)

> **منبع حقیقت:** [`guards/baseline.json`](./guards/baseline.json) که با `npm run lint:design` قفل شده است.  
> Allowlist: [`guards/allowlist.json`](./guards/allowlist.json).  
> اسکرین اختیاری: [`screens.md`](./screens.md).

محدوده: `src/**/*.{ts,tsx,css,js,jsx}`.  
فایل‌های منبع توکن از `raw_hex` / `raw_rgb` مستثنی‌اند.  
`leading-relaxed text-right` طبق AGENTS از شمارش `text_right` کم می‌شود.

تاریخ قفل D2: ۱۰ دسامبر ۲۰۲۶ (Asia/Tehran ۲۰ آذر ۱۴۰۵) · `scripts/check-design.mjs --write-baseline`

---

## ۱) جمع کل

| قاعده | D1 | D2 | Δ |
|---|---:|---:|---:|
| `arbitrary_tw` | ۱۱۳ | ۷۸ | −۳۵ |
| `touch_target_under_44` | ۶۳ | ۳۲ | −۳۱ |
| `text_right` | ۴۶ | ۴۲ | −۴ |
| `z_index` | ۴۰ | ۳۲ | −۸ |
| `physical_inset` | ۲۸ | ۲۶ | −۲ |
| `physical_margin` | ۱۹ | ۱۷ | −۲ |
| `raw_hex` | ۱۲ | ۱۲ | ۰ |
| `physical_padding` | ۱۰ | ۹ | −۱ |
| `default_palette` | ۷ | ۷ | ۰ |
| `text_left` | ۷ | ۷ | ۰ |
| `raw_rgb` | ۶ | ۶ | ۰ |
| `outline_none` | ۵ | ۵ | ۰ |
| `icon_margin_nudge` | ۵ | ۵ | ۰ |
| `non_token_transition` | ۲ | ۲ | ۰ |
| `physical_border` | ۰ | ۰ | ۰ |
| **جمع** | **۳۶۳** | **۲۸۰** | **−۸۳** |

فایل‌های تغییرکردهٔ goals / reviews / battlefield / navbar در D2: **صفر نقض** (strict-zero).

---

## ۲) یادداشت D2

- ریل و bottom nav به توکن‌های `--z-*` مهاجرت کردند.
- اهداف لمسی در سطوح Goals/Reviews به حداقل ۴۴px رسیدند.
- `max-w-2xl` برای ستون خواندن میدان (≈۶۷۲px نزدیک سقف ۶۸۰) بدون arbitrary جدید.
