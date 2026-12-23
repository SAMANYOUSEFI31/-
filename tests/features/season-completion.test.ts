/**
 * F1 (ADR-046 §4–§5): completing a season is not archiving it, a day belongs to a season by its
 * date alone, and yesterday comes before the season's end in the due queue.
 */
import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Cycle, DailyLog, Review } from '../../shared/types.js';
import { computeCycleMetrics } from '../../shared/engine/bushidoCalculations.js';
import {
  applyEarlyEnd,
  findLiveCycleOtherThan,
  isCycleEndReviewDue,
  resolveReturnToSeason,
} from '../../shared/engine/cycleEnd.js';
import { pickDefaultCycleId } from '../../shared/engine/cycleSelection.js';
import { findOverlappingCycle, defaultCycleStartDate } from '../../shared/engine/cycleValidation.js';
import { earliestSeasonStartDate, latestSeasonStartDate } from '../../shared/engine/dayEditWindow.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { seasonReturnNoticeFa } from '../../shared/engine/returnAbsence.js';
import { findDueWeeklyWindow } from '../../shared/engine/reviewEngine.js';
import { seasonDays } from '../../shared/engine/seasonDays.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';
import { resolveDueLayer } from '../../src/features/battlefield/dueQueue.js';
import { SeasonOverNotice, seasonOverLine } from '../../src/features/battlefield/components/SeasonOverNotice.js';
import { CycleEndDueCard, cycleEndDueLine } from '../../src/features/reviews/CycleEndDueCard.js';
import { ArchivesCycleEndPanel } from '../../src/features/archives/components/ArchivesCycleEndPanel.js';

const START = '2026-12-01';
const day = (n: number) => addDaysToDate(START, n - 1);
const season = (over: Partial<Cycle> = {}): Cycle =>
  ({ id: 's1', title: 'فصل ۱', startDate: START, endDate: day(90), lengthDays: 90, targetTheme: 'معنا', isArchived: false, reportRead: false, ...over }) as Cycle;
const full = (date: string, cycleId = 's1'): DailyLog =>
  ({ id: `l-${date}`, cycleId, date, wakeUp: true, workout: true, study: true, journal: true }) as DailyLog;
const endReview = (c: Cycle): Review =>
  ({ id: 'r', scope: 'cycle_end', cycleId: c.id, periodStart: c.startDate, periodEnd: c.endDate, decision: 'stop' }) as Review;
const noop = () => {};

describe('no day is counted in two seasons, whatever is archived', () => {
  for (const [name, flags] of [
    ['waiting for its review', {}],
    ['completed', { reportRead: true }],
    ['archived', { reportRead: true, isArchived: true }],
  ] as const) {
    it(`previous season ${name}: the next one cannot take its last days`, () => {
      const first = season(flags);
      const today = day(91);
      const earliest = earliestSeasonStartDate(today); // day 89
      assert.equal(earliest, day(89));
      for (const start of [earliest, day(90)]) {
        assert.equal(findOverlappingCycle(start, addDaysToDate(start, 89), [first])?.id, 's1');
      }
      const start = defaultCycleStartDate([first], today, 90);
      assert.equal(start, day(91));
      const second = season({ id: 's2', startDate: start, endDate: addDaysToDate(start, 89) });
      const logs = [89, 90, 91].map((n) => full(day(n)));
      const counted = [first, second].flatMap((c) =>
        seasonDays(c, logs, day(92), NO_GOAL_FOCUS).filter((d) => d.state === 'standard').map((d) => d.date)
      );
      assert.deepEqual(counted.sort(), [day(89), day(90), day(91)]);
    });
  }
});

describe('a season that is over: dates decide, not the archive flag', () => {
  const today = day(91);
  it('status: ready for review → completed → archived; a running season is active even if flagged', () => {
    const status = (c: Cycle, on = today) => computeCycleMetrics(c, [], [c], on, NO_GOAL_FOCUS).status;
    assert.equal(status(season()), 'ready_for_court');
    assert.equal(status(season({ reportRead: true })), 'completed');
    assert.equal(status(season({ reportRead: true, isArchived: true })), 'archived');
    assert.equal(status(season({ isArchived: true }), day(10)), 'active');
  });
  it('the coach line stops announcing a review that is already saved', () => {
    const line = (c: Cycle) => computeCycleMetrics(c, [full(day(1))], [c], today, NO_GOAL_FOCUS).coachMessage;
    assert.match(line(season()), /مرور پایان فصل آماده است/);
    assert.doesNotMatch(line(season({ reportRead: true })), /مرور پایان فصل/);
  });
  it('no weekly card after the end: not the short last window, not after the review', () => {
    for (const c of [season(), season({ reportRead: true }), season({ endDate: day(30), lengthDays: 30 })]) {
      const after = addDaysToDate(c.endDate, 1);
      assert.equal(findDueWeeklyWindow(c, [], after), null);
      assert.equal(findDueWeeklyWindow(c, [endReview(c)], addDaysToDate(after, 5)), null);
    }
    assert.equal(findDueWeeklyWindow(applyEarlyEnd(season(), day(9), 't'), [], day(9)), null);
    assert.equal(findDueWeeklyWindow(season(), [], day(90))?.periodEnd, day(81));
  });
  it('default season: today’s, then one awaiting review, then upcoming, then the completed one', () => {
    const done = season({ reportRead: true });
    const waiting = season();
    const next = season({ id: 's2', startDate: day(95), endDate: day(184) });
    assert.equal(pickDefaultCycleId([done], today), 's1');
    assert.equal(pickDefaultCycleId([done, next], today), 's2');
    assert.equal(pickDefaultCycleId([waiting, next], today), 's1');
    assert.equal(pickDefaultCycleId([done, next], day(95)), 's2');
    assert.equal(pickDefaultCycleId([season({ isArchived: true }), next], day(10)), 's1');
  });
  it('the live season offered elsewhere is running or upcoming, never one that is over', () => {
    const next = season({ id: 's2', startDate: day(91), endDate: day(180) });
    assert.equal(findLiveCycleOtherThan([season(), next], 's1', today)?.id, 's2');
    assert.equal(findLiveCycleOtherThan([season(), applyEarlyEnd(next, today, 't')], 's1', today), undefined);
  });
  it('a completed season gets no absence line; one still waiting does', () => {
    const later = day(120);
    assert.ok(seasonReturnNoticeFa(season(), [full(day(80))], later));
    assert.equal(seasonReturnNoticeFa(season({ reportRead: true }), [full(day(80))], later), null);
  });
  it('the start ceiling is measured from the season that ran last', () => {
    assert.equal(latestSeasonStartDate(day(50), [season({ isArchived: true })]), addDaysToDate(day(90), 30));
  });
});

describe('due queue (ADR-046 §5)', () => {
  const all = {
    isToday: true, isSample: false, hasCycleEndDue: true, hasMissedIncomplete: true,
    hasMissedUnlogged: true, hasGoalEndDue: true, hasWeeklyDue: true,
  };
  it('incomplete yesterday → unlogged yesterday → season end → goal end → weekly', () => {
    assert.equal(resolveDueLayer(all), 'missed_incomplete');
    assert.equal(resolveDueLayer({ ...all, hasMissedIncomplete: false }), 'missed_unlogged');
    const settled = { ...all, hasMissedIncomplete: false, hasMissedUnlogged: false };
    assert.equal(resolveDueLayer(settled), 'cycle_end');
    assert.equal(resolveDueLayer({ ...settled, hasCycleEndDue: false }), 'goal_end');
    assert.equal(resolveDueLayer({ ...settled, hasCycleEndDue: false, hasGoalEndDue: false }), 'weekly');
  });
  it('the season-end card has «بعداً» and one action; its snooze is wiped on logout', () => {
    const html = renderToStaticMarkup(
      React.createElement(CycleEndDueCard, { cycle: season(), today: day(91), onOpen: noop, onLater: noop })
    );
    assert.match(html, /aria-label="بعداً مرور پایان فصل را پنهان کن"/);
    assert.doesNotMatch(html, /روز آخر/);
    assert.match(fs.readFileSync('src/sync/logoutWipe.ts', 'utf8'), /'bushido_cycle_end_snooze_'/);
  });
  it('the card says which season owns today when another one already does', () => {
    assert.match(cycleEndDueLine(season(), day(91), { id: 's2', title: 'فصل ۲' }), /در فصل «فصل ۲» شمرده می‌شود/);
    assert.match(cycleEndDueLine(season(), day(91)), /اگر فصل بعد را از امروز یا زودتر شروع کنی/);
  });
});

describe('after the review nothing is locked', () => {
  const done = season({ reportRead: true });
  const next = (from: number) => season({ id: 's2', title: 'فصل ۲', startDate: day(from), endDate: day(from + 89) });
  it('saving the review completes the season and never archives it', () => {
    const src = fs.readFileSync('src/app/useAppCycleEnd.ts', 'utf8');
    assert.match(src, /onUpdateCycle\(\{ \.\.\.cycle, reportRead: true \}\)/);
    assert.doesNotMatch(src, /isArchived/);
    assert.equal(isCycleEndReviewDue(done, [endReview(done)], day(91)), false);
  });
  it('the Battlefield never reads the archive flag', () => {
    assert.doesNotMatch(readBattlefieldSource(), /isArchived/);
  });
  it('the line says where today is counted', () => {
    assert.match(seasonOverLine(done, [done], day(91)), /فعلاً در هیچ فصلی شمرده نمی‌شوند/);
    assert.match(seasonOverLine(done, [done, next(93)], day(91)), /تا شروع فصل «فصل ۲»/);
    assert.match(seasonOverLine(done, [done, next(91)], day(91)), /در فصل «فصل ۲» شمرده می‌شود/);
    const early = applyEarlyEnd(done, day(10), 't');
    assert.match(seasonOverLine(early, [early], day(10)), /روز آخر این فصل/);
  });
  it('the action: start a season, or go to the one that exists', () => {
    const html = (cycles: Cycle[]) =>
      renderToStaticMarkup(
        React.createElement(SeasonOverNotice, { cycle: done, cycles, today: day(91), onSelectCycle: noop, onOpenCreateCycle: noop })
      );
    assert.match(html([done]), /شروع فصل/);
    assert.match(html([done, next(91)]), /رفتن به فصل فعال/);
    assert.match(html([done, next(93)]), /دیدن فصل بعد/);
    assert.doesNotMatch(html([done, next(93)]), /season-over-start-btn/);
  });
});

describe('archive and return are two different actions', () => {
  const early = { ...applyEarlyEnd(season(), day(10), 't'), reportRead: true, isArchived: true };
  it('return restores the planned end while its range is free and not over', () => {
    const r = resolveReturnToSeason(early, [early], day(20));
    assert.ok(r?.ok);
    assert.equal(r.next.endDate, day(90));
    assert.equal(r.next.endedEarlyAt, null);
    assert.equal(r.next.plannedEndDate, null);
    assert.equal(r.next.isArchived, false);
    assert.equal(r.next.reportRead, false);
    assert.ok(resolveReturnToSeason(early, [early], day(90))?.ok);
    assert.equal(resolveReturnToSeason(early, [early], day(91)), null);
    assert.equal(resolveReturnToSeason(season({ reportRead: true }), [], day(20)), null);
  });
  it('return is refused when another season took part of the range, archived or not', () => {
    for (const isArchived of [false, true]) {
      const next = season({ id: 's2', startDate: day(11), endDate: day(100), isArchived });
      const r = resolveReturnToSeason(early, [early, next], day(20));
      assert.equal(r?.ok, false);
    }
  });
  const panel = (over: Partial<React.ComponentProps<typeof ArchivesCycleEndPanel>>) =>
    renderToStaticMarkup(
      React.createElement(ArchivesCycleEndPanel, {
        currentCycle: season({ reportRead: true }), counts: { standard: 0, mastery: 0, incomplete: 0, reviewed: 0, unlogged: 0 },
        pastDayCount: 0, isReviewDue: false, canViewReview: true, isCompleted: true, canArchive: true, canReturn: false,
        returnBlockedReason: null, notice: null, onOpenReview: noop, onSetArchived: noop, onOpenReturn: noop, onDelete: noop, ...over,
      })
    );
  it('a completed season offers «بایگانی»; a running one does not', () => {
    assert.match(panel({}), /تکمیل‌شده/);
    assert.match(panel({}), /archives-archive-btn/);
    assert.doesNotMatch(panel({ canArchive: false, isCompleted: false }), /archives-archive-btn/);
  });
  it('unarchiving is never blocked by an overlap; only the return is', () => {
    const html = panel({ currentCycle: early, canReturn: true, returnBlockedReason: 'بازگشت ممکن نیست' });
    assert.match(html, /<button[^>]*id="archives-return-btn"[^>]*disabled|<button[^>]*disabled[^>]*id="archives-return-btn"/);
    const unarchive = /<button[^>]*id="archives-unarchive-btn"[^>]*>/.exec(html)?.[0] ?? '';
    assert.ok(unarchive);
    assert.doesNotMatch(unarchive, /disabled=/);
  });
});
