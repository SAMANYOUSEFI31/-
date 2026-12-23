/** The one quiet guide line (ADR-041 §8, ADR-047 §5): the next unread lesson, for a reader who can mark it. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { guideHint, HARD_DAY_LESSON } from '../../src/app/guideHint.js';
import type { Cycle, UserProfile } from '../../shared/types.js';

const now = new Date('2027-01-10T12:00:00Z');
const cycle = (over: Partial<Cycle> = {}) =>
  ({ id: 'c1', title: 'فصل', startDate: '2027-01-03', endDate: '2027-04-02', ...over }) as Cycle;
const paid = { passPlanId: 'cycle_pass_annual', passExpiresAt: '2027-06-01T00:00:00Z' } as unknown as UserProfile;
const landing = { passPlanId: 'cycle_pass_annual', passExpiresAt: '2027-01-08T00:00:00Z' } as unknown as UserProfile;
const read = (...days: number[]) => (d: number) => days.includes(d);

describe('guideHint', () => {
  it('a pass bought on day 31 still gets a lesson: the first unread one, not the season day', () => {
    assert.equal(guideHint(paid, cycle(), '2027-02-02', 'next', read(), now)?.day, 1);
    assert.equal(guideHint(paid, cycle(), '2027-02-02', 'next', read(1, 2, 3), now)?.day, 4);
  });
  it('gives the hard-day lesson after an autopsy, until it is read', () => {
    const hint = guideHint(paid, cycle(), '2027-02-20', 'hardDay', read(1), now);
    assert.equal(hint?.day, HARD_DAY_LESSON);
    assert.match(hint!.title, /^روز سخت/);
    assert.equal(guideHint(paid, cycle(), '2027-02-20', 'hardDay', read(HARD_DAY_LESSON), now), null);
  });
  it('is silent for a reader who cannot mark lessons read', () => {
    for (const profile of [{} as UserProfile, landing, null])
      for (const kind of ['next', 'hardDay'] as const)
        assert.equal(guideHint(profile, cycle(), '2027-01-10', kind, read(), now), null);
  });
  it('is silent when all is read, outside the season, and in the sample', () => {
    const all = () => true;
    assert.equal(guideHint(paid, cycle(), '2027-01-10', 'next', all, now), null);
    for (const kind of ['next', 'hardDay'] as const) {
      assert.equal(guideHint(paid, cycle(), '2027-04-03', kind, read(), now), null);
      assert.equal(guideHint(paid, cycle(), '2027-01-02', kind, read(), now), null);
      assert.equal(guideHint(paid, cycle({ id: 'cycle-1' }), '2027-01-10', kind, read(), now), null);
      assert.equal(guideHint(paid, null, '2027-01-10', kind, read(), now), null);
    }
  });
});
