# Bushido MVP Scope

Status: **decided for implementation** (defaults noted where user input is still welcome).  
Sources: Product Brief بوشیدو, guide10 (Telegram Bootcamp heritage), existing repo docs, vendored design system, and the running product surface.

## 0. Product identity (what already exists — and what every MVP decision must obey)

Repo docs are imperfect, but they converge on a coherent product. That identity shaped every design, UX, feature, and copy choice below.

### Who Bushido is

**Bushido Discipline OS** is a personal **discipline operating system** for the brand world of *sahandthegoat*: martial-stoic, Persian/RTL, dark-first, honest about failure. It is **not** a playful habit tracker, motivational quote app, social leaderboard, AI-chat coach, or arcade gamification shell.

Six pillars already encoded in the product: Discipline, Accountability, Ownership, Consistency, Execution, Mastery.

### Voice & brand surface

| Signal | Meaning for MVP |
|---|---|
| Lexicon | میدان نبرد، اتاق فرماندهی، کالبدشکافی، روز ناقص، روز استاندارد ۸/۱۰، کمال تعهد ۱۰/۱۰، زنجیره خالص، راهنمای ماهانه |
| Tone | Direct «تو», calm and adult, numbers over adjectives; canonical rules in `docs/copy-guidelines.md` (Radical Truth without melodrama or AI padding) |
| Visual | Obsidian Z-axis surfaces, Discipline Crimson for *commitment* only, Amber locked to mastery/VIP/Sensei/total score, Emerald for standard execution, Flame Orange immutable for Pure Streak, Alert red for incomplete day, Violet for reviewed autopsy |
| Interaction | Sound/haptics only on intentional commitments; date browse & nav stay silent; offline-first truthfulness |
| Metaphor | 90-day cycles as campaigns; daily battle; autopsy instead of guilt sermons — no streak freezes or arcade get-out-of-jail cards |

### What the built product already is

- **Core loop in code:** 4 shared foundation habits + **user-defined 5th habit** + optional special mission → standard/mastery scoring → optional autopsy on incomplete days (no debt, no tick lock) → Pure Streak → cycle dashboard → court when `remainingDays === 0` (honest completed/incomplete/unlogged).
- **Access tiers:** Guest → Free Ronin → Monthly guide (`bootcamp_monthly` id) → VIP Samurai → Admin; phone OTP; provider-neutral IRR billing.
- **Differentiator already present (keep):** radical truth + autopsy return path (without tick lock) + stoic telemetry — not streaks alone.
- **Telegram Bootcamp (guide10):** shared *core* habits/accountability culture only. Digital product does **not** inherit non-core cohort details (hard 21-day identity, group lives, donate pots).

### How identity shaped MVP decisions

1. Monthly guided content is an **Offer** on the Discipline OS, not a replacement identity — Product ≠ Offer.
2. Next-move-after-miss is short, optional, and stoic — never guilt, never chatty AI branding.
3. Monthly prepaid Toman billing fits Iranian market; no IAP theater.
4. Self-attested check-ins keep friction low; video-proof stays out of v1; **جون / lives economy is not part of the product**.
5. Design system vendoring must preserve semantic exclusivity.
6. Copy for new surfaces follows `docs/copy-guidelines.md` (human, short, non-AI).
7. **Day freeze removed.**
8. **Failure reason is optional** and unobtrusive.
9. Keep growth-meaningful metrics (standard/mastery, Pure Streak, incomplete/reviewed days, discipline KPIs). **Discipline index (امتیاز انضباط / phantom denominator) is shelved from UI** — see `docs/shelved-ideas.md`.
10. Users can **name their personal 5th habit** per cycle (maps to `hardTask` logging slot).

## 1. Product thesis (kept from the brief)

Bushido is a **discipline / execution system**, not a dressed-up habit tracker.

Core loop the MVP must make usable in real life:

**Goal/Meaning → Commitment → Standard → Execute → Face result → Continue or return → Review → Grow/reset**

Daily UX stays simple: *what am I committed to today, did I execute, what is the next step if not?*

## 2. What the MVP must prove

From the brief, MVP is a learning instrument. It must show whether users can:

1. Turn a simple meaning/goal into a limited set of real commitments + standards (including a personal 5th habit).
2. Log execution with low friction.
3. Stay in the product on hard days.
4. Return after a miss without the whole path being zeroed.
5. Sense value beyond generic habit tracking (weak signal of willingness to pay).

## 3. Must-have features (in-app)

| Area | Must-have | Why |
|---|---|---|
| Auth | Phone OTP + session (already present) | Iranian market; keep existing path |
| Discipline loop | Daily check of 4 shared habits + **user-defined 5th** + special mission | Maps core accountability without locking Telegram cohort rules |
| Miss → next move | Short optional context + one suggested next action | Brief’s recovery hypothesis; detachable |
| Autopsy | Optional invite after incomplete day; failure reason optional; no debt / no tick lock | Accountability without arcade pressure |
| Review | Weekly (Home) + goal_end + cycle_end decision cards | Brief Review Point |
| Goals | Hierarchical goals (depth ≤2) + goal habits + bank/custom; no Home score impact | Closed discipline loop beyond Home |
| Habit bank | Versioned static library copied on choose | Faster commitment without locking custom |
| Monthly guide | Digitized curriculum as subscription content; lesson count data-driven | Offer layer; not hard-coded “21-day product” |
| Subscription | **Monthly** access plan (`bootcamp_monthly` id kept for continuity) | Monetization path |
| Billing | Provider-neutral adapter + Zarinpal-ready; simulator in non-prod | Existing architecture |
| Offline | Local write-ahead + offline queue; cache guide catalog/progress | Keep existing approach |
| Design system | Full DS in-repo; lint against hard-coded values | Explicit requirement |
| Admin (minimal) | Existing 3 tabs; entitlement visible on user | No 4th tab |

## 4. Explicitly deferred

- Live AI coach as identity  
- Public leaderboards, donate prize pools, group cohort chat parity with Telegram  
- Video-message proof upload as scoring authority — MVP uses **self-attested check-ins**  
- Lives/جون elimination economy, donate pots, streak freezes, artificial gamification  
- **Discipline index UI** (shelved; formula retained in engine — `docs/shelved-ideas.md`)  
- **Telegram Bootcamp bridge during cohort window** (noted only — `docs/ideas-backlog.md`)  
- Deep personalization / JITAI risk prediction  
- Native Capacitor store release polish  
- Push/reminder infrastructure (S6 design-only until Saman approves)  

**Shipped (no longer deferred):** hierarchical Goals + Habit Bank + weekly/goal_end reviews + discipline KPIs inside admin analytics (S3–S5). Goal Tree is **not** deferred.

## 5. Minimal differentiator (non-core)

**Name:** Next Move after miss (`features/return-path`)  
**Behavior:** After an incomplete standard day, offer one short next action derived from a small static playbook. User can accept, dismiss, or write their own.  
**Invariant:** Core product works if this module is removed.

## 6. Monthly subscription product model (Offer layer)

### What carries over from Telegram guide — and what does not

| Heritage concept | Digital product |
|---|---|
| Shared foundation habits + accountability culture | Same Battlefield loop |
| Optional personal 5th habit («عادت پنجم»; not Telegram «کار سخت روز») | **Implemented** as cycle `customHabitTitle` / `customHabitSubtitle` on the stable `hardTask` log slot; collectible in create-cycle onboarding + first-entry prompt |
| Cohort “21-day window” | **Not product identity.** Curriculum lesson count is `program.days.length`; access is **monthly** |
| Score table, lives, donate, prize | Historical notes only; never enforced |
| Support review after cohort end | Optional review prompt later |

### Access gating

- **Free:** Discipline loop + guide **preview** (day 1 + rules overview).  
- **Monthly (`bootcamp_monthly`):** Full curriculum, progress sync, offline cache.  
- **VIP plans:** Remain; default VIP also unlocks monthly guide (union) — flagged for confirmation.

### Billing (Iran)

- Currency: **IRR/Toman**; prepaid monthly; grace **3 days** read-only.  
- Default catalog price: **249,000 تومان / 30 days**.

## 7. Data model (additive)

```
Cycle
  + customHabitTitle String?
  + customHabitSubtitle String?

User
  + bootcampExpiresAt DateTime?   // internal entitlement field name kept for migration safety

BootcampProgress { userId, programId, dayIndex, completed, ... }  // internal table name kept
Subscription.planId includes bootcamp_monthly
```

Progress writes follow the same offline queue + revision pattern as `DailyLog`. Cycle custom habit updates go through existing `UPDATE_CYCLE` offline queue.

## 8. Offline strategy

Unchanged: write-ahead + queue for habits/cycles; cache guide program JSON; enqueue progress upserts; entitlement cache from `/api/me`.

## 9. Design system adoption

Canonical package at `/design-system`; bridge at `src/design-system`; `npm run lint:design-tokens`.

## 10. Architecture stance on the existing repo

Keep: phone auth, Prisma + memory fallback, payments, offline queue, Battlefield math, admin 3-tab structure.  
Refactor: guide copy/identity toward monthly digital product; custom habit on cycles; shelve discipline-index UI.  
Do not: rewrite sync stack; do not make Telegram social features a blocker.

## 11. Success signals (beta thresholds — set before interpreting)

- ≥ 40% of starters log on day 3  
- ≥ 25% return to log within 48h after a missed standard day  
- ≥ 10% of active users open monthly guide paywall; ≥ 2% convert in first cohort  

## 12. Open questions (non-blocking defaults chosen)

1. VIP ∪ monthly guide entitlement vs separate SKUs — **default: union**.  
2. Exact monthly price — **default: 249,000 تومان**.  
3. Lives/جون economy — **settled: do not enforce**.  
4. Self-attested vs proof upload — **default: self-attested**.  
5. Auto-renew UX copy — **default: manual prepaid renewal**.  
6. Day freeze — **settled: removed**.  
7. Failure reason — **settled: optional**.  
8. Discipline index — **settled for now: shelved from product UI**.  
9. Telegram bridge — **backlog only**.
