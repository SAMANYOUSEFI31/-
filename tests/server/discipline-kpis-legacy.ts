/** Frozen D3 baseline of nested-loop KPI compute for identity tests. Auto-extracted; do not use in prod. */
import type { DisciplineKpiRange, DisciplineKpis } from '../../server/db/analyticsKpis.js';
import { hourInTimezone, KPI_TIMEZONE, rangeToDays } from '../../server/db/analyticsKpis.js';

type Snapshot = Parameters<typeof import('../../server/db/analyticsKpis.js').computeDisciplineKpis>[0];

const MS_DAY = 24 * 60 * 60 * 1000;
const MS_HOUR = 60 * 60 * 1000;

function parseIso(iso?: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
}
function inWindow(iso: string | null | undefined, cutoffMs: number | null): boolean {
  if (cutoffMs === null) return true;
  const t = parseIso(iso);
  if (t === null) return false;
  return t >= cutoffMs;
}
function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) return (sorted[mid - 1] + sorted[mid]) / 2;
  return sorted[mid];
}
function mean(nums: number[]): number | null {
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}
function roundNullable(v: number | null, digits = 2): number | null {
  if (v === null || !Number.isFinite(v)) return null;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}
function homeTickCount(log: Snapshot['logs'][number]): number {
  let n = 0;
  if (log.wakeUp) n += 1;
  if (log.workout) n += 1;
  if (log.study) n += 1;
  if (log.journal) n += 1;
  if (log.hardTask) n += 1;
  if (log.specialMission) n += 1;
  return n;
}
function firstTickMsForUser(
  userId: string,
  logs: Snapshot['logs'],
  checkins: Snapshot['checkins']
): number | null {
  let earliest: number | null = null;
  for (const log of logs) {
    if (log.userId !== userId) continue;
    if (homeTickCount(log) <= 0) continue;
    const t = parseIso(log.createdAt) ?? parseIso(log.updatedAt);
    if (t === null) continue;
    if (earliest === null || t < earliest) earliest = t;
  }
  for (const c of checkins) {
    if (c.userId !== userId) continue;
    if (c.state !== 'done') continue;
    const t = parseIso(c.createdAt) ?? parseIso(c.updatedAt);
    if (t === null) continue;
    if (earliest === null || t < earliest) earliest = t;
  }
  return earliest;
}

/**
 * Pure KPI computation from an in-memory snapshot (used by both backends + tests).
 */
export function computeDisciplineKpisLegacy(
  snapshot: Snapshot,
  range: DisciplineKpiRange = '30d',
  nowMs: number = Date.now()
): DisciplineKpis {
  const rangeDays = rangeToDays(range);
  const cutoffMs = rangeDays === null ? null : nowMs - rangeDays * MS_DAY;

  const usersInWindow = snapshot.users.filter((u) => inWindow(u.createdAt, cutoffMs));
  const logsInWindow = snapshot.logs.filter((l) => inWindow(l.createdAt, cutoffMs));
  const checkinsInWindow = snapshot.checkins.filter((c) => inWindow(c.createdAt, cutoffMs));
  const goalsInWindow = snapshot.goals.filter(
    (g) => g.status !== 'archived' && inWindow(g.createdAt, cutoffMs)
  );
  const habitsInWindow = snapshot.habits.filter(
    (h) => !h.archivedAt && inWindow(h.createdAt, cutoffMs)
  );
  const reviewsInWindow = snapshot.reviews.filter((r) => inWindow(r.createdAt, cutoffMs));
  const eventsInWindow = snapshot.events.filter(
    (e) => inWindow(e.serverTs, cutoffMs) || inWindow(e.clientTs, cutoffMs)
  );

  // --- time_to_first_tick ---
  const hoursToFirst: number[] = [];
  for (const u of usersInWindow) {
    const signup = parseIso(u.createdAt);
    if (signup === null) continue;
    const first = firstTickMsForUser(u.id, snapshot.logs, snapshot.checkins);
    if (first === null) continue;
    const hours = (first - signup) / MS_HOUR;
    if (hours >= 0) hoursToFirst.push(hours);
  }

  // --- ticks_in_first_7_days ---
  const first7Counts: number[] = [];
  for (const u of usersInWindow) {
    const signup = parseIso(u.createdAt);
    if (signup === null) continue;
    const end = signup + 7 * MS_DAY;
    let ticks = 0;
    for (const log of snapshot.logs) {
      if (log.userId !== u.id) continue;
      const t = parseIso(log.createdAt);
      if (t === null || t < signup || t >= end) continue;
      ticks += homeTickCount(log);
    }
    for (const c of snapshot.checkins) {
      if (c.userId !== u.id || c.state !== 'done') continue;
      const t = parseIso(c.createdAt);
      if (t === null || t < signup || t >= end) continue;
      ticks += 1;
    }
    first7Counts.push(ticks);
  }

  // --- return_48h_after_miss ---
  // Miss = DailyLog with 0 foundation ticks (incomplete recorded day) OR GoalCheckin state=missed.
  // Return = any later home tick or goal done within 48h by same user.
  type MissEvent = { userId: string; atMs: number };
  const misses: MissEvent[] = [];
  for (const log of logsInWindow) {
    if (homeTickCount(log) > 0) continue;
    const t = parseIso(log.createdAt) ?? parseIso(log.updatedAt);
    if (t === null) continue;
    misses.push({ userId: log.userId, atMs: t });
  }
  for (const c of checkinsInWindow) {
    if (c.state !== 'missed') continue;
    const t = parseIso(c.createdAt) ?? parseIso(c.updatedAt);
    if (t === null) continue;
    misses.push({ userId: c.userId, atMs: t });
  }

  let returned = 0;
  for (const miss of misses) {
    const windowEnd = miss.atMs + 48 * MS_HOUR;
    let found = false;
    for (const log of snapshot.logs) {
      if (log.userId !== miss.userId) continue;
      if (homeTickCount(log) <= 0) continue;
      const t = parseIso(log.createdAt) ?? parseIso(log.updatedAt);
      if (t === null) continue;
      if (t > miss.atMs && t <= windowEnd) {
        found = true;
        break;
      }
    }
    if (!found) {
      for (const c of snapshot.checkins) {
        if (c.userId !== miss.userId || c.state !== 'done') continue;
        const t = parseIso(c.createdAt) ?? parseIso(c.updatedAt);
        if (t === null) continue;
        if (t > miss.atMs && t <= windowEnd) {
          found = true;
          break;
        }
      }
    }
    if (found) returned += 1;
  }

  // --- review_decided_vs_shown ---
  const shownWeekly = eventsInWindow.filter(
    (e) => e.name === 'review_shown' && String(e.props?.scope || '') === 'weekly'
  ).length;
  const shownGoalEnd = eventsInWindow.filter(
    (e) => e.name === 'review_shown' && String(e.props?.scope || '') === 'goal_end'
  ).length;
  const decidedWeekly = reviewsInWindow.filter((r) => r.scope === 'weekly').length;
  const decidedGoalEnd = reviewsInWindow.filter((r) => r.scope === 'goal_end').length;

  // --- goals_per_active_user ---
  const goalsByUser = new Map<string, number>();
  for (const g of goalsInWindow) {
    goalsByUser.set(g.userId, (goalsByUser.get(g.userId) || 0) + 1);
  }
  const goalsPerUser = [...goalsByUser.values()];

  // --- habits_per_goal median ---
  const habitCounts: number[] = [];
  for (const g of goalsInWindow) {
    const count = habitsInWindow.filter((h) =>
      snapshot.links.some((l) => !l.unlinkedAt && l.goalId === g.id && l.goalHabitId === h.id)
    ).length;
    habitCounts.push(count);
  }

  // --- bank_vs_custom_ratio ---
  let bank = 0;
  let custom = 0;
  for (const h of habitsInWindow) {
    if (h.bankItemId) bank += 1;
    else custom += 1;
  }
  const bankN = bank + custom;

  // --- goal_with_parent_rate ---
  const withParent = goalsInWindow.filter((g) => Boolean(g.parentId)).length;

  // --- unlogged_resolution_mix (events) ---
  let edited = 0;
  let absent = 0;
  let later = 0;
  let other = 0;
  for (const e of eventsInWindow) {
    if (e.name !== 'unlogged_resolved') continue;
    const r = String(e.props?.resolution || '');
    if (r === 'edited') edited += 1;
    else if (r === 'absent') absent += 1;
    else if (r === 'later') later += 1;
    else other += 1;
  }

  // --- goal_habit_vs_home_habit_tick_counts ---
  let homeTicks = 0;
  for (const log of logsInWindow) homeTicks += homeTickCount(log);
  const goalTicks = checkinsInWindow.filter((c) => c.state === 'done').length;

  // --- dimension_distribution (goals + habits with dimension) ---
  const dimMap = new Map<string, number>();
  for (const g of goalsInWindow) {
    const d = (g.dimension || '').trim();
    if (!d) continue;
    dimMap.set(d, (dimMap.get(d) || 0) + 1);
  }
  for (const h of habitsInWindow) {
    const d = (h.dimension || '').trim();
    if (!d) continue;
    dimMap.set(d, (dimMap.get(d) || 0) + 1);
  }
  const dimension_distribution = [...dimMap.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));

  // --- ticks_by_hour_bucket ---
  const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    home: 0,
    goal: 0,
    n: 0,
  }));
  for (const log of logsInWindow) {
    const ticks = homeTickCount(log);
    if (ticks <= 0) continue;
    const hour = hourInTimezone(log.createdAt || log.updatedAt);
    if (hour === null) continue;
    hourBuckets[hour].home += ticks;
    hourBuckets[hour].n += ticks;
  }
  for (const c of checkinsInWindow) {
    if (c.state !== 'done') continue;
    const hour = hourInTimezone(c.createdAt || c.updatedAt);
    if (hour === null) continue;
    hourBuckets[hour].goal += 1;
    hourBuckets[hour].n += 1;
  }

  const missN = misses.length;
  const parentN = goalsInWindow.length;

  return {
    range,
    rangeDays,
    timezone: KPI_TIMEZONE,
    computedAt: new Date(nowMs).toISOString(),
    time_to_first_tick: {
      n: hoursToFirst.length,
      value: roundNullable(median(hoursToFirst)),
      unit: 'hours_median',
    },
    ticks_in_first_7_days: {
      n: first7Counts.length,
      value: roundNullable(median(first7Counts), 1),
      unit: 'median',
    },
    return_48h_after_miss: {
      n: missN,
      value: missN > 0 ? roundNullable(returned / missN, 4) : null,
      unit: 'rate',
    },
    review_decided_vs_shown: {
      weekly: {
        shown: shownWeekly,
        decided: decidedWeekly,
        rate: shownWeekly > 0 ? roundNullable(decidedWeekly / shownWeekly, 4) : null,
      },
      goal_end: {
        shown: shownGoalEnd,
        decided: decidedGoalEnd,
        rate: shownGoalEnd > 0 ? roundNullable(decidedGoalEnd / shownGoalEnd, 4) : null,
      },
    },
    goals_per_active_user: {
      n: goalsPerUser.length,
      value: roundNullable(mean(goalsPerUser), 2),
      unit: 'mean',
    },
    habits_per_goal: {
      n: habitCounts.length,
      value: roundNullable(median(habitCounts), 1),
      unit: 'median',
    },
    bank_vs_custom_ratio: {
      bank,
      custom,
      bankShare: bankN > 0 ? roundNullable(bank / bankN, 4) : null,
      n: bankN,
    },
    goal_with_parent_rate: {
      n: parentN,
      value: parentN > 0 ? roundNullable(withParent / parentN, 4) : null,
      unit: 'rate',
    },
    unlogged_resolution_mix: {
      edited,
      absent,
      later,
      other,
      n: edited + absent + later + other,
    },
    goal_habit_vs_home_habit_tick_counts: {
      homeTicks,
      goalTicks,
      n: homeTicks + goalTicks,
    },
    dimension_distribution,
    ticks_by_hour_bucket: hourBuckets,
  };
}

