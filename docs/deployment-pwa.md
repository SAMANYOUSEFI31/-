# استقرار و به‌روزرسانی PWA

## استقرار

- بیلد: `npm run build` → `vite` کلاینت + `esbuild` → `dist/server.cjs` + `prisma generate`
- اجرا: `npm start` یا تابع serverless `api/index.js` روی Vercel
- Rewriteها: [`../vercel.json`](../vercel.json) — API با `?path=`؛ SPA fallback به `index.html`
- عملیات گسترده‌تر: [`../RUNBOOK.md`](../RUNBOOK.md)

پیش‌نیاز پروداکشن (خلاصه): `JWT_SECRET` ≥۳۲، `DATABASE_URL` پایدار، میانبرهای تست خاموش — [`../SECURITY.md`](../SECURITY.md).

## PWA

| قطعه | مسیر |
|---|---|
| Manifest | `public/manifest.json` |
| Service Worker | `public/sw.js` |
| نصب | `PwaInstallBanner`, `IosInstallTip` |
| به‌روزرسانی امن | `src/shared/pwa/swUpdateManager.ts`, `updateSafety.ts`, `AppUpdateBanner` |

### قوانین به‌روزرسانی خودکار (تأیید از کد/تست `pwa-auto-update`)

1. پس از دیپلوی، SW جدید شناسایی می‌شود.
2. اعمال آپدیت فقط وقتی `isSafeToApplyAppUpdate` اجازه دهد — مثلاً وقتی صف آفلاین/نوشتهٔ حساس در خطر نیست.
3. هدف: نسخهٔ تازه بدون از دست دادن دادهٔ offline-first.

ممیزی پیشین (store): `internal/pwa-auto-update-audit.md` — منطق در PR #34 روی main آمده است.

## Capacitor

`capacitor.config.json` در ریشه هست؛ انتشار استور بومی خارج محدودهٔ MVP polish است ([`mvp-scope.md`](./mvp-scope.md)).
