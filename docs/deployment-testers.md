# نسخهٔ آزمایشی روی Vercel برای خودت و همکاران (بدون پیامک واقعی)

از ADR-027 §۷ به بعد دادهٔ واقعی فقط با حساب ساخته می‌شود؛ پس نسخهٔ Vercel باید دیتابیس داشته باشد. سرور در Vercel (`NODE_ENV=production`) بدون PostgreSQL اصلاً بالا نمی‌آید (`server/db/index.ts`).

## گام‌ها (حدود ۱۰ دقیقه، هزینه ۰)
1. Vercel ← پروژه ← **Storage** ← Create Database ← **Neon (Postgres)** پلن رایگان ← Connect به همین پروژه. متغیرهای `DATABASE_URL` و `DATABASE_URL_UNPOOLED` خودکار ساخته می‌شوند.
2. Vercel ← Settings ← **Environment Variables** (برای Production و Preview):
   - `APP_ENV` = `staging`
   - `ALLOW_TEST_SHORTCUTS` = `true`
   - `ENABLE_OTP_DEBUG` = `true` ← کد تأیید ثبت‌نام روی خود صفحه نشان داده می‌شود؛ پیامک لازم نیست.
   - `JWT_SECRET` = یک رشتهٔ تصادفی ≥۳۲ حرف (اگر نیست).
   - اختیاری: `SUPER_ADMIN_PHONE` = شمارهٔ خودت، تا حسابی که با آن ثبت‌نام می‌کنی مدیر باشد.
   - `ENABLE_QUICK_LOGIN` را نگذار: روی نشانی عمومی هر کسی می‌توانست بدون رمز مدیر شود (دفتر تصمیم ردیف ۱۹).
3. Redeploy. ساخت (`scripts/vercel-build.mjs`) مهاجرت‌های Prisma را خودکار اجرا می‌کند.

## پیش از انتشار عمومی
`APP_ENV=production` بگذار و `ALLOW_TEST_SHORTCUTS` و `ENABLE_OTP_DEBUG` را حذف کن، و درگاه پیامک واقعی (`SMS_API_KEY`) را وصل کن؛ در production این میانبرها همیشه خاموش‌اند (`server/config/security.ts`).

## اگر لاگ ساخت `P3005` (The database schema is not empty) نشان داد
دیتابیس جدول‌هایی بدون تاریخچهٔ مهاجرت دارد. وقتی دادهٔ واقعی نیست (دفتر تصمیم ردیف ۱۸): در Neon SQL Editor `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` و سپس Redeploy.
