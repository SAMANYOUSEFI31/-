/**
 * Wave N1 (ADR-041 §3–§5): the season's mission, the one-line field on the Battlefield and the
 * one-page goal form. The write paths run for real: the app hooks are rendered once on the server
 * to get their handlers, `fetch` is the only stub.
 */
import { describe, it, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CreateCycleInput, Cycle, Goal, GoalHabit, GoalHabitLink, UserProfile } from '../../shared/types.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';
import { openLogicalTodayDate } from '../../src/shared/utils/logicalDayLock.js';
import { useAppCycleActions } from '../../src/app/useAppCycleActions.js';
import { useAppGoalsOrchestration } from '../../src/app/useAppGoalsOrchestration.js';
import { addQuickMission, carryMissionToSeasonDraft, createSeasonWithMission } from '../../src/app/useAppMission.js';
import { readCreateCycleDraft, isCreateCycleDraftEmpty } from '../../src/features/cycles/createCycleDraft.js';
import {
  activeSeasonEnd,
  buildMissionGoal,
  continuedMissionOf,
  defaultGoalEnd,
  missionTextIssue,
  quickMissionTarget,
  renewedMissionOf,
} from '../../src/features/goals/missionGoal.js';
import { GoalsTodayBlock } from '../../src/features/goals/GoalsTodayBlock.js';
import { prefillNeedsAdvanced } from '../../src/features/goals/CreateGoalFlow.js';
import {
  clearAllReplayLocks,
  getOfflineQueue,
  replayAccountOfflineQueue,
} from '../../src/sync/offlineQueueUtils.js';

const OWNER = 'usr_n1_mission';
const TODAY = openLogicalTodayDate(4);
const END_30 = addDaysToDate(TODAY, 29);
const DAY_90 = addDaysToDate(TODAY, 89);
const OPEN_MONTH = { startDate: TODAY, endDate: END_30 };
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

type Call = { method: string; path: string; url: string; body: any };
type Reply = { status: number; body?: unknown };
/** What the server answers when it stores the row. */
const stored = (call: Call): Reply => {
  const at = `${TODAY}T08:00:00.000Z`;
  const row = { ...call.body, revision: 1, createdAt: at, updatedAt: at };
  return { status: 200, body: call.path === '/api/cycles' ? { cycle: row } : row };
};

const goal = (id: string, patch: Partial<Goal> = {}): Goal =>
  ({ id, title: id, status: 'active', startDate: TODAY, endDate: END_30, revision: 1, ...patch }) as Goal;
const habit = (id: string, patch: Partial<GoalHabit> = {}): GoalHabit =>
  ({ id, title: id, daysOfWeek: EVERY_DAY, revision: 1, ...patch }) as GoalHabit;
const link = (goalId: string, goalHabitId: string): GoalHabitLink =>
  ({ goalId, goalHabitId, countFrom: TODAY }) as GoalHabitLink;

describe('N1: mission in one step', () => {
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
  const original = {
    fetch: g.fetch,
    window: Object.getOwnPropertyDescriptor(g, 'window'),
    localStorage: Object.getOwnPropertyDescriptor(g, 'localStorage'),
    navigator: Object.getOwnPropertyDescriptor(g, 'navigator'),
  };
  let calls: Call[] = [];
  let reply: (call: Call) => Reply = () => ({ status: 200 });

  const setOnline = (onLine: boolean) =>
    Object.defineProperty(g, 'navigator', { value: { onLine }, configurable: true, writable: true });

  before(() => {
    g.window = { localStorage, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true };
    Object.defineProperty(g, 'localStorage', { value: localStorage, configurable: true, writable: true });
  });
  after(() => {
    g.fetch = original.fetch;
    for (const key of ['window', 'localStorage', 'navigator'] as const) {
      const descriptor = original[key];
      if (descriptor) Object.defineProperty(g, key, descriptor);
      else delete g[key];
    }
  });
  beforeEach(() => {
    localStorage.clear();
    clearAllReplayLocks();
    setOnline(true);
    calls = [];
    reply = stored;
    g.fetch = async (url: unknown, init: any = {}) => {
      const call: Call = {
        method: init.method || 'GET',
        url: String(url),
        path: String(url).split('?')[0].replace(/\/goals\/[^/]+\/habits$/, '/goals/:id/habits'),
        body: init.body ? JSON.parse(init.body) : null,
      };
      calls.push(call);
      const { status, body } = reply(call);
      return new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
    };
  });

  /** The two real app hooks, wired as App.tsx wires them. */
  function app(options: { goalRefusal?: string | null } = {}) {
    const seen = { passMessages: [] as string[], failed: [] as any[], toasts: [] as string[] };
    let cycleActions!: ReturnType<typeof useAppCycleActions>;
    let goalActions!: ReturnType<typeof useAppGoalsOrchestration>;
    const Harness = () => {
      goalActions = useAppGoalsOrchestration({
        ownerId: OWNER,
        authToken: 'token',
        navigateTab: () => {},
        getToday: () => TODAY,
        goalPassRefusal: () =>
          options.goalRefusal ? { messageFa: options.goalRefusal, reason: 'season_first' } : null,
        onPassRequired: (m) => seen.passMessages.push(m),
      });
      cycleActions = useAppCycleActions({
        systemState: { cycles: [], logs: [], userProfile: { id: OWNER } as UserProfile } as any,
        setSystemState: () => {},
        activeCycleId: '',
        setActiveCycleId: () => {},
        selectedDate: TODAY,
        setSelectedDate: () => {},
        activeTab: 'battlefield',
        navigateTab: () => {},
        logicalToday: TODAY,
        currentOwnerId: OWNER,
        authToken: 'token',
        activeAccountRef: { current: OWNER },
        reviews: [],
        setReviews: () => {},
        showAppToast: (m: string) => { seen.toasts.push(m); },
        requestSync: async () => ({}) as any,
        surfaceSessionExpired: () => {},
        onPassRequired: (m) => seen.passMessages.push(m),
      });
      return null;
    };
    renderToStaticMarkup(React.createElement(Harness));
    const createSeason = (input: Partial<CreateCycleInput> = {}, continued: any = null) =>
      createSeasonWithMission(
        {
          title: 'فصل',
          startDate: TODAY,
          targetTheme: 'رشد',
          lengthDays: 30,
          meaningSource: 'user',
          ...input,
        } as CreateCycleInput,
        {
          continued,
          createCycle: cycleActions.handleCreateNewCycle,
          createGoal: goalActions.handleCreateGoal,
          onMissionFailed: (result) => seen.failed.push(result),
        }
      );
    return { createSeason, seen, goals: goalActions };
  }

  const posts = () => calls.filter((c) => c.method !== 'GET').map((c) => c.path);
  const mission = { text: ' روزی ۴۵ دقیقه مطالعه ', daysOfWeek: [6, 0, 1] };

  it('1. a season with a mission makes one goal planned to day 90 and one step', async () => {
    assert.equal(await app().createSeason({ mission }), 'created');
    assert.deepEqual(posts(), ['/api/cycles', '/api/goals', '/api/goals/:id/habits']);
    const [season, madeGoal, madeHabit] = calls.map((c) => c.body);
    assert.ok(!('mission' in season), 'the strict season body never carries the mission');
    assert.equal(madeGoal.title, 'روزی ۴۵ دقیقه مطالعه');
    assert.equal(madeHabit.title, madeGoal.title);
    assert.deepEqual([madeGoal.startDate, madeGoal.endDate], [season.startDate, DAY_90]);
    assert.equal(calls[2].url, `/api/goals/${madeGoal.id}/habits`);
    assert.deepEqual(madeHabit.daysOfWeek, [6, 0, 1]);
  });

  it('1b. without a mission only the season is made', async () => {
    assert.equal(await app().createSeason(), 'created');
    assert.equal(await app().createSeason({ mission: { text: '   ', daysOfWeek: EVERY_DAY } }), 'created');
    assert.deepEqual(posts(), ['/api/cycles', '/api/cycles']);
  });

  for (const [name, status, body] of [
    ['402', 402, { error: 'PASS_REQUIRED', messageFa: 'گذرنامه لازم است' }],
    ['overlap', 400, { error: 'CYCLE_OVERLAP', messageFa: 'تداخل' }],
    ['conflict', 409, { error: 'CONFLICT', messageFa: 'تداخل' }],
    ['validation', 400, { error: 'VALIDATION_ERROR' }],
  ] as const) {
    it(`2. a refused season (${name}) makes no goal and keeps meaning, text and weekdays`, async () => {
      reply = () => ({ status, body });
      assert.equal(await app().createSeason({ mission }), 'refused');
      assert.deepEqual(posts(), ['/api/cycles']);
      const draft = readCreateCycleDraft(OWNER);
      assert.equal(draft?.targetTheme, 'رشد');
      assert.deepEqual(draft?.mission, mission);
      assert.equal(getOfflineQueue(OWNER).length, 0);
    });
  }

  it('2b. a mission alone makes the draft worth keeping', () => {
    assert.equal(isCreateCycleDraftEmpty({ targetTheme: '', mission: { text: 'م', daysOfWeek: [1] } }), false);
    assert.equal(isCreateCycleDraftEmpty({ targetTheme: '', mission: { text: ' ', daysOfWeek: [1] } }), true);
  });

  const replayInto = async () => {
    calls = [];
    await replayAccountOfflineQueue({ activeAccountId: OWNER, authToken: 'token', force: true });
    return posts();
  };

  it('3. offline: season, goal and step wait in that order and replay in that order', async () => {
    setOnline(false);
    assert.equal(await app().createSeason({ mission }), 'created');
    assert.deepEqual(posts(), []);
    assert.deepEqual(getOfflineQueue(OWNER).map((i) => i.type), ['CREATE_CYCLE', 'CREATE_GOAL', 'CREATE_GOAL_HABIT']);
    setOnline(true);
    // The server's own gate: a goal is refused until the season exists.
    let hasSeason = false;
    reply = (call) => {
      if (call.path === '/api/cycles') hasSeason = true;
      if (call.path === '/api/goals' && !hasSeason) return { status: 402, body: { error: 'PASS_REQUIRED' } };
      return stored(call);
    };
    assert.deepEqual(await replayInto(), ['/api/cycles', '/api/goals', '/api/goals/:id/habits']);
    assert.equal(getOfflineQueue(OWNER).length, 0);
  });

  it('3b. a season kept for retry (500) holds its goal and step behind it', async () => {
    reply = (call) => (call.path === '/api/cycles' ? { status: 500 } : { status: 402, body: { error: 'PASS_REQUIRED' } });
    const a = app();
    assert.equal(await a.createSeason({ mission }), 'created');
    assert.deepEqual(posts(), ['/api/cycles'], 'the goal never overtakes the season');
    assert.deepEqual(getOfflineQueue(OWNER).map((i) => i.type), ['CREATE_CYCLE', 'CREATE_GOAL', 'CREATE_GOAL_HABIT']);
    assert.deepEqual(a.seen.passMessages, []);
  });

  it('4. a stale client gate does not stop the first season’s mission, but still stops a plain goal', async () => {
    const a = app({ goalRefusal: 'گذرنامه لازم است' });
    assert.equal(await a.createSeason({ mission }), 'created');
    assert.ok(posts().includes('/api/goals'));
    calls = [];
    const plain = buildMissionGoal({ text: 'مطالعه', daysOfWeek: EVERY_DAY, startDate: TODAY, endDate: END_30 });
    assert.equal(await a.goals.handleCreateGoal(plain), 'refused');
    assert.deepEqual(posts(), []);
  });

  it('4b. the goal failing for another reason keeps the season and hands the text on', async () => {
    const failed: any[] = [];
    const outcome = await createSeasonWithMission(
      { title: 'فصل', startDate: TODAY, targetTheme: 'رشد', lengthDays: 30, mission } as CreateCycleInput,
      {
        continued: null,
        createCycle: async () => 'created',
        createGoal: async () => { throw new Error('storage'); },
        onMissionFailed: (result) => failed.push(result),
      }
    );
    assert.equal(outcome, 'created');
    assert.equal(failed[0].title, 'روزی ۴۵ دقیقه مطالعه');
    assert.deepEqual(failed[0].habits[0].daysOfWeek, [6, 0, 1]);
  });

  it('5. «ادامه» offers exactly one goal with exactly one step, and nothing richer', () => {
    const ctx = { habits: [habit('h1', { title: 'مطالعه', daysOfWeek: [1, 2] }), habit('h2')], links: [link('g1', 'h1')], pillarLinks: [] };
    const found = continuedMissionOf(OPEN_MONTH, [goal('g1')], ctx);
    assert.deepEqual([found?.goalId, found?.text, found?.daysOfWeek], ['g1', 'مطالعه', [1, 2]]);
    // A mission planned to day 90 belongs to its season even when only the first month was opened.
    assert.equal(continuedMissionOf(OPEN_MONTH, [goal('g1', { endDate: DAY_90 })], ctx)?.goalId, 'g1');
    assert.equal(continuedMissionOf(OPEN_MONTH, [goal('g1'), goal('g2')], ctx), null, 'two goals');
    assert.equal(continuedMissionOf(OPEN_MONTH, [goal('g1')], { ...ctx, links: [link('g1', 'h1'), link('g1', 'h2')] }), null, 'two steps');
    assert.equal(continuedMissionOf(OPEN_MONTH, [goal('g1', { endDate: TODAY })], ctx), null, 'another end');
    assert.equal(continuedMissionOf(OPEN_MONTH, [goal('g1', { parentId: 'p' })], ctx), null, 'a sub-goal');
    assert.equal(
      continuedMissionOf(OPEN_MONTH, [goal('g1')], { ...ctx, pillarLinks: [{ goalId: 'g1', pillarKey: 'study', countFrom: TODAY } as any] }),
      null,
      'a linked home pillar'
    );
  });

  it('5b. the new goal follows the old one; an unchanged step stays the same habit', () => {
    const previous = { goalId: 'g1', habitId: 'h1', text: 'مطالعه', daysOfWeek: [1, 2], dimension: '' as const };
    const period = { startDate: TODAY, endDate: END_30, continues: previous };
    const same = buildMissionGoal({ text: 'مطالعه', daysOfWeek: [2, 1], ...period });
    assert.deepEqual([same.linkHabitIds, same.habits.length], [['h1'], 0]);
    assert.deepEqual(same.continues, { goalId: 'g1', decision: 'continue' });
    const changed = buildMissionGoal({ text: 'مطالعه', daysOfWeek: [1], ...period });
    assert.deepEqual([changed.linkHabitIds, changed.habits.length], [[], 1]);
  });

  it('5c. after a reload the same line still renews the ended goal; another line does not', () => {
    const ctx = { habits: [habit('h1', { title: 'مطالعه' })], links: [link('g1', 'h1')], pillarLinks: [] };
    const ended = { id: 'c1', isArchived: false, ...OPEN_MONTH } as Cycle;
    const next = addDaysToDate(END_30, 1);
    assert.equal(renewedMissionOf(' مطالعه ', next, [ended], [goal('g1')], ctx)?.goalId, 'g1');
    assert.equal(renewedMissionOf('ورزش', next, [ended], [goal('g1')], ctx), null);
    assert.equal(renewedMissionOf('', next, [ended], [goal('g1')], ctx), null);
    assert.equal(renewedMissionOf('مطالعه', next, [], [goal('g1')], ctx), null, 'no season before it');
    assert.equal(renewedMissionOf('مطالعه', next, [ended], [goal('g1', { status: 'completed' })], ctx), null);
  });

  it('6. quick add: a lone goal with no step gets it, otherwise a new goal to the season’s end', async () => {
    const none = { habits: [], links: [], pillarLinks: [] };
    assert.equal(quickMissionTarget([goal('g1')], none, TODAY)?.id, 'g1');
    assert.equal(quickMissionTarget([goal('g1'), goal('g2')], none, TODAY), null);
    assert.equal(quickMissionTarget([goal('g1')], { ...none, habits: [habit('h1')], links: [link('g1', 'h1')] }, TODAY), null);
    assert.equal(quickMissionTarget([goal('g1', { startDate: addDaysToDate(TODAY, 1) })], none, TODAY), null);

    const season = { id: 'c1', startDate: addDaysToDate(TODAY, -5), endDate: addDaysToDate(TODAY, 24), isArchived: false } as Cycle;
    assert.equal(activeSeasonEnd([season], TODAY), season.endDate);
    assert.equal(activeSeasonEnd([season], season.endDate), null, 'last day follows no season');
    assert.equal(defaultGoalEnd(TODAY, null), END_30);

    const a = app();
    const toasts: string[] = [];
    const deps = {
      today: TODAY, cycles: [season], goals: [] as Goal[], ...none,
      createGoal: a.goals.handleCreateGoal, addHabit: a.goals.handleAddGoalHabit,
      showToast: ((m: string) => toasts.push(m)) as any,
    };
    assert.equal(await addQuickMission({ text: 'مطالعه', daysOfWeek: EVERY_DAY }, deps), true);
    assert.deepEqual(posts(), ['/api/goals', '/api/goals/:id/habits']);
    assert.equal(calls[0].body.endDate, season.endDate);
    assert.match(toasts[0], /مطالعه/);

    calls = [];
    assert.equal(await addQuickMission({ text: 'مطالعه', daysOfWeek: EVERY_DAY }, { ...deps, goals: [goal('g1')] }), true);
    assert.deepEqual(posts(), ['/api/goals/:id/habits']);
    assert.equal(calls[0].url, '/api/goals/g1/habits');
  });

  it('6b. a refused quick add reports false, so the field keeps its text', async () => {
    const a = app({ goalRefusal: 'گذرنامه لازم است' });
    const kept = await addQuickMission(
      { text: 'مطالعه', daysOfWeek: EVERY_DAY },
      {
        today: TODAY, cycles: [], goals: [], habits: [], links: [], pillarLinks: [],
        createGoal: a.goals.handleCreateGoal, addHabit: a.goals.handleAddGoalHabit, showToast: (() => {}) as any,
      }
    );
    assert.equal(kept, false);
    assert.deepEqual(a.seen.passMessages, ['گذرنامه لازم است']);
    assert.deepEqual(posts(), []);
  });

  it('6d. with no season yet, the refused line waits in the season form; a typed one is kept', () => {
    const line = { text: 'مطالعه', daysOfWeek: [1, 2] };
    const sample = { id: 'cycle-1', startDate: TODAY, endDate: END_30 } as Cycle;
    carryMissionToSeasonDraft(OWNER, [{ ...sample, id: 'real' }], line);
    assert.equal(readCreateCycleDraft(OWNER), null, 'a user who has a season needs a pass, not a season form');
    carryMissionToSeasonDraft(OWNER, [sample], line);
    assert.deepEqual(readCreateCycleDraft(OWNER)?.mission, line);
    carryMissionToSeasonDraft(OWNER, [], { ...line, text: 'ورزش' });
    assert.equal(readCreateCycleDraft(OWNER)?.mission?.text, 'مطالعه');
  });

  const block = (props: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      React.createElement(GoalsTodayBlock, {
        goals: [], habits: [], checkins: [], habitLinks: [], pillarLinks: [],
        selectedDate: TODAY, logicalToday: TODAY,
        onToggleHabitDone: () => {}, onOpenGoals: () => {}, onQuickAddMission: async () => true,
        ...props,
      } as any)
    );

  it('6c. the field shows only for today, unlocked, with nothing due and an owner for it', () => {
    assert.match(block(), /مأموریت امروز/);
    assert.match(block(), /id="battlefield-goals-today-open"/);
    assert.doesNotMatch(block({ onQuickAddMission: undefined }), /<input/);
    assert.doesNotMatch(block({ selectedDate: addDaysToDate(TODAY, -1) }), /<input/);
    assert.doesNotMatch(block({ isLocked: true }), /<input/);
    assert.equal(block({ hideWhenEmpty: true }), '');
    const due = { goals: [goal('g1', { title: 'مطالعه' })], habits: [habit('h1', { title: 'مطالعه' })], habitLinks: [link('g1', 'h1')] };
    assert.doesNotMatch(block(due), /mission-input/);
    assert.equal(block(due).split('مطالعه').length - 1, block({ ...due, goals: [goal('g1', { title: 'کنکور' })] }).split('مطالعه').length - 1,
      'a goal named like its step is not repeated under it');
  });

  it('7. a prefilled advanced value opens the section; the short form alone does not', () => {
    const defaults = { startDate: TODAY, endDate: END_30 };
    const step = { key: 'a', title: 'گام', daysOfWeek: EVERY_DAY, source: 'custom' as const };
    assert.equal(prefillNeedsAdvanced(null, defaults), false);
    assert.equal(prefillNeedsAdvanced({ title: 'هدف', habits: [step], ...defaults }, defaults), false);
    for (const prefill of [
      { meaning: 'چرا' },
      { dimension: 'health' as any },
      { parentId: 'p' },
      { linkHabitIds: ['h1'] },
      { linkPillarKeys: ['study' as any] },
      { habits: [step, { ...step, key: 'b' }] },
      { habits: [{ ...step, source: 'bank' as const }] },
      { habits: [{ ...step, doneDefinition: 'ده صفحه' }] },
      { habits: [{ ...step, minimumVersion: 'یک صفحه' }] },
      { habits: [{ ...step, intentionCue: 'صبح', intentionAction: 'بخوانم' }] },
      { endDate: addDaysToDate(TODAY, 9) },
    ]) {
      assert.equal(prefillNeedsAdvanced(prefill, defaults), true, JSON.stringify(prefill));
    }
  });

  it('7b. the text rule: empty is fine, one letter and 121 are said, not dropped', () => {
    assert.equal(missionTextIssue('  '), null);
    assert.equal(missionTextIssue('دو'), null);
    assert.ok(missionTextIssue('م'));
    assert.ok(missionTextIssue('م'.repeat(121)));
  });

  it('7c. «روز سخت» is stored with the step, waits offline and replays unchanged (ADR-052 §1)', async () => {
    const withHardDay = () => {
      const result = buildMissionGoal({ text: 'مطالعه', daysOfWeek: EVERY_DAY, startDate: TODAY, endDate: END_30 });
      return { ...result, habits: result.habits.map((h) => ({ ...h, minimumVersion: 'یک صفحه' })) };
    };
    const stepBody = () => calls.find((c) => c.path === '/api/goals/:id/habits')?.body;
    await app().goals.handleCreateGoal(withHardDay());
    assert.equal(stepBody().minimumVersion, 'یک صفحه');

    calls = [];
    setOnline(false);
    await app().goals.handleCreateGoal(withHardDay());
    await app().goals.handleUpdateGoalHabit(habit('h-old'), { minimumVersion: 'دو صفحه' });
    assert.deepEqual(posts(), []);
    setOnline(true);
    await replayInto();
    assert.equal(stepBody().minimumVersion, 'یک صفحه');
    assert.equal(calls.find((c) => c.url.endsWith('/h-old'))?.body.minimumVersion, 'دو صفحه');
  });

  it('8. a refused goal reopens after the pass dialog, never under it (Escape would drop the text)', () => {
    const appSource = fs.readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
    assert.match(appSource, /continueGoalDraft=\{passRequired \|\| isPaymentModalOpen \|\| isCreateCycleModalOpen \? null : continueGoalDraft\}/);
  });
});
