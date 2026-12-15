# KPI و رده‌بندی رویدادها

> لایهٔ `POST /api/events/batch` در **S1** پیاده شد (`server/routes/events.routes.ts` + `src/shared/analytics/`).  
> KPIهای حلقهٔ انضباط در **S5** داخل تب analytics ادمین محاسبه می‌شوند: `GET /api/admin/discipline-kpis` · `server/db/analyticsKpis.ts` · `AdminDisciplineKpisPanel`.  
> متریک‌های رشد/درآمد موجود: [`./ADMIN_METRICS_AND_LOGIC.md`](./ADMIN_METRICS_AND_LOGIC.md).  
> **بدون تب چهارم ادمین.**

## North Star

**ظرفیت اجرای پایدار:** در پنجرهٔ غلتان ۲۸روزه، سهم کاربرانی که پس از حداقل یک لغزش از روز استاندارد، دوباره به استاندارد برمی‌گردند و ≥۳ روز ثبت در همان پنجره دارند.

ضد‌متریک: تیک زیاد بدون مواجههٔ صادق با روز ناقص، یا بستن هسته با paywall.

## جدول tripwire (S5 — تصمیم سامان #۸)

بازبینی: بعد از اینکه **اولین کوهورت یک چرخهٔ ۳۰روزه را تمام کرد یا ≥۱۰۰ کاربر فعال شد — هرکدام دیرتر**. تا آن موقع **مقایسهٔ کوهورت/فلگ بر پاس/رد مطلق ارجح است**. عدد جدید اختراع نشود.

| متریک | تصمیمی که اطلاع می‌دهد | provisional tripwire | if crossed → action | review after |
|---|---|---|---|---|
| `return_48h_after_miss` | آیا مسیر بازگشت پس از لغزش کار می‌کند؟ | ≥ ۲۵٪ `[working default — unverified, hypothesis]` | تقویت return-path / کپی بازیابی؛ آزمایش A/B ساده در مقابل گروه کنترل | اولین کوهورت ۳۰روزه یا ۱۰۰ کاربر فعال (دیرتر) |
| `guide_paywall_view_rate` | آیا Offer دیده می‌شود بدون بستن هسته؟ | ≥ ۱۰٪ باز `[working default — unverified, hypothesis]` | اگر نزدیک ۰ و هسته بلاک است → رفع بلاک؛ وگرنه فقط کپی/جایگاه Offer | همان |
| `bootcamp_convert_rate` | آیا قیمت/ارزش Offer قابل دفاع است؟ | ≥ ۲٪ کوهورت اول `[working default — unverified, hypothesis]` | بازبینی قیمت/پیش‌نمایش؛ نه سخت‌تر کردن گیت هسته | همان |
| `core_blocked_by_paywall` | آیا Product≠Offer نقض شده؟ | باید ≈ ۰ | رفع بلاک هسته فوری | هر انتشار |
| `d3_log_rate` | — | **حذف از آستانهٔ مطلق** (فرضیهٔ فعال‌سازی؛ جایگزین: `time_to_first_tick` + `ticks_in_first_7_days`) | — | — |
| `time_to_first_tick` | فعال‌سازی واقعی چیست؟ | مقایسهٔ کوهورت/فلگ (بدون آستانهٔ مطلق) | اگر میانه خیلی دیر → اصطکاک آنبوردینگ | همان بازبینی |
| `ticks_in_first_7_days` | آیا هفتهٔ اول عادت می‌سازد؟ | مقایسه | اگر نزدیک ۰ → ساده‌سازی تعهد اولیه | همان |
| `review_decided_vs_shown` (weekly / goal_end) | مرور را نگه داریم یا ساده کنیم؟ | اگر عمدتاً dismiss/بدون تصمیم → ساده‌سازی | حذف یا کوتاه کردن کارت؛ نه nag بیشتر | همان |
| `goals_per_active_user` | Goals ارزش دارد؟ | مقایسه flag on/off | اگر ≈۰ با فلگ روشن → ورود Goals را برجسته‌تر کن (سامان #۹) | همان |
| `habits_per_goal` (median) | آیا عادت‌های هدف بیش‌ازحد یا خالی‌اند؟ | مقایسه | اگر میانه ۰ → اصطکاک ساخت عادت | همان |
| `bank_vs_custom_ratio` | بانک جایگزین سفارشی می‌شود؟ | مقایسه | اگر bank≈۰ → کشف‌پذیری بانک؛ اگر custom≈۰ → بانک را غنی‌تر نکن تا داده بیاید | همان |
| `goal_with_parent_rate` | سلسله‌مراتب استفاده می‌شود یا نادیده؟ | مقایسه | اگر ≈۰ → hierarchy را در UI ساده‌تر/پنهان‌تر کن | همان |
| `unlogged_resolution_mix` | جریان ثبت‌نشده لازم است؟ | اگر «ثبت‌نشده» رایج و later غالب است | نگه داشتن جریان؛ اگر نادر → ساده‌سازی prompt | همان |
| `goal_habit_vs_home_habit_tick_counts` | اهداف با خانه رقابت می‌کنند؟ | مقایسه سهم | اگر goal≫home → بار Battlefield؛ اگر goal≈۰ → کشف اهداف | همان |
| `dimension_distribution` | کدام ابعاد غالب‌اند؟ | — (اکتشافی) | اولویت محتوای بانک/کپی | همان |
| `ticks_by_hour_bucket` (Asia/Tehran) | آیا پیش‌فرض `nightOwlCutoffHour=4` درست است؟ | — (اکتشافی) | اگر تیک‌ها حول ۴ صبح انبوه است → بازبینی D8 | همان |

آستانه‌هایی که **اقدام تعریف‌شده ندارند** نگه داشته نمی‌شوند. بنچمارک جهانی ۳–۸٪ day-30 retention فقط context است، نه شاهد ایرانی.

## سؤالاتی که داده بعداً باید جواب بدهد (§۷.۳)

1. آیا کسانی که معنا می‌نویسند و مرور هفتگی می‌کنند بیشتر می‌مانند؟
2. آیا سلسله‌مراتب استفاده می‌شود یا نادیده (`goal_with_parent_rate`)؟
3. آیا عادت‌های هدف به‌اندازهٔ عادت‌های Home تیک می‌خورند؟
4. آیا بانک جای سفارشی را می‌گیرد (`bank_vs_custom_ratio`)؟
5. آیا «ثبت‌نشده» آن‌قدر رایج است که جریان بازیابی جدا لازم باشد؟
6. کدام ابعاد غالب‌اند (`dimension_distribution`)؟

## قرارداد نام رویداد (S1)

- `snake_case` انگلیسی پایدار  
- پیشوند مجاز برای ingest: `app_` · `review_` · `unlogged_` · `return_` · `goal_` · `bank_`  
- regex نام: `^[a-z]+(_[a-z0-9]+)+$`  
- props: شیء تخت از boolean / number / string ≤۶۴ کاراکتر — **بدون متن آزاد کاربر**  
- batch ≤۵۰؛ بافر کلاینت ≤۵۰۰ (drop-oldest) — `src/config/analyticsConfig.ts`  
- مهمان: هیچ رویدادی؛ `User.analyticsOptOut=true`: سرور ۲۰۴ و ذخیره نمی‌کند  
- derive-before-log: آنچه از جداول قابل محاسبه است رویداد نمی‌شود

### مجموعهٔ حداقل رویداد (تصمیم‌محور)

| رویداد | props (ids/enums) | تصمیمی که اطلاع می‌دهد |
|---|---|---|
| `app_opened` | `daysSinceLastBucket` | آیا بازگشت فعال‌سازی به اهرم نیاز دارد؟ |
| `review_shown` | `scope` | آیا کارت مرور دیده می‌شود؟ |
| `unlogged_prompt_shown` | — | آیا بازیابی ثبت‌نشده لازم است؟ |
| `unlogged_resolved` | `resolution`: edited\|absent\|later | ترکیب بازیابی ثبت‌نشده چیست؟ |
| `return_next_move_shown` | `contextId` | آیا NextMove دیده می‌شود؟ |
| `return_next_move_accepted` | `contextId` | آیا پیشنهاد playbook قبول می‌شود؟ |
| `return_next_move_dismissed` | `contextId` | آیا نادیده گرفته می‌شود؟ |
| `return_next_move_custom` | `contextId` | آیا کاربر مسیر خودش را می‌نویسد؟ (متن هرگز ارسال نمی‌شود) |
| `goal_create_started` / `goal_create_abandoned` | `step` | اصطکاک ساخت هدف کجاست؟ |
| `bank_opened` | `context` | آیا بانک عادت باز می‌شود؟ |

هر رویداد/متریک جدید بدون خط «تصمیمی که اطلاع می‌دهد» اضافه نشود.

### KPIهای مشتق از جداول (S5)

| KPI | منبع | تصمیمی که اطلاع می‌دهد |
|---|---|---|
| `time_to_first_tick` | User + DailyLog / GoalCheckin | فعال‌سازی واقعی چیست؟ |
| `ticks_in_first_7_days` | همان | آیا هفتهٔ اول عادت می‌سازد؟ |
| `return_48h_after_miss` | incomplete/missed → tick بعدی | بازیابی پس از لغزش |
| `review_decided_vs_shown` | Review + `review_shown` | مرور را ساده کنیم یا نگه داریم؟ |
| `goals_per_active_user` | Goal | Goals ارزش دارد؟ |
| `habits_per_goal` | GoalHabit | عادت‌های هدف خالی/سنگین‌اند؟ |
| `bank_vs_custom_ratio` | GoalHabit.bankItemId | بانک جایگزین سفارشی؟ |
| `goal_with_parent_rate` | Goal.parentId | سلسله‌مراتب استفاده می‌شود؟ |
| `unlogged_resolution_mix` | `unlogged_resolved` events | جریان unlogged لازم است؟ |
| `goal_habit_vs_home_habit_tick_counts` | GoalCheckin vs DailyLog | اهداف با خانه رقابت می‌کنند؟ |
| `dimension_distribution` | Goal/GoalHabit.dimension | کدام ابعاد؟ |
| `ticks_by_hour_bucket` | timestamps → Asia/Tehran | cutoff=۴ درست است؟ |

## حریم

پیش‌فرض رویداد برای کاربران واردشده **روشن** است؛ کلید خروج در تنظیمات (`analyticsOptOut`) با یک خط آرام حریم. به‌روزرسانی متن حقوقی/حریم برای انسان علامت‌گذاری شده در [`DATA_RETENTION_AND_ACCOUNT_DELETION.md`](./DATA_RETENTION_AND_ACCOUNT_DELETION.md) و [`../security-notes.md`](../security-notes.md).
