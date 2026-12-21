/**
 * Optimistic goal check-in state (owner wave 2026-12-15, item 3). Pure, so the UI shows the
 * tap at once (Doherty < 400 ms) and a late server reply never overwrites a newer tap.
 */
import type { GoalCheckin } from '../../../shared/types';

export type GoalCheckinIntent = 'done' | 'missed' | 'clear';

const sameKey = (c: Pick<GoalCheckin, 'goalHabitId' | 'date'>, habitId: string, date: string) =>
  c.goalHabitId === habitId && c.date === date;

export function findCheckin(list: GoalCheckin[], habitId: string, date: string): GoalCheckin | null {
  return list.find((c) => sameKey(c, habitId, date)) || null;
}

/** Local state right after the tap: `clear` = «ثبت‌نشده» (row removed). */
export function applyCheckinIntent(
  list: GoalCheckin[],
  habitId: string,
  date: string,
  intent: GoalCheckinIntent,
  id: string
): GoalCheckin[] {
  const existing = findCheckin(list, habitId, date);
  const without = list.filter((c) => !sameKey(c, habitId, date));
  if (intent === 'clear') return without;
  return [
    ...without,
    {
      id: existing?.id || id,
      goalHabitId: habitId,
      date,
      state: intent,
      revision: existing ? (existing.revision ?? 1) + 1 : 1,
      isSynced: false,
    },
  ];
}

/**
 * Server reply for one write. Applied only while the local row is still that same intent
 * (same id and state); otherwise a newer tap already won and the reply is dropped.
 */
export function reconcileCheckin(list: GoalCheckin[], saved: GoalCheckin): GoalCheckin[] {
  const local = findCheckin(list, saved.goalHabitId, saved.date);
  if (!local || local.id !== saved.id || local.state !== saved.state) return list;
  return list.map((c) => (c === local ? { ...local, ...saved } : c));
}
