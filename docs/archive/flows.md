# نقشه‌های جریان داخل اپ

> **منسوخ برای رفتار فعلی (۲۰۲۶-۱۲-۱۴):** این نقشه‌ها پیش از M3/M4 کشیده شده‌اند (مثلاً `OnboardingWelcomeView` حالا خودِ «صفحهٔ وعده» است و تور پس از اولین چرخهٔ واقعی می‌آید، نه پیش از آن). رفتار فعلی محصول، با نمودار، در [`../current/flows/README.md`](../current/flows/README.md) است؛ ورود اول در [`reference/07`](../current/flows/07-first-run-account-reset.md).

مرجع مشخصات مراحل: [`cycle-journey-spec.md`](./cycle-journey-spec.md).  
کپی: [`copy-guidelines.md`](./copy-guidelines.md).

## نمای کلی سفر چرخه

```mermaid
flowchart TD
  A[آنبوردینگ / عهدنامه] --> B[هدف و معنا]
  B --> C[تعهد: ۵ پایه + مأموریت]
  C --> D[استاندارد ۸/۱۰ و ۱۰/۱۰]
  D --> E[اجرا: میدان نبرد]
  E --> F{مواجهه با نتیجه}
  F -->|روز استاندارد یا کمال| G[ادامه]
  F -->|روز ناقص / ثبت‌نشده| H[بازگشت]
  H --> I[کالبدشکافی اختیاری دلیل]
  I --> J[حرکت بعدی اختیاری]
  J --> E
  G --> K[مرور / اتاق فرماندهی]
  K --> L[رشد / دیوان / چرخه بعد]
  L --> B
```

## آنبوردینگ و عادت پنجم

تأیید از کد: `features/tour/*`, `features/habits/*`, `features/cycles/CreateCycleModal.tsx`, تست‌های `custom-habit-*` و `first-run-tour`.

```mermaid
flowchart LR
  W[OnboardingWelcome] --> T[FirstRunTour / عهد]
  T --> M[CreateCycleModal]
  M --> H[نام عادت پنجم customHabitTitle]
  H --> BF[میدان نبرد]
  BF --> P{چرخه بدون نام رکن پنجم؟}
  P -->|بله| Q[CustomHabitPrompt قابل رد]
  P -->|خیر| R[ادامه عادی]
```

- چهار پایهٔ مشترک + **عادت پنجم کاربرساز** روی اسلات پایدار `hardTask` (id دیتابیس عوض نمی‌شود).
- مأموریت ویژه برای کمال ۱۰/۱۰ اختیاری است.

## لاگ روزانه (میدان نبرد)

مسیر کانونی: `/battlefield` (`BattlefieldView`).

```mermaid
sequenceDiagram
  participant U as کاربر
  participant UI as BattlefieldView
  participant S as sync/write-ahead
  participant API as /api/logs
  U->>UI: تیک عادت
  UI->>S: optimistic + enqueue
  S-->>UI: امتیاز و گِیج فوری
  S->>API: replay هنگام آنلاین
  Note over UI: مرور تاریخ و سوایپ بی‌صدا — بدون soundFX
```

- امتیاز روز از موتور `src/engine` (۵ پایه → ۸/۱۰ استاندارد؛ + مأموریت → ۱۰/۱۰).
- کات‌آف شبانه از تنظیم `nightOwlCutoffHour` کاربر.

## کالبدشکافی (اختیاری)

```mermaid
flowchart TD
  D[روز ناقص پس از ثبت ناکافی] --> L[دعوت اختیاری به کالبدشکافی؛ تیک امروز باز است]
  L --> A[AutopsyModal]
  A --> R[دلیل شکست اختیاری]
  A --> N[یادداشت / اقدام اصلاحی]
  A --> C[بستن مرور اختیاری]
  C --> U[روز ناقص مرور‌شده؛ بنفش در هیتمپ؛ ثبت امروز از قبل باز بود]
```

S2b (D9): state «بدهی» حذف شد؛ حکم وقتی `remainingDays === 0` بدون gate لاگ/بدهی. قرارداد تست: `tests/contracts/incomplete-autopsy-contract.test.ts`. Amber/Emerald برای دلیل شکست استفاده نمی‌شود (رزرو معنایی).

## حرکت بعدی (return-path)

غیر هسته: `features/return-path/NextMoveCard.tsx`. پس از روز ناقص یک اقدام کوتاه از playbook؛ Accept / Dismiss / متن خود کاربر. حذف ماژول حلقه را نمی‌شکند.

## مراحل journey (خلاصه اجرایی)

| مرحله | سطح اصلی در اپ |
|---|---|
| هدف/معنا | `targetTheme` روی Cycle؛ CreateCycle / داشبورد |
| تعهد | CreateCycle + Battlefield |
| استاندارد | قوانین bootcamp + هیرو امتیاز |
| اجرا | Battlefield |
| مواجهه | گِیج / وضعیت روز |
| بازگشت | دعوت کالبدشکافی (بدون قفل تیک) + Autopsy + NextMove |
| مرور | Dashboard tabs |
| رشد | Court / Archives / چرخهٔ جدید |

## مسیرهای کلاینت

| مسیر | نقش |
|---|---|
| `/` · `/battlefield` | میدان نبرد |
| `/dashboard` · `/cycle` | اتاق فرماندهی |
| `/bootcamp` | راهنمای ماهانه (Offer) |
| `/more` · `/profile` · `/settings` | تنظیمات |
| `/archives` | کارنامه / بایگانی |
| `/goals` | اهداف سلسله‌مراتبی (پشت فلگ `goals`؛ **تب چهارم** ناوبری + میانبر «بیشتر» + بلوک «اهداف امروز» میدان — D2/خ.۲) |
| `/admin` | کنسول ۳تب (KPI حلقه داخل analytics) |

## اهداف امروز و undo تیک

روی میدان نبرد، زیر Home، بلوک «اهداف امروز» عادت‌های زمان‌بندی‌شدهٔ اهداف فعال را نشان می‌دهد. یک ضربه = `done`؛ ضربهٔ دوباره = undo به **ثبت‌نشده** از طریق `DELETE /api/goal-checkins` با `expectedRevision` و صف آفلاین `DELETE_GOAL_CHECKIN` (S5). «نشد» از منو = `missed`. Goals روی امتیاز/استریک Home اثر ندارند.
