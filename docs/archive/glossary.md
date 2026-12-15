# واژه‌نامهٔ محصول بوشیدو

واژه‌نامهٔ **محصول/UX** (نه توکن‌های DS). توکن و اصطلاحات سیستم طراحی: [`../../design-system/18-glossary.md`](../../design-system/18-glossary.md).  
واژگان ممنوع UI: [`design/glossary-banned.json`](../design/glossary-banned.json).  
لحن: [`copy-guidelines.md`](./copy-guidelines.md).

| مفهوم | واژهٔ معیار فارسی | شناسه/کد | یادداشت |
|---|---|---|---|
| Cycle | **چرخه** | `Cycle` | بازهٔ تعهد ۳۰ یا ۹۰ روز (`lengthDays`) |
| Cycle meaning | **معنا یا چرایی چرخه** | `meaningSource` | جدا از «هدف» (Goals) |
| Goal | **هدف** | `Goal` | لایهٔ سلسله‌مراتبی جدا از Home |
| Goal why | **چرایی این بازه (اختیاری)** | فیلد دلیل هدف | نباید با معنای چرخه قاطی شود |
| Goal habit | **عادت هدف** | `GoalHabit` | روی امتیاز Home اثر ندارد |
| Habit bank | **بانک عادت** | `habitBank.ts` | کپی نسخهٔ ثابت به عادت هدف |
| Implementation intention | **قصد اجرا** | `intentionCue`…`intentionFallback` | اختیاری روی عادت هدف؛ «اگر محرک آنگاه اقدام؛ و اگر مانع آنگاه جایگزین»؛ نه در میدان |
| Goal soft checks | **سه پرسش کوتاه هدف** | `goalSoftChecksCopy.ts` | اختیاری روی ساخت هدف: ورودی‌محور · معنا · بازه؛ مسدودکننده نیست؛ نه در میدان (PR-W3) |
| Home habits | **پایه‌های میدان / عادت خانه** | ستون‌های DailyLog | ۵ پایه + مأموریت ویژه |
| Standard day | **روز استاندارد** | امتیاز ۸/۱۰ (۵/۵ تیک) | Emerald |
| Mastery day | **کمال تعهد** | ۱۰/۱۰ | Amber |
| Incomplete day | **روز ناقص** | `statusType: incomplete` | Crimson / `alert-*`؛ **نه «بدهی»** (S2b + ADR-020) |
| Unlogged | **ثبت‌نشده** | نبود ردیف DailyLog / GoalCheckin | ≠ شکست قطعی تا تعیین وضعیت |
| Autopsy | **کالبدشکافی** | `AutopsyModal` | اختیاری؛ دلیل شکست اختیاری |
| Reviewed autopsy | **پرونده مختومه** | `statusType: reviewed` | بنفش؛ پس از بستن کالبدشکافی |
| Pure streak | **زنجیره خالص** | Flame / orange | توکن معنایی تغییرناپذیر با تم |
| Cycle-end review | **مرور پایان چرخه** | `Review` scope=cycle_end؛ `CycleEndReview.tsx` | جایگزین «دیوان/دادگاه/حکم» (ADR-025، M3). پس از پایان بازه یا پایان زودهنگام؛ ثبتش چرخه را بایگانی می‌کند. واژه‌های دادگاه در UI ممنوع (Guard: `tests/features/m3-cycle-end-review.test.ts`) |
| Early end | **پایان زودهنگام** | `applyEarlyEnd` در `src/engine/cycleEnd.ts` | امروز آخرین روز؛ `plannedEndDate` برای خروج از بایگانی نگه داشته می‌شود (ADR-023 §۴) |
| Weekly review | **مرور هفتگی** | `Review` scope=weekly | پنجرهٔ غلتان از شروع چرخه |
| Goal-end review | **مرور پایان هدف** | scope=goal_end | |
| Strategic turn | **دوربرگردان راهبردی** | `reviewStrategicTurnCopy.ts` | تصمیم مسیر: **ادامه** / **تنظیم مسیر** / **پایان** — بدون گناه (PR-W2) |
| Battlefield | **میدان نبرد** | تب `battlefield` | خانهٔ اجرای روزانه |
| Command room | **اتاق فرماندهی** | داشبورد چرخه | |
| Sensei / Coach | **مربی / سنسی** | متن ثابت، بدون آمار جعلی | نام نهایی باز |
| Offer / Bootcamp | **راهنمای ماهانه (Offer)** | bootcamp | Product ≠ Offer |
| VIP | **سامورایی / VIP** | پلن‌های samurai_* | |
| Product event | **رویداد محصولی** | `ProductEvent` | opt-out؛ بدون متن آزاد حساس |
| Discipline KPIs | **KPI انضباط** | `/api/admin/discipline-kpis` | داخل تب analytics ادمین |
| Day freeze | — | حذف‌شده | آبی فریز دیگر state نیست؛ enum `FROZEN` هم حذف شد (ADR-020) |
| Debt (product) | — | حذف‌شده S2b | شناسه‌های داخلی هم به `incomplete` / `alert` منتقل شدند (ADR-020) |

تصمیم‌های باز نام‌گذاری در [`../decisions/product-decisions.store-snapshot-2026-12-10.md`](../decisions/product-decisions.store-snapshot-2026-12-10.md) و منبع زندهٔ store پیگیری می‌شوند.
