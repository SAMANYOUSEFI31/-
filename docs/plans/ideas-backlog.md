# Ideas backlog (do not build yet)

## Bridge: digital product ↔ Telegram Bootcamp

**Status:** in-app half built in Wave 5 (2026-12-20): the guide page maps each lesson to the current day of the user's own cycle and sends them to log today in the battlefield (reading never logs the day). See [`docs/current/offer.md`](../current/offer.md) §2. Still open: how a Telegram Bootcamp registrant gets guide access (owner decision, offer.md §4 item 6).

**Idea:** For people who register for the live Telegram Bootcamp, during the bootcamp window, offer a light bridge inside this digital product (entry point, shared commitments, or progress handoff) so the app and the group reinforce each other without merging identities.

**Constraints to respect when we build it later:**
- Digital product keeps its own identity (monthly subscription Discipline OS + guided content).
- Do not re-import Telegram group arcade economies (جون / دونیت / prize pots) into the app.
- Bridge should be optional and time-bounded to the bootcamp cohort window.
- Prefer linking entitlements / deep links over duplicating the whole group UX.

**Boundaries accepted 2026-12-22** ([ADR-041 §9](../decisions/041-single-core-season-mission.md)): entry by activation code through the shared pass purchase rule; group rules never enter `shared/engine`; the season story card doubles as the graduation report.

**Open design questions:**
- Who is source of truth for check-ins during the bridge window?
- Does Bootcamp registration auto-grant `bootcamp_monthly` entitlement, or a separate cohort flag?
- What ends when the cohort ends — access, bridge UI, or both?
