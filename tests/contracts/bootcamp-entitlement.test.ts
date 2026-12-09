import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessBootcampDay,
  resolveBootcampEntitlement,
} from '../../src/features/bootcamp/entitlement.js';
import { getBootcampProgram, getBootcampDay } from '../../src/features/bootcamp/content/guide21.js';
import { getNextMoveByContext, NEXT_MOVE_PLAYBOOK } from '../../src/features/return-path/nextMovePlaybook.js';
import { getPlanById, isBootcampPlan, PLANS } from '../../src/config/plans.js';
import { applyPlanEntitlementsToUser } from '../../server/bootcamp/store.js';

describe('Bootcamp MVP: entitlement, content, plans', () => {
  it('exposes a data-driven guided program with day 1 preview', () => {
    const program = getBootcampProgram();
    assert.equal(program.durationDays, program.days.length);
    assert.ok(program.days.length >= 1);
    assert.doesNotMatch(program.title, /۲۱/);
    const day1 = getBootcampDay(1);
    assert.ok(day1);
    assert.equal(day1?.isPreview, true);
  });

  it('gates non-preview days without entitlement', () => {
    assert.equal(canAccessBootcampDay(1, false, true), true);
    assert.equal(canAccessBootcampDay(2, false, false), false);
    assert.equal(canAccessBootcampDay(2, true, false), true);
  });

  it('resolves VIP union and bootcamp subscription, including grace', () => {
    const now = new Date('2026-04-09T12:00:00.000Z');
    const vip = resolveBootcampEntitlement({
      isVip: true,
      vipExpiresAt: '2026-05-01T00:00:00.000Z',
      now,
    });
    assert.equal(vip.entitled, true);
    assert.equal(vip.reason, 'vip');

    const sub = resolveBootcampEntitlement({
      isVip: false,
      bootcampExpiresAt: '2026-04-20T00:00:00.000Z',
      now,
    });
    assert.equal(sub.entitled, true);
    assert.equal(sub.reason, 'bootcamp_subscription');

    const grace = resolveBootcampEntitlement({
      isVip: false,
      bootcampExpiresAt: '2026-04-08T00:00:00.000Z',
      now,
    });
    assert.equal(grace.entitled, true);
    assert.equal(grace.reason, 'grace');
    assert.equal(grace.inGrace, true);

    const none = resolveBootcampEntitlement({
      isVip: false,
      bootcampExpiresAt: '2026-03-01T00:00:00.000Z',
      now,
    });
    assert.equal(none.entitled, false);
    assert.equal(none.previewOnly, true);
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
