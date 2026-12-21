# فهرست تصمیم‌ها (محصول · طراحی · فنی)

این پوشه نقطهٔ ورود واحد برای تصمیم‌هایی است که سامان و عامل‌ها بعداً روی آن‌ها کار می‌کنند.

## دفتر تصمیم‌های مالک

[`owner-decisions.md`](./owner-decisions.md): هر انتخاب سامان روی کارت تصمیم، با تاریخ، دلیل، ردشده‌ها و PR. پیش از باز کردن بحث قدیمی بخوان؛ هر تصمیم تازه همان روز اینجا ثبت می‌شود.

## دفترچهٔ محصول (منبع زنده در store)

| سند | نقش |
|---|---|
| [product-decisions.store-snapshot-2026-12-10.md](./product-decisions.store-snapshot-2026-12-10.md) | اسنپ‌شات فقط‌خواندنی دفترچهٔ تصمیم |
| **منبع زنده** | Project store: `…/docs/product-decisions.md` (خارج از گیت) |

## ADRهای پایهٔ فنی (۰۰۱ تا ۰۰۸، این پوشه)

| ID | عنوان |
|---|---|
| [001](./001-prisma-hold-at-6.4.0.md) | قفل Prisma ۶.۴.۰ |
| [002](./002-node-22-lts.md) | Node 22 LTS |
| [003](./003-no-day-freeze.md) | حذف فریز روز |
| [004](./004-product-vs-offer.md) | Product ≠ Offer (**جایگزین‌شده** با ۰۴۰) |
| [005](./005-offline-first.md) | Offline-first |
| [006](./006-optional-failure-reason.md) | دلیل شکست اختیاری |
| [007](./007-vercel-path-query-routing.md) | Vercel `?path=` |
| [008](./008-goals-hierarchy-and-events.md) | اهداف سلسله‌مراتبی + رویدادها |

## ADRهای موج حلقه و کیفیت (این پوشه)

| ID | عنوان | وضعیت |
|---|---|---|
| [009](./009-remove-debt-product-state.md) | حذف state محصولی «بدهی» (S2b) | پذیرفته |
| [010](./010-pwa-update-self-heal.md) | به‌روزرسانی PWA و self-heal (#90) | پذیرفته (جزئیات اجرایی در deployment-pwa؛ ممکن است worker دیگر مدل را عوض کند) |
| [011](./011-typed-repo-errors.md) | خطاهای تایپ‌شدهٔ مخزن (D3) | پذیرفته |
| [012](./012-dual-backend-deferred.md) | تعویق یکسان‌سازی Prisma/memory | پذیرفته (عمداً معوق) |
| [013](./013-notifications-plan-deferred.md) | طرح اعلان‌ها بدون اجرا (S6) | طرح پذیرفته؛ اجرا معوق |
| [014](./014-discipline-loop-s0-s5.md) | بستن حلقهٔ انضباط S0–S5 | پذیرفته / shipped |
| [015](./015-design-wave-d0-d4.md) | موج طراحی D0–D4 | پذیرفته / تأیید شده |
| [016](./016-pwa-update-persist-safe-queue.md) | صف پایدار، hard-block ابدی آپدیت نیست | پذیرفته |
| [017](./017-desktop-page-column-bugfix.md) | ظرف صفحهٔ مشترک دسکتاپ (BA-64 باگ‌لِول) | پذیرفته |
| [018](./018-shell-docked-flat.md) | پوستهٔ docked/flat دسکتاپ + ریل دوحالته؛ پیل شناور فقط compact (BA-65 PR1) | پذیرفته (بازبینی) |
| [019](./019-habit-implementation-intention.md) | قالب اختیاری قصد اجرا روی عادت هدف (PR-W1) | پذیرفته |
| [020](./020-no-legacy-compat-without-users.md) | بدون کاربر فعال، بدون سازگاری legacy | پذیرفته |
| [021](./021-strategic-turn-review-copy.md) | کپی دوربرگردان راهبردی در مرور (PR-W2) | پذیرفته |
| [022](./022-goal-soft-checks.md) | سه چک نرم اختیاری فرم هدف (PR-W3) | پذیرفته |
| [023](./023-macro-flow-rules.md) | قواعد کلان فلو: حالت روز، صف سررسید، ایزوله‌سازی دمو، پایان واقعی (M0) | پذیرفته (اجرا: M1) |
| [024](./024-habit-goal-relationship.md) | رابطهٔ عادت ↔ هدف ↔ پایهٔ خانه (M0) | پذیرفته — گزینهٔ الف (سامان) · اجرا: M2 |
| [025](./025-cycle-end-review.md) | پایان چرخه = «مرور پایان چرخه» به‌جای دیوان/حکم (پاسخ الف۱) | پذیرفته (سامان) · اجرا: M3 |
| [026](./026-page-layer-rules.md) | قواعد لایهٔ صفحه: واژه‌نامه، تنظیمات چرخه، یک فرم ساخت چرخه، راهنمای یک‌باره | پذیرفته · اجرا: P1 |
| [027](./027-first-run-and-reset.md) | ورود اول (صفحهٔ وعده، نمونهٔ فقط‌خواندنی، تور، فرم کمینه) و بازنشانی واقعی | پذیرفته (سامان) · اجرا: M4 |
| [028](./028-silent-app-update.md) | به‌روزرسانی خاموش اپ در لحظهٔ امن؛ اعلان فقط جایگزین آخر (جایگزین ۰۱۰ و ۰۱۶) | پذیرفته (سپرده به Claude) |
| [030](./030-experience-and-robustness-pass.md) | گذر تجربه و پایداری: تیک پشت‌سرهم، پوستهٔ بدون هدر در دسکتاپ، حرکت از دکمهٔ بازکننده، یک عرض، مقیاس فاصله، پیشرفت اهداف، متن کمینه (جایگزین ۰۱۸) | پذیرفته (سپرده به Claude) |
| [031](./031-live-sync-tabs-devices.md) | به‌روزرسانی زنده بین تب‌ها (BroadcastChannel) و دستگاه‌ها (اثر انگشت هر ۱۰ ثانیه) بدون رفرش | پذیرفته (سپرده به Claude) |
| [032](./032-rail-and-responsive-system.md) | ستون کناری (منوی چرخه، نشانگر فعال، تراز، دکمهٔ باز/بستن) و سیستم تطبیقی ۸ وجهی: وسط‌چینی گروه (جایگزین در ADR-037)، مقیاس فونت rem + تیتر سیال، حاشیهٔ سیال، پله‌های مودال، رفع تداخل توکن container | پذیرفته (سپرده به Claude) |
| [033](./033-design-system-v6-single-source.md) | دیزاین سیستم v6: `tokens.json` تنها منبع (CSS ساخته‌شده)، نیت‌های معنایی (خطر قرمز، پاداش، زنجیره، حل‌شده؛ هشدار منسوخ)، نردبان سطح، فوکوس و انتخاب خنثی، کف ۱۲px، لایه‌ها، الگوهای OverflowMenu/InlineNotice/Disclosure، نگهبان‌های CI و ممیزی UI محصول | پذیرفته (سپرده به Claude) |
| [034](./034-one-interaction-language.md) | یک زبان تعامل در محصول: مقیاس فاصلهٔ بی‌نیم‌پله، هر دکمه یک قرارداد DS، انتخاب خنثی از ARIA، یک قرارداد فیلد (۱۶px، بی‌زوم iOS)، فوکوس اولیهٔ صادق مودال، خط جداکنندهٔ یک‌طرفه | پذیرفته (سپرده به Claude، دفتر ردیف ۳۳) |
| [036](./036-react-bridge-and-no-important.md) | صفحه‌ها فقط کامپوننت React پل را می‌خوانند (Button، OptionButton، RowButton، CardButton، ButtonLink، TextField/TextArea/SelectField)؛ `!important` از `tokens.css` حذف؛ گارد کلاس خام | پذیرفته |
| [035](./035-logical-properties-and-token-utilities.md) | ویژگی منطقی به‌جای فیزیکی، ابزار نام‌دار به‌جای مقدار دلخواه، `focus-container`؛ baseline گارد ۴۰ ← ۴ (استثنای پرداخت در ADR-037 لغو شد) | پذیرفته |
| [037](./037-native-responsive-design-language.md) | پوستهٔ نرم‌افزاری، پنج تراکم و یک فرم برای هر نقش، شامل پرداخت؛ گارد ظاهر در JSX | پذیرفته (مالک) |
| [038](./038-four-pillars-daily-mission-day-window.md) | چهار پایهٔ ثابت و وضعیت ساختاری روز به‌جای امتیاز ۰..۱۰؛ «مأموریت امروز» (`focusGoalHabitId`) و «روز پیشرو»؛ کات‌آف ۳ بامداد (۰..۴)؛ پنجرهٔ ثبت با تأخیر = امروز و دو روز منطقی قبل با داوری روز دستگاه؛ تنفس سه‌روزهٔ زنجیره؛ جملهٔ وعدهٔ PRD (جایگزین بخشی از ۰۰۸، ۰۲۴، ۰۲۶، ۰۲۷ و D10 در ۰۲۹) | پذیرفته (PRD مستقل سامان + م۱/م۲/م۳) · اجرا: موج ۱ |
| [039](./039-design-language-by-page-type.md) | زبان طراحی Astra به‌صورت اصل: الگو به نوع صفحه (وضعیت/فهرست/جزئیات/تنظیمات/فرم)، هفت نقش با یک فرم در پل React، انضباط رنگ، توکن‌های تراکم نقش‌ها، حس نرم‌افزار (هاور فقط اشاره‌گر دقیق، بدون کشش صفحه، کلید ۱ تا ۴)؛ میدان موج ۲ PRD؛ تعلق تاریخی روزهای بین دو فصل و انتقال هنگام حذف | پذیرفته (سپرده به Claude) · اجرا: الف۱ |
| [040](./040-cycle-pass.md) | گذرنامهٔ فصل: دو پلن (`cycle_pass_90d` ۱۸۹ هزار، `cycle_pass_annual` ۵۹۰ هزار تومان)، فصل اول ۳۰ روز رایگان یک بار برای هر حساب، `402 PASS_REQUIRED` فقط روی ساخت فصل و هدف تازه، مکث تا ۳۰ روز بین دو فصل، نگه‌داشت آفلاین ساخت ردشده (جایگزین ۰۰۴) | پذیرفته (PRD مستقل سامان + ت۸/ت۹) · اجرا: بریف ب |
| [029](./029-reference-audit-fixes.md) | اصلاحات بازبینی مرجع محصول D1 تا D14 (چرخهٔ پیش‌فرض، اهداف بی‌چرخه، بایگانی و بازگرداندن، زنجیرهٔ ارثی، «تلاش مجدد» صف، …) | پذیرفته (سپرده به Claude) |

## اسناد پشتیبان تصمیم

- **معماری کلان و تعیین تکلیف تصمیم‌های باز (M0):** [`../design/macro-architecture.md`](../design/macro-architecture.md) — بسیاری از موارد «باز» اسنپ‌شات در کد حل شده‌اند (§۱ و §۶ آن سند)
- **موارد سلیقه‌ای هم‌تراز (غیرقطعی):** [`taste-review.md`](./taste-review.md)

- طرح اعلان: [`../plans/notifications.md`](../plans/notifications.md)
- dual-backend: [`../plans/db-dual-backend-options.md`](../plans/db-dual-backend-options.md)
- نقشهٔ صفحه: [`../design/screen-map.md`](../design/screen-map.md)
- معماری اطلاعات: [`../design/information-architecture.md`](../design/information-architecture.md)
- پژوهش جهت پوسته: [`../research/design-direction-research.md`](../research/design-direction-research.md)
- ارزیابی ایده‌های دفترچه: [`../research/workbook-ideas-evaluation.md`](../research/workbook-ideas-evaluation.md)
- واژه‌نامه: [`../current/glossary-copy.md`](../current/glossary-copy.md)
