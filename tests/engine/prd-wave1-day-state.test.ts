import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCycleMetrics,
  computeDailyProperties,
  isIntentOnlyLog,
  PILLAR_COUNT,
  resolveInheritedStreakForStart,
} from '../../shared/engine/bushidoCalculations.js';
import {
  buildGoalFocusLookup,
  NO_DAY_GOAL_FOCUS,
  NO_GOAL_FOCUS,
  resolveEffectiveFocusHabitId,
  type GoalFocusSource,
} from '../../shared/engine/dayFocus.js';
import { dayEditState, earliestEditableDate } from '../../shared/engine/dayEditWindow.js';
import { summarizeCycleEnd } from '../../shared/engine/cycleEnd.js';
import { daysSinceLastHomeLog } from '../../shared/engine/returnAbsence.js';
import { createVirtualIncompletePlaceholder } from '../../shared/engine/incompleteAutopsy.js';
import { deriveUnloggedDays } from '../../src/features/autopsy/unloggedDayUtils.js';
import {
  clampNightOwlCutoffHour,
  DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
  getLogicalTodayDate,
  resolveNightOwlCutoffHour,
} from '../../shared/utils/dateUtils.js';
import type { Cycle, DailyLog } from '../../shared/types.js';

const cycle: Cycle = {
  id: 'c-prd1',
  title: 'چرخه',
  startDate: '2026-12-01',
  endDate: '2026-12-21',
  lengthDays: 21,
  targetTheme: 'معنا',
  meaningSource: 'user',
  isArchived: false,
  reportRead: false,
};

const log = (date: string, over: Partial<DailyLog> = {}): DailyLog => ({
  id: `log-${date}`,
  cycleId: cycle.id,
  date,
  wakeUp: false,
  workout: false,
  study: false,
  journal: false,
  ...over,
});

const fourPillars = { wakeUp: true, workout: true, study: true, journal: true };

const goal = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  status: 'active' as const,
  ...over,
});
const habit = (id: string) => ({ id, daysOfWeek: null, archivedAt: null });
const link = (goalHabitId: string, goalId: string) => ({ goalHabitId, goalId, countFrom: '2026-12-01' });
const done = (goalHabitId: string, date: string) => ({ goalHabitId, date, state: 'done' });

const TODAY = '2026-12-10';

describe('PRD wave 1: four pillars and structural day state', () => {
  it('a standard day is exactly the four pillars; there is no 0..10 score', () => {
    assert.equal(PILLAR_COUNT, 4);
    const c = computeDailyProperties(log('2026-12-05', fourPillars), TODAY, NO_DAY_GOAL_FOCUS);
    assert.equal(c.pillarsDoneCount, 4);
    assert.equal(c.isStandard, true);
    assert.equal(c.isMastery, false);
    assert.equal(c.statusType, 'standard');
    assert.equal('score' in c, false);

    const three = computeDailyProperties(log('2026-12-05', { ...fourPillars, journal: false }), TODAY, NO_DAY_GOAL_FOCUS);
    assert.equal(three.pillarsDoneCount, 3);
    assert.equal(three.isStandard, false);
    assert.equal(three.l1Truth, 'missed');
  });
});

describe('PRD wave 1: «مأموریت امروز» with 0, 1 and many due goal habits', () => {
  it('0 due goal habits: no mission, a standard day stays standard (never «روز پیشرو»)', () => {
    const lookup = buildGoalFocusLookup({ goals: [], habits: [], links: [], checkins: [] }, TODAY);
    assert.equal(lookup, NO_GOAL_FOCUS);
    const c = computeDailyProperties(log(TODAY, fourPillars), TODAY, lookup(TODAY));
    assert.equal(c.effectiveFocusHabitId, null);
    assert.equal(c.isStandard, true);
    assert.equal(c.isMastery, false);
  });

  it('1 due goal habit: it is the mission without a pick; standard + done = «روز پیشرو»', () => {
    const source: GoalFocusSource = {
      goals: [goal('g1')],
      habits: [habit('h1')],
      links: [link('h1', 'g1')],
      checkins: [done('h1', TODAY)],
    };
    const focus = buildGoalFocusLookup(source, TODAY)(TODAY);
    assert.deepEqual(focus.dueGoalHabitIds, ['h1']);

    const mastery = computeDailyProperties(log(TODAY, fourPillars), TODAY, focus);
    assert.equal(mastery.effectiveFocusHabitId, 'h1');
    assert.equal(mastery.isMastery, true);

    const notStandard = computeDailyProperties(log(TODAY, { ...fourPillars, study: false }), TODAY, focus);
    assert.equal(notStandard.isMastery, false, 'mission done without four pillars is not «روز پیشرو»');

    const missionNotDone = computeDailyProperties(
      log(TODAY, fourPillars),
      TODAY,
      buildGoalFocusLookup({ ...source, checkins: [] }, TODAY)(TODAY)
    );
    assert.equal(missionNotDone.isStandard, true);
    assert.equal(missionNotDone.isMastery, false);
  });

  it('many due goal habits: only the picked one counts; no pick or a pick not due means no mission', () => {
    const source: GoalFocusSource = {
      goals: [goal('g1'), goal('g2')],
      habits: [habit('h1'), habit('h2')],
      links: [link('h1', 'g1'), link('h2', 'g2')],
      checkins: [done('h2', TODAY)],
    };
    const focus = buildGoalFocusLookup(source, TODAY)(TODAY);
    assert.deepEqual([...focus.dueGoalHabitIds].sort(), ['h1', 'h2']);

    const noPick = computeDailyProperties(log(TODAY, fourPillars), TODAY, focus);
    assert.equal(noPick.effectiveFocusHabitId, null);
    assert.equal(noPick.isMastery, false, 'a done goal habit that is not the mission does not make mastery');

    const pickedDone = computeDailyProperties(log(TODAY, { ...fourPillars, focusGoalHabitId: 'h2' }), TODAY, focus);
    assert.equal(pickedDone.effectiveFocusHabitId, 'h2');
    assert.equal(pickedDone.isMastery, true);

    const pickedNotDone = computeDailyProperties(log(TODAY, { ...fourPillars, focusGoalHabitId: 'h1' }), TODAY, focus);
    assert.equal(pickedNotDone.effectiveFocusHabitId, 'h1');
    assert.equal(pickedNotDone.isMastery, false);

    assert.equal(resolveEffectiveFocusHabitId(['h1', 'h2'], 'h-unknown'), null);
  });

  it('cycle metrics count «روز پیشرو» days; adherence keeps the four-pillar standard denominator', () => {
    const source: GoalFocusSource = {
      goals: [goal('g1')],
      habits: [habit('h1')],
      links: [link('h1', 'g1')],
      checkins: [done('h1', '2026-12-02'), done('h1', '2026-12-03')],
    };
    const logs = [
      log('2026-12-01', fourPillars),
      log('2026-12-02', fourPillars),
      log('2026-12-03', { ...fourPillars, journal: false }),
    ];
    const lookup = buildGoalFocusLookup(source, '2026-12-04');
    const m = computeCycleMetrics(cycle, logs, [cycle], '2026-12-04', lookup);
    assert.equal(m.standardDaysCount, 2);
    assert.equal(m.masteryDaysCount, 1);
    assert.equal(m.evaluatedDays, 3);
    assert.equal(m.cycleAdherenceRate, 2 / 3);
  });
});

describe('PRD wave 1 (م۳): a closed day keeps its due set and mission', () => {
  it('ending or archiving a goal later never changes an earlier «روز پیشرو»', () => {
    const day = '2026-12-05';
    const live: GoalFocusSource = {
      goals: [goal('g1')],
      habits: [habit('h1')],
      links: [link('h1', 'g1')],
      checkins: [done('h1', day)],
    };
    const before = computeDailyProperties(log(day, fourPillars), TODAY, buildGoalFocusLookup(live, TODAY)(day));
    assert.equal(before.isMastery, true);

    const archived: GoalFocusSource = {
      ...live,
      goals: [goal('g1', { status: 'archived' })],
      links: [{ ...link('h1', 'g1'), unlinkedAt: '2026-12-09T10:00:00Z', unlinkedOn: '2026-12-09' }],
    };
    const after = computeDailyProperties(log(day, fourPillars), TODAY, buildGoalFocusLookup(archived, TODAY)(day));
    assert.equal(after.effectiveFocusHabitId, 'h1');
    assert.equal(after.isMastery, true);

    const todayAfterArchive = buildGoalFocusLookup(archived, TODAY)(TODAY);
    assert.deepEqual(todayAfterArchive.dueGoalHabitIds, [], 'the open day follows the live due rule');
  });
});

describe('PRD wave 1 (م۳): picking the mission alone is intent, not a report', () => {
  const intentOnly = log('2026-12-05', { focusGoalHabitId: 'h1' });

  it('a row with only focusGoalHabitId stays «ثبت‌نشده», never «ناقص»', () => {
    assert.equal(isIntentOnlyLog(intentOnly), true);
    const c = computeDailyProperties(intentOnly, TODAY, NO_DAY_GOAL_FOCUS);
    assert.equal(c.l1Truth, 'unlogged');
    assert.equal(c.statusType, 'unlogged');
    assert.equal(c.needsAutopsy, false);
  });

  it('one pillar, a note or an autopsy makes it a report again', () => {
    assert.equal(isIntentOnlyLog({ ...intentOnly, wakeUp: true }), false);
    assert.equal(isIntentOnlyLog({ ...intentOnly, notes: 'خسته بودم' }), false);
    assert.equal(isIntentOnlyLog({ ...intentOnly, failureReason: 'خواب' }), false);
    assert.equal(
      computeDailyProperties({ ...intentOnly, wakeUp: true }, TODAY, NO_DAY_GOAL_FOCUS).statusType,
      'incomplete'
    );
  });

  it('metrics, the unlogged card, cycle-end summary and return gap treat it as unlogged', () => {
    const logs = [log('2026-12-01', fourPillars), intentOnly];
    const m = computeCycleMetrics(cycle, logs, [cycle], TODAY, NO_GOAL_FOCUS);
    assert.equal(m.incompleteDaysCount, 0);
    assert.ok(m.unloggedDaysCount >= 1);

    const unlogged = deriveUnloggedDays(cycle, logs, TODAY).map((l) => l.date);
    assert.ok(unlogged.includes('2026-12-05'));

    const s = summarizeCycleEnd(cycle, logs, TODAY, NO_GOAL_FOCUS);
    assert.equal(s.incomplete, 0);
    assert.equal(s.loggedDays, 1);

    assert.equal(daysSinceLastHomeLog(cycle, logs, TODAY), 9, 'the last real report is 12-01');
  });

  it('today with only a mission pick keeps the pick as its effective mission', () => {
    const focus = { dueGoalHabitIds: ['h1', 'h2'], doneGoalHabitIds: new Set<string>() };
    const c = computeDailyProperties(log(TODAY, { focusGoalHabitId: 'h2' }), TODAY, focus);
    assert.equal(c.effectiveFocusHabitId, 'h2');
    assert.equal(c.pillarsDoneCount, 0);
  });
});

describe('PRD wave 1 (م۱): three-day streak breather', () => {
  const prev: Cycle = { ...cycle, id: 'c-prev', startDate: '2026-11-01', endDate: '2026-11-03', lengthDays: 3 };
  const prevLogs = ['2026-11-01', '2026-11-02', '2026-11-03'].map((d) => ({
    ...log(d, fourPillars),
    id: `p-${d}`,
    cycleId: prev.id,
  }));

  for (const [start, expected] of [
    ['2026-11-04', 3],
    ['2026-11-05', 3],
    ['2026-11-06', 3],
    ['2026-11-07', 0],
  ] as const) {
    it(`a new cycle starting ${start} inherits ${expected}`, () => {
      assert.equal(resolveInheritedStreakForStart([prev], prevLogs, start, '2026-11-08'), expected);
    });
  }
});

describe('PRD wave 1: night cutoff 0..4, default 03:00', () => {
  it('defaults to 3 and accepts only 0..4', () => {
    assert.equal(DEFAULT_NIGHT_OWL_CUTOFF_HOUR, 3);
    assert.equal(clampNightOwlCutoffHour(0), 0);
    assert.equal(clampNightOwlCutoffHour(4), 4);
    assert.equal(clampNightOwlCutoffHour(5), 3);
    assert.equal(clampNightOwlCutoffHour(-1), 3);
    assert.equal(resolveNightOwlCutoffHour(null, null), 3);
  });

  it('02:30 belongs to the previous logical day by default; 03:30 does not', () => {
    const tz = 'Asia/Tehran';
    assert.equal(getLogicalTodayDate(undefined, new Date('2026-12-09T23:00:00Z'), tz), '2026-12-09');
    assert.equal(getLogicalTodayDate(undefined, new Date('2026-12-10T00:00:00Z'), tz), '2026-12-10');
  });
});

describe('PRD wave 1 (م۲): late-log window is today and the two previous logical days', () => {
  it('labels each day', () => {
    assert.equal(earliestEditableDate(TODAY), '2026-12-08');
    assert.equal(dayEditState('2026-12-11', TODAY), 'future');
    assert.equal(dayEditState(TODAY, TODAY), 'today');
    assert.equal(dayEditState('2026-12-09', TODAY), 'late');
    assert.equal(dayEditState('2026-12-08', TODAY), 'late');
    assert.equal(dayEditState('2026-12-07', TODAY), 'closed');
  });

  it('virtual placeholders stay unlogged', () => {
    const c = computeDailyProperties(createVirtualIncompletePlaceholder(cycle.id, '2026-12-04'), TODAY, NO_DAY_GOAL_FOCUS);
    assert.equal(c.statusType, 'unlogged');
  });
});
