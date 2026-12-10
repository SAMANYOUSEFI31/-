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

1. پس از دیپلوی، `sw.js` با build id تازه بایت‌به‌بایت عوض می‌شود و `registration.update()` روی open/resume و هر ۵ دقیقه صدا زده می‌شود؛ `bushido-build.json` هم به‌صورت دوره‌ای چک می‌شود.
2. SW روی `install` با `skipWaiting` خود را فعال می‌کند (مسیر self-heal برای PWAهای گیرکرده) و روی `activate` با `clients.claim` کلاینت‌ها را می‌گیرد.
3. **Reload** فقط وقتی `isSafeToApplyAppUpdate` اجازه دهد — صف آفلاین خالی، بدون mutation در پرواز، بدون فوکوس فرم. اگر هنوز صف پر است، بنر «نسخهٔ جدید آماده است» با دکمهٔ «به‌روزرسانی» و دلیل غیرفعال بودن کنار دکمه نشان داده می‌شود؛ به‌محض خالی شدن صف دکمه فعال می‌شود.
4. کلیدهای lookalike مثل `bushido_offline_queue_v1` (بوت‌کمپ) هرگز آپدیت را قفل نمی‌کنند؛ فقط پارتیشن‌های واقعی `…_guest` / `…_user_*` / legacy.
5. هدرهای Vercel: `no-cache` برای `/sw.js`، `/`، `/index.html`، `/manifest.json`، `/bushido-build.json`؛ `immutable` برای `/assets/*`.

ممیزی پیشین (store): `internal/pwa-auto-update-audit.md` — منطق اولیه در PR #34؛ اصلاح gating/self-heal در PR جاری.

## Capacitor

`capacitor.config.json` در ریشه هست؛ انتشار استور بومی خارج محدودهٔ MVP polish است ([`mvp-scope.md`](./mvp-scope.md)).
