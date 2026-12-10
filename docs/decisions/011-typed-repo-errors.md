# ADR-011 — خطاهای تایپ‌شدهٔ مخزن برای Goals/Reviews/Events (D3)

- **وضعیت:** پذیرفته (#91)
- **تاریخ:** ۲۰ آذر ۱۴۰۵

## تصمیم

`server/db/errors.ts` با `RepoError` و کدهای پایدار (`NOT_FOUND`, `*_COLLISION`, `VALIDATION_ERROR`, …) برای لایهٔ goals/reviews/events. مسیرها از `.code` / `instanceof` استفاده می‌کنند.

## خارج از محدوده

`logs` / `cycles` / `users` / … عمداً هنوز خارج‌اند تا dual-backend یکجا انجام شود ([012](./012-dual-backend-deferred.md)).
