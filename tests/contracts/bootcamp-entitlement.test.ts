import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GUIDE_LANDING_DAYS,
  RENEWAL_REMINDER_DAYS,
  addPassMonths,
  canMarkGuideLessons,
  canReadGuideDay,
  endOfPassDay,
  hasUsablePass,
  passFieldsFromServer,
  resolveOfferStatus,
  spendPassMonths,
} from '../../shared/offer/entitlement.js';
import { GUIDE_PROGRAM, getGuideProgram, guideDayForCycleDay } from '../../shared/offer/guideProgram.js';
import { guideProgramFor } from '../../server/bootcamp/guideLessons.js';
import { getNextMoveByContext, NEXT_MOVE_PLAYBOOK } from '../../src/features/return-path/nextMovePlaybook.js';
import { CYCLE_PASS_PLAN_IDS, getPlanById, isValidPlanId, perMonthToman, PLANS, tomanToRial } from '../../shared/config/plans.js';

const DAY = 86400000;
const NOW = new Date('2026-04-09T12:00:00.000Z');
/** The gates' today at NOW, and stored ends counted from it. */
const day = (offset: number) => new Date(Date.parse('2026-04-08T00:00:00Z') + offset * DAY).toISOString().slice(0, 10);
const endsOn = (offset: number) => endOfPassDay(day(offset));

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

  it('an opened month carries full guide access and counts days left to its last day', () => {
    const s = resolveOfferStatus({ passPlanId: 'cycle_pass_90d', passExpiresAt: endsOn(22) }, NOW);
    assert.equal(s.pass, 'active');
    assert.equal(s.planId, 'cycle_pass_90d');
    assert.equal(s.guide, 'full');
    assert.equal(s.openThrough, day(22));
    assert.equal(s.daysLeft, 22);
    assert.equal(s.endingSoon, false);
    assert.equal(hasUsablePass(s), true);
  });

  it('unopened months never end: no days run down, no reminder, full guide', () => {
    const waiting = resolveOfferStatus({ passMonthsLeft: 2 }, NOW);
    assert.deepEqual([waiting.pass, waiting.guide, waiting.monthsLeft, waiting.daysLeft, waiting.endingSoon], ['active', 'full', 2, null, false]);
    // Even when the last opened month ended long ago (a gap between seasons burns nothing).
    const gap = resolveOfferStatus({ passMonthsLeft: 1, passExpiresAt: endsOn(-200) }, NOW);
    assert.deepEqual([gap.pass, gap.guide], ['active', 'full']);
    for (const bad of [null, undefined, NaN, -3, 0.9]) {
      assert.equal(resolveOfferStatus({ passMonthsLeft: bad as number }, NOW).pass, 'none', String(bad));
    }
  });

  it('the in-app reminder starts at RENEWAL_REMINDER_DAYS left, only when no month is left to open', () => {
    assert.equal(resolveOfferStatus({ passExpiresAt: endsOn(RENEWAL_REMINDER_DAYS) }, NOW).endingSoon, true);
    assert.equal(resolveOfferStatus({ passExpiresAt: endsOn(RENEWAL_REMINDER_DAYS + 1) }, NOW).endingSoon, false);
    assert.equal(resolveOfferStatus({ passExpiresAt: endsOn(1), passMonthsLeft: 1 }, NOW).endingSoon, false);
  });

  it(`after the last month: ${GUIDE_LANDING_DAYS}-day read-only landing, then preview`, () => {
    assert.equal(resolveOfferStatus({ passExpiresAt: endsOn(0) }, NOW).pass, 'active', 'its last day is still open');
    const landing = resolveOfferStatus({ passExpiresAt: endsOn(-1) }, NOW);
    assert.equal(landing.pass, 'ended');
    assert.equal(landing.guide, 'landing');
    assert.equal(landing.landingDaysLeft, GUIDE_LANDING_DAYS - 1);
    assert.equal(landing.landingEndsOn, day(GUIDE_LANDING_DAYS - 1));
    assert.equal(hasUsablePass(landing), false);

    const after = resolveOfferStatus({ passExpiresAt: endsOn(-GUIDE_LANDING_DAYS - 1) }, NOW);
    assert.equal(after.guide, 'preview');
    assert.equal(after.landingEndsOn, null);

    const never = resolveOfferStatus({}, NOW);
    assert.equal(never.pass, 'none');
    assert.equal(never.guide, 'preview');
    assert.equal(never.openThrough, null);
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
    assert.equal(short?.seasonMonths, 3);
    assert.equal(annual?.priceToman, 590000);
    assert.equal(annual?.seasonMonths, 12);
    // No preselection, no "most popular" badge (pricing research, presentation rule).
    assert.ok(PLANS.every((p) => !p.isPopular));
    for (const old of ['bootcamp_monthly', 'samurai_90days', 'samurai_annual']) {
      assert.equal(isValidPlanId(old), false, old);
    }
  });

  it('per-month equivalent and the one toman to rial conversion', () => {
    assert.equal(perMonthToman(getPlanById('cycle_pass_90d')!), 63000);
    assert.equal(perMonthToman(getPlanById('cycle_pass_annual')!), 49000);
    assert.equal(tomanToRial(189000), 1890000);
  });
});

describe('Cycle Pass: profile copy', () => {
  it('client profile copies only the server pass fields', () => {
    const passExpiresAt = endsOn(1);
    assert.deepEqual(passFieldsFromServer({ passPlanId: 'cycle_pass_90d', passMonthsLeft: 2, passExpiresAt, isVip: true, freeSeasonEndsOn: '' }), {
      passPlanId: 'cycle_pass_90d', passMonthsLeft: 2, passExpiresAt, freeSeasonEndsOn: null,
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

describe('Guide path simulation: a pass bought on day 1 of the free month', () => {
  const program = getGuideProgram();
  const start = new Date('2027-01-01T14:00:00.000Z');
  const at = (cycleDay: number) => new Date(start.getTime() + cycleDay * DAY);
  // Two of the three months open at once (the season's second and third), one waits.
  const opened = spendPassMonths(addPassMonths({}, 'cycle_pass_90d', 3), 2, '2027-03-31');
  const spent = { ...opened, passMonthsLeft: 0 };

  it('suggests the lesson for cycle days inside the program, then reports it finished', () => {
    for (let d = 1; d <= 90; d++) {
      assert.equal(guideDayForCycleDay(d, program), d <= program.durationDays ? d : null, `cycle day ${d}`);
    }
  });

  it('a month still waiting keeps the guide open with no reminder, however long the gap', () => {
    for (const d of [1, 45, 90, 91, 300]) {
      const offer = resolveOfferStatus(opened, at(d));
      assert.deepEqual([offer.guide, offer.endingSoon], ['full', false], `day ${d}`);
    }
  });

  it(`all months opened: full guide to day 90, reminder in the last ${RENEWAL_REMINDER_DAYS} days, landing, preview`, () => {
    for (let d = 1; d <= 90; d++) {
      const offer = resolveOfferStatus(spent, at(d));
      assert.deepEqual([offer.guide, offer.daysLeft, offer.endingSoon], ['full', 90 - d, 90 - d <= RENEWAL_REMINDER_DAYS], `day ${d}`);
    }
    for (let d = 91; d < 91 + GUIDE_LANDING_DAYS; d++) {
      const offer = resolveOfferStatus(spent, at(d));
      assert.deepEqual([offer.pass, offer.guide], ['ended', 'landing'], `day ${d}`);
    }
    assert.equal(resolveOfferStatus(spent, at(91 + GUIDE_LANDING_DAYS)).guide, 'preview');
  });
});
