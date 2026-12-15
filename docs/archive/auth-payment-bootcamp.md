# احراز هویت، پرداخت و entitlement راهنما

## احراز هویت

- مسیر اصلی بازار ایران: **OTP تلفن** + نشست JWT (`server/routes/auth.routes.ts`, `server/auth.ts`).
- گذرواژه با PBKDF2 (جزئیات در [`../../SECURITY.md`](../../SECURITY.md)).
- ورود سریع / دیباگ OTP فقط در محیط‌های غیر production طبق ماتریس `APP_ENV`.
- پروفایل: `PUT /api/auth/profile`؛ شناسه از `/api/auth/me`.

## پرداخت

- آداپتور خنثی در `server/payment/`؛ زرین‌پال وقتی `ZARINPAL_MERCHANT_ID` تنظیم شود.
- بدون credential معتبر در production: Fail-Closed / شبیه‌ساز فقط در dev-staging.
- کاتالوگ کلاینت: `src/config/plans.ts` (تأیید قیمت‌ها از کد):

| planId | نقش | قیمت (تومان) | مدت |
|---|---|---:|---:|
| `bootcamp_monthly` | Offer اصلی راهنما | ۲۴۹٬۰۰۰ | ۳۰ روز |
| `samurai_90days` | VIP فصلی | ۱۹۹٬۰۰۰ | ۹۰ روز |
| `samurai_annual` | VIP سالانه | ۵۹۰٬۰۰۰ | ۳۶۵ روز |

VIP به‌صورت پیش‌فرض راهنمای ماهانه را هم باز می‌کند (union) — سؤال باز در mvp-scope هنوز «پیش‌فرض انتخاب‌شده» است.

## Bootcamp entitlement

منبع: `src/features/bootcamp/entitlement.ts`.

```
VIP فعال → entitled
وگرنه bootcampExpiresAt در آینده → entitled (اشتراک)
وگرنه تا ۳ روز پس از انقضا → grace (مطالعه)
وگرنه → previewOnly (روز ۱ / پیش‌نمایش)
```

- Product (میدان نبرد) با paywall بسته نمی‌شود.
- پیشرفت: مدل `BootcampProgress` + `POST /api/bootcamp/progress` + کش آفلاین `bootcampOfflineCache.ts`.
- محتوای برنامه: `src/features/bootcamp/content/guide21.ts` (نام فایل میراثی؛ هویت محصول «۲۱روزه» نیست — طول از `program.days` می‌آید).

## ادمین و impersonation

- سه تب فقط: analytics / users / subscriptions.
- Impersonation از `/api/admin/*` هنگام نشستن روی کاربر هدف مسدود است (تست boundary).
