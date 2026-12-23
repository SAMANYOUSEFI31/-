import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeCycleMetrics } from '../../shared/engine/bushidoCalculations.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import {
  cycleEndDateFromStart,
  resolveCycleLengthDays,
} from '../../shared/config/cycleConfig.js';
import {
  findDueWeeklyWindow,
  seasonStations,
  weeklyReviewDue,
} from '../../shared/engine/reviewEngine.js';
import { deriveIncompleteUnresolvedLogs } from '../../shared/engine/incompleteAutopsy.js';
import { deriveUnloggedDays } from '../../src/features/autopsy/unloggedDayUtils.js';
import type { Cycle, DailyLog, Review } from '../../shared/types.js';

describe('S2 cycle lengthDays (30 / 90)', () => {
  it('resolves lengthDays and endDate span for 30 and 90', () => {
    assert.equal(resolveCycleLengthDays({ lengthDays: 30 }), 30);
    assert.equal(resolveCycleLengthDays({ lengthDays: 90 }), 90);
    assert.equal(resolveCycleLengthDays({}), 90);
    assert.equal(cycleEndDateFromStart('2026-01-01', 30), '2026-01-30');
    assert.equal(cycleEndDateFromStart('2026-01-01', 90), '2026-03-31');
  });

  it('caps elapsed/remaining by lengthDays for a 30-day cycle', () => {
    const cycle: Cycle = {
      id: 'c30',
      title: 'سی‌روزه',
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      lengthDays: 30,
      targetTheme: 'تمرکز کوتاه',
      meaningSource: 'user',
      isArchived: false,
      reportRead: false,
    };
    const metrics = computeCycleMetrics(cycle, [], [cycle], '2026-09-10', NO_GOAL_FOCUS);
    assert.equal(metrics.elapsedDays, 10);
    assert.equal(metrics.remainingDays, 20);
  });

  it('caps elapsed/remaining by lengthDays for a 90-day cycle', () => {
    const cycle: Cycle = {
      id: 'c90',
      title: 'نودروزه',
      startDate: '2026-09-01',
      endDate: '2026-11-29',
      lengthDays: 90,
      targetTheme: 'تمرکز بلند',
      meaningSource: 'user',
      isArchived: false,
      reportRead: false,
    };
    const metrics = computeCycleMetrics(cycle, [], [cycle], '2026-09-10', NO_GOAL_FOCUS);
    assert.equal(metrics.elapsedDays, 10);
    assert.equal(metrics.remainingDays, 80);
  });
});

describe('S2 unlogged ≠ incomplete', () => {
  const cycle: Cycle = {
    id: 'c-unlog',
    title: 'فصل',
    startDate: '2026-09-01',
    endDate: '2026-11-29',
    lengthDays: 90,
    targetTheme: 'معنا',
    meaningSource: 'user',
    isArchived: false,
    reportRead: false,
  };

  it('counts missing past days as unlogged, not unresolved debt', () => {
    const metrics = computeCycleMetrics(cycle, [], [cycle], '2026-09-03', NO_GOAL_FOCUS);
    assert.equal(metrics.unloggedDaysCount, 2);
    assert.equal(metrics.incompleteUnresolvedCount, 0);
    assert.equal(metrics.inactiveDaysCount, 2);
  });

  it('maps real incomplete rows to incomplete (not debt) after S2b', () => {
    const logs: DailyLog[] = [
      {
        id: 'real-incomplete',
        cycleId: cycle.id,
        date: '2026-09-01',
        wakeUp: true,
        workout: false,
        study: false,
        journal: false,
      },
    ];
    const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-09-02', NO_GOAL_FOCUS);
    assert.equal(metrics.incompleteDaysCount, 1);
    // Field retained for API compat — means incomplete-without-review, not a product-debt gate.
    assert.equal(metrics.incompleteUnresolvedCount, 1);
    assert.equal(metrics.unloggedDaysCount, 0);
    assert.equal(metrics.isCourtReady, false);

    const incomplete = deriveIncompleteUnresolvedLogs(cycle, logs, '2026-09-02');
    assert.equal(incomplete.length, 1);
    assert.equal(incomplete[0].id, 'real-incomplete');

    const unlogged = deriveUnloggedDays(cycle, logs, '2026-09-03');
    assert.deepEqual(
      unlogged.map((d) => d.date),
      ['2026-09-02']
    );
  });

  it('S2b: isCourtReady when remainingDays===0 with many unlogged and no min-log gate (30 and 90)', () => {
    const c30: Cycle = {
      ...cycle,
      id: 'c30-end',
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      lengthDays: 30,
    };
    const m30 = computeCycleMetrics(c30, [], [c30], '2026-10-01', NO_GOAL_FOCUS);
    assert.equal(m30.remainingDays, 0);
    assert.equal(m30.isCourtReady, true);
    assert.ok(m30.unloggedDaysCount >= 1);

    const c90: Cycle = {
      ...cycle,
      id: 'c90-end',
      startDate: '2026-09-01',
      endDate: '2026-11-29',
      lengthDays: 90,
    };
    const sparseLogs: DailyLog[] = [
      {
        id: 'one-incomplete',
        cycleId: c90.id,
        date: '2026-09-01',
        wakeUp: true,
        workout: false,
        study: false,
        journal: false,
      },
    ];
    const m90 = computeCycleMetrics(c90, sparseLogs, [c90], '2026-11-30', NO_GOAL_FOCUS);
    assert.equal(m90.remainingDays, 0);
    assert.equal(m90.isCourtReady, true);
    assert.equal(m90.incompleteDaysCount, 1);
    assert.ok(m90.unloggedDaysCount > 80);
  });

  it('pending offline dates are excluded from unlogged derivation', () => {
    const unlogged = deriveUnloggedDays(cycle, [], '2026-09-03', new Set(['2026-09-01']));
    assert.deepEqual(
      unlogged.map((d) => d.date),
      ['2026-09-02']
    );
  });
});

describe('S2 weekly review rolling windows', () => {
  const cycle: Cycle = {
    id: 'c-week',
    title: 'فصل',
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    lengthDays: 30,
    targetTheme: 'معنا',
    meaningSource: 'user',
    isArchived: false,
    reportRead: false,
  };

  it('builds rolling 7-day windows from cycle start (not Persian week)', () => {
    const windows = seasonStations(cycle);
    assert.equal(windows[0].periodStart, '2026-09-01');
    assert.equal(windows[0].periodEnd, '2026-09-07');
    assert.equal(windows[1].periodStart, '2026-09-08');
    assert.equal(windows[1].periodEnd, '2026-09-14');
  });

  it('marks first window due after periodEnd and not yet reviewed', () => {
    assert.equal(weeklyReviewDue(cycle, [], '2026-09-08'), true);
    assert.equal(weeklyReviewDue(cycle, [], '2026-09-07'), false);

    const reviews: Review[] = [
      {
        id: 'r1',
        scope: 'weekly',
        cycleId: cycle.id,
        periodStart: '2026-09-01',
        periodEnd: '2026-09-07',
        decision: 'continue',
      },
    ];
    assert.equal(weeklyReviewDue(cycle, reviews, '2026-09-08'), false);
    const next = findDueWeeklyWindow(cycle, reviews, '2026-09-15');
    assert.ok(next);
    assert.equal(next!.periodStart, '2026-09-08');
  });

  it('never queues a backlog: after weeks away only the latest finished week is due', () => {
    const due = findDueWeeklyWindow(cycle, [], '2026-09-30');
    assert.ok(due);
    // ADR-046 §2: the third week is a month's last; its other days belong to the month review.
    assert.equal(due!.periodStart, '2026-09-15');
    assert.equal(due!.periodEnd, '2026-09-21');
    const reviewed: Review[] = [
      { id: 'r9', scope: 'weekly', cycleId: cycle.id, periodStart: '2026-09-15', periodEnd: '2026-09-21', decision: 'continue' },
    ];
    assert.equal(findDueWeeklyWindow(cycle, reviewed, '2026-09-30'), null, 'older unreviewed weeks do not resurface');
  });
});
