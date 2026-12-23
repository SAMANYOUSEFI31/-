/** Wave G1 (ADR-052 §1, §3): yesterday's card after a lone slip, and «روز سخت» as a return move. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Cycle, DailyLog } from '../../shared/types.js';
import { hardDayMove, hardDayStep } from '../../shared/engine/hardDay.js';
import { isLoneSlip } from '../../shared/engine/returnAbsence.js';
import { RETURN_MOVE_MAX_CHARS } from '../../shared/engine/returnMove.js';
import { MissedDayReviewCard } from '../../src/features/autopsy/MissedDayReviewCard.js';
import { NextMoveCard } from '../../src/features/return-path/NextMoveCard.js';

const cycle = {
  id: 's1', title: 'فصل', startDate: '2026-12-01', endDate: '2026-12-30', lengthDays: 30,
  targetTheme: 'معنا', meaningSource: 'user', rules: [], isArchived: false,
} as unknown as Cycle;
const full = { wakeUp: true, workout: true, study: true, journal: true };
const none = { wakeUp: false, workout: false, study: false, journal: false };
const log = (day: number, pillars: Partial<DailyLog>, extra: Partial<DailyLog> = {}): DailyLog => {
  const date = `2026-12-${String(day).padStart(2, '0')}`;
  return { id: `l-${date}`, cycleId: 's1', date, ...none, ...pillars, ...extra } as DailyLog;
};
const partial = { wakeUp: true };
const on = (day: number, logs: DailyLog[], c = cycle) => isLoneSlip(c, logs, `2026-12-${String(day).padStart(2, '0')}`);

describe('isLoneSlip', () => {
  it('standard, standard, then an unlogged or incomplete yesterday', () => {
    assert.equal(on(4, [log(1, full), log(2, full)]), true);
    assert.equal(on(4, [log(1, full), log(2, full), log(3, partial)]), true);
    assert.equal(on(3, [log(1, full)]), true, 'one standard day before is enough');
  });

  it('any other recent slip keeps the current text', () => {
    assert.equal(on(4, [log(1, full), log(2, partial)]), false);
    assert.equal(on(4, [log(1, full)]), false);
    assert.equal(on(4, [log(1, full), log(2, partial, { autopsyNotes: 'x' })]), false);
  });

  it('looks back three days, not further', () => {
    assert.equal(on(6, [log(2, full), log(3, full), log(4, full)]), true);
    assert.equal(on(6, [log(3, full), log(4, full)]), false);
  });

  it('needs a day of the same season before yesterday', () => {
    assert.equal(on(2, []), false, 'the first day of the season has nothing before it');
    assert.equal(on(1, []), false);
    const short = { ...cycle, endDate: '2026-12-02' } as Cycle;
    assert.equal(on(4, [log(1, full), log(2, full)], short), false, 'yesterday is after the season');
  });

  it('a standard yesterday is not a slip', () => {
    assert.equal(on(4, [log(1, full), log(2, full), log(3, full)]), false);
  });
});

describe("yesterday's card text", () => {
  const card = (variant: 'incomplete' | 'unlogged', loneSlip: boolean, pillars: React.ReactNode = 'P') =>
    renderToStaticMarkup(
      React.createElement(MissedDayReviewCard, {
        unresolvedLogs: [log(3, partial)], variant, loneSlip, pillars, onReview() {}, onDismiss() {},
      })
    );

  it('says one day does not undo the habit only after a lone slip', () => {
    assert.match(card('unlogged', true), /یک روز جاافتاده عادت را از بین نمی‌برد؛ مهم امروز است\./);
    assert.match(card('incomplete', true), /یک روز ناقص عادت را از بین نمی‌برد؛ مهم امروز است\./);
    assert.match(card('unlogged', false), /ثبت‌نشدن یعنی شکست نیست/);
    assert.match(card('incomplete', false), /مرور اختیاری است/);
    assert.doesNotMatch(card('unlogged', false) + card('incomplete', false), /از بین نمی‌برد/);
  });

  it('without the pillar tiles the text is unchanged', () => {
    assert.equal(card('unlogged', true, null), card('unlogged', false, null));
    assert.equal(card('incomplete', true, null), card('incomplete', false, null));
  });
});

describe('«روز سخت» offer', () => {
  const walk = { id: 'walk', title: 'پیاده‌روی', minimumVersion: ' ۱۰ دقیقه ' };
  const read = { id: 'read', title: 'مطالعه', minimumVersion: '۵ صفحه' };
  const bare = { id: 'bare', title: 'زبان', minimumVersion: null };
  const focus = (due: string[], done: string[] = []) => ({ dueGoalHabitIds: due, doneGoalHabitIds: new Set(done) });

  it("comes from today's mission, else the first due step that has one", () => {
    const all = [bare, walk, read];
    assert.deepEqual(hardDayStep(all, focus(['bare', 'walk', 'read']), 'read'), { title: 'مطالعه', minimum: '۵ صفحه' });
    assert.deepEqual(hardDayStep(all, focus(['bare', 'walk', 'read']), null), { title: 'پیاده‌روی', minimum: '۱۰ دقیقه' });
  });

  it('is absent when the step is done, has no text, or is not due', () => {
    assert.equal(hardDayStep([walk, read], focus(['walk', 'read'], ['walk']), 'walk'), null);
    assert.equal(hardDayStep([walk, bare], focus(['walk', 'bare']), 'bare'), null);
    assert.equal(hardDayStep([walk], focus([]), null), null);
  });

  it('names the step in the move, and never cuts the text', () => {
    assert.equal(hardDayMove({ title: 'پیاده‌روی', minimum: '۱۰ دقیقه' }), 'پیاده‌روی: ۱۰ دقیقه');
    const long = 'الف'.repeat(40);
    assert.equal(long.length, RETURN_MOVE_MAX_CHARS);
    assert.equal(hardDayMove({ title: 'پیاده‌روی', minimum: long }), long);
  });

  it('the card shows it only when there is one, not picked by default', () => {
    const html = (hardDay: { title: string; minimum: string } | null) =>
      renderToStaticMarkup(React.createElement(NextMoveCard, { embedded: true, hardDay }));
    assert.match(html({ title: 'پیاده‌روی', minimum: '۱۰ دقیقه' }), /aria-pressed="false"[^>]*next-move-hard-day/);
    assert.match(html({ title: 'پیاده‌روی', minimum: '۱۰ دقیقه' }), /روز سخت: ۱۰ دقیقه/);
    assert.doesNotMatch(html(null), /روز سخت/);
  });
});
