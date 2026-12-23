/**
 * Pure Goals engine (S3). Counts only — no scoring, streaks, or percent-scores.
 * source: decided (prompt §5.4–5.5 / §2.2)
 */

import { addDaysToDate, daysBetween } from '../utils/dateUtils';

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
  daysOfWeek?: number[] | null;
  archivedAt?: string | Date | null;
  /**
   * Archive history (Radical Truth): each period is [from, untilExclusive); an open period
   * (untilExclusive null) is the current archive. Days before an archive keep counting.
   */
  archivedPeriods?: HabitArchivePeriod[] | null;
}

/** One archive span of a habit. `untilExclusive` null = still archived. */
export interface HabitArchivePeriod {
  from: string;
  untilExclusive: string | null;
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

/** Same weekly plan: order does not matter and an empty plan means every day. */
export function sameWeekdays(a?: number[] | null, b?: number[] | null): boolean {
  const key = (days?: number[] | null) =>
    [0, 1, 2, 3, 4, 5, 6].filter((d) => !days?.length || days.map(Number).includes(d)).join(',');
  return key(a) === key(b);
}

/**
 * ADR-042 §6: true when moving a goal range from `current` to `next` adds or removes a day
 * before the device's `today`. A closed day keeps the meaning it had; from today on is free.
 */
export function changesClosedGoalDays(
  current: Pick<GoalLike, 'startDate' | 'endDate'>,
  next: Pick<GoalLike, 'startDate' | 'endDate'>,
  today: string
): boolean {
  const yesterday = addDaysToDate(today, -1);
  const closedDays = ({ startDate, endDate }: Pick<GoalLike, 'startDate' | 'endDate'>) => {
    const last = endDate < yesterday ? endDate : yesterday;
    return startDate > last ? '' : `${startDate}..${last}`;
  };
  return closedDays(current) !== closedDays(next);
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

// ---------------------------------------------------------------------------
// Habit archive = a dated state, not a rewrite of the past (owner wave 2026-12-15, item 1).
// ---------------------------------------------------------------------------

type ArchiveFields = Pick<GoalHabitLike, 'archivedAt' | 'archivedPeriods'>;

function archivePeriodsOf(habit: ArchiveFields): HabitArchivePeriod[] {
  // `archivedAt` is the state; an open period without it is stale and ignored.
  const periods = Array.isArray(habit.archivedPeriods)
    ? habit.archivedPeriods.filter(
        (p) => p && isValidYmd(p.from) && (p.untilExclusive != null || Boolean(habit.archivedAt))
      )
    : [];
  if (habit.archivedAt && !periods.some((p) => p.untilExclusive == null)) {
    // A row archived before periods existed: its archive starts on the archive timestamp's day.
    const iso = habit.archivedAt instanceof Date ? habit.archivedAt.toISOString() : String(habit.archivedAt);
    const from = iso.slice(0, 10);
    if (isValidYmd(from)) periods.push({ from, untilExclusive: null });
  }
  return periods;
}

/** True when the habit was archived on `date` (archived days are never due). */
export function isHabitArchivedOn(habit: ArchiveFields, date: string): boolean {
  for (const p of archivePeriodsOf(habit)) {
    if (date >= p.from && (p.untilExclusive == null || date < p.untilExclusive)) return true;
  }
  return false;
}

/**
 * Next archive fields when the user archives (`archive = true`) or restores a habit on
 * `today`. Archiving opens a period from today; restoring closes it at today, so the days it
 * stayed archived never turn into «ثبت‌نشده». Archive + restore on the same day leaves no
 * trace (Undo). Null = no change (already in that state).
 */
export function nextHabitArchiveState(
  habit: ArchiveFields,
  archive: boolean,
  today: string,
  nowIso: string
): { archivedAt: string | null; archivedPeriods: HabitArchivePeriod[] } | null {
  const isArchived = Boolean(habit.archivedAt);
  if (archive === isArchived) return null;
  const periods = archivePeriodsOf(habit).filter((p) => p.untilExclusive != null);
  if (archive) {
    return { archivedAt: nowIso, archivedPeriods: [...periods, { from: today, untilExclusive: null }] };
  }
  const open = archivePeriodsOf(habit).find((p) => p.untilExclusive == null);
  if (open && today > open.from) periods.push({ from: open.from, untilExclusive: today });
  return { archivedAt: null, archivedPeriods: periods };
}

export function goalHabitDayKind(
  habit: Pick<GoalHabitLike, 'daysOfWeek' | 'archivedAt' | 'archivedPeriods'>,
  date: string,
  checkins: Pick<GoalCheckinLike, 'goalHabitId' | 'date' | 'state'>[],
  today: string,
  habitId?: string
): GoalHabitDayKind {
  // Archived only from its archive day on; days before keep their real state.
  if (isHabitArchivedOn(habit, date)) return 'off';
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

function nextYmd(cursor: string): string {
  const [y, m, d] = cursor.split('-').map(Number);
  const next = new Date(y, m - 1, d + 1, 12, 0, 0);
  const yy = next.getFullYear();
  const mm = String(next.getMonth() + 1).padStart(2, '0');
  const dd = String(next.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * One thing a goal counts on a day: a linked habit or a linked home pillar.
 * `covers` = the day is expected for this goal (schedule + link period).
 */
export interface GoalTrack {
  key: string;
  covers: (date: string) => boolean;
  kindOn: (date: string) => 'done' | 'missed' | 'unlogged';
}

/**
 * Count-based summary over tracks for [goal.start, min(goal.end, today)].
 * Today counts only once logged (done/missed); an open today is «in progress» (ADR-023 §1).
 */
export function summarizeGoalTracks(
  goal: Pick<GoalLike, 'startDate' | 'endDate'>,
  tracks: GoalTrack[],
  today: string
): GoalSummaryCounts {
  const counts: GoalSummaryCounts = { expected: 0, done: 0, missed: 0, unlogged: 0 };
  if (!isValidYmd(goal.startDate) || !isValidYmd(goal.endDate) || !isValidYmd(today)) {
    return counts;
  }
  const last = today < goal.endDate ? today : goal.endDate;
  if (last < goal.startDate) return counts;

  for (let cursor = goal.startDate; cursor <= last; cursor = nextYmd(cursor)) {
    for (const track of tracks) {
      if (!track.covers(cursor)) continue;
      const kind = track.kindOn(cursor);
      if (cursor === today && kind === 'unlogged') continue;
      counts.expected += 1;
      if (kind === 'done') counts.done += 1;
      else if (kind === 'missed') counts.missed += 1;
      else counts.unlogged += 1;
    }
  }
  return counts;
}

function checkinKind(
  checkins: Pick<GoalCheckinLike, 'goalHabitId' | 'date' | 'state'>[],
  habitId: string,
  date: string
): 'done' | 'missed' | 'unlogged' {
  const match = checkins.find((c) => c.goalHabitId === habitId && c.date === date);
  if (!match) return 'unlogged';
  if (match.state === 'done') return 'done';
  if (match.state === 'missed') return 'missed';
  return 'unlogged';
}

/**
 * Legacy summary (one habit belongs to the goal for its whole range).
 * Kept as the snapshot baseline for the M2 migration; new UI uses goalLinkedSummary.
 */
export function goalSummary(
  goal: Pick<GoalLike, 'startDate' | 'endDate'>,
  habits: Array<GoalHabitLike & { id: string }>,
  checkins: GoalCheckinLike[],
  today: string
): GoalSummaryCounts {
  const tracks: GoalTrack[] = habits
    .map((habit) => ({
      key: habit.id,
      covers: (date: string) => isHabitScheduledOn(habit, date) && !isHabitArchivedOn(habit, date),
      kindOn: (date: string) => checkinKind(checkins, habit.id, date),
    }));
  return summarizeGoalTracks(goal, tracks, today);
}

// ---------------------------------------------------------------------------
// M2 / ADR-024: habit ↔ goal links (many-to-many) + read-only home pillar links
// ---------------------------------------------------------------------------

/** A closed counted period [from, untilExclusive). */
export interface LinkPeriod {
  from: string;
  untilExclusive: string;
}

interface LinkPeriodFields {
  goalId: string;
  /** First counted day (YYYY-MM-DD) of the current period. */
  countFrom: string;
  /** State: set = the user detached it (reversible; Undo clears it). */
  unlinkedAt?: string | Date | null;
  /** Exclusive end (YYYY-MM-DD) of the current period when the user detached it. */
  unlinkedOn?: string | null;
  /** Earlier periods kept when a detached link is re-attached on a later day. */
  pastPeriods?: LinkPeriod[] | null;
}

export interface GoalHabitLinkLike extends LinkPeriodFields {
  id?: string;
  goalHabitId: string;
}

export interface GoalPillarLinkLike extends LinkPeriodFields {
  id?: string;
  pillarKey: string;
}

export type GoalPillarLogLike = { date: string } & Record<string, unknown>;

export interface GoalLinkContext {
  habits: Array<GoalHabitLike & { id: string }>;
  checkins: Pick<GoalCheckinLike, 'goalHabitId' | 'date' | 'state'>[];
  links: GoalHabitLinkLike[];
  pillarLinks?: GoalPillarLinkLike[];
  /** Home DailyLog rows (read only). */
  pillarLogs?: ReadonlyArray<GoalPillarLogLike>;
}

/** Day is inside one of the link's counted periods. Goal range is checked by the caller. */
export function linkCoversDate(link: LinkPeriodFields, date: string): boolean {
  for (const p of link.pastPeriods || []) {
    if (date >= p.from && date < p.untilExclusive) return true;
  }
  if (date < link.countFrom) return false;
  if (link.unlinkedAt && link.unlinkedOn && date >= link.unlinkedOn) return false;
  return true;
}

export function isGoalOpen(goal: Pick<GoalLike, 'status'> | null | undefined): boolean {
  return Boolean(goal) && (goal!.status || 'active') === 'active';
}

/** Active = not detached by the user AND the goal is still running (end/archive deactivates). */
export function isLinkActive(
  link: Pick<LinkPeriodFields, 'unlinkedAt'>,
  goal: Pick<GoalLike, 'status'> | null | undefined
): boolean {
  return !link.unlinkedAt && isGoalOpen(goal);
}

/**
 * First counted day of a new link. Links made together with the goal start at its start
 * (the user picked that start deliberately); later links start today — a later link
 * never turns earlier days into «ثبت‌نشده» (ADR-023 §5).
 */
export function linkCountFromFor(
  goal: Pick<GoalLike, 'startDate'>,
  today: string,
  opts?: { withGoalCreation?: boolean }
): string {
  if (opts?.withGoalCreation) return goal.startDate;
  return today > goal.startDate ? today : goal.startDate;
}

/** Goals that make this habit due on `date` (active link, goal range, link period). */
export function dueGoalsForHabitOn<G extends GoalLike>(
  habit: Pick<GoalHabitLike, 'id' | 'daysOfWeek' | 'archivedAt' | 'archivedPeriods'>,
  links: GoalHabitLinkLike[],
  goals: G[],
  date: string
): G[] {
  if (isHabitArchivedOn(habit, date)) return [];
  if (!isHabitScheduledOn(habit, date)) return [];
  const goalById = new Map(goals.map((g) => [g.id, g]));
  const out: G[] = [];
  for (const l of links) {
    if (l.goalHabitId !== habit.id) continue;
    const goal = goalById.get(l.goalId);
    if (!goal || !isLinkActive(l, goal)) continue;
    if (date < goal.startDate || date > goal.endDate) continue;
    if (!linkCoversDate(l, date)) continue;
    if (!out.includes(goal)) out.push(goal);
  }
  return out;
}

/**
 * Goals that counted this habit on a day already behind us: goal range, link period, schedule and
 * archive only. The goal's and the link's state today do not matter, so archiving a goal or moving
 * its step later never takes the step out of an earlier day.
 */
export function goalsCountingHabitOn<G extends GoalLike>(
  habit: Pick<GoalHabitLike, 'id' | 'daysOfWeek' | 'archivedAt' | 'archivedPeriods'>,
  links: GoalHabitLinkLike[],
  goals: G[],
  date: string
): G[] {
  if (isHabitArchivedOn(habit, date) || !isHabitScheduledOn(habit, date)) return [];
  return goals.filter(
    (g) =>
      date >= g.startDate &&
      date <= g.endDate &&
      links.some((l) => l.goalHabitId === habit.id && l.goalId === g.id && linkCoversDate(l, date))
  );
}

/** ADR-024 rule 3 — the single due rule for goal habits. */
export function isHabitDueOn(
  habit: Pick<GoalHabitLike, 'id' | 'daysOfWeek' | 'archivedAt' | 'archivedPeriods'>,
  links: GoalHabitLinkLike[],
  goals: GoalLike[],
  date: string
): boolean {
  return dueGoalsForHabitOn(habit, links, goals, date).length > 0;
}

/** Habits with at least one active link (any goal). */
export function habitHasActiveLink(
  habitId: string,
  links: GoalHabitLinkLike[],
  goals: GoalLike[]
): boolean {
  const goalById = new Map(goals.map((g) => [g.id, g]));
  return links.some((l) => l.goalHabitId === habitId && isLinkActive(l, goalById.get(l.goalId)));
}

/**
 * Home pillar day kind (read only): true → done; a logged day with the pillar false → missed
 * (the home day itself says it was not done); no DailyLog row → unlogged.
 */
export function pillarDayKind(
  pillarKey: string,
  date: string,
  logsByDate: Map<string, GoalPillarLogLike>,
  today: string
): 'done' | 'missed' | 'unlogged' {
  const row = logsByDate.get(date);
  if (!row) return 'unlogged';
  if (row[pillarKey] === true) return 'done';
  return date < today ? 'missed' : 'unlogged';
}

/** Tracks a goal counts: every habit / pillar ever linked to it, inside its link periods. */
export function buildGoalTracks(
  goal: Pick<GoalLike, 'id'>,
  ctx: GoalLinkContext,
  today: string
): GoalTrack[] {
  const tracks: GoalTrack[] = [];
  const habitById = new Map(ctx.habits.map((h) => [h.id, h]));
  for (const l of ctx.links) {
    if (l.goalId !== goal.id) continue;
    const habit = habitById.get(l.goalHabitId);
    if (!habit) continue;
    tracks.push({
      key: `habit:${habit.id}`,
      covers: (date) =>
        isHabitScheduledOn(habit, date) && linkCoversDate(l, date) && !isHabitArchivedOn(habit, date),
      kindOn: (date) => checkinKind(ctx.checkins, habit.id, date),
    });
  }
  const pillarLinks = ctx.pillarLinks || [];
  if (pillarLinks.length) {
    const logsByDate = new Map((ctx.pillarLogs || []).map((r) => [r.date, r]));
    for (const p of pillarLinks) {
      if (p.goalId !== goal.id) continue;
      tracks.push({
        key: `pillar:${p.pillarKey}`,
        covers: (date) => linkCoversDate(p, date),
        kindOn: (date) => pillarDayKind(p.pillarKey, date, logsByDate, today),
      });
    }
  }
  return tracks;
}

/** M2 goal progress: linked habits + linked pillars, each only inside its link periods. */
export function goalLinkedSummary(
  goal: Pick<GoalLike, 'id' | 'startDate' | 'endDate'>,
  ctx: GoalLinkContext,
  today: string
): GoalSummaryCounts {
  return summarizeGoalTracks(goal, buildGoalTracks(goal, ctx, today), today);
}

/**
 * Root + direct children, M2 counting. Expectation audit: the root total counts each
 * behaviour once per day — a habit linked to the root and a child (or two children) is one
 * track, expected when any of those goals covers the day (children sit inside the root range).
 */
export function rootLinkedSummary(
  root: GoalLike,
  children: GoalLike[],
  ctx: GoalLinkContext,
  today: string
): GoalSummaryCounts & { childSummaries: Array<{ goalId: string; counts: GoalSummaryCounts }> } {
  const kids = children.filter((c) => c.parentId === root.id);
  const childSummaries = kids.map((child) => ({
    goalId: child.id,
    counts: goalLinkedSummary(child, ctx, today),
  }));

  const merged = new Map<string, GoalTrack>();
  const add = (goal: GoalLike) => {
    for (const t of buildGoalTracks(goal, ctx, today)) {
      const inGoal = (date: string) => date >= goal.startDate && date <= goal.endDate && t.covers(date);
      const prev = merged.get(t.key);
      merged.set(
        t.key,
        prev
          ? { key: t.key, kindOn: t.kindOn, covers: (d) => prev.covers(d) || inGoal(d) }
          : { key: t.key, kindOn: t.kindOn, covers: inGoal }
      );
    }
  };
  add(root);
  kids.forEach(add);
  const totals = summarizeGoalTracks(root, [...merged.values()], today);
  return { ...totals, childSummaries };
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

// ---------------------------------------------------------------------------
// M2 link state transitions (One Base: server repo + client optimistic state)
// ---------------------------------------------------------------------------

export interface LinkStateFields {
  countFrom: string;
  unlinkedAt: string | null;
  unlinkedOn: string | null;
  pastPeriods: LinkPeriod[];
}

/**
 * Link (or re-link) on `countFrom` (the client's day). Returns the next state, or null when
 * the link is already active (idempotent no-op).
 *  - no row → new period from countFrom;
 *  - detached and re-linked on/before its detach day → Undo: the same period simply continues;
 *  - detached and re-linked on a later day → the old period is kept in pastPeriods and a new
 *    one starts (the gap is never counted as «ثبت‌نشده»).
 */
export function nextLinkStateOnLink(
  existing: LinkStateFields | null,
  countFrom: string
): LinkStateFields | null {
  if (!existing) {
    return { countFrom, unlinkedAt: null, unlinkedOn: null, pastPeriods: [] };
  }
  if (!existing.unlinkedAt) return null;
  const past = Array.isArray(existing.pastPeriods) ? [...existing.pastPeriods] : [];
  const end = existing.unlinkedOn;
  if (!end || countFrom <= end) {
    return { countFrom: existing.countFrom, unlinkedAt: null, unlinkedOn: null, pastPeriods: past };
  }
  if (existing.countFrom < end) past.push({ from: existing.countFrom, untilExclusive: end });
  return { countFrom, unlinkedAt: null, unlinkedOn: null, pastPeriods: past };
}

/** Detach on `unlinkedOn` (exclusive end). Null when already detached (idempotent no-op). */
export function nextLinkStateOnUnlink(
  existing: LinkStateFields,
  unlinkedOn: string,
  nowIso: string
): LinkStateFields | null {
  if (existing.unlinkedAt) return null;
  return {
    countFrom: existing.countFrom,
    unlinkedAt: nowIso,
    unlinkedOn: unlinkedOn < existing.countFrom ? existing.countFrom : unlinkedOn,
    pastPeriods: Array.isArray(existing.pastPeriods) ? [...existing.pastPeriods] : [],
  };
}

// ---------------------------------------------------------------------------
// ADR-030 §4: goal progress = behaviour, not invented outcome.
// ---------------------------------------------------------------------------

export interface GoalProgress {
  /** 1-based day of the period reached by `today` (0 before start, capped at totalDays). */
  dayIndex: number;
  totalDays: number;
  /** done ÷ expected, 0–100. Null while nothing has been expected yet (never a fake 0). */
  executionPercent: number | null;
}

/**
 * One honest progress figure for a goal: how much of what was expected so far was done,
 * next to where today sits in the period. No manual outcome metric is inferred.
 */
export function goalProgress(
  goal: Pick<GoalLike, 'startDate' | 'endDate'>,
  counts: Pick<GoalSummaryCounts, 'expected' | 'done'>,
  today: string
): GoalProgress {
  if (!isValidYmd(goal.startDate) || !isValidYmd(goal.endDate) || !isValidYmd(today)) {
    return { dayIndex: 0, totalDays: 0, executionPercent: null };
  }
  const totalDays = Math.max(daysBetween(goal.startDate, goal.endDate) + 1, 0);
  const raw = daysBetween(goal.startDate, today) + 1;
  const dayIndex = Math.min(Math.max(raw, 0), totalDays);
  const executionPercent =
    counts.expected > 0 ? Math.round((Math.min(counts.done, counts.expected) * 100) / counts.expected) : null;
  return { dayIndex, totalDays, executionPercent };
}
