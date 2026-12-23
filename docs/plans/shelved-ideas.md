# Shelved ideas (kept for later judgment)

Ideas removed from the live product surface but intentionally documented so we can revive them — same form, changed value, or not at all.

## Discipline index / امتیاز انضباط (phantom denominator)

### What it was
- Cycle-level `disciplineScore` (0–1) and `disciplinePercentage` derived from standard days over a “phantom denominator” that penalizes missing days and unresolved debt more heavily than resolved misses.
- Rank labels such as «انضباط آهنین / پایدار / ناپایدار / بحران تعهد».
- Primary dashboard hero metric («شاخص انضباط دوره») and Sensei/court copy that leaned on this percentage.

### Why shelved
- Tied to an older scoring theater that is hard to explain and easy to feel like opaque gamification.
- Standard Day (4/4 pillars) / «روز پیشرو», Pure Streak, and open autopsy debt already carry the accountability story.
- User ask (post-MVP merge): remove old-structure metrics like discipline score from the product for now.

### What remains in code
- Wave 1.5 removed `disciplineScore`, `disciplinePercentage`, `disciplineLevel`, and the phantom-denominator math from `computeCycleMetrics`.
- `evaluatedDays` remains for overview rates. Dashboard primary metric is cycle adherence; Pure Streak is secondary.
- The command-room coach note does not name these ranks (2026-12-16).

### What would need to be true to bring it back
1. A clear user-facing sentence for what the number means (not just “methodology”).
2. Proof it changes behavior better than streak + standard-day rate alone.
3. Either keep the same phantom formula with better education, or redesign the value (e.g. trailing 14-day execution rate without phantom penalties).
4. Copy pass so ranks do not feel melodramatic or AI-ceremonial.

### Re-weighed 2026-12-23: «قوام ۳۰روزه» (exponential score, Loop style)
Rejected again ([ADR-052](../decisions/052-daily-loop-and-season-start.md) §5): Loop's own score reads about 80% after a perfect month, so it would contradict «۱۰۰٪ پایبندی» beside it. The form still worth trying is a plain count, «روز استاندارد در ۳۰ روز اخیر: n از ۳۰», shown only from the second month. Build it if real users say the season rate hides their recent progress.

---

## Day-closing ritual / آیین بستن روز
- Idea: an optional «بستن روز» control and a «امروز بسته شد» state. Not built (ADR-052 §2): the hero, day note, journal pillar and evening reminder already do this, and a closed day that stays editable is not closed.
- Would bring it back: most ticks happen at night (`ticks_by_hour_bucket`) and yet many days stay unlogged.

## Press-and-hold tick / نگه داشتن دکمه
- Not built (ADR-052 §4): it slows a reversible tick, iOS Safari has no vibration, and it collides with the day swipe.
- Would bring it back: an irreversible action that has no undo. Today those use `ConfirmDialog`.

## Day-one pledge card / کارت عهد روز اول
- Not built (ADR-052 §6): the season card already exists on day one for whoever completes the four pillars; a card of a promise shares intent, not a deed.

---

## Related notes
- Day freeze: removed earlier; do not revive without a separate product decision.
- PAUSED (simple pause, no quota, no history rewrite): parked in 2C. L1 stays derived so a later additive pause would not need a destructive migration.
- SKIPPED / EXCUSED quota: not in code; do not build. Re-weighed 2026-12-22 (ADR-042 §2): the accepted «افت ظرفیت» is only an autopsy label with no effect on any number. If real return data is weak, a pre-declared weekly reserve is the first experiment to consider (Sharif & Shu field study, linked there).
- Floor vs Target: parked in 2C; stays parked (ADR-042 §8). Do not close L1 into a stored three-value enum.
- Jun / lives / donate pots: not product mechanics; see `docs/ideas-backlog.md` only as Telegram heritage context.
