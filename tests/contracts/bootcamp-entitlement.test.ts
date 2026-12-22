import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_SEASON_DAYS,
  GUIDE_LANDING_DAYS,
  PASS_PAUSE_MAX_DAYS,
  PASS_REQUIRED,
  PAUSE_REFUSAL_MESSAGES_FA,
  RENEWAL_REMINDER_DAYS,
  applyPassPurchase,
  applyPause,
  applyResume,
  canMarkGuideLessons,
  canReadGuideDay,
  decideCycleCreate,
  decideGoalCreate,
  decidePause,
  hasUsablePass,
  inclusiveDaySpan,
  passFieldsFromServer,
  passRequiredMessageFa,
  resolveOfferStatus,
} from '../../shared/offer/entitlement.js';
import { GUIDE_PROGRAM, getGuideProgram, guideDayForCycleDay } from '../../shared/offer/guideProgram.js';
import { guideProgramFor } from '../../server/bootcamp/guideLessons.js';
import { getNextMoveByContext, NEXT_MOVE_PLAYBOOK } from '../../src/features/return-path/nextMovePlaybook.js';
import { CYCLE_PASS_PLAN_IDS, getPlanById, isValidPlanId, per30DaysToman, PLANS, tomanToRial } from '../../shared/config/plans.js';

const DAY = 86400000;
const NOW = new Date('2026-04-09T12:00:00.000Z');
const iso = (offsetDays: number) => new Date(NOW.getTime() + offsetDays * DAY).toISOString();

describe('Cycle Pass offer: status, landing, content, plans', () => {
  it('exposes a data-driven guided program with day 1 preview', () => {
    const program = getGuideProgram();
    assert.equal(program.durationDays, program.days.length);
    assert.ok(program.days.length >= 1);
    assert.doesNotMatch(program.title, /۲۱/);
    const day1 = GUIDE_PROGRAM.days.find((d) => d.dayIndex === 1);
    assert.ok(day1);
    assert.equal(day1?.isPreview, true);
  });

  it('guide content never claims scoring outside the battlefield', () => {
    const text = JSON.stringify(guideProgramFor('full'));
    assert.doesNotMatch(text, /(^|[\s"«])جان([\s»"،]|$)|اهدا|امتیاز می‌گیری/);
  });

  it('reading: full and landing read every lesson, preview reads only preview lessons', () => {
    assert.equal(canReadGuideDay('preview', true), true);
    assert.equal(canReadGuideDay('preview', false), false);
    assert.equal(canReadGuideDay('landing', false), true);
    assert.equal(canReadGuideDay('full', false), true);
  });

  it('marking lessons read is open only while a plan is active', () => {
    assert.equal(canMarkGuideLessons('full'), true);
    assert.equal(canMarkGuideLessons('landing'), false);
    assert.equal(canMarkGuideLessons('preview'), false);
  });

  it('an active pass carries full guide access and counts days left', () => {
    const s = resolveOfferStatus({ passPlanId: 'cycle_pass_90d', passExpiresAt: iso(22) }, NOW);
    assert.equal(s.pass, 'active');
    assert.equal(s.planId, 'cycle_pass_90d');
    assert.equal(s.guide, 'full');
    assert.equal(s.daysLeft, 22);
    assert.equal(s.endingSoon, false);
    assert.equal(hasUsablePass(s), true);
  });

  it('the in-app reminder window starts at RENEWAL_REMINDER_DAYS left', () => {
    assert.equal(resolveOfferStatus({ passExpiresAt: iso(RENEWAL_REMINDER_DAYS) }, NOW).endingSoon, true);
    assert.equal(resolveOfferStatus({ passExpiresAt: iso(RENEWAL_REMINDER_DAYS + 1) }, NOW).endingSoon, false);
  });

  it(`after the end: ${GUIDE_LANDING_DAYS}-day read-only landing, then preview`, () => {
    const landing = resolveOfferStatus({ passExpiresAt: iso(-1) }, NOW);
    assert.equal(landing.pass, 'ended');
    assert.equal(landing.guide, 'landing');
    assert.equal(landing.landingDaysLeft, GUIDE_LANDING_DAYS - 1);
    assert.equal(landing.landingEndsAt, iso(GUIDE_LANDING_DAYS - 1));
    assert.equal(hasUsablePass(landing), false);

    const after = resolveOfferStatus({ passExpiresAt: iso(-GUIDE_LANDING_DAYS - 1) }, NOW);
    assert.equal(after.guide, 'preview');
    assert.equal(after.landingEndsAt, null);

    const never = resolveOfferStatus({}, NOW);
    assert.equal(never.pass, 'none');
    assert.equal(never.guide, 'preview');
    assert.equal(never.endsAt, null);
  });

  it('bridge: cycle day maps to the guide day only inside the guide length', () => {
    const program = getGuideProgram();
    assert.equal(guideDayForCycleDay(1, program), 1);
    assert.equal(guideDayForCycleDay(program.durationDays, program), program.durationDays);
    assert.equal(guideDayForCycleDay(program.durationDays + 1, program), null);
    assert.equal(guideDayForCycleDay(0, program), null);
  });

  it('catalog: exactly the two Cycle Pass plans at the decided prices (owner-decisions ت۹)', () => {
    assert.deepEqual(PLANS.map((p) => p.id), ['cycle_pass_90d', 'cycle_pass_annual']);
    assert.deepEqual([...CYCLE_PASS_PLAN_IDS], ['cycle_pass_90d', 'cycle_pass_annual']);
    const short = getPlanById('cycle_pass_90d');
    const annual = getPlanById('cycle_pass_annual');
    assert.equal(short?.priceToman, 189000);
    assert.equal(short?.durationDays, 90);
    assert.equal(annual?.priceToman, 590000);
    assert.equal(annual?.durationDays, 365);
    // No preselection, no "most popular" badge (pricing research, presentation rule).
    assert.ok(PLANS.every((p) => !p.isPopular));
    for (const old of ['bootcamp_monthly', 'samurai_90days', 'samurai_annual']) {
      assert.equal(isValidPlanId(old), false, old);
    }
  });

  it('per-30-day equivalent and the one toman to rial conversion', () => {
    assert.equal(per30DaysToman(getPlanById('cycle_pass_90d')!), 63000);
    assert.equal(per30DaysToman(getPlanById('cycle_pass_annual')!), 48500);
    assert.equal(tomanToRial(189000), 1890000);
  });
});

describe('Cycle Pass: purchase, pause and resume (ADR-040)', () => {
  it('purchase without a pass starts now; renewal extends from the current end with no gap', () => {
    const first = applyPassPurchase({}, 'cycle_pass_90d', 90, NOW);
    assert.equal(first.passExpiresAt, iso(90));
    const renewed = applyPassPurchase(first, 'cycle_pass_90d', 90, new Date(NOW.getTime() + 85 * DAY));
    assert.equal(renewed.passExpiresAt, iso(180));
    const late = applyPassPurchase({ passExpiresAt: iso(-10) }, 'cycle_pass_annual', 365, NOW);
    assert.equal(late.passExpiresAt, iso(365));
    assert.equal(late.passPlanId, 'cycle_pass_annual');
  });

  it('a pause freezes days left and pushes the end by the paused time', () => {
    const pass = { passPlanId: 'cycle_pass_90d', passExpiresAt: iso(40) };
    const paused = applyPause(pass, NOW);
    const at10 = new Date(NOW.getTime() + 10 * DAY);
    const s = resolveOfferStatus(paused, at10);
    assert.equal(s.pass, 'paused');
    assert.equal(s.daysLeft, 40);
    assert.equal(s.endsAt, iso(50));
    assert.equal(s.guide, 'full');
    assert.equal(s.pauseEndsAt, iso(PASS_PAUSE_MAX_DAYS));
    const resumed = applyResume(paused, at10);
    assert.equal(resumed.passExpiresAt, iso(50));
    assert.equal(resumed.passPausedAt, null);
    assert.equal(resolveOfferStatus(resumed, at10).daysLeft, 40);
  });

  it(`a pause ends by itself after ${PASS_PAUSE_MAX_DAYS} days and credits no more`, () => {
    const paused = applyPause({ passExpiresAt: iso(5) }, NOW);
    const late = new Date(NOW.getTime() + (PASS_PAUSE_MAX_DAYS + 3) * DAY);
    const s = resolveOfferStatus(paused, late);
    assert.equal(s.pass, 'active');
    assert.equal(s.endsAt, iso(5 + PASS_PAUSE_MAX_DAYS));
    assert.equal(s.daysLeft, 2);
  });

  it('a purchase while paused extends the stored end and keeps the pause running', () => {
    const paused = applyPause({ passExpiresAt: iso(10) }, NOW);
    const bought = applyPassPurchase(paused, 'cycle_pass_90d', 90, new Date(NOW.getTime() + 2 * DAY));
    assert.equal(bought.passExpiresAt, iso(100));
    assert.equal(bought.passPausedAt, paused.passPausedAt);
  });

  it('pause rules: only an active pass, only between seasons, once per gap', () => {
    const active = { passExpiresAt: iso(30) };
    const seasonCreated = iso(-20);
    assert.deepEqual(decidePause({}, { hasOpenOrUpcomingSeason: false, newestSeasonCreatedAt: seasonCreated }, NOW), { allowed: false, reason: 'not_active' });
    assert.deepEqual(decidePause(active, { hasOpenOrUpcomingSeason: true, newestSeasonCreatedAt: seasonCreated }, NOW), { allowed: false, reason: 'season_open' });
    assert.deepEqual(decidePause(active, { hasOpenOrUpcomingSeason: false, newestSeasonCreatedAt: null }, NOW), { allowed: false, reason: 'no_season_yet' });
    assert.deepEqual(decidePause(active, { hasOpenOrUpcomingSeason: false, newestSeasonCreatedAt: seasonCreated }, NOW), { allowed: true });
    const pausedOnce = applyResume(applyPause(active, NOW), new Date(NOW.getTime() + DAY));
    assert.deepEqual(
      decidePause(pausedOnce, { hasOpenOrUpcomingSeason: false, newestSeasonCreatedAt: seasonCreated }, new Date(NOW.getTime() + 2 * DAY)),
      { allowed: false, reason: 'paused_this_gap' }
    );
    // A new season opens a new gap.
    assert.deepEqual(
      decidePause(pausedOnce, { hasOpenOrUpcomingSeason: false, newestSeasonCreatedAt: iso(3) }, new Date(NOW.getTime() + 20 * DAY)),
      { allowed: true }
    );
    assert.match(PAUSE_REFUSAL_MESSAGES_FA.season_open, /بین دو فصل/);
  });
});

describe('Cycle Pass: the two gated creates (402 PASS_REQUIRED)', () => {
  const none = resolveOfferStatus({}, NOW);
  const active = resolveOfferStatus({ passExpiresAt: iso(30) }, NOW);
  const paused = resolveOfferStatus(applyPause({ passExpiresAt: iso(30) }, NOW), NOW);

  it('first season: free once, up to FREE_SEASON_DAYS inclusive', () => {
    assert.equal(inclusiveDaySpan('2027-01-01', '2027-01-30'), 30);
    assert.deepEqual(decideCycleCreate({ status: none, freeSeasonEndsOn: null, startDate: '2027-01-01', endDate: '2027-01-30' }), { allowed: true, consumesFreeSeason: true });
    assert.deepEqual(decideCycleCreate({ status: none, freeSeasonEndsOn: null, startDate: '2027-01-01', endDate: '2027-01-31' }), { allowed: false, reason: 'free_season_length' });
    assert.deepEqual(decideCycleCreate({ status: none, freeSeasonEndsOn: '2027-01-30', startDate: '2027-02-01', endDate: '2027-02-10' }), { allowed: false, reason: 'free_season_used' });
    assert.equal(FREE_SEASON_DAYS, 30);
  });

  it('a usable pass (active or paused) opens any season and never uses the free season', () => {
    for (const status of [active, paused]) {
      assert.deepEqual(decideCycleCreate({ status, freeSeasonEndsOn: '2027-01-30', startDate: '2027-02-01', endDate: '2027-05-01' }), { allowed: true, consumesFreeSeason: false });
      assert.deepEqual(decideCycleCreate({ status, freeSeasonEndsOn: null, startDate: '2027-02-01', endDate: '2027-05-01' }), { allowed: true, consumesFreeSeason: false });
    }
  });

  it('goals: free from the free season to its last day; before it the season comes first, after it a pass', () => {
    const open = { allowed: true };
    assert.deepEqual(decideGoalCreate({ status: none, freeSeasonEndsOn: null, today: '2027-03-01' }), { allowed: false, reason: 'season_first' });
    assert.deepEqual(decideGoalCreate({ status: none, freeSeasonEndsOn: '2027-01-30', today: '2027-01-30' }), open);
    assert.deepEqual(decideGoalCreate({ status: none, freeSeasonEndsOn: '2027-01-30', today: '2027-01-31' }), { allowed: false, reason: 'free_season_used' });
    assert.deepEqual(decideGoalCreate({ status: active, freeSeasonEndsOn: null, today: '2027-06-01' }), open);
    assert.deepEqual(decideGoalCreate({ status: active, freeSeasonEndsOn: '2027-01-30', today: '2027-06-01' }), open);
    assert.deepEqual(decideGoalCreate({ status: paused, freeSeasonEndsOn: '2027-01-30', today: '2027-06-01' }), open);
  });

  it('every refusal has a Persian message that says what stays open', () => {
    assert.match(passRequiredMessageFa('cycle'), /سوابق/);
    assert.match(passRequiredMessageFa('cycle', 'free_season_length'), /۳۰ روز/);
    assert.match(passRequiredMessageFa('goal'), /تیک اهداف فعلی/);
    assert.doesNotMatch(passRequiredMessageFa('goal', 'season_first'), /گذرنامه/);
    assert.equal(PASS_REQUIRED, 'PASS_REQUIRED');
  });

  it('client profile copies only the server pass fields', () => {
    assert.deepEqual(passFieldsFromServer({ passPlanId: 'cycle_pass_90d', passExpiresAt: iso(1), isVip: true, freeSeasonEndsOn: '' }), {
      passPlanId: 'cycle_pass_90d', passExpiresAt: iso(1), passPausedAt: null, passLastPauseAt: null, freeSeasonEndsOn: null,
    });
  });
});

describe('Return-path differentiator (detachable)', () => {
  it('provides short next-move playbook entries', () => {
    assert.ok(NEXT_MOVE_PLAYBOOK.length >= 4);
    const move = getNextMoveByContext('time');
    assert.match(move.nextMoveFa, /عادت|دقیق/);
  });
});

describe('Guide path simulation: 90-day pass bought on season day 1', () => {
  const program = getGuideProgram();
  const start = new Date('2027-01-01T12:00:00.000Z');
  const at = (cycleDay: number) => new Date(start.getTime() + (cycleDay - 1) * DAY);
  const bought = applyPassPurchase({}, 'cycle_pass_90d', 90, at(1));
  const offerOn = (cycleDay: number, fields = bought) => resolveOfferStatus(fields, at(cycleDay));

  it('suggests the lesson for cycle days inside the program, then reports it finished', () => {
    for (let d = 1; d <= 90; d++) {
      assert.equal(guideDayForCycleDay(d, program), d <= program.durationDays ? d : null, `cycle day ${d}`);
    }
  });

  it('days 1..90: full guide; the manual-renewal reminder only in the last 7 days', () => {
    for (let d = 1; d <= 90; d++) {
      const offer = offerOn(d);
      assert.equal(offer.pass, 'active', `day ${d}`);
      assert.equal(offer.guide, 'full', `day ${d}`);
      assert.equal(offer.daysLeft, 91 - d, `day ${d}`);
      assert.equal(offer.endingSoon, 91 - d <= RENEWAL_REMINDER_DAYS, `day ${d}`);
    }
  });

  it(`day 91..${90 + GUIDE_LANDING_DAYS}: read-only landing; then preview`, () => {
    for (let d = 91; d < 91 + GUIDE_LANDING_DAYS; d++) {
      const offer = offerOn(d);
      assert.equal(offer.pass, 'ended', `day ${d}`);
      assert.equal(offer.guide, 'landing', `day ${d}`);
      assert.equal(offer.landingDaysLeft, 91 + GUIDE_LANDING_DAYS - d, `day ${d}`);
      assert.equal(canReadGuideDay(offer.guide, false), true);
      assert.equal(canMarkGuideLessons(offer.guide), false);
    }
    const after = offerOn(91 + GUIDE_LANDING_DAYS);
    assert.equal(after.guide, 'preview');
    assert.equal(canReadGuideDay(after.guide, false), false);
    assert.equal(canReadGuideDay(after.guide, true), true);
  });

  it('manual renewal inside the reminder window extends from the current end, with no landing gap', () => {
    const renewed = applyPassPurchase(bought, 'cycle_pass_90d', 90, at(88));
    for (let d = 88; d <= 180; d++) assert.equal(offerOn(d, renewed).guide, 'full', `day ${d}`);
    assert.equal(offerOn(181, renewed).guide, 'landing');
  });
});

describe('Cycle Pass: client preflight asks the same decisions as the server', () => {
  it('client refusals mirror decideCycleCreate / decideGoalCreate and judge goals by passGateToday', async () => {
    const { cycleCreateRefusal, goalCreateRefusal, seasonFormDefaultLength } = await import('../../src/app/passGateClient.js');
    const { passGateToday } = await import('../../shared/offer/entitlement.js');
    const now = new Date('2027-02-10T12:00:00.000Z');
    const today = passGateToday(now.getTime());
    assert.ok(today <= '2027-02-10');
    const fresh = { id: 'u', name: 'n', email: '', phoneNumber: '', isAdmin: false, freeSeasonEndsOn: null } as any;
    assert.equal(cycleCreateRefusal(fresh, { startDate: '2027-02-10', endDate: '2027-03-11' }, now), null);
    assert.match(cycleCreateRefusal(fresh, { startDate: '2027-02-10', endDate: '2027-05-10' }, now)!, /۳۰ روز/);
    const used = { ...fresh, freeSeasonEndsOn: '2027-01-30' };
    assert.match(cycleCreateRefusal(used, { startDate: '2027-02-10', endDate: '2027-03-11' }, now)!, /سوابق/);
    assert.equal(goalCreateRefusal(used, [], now)?.reason, 'free_season_used');
    assert.equal(goalCreateRefusal({ ...fresh, freeSeasonEndsOn: today }, [], now), null);
    assert.equal(goalCreateRefusal(fresh, [], now)?.reason, 'season_first');
    // A free season just made on this device (profile not refreshed yet) already opens its goals.
    const made = { id: 'c1', title: 'فصل', startDate: '2027-02-10', endDate: '2027-03-11' } as any;
    assert.equal(goalCreateRefusal(fresh, [made], now), null);
    assert.equal(goalCreateRefusal(fresh, [{ ...made, id: 'cycle-1' }], now)?.reason, 'season_first', 'the sample is not a season');
    const paid = { ...used, passPlanId: 'cycle_pass_90d', passExpiresAt: '2027-04-01T00:00:00.000Z' };
    assert.equal(cycleCreateRefusal(paid, { startDate: '2027-02-10', endDate: '2027-05-10' }, now), null);
    assert.equal(goalCreateRefusal(paid, [], now), null);
    // The season form opens at the free length only while the free season is unused and no pass is usable,
    // so a plain «start» never meets a 402; afterwards (or with a pass) the form keeps its own default.
    assert.equal(seasonFormDefaultLength(fresh, now), 30);
    assert.equal(seasonFormDefaultLength(used, now), null);
    assert.equal(seasonFormDefaultLength({ ...fresh, passPlanId: 'cycle_pass_90d', passExpiresAt: '2027-04-01T00:00:00.000Z' }, now), null);
    assert.equal(seasonFormDefaultLength(null, now), null);
    // Without an account the client never refuses (the account gate comes first).
    assert.equal(cycleCreateRefusal(null, { startDate: '2027-02-10', endDate: '2027-05-10' }, now), null);
  });
});
