/**
 * Pure Goals engine (S3). Counts only — no scoring, streaks, or percent-scores.
 * source: decided (prompt §5.4–5.5 / §2.2)
 */

import { daysBetween } from '../shared/utils/dateUtils';

/** Max inclusive span: end = start + 89 → 90 calendar days. source: decided (prompt §2.2) */
export const GOAL_MAX_DURATION_DAYS_EXCLUSIVE = 89;

export type GoalStatus = 'active' | 'completed' | 'stopped' | 'archived' | string;
export type GoalHabitDayKind = 'done' | 'missed' | 'unlogged' | 'off' | 'future';
export type GoalCheckinState = 'done' | 'missed';

export interface GoalLike {
  id: string;
  parentId?: string | null;
  startDate: string;
  endDate: string;
  status?: GoalStatus;
}

export interface GoalHabitLike {
  id: string;
  goalId: string;
  daysOfWeek?: number[] | null;
  archivedAt?: string | Date | null;
}

export interface GoalCheckinLike {
  goalHabitId: string;
  date: string;
  state: GoalCheckinState | string;
}

export interface GoalPlacementIssue {
  code:
    | 'DURATION_TOO_LONG'
    | 'CHILD_OUTSIDE_PARENT'
    | 'DEPTH_EXCEEDED'
    | 'SELF_PARENT'
    | 'PARENT_CYCLE'
    | 'PARENT_MISSING'
    | 'INVALID_DATES';
  message: string;
}

export interface GoalSummaryCounts {
  expected: number;
  done: number;
  missed: number;
  unlogged: number;
}

export interface ValidateGoalPlacementInput {
  goal: Pick<GoalLike, 'id' | 'parentId' | 'startDate' | 'endDate'>;
  /** Existing goals for the same user (including the parent candidate). */
  existingGoals: GoalLike[];
  /** When updating, pass current id so self-lookup works. */
  isUpdate?: boolean;
}

function isValidYmd(date: string | null | undefined): boolean {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date);
}

/** JS Date.getDay() for a YYYY-MM-DD calendar date (local noon). source: decided (D3) */
export function weekdayForDate(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).getDay();
}

export function isHabitScheduledOn(habit: Pick<GoalHabitLike, 'daysOfWeek'>, dateStr: string): boolean {
  const days = Array.isArray(habit.daysOfWeek) && habit.daysOfWeek.length > 0
    ? habit.daysOfWeek
    : [0, 1, 2, 3, 4, 5, 6];
  return days.includes(weekdayForDate(dateStr));
}

/**
 * Placement rules: duration, parent containment, depth ≤ 2, no self-parent, no cycles.
 */
export function validateGoalPlacement(input: ValidateGoalPlacementInput): GoalPlacementIssue[] {
  const issues: GoalPlacementIssue[] = [];
  const { goal, existingGoals } = input;

  if (!isValidYmd(goal.startDate) || !isValidYmd(goal.endDate)) {
    issues.push({ code: 'INVALID_DATES', message: 'تاریخ شروع/پایان نامعتبر است.' });
    return issues;
  }

  if (goal.endDate < goal.startDate) {
    issues.push({ code: 'INVALID_DATES', message: 'پایان نمی‌تواند قبل از شروع باشد.' });
  }

  const span = daysBetween(goal.startDate, goal.endDate);
  if (span > GOAL_MAX_DURATION_DAYS_EXCLUSIVE) {
    issues.push({
      code: 'DURATION_TOO_LONG',
      message: `بازهٔ هدف حداکثر ${GOAL_MAX_DURATION_DAYS_EXCLUSIVE + 1} روز است.`,
    });
  }

  const parentId = goal.parentId ?? null;
  if (!parentId) return issues;

  if (parentId === goal.id) {
    issues.push({ code: 'SELF_PARENT', message: 'هدف نمی‌تواند والد خودش باشد.' });
    return issues;
  }

  const byId = new Map(existingGoals.map((g) => [g.id, g]));
  const parent = byId.get(parentId);
  if (!parent) {
    issues.push({ code: 'PARENT_MISSING', message: 'هدف والد یافت نشد.' });
    return issues;
  }

  if (goal.startDate < parent.startDate || goal.endDate > parent.endDate) {
    issues.push({
      code: 'CHILD_OUTSIDE_PARENT',
      message: 'بازهٔ فرزند باید داخل بازهٔ والد باشد.',
    });
  }

  // Depth: parent must be a root (no grandparent). Max depth 2 = root + children.
  if (parent.parentId) {
    issues.push({
      code: 'DEPTH_EXCEEDED',
      message: 'عمق درخت هدف حداکثر دو سطح است.',
    });
  }

  // Cycle detection walking ancestors (defensive; depth-2 already blocks most cases).
  const seen = new Set<string>([goal.id]);
  let cursor: GoalLike | undefined = parent;
  while (cursor) {
    if (seen.has(cursor.id)) {
      issues.push({ code: 'PARENT_CYCLE', message: 'حلقه در سلسله‌مراتب هدف مجاز نیست.' });
      break;
    }
    seen.add(cursor.id);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }

  return issues;
}

export function goalHabitDayKind(
  habit: Pick<GoalHabitLike, 'daysOfWeek' | 'archivedAt'>,
  date: string,
  checkins: Pick<GoalCheckinLike, 'goalHabitId' | 'date' | 'state'>[],
  today: string,
  habitId?: string
): GoalHabitDayKind {
  if (habit.archivedAt) {
    // Archived habits do not expect ticks; treat as off for day-kind UI.
    return 'off';
  }
  if (date > today) return 'future';
  if (!isHabitScheduledOn(habit, date)) return 'off';

  const match = checkins.find(
    (c) => c.date === date && (habitId == null || c.goalHabitId === habitId)
  );
  if (!match) return 'unlogged';
  if (match.state === 'done') return 'done';
  if (match.state === 'missed') return 'missed';
  return 'unlogged';
}

/**
 * Count-based summary for one goal over its period up to today (inclusive).
 * expected = scheduled weekdays in [start, min(end, today)]; no scoring.
 * Today counts only once logged (done/missed); an open today is «in progress» (ADR-023 §1).
 */
export function goalSummary(
  goal: Pick<GoalLike, 'startDate' | 'endDate'>,
  habits: Array<GoalHabitLike & { id: string }>,
  checkins: GoalCheckinLike[],
  today: string
): GoalSummaryCounts {
  const counts: GoalSummaryCounts = { expected: 0, done: 0, missed: 0, unlogged: 0 };
  if (!isValidYmd(goal.startDate) || !isValidYmd(goal.endDate) || !isValidYmd(today)) {
    return counts;
  }

  const activeHabits = habits.filter((h) => !h.archivedAt);
  const last = today < goal.endDate ? today : goal.endDate;
  if (last < goal.startDate) return counts;

  let cursor = goal.startDate;
  while (cursor <= last) {
    for (const habit of activeHabits) {
      if (!isHabitScheduledOn(habit, cursor)) continue;
      const kind = goalHabitDayKind(habit, cursor, checkins, today, habit.id);
      // ADR-023 §1: today is «in progress» until logged — never expected/unlogged yet.
      if (cursor === today && kind === 'unlogged') continue;
      counts.expected += 1;
      if (kind === 'done') counts.done += 1;
      else if (kind === 'missed') counts.missed += 1;
      else if (kind === 'unlogged') counts.unlogged += 1;
    }
    // advance one day
    const [y, m, d] = cursor.split('-').map(Number);
    const next = new Date(y, m - 1, d + 1, 12, 0, 0);
    const yy = next.getFullYear();
    const mm = String(next.getMonth() + 1).padStart(2, '0');
    const dd = String(next.getDate()).padStart(2, '0');
    cursor = `${yy}-${mm}-${dd}`;
  }

  return counts;
}

export interface ReviewLike {
  scope: string;
  goalId?: string | null;
  decision?: string;
}

/** Due when endDate < today, status active, and no completed goal_end review. */
export function goalReviewDue(
  goal: Pick<GoalLike, 'id' | 'endDate' | 'status'>,
  reviews: ReviewLike[],
  today: string
): boolean {
  if (!goal?.id || !isValidYmd(goal.endDate) || !isValidYmd(today)) return false;
  if ((goal.status || 'active') !== 'active') return false;
  if (!(goal.endDate < today)) return false;

  const hasDecision = reviews.some(
    (r) =>
      r.scope === 'goal_end' &&
      r.goalId === goal.id &&
      r.decision &&
      r.decision !== 'later'
  );
  return !hasDecision;
}

/**
 * Aggregate count-only summary for a root and its direct children.
 */
export function rootSummary(
  root: GoalLike,
  children: GoalLike[],
  habitsByGoalId: Map<string, Array<GoalHabitLike & { id: string }>>,
  checkins: GoalCheckinLike[],
  today: string
): GoalSummaryCounts & { childSummaries: Array<{ goalId: string; counts: GoalSummaryCounts }> } {
  const childSummaries = children
    .filter((c) => c.parentId === root.id)
    .map((child) => ({
      goalId: child.id,
      counts: goalSummary(child, habitsByGoalId.get(child.id) || [], checkins, today),
    }));

  const rootCounts = goalSummary(root, habitsByGoalId.get(root.id) || [], checkins, today);
  const totals = childSummaries.reduce(
    (acc, row) => {
      acc.expected += row.counts.expected;
      acc.done += row.counts.done;
      acc.missed += row.counts.missed;
      acc.unlogged += row.counts.unlogged;
      return acc;
    },
    { ...rootCounts }
  );

  return { ...totals, childSummaries };
}

/** Re-export weekly helper name expected by prompt §5.5 (implemented in reviewEngine). */
export { weeklyReviewDue } from './reviewEngine';
