# Bushido UX copy guidelines

**Source of truth** for Persian product copy in this repo.  
Merged from the interim PR #24 notes and the researcher guide (`docs/ux-copy-guide.md` in the project store). Prefer this file over older catalogs when they conflict; treat freeze rows in archived `docs/archive/COPYWRITING_AND_MICROCOPY_CATALOG.md` as obsolete.

**Audience:** product, frontend, Sensei strings, landing.  
**Goal:** human, natural, non-AI Persian — stoic / martial, not motivational theater.

---

## 1) Brand voice (one paragraph)

Talk to the user like a comrade-in-arms — not a motivational coach and not an empathic bot. Tell the truth briefly. Prefer numbers and verbs over adjectives. Don’t cartoon-celebrate success; don’t lecture failure. Help after a miss must be **short and actionable** — no sermon, no “don’t worry” that erases reality.

---

## 2) Do

1. Address with **تو**; short verb-led sentences.  
2. Keep Bushido lexicon stable: میدان نبرد، روز استاندارد، کمال تعهد، کالبدشکافی، روز ناقص، زنجیره خالص، اتاق فرماندهی، دیوان، سنسی، ماموریت ویژه، راهنمای ماهانه. (S2b: «بدهی باز» از UI حذف شد؛ فقط در docs/archive تاریخی بماند.)  
3. Persian digits via `toPersianDigits`.  
4. One message = one job. Button label repeats the same verb.  
5. Truth distinction: don’t conflate «ثبت نشد» with «انجام نشد».  
6. After a miss: reality → (optional) one next move. No forced interrogation. Failure reason stays **optional**.  
7. Sound/haptics only on deliberate commitments; date browse stays silent.  
8. Honest paywall: say exactly what money unlocks. Keep **Product ≠ Offer**.  
9. Empty states: one next step — no feature parade.  
10. If data is thin: ask a short question or give no advice.  
11. Let the user name their **عادت پنجم** (5th habit) in plain language during cycle onboarding — not only in settings.  
12. Digital product identity is **monthly** — do not hard-code Telegram cohort length («۲۱ روزه») into offer copy.

---

## 3) Don’t

| Don’t | Why | Bad market pattern |
|---|---|---|
| Freeze / artificial streak repair in copy | Freeze removed; Radical Truth | Finch “don’t worry” + repair |
| Life/universe sermons | Erodes dignity | «کائنات کمکت می‌کنه» |
| Dense emoji / seller «رفیق» | Instagram sales voice | Course landings |
| Fake progress (league, token-as-win) | Brief: no artificial win | Arcade habit apps |
| Therapy soothing instead of standard | Wrong identity | Soft reply to a burned day |
| Symmetrical three-column AI padding | Smells generated | «سه ستون زندگی شما…» |
| Guilt push notifications | Trust erosion | «دلتنگیم!» |
| Mixing Product and Offer in one claim | Price confusion | «با خرید، انضباط پیدا می‌کنی» |
| Melodrama as default UI | User asked to soften placeholder theater | «بی‌رحمانه»، «پولادین»، «ممهور»، «جنگجوی دلاور» |
| Discipline-index / phantom % as hero copy | Shelved from product UI | «شاخص انضباط با مخرج شبح» |

---

## 4) Lexicon swap

| Say | Don’t say |
|---|---|
| روز سوخته / افت | شکست خوردی، بازنده شدی |
| کالبدشکافی | چرا این کار را با خودت کردی؟ |
| حرکت بعدی | تو می‌تونی، بلند شو قهرمان |
| استاندارد روز | هدف رویایی زندگی |
| روز ناقص | جریمه، تنبیه، بدهی |
| زنجیره خالص | رکورد را نجات دادیم! |
| ثبت نشد | احتمالاً انجام ندادی (حدس) |
| اشتراک ماهانه راهنما | جادوی هوش مصنوعی / بوت‌کمپ ۲۱ روزه به‌عنوان هویت محصول |

---

## 5) AI-ish vs human

**AI-ish:** adjective piles, three symmetric tips, life-transformation promises, empty empathy, emoji, «مسیر رشد فردی شما».  
**Human Bushido:** verb + time/amount, clear rule, clear consequence, at most one practical suggestion.

---

## 6) Before → after (key surfaces)

### 6.1 Onboarding / empty cycle

**Before:** «به جمع هزاران نفری بپیوند… امروز بهترین نسخهٔ خودت را شروع کن ✨»  
**After:** «پنج پایهٔ روزانه. امتیاز کمتر از ۸ یعنی فردا تا کالبدشکافی قفل است. اگر آماده‌ای، عهدنامهٔ چرخهٔ ۹۰ روزه را ببند.»  
**Button:** `بستن عهدنامه و آغاز نبرد` (or equally short: `شروع چرخه ۹۰ روزه`)

### 6.2 Empty battlefield day

**Before:** feature parade (habits + friends + AI coach).  
**After:** «هنوز چیزی ثبت نشده. اولین پایه را همین امروز تیک بزن.»

### 6.3 Standard day

**Before:** «آفرین قهرمان!! 🔥…»  
**After:** «روز استاندارد با ۵ پایه تثبیت شد.» — no confetti/emoji.

### 6.4 Incomplete day / optional autopsy (S2b: no debt)

**Before:** «اوه نه! … با یک فریز زنجیره‌ات را نگه می‌داریم.» / English “Behavior Lock” theater. / «بدهی باز»  
**After:** «میدان نبرد قفل است. {n} روز سوختهٔ بررسی‌نشده داری. تا کالبدشکافی، ثبت امروز مجاز نیست.»  
**Button:** `انجام کالبدشکافی و رفع قفل`

### 6.5 Autopsy — reason label

**Before:** mandatory interrogation.  
**After:** «اگر می‌خواهی، یک مانع اصلی را علامت بزن. رد کردن هم مجاز است؛ بستن پرونده مهم‌تر از برچسب است.»

### 6.6 Next move (detachable)

**Before:** AI coach sermon.  
**After:** «کوچک‌ترین نسخهٔ معتبر یک عادت اصلی را همین امروز در ۱۵ دقیقه ببند.»  
Buttons: accept / own path / dismiss.

### 6.7 Unlogged ≠ undone

**Before:** «دیروز هیچ کاری نکردی.»  
**After:** «برای دیروز ثبتی نیست — هنوز نمی‌دانیم انجام شده یا نه. وضعیت را مشخص کن یا کالبدشکافی را باز کن.»

### 6.8 Weekly / goal-end review — strategic turn (PR-W2)

**Source of truth:** `src/config/reviewStrategicTurnCopy.ts`  
**Before:** «ادامه با همین» / «بازتنظیم» / «توقف هدف» without calm course framing.  
**After (labels):** «ادامه» · «تنظیم مسیر» · «پایان» — each with one short explanation line.  
**Framing:** «این یک تصمیم مسیر است: ادامه، تنظیم، یا پایان. مسیر را آگاهانه انتخاب می‌کنی.»  
**Tone:** intelligent course decision; never guilt, retreat-shaming, or failure lecture. Snooze stays on dismiss (X), not as a course option.

### 6.9 Monthly guide paywall

**Before:** «انضباط مادام‌العمر بخر؛ هوش مصنوعی کنارت هست!» / hard «۲۱ روزه» as product identity.  
**After:** «هستهٔ ثبت عادت آزاد است. اشتراک ماهانه راهنما ({قیمت} تومان / ۳۰ روز) درس‌ها، پیشرفت و کش آفلاین را باز می‌کند. تمدید دستی است.»

### 6.10 Notification

**Before:** «دلتنگتیم! …»  
**After:** «پایهٔ «عادت پنجم» هنوز برای امروز باز است. مهلت کات‌آف: ۴ بامداد.» — or silence while browsing history.

### 6.11 Goal habit — implementation intention (PR-W1)

**Surface:** Goals create/detail + habit bank only — never Battlefield tick / «اهداف امروز».  
**Label:** `قصد اجرا (اختیاری)`  
**Hint:** `یک نقشهٔ کوتاه برای لحظهٔ شروع و وقتی مانع پیش آمد. خالی بماند؛ اجباری نیست.`  
**Example (one line):** `مثال: اگر پشت میز نشستی آنگاه تایمر را بزن؛ و اگر حواس‌پرت شدی آنگاه یک دقیقه فقط فایل کار را باز کن.`  
**Tone:** calm plan, no guilt, no lecture. Do not paraphrase workbook exercises.

### 6.11b Goal create — soft checks (PR-W3)

**Source of truth:** `src/config/goalSoftChecksCopy.ts`  
**Surface:** `CreateGoalFlow` step 2 only — never Battlefield.  
**Framing:** «قبل از ثبت، سه پرسش کوتاه از خودت بپرس. پاسخ اجباری نیست.»  
**Questions:** ورودی‌محور بودن عادت‌ها · پیوند با معنای چرخه/چرایی · روشن بودن بازه.  
**Tone:** calm self-questions, not an exam; never block submit beyond existing title/placement minimums. No SMARTER wizard, no SWOT.

### 6.12 Freeze (legacy)

Do not show a freeze path. External conditions belong in autopsy notes — without promising Pure Streak repair.

### 6.12 Court / cycle end

**Before:** «تبریک!! تو یک افسانه شدی 🏆»  
**After:** «چرخه تمام شد. حکم بر اساس اجرای ثبت‌شده صادر می‌شود — تکمیل‌شده، ناقص و ثبت‌نشده صادق گزارش می‌شوند.»

---

## 7) Sensei sentence patterns

| Situation | Pattern |
|---|---|
| Quiet success | «{یک واقعیت یک‌خطی}.» |
| Miss | «{چه کم بود}. قدم بعدی: {یک عمل}.» |
| Data | «در {بازه}، {الگوی عددی}.» |
| Unknown | «داده کافی نیست.» یا یک سؤال دوگزینه‌ای |

**Good:** «در ۹۰ روز گذشته یکشنبه‌ها ضعیف‌ترین روزت بوده ({درصد}). یک تغییر کوچک همان روز را امتحان کن.»  
**Bad:** «یکشنبه‌ها انرژی‌ات پایین است؛ نفس عمیق بکش و خودت را دوست داشته باش.»

---

## 8) Ship checklist

- [ ] No decorative emoji?  
- [ ] ≤ two lines unless explaining a rule?  
- [ ] Button verb = outcome?  
- [ ] No freeze / streak-repair promise?  
- [ ] Product not mixed with Offer?  
- [ ] Soft tone still tells the truth?  
- [ ] Would a Finch/Fabulous/course landing sentence fit here unnoticed? If yes, rewrite.  
- [ ] No hard «۲۱ روزه» product identity?  
- [ ] No shelved discipline-index hero metric?

---

## 9) References

- Product Brief (WHY/HOW/WHAT; short help after miss)  
- `docs/mvp-scope.md`  
- `docs/shelved-ideas.md` (discipline index)  
- `docs/ideas-backlog.md` (Telegram bridge — do not build yet)  
- `src/features/return-path/nextMovePlaybook.ts`  
- Project-store researcher notes: competitor analysis / cycle feature map (user chooses next features)
