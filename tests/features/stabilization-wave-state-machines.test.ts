/**
 * Owner wave 2026-12-15 («تثبیت پیش از آزمون زنده»), Part 1 items 1–6:
 * state machines, data honesty and UX friction. Pure rules + source contracts.
 */
import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildGoalTracks,
  dueGoalsForHabitOn,
  goalHabitDayKind,
  isHabitArchivedOn,
  nextHabitArchiveState,
  summarizeGoalTracks,
} from '../../shared/engine/goalsEngine';
import { applyCheckinIntent, reconcileCheckin } from '../../src/features/goals/goalCheckinState';
import { isDateBeforeCycleStart } from '../../shared/engine/cycleDayRange';
import type { GoalCheckin } from '../../shared/types';

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');

const goal = { id: 'g1', startDate: '2026-03-01', endDate: '2026-03-31', status: 'active' };
const link = { goalId: 'g1', goalHabitId: 'h1', countFrom: '2026-03-01', unlinkedAt: null, unlinkedOn: null, pastPeriods: [] };
const done = (date: string) => ({ goalHabitId: 'h1', date, state: 'done' });

function counts(habit: Record<string, unknown>, checkins: ReturnType<typeof done>[], today: string) {
  const ctx = { habits: [{ id: 'h1', daysOfWeek: [0, 1, 2, 3, 4, 5, 6], ...habit }], checkins, links: [link] };
  return summarizeGoalTracks(goal, buildGoalTracks(goal, ctx as any, today), today);
}

describe('item 1 — archiving a goal habit never rewrites its past', () => {
  it('archive opens a period from today; days before still count for the goal', () => {
    const archived = nextHabitArchiveState({ archivedAt: null }, true, '2026-03-05', '2026-03-05T08:00:00.000Z')!;
    assert.deepEqual(archived.archivedPeriods, [{ from: '2026-03-05', untilExclusive: null }]);
    const c = counts(archived, [done('2026-03-01'), done('2026-03-02')], '2026-03-10');
    // 1–4 March expected (2 done, 2 unlogged); 5–10 March archived → not expected.
    assert.deepEqual(c, { expected: 4, done: 2, missed: 0, unlogged: 2 });
  });

  it('before this fix the whole history vanished (regression guard)', () => {
    const c = counts({ archivedAt: '2026-03-05T08:00:00.000Z', archivedPeriods: [{ from: '2026-03-05', untilExclusive: null }] }, [done('2026-03-01')], '2026-03-10');
    assert.ok(c.done === 1 && c.expected === 4);
  });

  it('restore on a later day closes the period: no false «ثبت‌نشده» gap', () => {
    const archived = nextHabitArchiveState({ archivedAt: null }, true, '2026-03-05', 'x')!;
    const restored = nextHabitArchiveState(archived, false, '2026-03-08', 'y')!;
    assert.equal(restored.archivedAt, null);
    assert.deepEqual(restored.archivedPeriods, [{ from: '2026-03-05', untilExclusive: '2026-03-08' }]);
    const c = counts(restored, [], '2026-03-09');
    // 1–4 and 8 March expected; 5–7 archived; today (9) open → not counted.
    assert.equal(c.expected, 5);
    assert.equal(isHabitArchivedOn(restored, '2026-03-06'), true);
    assert.equal(isHabitArchivedOn(restored, '2026-03-08'), false);
  });

  it('archive + restore the same day (Undo) leaves no trace', () => {
    const archived = nextHabitArchiveState({ archivedAt: null }, true, '2026-03-05', 'x')!;
    const restored = nextHabitArchiveState(archived, false, '2026-03-05', 'y')!;
    assert.deepEqual(restored.archivedPeriods, []);
  });

  it('due / day kind follow the archive day; no-op when the state does not change', () => {
    const habit = { id: 'h1', daysOfWeek: null, archivedAt: 'x', archivedPeriods: [{ from: '2026-03-05', untilExclusive: null }] };
    assert.equal(dueGoalsForHabitOn(habit, [link], [goal], '2026-03-04').length, 1);
    assert.equal(dueGoalsForHabitOn(habit, [link], [goal], '2026-03-05').length, 0);
    assert.equal(goalHabitDayKind(habit, '2026-03-04', [], '2026-03-10', 'h1'), 'unlogged');
    assert.equal(goalHabitDayKind(habit, '2026-03-06', [], '2026-03-10', 'h1'), 'off');
    assert.equal(nextHabitArchiveState(habit, true, '2026-03-06', 'z'), null);
  });

  it('a stale open period without archivedAt is ignored (archivedAt is the state)', () => {
    assert.equal(isHabitArchivedOn({ archivedAt: null, archivedPeriods: [{ from: '2026-03-05', untilExclusive: null }] }, '2026-03-06'), false);
  });

  it('client, wire and server carry archivedPeriods (one engine rule, shape-checked at the boundary)', () => {
    assert.match(read('src/app/useAppGoalsOrchestration.ts'), /nextHabitArchiveState\(/);
    assert.match(read('src/features/goals/goalsMutations.ts'), /apiBody\.archivedPeriods = patch\.archivedPeriods/);
    assert.match(read('src/sync/offlineQueue/replay.ts'), /archivedPeriods: p\.archivedPeriods/);
    assert.match(read('server/utils/validation.ts'), /archivedPeriods: z/);
    assert.match(read('prisma/schema.prisma'), /archivedPeriods\s+Json\s+@default\("\[\]"\)/);
  });
});

describe('item 2 — «ادامه / تنظیم مسیر» closes the old goal only after the new one is saved', () => {
  const src = read('src/app/useAppGoalsOrchestration.ts');
  const decide = src.slice(src.indexOf('const handleGoalEndDecide'), src.indexOf('return {', src.indexOf('const handleGoalEndDecide')));
  const create = src.slice(src.indexOf('const handleCreateGoal'), src.indexOf('const handleUpdateGoal'));

  it('the decision itself writes nothing for continue/adjust (cancel = no change)', () => {
    const branch = decide.slice(decide.indexOf("decision === 'continue' || decision === 'adjust'"));
    assert.doesNotMatch(branch, /handleUpdateGoal\(/);
    assert.match(decide, /if \(decision === 'complete' \|\| decision === 'stop'\) \{\s*await handleCreateReview/);
    assert.match(branch, /continues: \{ goalId: goal\.id, decision, note \}/);
  });

  it('saving the new goal then saves the review and completes the predecessor', () => {
    const afterCreate = create.slice(create.indexOf('createGoalRemote('));
    assert.match(afterCreate, /result\.continues/);
    assert.match(afterCreate, /scope: 'goal_end'/);
    assert.match(afterCreate, /status: 'completed'/);
    assert.match(read('src/features/goals/CreateGoalFlow.tsx'), /continues: continueFrom\?\.continues \?\? null/);
  });
});

describe('item 3 — optimistic goal check-ins and «نشد» → «ثبت‌نشده»', () => {
  const base: GoalCheckin[] = [{ id: 'c1', goalHabitId: 'h1', date: '2026-03-01', state: 'missed', revision: 2 }];

  it('the tap changes local state at once (done / missed / clear)', () => {
    const doneNow = applyCheckinIntent(base, 'h1', '2026-03-01', 'done', 'new');
    assert.equal(doneNow[0].state, 'done');
    assert.equal(doneNow[0].id, 'c1', 'an existing row keeps its id');
    assert.equal(doneNow[0].revision, 3);
    assert.deepEqual(applyCheckinIntent(base, 'h1', '2026-03-01', 'clear', 'x'), []);
    assert.equal(applyCheckinIntent([], 'h1', '2026-03-02', 'missed', 'n1')[0].id, 'n1');
  });

  it('a late server reply never overwrites a newer tap', () => {
    const local = applyCheckinIntent(base, 'h1', '2026-03-01', 'done', 'x');
    const synced = reconcileCheckin(local, { id: 'c1', goalHabitId: 'h1', date: '2026-03-01', state: 'done', revision: 3, isSynced: true });
    assert.equal(synced[0].isSynced, true);
    const cleared = applyCheckinIntent(local, 'h1', '2026-03-01', 'clear', 'x');
    assert.deepEqual(reconcileCheckin(cleared, { id: 'c1', goalHabitId: 'h1', date: '2026-03-01', state: 'done' }), []);
  });

  it('orchestration sets state before awaiting the network; the «⋯» menu offers «ثبت‌نشده» on a missed day', () => {
    const src = read('src/app/useAppGoalsOrchestration.ts');
    const commit = src.slice(src.indexOf('const commitGoalCheckin'), src.indexOf('const handleToggleGoalHabitDone'));
    assert.ok(commit.indexOf('setGoalCheckins(optimistic)') < commit.indexOf('await '), 'optimistic first');
    const block = read('src/features/goals/GoalsTodayBlock.tsx');
    // ADR-039: the «⋯» items are built per row; nothing while locked.
    assert.match(block, /if \(!isLocked\) \{\s*if \(isMissed\) \{\s*if \(onClearMissed\)/);
    assert.match(block, /label: 'ثبت‌نشده'[\s\S]*?onClearMissed\(habit, selectedDate\)/);
    assert.match(block, /\} else if \(kind === 'unlogged'\) \{[\s\S]*?label: 'نشد'/);
    assert.match(block, /menu\.length > 0 \?/);
  });
});

describe('item 4 — early-end promise matches the state machine', () => {
  it('says a new cycle made now starts tomorrow (one day = one cycle)', () => {
    const src = read('src/features/reviews/EarlyEndConfirmDialog.tsx');
    assert.match(src, /از فردا شروع می‌شود/);
    assert.doesNotMatch(src, /بلافاصله/);
  });
});

describe('item 5 — home pillars locked before the cycle start; goals stay loggable', () => {
  it('one rule for UI and server', () => {
    assert.equal(isDateBeforeCycleStart({ startDate: '2026-03-10' }, '2026-03-09'), true);
    assert.equal(isDateBeforeCycleStart({ startDate: '2026-03-10' }, '2026-03-10'), false);
    assert.equal(isDateBeforeCycleStart(null, '2026-03-09'), false);
    assert.match(read('server/db/logs.ts'), /assertLogInsideCycleStart\(parentCycle, data\.date\)/);
    assert.match(read('server/routes/logs.routes.ts'), /code: 'LOG_BEFORE_CYCLE_START'/);
  });

  it('battlefield: honest lock banner; goals block locks only the future and closed days; no-cycle view has a day navigator', () => {
    const bf = readBattlefieldSource();
    assert.match(bf, /id="battlefield-before-start-banner"/);
    assert.match(bf, /isLocked=\{isFuture \|\| isFactsClosed\}/);
    const noCycle = bf.slice(bf.indexOf('if (!currentCycle || !metrics)'), bf.indexOf('const isAfterCycleEnd'));
    assert.match(noCycle, /<BattlefieldDayNavigator/);
    assert.match(noCycle, /selectedDate=\{selectedDate\}/);
    assert.match(noCycle, /onJumpToToday=/);
    const nav = read('src/features/battlefield/components/BattlefieldDayNavigator.tsx');
    assert.match(nav, /battlefield-navigator-jump-today-btn/);
    assert.match(nav, /پرش به روز جاری/);
  });
});

describe('item 6 — at most one return card on the battlefield', () => {
  it('«حرکت بعدی» is folded inside the missed-day card, not a second card', () => {
    const bf = readBattlefieldSource();
    assert.equal((bf.match(/<NextMoveCard/g) || []).length, 1);
    assert.equal((bf.match(/nextMove=\{nextMoveSlot\}/g) || []).length, 2);
    const card = read('src/features/autopsy/MissedDayReviewCard.tsx');
    // ADR-033: the fold is the shared Disclosure (aria-expanded lives there).
    assert.match(card, /<Disclosure[\s\S]*summary="یک حرکت کوتاه برای امروز \(اختیاری\)"/);
    assert.match(read('src/shared/components/layout/Disclosure.tsx'), /aria-expanded=\{open\}/);
  });
});
