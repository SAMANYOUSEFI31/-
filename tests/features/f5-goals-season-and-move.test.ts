/**
 * Wave F5 (ADR-046 §6, ADR-047 §6): moving a one-step goal under another one without losing any
 * day, and the Goals tab that offers a season before the form, not after it.
 * The write path runs for real: the hook is rendered once on the server to get its handlers and
 * `fetch` is the only stub.
 */
import { describe, it, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Cycle, Goal, GoalCheckin, GoalHabit, GoalHabitLink, UserProfile } from '../../shared/types.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';
import {
  goalLinkedSummary,
  nextLinkStateOnLink,
  nextLinkStateOnUnlink,
  type LinkStateFields,
} from '../../shared/engine/goalsEngine.js';
import { buildGoalFocusLookup, dueGoalHabitIdsOn } from '../../shared/engine/dayFocus.js';
import { openLogicalTodayDate } from '../../src/shared/utils/logicalDayLock.js';
import { useAppGoalsOrchestration } from '../../src/app/useAppGoalsOrchestration.js';
import { goalSeasonOffer } from '../../src/app/passGateClient.js';
import { stepMoveOf } from '../../src/features/goals/missionGoal.js';
import { GoalsTodayBlock } from '../../src/features/goals/GoalsTodayBlock.js';
import { GoalsView } from '../../src/features/goals/GoalsView.js';
import { clearAllReplayLocks, enqueueOfflineMutation, getOfflineQueue } from '../../src/sync/offlineQueueUtils.js';

const OWNER = 'usr_f5';
const TODAY = openLogicalTodayDate(4);
const day = (n: number) => addDaysToDate(TODAY, n);

const goal = (id: string, patch: Partial<Goal> = {}): Goal =>
  ({ id, title: id, status: 'active', startDate: day(-10), endDate: day(50), revision: 1, ...patch }) as Goal;
const habit = (id: string, patch: Partial<GoalHabit> = {}): GoalHabit =>
  ({ id, title: id, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], revision: 1, ...patch }) as GoalHabit;
const link = (goalId: string, goalHabitId: string, countFrom = day(-10)): GoalHabitLink =>
  ({ goalId, goalHabitId, countFrom, unlinkedAt: null, unlinkedOn: null, pastPeriods: [] }) as unknown as GoalHabitLink;
const done = (goalHabitId: string, date: string): GoalCheckin =>
  ({ id: `${goalHabitId}-${date}`, goalHabitId, date, state: 'done', revision: 1 }) as GoalCheckin;

/** The links and the archived source as «بردن زیر هدف دیگر» leaves them. */
function movedState(checkins: GoalCheckin[]) {
  const before = { goals: [goal('small'), goal('big')], habits: [habit('step')], links: [link('small', 'step')], checkins };
  const small = before.links[0] as unknown as LinkStateFields;
  return {
    before,
    after: {
      ...before,
      goals: [goal('small', { status: 'archived' }), goal('big')],
      links: [
        { ...before.links[0], ...nextLinkStateOnUnlink(small, TODAY, `${TODAY}T08:00:00.000Z`)! },
        { goalId: 'big', goalHabitId: 'step', ...nextLinkStateOnLink(null, TODAY)! },
      ] as GoalHabitLink[],
    },
  };
}

describe('F5: which goal can move, and where', () => {
  const ctx = { habits: [habit('step')], links: [link('small', 'step')], pillarLinks: [] };
  const goals = [goal('small'), goal('big')];

  it('a running one-step goal is offered the other running goals only', () => {
    const all = [...goals, goal('over', { endDate: day(-1) }), goal('later', { startDate: day(1) }), goal('put-away', { status: 'archived' })];
    const move = stepMoveOf(all[0], all, ctx, TODAY);
    assert.equal(move?.habit.id, 'step');
    assert.deepEqual(move?.targets.map((g) => g.id), ['big']);
  });

  it('anything richer, or nowhere to go, is not offered', () => {
    const offered = (over: Partial<Parameters<typeof stepMoveOf>[2]>, list = goals) => stepMoveOf(list[0], list, { ...ctx, ...over }, TODAY);
    assert.equal(offered({}, [goals[0]]), null, 'no other goal');
    assert.equal(offered({ links: [] }), null, 'no step');
    assert.equal(offered({ habits: [habit('step'), habit('two')], links: [...ctx.links, link('small', 'two')] }), null, 'two steps');
    assert.equal(offered({ pillarLinks: [{ goalId: 'small', pillarKey: 'workout', countFrom: TODAY }] }), null, 'a pillar');
    assert.equal(offered({}, [goals[0], goal('kid', { parentId: 'small' })]), null, 'it has a child');
    assert.equal(offered({}, [goal('small', { parentId: 'big' }), goals[1]]), null, 'it already sits under a goal');
    assert.equal(offered({}, [goal('small', { endDate: day(-1) }), goals[1]]), null, 'ended: its own review decides');
  });
});

describe('F5: no day is lost or counted twice', () => {
  it('earlier days stay with the old goal and today counts once, for the new one', () => {
    const { before, after } = movedState([done('step', day(-3)), done('step', day(-1)), done('step', TODAY)]);
    const count = (s: typeof before, id: string) => goalLinkedSummary(s.goals.find((g) => g.id === id)!, s, TODAY);
    assert.deepEqual(count(before, 'small'), { expected: 11, done: 3, missed: 0, unlogged: 8 });
    assert.deepEqual(count(after, 'small'), { expected: 10, done: 2, missed: 0, unlogged: 8 });
    assert.deepEqual(count(after, 'big'), { expected: 1, done: 1, missed: 0, unlogged: 0 });
  });

  it('the mission of every day, past and today, is what it was', () => {
    const { before, after } = movedState([done('step', day(-1)), done('step', TODAY)]);
    for (let n = -12; n <= 0; n += 1) {
      const was = buildGoalFocusLookup(before, TODAY)(day(n));
      assert.deepEqual(buildGoalFocusLookup(after, TODAY)(day(n)), was, day(n));
    }
  });

  it('yesterday can still be logged after the move: the Battlefield lists the day’s own step', () => {
    const { after } = movedState([]);
    assert.deepEqual(dueGoalHabitIdsOn(after, day(-1), TODAY), ['step']);
    const html = (selectedDate: string) =>
      renderToStaticMarkup(
        React.createElement(GoalsTodayBlock, { ...after, selectedDate, today: TODAY, onToggleDone() {}, onMarkMissed() {} })
      );
    assert.match(html(day(-1)), /small/);
    assert.match(html(TODAY), /big/);
    assert.doesNotMatch(html(TODAY), /small/);
  });
});

describe('F5: the write path', () => {
  const storage: Record<string, string> = {};
  const localStorage = {
    getItem: (k: string) => storage[k] ?? null,
    setItem: (k: string, v: string) => { storage[k] = String(v); },
    removeItem: (k: string) => { delete storage[k]; },
    clear: () => { for (const k in storage) delete storage[k]; },
    get length() { return Object.keys(storage).length; },
    key: (i: number) => Object.keys(storage)[i] ?? null,
  };
  const g = globalThis as any;
  const keys = ['window', 'localStorage', 'navigator', 'fetch'] as const;
  const original = keys.map((k) => [k, Object.getOwnPropertyDescriptor(g, k)] as const);
  let calls: Array<{ method: string; path: string; body: any }> = [];
  let revision = 1;

  const setOnline = (onLine: boolean) =>
    Object.defineProperty(g, 'navigator', { value: { onLine }, configurable: true, writable: true });

  before(() => {
    g.window = { localStorage, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true };
    Object.defineProperty(g, 'localStorage', { value: localStorage, configurable: true, writable: true });
  });
  after(() => {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(g, key, descriptor);
      else delete g[key];
    }
  });
  beforeEach(() => {
    localStorage.clear();
    clearAllReplayLocks();
    setOnline(true);
    calls = [];
    revision = 1;
    g.fetch = async (url: unknown, init: any = {}) => {
      const body = init.body ? JSON.parse(init.body) : null;
      calls.push({ method: init.method, path: String(url), body });
      const reply = String(url).startsWith('/api/goals/') ? { status: body.status, revision: ++revision } : {};
      return new Response(JSON.stringify(reply), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
  });

  function goalActions() {
    let actions!: ReturnType<typeof useAppGoalsOrchestration>;
    const Harness = () => {
      actions = useAppGoalsOrchestration({ ownerId: OWNER, authToken: 'token', navigateTab() {}, getToday: () => TODAY });
      return null;
    };
    renderToStaticMarkup(React.createElement(Harness));
    return actions;
  }
  const settle = async () => { for (let i = 0; i < 30; i += 1) await new Promise((r) => setImmediate(r)); };
  const wire = () => calls.map((c) => `${c.method} ${c.path} ${c.body.goalId ?? c.body.status}`);

  it('links, unlinks, archives; Undo reverses all three with the fresh revision', async () => {
    const app = goalActions();
    await app.goalLinkActions.onLinkHabit(goal('small'), 'step');
    calls = [];
    const undo = app.goalLinkActions.onMoveStep(goal('small'), 'step', goal('big'));
    await settle();
    assert.deepEqual(wire(), [
      'PUT /api/goal-habit-links big',
      'POST /api/goal-habit-links/unlink small',
      'PATCH /api/goals/small archived',
    ]);
    calls = [];
    undo();
    undo();
    await settle();
    assert.deepEqual(wire(), [
      'PUT /api/goal-habit-links small',
      'POST /api/goal-habit-links/unlink big',
      'PATCH /api/goals/small active',
    ]);
    assert.equal(calls[2].body.expectedRevision, 2);
  });

  it('a step the target already had stays there after Undo', async () => {
    const app = goalActions();
    await app.goalLinkActions.onLinkHabit(goal('small'), 'step');
    await app.goalLinkActions.onLinkHabit(goal('big'), 'step');
    calls = [];
    app.goalLinkActions.onMoveStep(goal('small'), 'step', goal('big'))();
    await settle();
    assert.ok(wire().every((w) => !w.includes(' big')), wire().join('\n'));
  });

  it('Undo of a plain link reaches the server (it ran on a stale list before)', async () => {
    const app = goalActions();
    await app.goalLinkActions.onLinkHabit(goal('big'), 'step');
    await app.goalLinkActions.onUnlinkHabit(goal('big'), 'step');
    await app.goalLinkActions.onLinkPillar(goal('big'), 'workout' as any);
    await app.goalLinkActions.onUnlinkPillar(goal('big'), 'workout' as any);
    assert.deepEqual(calls.map((c) => c.path), [
      '/api/goal-habit-links', '/api/goal-habit-links/unlink', '/api/goal-pillar-links', '/api/goal-pillar-links/unlink',
    ]);
  });

  it('offline: a goal, its step and its tick made on this device all survive the move', async () => {
    setOnline(false);
    const app = goalActions();
    enqueueOfflineMutation(OWNER, { type: 'CREATE_GOAL', payload: { id: 'small', title: 'small', startDate: TODAY, endDate: day(50) } });
    enqueueOfflineMutation(OWNER, { type: 'CREATE_GOAL_HABIT', payload: { id: 'step', goalId: 'small', title: 'step', countFrom: TODAY } });
    enqueueOfflineMutation(OWNER, { type: 'UPSERT_GOAL_CHECKIN', payload: { goalHabitId: 'step', date: TODAY, state: 'done' } });
    app.goalLinkActions.onMoveStep(goal('small'), 'step', goal('big'));
    await settle();
    const queued = getOfflineQueue(OWNER).map((i) => i.type);
    for (const type of ['CREATE_GOAL', 'CREATE_GOAL_HABIT', 'UPSERT_GOAL_CHECKIN', 'LINK_GOAL_HABIT', 'UPDATE_GOAL']) {
      assert.ok(queued.includes(type as any), `${type} in ${queued}`);
    }
  });

  it('offline: archive then Undo ends as an active goal', async () => {
    setOnline(false);
    const app = goalActions();
    await app.handleArchiveGoal(goal('small'));
    await app.handleUpdateGoal(goal('small', { status: 'archived', revision: 2 }), { status: 'active' });
    const last = getOfflineQueue(OWNER).filter((i) => i.payload?.id === 'small').at(-1);
    assert.equal(last?.type, 'UPDATE_GOAL');
    assert.equal(last?.payload.status, 'active');
  });

  it('offline: detaching keeps a pending link that already counted earlier days', () => {
    enqueueOfflineMutation(OWNER, { type: 'LINK_GOAL_HABIT', payload: { goalId: 'g', goalHabitId: 'h', countFrom: day(-4) } });
    enqueueOfflineMutation(OWNER, { type: 'UNLINK_GOAL_HABIT', payload: { goalId: 'g', goalHabitId: 'h', unlinkedOn: TODAY } });
    assert.deepEqual(getOfflineQueue(OWNER).map((i) => i.type), ['LINK_GOAL_HABIT', 'UNLINK_GOAL_HABIT']);
  });
});

describe('F5: a season before the goal form', () => {
  const NOW = new Date(`${TODAY}T12:00:00.000Z`);
  const profile = (patch: Partial<UserProfile> = {}) => ({ id: OWNER, ...patch }) as UserProfile;
  const season = (startDate: string, endDate: string): Cycle =>
    ({ id: 'real-1', title: 'فصل', startDate, endDate, lengthDays: 90, status: 'active' }) as unknown as Cycle;
  const offer = (p: UserProfile, cycles: Cycle[]) => goalSeasonOffer(p, cycles, TODAY, NOW);

  it('is asked only when a new goal would be refused', () => {
    assert.equal(offer(profile(), [])?.reason, 'season_first');
    assert.equal(offer(profile(), [])?.action, 'season');
    assert.equal(offer(profile(), [season(day(-3), day(26))]), null, 'open');
    assert.equal(offer(profile(), [season(day(5), day(34))]), null, 'on its way');
  });

  it('offers the pass only when a season needs one, and never names it for a free restart', () => {
    const over = season(day(-60), day(-31));
    assert.equal(offer(profile({ freeSeasonEndsOn: day(-31) }), [over])?.action, 'pass');
    const deleted = offer(profile({ freeSeasonEndsOn: day(-31) }), []);
    assert.equal(deleted?.action, 'pass');
    assert.doesNotMatch(deleted!.messageFa, /رایگان/, 'the free month is over');
    const restart = offer(profile({ freeSeasonEndsOn: day(20) }), [season(day(-9), day(-5))]);
    assert.equal(restart?.action, 'season');
    assert.match(restart!.messageFa, /ماه رایگانت تا/);
  });

  const html = (props: Partial<React.ComponentProps<typeof GoalsView>>) =>
    renderToStaticMarkup(
      React.createElement(GoalsView, {
        goals: [], habits: [], checkins: [], reviews: [],
        onCreateGoal() {}, onUpdateGoal() {}, onArchiveGoal() {}, onAddHabit() {}, onUpdateHabit() {},
        ...props,
      })
    );

  it('the tab shows one way forward and no goal button', () => {
    const empty = html({ seasonOffer: offer(profile(), []) });
    assert.match(empty, /اول یک فصل شروع کن/);
    assert.match(empty, /شروع فصل/);
    assert.doesNotMatch(empty, /افزودن هدف/);
    assert.match(html({}), /افزودن هدف/);
  });

  it('a waiting «ادامه» is named, not hidden', () => {
    const page = html({ seasonOffer: offer(profile(), []), continueDraft: { title: 'کتاب' }, goals: [goal('old')] });
    assert.match(page, /«کتاب» منتظر است/);
  });
});
