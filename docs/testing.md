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

Runner: `scripts/run-tests.mjs` — Node native test runner با `tsx`، concurrency=1، کشف بازگشتی فایل‌ها. دسته‌بندی پوشه‌ای هنوز انجام نشده ([`STATUS.md`](./STATUS.md)) ولی runner از قبل زیرپوشه را می‌خواند.

## دسته‌بندی مفهومی (فعلی روی دیسک: flat)

| دسته | نمونه فایل‌ها |
|---|---|
| Engine / دامنه | `engine.test.ts`, `rules-and-special-mission-unification.test.ts`, `debt-autopsy-contract.test.ts` |
| Sync / offline | `offline-queue-ownership`, `sync-orchestrator`, `sync-reconciliation`, `phase-6-*`, `visibility-refetch` |
| Auth / security | `phone-auth`, `security`, `profile-privilege-integrity`, `admin-impersonation-boundary` |
| Payment / bootcamp | `phase-5a-payment-integrity`, `payment-subscription-status`, `bootcamp-entitlement` |
| Features / UI contracts | `first-run-tour`, `custom-habit-*`, `admin-view-tab-split`, `dashboard-navbar-split`, `pwa-*` |
| Server / DB / Vercel | `phase-2c-production-db-honesty`, `vercel-export-contract`, `api-routing-contracts`, `backup-restore-proof` |
| A11y | `phase-6-5a-modal-accessibility`, `phase-6-5b-navigation-accessibility`, `phase-6-5c-payment-accessibility` |

تعداد تقریبی روی اسنپ‌شات: **۶۶** فایل تست.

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
- تغییر قفل بدهی/کالبدشکافی → `debt-autopsy-contract`
- تغییر entitlement → `bootcamp-entitlement`
