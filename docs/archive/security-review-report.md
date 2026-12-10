<!-- پورت از Project store — گزارش موج harden امنیتی (۹–۱۰ دسامبر ۲۰۲۶). وضعیت یافته‌ها با `main` و SECURITY هم‌تراز شده. -->

# گزارش بررسی امنیتی اپ بوشیدو (نهایی)

**تاریخ شروع:** ۱۸ آذر ۱۴۰۵ / ۹ دسامبر ۲۰۲۶ (Asia/Tehran)  
**آخرین به‌روزرسانی اسنپ‌شات ریپو:** ۲۰ آذر ۱۴۰۵ / ۱۰ دسامبر ۲۰۲۶ (Asia/Tehran) — هم‌تراز با `main` پس از #75 و اسناد [`../security-notes.md`](../security-notes.md) · [`../../SECURITY.md`](../../SECURITY.md)  
**ریپو:** `SAMANYOUSEFI31/-` — شاخه پایه: `main`  
**قفل نسخه:** Prisma `6.4.0`، Express `4.x`، Node `22` (ADR-001 / ADR-002)

## خلاصه اجرایی

بازبینی امنیتی کامل انجام شد و یافته‌های بحرانی/بالا/متوسط اصلی در پنج PR متوالی harden شدند:

| PR | موضوع | وضعیت |
|---|---|---|
| [#65](https://github.com/SAMANYOUSEFI31/-/pull/65) | حذف `passwordHash` از پاسخ‌ها + قفل `create-test` | **merge / بسته** |
| [#67](https://github.com/SAMANYOUSEFI31/-/pull/67) | rate-limit دوگانه IP + شناسه | **merge / بسته** |
| [#70](https://github.com/SAMANYOUSEFI31/-/pull/70) | فاز ۱ نشست (کوکی HttpOnly + مهاجرت از localStorage) | **merge / فاز ۱ بسته** |
| [#72](https://github.com/SAMANYOUSEFI31/-/pull/72) | CSP پروداکشن بدون script unsafe-inline + هدرها + JSON limit + JWT HS256 | **merge / بسته** |
| [#75](https://github.com/SAMANYOUSEFI31/-/pull/75) | پاک‌سازی لاگ PII ثبت‌نام + ضد‌شمارش بازیابی رمز | **merge / بسته** |

ملاک سبز: GitHub Actions (سقف روزانه Vercel غیرالزامی).

**نتیجه:** مورد بحرانی/بالای باقی‌مانده‌ای برای PR فوری نیست. باقی‌مانده‌ها عمداً backlog غیرمسدودند (فاز ۲ نشست، CORS سخت‌تر، style CSP با nonce).

---

## ماتریس یافته‌ها (وضعیت روی `main`)

| شناسه | موضوع | شدت | وضعیت روی `main` |
|---|---|---|---|
| S1 | افشای `passwordHash` | بحرانی | **ثابت — #65** |
| S2 | create-test بدون قفل میانبر | بالا | **ثابت — #65** |
| S3 | توکن در storage JS-accessible | متوسط | **فاز ۱ ثابت — #70**؛ فاز ۲ backlog |
| S4 | rate-limit قابل دور زدن | متوسط | **ثابت — #67** |
| S5 | CSP با script `unsafe-inline` | متوسط | **ثابت — #72** (style هنوز residual) |
| S7 | سقف `express.json` | پایین–متوسط | **ثابت — #72** (`256kb`) |
| S8 | قفل `algorithms: ['HS256']` | پایین | **ثابت — #72** |
| S17 | Permissions-Policy / COOP | پایین | **ثابت — #72** |
| S9 | enumeration بازیابی رمز (`USER_NOT_FOUND`) | پایین | **ثابت — #75** |
| S10 | لاگ شماره موبایل در ثبت‌نام | پایین | **ثابت — #75** |
| S6 | CORS allowlist صریح‌تر | پایین–متوسط | **باز / backlog** |
| S11 | XSS / DOM sinks باقی‌مانده | پایین | خوب / پایش |
| S12–S16 | raw SQL / آپلود / SW / audit / CI | — | خوب |

---

## PR5 (#75) — بهداشت احراز هویت — merge شد

### تغییرات
- حذف `console.log` ثبت‌نام که شماره کامل را چاپ می‌کرد
- `POST /api/auth/forgot-password`: برای شماره ناشناس همان شکل موفقیت عمومی
- `POST /api/auth/send-otp` با `PASSWORD_RESET`: همان ضد‌شمارش
- ماسک شماره در پاسخ‌های OTP با `maskPhoneNumber`
- تست: `tests/security/auth-hygiene-hardening.test.ts` + هم‌ترازی قرارداد `api-routing-contracts`

### باقیمانده آگاهانه
- `429 COOLDOWN_ACTIVE` برای شمارهٔ واقعی هنوز سیگنال جزئی وجود حساب می‌دهد (تعادل UX)
- provider ماک SMS در غیرپروداکشن هنوز برای دیباگ محلی لاگ می‌زند؛ مسیر پروداکشن واقعی این مسیر را ندارد

---

## طرح مهاجرت نشست (S3) — backlog

فاز ۱ (#70) پایدار است: Bearer اولویت، کوکی `bushido_session` HttpOnly، مهاجرت localStorage→sessionStorage، logout پاک‌کننده کوکی.

**فاز ۲ (عمداً عقب افتاده):** کوکی به‌عنوان منبع اصلی نشست، حذف تدریجی توکن از JS، سخت‌سازی CSRF Origin برای همه mutationها.

---

## backlog پیشنهادی (غیرمسدودکننده)

1. فاز ۲ نشست (کوکی primary + حذف توکن از JS)
2. CORS / Origin allowlist صریح‌تر برای محیط‌های staging
3. `style-src` بدون `unsafe-inline` با nonce/hash در صورت امکان با React
4. پالایش بیشتر لاگ‌های ماک/دیباگ SMS خارج از پروداکشن
5. بازبینی حقوقی انسان برای `ProductEvent` / analytics — پرچم در [`../security-notes.md`](../security-notes.md) **باز**

---

## جمع‌بندی نهایی

| لایه | وضعیت |
|---|---|
| افشای credential / hash | **بسته** |
| میانبرهای تست در پروداکشن | **بسته** |
| brute-force auth | harden شده |
| نشست XSS-theft | فاز ۱ harden؛ فاز ۲ backlog |
| CSP / هدرها | harden شده |
| enumeration بازیابی رمز + لاگ PII ثبت‌نام | harden در #75 |
| IDOR / admin scoping | بررسی شد — سالم |
| deps / Prisma lock / Express 4 | سالم؛ ارتقای عمده ممنوع طبق قفل ADR |

**این موج بازبینی امنیتی پس از merge #75 کامل محسوب می‌شود.** موارد backlog نیاز به PR فوری ندارند مگر اولویت محصول تغییر کند.
