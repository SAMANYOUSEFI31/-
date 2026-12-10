# اسکریپت هندسه و اسکرین‌شات (D1)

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
`battlefield|goals|more|archives|profile` × `390x844|1440x900|1920x1080`.

## چه چیزی گزارش می‌شود

| سنجه | سخت/نرم در D1 |
|---|---|
| آیکون ناوبری با انحراف مرکز >۱px از خط اول برچسب | سخت (exit ۱) |
| اسکرول افقی سند | سخت |
| هدف لمس <۴۴×۴۴ | گزارش نمونه‌ای (نرم تا D2) |
| متن بریده‌شده پشت `overflow:hidden` | گزارش نمونه‌ای (نرم) |

پس از اصلاح R-NAV-ALIGN در D2، همان اسکریپت باید misalign ریل را صفر گزارش کند.
