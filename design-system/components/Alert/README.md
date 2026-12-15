**رده:** هسته (هر محصولی به آن نیاز دارد)

پیام وضعیت درون صفحه که تا رفع موقعیت می‌ماند.

**ورودی‌ها:** `intent` (`info`، `success`، `danger`؛ `warning` منسوخ و نام مستعار `danger`)، `title`، `children`، `action`، `onClose`.
**توکن‌ها:** `bg-{intent}-subtle`، `border-{intent}-subtle`، آیکون `icon-{intent}`؛ متن خنثی برای خوانایی؛ عنوان خطا `text-danger`.
**قواعد:** هر Alert آیکون ثابت نیتش را دارد. متن = چه شد + چه کنم. خطا و هشدار `role="alert"`، بقیه `status`.
