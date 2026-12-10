# راهنمای تست

## اجرا

```bash
npm test                 # همهٔ *.test.ts زیر tests/ (recursive)
npm run lint             # TypeScript
npm run lint:design-tokens
npm run lint:design      # ratchet هم‌ترازی طراحی (D1)
npm run screens          # اختیاری؛ Playwright محلی — نه در npm test
npm run build
npm run docs:check-links # لینک نسبی Markdown
```

Runner: `scripts/run-tests.mjs` — Node native test runner با `tsx`، concurrency=1، کشف بازگشتی.

## ساختار واقعی روی دیسک

شش پوشهٔ موضوعی (ریشه flat خالی است):

| پوشه | نقش | تعداد تقریبی `*.test.ts` (اسنپ‌شات main پس از D4) |
|---|---|---:|
| `tests/contracts/` | قراردادهای دامنه / کالبدشکافی / اینواریانت | ۱۲ |
| `tests/engine/` | موتور امتیاز، طول چرخه، goalsEngine | ۹ |
| `tests/features/` | UI/شل، Goals، PWA، ادمین، تور، glossary | ۳۸ |
| `tests/security/` | auth، impersonation، privilege | ۷ |
| `tests/server/` | API، KPI، RepoError، Vercel، DB | ۱۸ |
| `tests/sync/` | صف آفلاین، replay، reconciliation | ۲۱ |
| **جمع** | | **≈ ۱۰۵** |

شمارش را با `find tests -name '*.test.ts' | wc -l` روی checkout تازه تأیید کنید؛ `STATUS.md` ممکن است pass count را جداگانه گزارش کند.

## CI (`.github/workflows/ci.yml`)

روی push/PR به `main`/`master`:

1. Node 22 + `npm ci`
2. `npm audit --audit-level=high`
3. `npm run lint`
4. `npm run lint:design-tokens`
5. `npm run lint:design` (ratchet؛ افزایش شمارش = fail)
6. `npm run docs:check-links`
7. `npm test`
8. `npm run build`
9. `npm run db:migrations:verify` روی Postgres یک‌بارمصرف سرویس

## قراردادهای حساس

- تغییر مسیر Vercel/`server` export → `vercel-export-contract` + `api-routing-contracts`
- تغییر کالبدشکافی / روز ناقص (پس از S2b بدون بدهی) → `incomplete-autopsy-contract` (نام فایل legacy)
- تغییر entitlement → `bootcamp-entitlement`
- Goals / undo checkin → `goals-api` · `offline-goals-queue` · `goals-fetch-bundle`
- RepoError → `repo-errors`
- KPI انضباط → `discipline-kpis`
- واژگان ممنوع UI → `glossary-banned-words`
- PWA update gating → `pwa-auto-update` (+ اسکریپت `scripts/pwa-two-build-repro.mjs`)
