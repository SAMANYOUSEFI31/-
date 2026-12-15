# ADR-016 — صف آفلاین پایدار، hard-block ابدی برای آپدیت نیست

- **وضعیت:** پذیرفته (پس از مشاهدهٔ بنر گیرکرده روی لپ‌تاپ بعد از #90 / #94) — **جایگزین‌شده با [ADR-028](./028-silent-app-update.md)**
- **تاریخ:** ۲۰ آذر ۱۴۰۵ / ۱۰ دسامبر ۲۰۲۶
- **مرتبط:** [`010-pwa-update-self-heal.md`](./010-pwa-update-self-heal.md)، [`../current/deployment-pwa.md`](../current/deployment-pwa.md)

## زمینه

بعد از مدل A/B/D (#94) بنر «نسخهٔ جدید آماده است» هنوز با پیام همگام‌سازی صف و دکمهٔ کم‌رنگ می‌ماند. علت: `isSafeToApplyAppUpdate` خالی بودن **هر** پارتیشن صف (`guest` / `user_*`) را hard-gate می‌کرد. Sync فقط owner فعال را drain می‌کند؛ آیتم گیرکرده یا صف guest بیگانه هرگز خالی نمی‌شود → دکمه برای همیشه `disabled`.

صف آفلاین در `localStorage` است و بعد از reload حفظ می‌شود (تأیید شده در ممیزی‌های پیشین). بنابراین خالی بودن صف برای «از دست ندادن داده» شرط لازم reload نیست.

## تصمیم

1. **Hard-gate reload / Apply:** فقط in-flight (RAM) و فوکوس فرم.
2. **Pending queue:** advisory — کپی صادقانه + `diagnosticLine` در بنر/console؛ دکمهٔ اصلی به‌محض hard-safe پررنگ و فعال.
3. **Silent auto-apply:** ترجیح صبر نرم ≈۲۰ثانیه برای drain؛ بعد از آن با صف پایدار هم اعمال می‌شود. کلیک دستی صبر را دور می‌زند.
4. **Never-lose-data / no-reload-loop:** صف در localStorage می‌ماند؛ سقف ۲ تلاش reload per build حفظ می‌شود.

## پیامدها

- کاربر روی تب مرئی دیگر منتظر خالی شدن ابدی صف نمی‌ماند.
- پارتیشن‌های foreign در تشخیص دیده می‌شوند ولی آپدیت را قفل نمی‌کنند.
- تست: `tests/features/pwa-auto-update.test.ts` (سناریوی stuck/guest + soft-wait).
