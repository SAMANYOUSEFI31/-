/**
 * Season story card (PRD 4.1, الف۳): the model carries only the season's own facts, never a note,
 * an autopsy, a goal title or who the user is; the sample and a season with no closed day get no card.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Cycle, DailyLog } from '../../shared/types.js';
import { NO_DAY_GOAL_FOCUS, type GoalFocusLookup } from '../../shared/engine/dayFocus.js';
import { buildMonthReport } from '../../shared/engine/monthReport.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';
import { buildSeasonStory, SEASON_STORY_KEYS, seasonStoryFileName } from '../../shared/engine/seasonStory.js';

const cycle = {
  id: 'season-real-1',
  title: 'فصل ۲',
  targetTheme: 'ذهن روشن با مطالعه و نوشتن',
  startDate: '2026-12-01',
  endDate: '2026-12-06',
  lengthDays: 30,
} as unknown as Cycle;
const full = { wakeUp: true, workout: true, study: true, journal: true };
const SECRET_NOTE = 'QZX-private-note-7781';
const SECRET_AUTOPSY = 'QZX-private-autopsy-5523';
const log = (date: string, extra: Partial<DailyLog> = {}): DailyLog =>
  ({ id: `l-${date}`, cycleId: cycle.id, date, wakeUp: false, workout: false, study: false, journal: false, ...extra }) as DailyLog;
const focus: GoalFocusLookup = (date) =>
  date === '2026-12-02' ? { dueGoalHabitIds: ['gh'], doneGoalHabitIds: new Set(['gh']) } : NO_DAY_GOAL_FOCUS;

const logs = [
  log('2026-12-01', { ...full, notes: SECRET_NOTE }),
  log('2026-12-02', full),
  log('2026-12-03', { wakeUp: true, autopsy: { reason: SECRET_AUTOPSY } as never }),
];

describe('buildSeasonStory', () => {
  const model = buildSeasonStory(cycle, logs, [cycle], '2026-12-05', focus);

  it('says the season title, meaning, rate, counts and one state per day', () => {
    assert.ok(model);
    assert.equal(model.title, 'فصل ۲');
    assert.equal(model.meaning, 'ذهن روشن با مطالعه و نوشتن');
    assert.equal(model.standardDays, 2);
    assert.equal(model.masteryDays, 1);
    assert.equal(model.days.length, 6);
    assert.deepEqual(model.days.slice(0, 5), ['standard', 'mastery', 'incomplete', 'unlogged', 'open']);
    assert.equal(model.ended, false);
    assert.match(model.progressFa, /^روز ۵ از ۶$/);
    assert.equal(typeof model.adherencePercent, 'number');
  });

  it('carries no other field, and no note or autopsy text anywhere', () => {
    assert.ok(model);
    assert.deepEqual(Object.keys(model).sort(), [...SEASON_STORY_KEYS].sort());
    const text = JSON.stringify(model);
    assert.doesNotMatch(text, /QZX-private/);
  });

  it('says the length once the season ended', () => {
    const ended = buildSeasonStory(cycle, logs, [cycle], '2026-12-20', focus);
    assert.ok(ended);
    assert.equal(ended.ended, true);
    assert.equal(ended.progressFa, '۶ روز');
  });

  it('has no card for the sample or before the first closed day', () => {
    assert.equal(buildSeasonStory({ ...cycle, id: 'cycle-1' } as Cycle, logs, [], '2026-12-05', focus), null);
    assert.equal(buildSeasonStory(cycle, [], [cycle], '2026-12-01', focus), null);
  });

  it('names the file without user text', () => {
    assert.equal(seasonStoryFileName(cycle), 'bushido-season-2026-12-01.png');
  });
});

describe('story card renderer stays private', () => {
  it('draws only from the story model (no notes, profile or goals reach the canvas)', () => {
    const src = fs.readFileSync('src/features/story/renderSeasonStory.ts', 'utf8');
    assert.match(src, /SeasonStoryModel/);
    assert.doesNotMatch(src, /\bnotes\b|autopsy|userProfile|phoneNumber|email|goalHabit/);
  });
});

/** G3 (ADR-052 §۶): «کارت ماه» and a season that is not over while its next month can still open. */
describe('month card', () => {
  const START = '2026-12-01';
  const day = (n: number) => addDaysToDate(START, n - 1);
  const season = (open: number, over: Partial<Cycle> = {}) =>
    ({ ...cycle, endDate: day(open), lengthDays: 90, ...over }) as Cycle;
  const SECRET_TITLE = 'QZX-private-goal-title';
  const dayLog = (n: number, extra: Partial<DailyLog> = {}) => log(day(n), extra);
  const monthLogs = [
    dayLog(1, { ...full, notes: SECRET_NOTE }),
    dayLog(2, full),
    dayLog(3, { wakeUp: true, failureReason: SECRET_AUTOPSY }),
    dayLog(31, full),
  ];
  const goalFocus: GoalFocusLookup = (date) =>
    date === day(2) ? { dueGoalHabitIds: [SECRET_TITLE], doneGoalHabitIds: new Set([SECRET_TITLE]) } : NO_DAY_GOAL_FOCUS;
  const first = { periodStart: day(1), periodEnd: day(30), month: 1 };
  const build = (c: Cycle, today: string, month?: typeof first) =>
    buildSeasonStory(c, monthLogs, [c], today, goalFocus, month);

  it('counts only the month, as the month report does, with no dusk', () => {
    const c = season(30);
    const model = build(c, day(31), first);
    const report = buildMonthReport({ cycle: c, period: first, logs: monthLogs, logicalToday: day(31), goalFocus, habits: [] });
    assert.ok(model);
    assert.equal(model.days.length, report.totalDays);
    assert.equal(model.standardDays, report.counts.standard);
    assert.equal(model.masteryDays, report.counts.mastery);
    assert.equal(model.closedDays, 30);
    assert.equal(model.adherencePercent, Math.round((report.counts.standard / report.totalDays) * 100));
    assert.equal(model.progressFa, 'ماه اول از سه ماه');
    assert.equal(model.rateLabelFa, 'پایبندی ماه');
    assert.equal(model.ended, false);
  });

  it('is the same card whether or not the next month is open (day 31)', () => {
    assert.deepEqual(build(season(30), day(31), first), build(season(60), day(31), first));
  });

  it('keeps the privacy guard: the same keys, no note, reason or mission name', () => {
    const model = build(season(30), day(31), first);
    assert.ok(model);
    assert.deepEqual(Object.keys(model).sort(), [...SEASON_STORY_KEYS].sort());
    assert.doesNotMatch(JSON.stringify(model), /QZX-private/);
  });

  it('has no card for a month with nothing logged', () => {
    assert.equal(build(season(60), day(61), { periodStart: day(32), periodEnd: day(60), month: 2 }), null);
  });

  it('names the month file without user text', () => {
    assert.equal(seasonStoryFileName(cycle, 2), 'bushido-month-2-2026-12-01.png');
  });

  it('the season card has no dusk while the next month can still open', () => {
    const waiting = build(season(30), day(31));
    assert.ok(waiting);
    assert.equal(waiting.ended, false);
    assert.equal(waiting.progressFa, 'روز ۳۰ از ۳۰');
    assert.equal(waiting.rateLabelFa, 'پایبندی فصل');
  });

  it('has its dusk when another season already took the next month', () => {
    const c = season(30);
    const next = { ...cycle, id: 'season-real-2', startDate: day(40), endDate: day(69) } as Cycle;
    assert.equal(buildSeasonStory(c, monthLogs, [c, next], day(31), goalFocus)?.ended, true);
  });

  it('the season card has its dusk once the season is closed or cannot go on', () => {
    for (const [c, today] of [
      [season(30, { reportRead: true }), day(31)],
      [season(30, { endedEarlyAt: '2026-12-30T20:00:00Z' }), day(31)],
      [season(30), day(61)],
      [season(90), day(91)],
    ] as const) {
      const model = build(c, today);
      assert.equal(model?.ended, true, `${c.endDate} ${today}`);
    }
  });
});
