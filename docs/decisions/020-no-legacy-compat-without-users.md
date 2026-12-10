# ADR-020 — بدون کاربر فعال، بدون سازگاری legacy

- **وضعیت:** پذیرفته (این PR)
- **تاریخ:** آذر ۱۴۰۵ / ۱۰ دسامبر ۲۰۲۶
- **مرتبط:** ADR-003 (بدون فریز روز)، ADR-009 (حذف state بدهی)، preference store «no active users»

## زمینه

اپ هنوز کاربر فعال ندارد. نگه‌داشتن اثرانگشت معنای قدیمی، نام‌های داخلی `debt` / `burned_*`، و مسیرهای adopt برای دادهٔ پیش‌ازاین فقط پیچیدگی و ریسک کپی/توکن غلط می‌آورد.

## تصمیم

1. **قانون محصولی:** تا وقتی کاربر واقعی اعلام نشده، سازگاری با داده/متن/کلید قدیمی به‌خاطر «کاربر موجود» ممنوع است؛ جاروی کامل ارجح است.
2. **معنای چرخه:** فقط `meaningSource='user'` و نمونه‌های خنثی (`SAMPLE_MEANING_EXAMPLES`)؛ اثرانگشت‌های `LEGACY_DEFAULT_MEANINGS` / `legacy_default` / `LegacyMeaningPrompt` حذف شدند.
3. **نام‌گذاری دامنه:**
   - `burned_unresolved` → `incomplete`
   - `burned_resolved` → `reviewed`
   - توکن CSS `debt-*` → `alert-*` (سرخ اخطار / روز ناقص)
   - متریک‌ها: `incompleteUnresolvedCount` / `incompleteReviewedCount` / `incompleteDaysCount`
   - Prisma `DayStatus`: `STANDARD` | `INCOMPLETE` (حذف `FROZEN` و `BURNED`)
4. **شیم‌های storage/auth:** adopt از کلیدهای unscoped قدیمی حذف؛ boot فقط purge می‌کند.

## پیامدها

- migration یک‌بارمصرف برای enum و `meaningSource`؛ CI migration + backup-restore باید سبز بماند.
- وقتی کاربر واقعی آمد، هر سازگاری لازم باید صریحاً تصمیم گرفته شود — پیش‌فرض «نگه دار» نیست.
- ADR-003/۹ از این پس به شناسه‌های جدید ارجاع می‌دهند؛ اسناد زنده (`STATUS`، glossary، DESIGN_SYSTEM) هم‌تراز می‌شوند.
