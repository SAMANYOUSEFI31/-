**رده:** هسته (هر محصولی به آن نیاز دارد)

برچسب کوتاه وضعیت یا دسته؛ متن یک یا دو کلمه.

**ورودی‌ها:** `intent` (`neutral`، `brand`، `info`، `success`، `danger`، `reward`، `streak`، `resolved`؛ `warning` منسوخ). سه نیت پیشرفت آیکون پیش‌فرض ندارند: آیکون ثابتشان (`Award`، `Flame`، `ShieldCheck`) را با `icon` بده، `emphasis` (`subtle` پیش‌فرض، `bold`)، `dot`، `icon` (پیش‌فرض: آیکون نیت در گونهٔ ملایم؛ `false` برای حذف).
**توکن‌ها:** `bg-{intent}-subtle` + `text-{intent}` + `border-{intent}-subtle`؛ پررنگ: `bg-{intent}-bold` + `text-on-{intent}`.
**قواعد:** ملایم پیش‌فرض است؛ پررنگ فقط برای یک برچسب مهم در نما. `brand` برای «ویژه» یا «جدید»، نه وضعیت. Badge قابل‌کلیک نیست.
