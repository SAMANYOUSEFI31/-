# طرح بازآرایی معماری (خلاصهٔ وضعیت)

منبع کامل هماهنگی در Context: `plans/architecture-refactor.plan.md`.

## انجام‌شده روی main (تأیید با git log)

| موج | نتیجه |
|---|---|
| وابستگی‌های امن بدون Prisma major | #25 |
| Node 22 | #27 |
| routes: health+auth | #30 |
| routes: cycles+logs | #31 |
| routes: ai/bootcamp/payment/admin | #33 |
| Admin سه تب | #35 |
| Auth/Archives/Profile split | #36 |
| Dashboard + Navbar split | #37 |
| PWA auto-update | #34 |

## باقی‌مانده (از طرح)

- دسته‌بندی پوشه‌ای `tests/`
- dedupe security/config سرور
- slim کردن `App.tsx`: **بخش اصلی انجام شد (موج ۵، ۲۰۲۶-۱۲-۲۰)**؛ بوت/همگام، نوشتن روز، جهش‌های چرخه و توست به هوک‌های `src/app/` رفتند (۲۱۵۴ → حدود ۱۰۸۰ خط). باقی‌مانده: گروه‌بندی حدود ۵۰ پراپ `AppTabShell`/`AppModalHost` ([`architecture.md`](../current/architecture.md) §۴ بند ۶).
- تجزیهٔ Battlefield
- facadeهای Context
- ماژول داخلی sync
- بازنشستگی stubها
- Prisma 7 / Express 5 اختیاری دیرتر

اسنپ‌شات روزاانه برای نویسندگان docs: [`../archive/STATUS.md`](../archive/STATUS.md).
