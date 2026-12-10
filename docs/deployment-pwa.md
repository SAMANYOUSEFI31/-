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
| به‌روزرسانی امن | `src/shared/pwa/swUpdateManager.ts`, `updateSafety.ts`, `updateSafetySignals.ts`, `AppUpdateBanner` |

### مدل به‌روزرسانی (prompt امن + اعمال خاموش در لحظهٔ امن)

1. پس از دیپلوی، `sw.js` با build id تازه بایت‌به‌بایت عوض می‌شود و `registration.update()` روی open/resume و هر ۵ دقیقه صدا زده می‌شود؛ `bushido-build.json` هم دوره‌ای چک می‌شود.
2. SW روی `install` با `skipWaiting` خود را فعال می‌کند (**self-heal** برای PWAهای گیرکرده — نگاه کنید به «تصمیم C» پایین) و روی `activate` با `clients.claim` کلاینت‌ها را می‌گیرد.
3. **Hard-gate برای Reload پوسته** فقط چیزهایی است که با reload از بین می‌روند:
   - mutation در پرواز (RAM)
   - فوکوس فرم / contenteditable
   سقف تلاش reload برای هر build: ۲ (جلوگیری از حلقه).
4. **صف آفلاین در `localStorage` سخت‌گیر نیست.** ردیف‌های صف روی دستگاه دوام دارند و بعد از reload هم می‌مانند؛ بنابراین خالی نبودن صف **هرگز** دکمهٔ «اعمال نسخه» را برای همیشه `disabled` نمی‌کند. بنر دلیل را صادقانه می‌گوید و خط تشخیصی (`diagnosticLine`) را نشان می‌دهد / در console با `[PWA] update-safety` لاگ می‌کند.
5. **اعمال خاموش (بدون کلیک)** وقتی hard-safe است:
   - تب `hidden` ≈۸ثانیه
   - تب مرئی بعد از idle ≈۱۲ثانیه (۵ثانیه اگر `forceUpdate`)
   - ناوبری SPA (`pushState` / `popstate`)
   - بلافاصله بعد از خالی شدن صف آفلاین در همان تب (پل sync → `notifyOfflineQueuePersisted` → `refreshUpdateSafety`)
   - اگر صف هنوز پر است، silent apply تا ≈۲۰ثانیه صبر نرم می‌کند؛ بعد از آن با صف پایدار هم پیش می‌رود. **کلیک دستی کاربر این صبر را دور می‌زند.**
6. اگر hard-blocked است، بنر با دکمهٔ ۴۴px و دلیل disable؛ وقتی hard-safe شد دکمه با affordance کهربایی «اعمال نسخه» پررنگ و فعال است (حتی اگر صف advisory باشد).
7. کلیدهای lookalike مثل `bushido_offline_queue_v1` آپدیت را قفل نمی‌کنند؛ پارتیشن‌های guest/user دیگر فقط در تشخیص advisory دیده می‌شوند و sync فقط owner فعال را drain می‌کند.
8. **Force / حداقل نسخه (D):** در `bushido-build.json` می‌توان `forceUpdate: true` و/یا `minClientBuild` گذاشت:
   - بیلد: `BUSHIDO_FORCE_UPDATE=1` و/یا `BUSHIDO_MIN_CLIENT_BUILD=<id>`
   - اگر `forceUpdate` باشد یا `minClientBuild` با `APP_BUILD_ID` کلاینت فرق داشته باشد → حالت الزامی (کپی بنر + idle کوتاه‌تر)؛ همچنان **بدون** reload روی فرم/in-flight.
9. هدرهای Vercel: `no-cache` برای `/sw.js`، `/`، `/index.html`، `/manifest.json`، `/bushido-build.json`؛ `immutable` برای `/assets/*`.

### تصمیم C — چرا `skipWaiting` شرطی نشد

حذف `skipWaiting` از `install` به الگوی کلاسیک Workbox نزدیک‌تر است، ولی بدون تله‌متری و rollout مرحله‌ای، **خودِ مسیر self-heal که در #90 برای PWAهای گیرکرده ثابت شد را می‌شکند** (two-build repro به `skipWaiting` در install وابسته است). mitigations فعلی: گیت reload روی hard-safety، صبر نرم صف، سقف تلاش reload، بازیابی chunk در `boot-shell.js`، و network-first برای HTML. تا وقتی اثبات ایمنی بدون شکستن self-heal نداریم، C را عمداً انجام نمی‌دهیم.

ADRها: [`decisions/010-pwa-update-self-heal.md`](./decisions/010-pwa-update-self-heal.md)، [`decisions/016-pwa-update-persist-safe-queue.md`](./decisions/016-pwa-update-persist-safe-queue.md).

## Capacitor

`capacitor.config.json` در ریشه هست؛ انتشار استور بومی خارج محدودهٔ MVP polish است ([`mvp-scope.md`](./mvp-scope.md)).
