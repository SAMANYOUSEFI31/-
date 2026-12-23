/**
 * F4 (ADR-047 §2, §3, §5): what the app says about months before and after paying. Every sentence
 * comes from the same rule the server opens months with, so it cannot promise something else.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { monthEndNoteFa, purchaseOutcome } from '../../src/app/passGateClient.js';
import { EveningReminderSection } from '../../src/features/profile/components/EveningReminderSection.js';
import { PLANS } from '../../shared/config/plans.js';
import { passGateToday } from '../../shared/offer/entitlement.js';
import { SEASON_DAYS, seasonMonthEnd } from '../../shared/engine/seasonMonths.js';
import { addDaysToDate, formatPersianDate } from '../../shared/utils/dateUtils.js';
import type { Cycle, UserProfile } from '../../shared/types.js';

const NOW = new Date('2027-03-10T12:00:00Z');
const today = passGateToday(NOW.getTime());
const [pass90, annual] = PLANS;

/** A season whose day `day` is today, with its first `open` months open. */
function season(day: number, open = 1, over: Partial<Cycle> = {}): Cycle {
  const startDate = addDaysToDate(today, 1 - day);
  return {
    id: 'c1', title: 'فصل', startDate, endDate: seasonMonthEnd(startDate, open), lengthDays: SEASON_DAYS, passMonths: open - 1, ...over,
  } as Cycle;
}
const profile = (s: Cycle | null, over: Partial<UserProfile> = {}) =>
  ({ id: 'u', freeSeasonEndsOn: s ? seasonMonthEnd(s.startDate, 1) : null, ...over }) as UserProfile;

describe('payment dialog: what this pass opens for this account', () => {
  it('a running free month: two months now, the rest for later, and the same day whenever it is bought', () => {
    for (const day of [1, 5, 30, 31, 33]) {
      const s = season(day);
      const short = purchaseOutcome(profile(s), [s], pass90, NOW);
      assert.equal(short.coversFa, 'ماه دوم و سوم این فصل، و ۱ ماه برای فصل بعد', `day ${day}`);
      assert.ok(short.whenFa.includes(formatPersianDate(seasonMonthEnd(s.startDate, 3))), `day ${day}`);
      assert.equal(short.whenFa.includes('خرید زودتر'), day <= 30, `day ${day}`);
      assert.equal(purchaseOutcome(profile(s), [s], annual, NOW).coversFa, 'ماه دوم و سوم این فصل، و ۱۰ ماه برای فصل‌های بعد');
    }
  });
  it('more than three days after the open part, the choice is the user\'s', () => {
    const s = season(45);
    const out = purchaseOutcome(profile(s), [s], pass90, NOW);
    assert.equal(out.coversFa, null);
    assert.match(out.whenFa, /ادامهٔ همین فصل یا فصل تازه/);
  });
  it('after «ادامهٔ فصل» was asked, the late purchase names that season', () => {
    const s = season(45);
    const out = purchaseOutcome(profile(s), [s], pass90, NOW, { goingOnId: s.id });
    assert.equal(out.coversFa, 'ماه دوم و سوم این فصل، و ۱ ماه برای فصل بعد');
    assert.equal(out.whenFa.includes('فصل تازه'), false);
    assert.equal(purchaseOutcome(profile(s), [s], pass90, NOW, { goingOnId: 'other' }).coversFa, null);
  });
  it('«خرید زودتر» follows the user\'s own day, not the gate\'s', () => {
    const s = season(30);
    const whenFa = (logicalToday: string) => purchaseOutcome(profile(s), [s], pass90, NOW, { logicalToday }).whenFa;
    assert.ok(whenFa(today).includes('خرید زودتر'));
    assert.equal(whenFa(addDaysToDate(today, 1)).includes('خرید زودتر'), false);
  });
  it('no season to open: months wait, and the free month is never taken from the pass', () => {
    assert.match(purchaseOutcome(profile(null), [], pass90, NOW).whenFa, /ماه اولِ فصل اول رایگان است/);
    for (const s of [season(40, 3), season(61), season(20, 1, { reportRead: true })])
      assert.match(purchaseOutcome(profile(s), [s], pass90, NOW).whenFa, /با شروع فصل بعدی/);
  });
});

describe('«مسیر»: the quiet line before the open month ends', () => {
  const note = (day: number, over: Partial<UserProfile> = {}, open = 1, c: Partial<Cycle> = {}) => {
    const s = season(day, open, c);
    return monthEndNoteFa(profile(s, over), [s], s, today);
  };
  it('days 24 to 30 only, with the date and the condition', () => {
    assert.equal(note(23), null);
    assert.equal(note(31), null);
    for (const day of [24, 30]) assert.match(note(day)!, /^ماه اول .* تمام می‌شود\. .*ماه دوم با گذرنامهٔ فصل باز می‌شود\.$/);
    assert.match(note(55, {}, 2)!, /^ماه دوم .*ماه سوم با گذرنامه/);
  });
  it('says nothing when there is nothing left to open', () => {
    assert.equal(note(88, {}, 3), null);
    assert.equal(note(28, {}, 1, { reportRead: true }), null);
    assert.equal(note(28, {}, 1, { lengthDays: 30 }), null);
  });
  it('a free month cut short by its window: the open days end, not the month', () => {
    const s = season(10);
    s.endDate = addDaysToDate(today, 2);
    assert.match(monthEndNoteFa(profile(s, { freeSeasonEndsOn: s.endDate }), [s], s, today)!, /^بخش بازِ این فصل .*بقیهٔ ماه اول و ماه دوم با گذرنامه/);
  });
  it('never presses: no countdown, loss or purchase verb', () => {
    assert.doesNotMatch(note(29)!, /فقط|از دست|مانده|بخر|فرصت/);
  });
});

describe('calendar reminder', () => {
  it('says which day it ends on and what to do when a new month opens', () => {
    (globalThis as any).window ??= { location: { origin: 'https://app.example.ir' } };
    const html = renderToStaticMarkup(createElement(EveningReminderSection, { range: { from: today, until: '2027-04-02' } }));
    assert.ok(html.includes(formatPersianDate('2027-04-02')));
    assert.match(html, /یادآور قبلی را از/);
  });
});
