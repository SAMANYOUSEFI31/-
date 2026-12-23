import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolvePillarShortcut } from '../../src/features/battlefield/dayNavKeyboard.js';
import { computeDailyProperties } from '../../shared/engine/bushidoCalculations.js';
import type { DailyLog } from '../../shared/types.js';

/** PRD wave 2 on the real Battlefield (five-wave plan الف۱, ADR-039). */
const read = (rel: string) => fs.readFileSync(rel, 'utf8');
const view = readBattlefieldSource();
const goalsToday = read('src/features/goals/GoalsTodayBlock.tsx');

function day(date: string, over: Partial<DailyLog> = {}): DailyLog {
  return {
    id: `l-${date}`, cycleId: 'c', date,
    wakeUp: false, workout: false, study: false, journal: false, ...over,
  } as DailyLog;
}
const focus = (ids: string[], done: string[] = []) => ({
  dueGoalHabitIds: ids,
  doneGoalHabitIds: new Set(done),
});

describe('2.1 day status panel', () => {
  it('the coach line says what comes next, never a number score', () => {
    const today = '2027-01-10';
    const none = computeDailyProperties(day(today), today, focus([]));
    assert.equal(none.coachStatusLabel, 'از ساده‌ترین پایه شروع کن.');
    const two = computeDailyProperties(day(today, { wakeUp: true, study: true }), today, focus([]));
    assert.equal(two.coachStatusLabel, '۲ پایه تا روز استاندارد مانده است.');
    const all = { wakeUp: true, workout: true, study: true, journal: true };
    const standardNoGoal = computeDailyProperties(day(today, all), today, focus([]));
    assert.equal(standardNoGoal.coachStatusLabel, 'هر چهار پایه انجام شد.');
    const standardMission = computeDailyProperties(day(today, all), today, focus(['h1']));
    assert.equal(standardMission.coachStatusLabel, 'حالا نوبت مأموریت امروز است.');
    const mastery = computeDailyProperties(day(today, all), today, focus(['h1'], ['h1']));
    assert.equal(mastery.isMastery, true);
    assert.equal(mastery.coachStatusLabel, 'پایه و هدف هم‌راستا شدند.');
    assert.doesNotMatch(
      [none, two, standardNoGoal, standardMission, mastery].map((c) => c.coachStatusLabel).join(' '),
      /[۰-۹]+\s*\/\s*[۰-۹]+|امتیاز/
    );
  });

  it('the hero has one title per state and a 4-step bar; the score header is gone', () => {
    const hero = read('src/features/battlefield/components/DayStatusHero.tsx');
    assert.match(hero, /روز پیشرو/);
    assert.match(hero, /روز استاندارد/);
    assert.match(hero, /segments=\{PILLAR_COUNT\}/);
    assert.doesNotMatch(view, /BattlefieldScoreHeader|score10|\/ ?۱۰/);
  });

  it('the horizon SVG ids are unique per instance (useId, in the one shared scene)', () => {
    const horizon = read('src/features/battlefield/components/DayHorizon.tsx');
    const scene = read('src/shared/components/scene/Landscape.tsx');
    assert.match(horizon, /<Landscape\b/);
    for (const src of [horizon, scene, read('src/shared/components/scene/SeasonTrail.tsx')]) {
      assert.doesNotMatch(src, /\sid="[a-z-]+"/);
    }
    assert.match(scene, /useId\(\)/);
    // Signature moment: one halo when the user's own tap lifts the day a tier; never on load or a
    // day switch (no recent tap), never on the way down, never under reduced motion.
    assert.match(horizon, /if \(!reduced && byUser && order\[tier\] > order\[previousTier\.current\]\) setHalo/);
    assert.match(view, /lastActionAt=\{lastTierActionAt\}/);
    assert.doesNotMatch(horizon, /repeat:\s*Infinity/);
  });

  it('the day note folds to one row and keeps its draft', () => {
    assert.match(view, /<Disclosure\s+id="battlefield-daily-notes-toggle"/);
    assert.match(view, /writeNamespacedDraft\(ownerId, `daily-notes:\$\{selectedDate\}`/);
  });

  it('keys 1–4 tick the pillars, only outside text fields and without modifiers', () => {
    const ev = (code: string, over: Record<string, unknown> = {}) => ({
      code, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, target: null, ...over,
    }) as Parameters<typeof resolvePillarShortcut>[0];
    assert.equal(resolvePillarShortcut(ev('Digit1')), 'wakeUp');
    assert.equal(resolvePillarShortcut(ev('Numpad4')), 'journal');
    assert.equal(resolvePillarShortcut(ev('Digit5')), null);
    assert.equal(resolvePillarShortcut(ev('Digit2', { ctrlKey: true })), null);
    assert.equal(resolvePillarShortcut(ev('Digit2', { repeat: true })), null);
    assert.match(view, /if \(isAnyOverlayOpen\(\)\) return;\s*const pillarKey = resolvePillarShortcut/);
  });
});

describe('2.2 today’s goal steps and today’s mission', () => {
  it('the mission row leads, carries the amber badge, and is picked in one tap', () => {
    assert.match(goalsToday, /featured=\{isMission\}/);
    assert.match(goalsToday, /<Badge intent="reward" data-testid="goal-today-mission-badge">/);
    assert.match(goalsToday, /data-testid="goal-today-pin-star"/);
    assert.match(goalsToday, /testId: 'goal-today-pin'/);
  });

  it('a choice appears only when there is more than one due step', () => {
    assert.match(goalsToday, /const canPin = Boolean\(onPinMission\) && !isLocked && items\.length > 1;/);
  });

  it('picking writes focusGoalHabitId through the normal day write (offline queue)', () => {
    assert.match(view, /focusGoalHabitId: habit\.id/);
    assert.match(view, /onPinMission=\{\s*isPillarsLocked\s*\? undefined\s*: \(habit\) => \{\s*markTierAction\(\);\s*pinMission\(habit\);/);
  });

  it('with no goal, one calm line invites the first goal', () => {
    assert.match(goalsToday, /برای فعال شدن مأموریت امروز، /);
    assert.match(goalsToday, /یک هدف برای این فصل تعریف کن\./);
  });
});

describe('2.3 yesterday in place and the season end', () => {
  it('yesterday’s forgotten pillars are ticked inside its card, labelled late', () => {
    const card = read('src/features/autopsy/MissedDayReviewCard.tsx');
    assert.match(card, /meta=\{pillars \? LATE_LOG_LABEL_FA : countLabel\}/);
    assert.equal((view.match(/pillars=\{yesterdayPillars\}/g) || []).length, 2);
    assert.match(view, /idPrefix="battlefield-yesterday-pillar"/);
  });

  it('the season-end card names the next step without blocking today', () => {
    const card = read('src/features/reviews/CycleEndDueCard.tsx');
    assert.match(card, /ثبت امروز باز است/);
  });
});

it('weekly review due card is calm: summary + one action; the decision opens in place and a draft opens it at once', () => {
  const src = read('src/features/reviews/WeeklyReviewCard.tsx');
  assert.match(src, /id="weekly-review-open"/);
  assert.match(src, /useState\(\(\) => note\.trim\(\)\.length > 0 \|\| noteConflict !== null\)/);
  assert.match(src, /id="weekly-review-decision"/);
});
