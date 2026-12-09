# Ideas backlog (do not build yet)

## Bridge: digital product ↔ Telegram Bootcamp

**Status:** noted only — no implementation in this PR.

**Idea:** For people who register for the live Telegram Bootcamp, during the bootcamp window, offer a light bridge inside this digital product (entry point, shared commitments, or progress handoff) so the app and the group reinforce each other without merging identities.

**Constraints to respect when we build it later:**
- Digital product keeps its own identity (monthly subscription Discipline OS + guided content).
- Do not re-import Telegram group arcade economies (جون / دونیت / prize pots) into the app.
- Bridge should be optional and time-bounded to the bootcamp cohort window.
- Prefer linking entitlements / deep links over duplicating the whole group UX.

**Open design questions:**
- Who is source of truth for check-ins during the bridge window?
- Does Bootcamp registration auto-grant `bootcamp_monthly` entitlement, or a separate cohort flag?
- What ends when the cohort ends — access, bridge UI, or both?
