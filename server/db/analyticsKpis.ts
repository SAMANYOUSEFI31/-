/**
 * S5 discipline-loop KPIs for the existing Admin analytics tab.
 * Tables first, ProductEvent second. PostgreSQL aggregates in SQL (analyticsKpisSql.ts); the memory
 * store (dev/tests) uses collectKpiCounters below. Both end in assembleKpis.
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
  DBCycle,
  DBSubscription,
} from './base.js';
import { requiresDurableDatabase } from '../config/security.js';
import { addDaysToDate, DEFAULT_NIGHT_OWL_CUTOFF_HOUR } from '../../shared/utils/dateUtils.js';
import { isFactlessLog } from '../../shared/engine/bushidoCalculations.js';
import { passMonthsLeft } from '../../shared/offer/entitlement.js';
import { isReservedSampleCycleId } from '../../shared/engine/sampleData.js';
import { collectKpiCountersSql } from './analyticsKpisSql.js';
import { MONTH_TWO_FIRST_DAYS, PASS_FOLLOWUP_DAYS } from './sqlFragments.js';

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
    monthly: { shown: number; decided: number; rate: number | null };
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
  /** Of accounts whose free season ended 14 full days ago: share with a confirmed purchase by then. */
  pass_convert_14d: CountedValue & { unit: 'rate' };
  /**
   * Of purchased passes that ended 14 full days ago: share followed by another purchase by then
   * (an early renewal counts). A pause closed before a later purchase is not stored per pass, so
   * such a pass is judged by the end stored at purchase: the rate can only be understated.
   */
  pass_renew_14d: CountedValue & { unit: 'rate' };
  /**
   * Of the accounts pass_convert_14d judges (free month over for 14 full days): share whose season
   * went on past the free month with a month from a pass, bought or granted.
   */
  month_two_open: CountedValue & { unit: 'rate' };
  /** Of those that went on: share with a reported day in the first 7 days after the free month. */
  month_two_first_log: CountedValue & { unit: 'rate' };
}

/** What either backend counts; assembleKpis turns it into the published KPIs. */
export interface KpiCounters {
  firstTick: { n: number; median: number | null };
  firstSevenDays: { n: number; median: number | null };
  misses: { n: number; returned: number };
  reviews: Record<'weekly' | 'monthly' | 'goal_end', { shown: number; decided: number }>;
  goals: { n: number; owners: number; withParent: number; habitsMedian: number | null };
  habits: { bank: number; custom: number };
  unlogged: { edited: number; absent: number; later: number; other: number };
  dimensions: NamedCount[];
  ticks: { side: 'home' | 'goal'; kind: 'live' | 'offline' | 'backfilled'; hour: number; n: number }[];
  pass: {
    convertN: number;
    converted: number;
    renewN: number;
    renewed: number;
    monthTwo: number;
    monthTwoLogged: number;
  };
}

export interface KpiSnapshot {
  users: (Pick<DBUser, 'id' | 'createdAt'> &
    Partial<Pick<DBUser, 'passMonthsLeft' | 'passExpiresAt' | 'freeSeasonEndsOn'>>)[];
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
  subscriptions?: Pick<DBSubscription, 'id' | 'userId' | 'status' | 'expiresAt' | 'createdAt'>[];
  cycles?: Pick<DBCycle, 'id' | 'userId' | 'startDate' | 'endDate' | 'passMonths'>[];
  /** Every reported day, never cut to the window: month two began before an old cohort's window. */
  reportedDays?: { userId: string; date: string }[];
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

/** Days with something reported: a log that says anything, or a goal step marked done or missed. */
export function reportedDaysOf(rows: Pick<Snapshot, 'logs' | 'checkins'>): { userId: string; date: string }[] {
  return [
    ...rows.logs.filter((l) => !isFactlessLog(l)),
    ...rows.checkins.filter((c) => c.state === 'done' || c.state === 'missed'),
  ].map(({ userId, date }) => ({ userId, date }));
}

/** Offer KPIs (definitions: docs/current/analytics-kpi.md). */
function countPass(snapshot: Snapshot, cutoffMs: number | null, nowMs: number): KpiCounters['pass'] {
  const tehranDate = (iso: string) => localDateAndHour(iso)?.date ?? '';
  const today = tehranDate(new Date(nowMs).toISOString());
  const cutoffDay = cutoffMs === null ? null : tehranDate(new Date(cutoffMs).toISOString());
  const followupMs = PASS_FOLLOWUP_DAYS * MS_DAY;
  const out = { convertN: 0, converted: 0, renewN: 0, renewed: 0, monthTwo: 0, monthTwoLogged: 0 };

  const boughtBy = groupByUserId(
    (snapshot.subscriptions ?? [])
      .filter((s): s is typeof s & { userId: string } => s.status === 'SUCCESS' && Boolean(s.userId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
  );
  const cyclesBy = groupByUserId(
    (snapshot.cycles ?? []).filter((c) => !isReservedSampleCycleId(c.id) && (c.passMonths ?? 0) > 0)
  );
  const reportedBy = groupByUserId(snapshot.reportedDays ?? reportedDaysOf(snapshot));

  for (const user of snapshot.users) {
    const bought = boughtBy.get(user.id) ?? [];
    const freeEnd = user.freeSeasonEndsOn;
    if (freeEnd) {
      const due = addDaysToDate(freeEnd, PASS_FOLLOWUP_DAYS);
      if (due < today && (cutoffDay === null || due >= cutoffDay)) {
        out.convertN += 1;
        if (bought.some((s) => tehranDate(s.createdAt) <= due)) out.converted += 1;
        if ((cyclesBy.get(user.id) ?? []).some((c) => c.startDate <= freeEnd && c.endDate > freeEnd)) {
          out.monthTwo += 1;
          const weekEnd = addDaysToDate(freeEnd, MONTH_TWO_FIRST_DAYS);
          if ((reportedBy.get(user.id) ?? []).some((d) => d.date > freeEnd && d.date <= weekEnd)) out.monthTwoLogged += 1;
        }
      }
    }
    bought.forEach((sub, i) => {
      const next = bought[i + 1];
      // A pass with months left has not ended; the latest purchase ends with the last opened month.
      if (!next && passMonthsLeft(user) > 0) return;
      const planned = parseIso(sub.expiresAt);
      const end = next ? planned : Math.max(planned ?? 0, parseIso(user.passExpiresAt) ?? 0) || null;
      if (end === null) return;
      const due = end + followupMs;
      if (due >= nowMs || (cutoffMs !== null && due < cutoffMs)) return;
      out.renewN += 1;
      if (next && (parseIso(next.createdAt) ?? Infinity) <= due) out.renewed += 1;
    });
  }
  return out;
}

/** KPIs from an in-memory snapshot (memory store, and the reference side of the parity test). */
export function computeDisciplineKpis(
  snapshot: Snapshot,
  range: DisciplineKpiRange = '30d',
  nowMs: number = Date.now()
): DisciplineKpis {
  return assembleKpis(collectKpiCounters(snapshot, range, nowMs), range, nowMs);
}

function collectKpiCounters(snapshot: Snapshot, range: DisciplineKpiRange, nowMs: number): KpiCounters {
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
  let shownMonthly = 0;
  let shownGoalEnd = 0;
  for (const e of eventsInWindow) {
    if (e.name !== 'review_shown') continue;
    const scope = String(e.props?.scope || '');
    if (scope === 'weekly') shownWeekly += 1;
    else if (scope === 'monthly') shownMonthly += 1;
    else if (scope === 'goal_end') shownGoalEnd += 1;
  }
  let decidedWeekly = 0;
  let decidedMonthly = 0;
  let decidedGoalEnd = 0;
  for (const r of reviewsInWindow) {
    if (r.scope === 'weekly') decidedWeekly += 1;
    else if (r.scope === 'monthly') decidedMonthly += 1;
    else if (r.scope === 'goal_end') decidedGoalEnd += 1;
  }

  // --- bank_vs_custom_ratio ---
  let bank = 0;
  let custom = 0;
  for (const h of habitsInWindow) {
    if (h.bankItemId) bank += 1;
    else custom += 1;
  }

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

  // --- dimension_distribution (goals + habits with dimension) ---
  const dimMap = new Map<string, number>();
  for (const row of [...goalsInWindow, ...habitsInWindow]) {
    const d = (row.dimension || '').trim();
    if (d) dimMap.set(d, (dimMap.get(d) || 0) + 1);
  }

  // --- ticks by side, kind and hour of the first write ---
  const ticks: KpiCounters['ticks'] = [];
  const addTicks = (side: 'home' | 'goal', row: WrittenRow, n: number) => {
    const hour = hourInTimezone(row.createdAt || row.updatedAt || '');
    if (hour !== null) ticks.push({ side, kind: hourBucketKind(row), hour, n });
  };
  for (const log of logsInWindow) {
    const n = homeTickCount(log);
    if (n > 0) addTicks('home', log, n);
  }
  for (const c of checkinsInWindow) if (c.state === 'done') addTicks('goal', c, 1);

  return {
    firstTick: { n: hoursToFirst.length, median: median(hoursToFirst) },
    firstSevenDays: { n: first7Counts.length, median: median(first7Counts) },
    misses: { n: misses.length, returned },
    reviews: {
      weekly: { shown: shownWeekly, decided: decidedWeekly },
      monthly: { shown: shownMonthly, decided: decidedMonthly },
      goal_end: { shown: shownGoalEnd, decided: decidedGoalEnd },
    },
    goals: {
      n: goalsInWindow.length,
      owners: new Set(goalsInWindow.map((g) => g.userId)).size,
      withParent,
      habitsMedian: median(goalsInWindow.map((g) => habitsCountByGoal.get(g.id) || 0)),
    },
    habits: { bank, custom },
    unlogged: { edited, absent, later, other },
    dimensions: [...dimMap.entries()].map(([key, count]) => ({ key, count })),
    ticks,
    pass: countPass(snapshot, cutoffMs, nowMs),
  };
}

function assembleKpis(c: KpiCounters, range: DisciplineKpiRange, nowMs: number): DisciplineKpis {
  const rate = (part: number, n: number) => ({
    n,
    value: n > 0 ? roundNullable(part / n, 4) : null,
    unit: 'rate' as const,
  });
  const review = ({ shown, decided }: { shown: number; decided: number }) => ({
    shown,
    decided,
    rate: rate(decided, shown).value,
  });
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, home: 0, goal: 0, n: 0 }));
  const backfilled = { home: 0, goal: 0, n: 0 };
  const offlineLive = { home: 0, goal: 0, n: 0 };
  const total = { home: 0, goal: 0, n: 0 };
  for (const t of c.ticks) {
    const into = t.kind === 'live' ? hours[t.hour] : t.kind === 'offline' ? offlineLive : backfilled;
    for (const bucket of [into, total]) {
      bucket[t.side] += t.n;
      bucket.n += t.n;
    }
  }
  const habitN = c.habits.bank + c.habits.custom;
  const u = c.unlogged;

  return {
    range,
    rangeDays: rangeToDays(range),
    timezone: KPI_TIMEZONE,
    computedAt: new Date(nowMs).toISOString(),
    time_to_first_tick: { n: c.firstTick.n, value: roundNullable(c.firstTick.median), unit: 'hours_median' },
    ticks_in_first_7_days: { n: c.firstSevenDays.n, value: roundNullable(c.firstSevenDays.median, 1), unit: 'median' },
    return_48h_after_miss: rate(c.misses.returned, c.misses.n),
    review_decided_vs_shown: {
      weekly: review(c.reviews.weekly),
      monthly: review(c.reviews.monthly),
      goal_end: review(c.reviews.goal_end),
    },
    goals_per_active_user: {
      n: c.goals.owners,
      value: c.goals.owners > 0 ? roundNullable(c.goals.n / c.goals.owners, 2) : null,
      unit: 'mean',
    },
    habits_per_goal: { n: c.goals.n, value: roundNullable(c.goals.habitsMedian, 1), unit: 'median' },
    bank_vs_custom_ratio: { ...c.habits, bankShare: rate(c.habits.bank, habitN).value, n: habitN },
    goal_with_parent_rate: rate(c.goals.withParent, c.goals.n),
    unlogged_resolution_mix: { ...u, n: u.edited + u.absent + u.later + u.other },
    goal_habit_vs_home_habit_tick_counts: { homeTicks: total.home, goalTicks: total.goal, n: total.n },
    dimension_distribution: [...c.dimensions].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)),
    ticks_by_hour_bucket: hours,
    backfilled_ticks_excluded: backfilled,
    offline_live_ticks_excluded: offlineLive,
    pass_convert_14d: rate(c.pass.converted, c.pass.convertN),
    pass_renew_14d: rate(c.pass.renewed, c.pass.renewN),
    month_two_open: rate(c.pass.monthTwo, c.pass.convertN),
    month_two_first_log: rate(c.pass.monthTwoLogged, c.pass.monthTwo),
  };
}

function loadSnapshotMemory(cutoffMs: number | null = null): Snapshot {
  const full: Snapshot = {
    users: (memoryStore.users || []).map((u) => ({
      id: u.id,
      createdAt: u.createdAt,
      passExpiresAt: u.passExpiresAt,
      passMonthsLeft: u.passMonthsLeft,
      freeSeasonEndsOn: u.freeSeasonEndsOn,
    })),
    subscriptions: memoryStore.subscriptions || [],
    cycles: memoryStore.cycles || [],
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
  full.reportedDays = reportedDaysOf(full);
  if (cutoffMs === null) return full;
  return {
    // Accounts, purchases and seasons stay whole: the offer KPIs judge old accounts too.
    ...full,
    logs: full.logs.filter((l) => inWindow(l.createdAt, cutoffMs)),
    goals: full.goals.filter((g) => inWindow(g.createdAt, cutoffMs)),
    checkins: full.checkins.filter((c) => inWindow(c.createdAt, cutoffMs)),
    reviews: full.reviews.filter((r) => inWindow(r.createdAt, cutoffMs)),
    events: full.events.filter(
      (e) => inWindow(e.serverTs, cutoffMs) || inWindow(e.clientTs, cutoffMs)
    ),
  };
}

export type KpiLoadMeta = {
  cutoffMs: number | null;
  rowsRead: number;
  loadMs: number;
};

function assertKpiBackend(): void {
  if (!requiresDurableDatabase() || (isPrismaAvailable && prisma)) return;
  const err: any = new Error(
    'Database persistence unavailable in a deployed environment (discipline KPIs). Authoritative PostgreSQL datasource required.'
  );
  err.code = 'SERVICE_UNAVAILABLE';
  err.statusCode = 503;
  throw err;
}

/** Window-bounded snapshot of the memory store (dev/tests). PostgreSQL never loads rows here. */
export async function loadDisciplineKpiSnapshot(
  range: DisciplineKpiRange = '30d',
  nowMs: number = Date.now()
): Promise<{ snapshot: KpiSnapshot; meta: KpiLoadMeta }> {
  assertKpiBackend();
  const rangeDays = rangeToDays(range);
  const cutoffMs = rangeDays === null ? null : nowMs - rangeDays * MS_DAY;
  const started = Date.now();
  const snapshot = loadSnapshotMemory(cutoffMs);
  return {
    snapshot,
    meta: { cutoffMs, rowsRead: countSnapshotRows(snapshot), loadMs: Date.now() - started },
  };
}

/** Admin entry: SQL aggregates on PostgreSQL (errors propagate, never zeros), else the memory store. */
export async function adminGetDisciplineKpis(
  range: DisciplineKpiRange = '30d',
  nowMs: number = Date.now()
): Promise<DisciplineKpis> {
  assertKpiBackend();
  if (isPrismaAvailable && prisma) {
    const rangeDays = rangeToDays(range);
    const cutoffIso = rangeDays === null ? null : new Date(nowMs - rangeDays * MS_DAY).toISOString();
    const nowIso = new Date(nowMs).toISOString();
    const todayTehran = localDateAndHour(nowIso)!.date;
    const counters = await collectKpiCountersSql(prisma, {
      cutoffIso,
      nowIso,
      todayTehran,
      maturedBefore: addDaysToDate(todayTehran, -2),
      cutoffDay: cutoffIso === null ? null : localDateAndHour(cutoffIso)!.date,
    });
    return assembleKpis(counters, range, nowMs);
  }
  const { snapshot } = await loadDisciplineKpiSnapshot(range, nowMs);
  return computeDisciplineKpis(snapshot, range, nowMs);
}
