import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GUIDE_LANDING_DAYS,
  RENEWAL_REMINDER_DAYS,
  canMarkGuideLessons,
  canReadGuideDay,
  resolveOfferStatus,
} from '../../shared/offer/entitlement.js';
import { getGuideDay, getGuideProgram, guideDayForCycleDay } from '../../shared/offer/guideProgram.js';
import { getNextMoveByContext, NEXT_MOVE_PLAYBOOK } from '../../src/features/return-path/nextMovePlaybook.js';
import { getPlanById, isBootcampPlan, PLANS } from '../../shared/config/plans.js';
import { applyPlanEntitlementsToUser } from '../../server/bootcamp/store.js';

const DAY = 86400000;
const NOW = new Date('2026-04-09T12:00:00.000Z');
const iso = (offsetDays: number) => new Date(NOW.getTime() + offsetDays * DAY).toISOString();

describe('Guide offer: offer status, landing, content, plans', () => {
  it('exposes a data-driven guided program with day 1 preview', () => {
    const program = getGuideProgram();
    assert.equal(program.durationDays, program.days.length);
    assert.ok(program.days.length >= 1);
    assert.doesNotMatch(program.title, /۲۱/);
    const day1 = getGuideDay(1);
    assert.ok(day1);
    assert.equal(day1?.isPreview, true);
  });

  it('guide content never claims scoring outside the battlefield', () => {
    const text = JSON.stringify(getGuideProgram());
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

  it('VIP is a union: it carries full guide access', () => {
    const s = resolveOfferStatus({ isVip: true, vipExpiresAt: iso(22), now: NOW });
    assert.equal(s.plan, 'vip');
    assert.equal(s.guide, 'full');
    assert.equal(s.daysLeft, 22);
    assert.equal(s.endingSoon, false);
  });

  it('guide plan: days left and the in-app reminder window', () => {
    const s = resolveOfferStatus({ isVip: false, bootcampExpiresAt: iso(RENEWAL_REMINDER_DAYS), now: NOW });
    assert.equal(s.plan, 'guide');
    assert.equal(s.guide, 'full');
    assert.equal(s.daysLeft, RENEWAL_REMINDER_DAYS);
    assert.equal(s.endingSoon, true);
    assert.equal(resolveOfferStatus({ bootcampExpiresAt: iso(RENEWAL_REMINDER_DAYS + 1), now: NOW }).endingSoon, false);
  });

  it(`after the end: ${GUIDE_LANDING_DAYS}-day read-only landing, then preview`, () => {
    const landing = resolveOfferStatus({ bootcampExpiresAt: iso(-1), now: NOW });
    assert.equal(landing.plan, 'none');
    assert.equal(landing.guide, 'landing');
    assert.equal(landing.landingDaysLeft, GUIDE_LANDING_DAYS - 1);
    assert.equal(landing.landingEndsAt, iso(GUIDE_LANDING_DAYS - 1));

    const after = resolveOfferStatus({ bootcampExpiresAt: iso(-GUIDE_LANDING_DAYS - 1), now: NOW });
    assert.equal(after.guide, 'preview');
    assert.equal(after.landingEndsAt, null);

    const never = resolveOfferStatus({ now: NOW });
    assert.equal(never.plan, 'none');
    assert.equal(never.guide, 'preview');
    assert.equal(never.endsAt, null);
  });

  it('an expired VIP lands from its own end date', () => {
    const s = resolveOfferStatus({ isVip: true, vipExpiresAt: iso(-2), bootcampExpiresAt: iso(-20), now: NOW });
    assert.equal(s.plan, 'none');
    assert.equal(s.guide, 'landing');
    assert.equal(s.landingDaysLeft, GUIDE_LANDING_DAYS - 2);
  });

  it('bridge: cycle day maps to the guide day only inside the guide length', () => {
    const program = getGuideProgram();
    assert.equal(guideDayForCycleDay(1, program), 1);
    assert.equal(guideDayForCycleDay(program.durationDays, program), program.durationDays);
    assert.equal(guideDayForCycleDay(program.durationDays + 1, program), null);
    assert.equal(guideDayForCycleDay(0, program), null);
  });

  it('catalog includes bootcamp_monthly as primary offer', () => {
    assert.ok(PLANS.some((p) => p.id === 'bootcamp_monthly' && p.isPopular));
    assert.equal(isBootcampPlan('bootcamp_monthly'), true);
    const plan = getPlanById('bootcamp_monthly');
    assert.equal(plan?.priceToman, 249000);
    assert.equal(plan?.durationDays, 30);
  });

  it('bootcamp payment extends bootcampExpiresAt without forcing VIP', () => {
    const now = new Date('2026-04-09T12:00:00.000Z');
    const next = applyPlanEntitlementsToUser(
      {
        isVip: false,
        tier: 'free',
        vipExpiresAt: null,
        bootcampExpiresAt: null,
      },
      'bootcamp_monthly',
      30,
      'bootcamp',
      'REF-1',
      now
    );
    assert.equal(next.isVip, false);
    assert.equal(next.tier, 'bootcamp');
    assert.ok(next.bootcampExpiresAt);
    const exp = new Date(next.bootcampExpiresAt!);
    assert.ok(exp.getTime() > now.getTime());
  });

  it('VIP payment also extends bootcamp entitlement (union)', () => {
    const now = new Date('2026-04-09T12:00:00.000Z');
    const next = applyPlanEntitlementsToUser(
      {
        isVip: false,
        tier: 'free',
        vipExpiresAt: null,
        bootcampExpiresAt: null,
      },
      'samurai_90days',
      90,
      'vip_samurai',
      'REF-2',
      now
    );
    assert.equal(next.isVip, true);
    assert.equal(next.tier, 'vip_samurai');
    assert.ok(next.vipExpiresAt);
    assert.ok(next.bootcampExpiresAt);
  });
});

describe('Return-path differentiator (detachable)', () => {
  it('provides short next-move playbook entries', () => {
    assert.ok(NEXT_MOVE_PLAYBOOK.length >= 4);
    const move = getNextMoveByContext('time');
    assert.match(move.nextMoveFa, /عادت|دقیق/);
  });
});
