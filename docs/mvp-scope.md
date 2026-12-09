# Bushido MVP Scope

Status: **decided for implementation** (defaults noted where user input is still welcome).  
Sources: Product Brief بوشیدو, guide10 (21-day Telegram Bootcamp), existing repo docs (`DESIGN_SYSTEM.md`, `BUSINESS_LOGIC_AND_ENGINE.md`, `USER_JOURNEY_AND_UX.md`, `COPYWRITING_AND_MICROCOPY_CATALOG.md`, `BENCHMARKS.md`, `AGENTS.md`), vendored design system, and the running product surface (Battlefield / Command Room / Archives / Court lexicon).

## 0. Product identity (what already exists — and what every MVP decision must obey)

Repo docs are imperfect, but they converge on a coherent product. That identity shaped every design, UX, feature, and copy choice below.

### Who Bushido is

**Bushido Discipline OS** is a personal **discipline operating system** for the brand world of *sahandthegoat*: martial-stoic, Persian/RTL, dark-first, honest about failure. It is **not** a playful habit tracker, motivational quote app, social leaderboard, AI-chat coach, or arcade gamification shell.

Six pillars already encoded in the product: Discipline, Accountability, Ownership, Consistency, Execution, Mastery.

### Voice & brand surface

| Signal | Meaning for MVP |
|---|---|
| Lexicon | میدان نبرد، اتاق فرماندهی، کالبدشکافی، بدهی باز، روز استاندارد ۸/۱۰، کمال تعهد ۱۰/۱۰، زنجیره خالص، دیوان، سنسی، رونین/سامورایی |
| Tone | Direct «تو», verb-led, numbers over adjectives, zero emoji fluff, silent success / visible failure |
| Visual | Obsidian Z-axis surfaces, Discipline Crimson for *commitment* only, Amber locked to mastery/VIP/Sensei/total score, Emerald for standard execution, Flame Orange immutable for Pure Streak, Debt red for open failure, Violet for resolved autopsy |
| Interaction | Sound/haptics only on intentional commitments; date browse & nav stay silent; offline-first truthfulness |
| Metaphor | 90-day cycles as campaigns; daily battle; autopsy instead of guilt sermons — no streak freezes or arcade get-out-of-jail cards |

### What the built product already is

- **Core loop in code:** 5 foundation habits + optional special mission → standard/mastery scoring → debt lock until autopsy → Pure Streak + phantom-denominator discipline index → cycle dashboard → court/archives.
- **Access tiers:** Guest → Free Ronin → VIP Samurai → Admin; phone OTP; provider-neutral IRR billing (Zarinpal-ready).
- **Differentiator already present (keep):** radical truth + autopsy debt lock + stoic telemetry — not streaks alone.
- **Telegram Bootcamp (guide10):** same foundation habits and reporting culture as a **subscription content program** — without importing Telegram group arcade economies (جون / دونیت / صندوق جایزه) into the OS.

### How identity shaped MVP decisions

1. Bootcamp is an **Offer** layered on the Discipline OS, not a replacement identity — Product ≠ Offer (brief + existing VIP architecture).
2. Next-move-after-miss is short, optional, and stoic (help that is actionable) — never guilt, never chatty AI branding.
3. Monthly prepaid Toman billing fits Iranian market and existing payment adapter; no IAP theater.
4. Self-attested check-ins keep friction low; video-proof stays out of v1; **جون / lives economy is not part of the product** (historical Telegram note only — never enforced).
5. Design system vendoring must preserve semantic exclusivity (Crimson ≠ danger; Amber ≠ routine success; Flame never rethemed).
6. Copy for new surfaces reuses the Bushido lexicon (بوت‌کمپ، دوره ۲۱ روزه، اشتراک ماهانه بوت‌کمپ) — no SaaS-marketing tone.
7. **Day freeze removed:** incomplete days always interrupt Pure Streak; no excused-pause pass-through that softens truth.
8. **Failure reason is optional** and unobtrusive: facing the miss (closing autopsy debt) matters; taxonomy of why is helpful when offered, never blocking.
9. Keep only growth-meaningful metrics (standard/mastery scores, Pure Streak as consecutive execution truth, autopsy debt as accountability). Strip artificial urgency, vanity rewards, and group elimination games.

## 1. Product thesis (kept from the brief)

Bushido is a **discipline / execution system**, not a dressed-up habit tracker.

Core loop the MVP must make usable in real life:

**Goal/Meaning → Commitment → Standard → Execute → Face result → Continue or return → Review → Grow/reset**

Daily UX stays simple: *what am I committed to today, did I execute, what is the next step if not?*

## 2. What the MVP must prove

From the brief, MVP is a learning instrument. It must show whether users can:

1. Turn a simple meaning/goal into a limited set of real commitments + standards.
2. Log execution with low friction.
3. Stay in the product on hard days.
4. Return after a miss without the whole path being zeroed.
5. Sense value beyond generic habit tracking (weak signal of willingness to pay).

## 3. Must-have features (in-app)

| Area | Must-have | Why |
|---|---|---|
| Auth | Phone OTP + session (already present) | Iranian market; keep existing path |
| Discipline loop | Daily check of 4 core habits + optional 5th + special mission + hard task | Directly maps guide10 + existing Battlefield |
| Miss → next move | Short optional context + one suggested next action (accept / dismiss / own path) | Brief’s recovery hypothesis; **detachable differentiator** |
| Autopsy | Close open debt after a miss; **failure reason/time/notes optional** (no blocking validation client/server/offline) | Accountability without arcade pressure |
| Review | Lightweight period review (patterns that helped / blocked; continue / raise / reset) | Brief Review Point — no goal tree |
| Bootcamp product | Digitized guide10 curriculum as **Bootcamp** with day structure, rules, scoring summary, progress | Explicit ask: turn Telegram guide into digital product |
| Subscription | **Monthly** access plan for Bootcamp (+ soft VIP gates already in app) | Monetization path for Iranian audience |
| Billing | Provider-neutral adapter + Zarinpal-ready env; **simulator in non-prod**; fail-closed in prod without merchant | Existing architecture; Iranian card gateways (Zarinpal / similar) — Apple/Google IAP not primary |
| Offline | Local write-ahead for habit toggles + offline queue replay; cache Bootcamp catalog/progress | Keep existing sound approach; make Bootcamp readable offline once fetched |
| Design system | Full DS in-repo; semantic tokens only; DS components for new UI; lint against hard-coded values | Explicit requirement |
| Admin (minimal) | Existing users / subscriptions / analytics tabs stay; Bootcamp entitlement visible on user | Do not invent a 4th admin tab |

## 4. Explicitly deferred

- Full Goal Manager / KPI trees / project layers  
- Live AI coach as identity (deterministic Sensei copy may remain; not the differentiator)  
- Public leaderboards, donate prize pools, group cohort chat parity with Telegram  
- Video-message proof upload as scoring authority (Telegram-era reporting) — MVP uses **self-attested check-ins**; proof uploads later  
- Lives/جون elimination economy, donate pots, streak freezes, and other artificial gamification — **removed / never enforced**  
- Multi-device conflict perfection beyond current sync contracts  
- Deep personalization / JITAI risk prediction  
- Native Capacitor store release polish  

## 5. Minimal differentiator (non-core)

**Name:** Next Move after miss (`features/return-path`)  
**Behavior:** After an incomplete standard day, offer one short next action derived from a small static playbook (time shortage / postpone / external / unknown). User can accept, dismiss, or write their own.  
**Invariant:** Core product works if this module is removed or replaced. Discipline loop, Bootcamp access, and billing do not depend on it.

## 6. Monthly subscription product model (guide10 → app)

### What the guide becomes

| Telegram guide concept | In-app MVP |
|---|---|
| 21-day group execution window | `BootcampProgram` with 21 `BootcampDay` lessons + rules reference |
| 4 core habits + optional 5th + special mission + hard task | Same habit model already in Battlefield; Bootcamp days **link** to that standard |
| Topics / report formats | Content cards per day (how to report / standard definition) — text first |
| Score table, lives, donate, prize | **Not product mechanics.** Historical Telegram group notes only; no in-app enforcement or reward loops |
| Support review after day 21 | In-app review prompt + archive marker |

### Access gating

- **Free:** Discipline loop (commitments, daily log, basic review), Bootcamp **preview** (day 1 + rules overview).  
- **Bootcamp Monthly (`bootcamp_monthly`):** Full 21-day curriculum, progress sync, offline cache of enrolled program.  
- **Existing VIP plans:** Remain for deeper autopsy / Sensei extras already marketed; Bootcamp monthly is the **primary offer** tied to guide10. Default: VIP also unlocks Bootcamp (union of entitlements) so we do not strand existing messaging — **flagged for user confirmation**.

### Billing (Iran)

- Currency: **IRR/Toman** via domestic PSP (Zarinpal merchant id in env; adapter stays provider-neutral).  
- Model: **prepaid monthly** (not auto-recurring charge — Iranian cards/PSP recurring is fragile). Renewal = user pays again before/after expiry; grace **3 days** read-only Bootcamp access.  
- No dependency on App Store / Play Billing for MVP web/PWA.  
- Simulator gateway only outside public production.

### Default price (needs user input)

Default catalog price: **249,000 تومان / 30 days** for `bootcamp_monthly`. Change freely in `src/config/plans.ts`.

## 7. Data model (additive)

```
User
  + bootcampExpiresAt DateTime?
  + bootcampEntitled Boolean (derived from expiry || VIP union — see gating)

BootcampProgram { id, slug, title, durationDays, version, publishedAt }
BootcampDay { id, programId, dayIndex, title, bodyMd, habitFocus[], checklist[] }
BootcampEnrollment { id, userId, programId, startedOn, status }
BootcampProgress { id, userId, programId, dayIndex, completed, completedAt, note?, revision, lastClientOperationId? }
Subscription.planId includes bootcamp_monthly
```

Progress writes follow the same offline queue + revision pattern as `DailyLog`.

## 8. Offline strategy

1. **Habit / cycle mutations:** keep write-ahead localStorage + offline queue + replay (existing). Fix gaps only where tests prove breakage.  
2. **Bootcamp catalog:** cache last fetched program JSON in local storage keyed by `programId@version`.  
3. **Bootcamp progress:** enqueue `bootcamp.progress.upsert` operations; reconcile by `(userId, programId, dayIndex, revision)`.  
4. **Entitlement:** cache `bootcampExpiresAt` from `/api/me`; if offline and cache says active, allow read of cached content; mutations queue. If cache expired, show paywall shell (no content body).  
5. Service worker: cache app shell + DS fonts/CSS; network-first for API.

## 9. Design system adoption

- Canonical package lives at `/design-system` (tokens, docs 01–18, components, fonts, assets).  
- App imports `design-system/tokens.css` + `design-system/components/bundle.css`.  
- React access via `src/design-system` bridge (semantic components / CSS-class wrappers).  
- Product-only tokens (e.g. streak flame) live as **semantic aliases** on top of DS tokens — never raw hex in feature UI.  
- `npm run lint:design-tokens` fails on hard-coded hex/rgb in `src/**` except allowlisted bridge files.

## 10. Architecture stance on the existing repo

Keep: phone auth, Prisma + memory fallback, provider-neutral payments, offline queue, Battlefield discipline math, admin 3-tab structure.  
Refactor: hard-coded styling toward tokens; plan catalog toward Bootcamp monthly; add Bootcamp feature module.  
Do not: rewrite the whole sync stack in MVP; do not make Telegram social features a blocker.

## 11. Success signals (beta thresholds — set before interpreting)

Proposed defaults (user may override):

- ≥ 40% of starters log on day 3  
- ≥ 25% return to log within 48h after a missed standard day  
- ≥ 10% of active users open Bootcamp paywall; ≥ 2% convert in first cohort  

## 12. Open questions (non-blocking defaults chosen)

See Project store summary. Short list:

1. VIP ∪ Bootcamp entitlement vs separate SKUs — **default: union**.  
2. Exact monthly price — **default: 249,000 تومان**.  
3. Lives/جون economy — **settled: do not enforce; not part of the app product**.  
4. Self-attested vs proof upload — **default: self-attested**.  
5. Auto-renew UX copy — **default: manual prepaid renewal**.  
6. Day freeze — **settled: removed everywhere**.  
7. Failure reason — **settled: optional / unobtrusive; no blocking validation**.
