# Shelved ideas (kept for later judgment)

Ideas removed from the live product surface but intentionally documented so we can revive them — same form, changed value, or not at all.

## Discipline index / امتیاز انضباط (phantom denominator)

### What it was
- Cycle-level `disciplineScore` (0–1) and `disciplinePercentage` derived from standard days over a “phantom denominator” that penalizes missing days and unresolved debt more heavily than resolved misses.
- Rank labels such as «انضباط آهنین / پایدار / ناپایدار / بحران تعهد».
- Primary dashboard hero metric («شاخص انضباط دوره») and Sensei/court copy that leaned on this percentage.

### Why shelved
- Tied to an older scoring theater that is hard to explain and easy to feel like opaque gamification.
- Daily 8/10–10/10, Pure Streak, and open autopsy debt already carry the accountability story.
- User ask (post-MVP merge): remove old-structure metrics like discipline score from the product for now.

### What remains in code
- Engine still computes the fields on `CycleMetrics` so historical formulas and court helpers do not silently diverge.
- **UI no longer surfaces** the discipline percentage card; dashboard shows live Pure Streak + standard-day count instead.
- The command-room coach note does not name these ranks either (2026-12-16). It states the cycle's standard / incomplete / unlogged counts. The rank is still computed for the formula above.

### What would need to be true to bring it back
1. A clear user-facing sentence for what the number means (not just “methodology”).
2. Proof it changes behavior better than streak + standard-day rate alone.
3. Either keep the same phantom formula with better education, or redesign the value (e.g. trailing 14-day execution rate without phantom penalties).
4. Copy pass so ranks do not feel melodramatic or AI-ceremonial.

---

## Related notes
- Day freeze: removed earlier; do not revive without a separate product decision.
- Jun / lives / donate pots: not product mechanics; see `docs/ideas-backlog.md` only as Telegram heritage context.
