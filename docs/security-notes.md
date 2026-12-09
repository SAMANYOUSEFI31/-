# یادداشت امنیت (خلاصه)

SSOT کامل: [`../SECURITY.md`](../SECURITY.md).

نکات عملیاتی کوتاه:

- ماتریس `APP_ENV`: production Fail-Closed برای میانبر تست، OTP debug، quick-login، سید خودکار.
- `JWT_SECRET` ≥۳۲ در staging/production.
- لاگین غیرشمارشی؛ rate limit؛ هش PBKDF2.
- Impersonation ادمین از `/api/admin/*` جدا می‌شود.
- آداپتور SMS/پرداخت بدون ادعای زنده بودن در غیاب credential.
- حذف حساب و نگهداری: [`DATA_RETENTION_AND_ACCOUNT_DELETION.md`](./DATA_RETENTION_AND_ACCOUNT_DELETION.md).

## موجودی دادهٔ رویدادهای محصولی (S1) — نیاز به بازبینی حقوقی انسان

> **HUMAN LEGAL / PRIVACY REVIEW REQUIRED** — این بخش فقط موجودی فنی را علامت می‌زند؛ متن حریم خصوصی / شرایط استفاده هنوز توسط انسان تأیید نشده است.

| قلم | محل | محتوا | حذف با حساب |
|---|---|---|---|
| `ProductEvent` | PostgreSQL / memory-store | نام رویداد + props بدون متن آزاد + timestamps + sessionId/appVersion اختیاری | Cascade روی `userId` |
| `User.analyticsOptOut` | User | ترجیح خروج از رویدادها (پیش‌فرض false = روشن) | همراه User |
| بافر کلاینت | `localStorage` کلید `bushido_analytics_event_buffer_v1` | رویدادهای در صف ارسال | پاکسازی محلی در reset / opt-out |

رویدادها برای مهمان ارسال نمی‌شوند؛ مسیر batch احراز هویت می‌خواهد و rate-limit دارد.
