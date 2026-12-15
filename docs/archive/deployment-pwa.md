# استقرار و به‌روزرسانی PWA

## استقرار

- بیلد: `npm run build` → `vite` کلاینت + `esbuild` → `dist/server.cjs` + `prisma generate`
- اجرا: `npm start` یا تابع serverless `api/index.js` روی Vercel
- Rewriteها: [`../vercel.json`](../../vercel.json) — API با `?path=`؛ SPA fallback به `index.html`
- عملیات گسترده‌تر: [`./RUNBOOK.md`](./RUNBOOK.md)

پیش‌نیاز پروداکشن (خلاصه): `JWT_SECRET` ≥۳۲، `DATABASE_URL` پایدار، میانبرهای تست خاموش — [`../../SECURITY.md`](../../SECURITY.md).

## PWA

| قطعه | مسیر |
|---|---|
| Manifest | `public/manifest.json` |
| Service Worker | `public/sw.js` |
| نصب | `PwaInstallBanner`, `IosInstallTip` |
| به‌روزرسانی امن | `src/shared/pwa/swUpdateManager.ts`, `updateSafety.ts`, `updateSafetySignals.ts`, `AppUpdateBanner` |

### مدل به‌روزرسانی: خاموش در لحظهٔ امن ([ADR-028](../decisions/028-silent-app-update.md))

1. `sw.js` در هر بیلد با build id تازه مهر می‌خورد؛ `sw.js` و HTML بدون کش، HTML شبکه-اول ← باز کردن تازهٔ اپ همیشه آخرین نسخه است.
2. بررسی: باز شدن، برگشت به اپ (≥۶۰ث فاصله)، هر ۱۵ دقیقه — `registration.update()` با `updateViaCache: 'none'`. نسخهٔ SW تنها منبع حقیقت است.
3. SW تازه پس از install **منتظر** می‌ماند (بدون `skipWaiting` خودکار). صفحه با `CHECK_VERSION` نسخهٔ SW منتظر و کنترل‌کننده را می‌پرسد و جدول خالص `decideUpdateAction` تصمیم می‌گیرد:
   - SW منتظر = نسخهٔ صفحه ← `SKIP_WAITING` بدون reload.
   - صفحه قدیمی و اپ **پنهان** و امن ← `SKIP_WAITING` + reload در پس‌زمینه.
   - امن = بدون mutation در پرواز، بدون فوکوس فیلد، بدون مودال/برگهٔ باز (`isAnyOverlayOpen`). صف آفلاین گیت نیست (در localStorage می‌ماند).
   - ۳۰ دقیقه اپ مرئی و امن ← کارت خنثی «بارگذاری دوباره / بعداً» (`AppUpdateBanner`).
4. یک reload برای هر نسخهٔ هدف در هر نشست (`bushido_update_reloaded_for`).
5. هدرها: `no-cache` برای `/sw.js`، `/`، `/index.html`، `/manifest.json` و مسیرهای SPA؛ `immutable` برای `/assets/*` (Vercel و `server.ts`).
6. آزمون مرورگری: `node scripts/pwa-two-build-repro.mjs` (۴ بیلد، ۱۳ سناریو).

## Capacitor

`capacitor.config.json` در ریشه هست؛ انتشار استور بومی خارج محدودهٔ MVP polish است ([`mvp-scope.md`](./mvp-scope.md)).
