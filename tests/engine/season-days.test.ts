/**
 * «مسیر» one base (الف۲): the state of every season day, its counts (mastery ⊂ standard,
 * reviewed ⊂ incomplete), the season's goals line, and the trail geometry.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Cycle, DailyLog } from '../../shared/types.js';
import { NO_DAY_GOAL_FOCUS, type GoalFocusLookup } from '../../shared/engine/dayFocus.js';
import {
  countSeasonDays,
  seasonDays,
  seasonGoalsSentenceFa,
  summarizeSeasonGoals,
} from '../../shared/engine/seasonDays.js';
import { TRAIL_WAYPOINTS, trailPoints } from '../../src/shared/components/scene/SeasonTrail.js';

const cycle: Pick<Cycle, 'id' | 'startDate' | 'endDate'> = { id: 's1', startDate: '2026-12-01', endDate: '2026-12-06' };
const full = { wakeUp: true, workout: true, study: true, journal: true };
const log = (date: string, extra: Partial<DailyLog> = {}): DailyLog =>
  ({ id: `l-${date}`, cycleId: 's1', date, wakeUp: false, workout: false, study: false, journal: false, ...extra }) as DailyLog;

const focus: GoalFocusLookup = (date) =>
  date === '2026-12-02' ? { dueGoalHabitIds: ['gh'], doneGoalHabitIds: new Set(['gh']) } : NO_DAY_GOAL_FOCUS;

describe('seasonDays', () => {
  const logs = [
    log('2026-12-01', full),
    log('2026-12-02', full),
    log('2026-12-03', { wakeUp: true }),
    log('2026-12-05', { wakeUp: true }),
  ];
  const days = seasonDays(cycle, logs, '2026-12-05', focus);

  it('gives every day one state, by date, with today open and later days future', () => {
    assert.deepEqual(
      days.map((d) => d.state),
      ['standard', 'mastery', 'incomplete', 'unlogged', 'open', 'future']
    );
    assert.equal(days[4].isToday, true);
    assert.deepEqual(days.map((d) => d.day), [1, 2, 3, 4, 5, 6]);
  });

  it('counts mastery inside standard and leaves today and the future out', () => {
    assert.deepEqual(countSeasonDays(days), { standard: 2, mastery: 1, incomplete: 1, reviewed: 0, unlogged: 1 });
  });

  it('reads a day by its date, whatever cycle id the row carries', () => {
    const moved = seasonDays(cycle, [log('2026-12-01', { ...full, cycleId: 'older' })], '2026-12-02', focus);
    assert.equal(moved[0].state, 'standard');
  });
});

describe('season goals line', () => {
  const season = { startDate: '2026-12-01', endDate: '2026-12-30' };
  it('counts goals that share days with the season, archived left out', () => {
    const s = summarizeSeasonGoals(
      [
        { startDate: '2026-11-20', endDate: '2026-12-05', status: 'completed' },
        { startDate: '2026-12-10', endDate: '2027-01-10', status: 'active' },
        { startDate: '2026-12-10', endDate: '2027-01-10', status: 'archived' },
        { startDate: '2027-01-01', endDate: '2027-02-01', status: 'active' },
      ],
      season
    );
    assert.deepEqual(s, { active: 1, ended: 1 });
    assert.equal(seasonGoalsSentenceFa(s), '۱ هدف فعال، ۱ هدف پایان‌یافته در بازهٔ این فصل.');
    assert.equal(seasonGoalsSentenceFa({ active: 0, ended: 0 }), 'برای این فصل هدفی تعریف نشده است.');
  });
});

describe('season trail', () => {
  it('spreads points from the valley foot to the pass', () => {
    const pts = trailPoints(30);
    assert.equal(pts.length, 30);
    assert.deepEqual(pts[0], [...TRAIL_WAYPOINTS[0]]);
    assert.deepEqual(pts[29], [...TRAIL_WAYPOINTS[TRAIL_WAYPOINTS.length - 1]]);
    assert.deepEqual(trailPoints(0), []);
  });
});
