import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  adoptionTargetOnCycleDelete,
  compareCycleLogs,
  isDateInCycleRange,
  logBelongsToCycle,
} from '../../shared/engine/cycleDayRange.js';
import { computeCycleMetrics } from '../../shared/engine/bushidoCalculations.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { resolveDueLayer } from '../../src/features/battlefield/dueQueue.js';
import type { Cycle, DailyLog } from '../../shared/types.js';

/**
 * ADR-039 §between seasons (five-wave ت۷, PRD 2.3): the season-end review never locks today.
 * A day written after a cycle's end counts for the cycle whose dates cover it, never for the
 * ended one, and a deleted cycle hands such rows to the covering cycle instead of erasing them.
 */

function cycle(id: string, startDate: string, endDate: string, over: Partial<Cycle> = {}): Cycle {
  return { id, title: id, startDate, endDate, lengthDays: 30, targetTheme: 'معنای آزمون', ...over } as Cycle;
}

function log(cycleId: string, date: string, over: Partial<DailyLog> = {}): DailyLog {
  return {
    id: `${cycleId}-${date}`,
    cycleId,
    date,
    wakeUp: true,
    workout: true,
    study: true,
    journal: true,
    ...over,
  } as DailyLog;
}

const first = cycle('c1', '2027-01-01', '2027-01-30');
const second = cycle('c2', '2027-02-02', '2027-03-03');

describe('between seasons: membership is by date', () => {
  it('a cycle covers its own dates only', () => {
    assert.equal(isDateInCycleRange(first, '2027-01-01'), true);
    assert.equal(isDateInCycleRange(first, '2027-01-30'), true);
    assert.equal(isDateInCycleRange(first, '2027-01-31'), false);
    assert.equal(isDateInCycleRange(first, '2026-12-31'), false);
  });

  it('a day written under the ended cycle counts for the next cycle that covers it', () => {
    const afterEnd = log('c1', '2027-02-02');
    assert.equal(logBelongsToCycle(afterEnd, first), false, 'never for the ended cycle');
    assert.equal(logBelongsToCycle(afterEnd, second), true, 'for the covering cycle');
  });

  it('a gap day that no cycle covers counts nowhere', () => {
    const gap = log('c1', '2027-02-01');
    assert.equal(logBelongsToCycle(gap, first), false);
    assert.equal(logBelongsToCycle(gap, second), false);
  });

  it('sample rows never cross into a real cycle, and real rows never into the sample', () => {
    const sample = cycle('cycle-1', '2027-01-01', '2027-01-30');
    assert.equal(logBelongsToCycle(log('cycle-1', '2027-02-02'), second), false);
    assert.equal(logBelongsToCycle(log('c2', '2027-01-05'), sample), false);
  });

  it('on a shared date the cycle’s own row comes first', () => {
    const rows = [log('c1', '2027-02-02'), log('c2', '2027-02-02', { wakeUp: false })];
    const sorted = [...rows].sort(compareCycleLogs('c2'));
    assert.equal(sorted[0].cycleId, 'c2');
  });

  it('metrics: the ended cycle stops at its end; the next one counts the adopted day once', () => {
    const logs = [log('c1', '2027-01-30'), log('c1', '2027-02-02'), log('c1', '2027-02-03')];
    const m1 = computeCycleMetrics(first, logs, [first, second], '2027-02-04', NO_GOAL_FOCUS);
    const m2 = computeCycleMetrics(second, logs, [first, second], '2027-02-04', NO_GOAL_FOCUS);
    assert.equal(m1.standardDaysCount, 1);
    assert.equal(m2.standardDaysCount, 2);
  });
});

describe('between seasons: deleting a cycle never erases a day another cycle covers', () => {
  const occupiedNone = () => false;
  it('an after-end row moves to the covering cycle', () => {
    assert.equal(adoptionTargetOnCycleDelete(log('c1', '2027-02-05'), first, [second], occupiedNone), 'c2');
  });
  it('rows inside the deleted cycle go with it', () => {
    assert.equal(adoptionTargetOnCycleDelete(log('c1', '2027-01-10'), first, [second], occupiedNone), null);
  });
  it('a date the covering cycle already has stays put (no duplicate day)', () => {
    assert.equal(adoptionTargetOnCycleDelete(log('c1', '2027-02-05'), first, [second], () => true), null);
  });
  it('no covering cycle, or another cycle’s row: nothing moves', () => {
    assert.equal(adoptionTargetOnCycleDelete(log('c1', '2027-04-05'), first, [second], occupiedNone), null);
    assert.equal(adoptionTargetOnCycleDelete(log('c2', '2027-02-05'), first, [second], occupiedNone), null);
  });
  it('server and client use the same rule (One Base)', () => {
    assert.match(fs.readFileSync('server/db/cycles.ts', 'utf8'), /adoptionTargetOnCycleDelete\(/);
    assert.match(fs.readFileSync('src/app/useAppCycleActions.ts', 'utf8'), /adoptionTargetOnCycleDelete\(/);
  });
});

describe('due queue: yesterday, then the season end, without locking today', () => {
  it('cycle_end comes right after yesterday (ADR-046 §5)', () => {
    assert.equal(
      resolveDueLayer({
        isToday: true,
        isSample: false,
        hasCycleEndDue: true,
        hasMissedIncomplete: false,
        hasMissedUnlogged: false,
        hasGoalEndDue: true,
        hasWeeklyDue: true,
      }),
      'cycle_end'
    );
  });
  it('the Battlefield period lock leaves after-end days open', () => {
    const bf = readBattlefieldSource();
    assert.match(bf, /const isPeriodLocked = isFuture \|\| isBeforeCycleStart;/);
  });
});
