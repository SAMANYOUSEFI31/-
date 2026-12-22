/**
 * ADR-041 §6: which goal roots belong to the running season. The relation is derived from dates
 * (no stored link), so it never goes stale. A root is «این فصل» when its own range, or one of its
 * children's, shares at least one day with the season; a child always stays under its root.
 */
export interface DatedGoal {
  id: string;
  parentId?: string | null;
  startDate: string;
  endDate: string;
}

export function partitionGoalsBySeason<G extends DatedGoal>(
  roots: readonly G[],
  allGoals: readonly DatedGoal[],
  season: { startDate: string; endDate: string }
): { inSeason: G[]; others: G[] } {
  const overlaps = (g: DatedGoal) => g.startDate <= season.endDate && g.endDate >= season.startDate;
  const inSeason: G[] = [];
  const others: G[] = [];
  for (const root of roots) {
    const hit = overlaps(root) || allGoals.some((g) => g.parentId === root.id && overlaps(g));
    (hit ? inSeason : others).push(root);
  }
  return { inSeason, others };
}
