**رده:** تخصصی (فقط محصول مرتبط)

ناوبری اصلی اپ و PWA در پایین صفحه.

**ورودی‌ها:** `items` ([{id,label,icon,badge}])، `value` / `defaultValue`، `onChange`، `label`، `fixed`.
**قواعد:** ۳ تا ۵ مقصد، هر کدام آیکون + برچسب. مقصد فعال `aria-current="page"` و زمینهٔ `bg-selected` دارد (نه رنگ برند). ارتفاع هر مقصد از `touch-target-comfortable` بیشتر است. پایینش `safe-bottom` رعایت می‌شود. نشان عددی با `bg-brand-bold`.
**نشان تعداد:** `badge` و `badgeLabel` (متن مخفی برای صفحه‌خوان، مثل «مورد تازه»).
