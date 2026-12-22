/** N5 (ADR-041 §8): one quiet guide line, only for a reader who can open the lesson. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { guideHint, HARD_DAY_LESSON } from '../../src/app/guideHint.js';
import type { Cycle, UserProfile } from '../../shared/types.js';

const now = new Date('2027-01-10T12:00:00Z');
const cycle = (over: Partial<Cycle> = {}) =>
  ({ id: 'c1', title: 'فصل', startDate: '2027-01-03', endDate: '2027-04-02', ...over }) as Cycle;
const paid = { passPlanId: 'cycle_pass_annual', passExpiresAt: '2027-06-01T00:00:00Z' } as unknown as UserProfile;
const free = {} as UserProfile;

describe('guideHint', () => {
  it('gives the lesson of the season day to a pass holder', () => {
    assert.equal(guideHint(paid, cycle(), '2027-01-10', 'today', now)?.day, 8);
  });
  it('gives the hard-day lesson after an autopsy', () => {
    const hint = guideHint(paid, cycle(), '2027-01-10', 'hardDay', now);
    assert.equal(hint?.day, HARD_DAY_LESSON);
    assert.match(hint!.title, /^روز سخت/);
  });
  it('is silent without access to the lesson', () => {
    assert.equal(guideHint(free, cycle(), '2027-01-10', 'today', now), null);
    assert.equal(guideHint(free, cycle(), '2027-01-10', 'hardDay', now), null);
    assert.equal(guideHint(null, cycle(), '2027-01-10', 'today', now), null);
  });
  it('is silent after day 21, before the season, in the sample and in an archived season', () => {
    for (const kind of ['today', 'hardDay'] as const) {
      assert.equal(guideHint(paid, cycle(), '2027-01-24', kind, now), null);
      assert.equal(guideHint(paid, cycle(), '2027-01-02', kind, now), null);
      assert.equal(guideHint(paid, cycle({ id: 'cycle-1' }), '2027-01-10', kind, now), null);
      assert.equal(guideHint(paid, cycle({ isArchived: true }), '2027-01-10', kind, now), null);
      assert.equal(guideHint(paid, null, '2027-01-10', kind, now), null);
    }
  });
});
