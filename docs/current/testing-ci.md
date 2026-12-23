# راهنمای تست، لینت طراحی و گیت‌های CI (Testing & CI SSOT)

> **آخرین هم‌ترازی با کد:** ۱ دی ۱۴۰۵ / ۲۰۲۶-۱۲-۲۲ ([ADR-043](../decisions/043-postgres-aggregates-and-scale.md)) · پیش از آن ۳۰ آذر ۱۴۰۵ / ۲۰۲۶-۱۲-۲۱ (جدول نگهبان: تست ممیزی Gemini؛ تأییدشده مستقیم از `.github/workflows/ci.yml`، `package.json`، `tests/engine/wave-3-l1-truth.test.ts` و `tests/features/wave-4-ux-a11y.test.ts`)
>
> **منبع حقیقت برای:** ساختار پوشهٔ تست‌ها، دستورات راستی‌آزمایی محلی، سیستم Design Ratchet و ۱۰ گام اجباری خط لولهٔ CI.
>
> **آنچه در این سند نیست:** مراحل استقرار روی Vercel (`deployment-pwa.md`) و جزئیات بکاپ/بازیابی دیتابیس (`database-ops.md`).

## ۱. قوانین نشکستنی (Invariants)

1. **نصب قطعی و ران‌تایم ثابت:** در خط لولهٔ CI صرفاً از `npm ci` با مرجعیت `package-lock.json` روی **Node.js 22 LTS** (`>=22.0.0 <23.0.0`)، رانر `ubuntu-24.04` و سرویس `postgres:15-alpine` استفاده می‌شود.
2. **گیت‌های بدون دورزدن (Fail-Closed CI):** تمام گام‌های جاب `verify` بدون `continue-on-error` اجرا می‌شوند و شکست هر گام، کل پایپ‌لاین را متوقف می‌کند.
3. **پین‌کردن تغییرناپذیر اکشن‌ها:** تمام اکشن‌های شخص ثالث در `.github/workflows/ci.yml` منحصراً به هش کامل ۴۰ کاراکتری کامیت (Commit SHA) پین شده‌اند و دسترسی پیش‌فرض روی `permissions: contents: read` قفل است.
4. **قانون چرخ‌دندهٔ طراحی (**`Design Ratchet`**):** اجرای `npm run lint:design` نباید شمارش تخلفات طراحی (مانند `half_step_spacing`، `phantom_logical_inset` و `touch_target_under_44`) را افزایش دهد؛ افزایش شمارش = شکست CI.
5. **ممنوعیت** `npm audit fix --force`**:** رفع آسیب‌پذیری‌های High/Critical فقط به‌صورت کنترل‌شده و بدون ارتقای ماژور مخرب انجام می‌شود.

## ۲. وضعیت فعلی (Current State)

### دستورات استاندارد راستی‌آزمایی محلی

| دستور                          | کارکرد                                                                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                     | اجرای بازگشتی تمام فایل‌های `*.test.ts` زیر `tests/` با `scripts/run-tests.mjs` (Node native runner + `tsx`، `concurrency=1`) |
| `npm run lint`                 | بررسی تایپ‌های TypeScript: کلاینت و `shared/`، سپس سرور با `tsconfig.server.json` (`strictNullChecks`)                                                                                         |
| `npm run lint:design-tokens`   | یکپارچگی سیستم طراحی (ADR-033): `tokens.css` ساخته‌شده با `tokens.json` یکی است، کنتراست ۸۰۰ جفت، بدون رنگ خام/بازتعریف نام DS در CSS محصول، بدون `var()` بی‌تعریف، بدون `warning` منسوخ، بدون رنگ دلخواه در TS/TSX، هر کلاس نقشی تعریف شده باشد و پسوند شفافیت (`border-standard/40`) نداشته باشد (ADR-034) |
| `npm run tokens:build` · `tokens:check` · `tokens:contrast` | ساخت `design-system/tokens.css` و کپی‌های `pack-for-ai-studio/` از `tokens.json`؛ بررسی یکسانی؛ گزارش کنتراست |
| `npm run lint:design`          | اجرای Ratchet هم‌ترازی طراحی (`scripts/check-design.mjs`)                                                                     |
| `npm run docs:check-links`     | راستی‌آزمایی تمام لینک‌های نسبی Markdown در مستندات                                                                           |
| `npm run docs:check-touched`   | یادآور Docs-as-Code: اگر نسبت به `origin/main` کد تغییر کرده ولی هیچ سندی نه، هشدار می‌دهد (هرگز شکست نمی‌دهد) |
| `npm run build`                | بیلد کامل کلاینت (Vite)، سرور (esbuild) و تولید کلاینت Prisma                                                                 |
| `npm run db:migrations:verify` | تست کامل زنجیرهٔ مایگریشن‌ها روی دیتابیس یکبارمصرف محلی                                                                       |
| `npm run screens`              | آزمون اختیاری مرورگری با Playwright (خارج از `npm test`)                                                                      |

### ساختار پوشهٔ تست‌ها (`tests/`)

| پوشه               | حوزهٔ پوشش                                                          | تعداد تقریبی فایل‌ها |
| ------------------ | ------------------------------------------------------------------- | -------------------- |
| `tests/contracts/` | قراردادهای دامنه، کالبدشکافی، ریسپانسیو و اینواریانت‌ها             | ۱۷                   |
| `tests/engine/`    | موتور امتیاز، طول فصل، `goalsEngine`، `goalProgress`، روز مدنی قفل‌شده و حقیقت L1 | ۱۳                   |
| `tests/features/`  | UI/شل، اهداف، PWA، ادمین، تور، واژگان ممنوع، اصلاحات D1–D14 و کف موج ۴ | ۵۷                   |
| `tests/security/`  | احراز هویت، Impersonation و مرزهای دسترسی                           | ۸                    |
| `tests/server/`    | مسیرهای API، KPIها، `RepoError`، رپر Vercel و دیتابیس               | ۲۸                   |
| `tests/sync/`      | صف آفلاین، Replay، Reconciliation، `keyedLatestWriter` و `liveSync` | ۲۶                   |

### خط لولهٔ اجباری CI (`.github/workflows/ci.yml`)

روی `push` به `main` و `master` و روی `pull_request` به `main`، `master` و شاخه‌های یکپارچه‌سازی `mode-one` و `season-90` با `concurrency` (لغو اجرای قبلی در جریان) دو جاب اجرا می‌شود:

```mermaid
flowchart TD
    PUSH["Push (main, master) / Pull Request (main, master, mode-one, season-90)"]
    subgraph VERIFY["Job 1: verify (ubuntu-24.04 + Node 22 + postgres:15-alpine)"]
        G1["1. npm ci"]
        G2["2. npm audit --audit-level=high"]
        G3["3. npm run lint (TypeScript)"]
        G4["4. npm run lint:design-tokens"]
        G5["5. npm run lint:design (Ratchet)"]
        G6["6. npm run docs:check-links"]
        G7["7. npm test"]
        G8["8. npm run build"]
        G9["9. npm run db:migrations:verify"]
        G10["10. npm run db:restore:verify -- --e2e"]
        ART["Upload ci-diagnostics (14d retention, if: always)"]
        G1 --> G2 --> G3 --> G4 --> G5 --> G6 --> G7 --> G8 --> G9 --> G10 --> ART
    end
    subgraph DEPREV["Job 2: dependency-review (PR only)"]
        DR["dependency-review-action (fail-on-severity: high)"]
    end

    PUSH --> G1
    PUSH --> DR

```

- **آرتیفکت‌های تشخیصی (**`ci-diagnostics`**):** اسکریپت `scripts/ci-diagnostics.mjs` لاگ هر ۱۰ گام را پس از سانسور اسرار جمع‌آوری می‌کند و در پایان (حتی در صورت شکست) به مدت ۱۴ روز آپلود می‌شود.
- **یادآور Docs-as-Code (فقط PR، غیرمسدودکننده):** بعد از گام ۶ یک گام `scripts/check-docs-touched.mjs` اجرا می‌شود که اگر PR در `src/`، `server/`، `api/`، `prisma/` یا `server.ts` تغییر دارد ولی هیچ سندی تغییر نکرده، هشدار GitHub می‌دهد. این گام عمداً جزو ۱۰ گیت شکست‌دهنده نیست ([`AGENTS.md`](../../AGENTS.md) بخش Docs-as-Code).
- **حاکمیت وابستگی‌ها:** فایل `.github/dependabot.yml` به‌روزرسانی‌های `npm` و `github-actions` را هفتگی پایش می‌کند؛ Auto-Merge غیرفعال است.

### نقشهٔ تغییر ← تست قرارداد

| اگر این را تغییر می‌دهی | این تست‌ها باید سبز بمانند |
| --- | --- |
| مسیر Vercel یا export سرور | `tests/contracts/vercel-export-contract.test.ts` · `tests/contracts/api-routing-contracts.test.ts` |
| کالبدشکافی و روز ناقص | `tests/contracts/incomplete-autopsy-contract.test.ts` |
| یک منبع زمان اجرا برای نشان و آیکون | `tests/contracts/brand-assets-single-source.test.ts` |
| وضعیت اشتراک، فرود نرم و پل راهنما (شبیه‌سازی مسیر خرید روز ۱ تا روز ۴۵ و تمدید دستی) · قفل‌نشدن هسته | `tests/contracts/bootcamp-entitlement.test.ts` · `tests/server/wave-5-guide-routes.test.ts` · `tests/contracts/core-never-gated.test.ts` |
| اهداف و Undo چک‌این | `tests/server/goals-api.test.ts` · `tests/sync/offline-goals-queue.test.ts` · `tests/features/goals-fetch-bundle.test.ts` |
| قفل اتمیک اهداف موج ۱.۲ (۴۰۹ هم‌زمان، Retry پیش از سقف، miss پریزما) | `tests/server/wave-1-2-goals-concurrency.test.ts` |
| صف آفلاین موج ۱.۳ (revision زنجیره‌ای هدف، پاک‌سازی کش حذف، کمپکشن، قرنطینهٔ آبشاری) | `tests/sync/wave-1-3-offline-queue.test.ts` |
| پایداری کلاینت موج ۱.۴ (`analyticsOptOut`، پرداخت محلی، ۴۰۱/۴۰۰ پروفایل، بوت مهمان، تازه‌سازی نمایه، شناسهٔ فصل) | `tests/features/wave-1-4-client-stability.test.ts` |
| خطاهای تایپ‌شدهٔ مخزن | `tests/server/repo-errors.test.ts` |
| سخت‌سازی موج ۱.۱ (سانسور لاگ، ریت‌لیمیت، Fail-Closed، تاریخ) | `tests/security/wave-1-1-hardening.test.ts` |
| KPI، فهرست‌ها و رشد ادمین، پرداخت بی‌صاحب و اثر انگشت روی Postgres واقعی (در CI بدون skip) | `tests/server/admin-postgres.test.ts` |
| KPI انضباط | `tests/server/discipline-kpis.test.ts` · `tests/server/stabilization-server-kpis.test.ts` |
| حکم‌های ممیزی Gemini (تنفس زنجیره، قفل آینده، تیک آفلاین به‌موقع و `loggedOnDay`، Undo پایه، راهنمای مأموریت، کارت پایان فصل) | `tests/server/gemini-audit-items.test.ts` |
| واژگان ممنوع UI | `tests/features/glossary-banned-words.test.ts` |
| به‌روزرسانی PWA | `tests/features/pwa-auto-update.test.ts` (+ `scripts/pwa-two-build-repro.mjs`) |

## ۳. نقشه کد (Code Map)

| بخش                               | مسیر کد                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| خط لولهٔ CI و پیکربندی Dependabot | `.github/workflows/ci.yml` · `.github/dependabot.yml`                                          |
| جمع‌آوری لاگ‌های تشخیصی CI        | `scripts/ci-diagnostics.mjs`                                                                   |
| اجرای تست‌ها و لینت طراحی         | `scripts/run-tests.mjs` · `scripts/check-design.mjs`                                           |
| آزمون مرورگری به‌روزرسانی PWA     | `scripts/pwa-two-build-repro.mjs`                                                              |
| تست‌های قرارداد حساس              | `tests/contracts/` · `tests/sync/live-sync.test.ts` · `tests/sync/keyed-latest-writer.test.ts` |

## ۴. موارد باز و اقلام معوق (Open Questions & Deferred Items)

- **شاخهٔ محافظت‌شده (**`Protected Main`**):** به‌دلیل سازگاری با جریان کاری Direct-Push فعلی، به حالت `DEFERRED` ثبت شده است.
- **اتوماسیون ساخت APK اندروید:** به‌دلیل نبود پوشهٔ رهگیری‌شدهٔ `android/` در مخزن، ورک‌فلو حذف و به حالت `DEFERRED` منتقل شده است.
- **اقلام معوق زنجیرهٔ تأمین (غیرمسدودکننده):** SBOM، Artifact Attestation، مهاجرت ران‌تایم به Node.js 24 و سازگاری با Ubuntu 26.04.