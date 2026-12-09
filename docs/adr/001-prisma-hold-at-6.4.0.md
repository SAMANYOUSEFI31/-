# ADR-001 — نگه‌داشتن Prisma روی ۶.۴.۰

- **وضعیت:** پذیرفته  
- **تاریخ:** ۲۰۲۶-۱۲ (وابستگی‌ها / Dependabot)

## زمینه

با مپ‌کردن Dependabot به Prisma جدیدتر (۶.۱۳+)، `npm audit --audit-level=high` در CI شکست می‌خورد. ارتقای عمده به Prisma 7 نیازمند smoke جدا و زمان‌بندی جدا از مسیر سبز فعلی است.

## تصمیم

`prisma` و `@prisma/client` روی **۶.۴.۰** قفل می‌مانند؛ در `.github/dependabot.yml` ignore می‌شوند تا PR اختصاصی Prisma 7.

## پیامد

- امنیت patch داخل خط ۶.۴.x همچنان دستی قابل بررسی است.  
- بامپ کور Dependabot برای این دو پکیج باز نمی‌شود.  
- اسکریپت بیلد فقط `prisma generate` اجرا می‌کند.
