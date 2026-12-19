/**
 * M2 (ADR-024 option A): one habit, many goals; one tick per day counts everywhere.
 * Pure engine contract — written red before the implementation.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  goalSummary,
  goalLinkedSummary,
  isHabitDueOn,
  dueGoalsForHabitOn,
  resolveHabitLinks,
  linkCoversDate,
  linkCountFromFor,
  type GoalHabitLinkLike,
  type GoalPillarLinkLike,
} from '../../shared/engine/goalsEngine.js';

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

const weight = { id: 'g-weight', startDate: '2026-03-01', endDate: '2026-03-31', status: 'active' };
const energy = { id: 'g-energy', startDate: '2026-03-10', endDate: '2026-04-10', status: 'active' };
const workout = { id: 'h-workout', goalId: null, daysOfWeek: EVERY_DAY, archivedAt: null };

function link(goalId: string, countFrom: string, extra: Partial<GoalHabitLinkLike> = {}): GoalHabitLinkLike {
  return { goalId, goalHabitId: workout.id, countFrom, unlinkedAt: null, unlinkedOn: null, pastPeriods: [], ...extra };
}

describe('M2 engine — shared habit across goals', () => {
  it('each goal counts only its own range', () => {
    const links = [link(weight.id, weight.startDate), link(energy.id, energy.startDate)];
    const checkins = [
      { goalHabitId: workout.id, date: '2026-03-05', state: 'done' }, // only inside «weight»
      { goalHabitId: workout.id, date: '2026-04-05', state: 'done' }, // only inside «energy»
    ];
    const ctx = { habits: [workout], checkins, links };
    const today = '2026-04-11';
    const w = goalLinkedSummary(weight, ctx, today);
    const e = goalLinkedSummary(energy, ctx, today);
    assert.equal(w.expected, 31);
    assert.equal(w.done, 1);
    assert.equal(e.expected, 32);
    assert.equal(e.done, 1);
  });

  it('one tick on a shared day counts as done in both goals', () => {
    const links = [link(weight.id, weight.startDate), link(energy.id, energy.startDate)];
    const checkins = [{ goalHabitId: workout.id, date: '2026-03-15', state: 'done' }];
    const ctx = { habits: [workout], checkins, links };
    const today = '2026-03-16';
    assert.equal(goalLinkedSummary(weight, ctx, today).done, 1);
    assert.equal(goalLinkedSummary(energy, ctx, today).done, 1);
  });

  it('a later link does not count earlier days as unlogged', () => {
    const links = [link(weight.id, '2026-03-20')];
    const ctx = { habits: [workout], checkins: [], links };
    const s = goalLinkedSummary(weight, ctx, '2026-03-23');
    // 20, 21, 22 are past and expected; 23 (today, open) is in progress.
    assert.deepEqual(s, { expected: 3, done: 0, missed: 0, unlogged: 3 });
  });

  it('an open today is not unlogged (PR 106 contract)', () => {
    const links = [link(weight.id, weight.startDate)];
    const ctx = { habits: [workout], checkins: [], links };
    const s = goalLinkedSummary(weight, ctx, '2026-03-01');
    assert.deepEqual(s, { expected: 0, done: 0, missed: 0, unlogged: 0 });
  });

  it('user unlink ends the counted period (exclusive) and keeps earlier ticks', () => {
    const links = [
      link(weight.id, weight.startDate, { unlinkedAt: '2026-03-04T10:00:00Z', unlinkedOn: '2026-03-04' }),
    ];
    const checkins = [{ goalHabitId: workout.id, date: '2026-03-02', state: 'done' }];
    const s = goalLinkedSummary(weight, { habits: [workout], checkins, links }, '2026-03-20');
    assert.deepEqual(s, { expected: 3, done: 1, missed: 0, unlogged: 2 });
  });

  it('re-link on a later day keeps the earlier period and skips the gap', () => {
    const l = link(weight.id, '2026-03-10', {
      pastPeriods: [{ from: '2026-03-01', untilExclusive: '2026-03-04' }],
    });
    const s = goalLinkedSummary(weight, { habits: [workout], checkins: [], links: [l] }, '2026-03-12');
    // 1,2,3 (past period) + 10,11 (current) = 5; 4..9 is the gap.
    assert.equal(s.expected, 5);
    assert.equal(linkCoversDate(l, '2026-03-05'), false);
    assert.equal(linkCoversDate(l, '2026-03-02'), true);
  });

  it('countFrom: goal-creation links start at goal start; later links start today', () => {
    assert.equal(linkCountFromFor(weight, '2026-03-12', { withGoalCreation: true }), '2026-03-01');
    assert.equal(linkCountFromFor(weight, '2026-03-12'), '2026-03-12');
    assert.equal(linkCountFromFor(energy, '2026-03-01'), '2026-03-10');
  });
});

describe('M2 engine — due rule (One Base)', () => {
  it('a habit with no active link is never due', () => {
    assert.equal(isHabitDueOn(workout, [], [weight], '2026-03-05'), false);
    const unlinked = [link(weight.id, weight.startDate, { unlinkedAt: 'x', unlinkedOn: '2026-03-03' })];
    assert.equal(isHabitDueOn(workout, unlinked, [weight], '2026-03-05'), false);
  });

  it('a habit linked to an ended goal is not due (goal end deactivates the link)', () => {
    const ended = { ...weight, status: 'completed' };
    assert.equal(isHabitDueOn(workout, [link(weight.id, weight.startDate)], [ended], '2026-03-05'), false);
  });

  it('a habit linked to two active goals is due once with both goals', () => {
    const links = [link(weight.id, weight.startDate), link(energy.id, energy.startDate)];
    assert.equal(isHabitDueOn(workout, links, [weight, energy], '2026-03-15'), true);
    const goals = dueGoalsForHabitOn(workout, links, [weight, energy], '2026-03-15').map((g) => g.id);
    assert.deepEqual(goals.sort(), [energy.id, weight.id].sort());
    // Before «energy» starts only «weight» covers the day.
    assert.deepEqual(
      dueGoalsForHabitOn(workout, links, [weight, energy], '2026-03-05').map((g) => g.id),
      [weight.id]
    );
  });

  it('respects the weekday schedule and archive', () => {
    const mondays = { ...workout, daysOfWeek: [1] };
    const links = [link(weight.id, weight.startDate)];
    // 2026-03-02 is a Monday, 2026-03-03 a Tuesday.
    assert.equal(isHabitDueOn(mondays, links, [weight], '2026-03-02'), true);
    assert.equal(isHabitDueOn(mondays, links, [weight], '2026-03-03'), false);
    assert.equal(isHabitDueOn({ ...workout, archivedAt: '2026-03-01' }, links, [weight], '2026-03-02'), false);
  });
});

describe('M2 engine — home pillar link (read-only)', () => {
  it('reads pillar progress from DailyLog; never writes', () => {
    const pillarLinks: GoalPillarLinkLike[] = [
      { goalId: weight.id, pillarKey: 'workout', countFrom: weight.startDate, unlinkedAt: null, unlinkedOn: null, pastPeriods: [] },
    ];
    const pillarLogs = Object.freeze([
      Object.freeze({ date: '2026-03-01', workout: true }),
      Object.freeze({ date: '2026-03-02', workout: false }),
    ]);
    const s = goalLinkedSummary(
      weight,
      { habits: [], checkins: [], links: [], pillarLinks, pillarLogs },
      '2026-03-04'
    );
    // 1 done, 2 missed (row exists, pillar false), 3 unlogged (no row); 4 = open today.
    assert.deepEqual(s, { expected: 3, done: 1, missed: 1, unlogged: 1 });
  });
});

describe('M2 engine — legacy data equivalence (migration snapshot)', () => {
  it('a migrated one-habit-one-goal link gives the same summary as before', () => {
    const legacyHabit = { id: 'h1', goalId: weight.id, daysOfWeek: [0, 2, 4], archivedAt: null };
    const checkins = [
      { goalHabitId: 'h1', date: '2026-03-01', state: 'done' },
      { goalHabitId: 'h1', date: '2026-03-03', state: 'missed' },
      { goalHabitId: 'h1', date: '2026-03-10', state: 'done' },
    ];
    const today = '2026-03-18';
    const before = goalSummary(weight, [legacyHabit], checkins, today);
    // Migration rule: one link per habit, countFrom = goal.startDate.
    const migrated = [{ goalId: weight.id, goalHabitId: 'h1', countFrom: weight.startDate, unlinkedAt: null }];
    const after = goalLinkedSummary(weight, { habits: [legacyHabit], checkins, links: migrated }, today);
    assert.deepEqual(after, before);
  });

  it('resolveHabitLinks synthesizes a link only for un-migrated legacy rows', () => {
    const legacyHabit = { id: 'h1', goalId: weight.id, daysOfWeek: EVERY_DAY, archivedAt: null };
    const synthesized = resolveHabitLinks([legacyHabit], [], [weight]);
    assert.equal(synthesized.length, 1);
    assert.equal(synthesized[0].countFrom, weight.startDate);
    // A real row (even unlinked) wins; nothing is resurrected.
    const real = [{ goalId: weight.id, goalHabitId: 'h1', countFrom: '2026-03-05', unlinkedAt: 'x', unlinkedOn: '2026-03-06' }];
    assert.deepEqual(resolveHabitLinks([legacyHabit], real, [weight]), real);
  });
});

describe('M2 engine — link/unlink transitions (Undo)', () => {
  it('Undo of an unlink on the same day continues the same period', async () => {
    const { nextLinkStateOnLink, nextLinkStateOnUnlink } = await import('../../shared/engine/goalsEngine.js');
    const base = nextLinkStateOnLink(null, '2026-03-01')!;
    const off = nextLinkStateOnUnlink(base, '2026-03-10', '2026-03-10T09:00:00Z')!;
    assert.equal(off.unlinkedOn, '2026-03-10');
    const undo = nextLinkStateOnLink(off, '2026-03-10')!;
    assert.deepEqual(undo, { countFrom: '2026-03-01', unlinkedAt: null, unlinkedOn: null, pastPeriods: [] });
    assert.equal(nextLinkStateOnLink(undo, '2026-03-11'), null, 'linking an active link is a no-op');
    assert.equal(nextLinkStateOnUnlink(off, '2026-03-12', 'x'), null, 'unlinking twice is a no-op');
  });

  it('re-link on a later day keeps the earlier period', async () => {
    const { nextLinkStateOnLink, nextLinkStateOnUnlink } = await import('../../shared/engine/goalsEngine.js');
    const off = nextLinkStateOnUnlink(nextLinkStateOnLink(null, '2026-03-01')!, '2026-03-04', 't')!;
    const again = nextLinkStateOnLink(off, '2026-03-10')!;
    assert.deepEqual(again, {
      countFrom: '2026-03-10',
      unlinkedAt: null,
      unlinkedOn: null,
      pastPeriods: [{ from: '2026-03-01', untilExclusive: '2026-03-04' }],
    });
  });
});

describe('M2 engine — expectation audit: root aggregate counts one tick once', () => {
  it('a habit shared by a root and its child is not double-counted in the root total', async () => {
    const { rootLinkedSummary } = await import('../../shared/engine/goalsEngine.js');
    const root = { id: 'r', startDate: '2026-03-01', endDate: '2026-03-31', status: 'active', parentId: null };
    const child = { id: 'c', startDate: '2026-03-01', endDate: '2026-03-10', status: 'active', parentId: 'r' };
    const links = [link('r', '2026-03-01'), link('c', '2026-03-01')];
    const checkins = [{ goalHabitId: workout.id, date: '2026-03-02', state: 'done' }];
    const s = rootLinkedSummary(root, [child], { habits: [workout], checkins, links }, '2026-03-04');
    // Days 1..3 are past: 3 expected, 1 done — not 6 / 2.
    assert.equal(s.expected, 3);
    assert.equal(s.done, 1);
    assert.equal(s.childSummaries[0].counts.done, 1);
  });
});
