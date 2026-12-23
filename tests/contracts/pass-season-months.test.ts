/**
 * ADR-047: season months as pure decisions — what a start opens, what «ادامه» and a purchase open,
 * and what goes back to the pass. The HTTP and database sides of the same rules:
 * tests/server/wave-5-cycle-pass-gate.test.ts and wave-5-cycle-pass-postgres.test.ts.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_OPEN_GAP_DAYS,
  FREE_SEASON_DAYS,
  MONTH_RETURN_DAYS,
  PASS_REQUIRED,
  addPassMonths,
  decideGoalCreate,
  decideSeasonContinue,
  decideSeasonStart,
  endOfPassDay,
  monthsToReturn,
  passGateToday,
  passRequiredMessageFa,
  resolveOfferStatus,
  returnPassMonths,
  seasonToOpenOnPurchase,
  spendPassMonths,
  type PassFields,
} from '../../shared/offer/entitlement.js';
import { addDaysToDate, daysBetween } from '../../shared/utils/dateUtils.js';
import { goalCreateRefusal, seasonOpening } from '../../src/app/passGateClient.js';

const START = '2027-01-01';
/** Day `n` of a season that starts on START. */
const day = (n: number) => addDaysToDate(START, n - 1);
const WINDOW = day(30);
type Season = Parameters<typeof decideSeasonStart>[0]['seasons'][number];
const season = (over: Partial<Season> = {}): Season => ({
  id: 's1', startDate: START, endDate: day(30), lengthDays: 90, passMonths: 0, endedEarlyAt: null, ...over,
}) as Season;

describe('starting a season', () => {
  const start = (fields: PassFields, startDate = START, seasons: Season[] = []) => decideSeasonStart({ fields, seasons, startDate });

  it('the first month of the first season is free and opens the window', () => {
    assert.equal(FREE_SEASON_DAYS, 30);
    assert.deepEqual(start({}), { allowed: true, endDate: day(30), passMonths: 0, freeSeasonEndsOn: WINDOW });
  });

  it('a pass adds the months that are left to the free one, never more than three in all', () => {
    assert.deepEqual(start({ passMonthsLeft: 1 }), { allowed: true, endDate: day(60), passMonths: 1, freeSeasonEndsOn: WINDOW });
    assert.deepEqual(start({ passMonthsLeft: 12 }), { allowed: true, endDate: day(90), passMonths: 2, freeSeasonEndsOn: WINDOW });
  });

  it('after the window a season needs the pass, and takes up to three months of it', () => {
    const used = { freeSeasonEndsOn: WINDOW };
    assert.deepEqual(start(used, day(31)), { allowed: false, reason: 'free_season_used' });
    assert.deepEqual(start({ ...used, passMonthsLeft: 2 }, day(31)), { allowed: true, endDate: day(90), passMonths: 2, freeSeasonEndsOn: WINDOW });
    assert.deepEqual(start({ ...used, passMonthsLeft: 9 }, day(31)), { allowed: true, endDate: day(120), passMonths: 3, freeSeasonEndsOn: WINDOW });
  });

  it('a fresh start inside the window is free but never outlives it, however often it is repeated', () => {
    for (const n of [1, 2, 11, 30]) {
      assert.deepEqual(start({ freeSeasonEndsOn: WINDOW }, day(n)), { allowed: true, endDate: WINDOW, passMonths: 0, freeSeasonEndsOn: WINDOW }, `day ${n}`);
    }
    // With a pass the restarted season has its own full months.
    assert.deepEqual(start({ freeSeasonEndsOn: WINDOW, passMonthsLeft: 3 }, day(11)), {
      allowed: true, endDate: day(100), passMonths: 2, freeSeasonEndsOn: WINDOW,
    });
  });

  it('starting before a planned free season does not make a second free month', () => {
    const planned = season({ startDate: day(31), endDate: day(60) });
    const fields = { freeSeasonEndsOn: day(60) };
    assert.deepEqual(start(fields, START, [planned]), { allowed: false, reason: 'free_season_used' });
    // Once the planned one is deleted the window follows the earlier start.
    assert.deepEqual(start(fields, START), { allowed: true, endDate: day(30), passMonths: 0, freeSeasonEndsOn: day(30) });
  });

  it('opens only the months that fit before the next season; the sample season is not in the way', () => {
    const next = season({ id: 's2', startDate: day(70), endDate: day(99) });
    const fields = { freeSeasonEndsOn: addDaysToDate(START, -5), passMonthsLeft: 3 };
    assert.deepEqual(start(fields, START, [next]), { allowed: true, endDate: day(60), passMonths: 2, freeSeasonEndsOn: addDaysToDate(START, -5) });
    const open = start(fields, START, [{ ...next, id: 'cycle-1' } as Season]);
    assert.equal(open.allowed && open.passMonths, 3);
  });
});

describe('opening the next month', () => {
  const go = (s: Season, fields: PassFields, today: string, seasons: Season[] = [s]) =>
    decideSeasonContinue({ season: s, seasons, fields: { freeSeasonEndsOn: WINDOW, ...fields }, today });

  it('opens every month the pass holds, up to day 90', () => {
    assert.deepEqual(go(season(), { passMonthsLeft: 1 }, day(31)), { allowed: true, endDate: day(60), passMonths: 1 });
    assert.deepEqual(go(season(), { passMonthsLeft: 3 }, day(31)), { allowed: true, endDate: day(90), passMonths: 2 });
    assert.deepEqual(go(season({ endDate: day(60), passMonths: 1 }), { passMonthsLeft: 3 }, day(61)), { allowed: true, endDate: day(90), passMonths: 1 });
  });

  it('without a month left it asks for one; with nothing to open a pass is never asked for', () => {
    assert.deepEqual(go(season(), {}, day(31)), { allowed: false, reason: 'months_needed' });
    assert.deepEqual(go(season({ endDate: day(90), passMonths: 2 }), {}, day(80)), { allowed: false, reason: 'complete' });
    assert.deepEqual(go(season({ lengthDays: 30 }), { passMonthsLeft: 3 }, day(31)), { allowed: false, reason: 'complete' });
    assert.deepEqual(go(season({ endedEarlyAt: 'x' }), { passMonthsLeft: 3 }, day(31)), { allowed: false, reason: 'ended_early' });
  });

  it('stays possible through the whole next month, and not after it', () => {
    assert.equal(go(season(), { passMonthsLeft: 1 }, day(60)).allowed, true);
    assert.deepEqual(go(season(), { passMonthsLeft: 1 }, day(61)), { allowed: false, reason: 'month_passed' });
  });

  it('a season already in those days is never overlapped', () => {
    const next = (n: number) => season({ id: 's2', startDate: day(n), endDate: day(n + 29) });
    const s = season();
    assert.deepEqual(go(s, { passMonthsLeft: 2 }, day(31), [s, next(45)]), { allowed: false, reason: 'blocked' });
    assert.deepEqual(go(s, { passMonthsLeft: 2 }, day(31), [s, next(61)]), { allowed: true, endDate: day(60), passMonths: 1 });
  });
});

describe('a purchase', () => {
  it('on day 1, 5, 30, 31 or 33 gives the same season: open to day 90 with one month left', () => {
    for (const n of [1, 5, 30, 31, 33]) {
      const s = season();
      const bought = addPassMonths({ freeSeasonEndsOn: WINDOW }, 'cycle_pass_90d', 3);
      const next = seasonToOpenOnPurchase([s], { ...bought, freeSeasonEndsOn: WINDOW }, day(n));
      assert.deepEqual([next?.endDate, next?.passMonths], [day(90), 2], `day ${n}`);
      assert.equal(spendPassMonths(bought, next!.passMonths, next!.endDate).passMonthsLeft, 1, `day ${n}`);
    }
  });

  it('later than the streak breather it only adds months; «ادامه» then gives the same season', () => {
    const fields = { ...addPassMonths({}, 'cycle_pass_90d', 3), freeSeasonEndsOn: WINDOW };
    assert.ok(seasonToOpenOnPurchase([season()], fields, day(30 + AUTO_OPEN_GAP_DAYS)));
    assert.equal(seasonToOpenOnPurchase([season()], fields, day(31 + AUTO_OPEN_GAP_DAYS)), null);
    assert.deepEqual(decideSeasonContinue({ season: season(), seasons: [season()], fields, today: day(45) }), {
      allowed: true, endDate: day(90), passMonths: 2,
    });
  });

  it('never reopens a season the user closed or put aside', () => {
    const fields = { passMonthsLeft: 3, freeSeasonEndsOn: WINDOW };
    for (const over of [{ reportRead: true }, { isArchived: true }, { endedEarlyAt: 'x' }]) {
      assert.equal(seasonToOpenOnPurchase([season(over)], fields, day(20)), null, JSON.stringify(over));
    }
  });

  it('renewing adds to what is left; months opened keep the latest end', () => {
    const twice = addPassMonths(addPassMonths({}, 'cycle_pass_90d', 3), 'cycle_pass_annual', 12);
    assert.deepEqual([twice.passMonthsLeft, twice.passPlanId], [15, 'cycle_pass_annual']);
    const spent = spendPassMonths(twice, 2, day(90));
    assert.equal(spent.passExpiresAt, endOfPassDay(day(90)));
    assert.equal(spendPassMonths(spent, 1, day(60)).passExpiresAt, endOfPassDay(day(90)));
  });
});

describe('closing or deleting a season', () => {
  const paid = season({ endDate: day(90), passMonths: 2 });

  it('gives back the months not used yet, and keeps the free month free', () => {
    assert.deepEqual(monthsToReturn(paid, WINDOW, day(10), day(10)), { returned: 2, keptThrough: day(30) });
    assert.deepEqual(monthsToReturn(paid, WINDOW, day(75), day(75)), { returned: 0, keptThrough: day(90) });
    assert.deepEqual(monthsToReturn(paid, WINDOW, null, day(10)), { returned: 2, keptThrough: day(30) });
  });

  it(`a month is used once ${MONTH_RETURN_DAYS} of its days are over, by the later of today and the end`, () => {
    assert.equal(monthsToReturn(paid, WINDOW, day(30), day(30 + MONTH_RETURN_DAYS)).returned, 2);
    assert.equal(monthsToReturn(paid, WINDOW, day(30), day(31 + MONTH_RETURN_DAYS)).returned, 1);
    assert.equal(monthsToReturn(paid, WINDOW, day(31 + MONTH_RETURN_DAYS), day(5)).returned, 1);
  });

  it('never returns more than was taken, and what returns can be opened again', () => {
    assert.equal(monthsToReturn(season(), WINDOW, null, START).returned, 0);
    const before = spendPassMonths(addPassMonths({}, 'cycle_pass_90d', 3), 2, day(90));
    const back = returnPassMonths(before, 2, day(30));
    assert.deepEqual([back.passMonthsLeft, back.passExpiresAt], [3, endOfPassDay(day(30))]);
  });
});

describe('goals, messages, and the judging day', () => {
  const none = resolveOfferStatus({});
  it('a goal needs a season open or planned, or a pass', () => {
    const ask = (seasons: Season[], today: string, status = none) => decideGoalCreate({ status, seasons, today });
    assert.deepEqual(ask([], day(1)), { allowed: false, reason: 'season_first' });
    assert.deepEqual(ask([season({ id: 'cycle-1' })], day(1)), { allowed: false, reason: 'season_first' });
    assert.deepEqual(ask([season()], day(30)), { allowed: true });
    assert.deepEqual(ask([season({ startDate: day(10) })], day(1)), { allowed: true });
    assert.deepEqual(ask([season()], day(31)), { allowed: false, reason: 'free_season_used' });
    assert.deepEqual(ask([season()], day(31), resolveOfferStatus({ passMonthsLeft: 1 })), { allowed: true });
  });

  it('every refusal says what stays open; the first-season one sells nothing', () => {
    assert.equal(PASS_REQUIRED, 'PASS_REQUIRED');
    assert.match(passRequiredMessageFa('cycle'), /سوابق/);
    assert.match(passRequiredMessageFa('month'), /ثبت روزها/);
    assert.match(passRequiredMessageFa('goal'), /تیک اهداف فعلی/);
    assert.doesNotMatch(passRequiredMessageFa('goal', 'season_first'), /گذرنامه/);
  });

  it('a stored last day is open until the last place on Earth has left it', () => {
    const end = Date.parse(endOfPassDay('2027-01-30'));
    assert.equal(passGateToday(end - 1), '2027-01-30');
    assert.equal(passGateToday(end), '2027-01-31');
    assert.equal(daysBetween('2027-01-30', passGateToday(end)), 1);
  });
});

describe('client preflight asks the same decisions as the server', () => {
  const NOW = new Date('2027-02-10T12:00:00.000Z');
  const profile = (over = {}) => ({ id: 'u', name: 'n', email: '', phoneNumber: '', isAdmin: false, freeSeasonEndsOn: null, ...over }) as any;

  it('the season form says what will open, before it is created', () => {
    const free = seasonOpening(profile(), [], '2027-02-10');
    assert.deepEqual([free.allowed, free.endDate], [true, '2027-03-11']);
    assert.match(free.termsFa, /ماه اول رایگان/);
    const passed = seasonOpening(profile({ freeSeasonEndsOn: '2027-01-30', passMonthsLeft: 3 }), [], '2027-02-10');
    assert.deepEqual([passed.allowed, passed.endDate], [true, '2027-05-10']);
    const refused = seasonOpening(profile({ freeSeasonEndsOn: '2027-01-30' }), [], '2027-02-10');
    assert.equal(refused.allowed, false);
    assert.match(refused.termsFa, /سوابق/);
  });

  it('a first season still in the offline queue has already used the free month', () => {
    const queued = season({ startDate: '2027-01-01', endDate: '2027-01-30' }) as any;
    assert.equal(seasonOpening(profile(), [queued], '2027-02-10').allowed, false);
  });

  it('goal refusals follow the seasons on this device', () => {
    const made = { id: 'c1', startDate: '2027-02-10', endDate: '2027-03-11' } as any;
    assert.equal(goalCreateRefusal(profile(), [], NOW)?.reason, 'season_first');
    assert.equal(goalCreateRefusal(profile(), [made], NOW), null);
    assert.equal(goalCreateRefusal(profile(), [{ ...made, id: 'cycle-1' }], NOW)?.reason, 'season_first', 'the sample is not a season');
    assert.equal(goalCreateRefusal(profile(), [{ ...made, startDate: '2027-01-01', endDate: '2027-01-30' }], NOW)?.reason, 'free_season_used');
    assert.equal(goalCreateRefusal(null, [], NOW), null, 'the account gate comes first');
  });
});
