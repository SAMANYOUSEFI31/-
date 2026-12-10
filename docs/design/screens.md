# اسکریپت هندسه و اسکرین‌شات (D1 → D4)

`scripts/screens.mjs` اختیاری است و **داخل `npm test` یا CI پیش‌فرض اجرا نمی‌شود**.

## پیش‌نیاز

```bash
npm i -D playwright@1.49.0
npx playwright install chromium
```

Playwright عمداً به `package.json` قفل نشده تا CI/`npm audit` به‌خاطر مرورگر سنگین نشود. اگر ماژول نباشد، اسکریپت با پیام skip و exit ۰ خارج می‌شود.

## اجرا

```bash
# ترمینال A — سرور با quick-login
ENABLE_QUICK_LOGIN=true npm run dev

# ترمینال B
npm run screens
# یا: SCREENS_BASE_URL=http://127.0.0.1:3000 node scripts/screens.mjs
```

خروجی PNG در `.screens/` (gitignored):  
`battlefield|goals|more|archives|profile` × `320x568|390x844|1440x900|1920x1080`.

اسکریپت یک‌بار با `{ role: 'test_user' }` وارد می‌شود و `storageState` را برای همهٔ viewportها بازاستفاده می‌کند (جلوگیری از rate-limit).

## چه چیزی گزارش می‌شود

| سنجه | سخت/نرم |
|---|---|
| آیکون ناوبری با انحراف مرکز >۱px از خط اول برچسب | سخت (exit ۱) |
| اسکرول افقی سند (از جمله ۳۲۰) | سخت |
| هدف لمس <۴۴×۴۴ | گزارش نمونه‌ای (نرم؛ سؤال ح.۳) |
| متن بریده‌شده پشت `overflow:hidden` | گزارش نمونه‌ای (نرم) |

پس از D2، ریل start-align است؛ تأیید D4: `misalign=0` روی ناوبری در همهٔ اندازه‌ها.
