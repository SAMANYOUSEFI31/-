/**
 * Gemini audit (2026-12-21), items 4–11: each claim was checked against the code first.
 * These pin the verdicts: what was already true stays true, what was fixed stays fixed.
 */
import { describe, it, beforeEach } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { memoryStore, createCycle, upsertDailyLog, setPrismaState } from '../../server/db/index.js';
import { deviceLoggedOnDay } from '../../server/utils/logDateWindow.js';
import { upsertGoalCheckinSchema } from '../../server/utils/validation.js';
import {
  computeDisciplineKpis,
  hourBucketKind,
  isLiveWrite,
  type KpiSnapshot,
} from '../../server/db/analyticsKpis.js';
import {
  computeCycleMetrics,
  resolveInheritedStreakForStart,
} from '../../shared/engine/bushidoCalculations.js';
import { logBelongsToCycle } from '../../shared/engine/cycleDayRange.js';
import { computeDailyProperties, isFactlessLog } from '../../shared/engine/bushidoCalculations.js';
import { NO_DAY_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { deriveUnloggedDays } from '../../src/features/autopsy/unloggedDayUtils.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { cycleEndDueLine } from '../../src/features/reviews/CycleEndDueCard.js';
import type { Cycle, DailyLog } from '../../shared/types.js';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

const baseCycle: Cycle = {
  id: 'c-a',
  title: 'فصل الف',
  startDate: '2026-11-01',
  endDate: '2026-11-03',
  lengthDays: 3,
  targetTheme: 'معنا',
  meaningSource: 'user',
  rules: [],
  isArchived: false,
} as unknown as Cycle;

const dayLog = (cycleId: string, date: string): DailyLog =>
  ({
    id: `log-${cycleId}-${date}`,
    cycleId,
    date,
    wakeUp: true,
    workout: true,
    study: true,
    journal: true,
  }) as unknown as DailyLog;

describe('Gemini item 4: breather days E+1..E+3 are loggable and move to the new season by date', () => {
  const a = baseCycle;
  const aLogs = ['2026-11-01', '2026-11-02', '2026-11-03'].map((d) => dayLog(a.id, d));
  // E+1, written after the end with the ended season's id (ADR-039 §7: logging stays open).
  const breather = dayLog(a.id, '2026-11-04');
  const b: Cycle = { ...a, id: 'c-b', title: 'فصل ب', startDate: '2026-11-04', endDate: '2026-12-03', lengthDays: 30 } as Cycle;

  it('the breather row belongs to the season whose range covers it, not the one whose id it has', () => {
    assert.equal(logBelongsToCycle(breather, a), false);
    assert.equal(logBelongsToCycle(breather, b), true);
  });

  it('a season started on E+1 inherits the streak and counts the breather day as its own', () => {
    const logs = [...aLogs, breather];
    const inherited = resolveInheritedStreakForStart([a], logs, b.startDate, '2026-11-04');
    assert.equal(inherited, 3);
    const metricsB = computeCycleMetrics({ ...b, inheritedStreak: inherited } as Cycle, logs, [a, b], '2026-11-05', NO_GOAL_FOCUS);
    assert.equal(metricsB.pureStreak, 1);
    assert.equal(metricsB.globalLiveStreak, 4);
    const metricsA = computeCycleMetrics(a, logs, [a, b], '2026-11-05', NO_GOAL_FOCUS);
    assert.equal(metricsA.pureStreak, 3, 'the ended season never counts a day after its end');
  });
});

describe('Gemini item 5 (claim was stale): the server already refuses a future goal check-in', () => {
  it('a date after today anywhere on Earth is rejected', () => {
    const far = '2999-01-01';
    assert.equal(upsertGoalCheckinSchema.safeParse({ goalHabitId: 'h', date: far, state: 'done' }).success, false);
  });
});

describe('Gemini item 6: an on-time offline tick is not a backfill', () => {
  it('deviceLoggedOnDay keeps a real device day and drops anything else', () => {
    const now = Date.parse('2026-12-10T12:00:00.000Z');
    assert.equal(deviceLoggedOnDay('2026-12-09', now), '2026-12-09');
    assert.equal(deviceLoggedOnDay('2026-12-25', now), null, 'a day that has not started anywhere');
    assert.equal(deviceLoggedOnDay('yesterday', now), null);
    assert.equal(deviceLoggedOnDay(undefined, now), null);
  });

  it('the goal check-in schema carries the device day through as loggedOnDay', () => {
    const today = new Date().toISOString().slice(0, 10);
    const parsed = upsertGoalCheckinSchema.safeParse({ goalHabitId: 'h', date: today, state: 'done', clientLogicalToday: today });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal((parsed.data as { loggedOnDay?: string | null }).loggedOnDay, today);
      assert.equal('clientLogicalToday' in parsed.data, false);
    }
  });

  it('isLiveWrite trusts the device day when known, else the server first-write day', () => {
    // Ticked at 23:00 Tehran on the 9th while offline, synced 10:00 on the 10th.
    const synced = '2026-12-10T06:30:00.000Z';
    assert.equal(isLiveWrite({ date: '2026-12-09', loggedOnDay: '2026-12-09', createdAt: synced }), true);
    assert.equal(hourBucketKind({ date: '2026-12-09', loggedOnDay: '2026-12-09', createdAt: synced }), 'offline');
    // A real backfill: written on the 10th for the 8th.
    assert.equal(hourBucketKind({ date: '2026-12-08', loggedOnDay: '2026-12-10', createdAt: synced }), 'backfilled');
    // Older rows without the field keep the createdAt rule.
    assert.equal(hourBucketKind({ date: '2026-12-09', createdAt: synced }), 'backfilled');
    assert.equal(hourBucketKind({ date: '2026-12-10', createdAt: synced }), 'live');
  });

  it('KPIs count offline on-time ticks apart from backfills and outside hour buckets', () => {
    const now = Date.parse('2026-12-12T12:00:00.000Z');
    const s: KpiSnapshot = { users: [], logs: [], goals: [], habits: [], links: [], checkins: [], reviews: [], events: [] };
    const row = (id: string, date: string, createdAt: string, loggedOnDay: string | null) => ({
      id, userId: 'u1', date, wakeUp: true, workout: false, study: false, journal: false,
      loggedOnDay, createdAt, updatedAt: createdAt,
    });
    s.logs.push(row('offline', '2026-12-09', '2026-12-10T06:30:00.000Z', '2026-12-09') as any);
    s.logs.push(row('back', '2026-12-01', '2026-12-10T06:30:00.000Z', '2026-12-10') as any);
    s.checkins.push({ id: 'g', userId: 'u1', goalHabitId: 'h', date: '2026-12-09', state: 'done', loggedOnDay: '2026-12-09', createdAt: '2026-12-10T06:30:00.000Z', updatedAt: '2026-12-10T06:30:00.000Z' } as any);
    const k = computeDisciplineKpis(s, '30d', now);
    assert.deepEqual(k.offline_live_ticks_excluded, { home: 1, goal: 1, n: 2 });
    assert.deepEqual(k.backfilled_ticks_excluded, { home: 1, goal: 0, n: 1 });
    assert.equal(k.ticks_by_hour_bucket[10].n, 0, 'the sync hour is not the tap hour');
  });

  describe('DailyLog keeps the device day of its first write only', () => {
    beforeEach(() => {
      setPrismaState(false, null);
      memoryStore.cycles = [];
      memoryStore.dailyLogs = [];
    });

    it('create stores it; a later update does not move it', async () => {
      const today = new Date().toISOString().slice(0, 10);
      const cycle = await createCycle('u-ld', { title: 'فصل', startDate: today, endDate: today } as any);
      const created = await upsertDailyLog('u-ld', { cycleId: cycle.id, date: today, wakeUp: true } as any, undefined, { loggedOnDay: today });
      assert.equal(created.loggedOnDay, today);
      const updated = await upsertDailyLog('u-ld', { cycleId: cycle.id, date: today, wakeUp: true, study: true } as any, created.revision, { loggedOnDay: '2000-01-01' });
      assert.equal(updated.loggedOnDay, today);
    });
  });

  it('the migration adds the nullable column to both tables', () => {
    const sql = read('prisma/migrations/20261223_logged_on_day/migration.sql');
    assert.match(sql, /ALTER TABLE "DailyLog" ADD COLUMN "loggedOnDay" TEXT;/);
    assert.match(sql, /ALTER TABLE "GoalCheckin" ADD COLUMN "loggedOnDay" TEXT;/);
  });
});

describe('Gemini item 8: today\'s pillar tiles have no header Undo; yesterday\'s card keeps one', () => {
  it('a second tap is the undo on today\'s tiles', () => {
    const view = readBattlefieldSource();
    assert.doesNotMatch(view, /battlefield-pillar-undo-btn/);
    assert.match(view, /yesterdayUndo\.show/);
  });
});

describe('Gemini item 9: a calm hint while several steps are due and none is the mission', () => {
  it('shows only when picking is possible and nothing is picked', () => {
    const block = read('src/features/goals/GoalsTodayBlock.tsx');
    assert.match(block, /const showPickHint = canPin && !missionHabitId;/);
    assert.match(block, /pick-hint/);
  });
});

describe('Gemini item 10: the season-end card says where today\'s log goes', () => {
  const c = { title: 'فصل الف', endDate: '2026-11-03' };
  it('after the last day: today is not this season\'s, and it counts in the next one', () => {
    const line = cycleEndDueLine(c, '2026-11-04');
    assert.match(line, /امروز دیگر جزو این فصل نیست/);
    assert.match(line, /فصل بعد/);
  });
  it('an early end makes today the last day: still this season\'s', () => {
    assert.doesNotMatch(cycleEndDueLine(c, '2026-11-03'), /جزو این فصل نیست/);
  });
});

describe('Gemini item 11 (already decided): «نبودم» and the X «بعداً» stay side by side', () => {
  it('owner decision 9 names the X «بعداً»; «نبودم» is the user\'s answer (two analytics outcomes)', () => {
    const card = read('src/features/autopsy/MissedDayReviewCard.tsx');
    assert.match(card, /title: 'بعداً'/);
    assert.match(card, /resolveUnlogged\('absent'\)/);
    assert.match(card, /resolveUnlogged\('later'\)/);
  });
});

describe('Follow-up: a pillar ticked and taken back leaves the day unlogged, not incomplete', () => {
  const c = { ...baseCycle, startDate: '2026-11-01', endDate: '2026-11-30', lengthDays: 30 } as Cycle;
  // The real row a tick-then-untick leaves behind (or the yesterday-card Undo writes).
  const emptied = { ...dayLog(c.id, '2026-11-05'), wakeUp: false, workout: false, study: false, journal: false } as DailyLog;

  it('a row with no pillar, note or autopsy is factless and reads «ثبت‌نشده» after the cutoff', () => {
    assert.equal(isFactlessLog(emptied), true);
    assert.equal(computeDailyProperties(emptied, '2026-11-08', NO_DAY_GOAL_FOCUS).statusType, 'unlogged');
  });

  it('a note or an autopsy is a report of the day: zero pillars then stays «ناقص»', () => {
    assert.equal(computeDailyProperties({ ...emptied, notes: 'خسته بودم' }, '2026-11-08', NO_DAY_GOAL_FOCUS).statusType, 'incomplete');
    assert.equal(isFactlessLog({ ...emptied, failureReason: 'خواب' }), false);
  });

  it('cycle metrics and the unlogged-day list agree', () => {
    const m = computeCycleMetrics(c, [emptied], [c], '2026-11-08', NO_GOAL_FOCUS);
    assert.equal(m.incompleteDaysCount, 0);
    assert.ok(m.unloggedDaysCount >= 1);
    assert.ok(deriveUnloggedDays(c, [emptied], '2026-11-08').some((l) => l.date === '2026-11-05'));
  });
});
