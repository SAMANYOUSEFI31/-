/**
 * F3 (ADR-046 §2, §3, §5; ADR-047 §2): the twelve stations, «مرور ماه» and «ادامهٔ فصل».
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Cycle, DailyLog, Review } from '../../shared/types.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { applyEarlyEnd, isCycleEndReviewDue } from '../../shared/engine/cycleEnd.js';
import { buildMonthReport } from '../../shared/engine/monthReport.js';
import {
  findDueMonthReview, findDueWeeklyWindow, monthReviewTarget, previousMonthNote, seasonStations,
} from '../../shared/engine/reviewEngine.js';
import { seasonReturnNoticeFa } from '../../shared/engine/returnAbsence.js';
import { buildSeasonStory } from '../../shared/engine/seasonStory.js';
import { MonthReview, type MonthReviewProps } from '../../src/features/reviews/MonthReview.js';
import { nextSeasonMonth, seasonDayLabelFa } from '../../shared/engine/seasonMonths.js';
import { decideSeasonContinue, monthsToReturn } from '../../shared/offer/entitlement.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';
import { continueSeason, CONTINUE_UNREACHABLE_FA } from '../../src/app/continueSeason.js';
import { monthsBackFa, openedMonthsFa, seasonGoOnTerms } from '../../src/app/passGateClient.js';
import { monthCloseDate, monthGap, useAppMonthReview } from '../../src/app/useAppMonthReview.js';
import { resolveDueLayer } from '../../src/features/battlefield/dueQueue.js';
import { MonthDueCard, monthEndedTitleFa } from '../../src/features/reviews/MonthDueCard.js';
import {
  readGoOnRequest, readMonthNote, takeMonthReviewDrafts, writeGoOnRequest, writeMonthNote,
} from '../../src/features/reviews/monthReviewDraft.js';

const START = '2026-12-01';
const day = (n: number) => addDaysToDate(START, n - 1);
const season = (open: number, over: Partial<Cycle> = {}): Cycle =>
  ({
    id: 's1', title: 'فصل', startDate: START, endDate: day(open), lengthDays: 90, targetTheme: 'معنا',
    passMonths: open / 30 - 1, isArchived: false, reportRead: false, ...over,
  }) as Cycle;
const PILLARS = { wakeUp: true, workout: true, study: true, journal: true };
const log = (n: number, over: Partial<DailyLog> = {}): DailyLog =>
  ({ id: `l${n}`, cycleId: 's1', date: day(n), wakeUp: false, workout: false, study: false, journal: false, ...over }) as DailyLog;
const review = (scope: string, from: number, to: number, note?: string): Review =>
  ({ id: `${scope}${to}`, scope, cycleId: 's1', periodStart: day(from), periodEnd: day(to), decision: 'continue', note }) as Review;

describe('review rhythm (ADR-046 §2)', () => {
  it('a season has exactly twelve stations, each day in one month', () => {
    const got = seasonStations(season(90)).map((s) => `${s.kind}:${s.periodEnd}`);
    const want = [
      ...[7, 14, 21].map((n) => `weekly:${day(n)}`), `monthly:${day(30)}`,
      ...[37, 44, 51].map((n) => `weekly:${day(n)}`), `monthly:${day(60)}`,
      ...[67, 74, 81].map((n) => `weekly:${day(n)}`), `cycle_end:${day(90)}`,
    ];
    assert.deepEqual(got, want);
  });

  it('walking the season, at most one station is due a day and none after the end review', () => {
    const c = season(90);
    const reviews: Review[] = [];
    let seen = 0;
    for (let n = 1; n <= 130; n++) {
      const week = findDueWeeklyWindow(c, reviews, day(n));
      const month = findDueMonthReview(c, [c], reviews, day(n));
      const end = isCycleEndReviewDue(c, reviews, day(n));
      const due = [week, month, end].filter(Boolean).length;
      assert.ok(due <= 1, `day ${n}`);
      if (!due) continue;
      seen += 1;
      if (week) reviews.push({ ...review('weekly', 1, 1), periodStart: week.periodStart, periodEnd: week.periodEnd });
      else if (month) reviews.push({ ...review('monthly', 1, 1), periodStart: month.station.periodStart, periodEnd: month.station.periodEnd });
      else reviews.push(review('cycle_end', 1, 90));
    }
    assert.equal(seen, 12);
  });

  it('the last open day is a month review only while the season can go on', () => {
    const open = season(30);
    assert.equal(findDueMonthReview(open, [open], [], day(30)), null, 'the month is not over yet');
    assert.equal(findDueMonthReview(open, [open], [], day(31))?.atOpenEnd, true);
    assert.equal(findDueMonthReview(open, [open], [review('cycle_end', 1, 30)], day(31)), null, 'closed');
    assert.ok(monthReviewTarget(open, [open], day(31)), 'closed, yet «ادامه» still has its page');
    const next = season(30, { id: 's2', startDate: day(40), endDate: day(69) });
    for (const [c, all, today] of [
      [open, [open], day(61)], // the next month is over as well
      [open, [open, next], day(31)], // another season took its days
      [applyEarlyEnd(open, day(20), 't'), [open], day(21)],
      [season(30, { lengthDays: 30 }), [open], day(31)],
      [season(90), [open], day(91)],
    ] as [Cycle, Cycle[], string][]) {
      assert.equal(monthReviewTarget(c, all, today), null);
      assert.equal(isCycleEndReviewDue(c, [], today), true);
    }
  });

  it('screens and the offer rules agree on when a season can go on', () => {
    const others = [[], [season(30, { id: 's2', startDate: day(45), endDate: day(74) })]];
    for (const open of [12, 30, 60, 90]) {
      for (const over of [{}, { endedEarlyAt: 't' }, { lengthDays: 30 }]) {
        for (const extra of others) {
          for (const n of [open + 1, open + 4, 45, 61, 91]) {
            if (n <= open) continue;
            const c = season(open, { passMonths: Math.max(0, Math.ceil(open / 30) - 1), ...over });
            const all = [c, ...extra];
            const rule = decideSeasonContinue({ season: c, seasons: all, fields: { passMonthsLeft: 1, freeSeasonEndsOn: day(30) }, today: day(n) });
            assert.equal(nextSeasonMonth(c, all, day(n)) !== null, rule.allowed, `open ${open}, day ${n}, ${JSON.stringify(over)}, ${extra.length}`);
          }
        }
      }
    }
  });

  it('queue order: yesterday, end of the open part, goal end, month, week', () => {
    const all = {
      isToday: true, isSample: false, hasMissedIncomplete: false, hasMissedUnlogged: true,
      hasCycleEndDue: true, hasGoalEndDue: true, hasMonthDue: true, hasWeeklyDue: true,
    };
    const order: string[] = [];
    const input: Record<string, boolean> = { ...all };
    for (const key of ['hasMissedUnlogged', 'hasCycleEndDue', 'hasGoalEndDue', 'hasMonthDue', 'hasWeeklyDue']) {
      order.push(String(resolveDueLayer(input as never)));
      input[key] = false;
    }
    assert.deepEqual(order, ['missed_unlogged', 'cycle_end', 'goal_end', 'monthly', 'weekly']);
  });
});

describe('the month report counts, it does not judge', () => {
  const logs = [
    ...[1, 2, 3].map((n) => log(n, PILLARS)),
    log(4, { wakeUp: true, failureReason: 'خستگی' }),
    log(5, { wakeUp: true, failureReason: ' خستگی ' }),
    log(6, { wakeUp: true }),
    log(31, PILLARS),
  ];
  const report = buildMonthReport({
    cycle: season(60), period: { periodStart: day(1), periodEnd: day(30) }, logs, logicalToday: day(40), goalFocus: NO_GOAL_FOCUS, habits: [],
  });
  it('every number has its denominator and stays inside the month', () => {
    assert.equal(report.totalDays, 30);
    assert.deepEqual([report.counts.standard, report.counts.incomplete, report.counts.unlogged, report.loggedDays], [3, 3, 24, 6]);
    assert.equal(report.pillars.find((p) => p.key === 'wakeUp')?.done, 6);
    assert.equal(report.daysWithReason, 2);
    assert.deepEqual(report.reasons, [{ reason: 'خستگی', days: 2 }]);
  });
  it('last month’s answer comes back, only from the month before', () => {
    const c = season(90);
    const reviews = [review('monthly', 1, 30, 'خواب زودتر'), review('monthly', 31, 60, 'ورزش صبح')];
    assert.equal(previousMonthNote(c, day(31), reviews), 'خواب زودتر');
    assert.equal(previousMonthNote(c, day(90), reviews), 'ورزش صبح');
    assert.equal(previousMonthNote(c, day(5), reviews), null);
  });
  it('the screen has no grade words', () => {
    const src = fs.readFileSync('src/features/reviews/MonthReview.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(src, /بهتر شد|بدتر|عقب|شکست|آفرین/);
  });
});

describe('«ادامهٔ فصل»', () => {
  const logicalNow = (n: number) => new Date(`${day(n)}T09:00:00.000Z`);
  it('terms say what opens, and that a pass is needed only when the balance is empty', () => {
    const c = season(30);
    const free = { id: 'u', freeSeasonEndsOn: day(30) } as never;
    const withPass = { id: 'u', freeSeasonEndsOn: day(30), passPlanId: 'cycle_pass_90d', passMonthsLeft: 3 } as never;
    assert.equal(seasonGoOnTerms(free, [c], c, logicalNow(31)).needsPass, true);
    const terms = seasonGoOnTerms(withPass, [c], c, logicalNow(31));
    assert.equal(terms.needsPass, false);
    assert.match(terms.textFa, /ماه دوم و سوم/);
    assert.equal(openedMonthsFa(season(60), day(90)), 'ماه سوم');
    assert.match(openedMonthsFa(season(12), day(60)), /^بقیهٔ ماه اول و ماه دوم$/);
  });

  it('days in between are named once more than three passed', () => {
    const c = season(30);
    assert.equal(monthGap(c, [], day(33), NO_GOAL_FOCUS), null);
    assert.deepEqual(monthGap(c, [log(32, PILLARS)], day(36), NO_GOAL_FOCUS), { fromDay: 31, toDay: 35, logged: 1, unlogged: 4 });
  });

  it('closing goes to the month’s end exactly while its next month would come back', () => {
    for (let n = 31; n <= 45; n++) {
      const back = monthsToReturn(season(60), day(30), day(30), day(n)).returned === 1;
      assert.equal(monthCloseDate({ periodEnd: day(30) }, day(n)), back ? day(30) : day(n), `day ${n}`);
    }
    assert.equal(monthsBackFa({ id: 'u' } as never, [season(30)], season(30), day(30)), null, 'the free month never comes back');
  });

  it('the request carries the end the user saw, and every refusal has a sentence', async () => {
    const sent: { url: string; body: unknown }[] = [];
    const answer = (status: number, body: unknown) =>
      (async (url: string, init: RequestInit) => {
        sent.push({ url, body: JSON.parse(String(init.body)) });
        return new Response(JSON.stringify(body), { status });
      }) as unknown as typeof fetch;
    const c = season(30);
    const ok = await continueSeason(c, 't', answer(200, { cycle: { id: 's1', endDate: day(60) }, opened: true }));
    assert.equal(ok.status, 'opened');
    assert.deepEqual(sent[0], { url: '/api/cycles/s1/continue', body: { knownEndDate: day(30) } });
    assert.equal((await continueSeason(c, 't', answer(402, {}))).status, 'pass_required');
    assert.equal((await continueSeason(c, 't', answer(401, {}))).status, 'auth_required');
    assert.deepEqual(await continueSeason(c, 't', answer(409, { messageFa: 'دیر شد' })), { status: 'refused', messageFa: 'دیر شد', stale: true });
    const offline = await continueSeason(c, 't', (async () => { throw new Error('offline'); }) as never);
    assert.deepEqual(offline, { status: 'refused', messageFa: CONTINUE_UNREACHABLE_FA, stale: false });
  });
});

describe('the card and what is kept', () => {
  it('the card opens the report and never speaks of a pass', () => {
    const target = findDueMonthReview(season(30), [season(30)], [], day(31))!;
    const html = renderToStaticMarkup(
      React.createElement(MonthDueCard, { cycle: season(30), station: target.station, atOpenEnd: true, onOpen: () => {}, onLater: () => {} })
    );
    assert.match(html, /ماه اول تمام شد/);
    assert.match(html, /مرور ماه/);
    assert.doesNotMatch(html, /گذرنامه|خرید/);
    const short = findDueMonthReview(season(12), [season(12)], [], day(13))!;
    assert.equal(monthEndedTitleFa(season(12), short.station), 'روزهای باز این فصل تمام شد');
  });

  it('season day label names the month with its last day', () => {
    assert.match(seasonDayLabelFa(season(60), 42, 60), /^روز ۴۲ از ۶۰، ماه دوم \(تا .+\)$/);
    assert.equal(seasonDayLabelFa(season(30, { lengthDays: 30 }), 5, 30), 'روز ۵ از ۳۰');
  });

  const store = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  beforeEach(() => {
    store.clear();
    const localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } });
  });
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  });
  it('answer and request survive a reload, belong to one account, and come back after a refused delete', () => {
    const request = { cycleId: 's1', periodStart: day(1), periodEnd: day(30), decision: 'continue' as const, note: 'خواب', askedOn: day(31) };
    writeMonthNote('u1', 's1', { periodStart: day(1), note: 'خواب' });
    writeGoOnRequest('u1', request);
    assert.equal(readMonthNote('u1', 's1', day(1)), 'خواب');
    assert.equal(readMonthNote('u1', 's1', day(31)), '', 'an answer about another month is not reused');
    assert.equal(readGoOnRequest('u2'), null);
    const restore = takeMonthReviewDrafts('u1', 's1');
    assert.equal(readGoOnRequest('u1'), null);
    assert.equal(readMonthNote('u1', 's1', day(1)), '');
    restore();
    assert.deepEqual(readGoOnRequest('u1'), request);
    assert.equal(readMonthNote('u1', 's1', day(1)), 'خواب');
  });
});

it('whoever kept logging after the last open day is not called away', () => {
  const kept = [30, 31, 32, 33, 34].map((n) => log(n, PILLARS));
  assert.equal(seasonReturnNoticeFa(season(30), kept, day(35)), null);
  assert.ok(seasonReturnNoticeFa(season(30), kept.slice(0, 1), day(35)));
});

it('a month has one review, also when the purchase and this device both end in saving it', () => {
  const saved: unknown[] = [];
  let decide: ((decision: 'continue', note: string) => void) | undefined;
  const nothing = () => undefined;
  function Probe() {
    const { monthReview } = useAppMonthReview({
      ownerId: null, authToken: null, userProfile: null, cycles: [season(90)], logs: [], reviews: [], goalHabits: [],
      goalFocus: NO_GOAL_FOCUS, logicalToday: day(31), cycleId: 's1', setCycleId: nothing,
      setCycleEndReviewCycleId: nothing, setSystemState: nothing, activeAccountRef: { current: null },
      onCreateReview: (input) => saved.push(input), onCycleEndDecide: nothing, onRequestEarlyEnd: nothing,
      onOpenCycleSettings: nothing, onOpenPayment: nothing, onOpenReminder: nothing, onAuthRequired: nothing,
      refreshPass: nothing, requestSync: nothing, showAppToast: nothing, isPaymentOpen: false,
    });
    decide = monthReview.onDecide;
    return null;
  }
  renderToStaticMarkup(React.createElement(Probe));
  decide!('continue', 'سبک‌تر');
  decide!('continue', 'سبک‌تر');
  assert.equal(saved.length, 1);
});

it('«مرور ماه» offers the month card before the question, and only when there is one', () => {
  const c = season(60);
  const target = monthReviewTarget(c, [c], day(31))!;
  const period = { periodStart: day(1), periodEnd: day(30) };
  const logs = [log(1, PILLARS)];
  const report = buildMonthReport({ cycle: c, period, logs, logicalToday: day(31), goalFocus: NO_GOAL_FOCUS, habits: [] });
  const story = buildSeasonStory(c, logs, [c], day(31), NO_GOAL_FOCUS, target.station);
  const render = (over: Partial<MonthReviewProps>) =>
    renderToStaticMarkup(
      React.createElement(MonthReview, { open: true, cycle: c, target, report, onDecide: () => {}, onClose: () => {}, ...over })
    );
  const html = render({ story });
  const at = html.indexOf('month-review-story-btn');
  assert.ok(at > html.indexOf('month-review-days'), 'after the report');
  assert.ok(at < html.indexOf('month-review-note'), 'before the question');
  assert.doesNotMatch(render({ story: null }), /month-review-story-btn/);
});
