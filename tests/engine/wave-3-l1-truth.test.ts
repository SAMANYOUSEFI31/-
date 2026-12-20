import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCycleMetrics,
  computeDailyProperties,
} from '../../shared/engine/bushidoCalculations.js';
import { NO_DAY_GOAL_FOCUS, NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { createVirtualIncompletePlaceholder } from '../../shared/engine/incompleteAutopsy.js';
import {
  absenceBandFromGapDays,
  daysSinceLastHomeLog,
  returnNoticeFa,
} from '../../shared/engine/returnAbsence.js';
import { DEFAULT_CYCLE_LENGTH_DAYS } from '../../shared/config/cycleConfig.js';
import type { Cycle, DailyLog } from '../../shared/types.js';

const cycle: Cycle = {
  id: 'c-wave3',
  title: 'چرخه',
  startDate: '2026-09-01',
  endDate: '2026-11-29',
  lengthDays: 90,
  targetTheme: 'معنا',
  meaningSource: 'user',
  isArchived: false,
  reportRead: false,
};

const real = (over: Partial<DailyLog> & Pick<DailyLog, 'date'>): DailyLog => ({
  id: `log-${over.date}`,
  cycleId: cycle.id,
  wakeUp: false,
  workout: false,
  study: false,
  journal: false,
  ...over,
});

describe('Wave 3 L1 day truth', () => {
  it('keeps completed, missed, and unlogged separate', () => {
    const completed = computeDailyProperties(
      real({
        date: '2026-09-01',
        wakeUp: true,
        workout: true,
        study: true,
        journal: true,
      }),
      '2026-09-03',
      NO_DAY_GOAL_FOCUS
    );
    assert.equal(completed.l1Truth, 'completed');
    assert.equal(completed.isStandard, true);

    const missed = computeDailyProperties(real({ date: '2026-09-01', wakeUp: true }), '2026-09-03', NO_DAY_GOAL_FOCUS);
    assert.equal(missed.l1Truth, 'missed');
    assert.equal(missed.isStandard, false);
    assert.equal(missed.statusType, 'incomplete');

    const unlogged = computeDailyProperties(
      createVirtualIncompletePlaceholder(cycle.id, '2026-09-01'),
      '2026-09-03',
      NO_DAY_GOAL_FOCUS
    );
    assert.equal(unlogged.l1Truth, 'unlogged');
    assert.equal(unlogged.statusType, 'unlogged');
    assert.equal(unlogged.isStandard, false);
    assert.equal(unlogged.needsAutopsy, false);
  });

  it('does not treat today in progress as missed or unlogged', () => {
    const today = computeDailyProperties(
      createVirtualIncompletePlaceholder(cycle.id, '2026-09-03'),
      '2026-09-03',
      NO_DAY_GOAL_FOCUS
    );
    assert.equal(today.l1Truth, 'open');
    assert.notEqual(today.statusType, 'unlogged');
  });

  it('does not forge a standard day from a partial first tick', () => {
    const partial = computeDailyProperties(real({ date: '2026-09-03', wakeUp: true }), '2026-09-03', NO_DAY_GOAL_FOCUS);
    assert.equal(partial.isStandard, false);
    assert.equal(partial.l1Truth, 'open');
  });
});

describe('Wave 3 cycle adherence', () => {
  it('uses eligible days as the denominator and does not count unlogged as missed', () => {
    const logs = [
      real({
        date: '2026-09-01',
        wakeUp: true,
        workout: true,
        study: true,
        journal: true,
      }),
    ];
    const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-09-04', NO_GOAL_FOCUS);
    assert.equal(metrics.standardDaysCount, 1);
    assert.equal(metrics.unloggedDaysCount, 2);
    assert.equal(metrics.incompleteDaysCount, 0);
    assert.equal(metrics.eligibleDaysCount, 3);
    assert.equal(metrics.cycleAdherenceRate, 1 / 3);
  });

  it('does not zero standard-day count after a later miss', () => {
    const logs = [
      real({
        date: '2026-09-01',
        wakeUp: true,
        workout: true,
        study: true,
        journal: true,
      }),
      real({ date: '2026-09-02', wakeUp: true }),
    ];
    const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-09-03', NO_GOAL_FOCUS);
    assert.equal(metrics.standardDaysCount, 1);
    assert.equal(metrics.pureStreak, 0);
  });

  it('keeps default cycle length at 90', () => {
    assert.equal(DEFAULT_CYCLE_LENGTH_DAYS, 90);
  });
});

describe('Wave 3 calm return', () => {
  it('maps 3/7/30 gaps without deleting history', () => {
    assert.equal(absenceBandFromGapDays(2), 'none');
    assert.equal(absenceBandFromGapDays(3), 'short');
    assert.equal(absenceBandFromGapDays(7), 'week');
    assert.equal(absenceBandFromGapDays(30), 'month');
    assert.match(returnNoticeFa('short', false) || '', /تاریخچه پاک نشده/);
    assert.match(returnNoticeFa('month', true) || '', /آرشیو می‌ماند/);
    assert.match(returnNoticeFa('month', true) || '', /مرور پایان چرخه/);
  });

  it('counts days since the last real log', () => {
    const gap = daysSinceLastHomeLog(
      cycle,
      [real({ date: '2026-09-01', wakeUp: true })],
      '2026-09-10'
    );
    assert.equal(gap, 9);
  });
});
