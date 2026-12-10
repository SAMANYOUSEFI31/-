# خط پایهٔ ممیزی طراحی (D1 — رسمی)

> **منبع حقیقت:** [`guards/baseline.json`](./guards/baseline.json) که با `npm run lint:design` (اسکریپت `scripts/check-design.mjs`) قفل شده است.  
> Allowlist با دلیل: [`guards/allowlist.json`](./guards/allowlist.json).  
> اسکرین‌شات/هندسهٔ اختیاری: [`screens.md`](./screens.md).  
> اسنپ‌شات دستی D0 فقط برای تاریخچه نگه داشته نمی‌شود؛ اعداد زیر از خروجی رسمی D1 است.

محدوده: `src/**/*.{ts,tsx,css,js,jsx}`.  
فایل‌های منبع توکن (`src/styles/tokens.css`, `src/index.css`) از `raw_hex` / `raw_rgb` مستثنی‌اند.  
`leading-relaxed text-right` طبق AGENTS از شمارش `text_right` کم می‌شود (تعارض بوشیدو با اصل منطقی عمومی — بوشیدو می‌ماند).

تاریخ قفل: ۱۰ دسامبر ۲۰۲۶ (Asia/Tehran ۲۰ آذر ۱۴۰۵) · ژنراتور: `scripts/check-design.mjs --write-baseline`

---

## ۱) جمع کل (رسمی پس از allowlist)

| قاعده | تعداد | یادداشت |
|---|---:|---|
| `arbitrary_tw` | ۱۱۳ | پس از allow الگوهای ۴۴px / var(--token) / micro-type |
| `touch_target_under_44` | ۶۳ | `min-h/w-[Npx]` با N&lt;۴۴ |
| `text_right` | ۴۶ | بدون بدنهٔ AGENTS (`leading-relaxed text-right`) |
| `z_index` | ۴۰ | `z-N` / `z-[N]` خام |
| `physical_inset` | ۲۸ | `left-*` / `right-*` |
| `physical_margin` | ۱۹ | `ml-*` / `mr-*` |
| `raw_hex` | ۱۲ | خارج از tokens/index |
| `physical_padding` | ۱۰ | `pl-*` / `pr-*` |
| `default_palette` | ۷ | پالت شماره‌دار؛ zinc مجاز AGENTS کم شده |
| `text_left` | ۷ | پس از جیب‌های LTR/mono |
| `raw_rgb` | ۶ | |
| `outline_none` | ۵ | بدون `focus-ring*` هم‌خط |
| `icon_margin_nudge` | ۵ | هل‌دادن margin روی کامپوننت آیکون PascalCase |
| `non_token_transition` | ۲ | `transition-all` / `transition-[…]` |
| `physical_border` | ۰ | |
| **جمع** | **۳۶۳** | ratchet: فقط افزایش fail می‌شود |

---

## ۲) تفکیک بر پوشهٔ سطح‌۱ زیر `src/`

| پوشه | arbitrary_tw | text_right | touch&lt;44 | outline_none | z_index | physical (margin+padding+inset) |
|---|---:|---:|---:|---:|---:|---:|
| `features/` | ۱۰۱ | ۴۰ | ۵۸ | ۲ | ۱۱ | ۱۷+۱۰+۱۰ |
| `shared/` | ۱۲ | ۶ | ۵ | ۲ | ۲۸ | ۲+۰+۱۷ |
| `app-root` (`App.tsx`) | ۰ | ۰ | ۰ | ۰ | ۰ | inset ۱ |
| `app/` | ۰ | ۰ | ۰ | ۱ | ۱ | — |

اعداد کامل per-rule × per-directory در [`guards/baseline.json`](./guards/baseline.json).

---

## ۳) رفتار ratchet و صفر سخت

```bash
npm run lint:design                 # CI: fail اگر شمارش افزایش یابد
npm run lint:design:write-baseline  # فقط وقتی عمداً baseline را پایین می‌آورید
node scripts/check-design.mjs --verbose
```

- کاهش شمارش → پیام راهنما برای `--write-baseline` (fail نیست).
- فایل تغییرکرده زیر `src/features/goals|reviews|battlefield/` یا `navAlignmentContract.ts` باید **صفر نقض** داشته باشد (پیکربندی در allowlist).
- نقض‌های موجود عمداً در این PR درست نمی‌شوند (D2/D3).

---

## ۴) بهداشت مخزن (هنوز D3)

| مورد | وضعیت |
|---|---|
| `patch.js` در ریشه | tracked — D3 |
| `bushido_local_db.json` | gitignore ✓ |
| `.screens/` | gitignore (خروجی `npm run screens`) |

---

## ۵) نگاشت به اصول

نگهبان مکانیکی هر اصل در [`principles.md`](./principles.md). واژگان ممنوع: [`glossary-banned.json`](./glossary-banned.json) + `tests/features/glossary-banned-words.test.ts`.
