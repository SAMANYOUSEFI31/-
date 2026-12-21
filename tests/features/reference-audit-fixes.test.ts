/**
 * Fixes found while writing the product reference (docs/reference/09 §2, D1–D9).
 * Owner-delegated decisions (owner-decisions.md, row 20).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pickDefaultCycleId } from '../../shared/engine/cycleSelection';
import {
  isGoalEndSnoozed,
  parseGoalEndSnoozes,
  snoozeGoalEnd,
} from '../../src/features/battlefield/dueQueue';
import { GOAL_END_REVIEW_COPY } from '../../shared/config/reviewStrategicTurnCopy';
import { readAppShellSource } from '../contracts/appShellSource';

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');

const cyc = (id: string, startDate: string, endDate: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `چرخه ${id}`,
  startDate,
  endDate,
  isArchived: false,
  lengthDays: 90,
  ...extra,
});

describe('D1 default cycle = the live one, not the oldest', () => {
  const today = '2026-06-10';
  it('prefers the real cycle covering today over an older archived one', () => {
    const cycles = [
      cyc('old', '2026-01-01', '2026-03-31', { isArchived: true }),
      cyc('live', '2026-04-01', '2026-06-29'),
    ];
    assert.equal(pickDefaultCycleId(cycles, today), 'live');
  });
  it('an ended cycle still awaiting its review comes before an upcoming one', () => {
    const cycles = [cyc('next', '2026-07-01', '2026-09-28'), cyc('ended', '2026-03-01', '2026-05-29')];
    assert.equal(pickDefaultCycleId(cycles, today), 'ended');
  });
  it('upcoming when nothing covers today and nothing awaits review', () => {
    const cycles = [cyc('a', '2026-01-01', '2026-03-31', { isArchived: true }), cyc('next', '2026-07-01', '2026-09-28')];
    assert.equal(pickDefaultCycleId(cycles, today), 'next');
  });
  it('only archived cycles: the most recent', () => {
    const cycles = [
      cyc('a', '2026-01-01', '2026-03-31', { isArchived: true }),
      cyc('b', '2026-04-01', '2026-05-01', { isArchived: true }),
    ];
    assert.equal(pickDefaultCycleId(cycles, today), 'b');
  });
  it('the sample never wins over a real cycle, and is used when it is the only one', () => {
    const sample = cyc('cycle-1', '2026-05-15', '2026-08-12');
    assert.equal(pickDefaultCycleId([sample, cyc('r', '2026-01-01', '2026-03-31', { isArchived: true })], today), 'r');
    assert.equal(pickDefaultCycleId([sample], today), 'cycle-1');
    assert.equal(pickDefaultCycleId([], today), '');
  });
  it('is wired at boot, after sync and after deleting the viewed cycle', () => {
    assert.match(readAppShellSource(), /useState<string>\(\(\) => pickDefaultCycleId\(/);
    assert.match(readAppShellSource(), /setActiveCycleId\(pickDefaultCycleId\(remainingCycles, today\)/);
    assert.match(read('src/sync/storageUtils.ts'), /pickDefaultCycleId\(apiCycles/);
    assert.match(read('src/sync/storageUtils.ts'), /pickDefaultCycleId\(\s*loadedState\.cycles/);
    assert.match(read('src/sync/syncReconciliation.ts'), /pickDefaultCycleId\(workingCycles/);
  });
});

describe('D2 goal habits do not depend on a live cycle', () => {
  const bf = read('src/features/battlefield/BattlefieldView.tsx');
  it('no-cycle state still shows today\'s goal habits and a due goal-end review', () => {
    const empty = bf.slice(bf.indexOf('if (!currentCycle || !metrics) {'), bf.indexOf('const isAfterCycleEnd'));
    assert.match(empty, /<CompactEmptyCycleState/);
    assert.match(empty, /<GoalEndReviewCard/);
    assert.match(empty, /<GoalsTodayBlock/);
  });
});

describe('D3 goal-end «بعداً» = 24 hours, not forever', () => {
  const now = Date.parse('2026-06-10T08:00:00Z');
  it('hides for 24 hours, then comes back', () => {
    const s = snoozeGoalEnd({}, 'g1', now);
    assert.equal(isGoalEndSnoozed(s, 'g1', now + 23 * 3600e3), true);
    assert.equal(isGoalEndSnoozed(s, 'g1', now + 25 * 3600e3), false);
    assert.equal(isGoalEndSnoozed(s, 'g2', now), false);
  });
  it('drops expired entries and ignores junk', () => {
    const s = snoozeGoalEnd({ old: '2020-01-01T00:00:00Z' }, 'g1', now);
    assert.deepEqual(Object.keys(s), ['g1']);
    assert.deepEqual(parseGoalEndSnoozes('["g1"]'), {});
    assert.deepEqual(parseGoalEndSnoozes('{"g1":"nope"}'), {});
    assert.deepEqual(parseGoalEndSnoozes(null), {});
  });
});

describe('D4 goal-end «تنظیم مسیر» opens a new pre-filled period (no dead end)', () => {
  const src = read('src/app/useAppGoalsOrchestration.ts');
  it('closes the period and pre-fills title/why for adjust', () => {
    assert.match(src, /decision === 'continue' \|\| decision === 'adjust'/);
    assert.match(src, /title: keep \? goal\.title : ''/);
  });
  it('copy says what happens', () => {
    assert.match(GOAL_END_REVIEW_COPY.adjust.explanationFa, /بازهٔ تازه/);
  });
});

describe('D5–D6 archiving a goal or a habit gets Undo', () => {
  it('goal archive shows Undo that restores the previous status', () => {
    const src = read('src/features/goals/GoalsView.tsx');
    assert.match(src, /undo\.show\(`«\$\{g\.title\}» بایگانی شد\.`/);
    assert.match(src, /onUpdateGoal\(latest, \{ status: previousStatus \}\)/);
  });
  it('habit archive shows Undo that clears archivedAt', () => {
    const src = read('src/features/goals/GoalDetailView.tsx');
    assert.match(src, /onClick=\{\(\) => archiveHabit\(h\)\}/);
    assert.match(src, /onUpdateHabit\(latest, \{ archivedAt: null \}\)/);
  });
});

describe('D7 unlogged-day card', () => {
  const bf = read('src/features/battlefield/BattlefieldView.tsx');
  const block = bf.slice(bf.indexOf('variant="unlogged"'), bf.indexOf('<WeeklyReviewCard'));
  it('«انجام دادم، ثبت نکردم» only goes to that day (no autopsy)', () => {
    assert.doesNotMatch(block, /onOpenAutopsy/);
    assert.match(block, /onSelectDate\(log\.date\)/);
  });
  it('«نبودم» / «بعداً» are remembered for the day', () => {
    assert.match(block, /onMarkAbsent=\{dismissUnloggedReview\}/);
    assert.match(bf, /rememberMissedDayReviewDismissal\(unloggedDismissKey/);
  });
});

describe('D9 one path for permanent cycle delete', () => {
  it('the header menu gets no delete handler', () => {
    const app = readAppShellSource();
    const nav = app.slice(app.indexOf('<Navbar'), app.indexOf('/>', app.indexOf('<Navbar')));
    assert.doesNotMatch(nav, /onDeleteCycle=/);
  });
});

describe('D10 → ADR-038 inherited streak across a breather of up to three days', async () => {
  const { resolveInheritedStreakForStart } = await import('../../shared/engine/bushidoCalculations');
  const prev = { ...cyc('p', '2026-03-01', '2026-03-03'), lengthDays: 30, inheritedStreak: 4, rules: [], reportRead: true, targetTheme: 'x', meaningSource: 'user' } as any;
  const full = (date: string) => ({
    id: `l-${date}`, cycleId: 'p', date,
    wakeUp: true, workout: true, study: true, journal: true,
  });
  const logs = ['2026-03-01', '2026-03-02', '2026-03-03'].map(full) as any[];
  it('next-day start inherits prior + this cycle', () => {
    assert.equal(resolveInheritedStreakForStart([prev], logs, '2026-03-04', '2026-03-04'), 7);
  });
  it('a start on the second or third day after the end still inherits it', () => {
    assert.equal(resolveInheritedStreakForStart([prev], logs, '2026-03-05', '2026-03-05'), 7);
    assert.equal(resolveInheritedStreakForStart([prev], logs, '2026-03-06', '2026-03-06'), 7);
  });
  it('a start on the fourth day after the end breaks it', () => {
    assert.equal(resolveInheritedStreakForStart([prev], logs, '2026-03-07', '2026-03-07'), 0);
  });
  it('no earlier cycle → 0', () => {
    assert.equal(resolveInheritedStreakForStart([], [], '2026-03-04', '2026-03-04'), 0);
  });
});

describe('D11 create-goal form never saves under a parent it does not show', () => {
  const src = read('src/features/goals/CreateGoalFlow.tsx');
  it('parent is kept only while it is offered', () => {
    assert.match(src, /effectiveParentId = rootParents\.some\(\(g\) => g\.id === parentId\) \? parentId : ''/);
    assert.match(src, /value=\{effectiveParentId\}/);
    assert.doesNotMatch(src, /parentId: hierarchyOn && parentId \? parentId : null/);
  });
});

describe('D12 archived goals stay reachable and restorable', () => {
  const list = read('src/features/goals/GoalsView.tsx');
  const detail = read('src/features/goals/GoalDetailView.tsx');
  it('list has a collapsed «بایگانی‌شده» section', () => {
    assert.match(list, /id="goals-archived"/);
    assert.match(list, /بایگانی‌شده \(/);
  });
  it('restore: ended range → completed (no second end review), running → active, with Undo', () => {
    assert.match(list, /status: g\.endDate < today \? 'completed' : 'active'/);
    assert.match(list, /بازگردانده شد/);
    assert.match(detail, /onRestoreGoal\(goal\)/);
  });
  it('archived goal habits are listed there too and restore with Undo', () => {
    assert.match(list, /onUpdateHabit\(h, \{ archivedAt: null \}\)/);
  });
  it('a child of an unlisted parent is its own row, not hidden', () => {
    assert.match(list, /!g\.parentId \|\| !hierarchyOn \|\| !listed\.has\(g\.parentId\)/);
  });
});

describe('D13 next-move card closes on accept or dismiss, keeps no text copy', () => {
  const src = read('src/features/battlefield/BattlefieldView.tsx');
  it('both buttons close it for the day', () => {
    // Owner wave 2026-12-15 item 6: embedded inside the missed-day card.
    assert.match(src, /!isNextMoveClosed \? \(\s*<NextMoveCard\s*embedded\s*onDismiss=/);
    assert.match(src, /setNextMoveClosedOn\(logicalToday\)/);
  });
  it('localStorage keeps only a flag', () => {
    assert.match(src, /safeSetLocalStorage\(nextMoveKey, '1'\)/);
    assert.doesNotMatch(src, /JSON\.stringify\(\{ move, contextId/);
  });
});
