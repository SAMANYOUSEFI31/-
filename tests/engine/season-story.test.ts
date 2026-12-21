/**
 * Season story card (PRD 4.1, الف۳): the model carries only the season's own facts, never a note,
 * an autopsy, a goal title or who the user is; the sample and a season with no closed day get no card.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Cycle, DailyLog } from '../../shared/types.js';
import { NO_DAY_GOAL_FOCUS, type GoalFocusLookup } from '../../shared/engine/dayFocus.js';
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
