import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Cycle, DailyLog } from '../../shared/types';
import { seasonReturnNoticeFa } from '../../shared/engine/returnAbsence';
import { computeDailyProperties } from '../../shared/engine/bushidoCalculations';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus';
import { createVirtualIncompletePlaceholder } from '../../shared/engine/incompleteAutopsy';
import { DayStatusHero } from '../../src/features/battlefield/components/DayStatusHero';

const read = (p: string) => fs.readFileSync(path.resolve(p), 'utf8');

const season = (over: Partial<Cycle> = {}): Cycle =>
  ({
    id: 'c1', userId: 'u1', title: 'فصل اول', startDate: '2026-11-22', endDate: '2026-12-21',
    lengthDays: 30, isArchived: false, revision: 1, ...over,
  }) as Cycle;
const log = (date: string): DailyLog =>
  ({ id: `l-${date}`, userId: 'u1', cycleId: 'c1', date, wakeUp: true, workout: true, study: true, journal: true }) as DailyLog;

describe('the quiet return line says only what is still true (ADR-023 §2, ADR-042 §3 and §5)', () => {
  it('is silent once the season is archived, however long the gap between seasons is', () => {
    for (const today of ['2026-12-22', '2026-12-25', '2027-01-02', '2027-02-10']) {
      assert.equal(seasonReturnNoticeFa(season({ isArchived: true }), [log('2026-12-21')], today), null, today);
    }
  });

  it('does not repeat the season-end card when nobody was away', () => {
    assert.equal(seasonReturnNoticeFa(season(), [log('2026-12-21')], '2026-12-22'), null);
    assert.equal(
      seasonReturnNoticeFa(season({ endDate: '2026-12-10', endedEarlyAt: '2026-12-10T10:00:00.000Z' }), [log('2026-12-09')], '2026-12-10'),
      null
    );
  });

  it('never suggests tuning the meaning of a season that is over', () => {
    const line = seasonReturnNoticeFa(season(), [log('2026-12-15')], '2026-12-23') || '';
    assert.match(line, /مرور پایان فصل/);
    assert.doesNotMatch(line, /تنظیم معنای فصل/);
  });

  it('keeps the calm line for a running season', () => {
    assert.match(seasonReturnNoticeFa(season(), [log('2026-12-01')], '2026-12-05') || '', /تاریخچه پاک نشده/);
    assert.equal(seasonReturnNoticeFa(season(), [log('2026-12-04')], '2026-12-05'), null);
  });
});

describe('the day hero of an archived season', () => {
  const today = '2026-12-22';
  const computed = computeDailyProperties(createVirtualIncompletePlaceholder('c1', today), today, NO_GOAL_FOCUS(today));
  const html = (isClosed: boolean) => renderToStaticMarkup(createElement(DayStatusHero, { computed, isClosed }));

  it('does not tell the user to start a pillar that is locked', () => {
    assert.match(html(false), /از ساده‌ترین پایه شروع کن/);
    assert.doesNotMatch(html(true), /از ساده‌ترین پایه شروع کن/);
  });
});

describe('goals are the support layer of the season mission (ADR-041 §1)', () => {
  it('the empty Goals page does not call them separate from the season', () => {
    const src = read('src/features/goals/GoalsView.tsx');
    assert.doesNotMatch(src, /جدا از خانهٔ فصل|امتیاز خانه/);
    assert.equal(src.split('id="goals-empty-concept"').length - 1, 1);
  });
});
