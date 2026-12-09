# KPI و رده‌بندی رویدادها

> پورت فشرده از Context `docs/analytics-kpi-plan.md`. لایهٔ `POST /api/events/batch` هنوز روی main پیاده نیست (seam در `server/routes/index.ts`). متریک‌های ادمین موجود: [`../ADMIN_METRICS_AND_LOGIC.md`](../ADMIN_METRICS_AND_LOGIC.md).

## North Star

**ظرفیت اجرای پایدار:** در پنجرهٔ غلتان ۲۸روزه، سهم کاربرانی که پس از حداقل یک لغزش از روز استاندارد، دوباره به استاندارد برمی‌گردند و ≥۳ روز ثبت در همان پنجره دارند.

ضد‌متریک: تیک زیاد بدون کالبدشکافی بدهی واقعی، یا بستن هسته با paywall.

## KPI مرحله‌ای (پیشنهاد بتا)

| حوزه | KPI | آستانهٔ یادشده در mvp-scope |
|---|---|---|
| فعال‌سازی | `d3_log_rate` | ≥ ۴۰٪ |
| بازگشت | `return_48h_rate` | ≥ ۲۵٪ |
| Offer | `guide_paywall_view_rate` | ≥ ۱۰٪ باز |
| Offer | `bootcamp_convert_rate` | ≥ ۲٪ کوهورت اول |
| هسته | `core_blocked_by_paywall` | باید ≈ ۰ |

دیگر شاخص‌ها: `oath_complete_rate`, `custom_habit_named_rate`, `standard_day_rate`, `next_move_lift`, `review_point_completion`, `cycle_complete_rate`, `renewal_manual_30d`.

## قرارداد نام رویداد

- `snake_case` انگلیسی پایدار  
- پیشوند: `auth_` · `cycle_` · `daily_` · `autopsy_` · `return_` · `review_` · `offer_` · `sync_` · `ui_`  
- بدون متن آزاد کاربر در properties (طول/hash به‌جای یادداشت خام)

نمونهٔ رویدادهای هسته (طراحی؛ پیاده‌سازی تدریجی در طرح journey):  
`cycle_created`, `daily_habit_toggled`, `daily_day_status_set`, `autopsy_closed`, `return_next_move_accepted`, `offer_paywall_viewed`, `offer_purchase_succeeded`.

## حریم

اولویت self-hosted و حداقل PII؛ opt-out رویدادهای محصولی هنوز تصمیم باز طرح journey است.
