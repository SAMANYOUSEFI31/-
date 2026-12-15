# Bushido Discipline OS - Agent Development Guidelines

## Project Reference
- Docs index: See `/docs/README.md`. Live product truth is only in `/docs/current/` (flows in `/docs/current/flows/`, ADRs in `/docs/decisions/`); `/docs/archive/` is history, not a source of truth.
- Official Design System: See `/DESIGN_SYSTEM.md` for complete color tokens, affordance rules, icon sizing hierarchy, typography, and responsive standards.
- Universal Benchmarks & AI Decision Protocol: See `/BENCHMARKS.md` for sound ergonomics, motion physics, and RTL balance rules.
- Calculations, Metrics & Formulas: scoring rules live in `/docs/current/domain-rules.md`; KPIs, funnels and cohorts in `/docs/current/analytics-kpi.md`. (The old `ADMIN_METRICS_AND_LOGIC.md` is archived in `/docs/archive/`, not a source of truth.)

## Owner Decisions Log (standing rule)
- Every choice the owner (Saman) makes, on a decision card or in conversation, is recorded the same day in [`docs/decisions/owner-decisions.md`](./docs/decisions/owner-decisions.md): date, topic, exact option label, decision, reason, rejected options, PR, and the ADR or doc that carries the detail. Update that ADR/doc too, in the same PR or a small docs PR. If no fitting doc exists, create one and link it from `docs/decisions/README.md`. Read the log before reopening any old question.

## Docs-as-Code / SSOT (standing rule, owner 2026-12-15)
This is the canonical home of this rule for every agent (Claude, Cursor, Codex, Copilot or any other tool) and every human. `CLAUDE.md` and `.cursor/rules/docs-as-code.mdc` only point here.

1. **Docs are part of "done".** Before opening a PR or calling any task finished, update every source-of-truth doc the change affects, **in the same PR**. A PR that changes behavior, rules, decisions or plans without its docs is not finished.
2. **One fact, one place.** Each fact lives in exactly one right doc; every other doc links to it instead of repeating it. Where a fact lives is defined in [`docs/current/docs-governance.md`](./docs/current/docs-governance.md) and the map in [`docs/README.md`](./docs/README.md).
3. **A stale doc is a bug.** If you notice a doc that no longer matches the code or a decision, fix it in your PR (or, if out of scope, record it under that doc's "Open Questions" section). Never leave a known contradiction silent.
4. **Where each kind of change goes:**

   | What changed | Update |
   | --- | --- |
   | Code behavior, API, data model, CI, deployment | the matching doc in `docs/current/` (bump its "last aligned with code" date) |
   | A decision by the owner (card or conversation) | a row in `docs/decisions/owner-decisions.md` + the ADR/doc that carries the detail (see the rule above) |
   | A new or changed architectural/product decision | an ADR in `docs/decisions/` + its line in `docs/decisions/README.md` |
   | A plan started, finished, dropped or re-scoped | its file in `docs/plans/` (mark done / move to `shelved-ideas.md`) |
   | New research input, or research that a decision overturned | its file in `docs/research/` |
   | Lessons, blind spots, checklists | `docs/knowledge/` |
   | Agent rules themselves | this file only |

5. **Before you push:** run `npm run docs:check-links`, and fill the docs checklist in [`.github/pull_request_template.md`](./.github/pull_request_template.md). If nothing needed updating, say why in the PR description.
6. **CI reminder (non-blocking):** `scripts/check-docs-touched.mjs` warns on a PR that changes code (`src/`, `server/`, `api/`, `prisma/`, `server.ts`) without touching any doc. The warning is a prompt to check, not proof either way.

## Core Rules for All Future Edits
1. **Typography & Layout**:
   - Always convert numbers to Persian digits using `toPersianDigits(val)`.
   - Prevent text-wrapping in buttons and chips using `whitespace-nowrap`.
   - Explanatory descriptions in cards must wrap naturally with `leading-relaxed text-right` without `truncate` ellipsis.
   - Ensure vertical center alignment for all icon-label pairs using `inline-flex items-center justify-center gap-X leading-none`.
2. **Audio Feedback Ergonomics**:
   - Navigation, date switching, swipe gestures, and passive scrolling MUST remain completely silent (`soundFX` must NEVER play during date changes or passive browsing).
   - Audio feedback is strictly reserved for deliberate commitments: habit toggles, mastery unlocks, incomplete-day closures, and error alerts.
3. **Temporal & RTL Layout Alignment**:
   - Strictly use "روز جاری نبرد" for today, "${n} روز بعد" for future, and "${n} روز قبل" for past.
   - Auxiliary action buttons ("پرش به روز جاری") must sit at the starting (right) edge in RTL layouts, and passive badges ("کات‌آف شبانه") must balance gracefully at the center/left.
4. **App Shell: Compact Top Bar vs. Nav Rail** (ADR-030 §3, ADR-032; truth: `docs/current/ux-shell.md` §2):
   - **Compact (< 768px)** only: a sticky top bar (`#top-hub-bar`) holds the status controls (Brand mark, Cycle selector, Streak badge, VIP CTA for non-VIPs, Incomplete-day alert, User/Admin button); primary destinations live in the bottom nav. These controls share one visual height, `h-8` (`sm:h-9`), and get a 44px touch target via `.hit-y-44`.
   - **Medium (768–1023px) and Expanded (≥ 1024px)**: there is **no top header**. The hub moves into the side rail (`NavbarNavRail`): top = logo + collapse toggle, Cycle selector (menu via portal beside the rail), Streak; middle = tabs; foot = VIP, admin, account. Do not reintroduce a desktop top bar.
5. **Affordance Matrix**:
   - Interactive buttons must use `cursor-pointer`, distinct solid or bordered background, and active scale animations.
   - Informative badges and chips must use `cursor-default select-none pointer-events-none` with subtle borders.
6. **Icon Sizing Hierarchy**:
   - Level 1 Master Hero: `w-12 h-12` container with `w-6 h-6` icon.
   - Level 2 Section Header: `w-10 h-10` container with `w-5 h-5` icon.
   - Level 3 Interactive Habit Cards: `w-10 h-10 shrink-0` container with `w-5 h-5` icon.
   - Level 4 Stats & Record Cards: `w-8 h-8 shrink-0` container with `w-4 h-4` icon.
   - Level 5 Inline Micro: `w-3.5 h-3.5` to `w-4 h-4`.
7. **Color Tokens, APCA Benchmark & Luminance Parity**:
   - Canvas & Containers: Base Canvas `#09090b` (`bg-[#09090b]`), Elevated Cards `#121215` (`bg-[#121215]`), Borders `#27272a` (`border-zinc-800`).
   - Primary Text: `#f4f4f5` (`text-zinc-100` / `text-white`), Secondary: `#a1a1aa` (`text-zinc-400` / `text-slate-300`).
   - Amber (`amber-400` / `#fbbf24`): Mastery 10/10, AI judgment, VIP actions, cumulative total score (`Award`).
   - Emerald (`emerald-400` / `#34d399`): Standard Day 8/10 (5/5 checks), streak vitality (`CheckCircle2`).
   - Tactical Orange / Flame (`orange-400` / `#fb923c` & `#f97316`): Pure continuous streak, historical streak peak (`Flame`). (Immutable semantic token across all themes, backed by full 50-950 primitive scale).
   - Crimson / Alert Red (`red-400` / `red-500`): Incomplete / unresolved days, behavior locks, critical autopsy alerts (`AlertOctagon`). (Semantic token: `text-alert` / `bg-alert-subtle` / `border-alert`).
   - Violet (`purple-400` / `#c084fc`): Resolved autopsy cases (`ShieldCheck`).
   - Blue may remain as a primitive accent but is **not** a day-freeze / excused-pause product state (day freeze removed).
8. **Discipline Holy Trinity & Universal Streak Invariance**:
   - All-time Hall of Records, current cycle metrics, and the hub status controls (compact top bar / rail) must share identical icon & color tokens: Streak (`Flame` with `text-orange bg-orange-subtle border-orange-subtle`), Standard Days (`CheckCircle2` with `text-emerald`), and Total Score (`Award` with `text-amber`).
   - User accent theme selection NEVER recolors the semantic Pure Streak flame.
9. **Modal & Container Copy Contrast Rule**:
   - Multi-line body copy and explanatory descriptions must use neutral text (`text-zinc-300` / `text-slate-300`), NEVER saturated colored text. Saturated semantic colors are strictly reserved for icons, titles, metric badges, and status pills.
10. **Section Header Icon Neutrality & Semantic Color Exclusivity**:
   - Section headers (e.g. Coach Banner, Hall of Records master box, Settings groups, Guide sections) must strictly use neutral zinc icons (`text-zinc-200` or `text-zinc-300`). Saturated semantic colors (rose, emerald, amber, red, purple, blue) are strictly reserved for actual state indicators and metric cards (Discipline Holy Trinity), never for static container titles.
11. **Direct Milestone State Feedback (No Redundant Toasts)**:
   - Day milestones (8/10 Standard Day and 10/10 Mastery Day) are directly reflected in the Battlefield daily score badge and audio chime. Redundant floating toast banners are eliminated for a dignified, stoic user experience.
12. **Iconography & Visual Noise Heuristics**:
   - Section headers on Z1 get a single neutral zinc icon on the title, and helper badges on the left are pure typography (no icons).
   - Date and relative markers (e.g. "روز جاری نبرد") are pure typography without redundant calendar icons.
   - Action buttons avoid nested duplicate score/reward pills if the reward is already declared in the header.
13. **Gauge Segment Geometric Uniformity**:
   - 10-segment score gauge pills MUST share 100% identical dimensions, borders, and `transition-colors` (avoid `transition-all` or adding/removing borders that cause height jumps or white border flashes).
14. **Anti-Boxification, Seamless Surfaces & Border Governance**:
   - **تفکیک قطعی کادرهای استاندارد مجاز از قفس‌های سیمی ممنوع (Permitted Curved Cards vs. Banned Wireframes)**:
     - **کارت‌های اصلی استاندارد با کرو نرم و بردر ظریف کاملاً مجاز و الزامی هستند**: کانتینرهای سطح ۱ ($Z_1$) با شعاع‌های خمیده و کرو نرم (`radius-card: 14px`، `radius-component: 12px`، `radius-modal: 18px`) و تک‌حاشیه بسیار ظریف و ملایم استاندارد (`border-standard` / `border-zinc-800` / `#27272a`) ستون فقرات سیستم طراحی بوشیدو هستند (مانند کادر شاخص و سطح انضباط، کادر پایه‌های ۵ گانه عادات، کادرهای KPI، و پنل‌های تله‌متری). این کادرها هرگز نباید حذف شوند.
     - **آنچه اکیداً ممنوع است (Banned Harsh Wireframes)**: ۱. کشیدن کادرهای مستطیلی با زاویه‌های تیز ۹۰ درجه بدون کرو (`rounded-none` یا رادیوس‌های نامتناسب)، ۲. خطوط برش سراسری افقی/عمودی تند داخل یک کارت (`border-t`, `border-b`) که سطح کارت را شبیه دفترچه خط‌دار سیمی می‌کند، ۳. کادربندی‌های تو در تو خط‌دار (کشیدن کادر بردردار درون کادر بردردار دیگر برای تک‌تک متن‌ها یا میله‌های نمودار)، ۴. حاشیه‌های سفید تند و درخشان (`border-white` یا `border-zinc-400`).
   - **تفکیک داخلی یکپارچه (Seamless Internal Surfaces)**: تفکیک زیربخش‌ها در داخل یک کارت ($Z_1$) باید از طریق سطوح نوری تیره ملایم ($Z_2$)، گپ و پدینگ متقارن، و تایپوگرافی سلسله‌مراتبی انجام شود، نه کشیدن خطوط بردر اضافه در اطراف هر المان خرد.
   - **نمودارها**: نمودارها باید دارای ساختاری شناور و ارگانیک با خطوط منحنی رِند و نرم (Smooth Spline / Bezier Curves) و فیل گرادیان ملایم باشند، نه ستون‌های تکه‌تکه در کادرهای خط‌کشی‌شده.
   - کانتینرهای ثانویه ($Z_2$) هرگز نباید دارای هاور دروغین (`hover:border-*`) یا نشانگر اشاره‌گر روی محتوای غیرکلیکی باشند.
15. **Radio & Switch Indicator Geometric Stability**:
   - Selection indicators and radio pills must maintain 100% identical outer dimensions (e.g. `w-4 h-4`) in both active and inactive states to eliminate layout shifts. State transitions must strictly use `transition-colors`.
16. **Semantic Token Exclusivity in Autopsy & State Overlays**:
   - Failure reasons and time-of-failure options must NEVER use Amber (reserved for 10/10 Mastery, Coach, & Score) or Emerald (reserved for 8/10 Standard Day). Standard failure reasons use alert crimson tokens (`bg-alert-subtle border-alert text-alert` — legacy token names kept). Failure reason input is optional and must not block autopsy close.
17. **Danger Zone & Destructive Action Restraint**:
   - Destructive actions must avoid harsh, loud white borders. Use restrained crimson accents (`border-alert-subtle/40` — legacy token id) with safe initial focus on cancellation.
18. **Modal Scroll Containment & Keyboard Accessibility**:
   - All modal overlays must employ `useBodyScrollLock` to prevent background body scroll bleed, support `Escape` key dismissal, and preserve tactile focus hygiene.
19. **Zero Relic & Dead UI Policy**:
   - Prune legacy multi-theme remnants, redundant decorative badges, and inactive controls. Every pixel and control must have active functional purpose.
20. **Admin Dashboard Architecture & Tab Governance**:
   - The Admin View is strictly consolidated into 3 unified sub-tabs: `analytics` (Growth, Conversion Funnel, Cohorts, and Spline Trend), `users` (User database, RBAC roles, impersonation), and `subscriptions` (Transactions audit, Financial KPIs, payment gateway telemetry).
   - Retention metrics (Active fighters ratio, cycle completion health, churn risk, and lifecycle cohorts) are natively integrated into the `analytics` sub-tab. Never create a separate or redundant 4th tab for retention.

