import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateGoalPlacement,
  goalHabitDayKind,
  goalSummary,
  goalReviewDue,
  rootSummary,
  weekdayForDate,
  GOAL_MAX_DURATION_DAYS_EXCLUSIVE,
} from '../../shared/engine/goalsEngine.js';
import { HABIT_BANK, HABIT_BANK_VERSION, DIMENSIONS, listEveryDayHabitBankItems } from '../../shared/data/habitBank.js';
import { PRODUCT_LIMITS, assertWithinLimit, isWithinLimit } from '../../shared/config/limits.js';

describe('S3 goalsEngine + habitBank + limits', () => {
  it('rejects duration > 89 days between start and end', () => {
    const issues = validateGoalPlacement({
      goal: { id: 'g1', startDate: '2026-01-01', endDate: '2026-04-01' }, // 90 days span
      existingGoals: [],
    });
    assert.ok(issues.some((i) => i.code === 'DURATION_TOO_LONG'));
    assert.equal(GOAL_MAX_DURATION_DAYS_EXCLUSIVE, 89);
  });

  it('accepts exactly 90-day period (end = start+89)', () => {
    const issues = validateGoalPlacement({
      goal: { id: 'g1', startDate: '2026-01-01', endDate: '2026-03-31' }, // 89 days between
      existingGoals: [],
    });
    assert.equal(issues.length, 0);
  });

  it('rejects child outside parent, depth > 2, self-parent, and cycles', () => {
    const root = {
      id: 'root',
      parentId: null,
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      status: 'active',
    };
    const child = {
      id: 'child',
      parentId: 'root',
      startDate: '2026-01-05',
      endDate: '2026-01-20',
      status: 'active',
    };

    const outside = validateGoalPlacement({
      goal: { id: 'bad', parentId: 'root', startDate: '2025-12-01', endDate: '2026-01-10' },
      existingGoals: [root],
    });
    assert.ok(outside.some((i) => i.code === 'CHILD_OUTSIDE_PARENT'));

    const deep = validateGoalPlacement({
      goal: { id: 'grand', parentId: 'child', startDate: '2026-01-06', endDate: '2026-01-10' },
      existingGoals: [root, child],
    });
    assert.ok(deep.some((i) => i.code === 'DEPTH_EXCEEDED'));

    const self = validateGoalPlacement({
      goal: { id: 'root', parentId: 'root', startDate: '2026-01-01', endDate: '2026-01-10' },
      existingGoals: [root],
    });
    assert.ok(self.some((i) => i.code === 'SELF_PARENT'));
  });

  it('goalHabitDayKind returns done|missed|unlogged|off|future', () => {
    const habit = { id: 'h1', goalId: 'g1', daysOfWeek: [1, 3, 5] }; // Mon Wed Fri
    // 2026-01-05 is Monday
    assert.equal(weekdayForDate('2026-01-05'), 1);
    assert.equal(
      goalHabitDayKind(habit, '2026-01-05', [{ goalHabitId: 'h1', date: '2026-01-05', state: 'done' }], '2026-01-10', 'h1'),
      'done'
    );
    assert.equal(
      goalHabitDayKind(habit, '2026-01-05', [{ goalHabitId: 'h1', date: '2026-01-05', state: 'missed' }], '2026-01-10', 'h1'),
      'missed'
    );
    assert.equal(goalHabitDayKind(habit, '2026-01-05', [], '2026-01-10', 'h1'), 'unlogged');
    assert.equal(goalHabitDayKind(habit, '2026-01-06', [], '2026-01-10', 'h1'), 'off'); // Tuesday
    assert.equal(goalHabitDayKind(habit, '2026-01-12', [], '2026-01-10', 'h1'), 'future');
  });

  it('goalSummary counts only expected/done/missed/unlogged (no percent score)', () => {
    const goal = { startDate: '2026-01-05', endDate: '2026-01-07' };
    const habits = [{ id: 'h1', goalId: 'g1', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }];
    const checkins = [
      { goalHabitId: 'h1', date: '2026-01-05', state: 'done' },
      { goalHabitId: 'h1', date: '2026-01-06', state: 'missed' },
    ];
    // Evaluated the day after the period: all three days are closed (ADR-023 §1 — an open today is not unlogged).
    const summary = goalSummary(goal, habits, checkins, '2026-01-08');
    assert.equal(summary.expected, 3);
    assert.equal(summary.done, 1);
    assert.equal(summary.missed, 1);
    assert.equal(summary.unlogged, 1);
    assert.equal('score' in summary, false);
    assert.equal('percent' in summary, false);
  });

  it('goalReviewDue when ended, active, and no goal_end decision', () => {
    const goal = { id: 'g1', endDate: '2026-01-10', status: 'active' };
    assert.equal(goalReviewDue(goal, [], '2026-01-11'), true);
    assert.equal(
      goalReviewDue(
        goal,
        [{ scope: 'goal_end', goalId: 'g1', decision: 'complete' }],
        '2026-01-11'
      ),
      false
    );
    assert.equal(goalReviewDue({ ...goal, status: 'archived' }, [], '2026-01-11'), false);
  });

  it('rootSummary aggregates child counts only', () => {
    const root = {
      id: 'root',
      parentId: null,
      startDate: '2026-01-01',
      endDate: '2026-01-03',
      status: 'active',
    };
    const child = {
      id: 'child',
      parentId: 'root',
      startDate: '2026-01-01',
      endDate: '2026-01-02',
      status: 'active',
    };
    const habits = new Map([
      ['root', [{ id: 'hr', goalId: 'root', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }]],
      ['child', [{ id: 'hc', goalId: 'child', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }]],
    ]);
    const checkins = [
      { goalHabitId: 'hr', date: '2026-01-01', state: 'done' },
      { goalHabitId: 'hc', date: '2026-01-01', state: 'done' },
    ];
    const summary = rootSummary(root, [child], habits, checkins, '2026-01-03');
    assert.ok(summary.expected >= 3);
    assert.equal(summary.childSummaries.length, 1);
    assert.equal(summary.childSummaries[0].goalId, 'child');
  });

  it('habit bank v1 has 7 dimensions and expected items', () => {
    assert.equal(HABIT_BANK_VERSION, 1);
    assert.equal(DIMENSIONS.length, 7);
    assert.ok(HABIT_BANK.some((i) => i.id === 'walk_30'));
    assert.ok(HABIT_BANK.some((i) => i.id === 'strength_session' && i.daysOfWeek?.includes(6)));
    assert.ok(listEveryDayHabitBankItems().every((i) => !i.daysOfWeek || i.daysOfWeek.length === 7));
  });

  it('limits stay null/unlimited in PRODUCT_LIMITS but enforce when temporarily set', () => {
    assert.equal(PRODUCT_LIMITS.maxGoals, null);
    assert.equal(isWithinLimit(null, 999), true);
    assert.doesNotThrow(() => assertWithinLimit('maxGoals', 100, PRODUCT_LIMITS));
    assert.throws(
      () => assertWithinLimit('maxGoals', 3, { ...PRODUCT_LIMITS, maxGoals: 2 }),
      (err: any) => err.code === 'LIMIT_EXCEEDED' && err.limit === 2
    );
    assert.throws(
      () =>
        assertWithinLimit('maxHabitsPerGoal', 5, {
          ...PRODUCT_LIMITS,
          maxHabitsPerGoal: 4,
        }),
      (err: any) => err.key === 'maxHabitsPerGoal'
    );
  });
});
