import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { goalProgress } from '../../shared/engine/goalsEngine';

const goal = { startDate: '2026-12-01', endDate: '2026-12-30' };

describe('ADR-030 §4 — goal progress is behaviour-based and honest', () => {
  it('execution = done ÷ expected, rounded', () => {
    assert.deepEqual(goalProgress(goal, { expected: 8, done: 6 }, '2026-12-10'), {
      dayIndex: 10,
      totalDays: 30,
      executionPercent: 75,
    });
  });

  it('nothing expected yet → null, never a fake 0%', () => {
    assert.equal(goalProgress(goal, { expected: 0, done: 0 }, '2026-12-01').executionPercent, null);
  });

  it('day index is clamped to the period', () => {
    assert.equal(goalProgress(goal, { expected: 0, done: 0 }, '2026-11-20').dayIndex, 0);
    assert.equal(goalProgress(goal, { expected: 0, done: 0 }, '2027-01-15').dayIndex, 30);
  });

  it('invalid dates give an empty progress', () => {
    assert.deepEqual(goalProgress({ startDate: 'x', endDate: 'y' }, { expected: 3, done: 1 }, '2026-12-01'), {
      dayIndex: 0,
      totalDays: 0,
      executionPercent: null,
    });
  });
});
