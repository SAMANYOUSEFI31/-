/**
 * ADR-041 §6 and §7 (wave N2): «هدف‌های این فصل» is derived from dates, and «مأموریت این فصل»
 * counts planned and done days per goal step from the same lookup «روز پیشرو» reads.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Cycle, DailyLog, Goal, GoalCheckin, GoalHabit, GoalHabitLink } from '../../shared/types.js';
import { buildGoalFocusLookup } from '../../shared/engine/dayFocus.js';
import { countSeasonDays, seasonDays } from '../../shared/engine/seasonDays.js';
import { partitionGoalsBySeason } from '../../shared/engine/seasonGoals.js';
import { seasonMissionRows } from '../../shared/engine/seasonMission.js';

// 2026-12-05 is a Saturday.
const season = { id: 's1', startDate: '2026-12-05', endDate: '2027-01-03' };

const goal = (id: string, startDate: string, endDate: string, extra: Partial<Goal> = {}): Goal =>
  ({ id, title: id, startDate, endDate, status: 'active', ...extra }) as Goal;
const habit = (id: string, extra: Partial<GoalHabit> = {}): GoalHabit =>
  ({ id, goalId: 'g', title: id, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], createdAt: '2026-12-01T00:00:00.000Z', ...extra }) as GoalHabit;
const link = (goalId: string, goalHabitId: string): GoalHabitLink =>
  ({ id: `${goalId}-${goalHabitId}`, goalId, goalHabitId, createdAt: '2026-12-01T00:00:00.000Z' }) as GoalHabitLink;
const done = (goalHabitId: string, date: string): GoalCheckin =>
  ({ id: `${goalHabitId}-${date}`, goalHabitId, date, state: 'done' }) as GoalCheckin;

const ids = (list: Goal[]) => list.map((g) => g.id);

describe('partitionGoalsBySeason', () => {
  it('takes a goal whose last day is the first season day, not one that ends a day earlier', () => {
    const goals = [goal('touches', '2026-11-01', '2026-12-05'), goal('before', '2026-11-01', '2026-12-04')];
    const { inSeason, others } = partitionGoalsBySeason(goals, goals, season);
    assert.deepEqual(ids(inSeason), ['touches']);
    assert.deepEqual(ids(others), ['before']);
  });

  it('takes a goal starting on the last season day, not one starting a day later', () => {
    const goals = [goal('last', '2027-01-03', '2027-02-01'), goal('after', '2027-01-04', '2027-02-01')];
    assert.deepEqual(ids(partitionGoalsBySeason(goals, goals, season).inSeason), ['last']);
  });

  it('counts a root outside the season as this season when a child overlaps', () => {
    const root = goal('root', '2026-10-01', '2026-10-30');
    const child = goal('child', '2026-12-10', '2026-12-20', { parentId: 'root' });
    const { inSeason, others } = partitionGoalsBySeason([root], [root, child], season);
    assert.deepEqual(ids(inSeason), ['root']);
    assert.deepEqual(others, []);
  });

  it('keeps the order inside each group', () => {
    const goals = [
      goal('a', '2026-12-10', '2026-12-20'),
      goal('x', '2026-10-01', '2026-10-30'),
      goal('b', '2026-12-05', '2026-12-06'),
      goal('y', '2027-02-01', '2027-02-10'),
    ];
    const { inSeason, others } = partitionGoalsBySeason(goals, goals, season);
    assert.deepEqual(ids(inSeason), ['a', 'b']);
    assert.deepEqual(ids(others), ['x', 'y']);
  });
});

describe('seasonMissionRows', () => {
  const rows = (
    source: { goals: Goal[]; habits: GoalHabit[]; links: GoalHabitLink[]; checkins: GoalCheckin[] },
    logicalToday: string,
    range = season
  ) =>
    seasonMissionRows({
      season: range,
      goalFocus: buildGoalFocusLookup(source, logicalToday),
      habits: source.habits,
      logicalToday,
    });

  const g = goal('g', '2026-12-01', '2027-01-30');

  it('counts only the scheduled weekdays of a three-days-a-week step', () => {
    // Saturday, Monday, Wednesday (0 = Sunday).
    const source = { goals: [g], habits: [habit('gym', { daysOfWeek: [6, 1, 3] })], links: [link('g', 'gym')], checkins: [done('gym', '2026-12-05'), done('gym', '2026-12-06')] };
    // Two full weeks closed (12-05 .. 12-18); the 6th is a Sunday, so its tick is off schedule.
    assert.deepEqual(rows(source, '2026-12-19'), [{ habitId: 'gym', title: 'gym', done: 1, planned: 6 }]);
  });

  it('stops counting at an archive made mid-season', () => {
    const source = { goals: [g], habits: [habit('read', { archivedAt: '2026-12-08T10:00:00.000Z' })], links: [link('g', 'read')], checkins: [] };
    const [row] = rows(source, '2026-12-15');
    assert.equal(row.planned, 3);
  });

  it('stops counting at the end of a goal that finishes mid-season', () => {
    const ended = goal('g', '2026-12-01', '2026-12-09', { status: 'completed' });
    const source = { goals: [ended], habits: [habit('read')], links: [link('g', 'read')], checkins: [done('read', '2026-12-09')] };
    assert.deepEqual(rows(source, '2026-12-15'), [{ habitId: 'read', title: 'read', done: 1, planned: 5 }]);
  });

  it('leaves an open today out until it is done', () => {
    const base = { goals: [g], habits: [habit('read')], links: [link('g', 'read')] };
    assert.deepEqual(rows({ ...base, checkins: [] }, '2026-12-07'), [{ habitId: 'read', title: 'read', done: 0, planned: 2 }]);
    assert.deepEqual(rows({ ...base, checkins: [done('read', '2026-12-07')] }, '2026-12-07'), [
      { habitId: 'read', title: 'read', done: 1, planned: 3 },
    ]);
    // First day, nothing done: nothing is planned yet, so there is no row.
    assert.deepEqual(rows({ ...base, checkins: [] }, '2026-12-05'), []);
  });

  it('never counts past the last season day', () => {
    const source = { goals: [g], habits: [habit('read')], links: [link('g', 'read')], checkins: [] };
    assert.equal(rows(source, '2027-01-20')[0].planned, 30);
  });

  it('orders by planned days, then title', () => {
    const source = {
      goals: [g],
      habits: [habit('ب'), habit('کم', { daysOfWeek: [6] }), habit('الف')],
      links: [link('g', 'ب'), link('g', 'کم'), link('g', 'الف')],
      checkins: [],
    };
    assert.deepEqual(rows(source, '2026-12-19').map((r) => r.title), ['الف', 'ب', 'کم']);
  });

  it('with one step and no mission pick, never reports fewer done days than «روز پیشرو» days', () => {
    const source = { goals: [g], habits: [habit('read')], links: [link('g', 'read')], checkins: [done('read', '2026-12-05'), done('read', '2026-12-06'), done('read', '2026-12-08')] };
    const full = { wakeUp: true, workout: true, study: true, journal: true };
    const logs = ['2026-12-05', '2026-12-08'].map((date) => ({ id: date, cycleId: 's1', date, ...full }) as DailyLog);
    const days = seasonDays(season as Cycle, logs, '2026-12-10', buildGoalFocusLookup(source, '2026-12-10'));
    assert.equal(countSeasonDays(days).mastery, 2);
    assert.ok(rows(source, '2026-12-10')[0].done >= countSeasonDays(days).mastery);
  });
});
