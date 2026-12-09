# KPI و رده‌بندی رویدادها

> لایهٔ `POST /api/events/batch` در **S1** پیاده شد (`server/routes/events.routes.ts` + `src/shared/analytics/`). متریک‌های ادمین موجود: [`../ADMIN_METRICS_AND_LOGIC.md`](../ADMIN_METRICS_AND_LOGIC.md).

## North Star

**ظرفیت اجرای پایدار:** در پنجرهٔ غلتان ۲۸روزه، سهم کاربرانی که پس از حداقل یک لغزش از روز استاندارد، دوباره به استاندارد برمی‌گردند و ≥۳ روز ثبت در همان پنجره دارند.

ضد‌متریک: تیک زیاد بدون کالبدشکافی بدهی واقعی، یا بستن هسته با paywall.

## KPI مرحله‌ای (پیشنهاد بتا)

| حوزه | KPI | آستانه | برچسب |
|---|---|---|---|
| فعال‌سازی | `d3_log_rate` | ≥ ۴۰٪ | [working default — unverified] |
| بازگشت | `return_48h_rate` | ≥ ۲۵٪ | [working default — unverified] |
| Offer | `guide_paywall_view_rate` | ≥ ۱۰٪ باز | [working default — unverified] |
| Offer | `bootcamp_convert_rate` | ≥ ۲٪ کوهورت اول | [working default — unverified] |
| هسته | `core_blocked_by_paywall` | باید ≈ ۰ | اقدام: رفع بلاک هسته |

اعداد بدون منبع فقط با برچسب بالا نگه داشته می‌شوند و فقط برای شاخصی که اقدام دارد. بازبینی پس از اتمام اولین کوهورت چرخهٔ ۳۰روزه یا ≥۱۰۰ کاربر فعال (هرکدام دیرتر). تا آن موقع مقایسهٔ کوهورت/فلگ بر پاس/رد مطلق ارجح است.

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
| `review_shown` | `scope` | آیا کارت مرور دیده می‌شود؟ (S2+) |
| `unlogged_prompt_shown` | — | آیا بازیابی ثبت‌نشده لازم است؟ (S2+) |
| `unlogged_resolved` | `resolution`: edited\|absent\|later | ترکیب بازیابی (S2+) |
| `return_next_move_shown` | `contextId` | آیا NextMove دیده می‌شود؟ |
| `return_next_move_accepted` | `contextId` | آیا پیشنهاد playbook قبول می‌شود؟ |
| `return_next_move_dismissed` | `contextId` | آیا نادیده گرفته می‌شود؟ |
| `return_next_move_custom` | `contextId` | آیا کاربر مسیر خودش را می‌نویسد؟ (متن هرگز ارسال نمی‌شود) |
| `goal_create_started` / `goal_create_abandoned` | `step` | اصطکاک ساخت هدف (S4) |
| `bank_opened` | `context` | آیا بانک عادت باز می‌شود؟ (S4) |

هر رویداد/متریک جدید بدون خط «تصمیمی که اطلاع می‌دهد» اضافه نشود.

## حریم

پیش‌فرض رویداد برای کاربران واردشده **روشن** است؛ کلید خروج در تنظیمات (`analyticsOptOut`) با یک خط آرام حریم. به‌روزرسانی متن حقوقی/حریم برای انسان علامت‌گذاری شده در [`DATA_RETENTION_AND_ACCOUNT_DELETION.md`](./DATA_RETENTION_AND_ACCOUNT_DELETION.md) و [`security-notes.md`](./security-notes.md).
