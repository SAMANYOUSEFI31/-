# مشارکت و گردش PR

## پیش‌نیاز

- Node 22 (`engines` در `package.json`)
- `npm install`
- برای تست DB: Postgres محلی یا تکیه به CI

## شاخه و PR

1. از `main` به‌روز شاخه بسازید.
2. دامنهٔ PR را کوچک نگه دارید (یک خوشهٔ refactor یا یک قابلیت).
3. قبل از push: `npm run lint && npm test` (و در صورت تغییر UI توکن‌دار: `npm run lint:design-tokens`).
4. اگر Markdown لینک دادید: `npm run docs:check-links`.
5. در توضیح PR بگویید چه چیزی عمداً بیرون مانده.
6. **اسناد در همان PR:** هر سند منبع حقیقت متأثر را به‌روز کنید و چک‌لیست قالب PR را پر کنید (قاعدهٔ Docs-as-Code در [`AGENTS.md`](./AGENTS.md)).

## قراردادهای محصولی که نشکنید

- فریز روز برنگردد.
- Admin تب چهارم ساخته نشود.
- `soundFX` در مرور تاریخ/ناوبری خاموش بماند.
- هستهٔ انضباط با paywall بسته نشود.
- بدون `--accept-data-loss` در اسکریپت بیلد.

## اسناد

- محصول/جریان: فارسی  
- مرجع کد: اصطلاحات انگلیسی مجاز  
- SSOT لحن: [`docs/current/glossary-copy.md`](./docs/current/glossary-copy.md)  
- قواعد عامل: [`AGENTS.md`](./AGENTS.md)

## تصمیم‌های بزرگ

قبل از تغییر رفتار پایدار، ADR کوتاه در [`docs/decisions/`](./docs/decisions/) اضافه یا به‌روز کنید.
