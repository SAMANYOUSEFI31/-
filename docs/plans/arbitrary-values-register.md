# Arbitrary values register (S0)

> Report only — **change none** in this PR.  
> Each row: value · where · apparent origin · goal served · how to check · suggestion.  
> Origin labels: `measured` · `benchmark(context)` · `copied` · `working default` · `unknown`.

---

## Scoring & day taxonomy

| Value | Where | Origin | Goal | How to check | Suggestion |
|---|---|---|---|---|---|
| ~~0..10 day score (+1 per habit, +2 special mission, +3 standard bonus, cap 10)~~ | — | — | — | — | **removed** by the owner's standalone PRD ([ADR-038](../decisions/038-four-pillars-daily-mission-day-window.md)): no numeric score |
| Standard = all 4 pillars (`pillarsDoneCount === 4`) | `bushidoCalculations.computeDailyProperties` | owner PRD | Non-negotiable daily bar | engine + UI | **keep** |
| «روز پیشرو» = Standard + today's mission done | `shared/engine/dayFocus.ts` | owner PRD | Stretch through a goal habit | engine tests | **keep** |
| Late-log window = today + 2 previous logical days | `shared/engine/dayEditWindow.ts` | owner boundary م۲ | Honest backfill without rewriting old days | engine + server tests | **keep** |
| Streak breather = 3 days (E+1..E+3) | `STREAK_BREATHER_DAYS` | owner boundary م۱ | Gap between cycles without losing streak | engine tests | **keep** |
| Vulnerable habit if ratePct < 70 | `bushidoCalculations` (~OCR comment) | `copied` (OCR page note) / unverified | Surface weak pillars | metrics.vulnerableHabits | **keep** until measured; label working default |
| Discipline level bands (e.g. پایدار ۶۰–۷۹٪) | engine + ADMIN/BUSINESS docs | `unknown` / docs claim OCR | Coach + admin labels | compare doc vs code constants | audit in S2b/S5; shelved index UI stays shelved |
| Sensei / court grade thresholds (e.g. ≥85 → A+) | `deterministicSensei.ts` | `unknown` | Verdict colour | unit snapshots | **keep** pending coach audit D11 |

---

## Cycle length & court

| Value | Where | Origin | Goal | How to check | Suggestion |
|---|---|---|---|---|---|
| 90-day cycle / +89 endDate | engine, CreateCycle, Archives, App, Context, autopsy utils, types comment, heatmap | `working default` / historical product | Campaign length | create cycle & metrics | **change** → `lengthDays` 30\|90 `[decided]` |
| Heatmap `length: 90` | `TacticalHeatmap90.tsx`, ChartLoadingFallback | tied to 90-day assumption | Visual campaign map | visual + tests | **change** with lengthDays; name legacy |
| `elapsedDays`/`remainingDays` capped to 90 | `bushidoCalculations` | same | Progress | engine | **change** use lengthDays |
| `isCourtReady` logsCount ≥ **85** | `bushidoCalculations:553` | `unknown` | Prevent verdict with sparse data | engine; breaks for 30-day | **remove** gate in S2b `[decided: D9]` |
| `needsIntervention` if incompleteUnresolvedCount ≥ 2 | engine coachMessage | `unknown` | Nudge review | coach copy | **change/remove** with D9 |
| VIP plan `durationDays: 90` / annual 365 | `shared/config/plans.ts` | Offer pricing | Billing period | payment tests | **keep** (not Cycle.lengthDays) |
| Admin tier extend default 90 days | AdminView / AdminUsersTab | `unknown` | Ops convenience | admin manual | **keep** (ops) |
| Analytics UI range `90d` | AdminView | `unknown` | Chart window | admin | **keep** |

---

## Time boundary & calendar

| Value | Where | Origin | Goal | How to check | Suggestion |
|---|---|---|---|---|---|
| `nightOwlCutoffHour` default **4** | schema User default; `dateUtils.getLogicalTodayDate`; seeds | `working default` unverified for IR users | Night-owl logical day | `logical-today-cutoff.test.ts`; later `ticks_by_hour_bucket` | **keep** `[decided: D8]`; do not onboard |
| Clamp cutoff 0–23 | `dateUtils` | sanity | Valid hour | unit | **keep** |

---

## Reviews & events (planned tunables) `[decided: D6]`

| Value | Where (planned) | Origin | Goal | How to check | Suggestion |
|---|---|---|---|---|---|
| Weekly window 7 days | `reviewConfig.ts` (S2) | `working default` | Cadence | review_decided_vs_shown | **keep** as tunable |
| Snooze 24 h | same | `working default` | Reduce nag | event later vs shown | **keep** tunable |
| Review note ≤ 280 chars | same + zod | `working default` | Bound storage; never in events | validation tests | **keep** |
| Events batch ≤ 50 | analytics config (S1) | `working default` | Payload size | server tests | **keep** tunable |
| Client buffer ≤ 500 drop-oldest | same | `working default` | Bound localStorage | unit | **keep** tunable |
| Event prop string ≤ 64 chars | server zod (S1) | `working default` | No free text | security tests | **keep** |
| Event name regex `^[a-z]+(_[a-z0-9]+)+$` | server (S1) | contract | Stable taxonomy | security tests | **keep** |
| Goal max duration start+89 | schema validation (S3) | align with cycle max | Bound goals | server tests | **keep** `[decided]` |
| Goal hierarchy max depth 2 | goalsEngine | product lock | Simplicity | engine tests | **keep** `[decided]` |
| Hierarchy single parent | Goal.parentId | product lock | v1 simplicity | engine | **keep**; migratable later |

---

## Default / seed strings (meaning)

| Value | Where | Origin | Goal | How to check | Suggestion |
|---|---|---|---|---|---|
| `انضباط پایدار و تمرکز روی یک هدف واقعی` | CreateCycleModal, ArchivesView when theme empty | `working default` hidden | Avoid empty theme | grep + create flow | **remove** S2; meaning required `[decided]` |
| `تسلط بر سحرخیزی و دیسیپلین آهنین` | `bushidoCalculations` empty cycle seed | `working default` | Demo metrics | grep | **remove**/legacy_default migrate |
| `تسلط بر سحرخیزی، ۱۰۰ ساعت کار عمیق و ثبات در ورزش روزانه` | `initialData.ts`, `server/db/base.ts` seed | demo | Seed realism | grep | migrate meaningSource; fix naming S2 |
| Placeholder «تسلط بر سحرخیزی…» | CreateCycleModal ×2 | copy | UX hint | UI | **change** wording S2 |
| Sensei copy «سحرخیزی» | `deterministicSensei.ts` | stale naming | Coach | grep سحرخیز | **change** → تنظیم خواب S2 |
| API_ROUTING example Wake Up / سحرخیزی | `docs/API_ROUTING.md` | stale | Docs | docs:check | **change** S2 |
| Min meaning length 3 non-space | planned CreateCycle validation | `working default` `[decided]` | Force intentional meaning | unit | **keep** |

---

## Offer / monetization (out of Goals scope; registered)

| Value | Where | Origin | Goal | How to check | Suggestion |
|---|---|---|---|---|---|
| bootcamp_monthly **249000** Toman | `plans.ts` | `unknown` / market | Offer price | payment | **keep** (do not touch) |
| samurai_90days **199000** | plans | `unknown` | VIP | payment | **keep** |
| samurai_annual **590000** | plans | `unknown` | VIP | payment | **keep** |
| **۳ روز** مهلت پس از پایان اشتراک | plans features copy + entitlement code paths | `working default` / `[claimed in docs]` overview | Grace read | entitlement tests | **keep**; label unverified |
| Guide preview day 1 only (free) | bootcamp entitlement | product | Funnel | entitlement tests | **keep** |

---

## Rate limits & security

| Value | Where | Origin | Goal | How to check | Suggestion |
|---|---|---|---|---|---|
| Auth window **15 min** | `server/middleware/security.ts` | `working default` / common practice | Brute-force slowdown | security tests / AUTH_RATE_LIMIT_POLICY | **keep** |
| Auth IP max **40** / window | same | `working default` | Spray resistance | security tests | **keep**; revisit if false positives |
| Auth identifier max **10** / window | same | `working default` | Per-account brute force | security tests | **keep** |
| API general **100 req / 1 min / IP** | `apiRateLimiter` | `working default` | Abuse ceiling | middleware | **keep**; events route should share/limit |
| OTP attempt ceilings | schema/otp routes | see otp module | Safety | server tests | **keep** (out of scope detail) |

---

## UI / nav / UX magic

| Value | Where | Origin | Goal | How to check | Suggestion |
|---|---|---|---|---|---|
| Bottom nav **3** tabs | Navbar mainTabs; `grid-cols-3` | shell design BA-24 | Thumb reach | `adaptive-shell-nav.test.ts` | **keep** for Goals entry `[decided: D4]` |
| Milestone ping: elapsed≥30 or streak≥7 on profile tab | NavbarMobileNav | `unknown` | Upsell hint | UI | review; may be unrelated to Goals |
| Habit card / icon sizes | AGENTS / DESIGN_SYSTEM | design system | Affordance hierarchy | design-token lint | **keep** |
| Failure reasons = 4 canned | AutopsyModal | product | Optional taxonomy | autopsy tests | **keep**; not amber/emerald |

---

## Analytics KPI thresholds (docs)

| Value | Where | Origin | Goal | How to check | Suggestion |
|---|---|---|---|---|---|
| d3_log_rate ≥ **40%** | `docs/analytics-kpi.md`, mvp-scope | `working default, unverified, hypothesis` | Activation tripwire | needs n + action | keep only if action defined; else drop `[decided: §7.3]` |
| return_48h ≥ **25%** | same | same | Recovery | same | same |
| paywall view ≥ **10%** | same | same | Offer curiosity | same | same |
| convert ≥ **2%** | same | same | Offer conversion | same | same |
| North Star window **28** days + ≥3 logs after slip | analytics-kpi | `unknown` / proposal | Durable execution | admin later | revisit S5 |
| Global benchmark 3–8% day-30 retention | brief §7.3 | `benchmark(health/fitness global)` | Context only | — | **do not** use as IR pass/fail |

---

## Events / metrics inventory cross-ref

Existing admin formulas: `ADMIN_METRICS_AND_LOGIC.md` (habitsCount naming still «سحرخیزی» — doc drift).  
Planned decision-bearing events/KPIs: `definition.md` §H + brief §7. Every KPI must gain «decision it informs» line in `analytics-kpi.md` at S5.

---

## Dimension labels (draft content, not magic numbers) `[decided: D5]`

body «سلامت بدن» · mind «ذهن و یادگیری» · work «کار و مهارت» · money «مالی» · relations «روابط» · meaning «معنا و آرامش» · order «محیط و نظم» — wording review by Sahand before launch `[undecided]` final copy.

Habit bank item durations (10/15/20/30/45/90 minutes etc.) in brief §6 = **content working defaults**, not engine constants; treat as copy until Sahand edits `habitBank.ts` in S3.
