/**
 * S5 discipline-loop KPIs for the existing Admin analytics tab.
 * Tables first, ProductEvent second. Dual-backend (Prisma + memory).
 * Counts always include n. Timezone for hour buckets: Asia/Tehran.
 *
 * source: working default (prompt §7.3 / Saman #8 — no invented tripwires here)
 */

import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  DBDailyLog,
  DBGoal,
  DBGoalHabit,
  DBGoalCheckin,
  DBReview,
  DBProductEvent,
  DBUser,
} from './base.js';
import { requiresDurableDatabase } from '../config/security.js';
import { addDaysToDate, DEFAULT_NIGHT_OWL_CUTOFF_HOUR } from '../../shared/utils/dateUtils.js';
import { isFactlessLog } from '../../shared/engine/bushidoCalculations.js';

export const KPI_TIMEZONE = 'Asia/Tehran';
/** Product default logical-day cutoff (types.ts nightOwlCutoffHour); the hour KPI tests it. */
export const KPI_DEFAULT_CUTOFF_HOUR = DEFAULT_NIGHT_OWL_CUTOFF_HOUR;

export type DisciplineKpiRange = '7d' | '30d' | '90d' | '1y' | 'all';

export interface CountedValue {
  n: number;
  value: number | null;
}

export interface NamedCount {
  key: string;
  count: number;
}

export interface DisciplineKpis {
  range: DisciplineKpiRange;
  rangeDays: number | null;
  timezone: typeof KPI_TIMEZONE;
  computedAt: string;
  /** Median hours from signup → first home or goal-habit tick; n = users with ≥1 tick. */
  time_to_first_tick: CountedValue & { unit: 'hours_median' };
  /** Median home+goal ticks in calendar days 0–6 after signup; n = window signups. */
  ticks_in_first_7_days: CountedValue & { unit: 'median' };
  /**
   * Share of missed days D (home log with 0 ticks / goal check-in `missed`) followed by any tick
   * on day D+1 or D+2, by the log's own `date` (never createdAt, so a backfilled week does not
   * count as a return). Only matured misses (D+2 before today in Asia/Tehran); n = those misses.
   */
  return_48h_after_miss: CountedValue & { unit: 'rate' };
  /** Decided reviews vs shown events, by scope. */
  review_decided_vs_shown: {
    weekly: { shown: number; decided: number; rate: number | null };
    goal_end: { shown: number; decided: number; rate: number | null };
  };
  /** Mean goals (non-archived) per user with ≥1 non-archived goal; n = those users. */
  goals_per_active_user: CountedValue & { unit: 'mean' };
  /** Median habit count per non-archived goal; n = goals. */
  habits_per_goal: CountedValue & { unit: 'median' };
  bank_vs_custom_ratio: {
    bank: number;
    custom: number;
    bankShare: number | null;
    n: number;
  };
  goal_with_parent_rate: CountedValue & { unit: 'rate' };
  unlogged_resolution_mix: {
    edited: number;
    absent: number;
    later: number;
    other: number;
    n: number;
  };
  goal_habit_vs_home_habit_tick_counts: {
    homeTicks: number;
    goalTicks: number;
    n: number;
  };
  dimension_distribution: NamedCount[];
  /**
   * Live ticks only: a row counts in the hour of its first write when the logical date of that
   * write (Asia/Tehran, cutoff KPI_DEFAULT_CUTOFF_HOUR) equals the row's `date`. Backfilled rows
   * are counted in `backfilled_ticks_excluded` instead of being dropped silently.
   */
  ticks_by_hour_bucket: { hour: number; home: number; goal: number; n: number }[];
  backfilled_ticks_excluded: { home: number; goal: number; n: number };
  /**
   * On-time ticks made offline (device `loggedOnDay` = `date`) that reached the server on a later
   * logical day: not backfills, but their server hour is the sync hour, so no hour bucket.
   */
  offline_live_ticks_excluded: { home: number; goal: number; n: number };
}

export interface KpiSnapshot {
  users: Pick<DBUser, 'id' | 'createdAt'>[];
  logs: Pick<
    DBDailyLog,
    | 'id'
    | 'userId'
    | 'date'
    | 'wakeUp'
    | 'workout'
    | 'study'
    | 'journal'
    | 'focusGoalHabitId'
    | 'notes'
    | 'failureReason'
    | 'failureTime'
    | 'countermeasure'
    | 'autopsyNotes'
    | 'aiFeedback'
    | 'loggedOnDay'
    | 'createdAt'
    | 'updatedAt'
  >[];
  goals: Pick<DBGoal, 'id' | 'userId' | 'parentId' | 'dimension' | 'status' | 'createdAt'>[];
  habits: Pick<
    DBGoalHabit,
    'id' | 'userId' | 'bankItemId' | 'dimension' | 'archivedAt' | 'createdAt'
  >[];
  checkins: Pick<
    DBGoalCheckin,
    'id' | 'userId' | 'goalHabitId' | 'date' | 'state' | 'loggedOnDay' | 'createdAt' | 'updatedAt'
  >[];
  reviews: Pick<DBReview, 'id' | 'userId' | 'scope' | 'decision' | 'createdAt'>[];
  /** M2 (ADR-024): habit ↔ goal links; habits_per_goal counts attached links. */
  links: Array<{ goalId: string; goalHabitId: string; unlinkedAt: string | null }>;
  events: Pick<DBProductEvent, 'id' | 'userId' | 'name' | 'props' | 'clientTs' | 'serverTs'>[];
}

/** @deprecated alias kept for local readability */
type Snapshot = KpiSnapshot;

export function countSnapshotRows(snapshot: KpiSnapshot): number {
  return (
    snapshot.users.length +
    snapshot.logs.length +
    snapshot.goals.length +
    snapshot.habits.length +
    snapshot.checkins.length +
    snapshot.reviews.length +
    snapshot.events.length
  );
}

const MS_DAY = 24 * 60 * 60 * 1000;
const MS_HOUR = 60 * 60 * 1000;

export function rangeToDays(range: DisciplineKpiRange): number | null {
  switch (range) {
    case '7d':
      return 7;
    case '30d':
      return 30;
    case '90d':
      return 90;
    case '1y':
      return 365;
    case 'all':
      return null;
    default:
      return 30;
  }
}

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
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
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

/** Hour 0–23 in Asia/Tehran for an ISO timestamp. */
export function hourInTimezone(iso: string, timeZone: string = KPI_TIMEZONE): number | null {
  const t = parseIso(iso);
  if (t === null) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(new Date(t));
    const hourPart = parts.find((p) => p.type === 'hour');
    if (!hourPart) return null;
    const hour = Number(hourPart.value);
    return Number.isFinite(hour) ? hour % 24 : null;
  } catch {
    return null;
  }
}

/** Calendar date (YYYY-MM-DD) and hour of an ISO timestamp in a time zone. */
function localDateAndHour(iso: string, timeZone: string = KPI_TIMEZONE): { date: string; hour: number } | null {
  const t = parseIso(iso);
  if (t === null) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(new Date(t));
    const get = (type: string) => parts.find((p) => p.type === type)?.value;
    const y = get('year');
    const m = get('month');
    const d = get('day');
    const hour = Number(get('hour'));
    if (!y || !m || !d || !Number.isFinite(hour)) return null;
    return { date: `${y}-${m}-${d}`, hour: hour % 24 };
  } catch {
    return null;
  }
}

/**
 * Logical day of a write: before the cutoff hour it still belongs to the previous calendar day
 * (same rule as getLogicalTodayDate, pinned to the KPI time zone).
 */
export function logicalDateOfWrite(
  iso: string,
  cutoffHour: number = KPI_DEFAULT_CUTOFF_HOUR,
  timeZone: string = KPI_TIMEZONE
): string | null {
  const local = localDateAndHour(iso, timeZone);
  if (!local) return null;
  return local.hour < cutoffHour ? addDaysToDate(local.date, -1) : local.date;
}

type WrittenRow = {
  date: string;
  loggedOnDay?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

/** The server saw the first write on the logical day it records (Tehran, KPI cutoff). */
function serverSawLive(row: WrittenRow): boolean {
  const written = row.createdAt || row.updatedAt;
  if (!written) return false;
  return logicalDateOfWrite(written) === row.date;
}

/**
 * A row written on the logical day it records (not a backfill of an earlier day). The device's
 * own day of the first write (`loggedOnDay`, from clientLogicalToday) decides when it is known,
 * so an on-time tick made offline and synced the next morning is not a backfill (Gemini audit
 * item 6). Older rows without it fall back to the server's first-write time.
 */
export function isLiveWrite(row: WrittenRow): boolean {
  if (row.loggedOnDay) return row.loggedOnDay === row.date;
  return serverSawLive(row);
}

/**
 * Where a ticked row goes in `ticks_by_hour_bucket`: its server hour when the server saw it live;
 * `offline` when it was live on the device but reached the server on a later day (that hour is
 * the sync hour, not the tap hour); `backfilled` when it records an earlier day.
 */
export function hourBucketKind(row: WrittenRow): 'live' | 'offline' | 'backfilled' {
  if (!isLiveWrite(row)) return 'backfilled';
  return serverSawLive(row) ? 'live' : 'offline';
}

function homeTickCount(log: Snapshot['logs'][number]): number {
  let n = 0;
  if (log.wakeUp) n += 1;
  if (log.workout) n += 1;
  if (log.study) n += 1;
  if (log.journal) n += 1;
  return n;
}

function groupByUserId<T extends { userId: string }>(rows: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(row.userId);
    if (list) list.push(row);
    else map.set(row.userId, [row]);
  }
  return map;
}

function firstTickMsFromIndexed(
  userId: string,
  logsByUser: Map<string, Snapshot['logs']>,
  checkinsByUser: Map<string, Snapshot['checkins']>
): number | null {
  let earliest: number | null = null;
  for (const log of logsByUser.get(userId) || []) {
    if (homeTickCount(log) <= 0) continue;
    const t = parseIso(log.createdAt) ?? parseIso(log.updatedAt);
    if (t === null) continue;
    if (earliest === null || t < earliest) earliest = t;
  }
  for (const c of checkinsByUser.get(userId) || []) {
    if (c.state !== 'done') continue;
    const t = parseIso(c.createdAt) ?? parseIso(c.updatedAt);
    if (t === null) continue;
    if (earliest === null || t < earliest) earliest = t;
  }
  return earliest;
}

/**
 * Pure KPI computation from an in-memory snapshot (used by both backends + tests).
 * D3: per-user maps replace nested full-table scans (output-identical).
 */
export function computeDisciplineKpis(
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

  const logsByUser = groupByUserId(snapshot.logs);
  const checkinsByUser = groupByUserId(snapshot.checkins);
  const habitsCountByGoal = new Map<string, number>();
  {
    // M2 (ADR-024): a shared habit counts once for every goal it is attached to.
    // Count every live (non-archived) linked habit, including habits created before the window.
    const live = new Set(snapshot.habits.filter((h) => !h.archivedAt).map((h) => h.id));
    for (const l of snapshot.links) {
      if (l.unlinkedAt || !live.has(l.goalHabitId)) continue;
      habitsCountByGoal.set(l.goalId, (habitsCountByGoal.get(l.goalId) || 0) + 1);
    }
  }

  // --- time_to_first_tick ---
  const hoursToFirst: number[] = [];
  for (const u of usersInWindow) {
    const signup = parseIso(u.createdAt);
    if (signup === null) continue;
    const first = firstTickMsFromIndexed(u.id, logsByUser, checkinsByUser);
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
    for (const log of logsByUser.get(u.id) || []) {
      const t = parseIso(log.createdAt);
      if (t === null || t < signup || t >= end) continue;
      ticks += homeTickCount(log);
    }
    for (const c of checkinsByUser.get(u.id) || []) {
      if (c.state !== 'done') continue;
      const t = parseIso(c.createdAt);
      if (t === null || t < signup || t >= end) continue;
      ticks += 1;
    }
    first7Counts.push(ticks);
  }

  // --- return_48h_after_miss (by the log's own date; see the field doc) ---
  type MissEvent = { userId: string; date: string };
  const todayTehran = logicalDateOfWrite(new Date(nowMs).toISOString(), 0);
  const misses: MissEvent[] = [];
  const isMatured = (date: string) => todayTehran !== null && addDaysToDate(date, 2) < todayTehran;
  for (const log of logsInWindow) {
    // ADR-038 / م۳: a row that reports nothing (only the mission pick, or a tick taken back) is
    // unlogged, not a zero-tick miss.
    if (homeTickCount(log) > 0 || isFactlessLog(log) || !log.date || !isMatured(log.date)) continue;
    misses.push({ userId: log.userId, date: log.date });
  }
  for (const c of checkinsInWindow) {
    if (c.state !== 'missed' || !c.date || !isMatured(c.date)) continue;
    misses.push({ userId: c.userId, date: c.date });
  }

  const tickDatesByUser = new Map<string, Set<string>>();
  const addTickDate = (userId: string, date: string) => {
    const set = tickDatesByUser.get(userId);
    if (set) set.add(date);
    else tickDatesByUser.set(userId, new Set([date]));
  };
  for (const log of snapshot.logs) if (log.date && homeTickCount(log) > 0) addTickDate(log.userId, log.date);
  for (const c of snapshot.checkins) if (c.date && c.state === 'done') addTickDate(c.userId, c.date);

  let returned = 0;
  for (const miss of misses) {
    const dates = tickDatesByUser.get(miss.userId);
    if (dates && (dates.has(addDaysToDate(miss.date, 1)) || dates.has(addDaysToDate(miss.date, 2)))) {
      returned += 1;
    }
  }

  // --- review_decided_vs_shown ---
  let shownWeekly = 0;
  let shownGoalEnd = 0;
  for (const e of eventsInWindow) {
    if (e.name !== 'review_shown') continue;
    const scope = String(e.props?.scope || '');
    if (scope === 'weekly') shownWeekly += 1;
    else if (scope === 'goal_end') shownGoalEnd += 1;
  }
  let decidedWeekly = 0;
  let decidedGoalEnd = 0;
  for (const r of reviewsInWindow) {
    if (r.scope === 'weekly') decidedWeekly += 1;
    else if (r.scope === 'goal_end') decidedGoalEnd += 1;
  }

  // --- goals_per_active_user ---
  const goalsByUser = new Map<string, number>();
  for (const g of goalsInWindow) {
    goalsByUser.set(g.userId, (goalsByUser.get(g.userId) || 0) + 1);
  }
  const goalsPerUser = [...goalsByUser.values()];

  // --- habits_per_goal median ---
  const habitCounts: number[] = [];
  for (const g of goalsInWindow) {
    habitCounts.push(habitsCountByGoal.get(g.id) || 0);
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
  let withParent = 0;
  for (const g of goalsInWindow) {
    if (g.parentId) withParent += 1;
  }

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
  let goalTicks = 0;
  for (const c of checkinsInWindow) {
    if (c.state === 'done') goalTicks += 1;
  }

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
  const backfilled = { home: 0, goal: 0, n: 0 };
  const offlineLive = { home: 0, goal: 0, n: 0 };
  for (const log of logsInWindow) {
    const ticks = homeTickCount(log);
    if (ticks <= 0) continue;
    const kind = hourBucketKind(log);
    if (kind !== 'live') {
      const into = kind === 'offline' ? offlineLive : backfilled;
      into.home += ticks;
      into.n += ticks;
      continue;
    }
    const hour = hourInTimezone(log.createdAt || log.updatedAt);
    if (hour === null) continue;
    hourBuckets[hour].home += ticks;
    hourBuckets[hour].n += ticks;
  }
  for (const c of checkinsInWindow) {
    if (c.state !== 'done') continue;
    const kind = hourBucketKind(c);
    if (kind !== 'live') {
      const into = kind === 'offline' ? offlineLive : backfilled;
      into.goal += 1;
      into.n += 1;
      continue;
    }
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
    backfilled_ticks_excluded: backfilled,
    offline_live_ticks_excluded: offlineLive,
  };
}

function createdAtGte(cutoffMs: number | null): { gte: Date } | undefined {
  if (cutoffMs === null) return undefined;
  return { gte: new Date(cutoffMs) };
}

async function loadSnapshotPrisma(cutoffMs: number | null = null): Promise<Snapshot | null> {
  if (!isPrismaAvailable || !prisma) return null;
  try {
    const gte = createdAtGte(cutoffMs);
    const [users, logs, goals, habits, checkins, reviews, events, links] = await Promise.all([
      prisma.user.findMany({
        where: gte ? { createdAt: gte } : undefined,
        select: { id: true, createdAt: true },
      }),
      prisma.dailyLog.findMany({
        where: gte ? { createdAt: gte } : undefined,
        select: {
          id: true,
          userId: true,
          date: true,
          wakeUp: true,
          workout: true,
          study: true,
          journal: true,
          focusGoalHabitId: true,
          notes: true,
          failureReason: true,
          failureTime: true,
          countermeasure: true,
          autopsyNotes: true,
          aiFeedback: true,
          loggedOnDay: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.goal.findMany({
        where: gte ? { createdAt: gte } : undefined,
        select: {
          id: true,
          userId: true,
          parentId: true,
          dimension: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.goalHabit.findMany({
        where: undefined,
        select: {
          id: true,
          userId: true,
          goalId: true,
          bankItemId: true,
          dimension: true,
          archivedAt: true,
          createdAt: true,
        },
      }),
      prisma.goalCheckin.findMany({
        where: gte ? { createdAt: gte } : undefined,
        select: {
          id: true,
          userId: true,
          goalHabitId: true,
          date: true,
          state: true,
          loggedOnDay: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.review.findMany({
        where: gte ? { createdAt: gte } : undefined,
        select: { id: true, userId: true, scope: true, decision: true, createdAt: true },
      }),
      prisma.productEvent.findMany({
        where: gte
          ? { OR: [{ serverTs: gte }, { clientTs: gte }] }
          : undefined,
        select: {
          id: true,
          userId: true,
          name: true,
          props: true,
          clientTs: true,
          serverTs: true,
        },
      }),
      prisma.goalHabitLink.findMany({
        select: { goalId: true, goalHabitId: true, unlinkedAt: true },
      }),
    ]);

    const toIso = (d: Date | string) =>
      d instanceof Date ? d.toISOString() : String(d);

    return {
      users: users.map((u) => ({ id: u.id, createdAt: toIso(u.createdAt) })),
      logs: logs.map((l) => ({
        id: l.id,
        userId: l.userId,
        date: l.date,
        wakeUp: l.wakeUp,
        workout: l.workout,
        study: l.study,
        journal: l.journal,
        focusGoalHabitId: l.focusGoalHabitId,
        notes: l.notes,
        failureReason: l.failureReason,
        failureTime: l.failureTime,
        countermeasure: l.countermeasure,
        autopsyNotes: l.autopsyNotes,
        aiFeedback: l.aiFeedback,
        createdAt: toIso(l.createdAt),
        updatedAt: toIso(l.updatedAt),
      })),
      goals: goals.map((g) => ({
        id: g.id,
        userId: g.userId,
        parentId: g.parentId,
        dimension: g.dimension,
        status: g.status,
        createdAt: toIso(g.createdAt),
      })),
      habits: habits.map((h) => ({
        id: h.id,
        userId: h.userId,
        bankItemId: h.bankItemId,
        dimension: h.dimension,
        archivedAt: h.archivedAt ? toIso(h.archivedAt) : null,
        createdAt: toIso(h.createdAt),
      })),
      checkins: checkins.map((c) => ({
        id: c.id,
        userId: c.userId,
        goalHabitId: c.goalHabitId,
        date: c.date,
        state: c.state,
        createdAt: toIso(c.createdAt),
        updatedAt: toIso(c.updatedAt),
      })),
      reviews: reviews.map((r) => ({
        id: r.id,
        userId: r.userId,
        scope: r.scope,
        decision: r.decision,
        createdAt: toIso(r.createdAt),
      })),
      links: links.map((l) => ({
        goalId: l.goalId,
        goalHabitId: l.goalHabitId,
        unlinkedAt: l.unlinkedAt ? toIso(l.unlinkedAt) : null,
      })),
      events: events.map((e) => ({
        id: e.id,
        userId: e.userId,
        name: e.name,
        props:
          e.props && typeof e.props === 'object' && !Array.isArray(e.props)
            ? (e.props as Record<string, boolean | number | string>)
            : {},
        clientTs: toIso(e.clientTs),
        serverTs: toIso(e.serverTs),
      })),
    };
  } catch (e) {
    // Fail-closed: an empty memory snapshot would show the admin zeros that look like real data.
    throw e;
  }
}

function loadSnapshotMemory(cutoffMs: number | null = null): Snapshot {
  const full: Snapshot = {
    users: (memoryStore.users || []).map((u) => ({ id: u.id, createdAt: u.createdAt })),
    logs: (memoryStore.dailyLogs || []).map((l) => ({
      id: l.id,
      userId: l.userId,
      date: l.date,
      wakeUp: Boolean(l.wakeUp),
      workout: Boolean(l.workout),
      study: Boolean(l.study),
      journal: Boolean(l.journal),
      focusGoalHabitId: l.focusGoalHabitId ?? null,
      notes: l.notes ?? null,
      failureReason: l.failureReason ?? null,
      failureTime: l.failureTime ?? null,
      countermeasure: l.countermeasure ?? null,
      autopsyNotes: l.autopsyNotes ?? null,
      aiFeedback: l.aiFeedback ?? null,
      loggedOnDay: l.loggedOnDay ?? null,
      createdAt: l.createdAt,
      updatedAt: l.updatedAt,
    })),
    goals: (memoryStore.goals || []).map((g) => ({
      id: g.id,
      userId: g.userId,
      parentId: g.parentId,
      dimension: g.dimension,
      status: g.status,
      createdAt: g.createdAt,
    })),
    habits: (memoryStore.goalHabits || []).map((h) => ({
      id: h.id,
      userId: h.userId,
      bankItemId: h.bankItemId,
      dimension: h.dimension,
      archivedAt: h.archivedAt ?? null,
      createdAt: h.createdAt,
    })),
    checkins: (memoryStore.goalCheckins || []).map((c) => ({
      id: c.id,
      userId: c.userId,
      goalHabitId: c.goalHabitId,
      date: c.date,
      state: c.state,
      loggedOnDay: c.loggedOnDay ?? null,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    })),
    reviews: (memoryStore.reviews || []).map((r) => ({
      id: r.id,
      userId: r.userId,
      scope: r.scope,
      decision: r.decision,
      createdAt: r.createdAt,
    })),
    links: (memoryStore.goalHabitLinks || []).map((l) => ({
      goalId: l.goalId,
      goalHabitId: l.goalHabitId,
      unlinkedAt: l.unlinkedAt ?? null,
    })),
    events: (memoryStore.productEvents || []).map((e) => ({
      id: e.id,
      userId: e.userId,
      name: e.name,
      props: e.props || {},
      clientTs: e.clientTs,
      serverTs: e.serverTs,
    })),
  };
  if (cutoffMs === null) return full;
  return {
    users: full.users.filter((u) => inWindow(u.createdAt, cutoffMs)),
    logs: full.logs.filter((l) => inWindow(l.createdAt, cutoffMs)),
    goals: full.goals.filter((g) => inWindow(g.createdAt, cutoffMs)),
    habits: full.habits,
    checkins: full.checkins.filter((c) => inWindow(c.createdAt, cutoffMs)),
    reviews: full.reviews.filter((r) => inWindow(r.createdAt, cutoffMs)),
    links: full.links,
    events: full.events.filter(
      (e) => inWindow(e.serverTs, cutoffMs) || inWindow(e.clientTs, cutoffMs)
    ),
  };
}

export type KpiLoadMeta = {
  backend: 'prisma' | 'memory';
  cutoffMs: number | null;
  rowsRead: number;
  loadMs: number;
};

/**
 * Load a window-bounded KPI snapshot (Prisma when available, else memory).
 * Exported for D3 measurements / tests.
 */
export async function loadDisciplineKpiSnapshot(
  range: DisciplineKpiRange = '30d',
  nowMs: number = Date.now()
): Promise<{ snapshot: KpiSnapshot; meta: KpiLoadMeta }> {
  const rangeDays = rangeToDays(range);
  const cutoffMs = rangeDays === null ? null : nowMs - rangeDays * MS_DAY;
  const started = Date.now();
  if (requiresDurableDatabase() && (!isPrismaAvailable || !prisma)) {
    const err: any = new Error(
      'Database persistence unavailable in a deployed environment (loadDisciplineKpiSnapshot). Authoritative PostgreSQL datasource required.'
    );
    err.code = 'SERVICE_UNAVAILABLE';
    err.statusCode = 503;
    throw err;
  }
  const fromPrisma = await loadSnapshotPrisma(cutoffMs);
  const snapshot = fromPrisma || loadSnapshotMemory(cutoffMs);
  return {
    snapshot,
    meta: {
      backend: fromPrisma ? 'prisma' : 'memory',
      cutoffMs,
      rowsRead: countSnapshotRows(snapshot),
      loadMs: Date.now() - started,
    },
  };
}

/**
 * Admin entry: load snapshot from Prisma when available, else memory store.
 * D3: data read is bounded to the selected window (`all` still loads everything).
 */
export async function adminGetDisciplineKpis(
  range: DisciplineKpiRange = '30d',
  nowMs: number = Date.now()
): Promise<DisciplineKpis> {
  const { snapshot } = await loadDisciplineKpiSnapshot(range, nowMs);
  return computeDisciplineKpis(snapshot, range, nowMs);
}
