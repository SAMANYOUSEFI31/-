# ADR-010 — به‌روزرسانی PWA با self-heal و گیت صف واقعی (#90)

- **وضعیت:** پذیرفته روی `main` (#90) — **جایگزین‌شده با [ADR-028](./028-silent-app-update.md)**
- **تاریخ:** ۲۰ آذر ۱۴۰۵ / ۱۰ دسامبر ۲۰۲۶
- **هشدار:** worker دیگر ممکن است مدل آپدیت PWA را عوض کند — جزئیات اجرایی را از [`../current/deployment-pwa.md`](../current/deployment-pwa.md) و `RUNBOOK.md` بخوانید؛ این ADR اصل تصمیم را قفل می‌کند نه بایت‌به‌بایت SW.

## زمینه

نصب‌های گیرکرده و false-positive صف آفلاین (کلید بوت‌کمپ) دکمهٔ آپدیت را برای همیشه disabled می‌کردند.

## تصمیم

1. فقط پارتیشن‌های واقعی صف را در تشخیص بیاورند (lookalike بوت‌کمپ نه).
2. SW مسیر self-heal (`skipWaiting` در install) داشته باشد؛ **reload** فقط وقتی hard-safety اجازه دهد.
3. تشخیص نسخه روی open/resume و poll build id.

> **اصلاح بعدی:** خالی بودن صف دیگر hard-gate نیست — نگاه کنید به [`016-pwa-update-persist-safe-queue.md`](./016-pwa-update-persist-safe-queue.md).

## پیامدها

بنر آپدیت باید دلیل disable / advisory را نشان دهد. تست: `pwa-auto-update` + `scripts/pwa-two-build-repro.mjs`.
