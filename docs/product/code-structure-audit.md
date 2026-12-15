# Code structure audit (S0 — Part I; re-updated after S5)

> English by brief §11. Marks: `[verified in code]` · `[claimed in docs only]` · `[decided: D#]` · `[proposal]` · `[undecided]`  
> Companion: [`definition.md`](./definition.md) (A–H), [`../plans/goals-and-loop-closure.md`](../plans/goals-and-loop-closure.md).

**Mass moves are not executed in S0–S5 unless a later stage explicitly says so.** `[decided: D12]`  
**S5 note:** Goals UI, events, reviews, KPIs, and `DELETE_GOAL_CHECKIN` landed in the planned folders below — no mass rename.

---

## 1. Current folder → product concept map

| Path | Serves | Notes |
|---|---|---|
| `src/App.tsx` (~1971 lines) | Shell orchestration, auth bootstrap, tab state, cycle CRUD glue | Coupling hotspot `[verified in code]` |
| `src/app/` | `AppTabShell`, `AppModalHost`, `AppImpersonationBanner`, `routing/` | Partial extract from App |
| `src/features/battlefield/` | Home daily execution, score, coach banner, missed-day card | Core loop UI |
| `src/features/cycles/` | Create/edit cycle modal | Meaning + 5th habit entry |
| `src/features/autopsy/` | Optional incomplete-day autopsy | D9 applied (no debt) `[verified in code]` |
| `src/features/return-path/` | Next Move after miss | Non-core differentiator |
| `src/features/dashboard/` | Command center / heatmap / personal analytics | |
| `src/features/court/` | Verdict / rules | End-of-cycle; no debt/log gate |
| `src/features/archives/` | History, new cycle from archive | |
| `src/features/habits/` | Custom 5th habit fields/prompt | |
| `src/features/goals/` | Goals list/create/detail, امروز block, bank pickers | S4 `[verified in code]` |
| `src/features/bootcamp/` | Offer curriculum | Do not conflate with Goals |
| `src/features/admin/` | 3 tabs only | `AdminDisciplineKpisPanel` in analytics (S5) |
| `src/features/auth/`, `payment/`, `profile/`, `tour/` | Access & settings | D1 opt-out → profile |
| `src/engine/` | Scoring, streak, metrics, `goalsEngine`, Sensei | |
| `src/context/` + `facades/` | App state | Still large |
| `src/sync/` | Offline queue (+ Goals mutations / DELETE_GOAL_CHECKIN) | |
| `src/shared/` | Navbar, charts, PWA, hooks, utils, analytics emitter | Heatmap lengthDays-aware (S2) |
| `src/config/` | `featureFlags`, `limits`, review/analytics configs | |
| `src/data/` | initialData, moreTabData, `habitBank.ts` | |
| `server/routes/` | + `events`, `goals`, `reviews`; admin `discipline-kpis` | |
| `server/db/` | + `events`, `reviews`, `goals`, `analyticsKpis` | Dual backend |
| `server/middleware/` | Rate limits, headers | |
| `prisma/` | + S1/S2/S3 additive migrations | Prisma 6.4.0 |
| `tests/{contracts,engine,features,security,server,sync}/` | Gates | + discipline-kpis, goals undo |

Aligns with [`../archive/STATUS.md`](../archive/STATUS.md) / [`../current/architecture.md`](../current/architecture.md) `[verified in code]`.

---

## 2. Coupling hot spots

| Hot spot | Symptom | Risk for Goals/loop |
|---|---|---|
| `src/App.tsx` (~75KB) | Tab routing, sync triggers, cycle create, impersonation | Easy to dump Goals handlers here — resist |
| `src/context/BushidoContext.tsx` (~45KB) | Session + cycles + logs + sync facades help but file still large | New collections need narrow hooks |
| `src/sync/offlineQueue/queueState.ts` (~54KB) | Compaction/dependency rules centralized | New mutation types must register carefully (S3) |
| `src/features/battlefield/BattlefieldView.tsx` (~46KB) | Coordinates day nav, habits, coach, debt UI | «اهداف امروز» section must stay a child component |
| `src/features/admin/AdminView.tsx` (~42KB) | Analytics orchestration | S5 KPIs as components under analytics tab only |
| Dual persistence | `server/db/*.ts` + `base.ts` memoryStore | Feature that works on Prisma only is a defect `[decided: §4]` |
| Hard-coded 89/90 | Engine, UI, charts, create-cycle | S2 `lengthDays` sweep — see plan §2 |
| Default meaning strings | CreateCycleModal, ArchivesView, engine seed, initialData, server seed | S2 remove |
| Stale «سحرخیزی» copy | Sensei, placeholders, root docs, API_ROUTING | S2 naming sweep |
| Docs vs code lock | flows / journey / mvp-scope | S2 doc fix |

### Giant files (bytes, approx) `[verified in code]`

`App.tsx`, `queueState.ts`, `BattlefieldView.tsx`, `BushidoContext.tsx`, `AdminView.tsx`, `storageUtils.ts`, `cycleMutations.ts`, `replay.ts`, `syncOrchestrator.ts`, `AdminUsersTab.tsx`, `AuthModal.tsx`, `ArchivesLogsPanel.tsx`, …

---

## 3. Where new work lives (no mass move)

| New thing | Path | Stage |
|---|---|---|
| Feature flags | `src/config/featureFlags.ts` + `/api/me` | S1 |
| Limits / review / analytics tunables | `src/config/limits.ts`, `reviewConfig.ts`, analytics config | S1–S2 |
| Event emitter | `src/shared/analytics/` | S1 |
| ProductEvent DB + route | `server/db/events.ts`, `server/routes/events.routes.ts` (or cluster) | S1 |
| `lengthDays` / unlogged / weekly review UI | engine + `features/battlefield/components/*` + Review model | S2 |
| Debt removal | engine + Navbar + archives + coach strings + tests/docs | S2b |
| goalsEngine | `src/engine/goalsEngine.ts` | S3 |
| habit bank data | `src/data/habitBank.ts` | S3 |
| Goals/reviews persistence | `server/db/goals.ts`, `reviews.ts` | S3 |
| Goals API | `server/routes/goals.routes.ts` (+ checkins/reviews) | S3 |
| Offline mutation types | `src/sync/directMutation/*`, `queueState` rules | S3 |
| Goals UI | `src/features/goals/` (new feature folder) | S4 |
| Nav entry | `routerUtils.ts`, Navbar rail, More list — **not** compact 4th tab `[decided: D4]` | S4 |
| Admin KPIs | `server/db/analyticsKpis.ts` + `AdminDisciplineKpisPanel` | S5 **done** |
| GoalCheckin undo | `DELETE /api/goal-checkins` + `DELETE_GOAL_CHECKIN` queue | S5 **done** |
| Notifications design only | `docs/plans/notifications.md` (S6 نوشته شد؛ اجرا معوق تا تأیید) | post-S6 impl |

---

## 4. Restructure recommendation

### Verdict: **later — not now** `[proposal]`

| Option | Verdict | Why |
|---|---|---|
| Restructure now (mass move App/Context/Sync) | **No** | D12; mid-refactor already paid for feature folders; Goals need additive seams more than new trees |
| Targeted extracts while building | **Yes, opportunistic** | e.g. Battlefield «اهداف امروز» as `features/goals/TodayGoalsSection.tsx`; avoid growing App.tsx |
| Full restructure after S5 | **Maybe** | Only if Goals + events prove App/Context still blocked; needs guarding tests listed below |

### Concrete move plan (not executed) `[proposal]`

| Order | Old → New | Risk | Guarding tests |
|---|---|---|---|
| 1 | — → `src/features/goals/**` (new) | Low | S3/S4 feature + sync tests |
| 2 | Heatmap 90-only → length-aware chart module under `shared/components/charts/` (rename optional) | Medium (visual) | dashboard/heatmap feature tests |
| 3 | Slice cycle-create handlers out of `App.tsx` → `features/cycles/cycleActions.ts` | Medium | create-cycle / overlap tests |
| 4 | Split `queueState.ts` mutation registry tables | High | entire `tests/sync/*` |
| 5 | Rename ADR file `003-goals-…` → `008-…` | Low (docs only) | `docs:check-links` |

Do **not** merge Home `DailyLog` columns into a generic habit table. Rejected in ADR.

---

## 5. Conventions to keep

| Convention | Where |
|---|---|
| Feature folders `src/features/<name>` | architecture |
| Engine pure functions + `tests/engine` | scoring / future goalsEngine |
| Dual DB parity for every entity | `server/db` |
| Offline: write-ahead + queue + revision | `src/sync` |
| Test taxonomy 6 folders; intentional contract updates explained in PR | §9 brief |
| Design tokens / AGENTS.md affordances | UI S4 |
| Persian digits `toPersianDigits`; silent date browse; sound only on commitment toggles | AGENTS |
| Admin stays 3 tabs | AGENTS §20 |
| Prisma 6.4.0; Node 22 | ADR-001/002 |
| No mass rename of DB keys (`wakeUp`, …) | §2.1 brief |

---

## 6. Conclusion

S1–S5 shipped **into the existing map** (`features/goals`, `shared/analytics`, `server/db/{events,goals,reviews,analyticsKpis}`). `App.tsx` still orchestrates Goals handlers (opportunistic extract still `[proposal]`). Defer mechanical restructure of `App.tsx` / `queueState.ts` until metrics show maintenance pain. Big-bang folder moves remain not recommended.
