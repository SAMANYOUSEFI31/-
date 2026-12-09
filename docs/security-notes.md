# یادداشت امنیت (خلاصه)

SSOT کامل: [`../SECURITY.md`](../SECURITY.md).

نکات عملیاتی کوتاه:

- ماتریس `APP_ENV`: production Fail-Closed برای میانبر تست، OTP debug، quick-login، سید خودکار.
- `JWT_SECRET` ≥۳۲ در staging/production.
- لاگین غیرشمارشی؛ rate limit؛ هش PBKDF2.
- Impersonation ادمین از `/api/admin/*` جدا می‌شود.
- آداپتور SMS/پرداخت بدون ادعای زنده بودن در غیاب credential.
- حذف حساب و نگهداری: [`DATA_RETENTION_AND_ACCOUNT_DELETION.md`](./DATA_RETENTION_AND_ACCOUNT_DELETION.md).
