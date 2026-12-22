/**
 * N4 (ADR-042 §3–§5): a season ends without losing a day, a sentence or paid pass time.
 * Behaviour is tested on the pure base; screens are rendered to markup where they are pure.
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Cycle, DailyLog, UserProfile } from '../../shared/types.js';
import { openSeasonDays } from '../../shared/engine/seasonLastDays.js';
import { composeCycleEndNote } from '../../shared/engine/cycleEndNote.js';
import { applyEarlyEnd, summarizeCycleEnd } from '../../shared/engine/cycleEnd.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { REVIEW_CONFIG, isReviewNoteTooLong, reviewNoteCeiling } from '../../shared/config/reviewConfig.js';
import { CYCLE_END_REVIEW_COPY } from '../../shared/config/reviewStrategicTurnCopy.js';
import { addDaysToDate, formatPersianDate } from '../../shared/utils/dateUtils.js';
import { createReviewSchema } from '../../server/utils/validation.js';
import { CycleEndDueCard } from '../../src/features/reviews/CycleEndDueCard.js';
import { ReviewNoteField, TooLongNotice } from '../../src/features/reviews/ReviewNoteField.js';
import {
  EMPTY_CYCLE_END_ANSWERS,
  clearCycleEndDraft,
  readCycleEndDraft,
  writeCycleEndDraft,
} from '../../src/features/reviews/cycleEndDraft.js';
import { passPauseOffer } from '../../src/app/passPauseOffer.js';

const read = (rel: string) => fs.readFileSync(rel, 'utf8');

const START = '2026-12-01';
const LAST = '2026-12-30'; // day 30
const day = (n: number) => addDaysToDate(START, n - 1);
const cycle = (over: Partial<Cycle> = {}): Cycle =>
  ({ id: 'c-real', title: 'فصل', startDate: START, endDate: LAST, targetTheme: 'معنا', isArchived: false, ...over }) as Cycle;
const ALL = { wakeUp: true, workout: true, study: true, journal: true };
const log = (date: string, over: Partial<DailyLog> = {}): DailyLog =>
  ({ id: `l-${date}`, cycleId: 'c-real', date, wakeUp: false, workout: false, study: false, journal: false, ...over }) as DailyLog;
const full = (...days: number[]) => days.map((n) => log(day(n), ALL));

describe('openSeasonDays: past days of the season still in the late-log window', () => {
  it('day 31: day 30 unlogged, incomplete, reviewed, standard', () => {
    const base = full(29);
    assert.deepEqual(openSeasonDays(cycle(), base, day(31)), [{ date: LAST, state: 'unlogged' }]);
    assert.deepEqual(openSeasonDays(cycle(), [...base, log(LAST, { study: true })], day(31)), [
      { date: LAST, state: 'incomplete' },
    ]);
    const reviewed = log(LAST, { study: true, failureReason: 'خستگی', countermeasure: 'زودتر بخوابم' } as Partial<DailyLog>);
    assert.deepEqual(openSeasonDays(cycle(), [...base, reviewed], day(31)), []);
    assert.deepEqual(openSeasonDays(cycle(), full(29, 30), day(31)), []);
  });

  it('newest first; day 32 still reaches day 30, day 33 does not', () => {
    assert.deepEqual(openSeasonDays(cycle(), [], day(31)).map((d) => d.date), [day(30), day(29)]);
    assert.deepEqual(openSeasonDays(cycle(), [], day(32)).map((d) => d.date), [day(30)]);
    assert.deepEqual(openSeasonDays(cycle(), [], day(33)), []);
  });

  it('an early end today has no open day: today is not a past day', () => {
    const ended = applyEarlyEnd(cycle(), day(10), 't');
    assert.deepEqual(openSeasonDays(ended, full(8, 9), day(10)), []);
  });

  it('never before the season start; archived and sample seasons have none', () => {
    assert.deepEqual(openSeasonDays(cycle(), [], day(2)).map((d) => d.date), [day(1)]);
    assert.deepEqual(openSeasonDays(cycle({ isArchived: true }), [], day(31)), []);
    assert.deepEqual(openSeasonDays(cycle({ id: 'cycle-1' }), [], day(31)), []);
  });

  it('logging day 30 from there counts in this season and leaves only the review', () => {
    const logs = full(29, 30);
    assert.equal(summarizeCycleEnd(cycle(), logs, day(31), NO_GOAL_FOCUS).standard, 2);
    assert.deepEqual(openSeasonDays(cycle(), logs, day(31)), []);
  });
});

describe('CycleEndDueCard actions', () => {
  const html = (openDay: Parameters<typeof CycleEndDueCard>[0]['openDay']) =>
    renderToStaticMarkup(
      React.createElement(CycleEndDueCard, { cycle: cycle(), today: day(31), openDay, onOpen: () => {}, onSelectDate: () => {} })
    );
  const primary = (markup: string) => /<button[^>]*btn-contract-primary[^>]*>([\s\S]*?)<\/button>/.exec(markup)?.[1].replace(/<[^>]+>/g, '');
  const count = (markup: string) => (markup.match(/<button/g) || []).length;

  it('unlogged last day leads; the review stays second and enabled', () => {
    const out = html({ date: LAST, state: 'unlogged' });
    assert.equal(primary(out), 'ثبت روز آخر');
    assert.match(out, /مرور پایان فصل/);
    assert.doesNotMatch(out, /disabled/);
  });
  it('incomplete last day: the review leads', () => {
    const out = html({ date: LAST, state: 'incomplete' });
    assert.equal(primary(out), 'مرور پایان فصل');
    assert.match(out, /دیدن روز آخر/);
  });
  it('another day is named by its date', () => {
    const out = html({ date: day(29), state: 'unlogged' });
    assert.equal(primary(out), `ثبت ${formatPersianDate(day(29), { short: true })}`);
  });
  it('no open day: only the review', () => {
    assert.equal(count(html(undefined)), 1);
  });
});

describe('review text is never cut silently', () => {
  const Q = [
    CYCLE_END_REVIEW_COPY.questionHappenedFa,
    CYCLE_END_REVIEW_COPY.questionControlFa,
    CYCLE_END_REVIEW_COPY.questionChangeFa,
    CYCLE_END_REVIEW_COPY.notePlaceholderFa,
  ];
  const max = REVIEW_CONFIG.noteMaxChars;
  const body = (scope: string, note: string) => ({
    scope, cycleId: 'c-real', goalId: 'g', periodStart: START, periodEnd: LAST, decision: 'stop', note,
  });

  it('four full answers keep every character and fit the cycle_end ceiling', () => {
    const answers = ['الف', 'ب', 'پ', 'ت'].map((c) => c.repeat(max).slice(0, max));
    const note = composeCycleEndNote(Q.map((question, i) => ({ question, answer: answers[i] })));
    for (const a of answers) assert.ok(note.includes(a));
    assert.ok(note.length <= REVIEW_CONFIG.cycleEndNoteMaxChars, `${note.length}`);
    assert.equal(createReviewSchema.safeParse(body('cycle_end', note)).success, true);
  });
  it('each answer sits under its question, blank line between, empty ones skipped', () => {
    const note = composeCycleEndNote([
      { question: 'چه شد؟ (اختیاری)', answer: ' خوب \n بود ' },
      { question: 'خالی', answer: '  ' },
      { question: 'یادداشت', answer: 'تمام' },
    ]);
    assert.equal(note, 'چه شد؟\nخوب \n بود\n\nیادداشت\nتمام');
    assert.equal(composeCycleEndNote([{ question: 'x', answer: '' }]), '');
  });
  it('server ceiling follows the scope', () => {
    assert.equal(reviewNoteCeiling('cycle_end'), 1500);
    assert.equal(reviewNoteCeiling('weekly'), 280);
    assert.equal(createReviewSchema.safeParse(body('cycle_end', 'x'.repeat(1501))).success, false);
    for (const scope of ['weekly', 'goal_end']) {
      assert.equal(createReviewSchema.safeParse(body(scope, 'x'.repeat(280))).success, true);
      const over = createReviewSchema.safeParse(body(scope, 'x'.repeat(281)));
      assert.equal(over.success, false);
      assert.match(JSON.stringify(over.error?.issues), /۲۸۰/);
    }
  });
  it('300 pasted characters are all shown, counted and marked invalid', () => {
    const text = 'م'.repeat(300);
    const out = renderToStaticMarkup(
      React.createElement(ReviewNoteField, { id: 'n', value: text, onChange: () => {}, label: 'یادداشت کوتاه (اختیاری)' })
    );
    assert.ok(out.includes(text));
    assert.match(out, /۳۰۰ از ۲۸۰/);
    assert.match(out, /aria-invalid="true"/);
    assert.equal(isReviewNoteTooLong(text), true);
    assert.equal(isReviewNoteTooLong('م'.repeat(280) + '  '), false);
    const notice = renderToStaticMarkup(React.createElement(TooLongNotice, { id: 'w', labels: ['چه شد؟ (اختیاری)'] }));
    assert.match(notice, /چه شد؟/);
    assert.doesNotMatch(notice, /اختیاری/);
  });
  it('an empty field has no counter', () => {
    const out = renderToStaticMarkup(
      React.createElement(ReviewNoteField, { id: 'n', value: '', onChange: () => {}, label: 'یادداشت' })
    );
    assert.doesNotMatch(out, /از ۲۸۰|aria-invalid="true"/);
  });
  it('no review screen cuts user text, and all three block the decision while too long', () => {
    for (const f of [
      'src/features/reviews/CycleEndReview.tsx',
      'src/features/reviews/WeeklyReviewCard.tsx',
      'src/features/goals/GoalEndReviewCard.tsx',
      'src/features/reviews/ReviewNoteField.tsx',
    ]) {
      assert.doesNotMatch(read(f), /\.slice\(0|maxLength/, f);
      if (!f.endsWith('ReviewNoteField.tsx')) {
        assert.match(read(f), /<ReviewNoteField/, f);
        assert.match(read(f), /disabled=\{(isTooLong|tooLong\.length > 0)\}/, f);
      }
    }
  });
});

describe('cycle-end draft', () => {
  const store = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  beforeEach(() => {
    store.clear();
    const localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    };
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } });
  });
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  });

  it('survives closing, is per user and per season, and leaves nothing once cleared', () => {
    const answers = { ...EMPTY_CYCLE_END_ANSWERS, happened: 'سفر', note: 'م'.repeat(300) };
    writeCycleEndDraft('u1', 'c1', answers);
    assert.deepEqual(readCycleEndDraft('u1', 'c1'), answers);
    assert.deepEqual(readCycleEndDraft('u2', 'c1'), EMPTY_CYCLE_END_ANSWERS);
    assert.deepEqual(readCycleEndDraft('u1', 'c2'), EMPTY_CYCLE_END_ANSWERS);
    clearCycleEndDraft('u1', 'c1');
    assert.equal(store.size, 0);
    writeCycleEndDraft('u1', 'c1', EMPTY_CYCLE_END_ANSWERS);
    assert.equal(store.size, 0);
  });
  it('a damaged draft is ignored, not thrown', () => {
    writeCycleEndDraft('u1', 'c1', { ...EMPTY_CYCLE_END_ANSWERS, note: 'x' });
    const key = [...store.keys()][0];
    for (const bad of ['{', 'null', '[]', '{"note":5}']) {
      store.set(key, bad);
      assert.deepEqual(readCycleEndDraft('u1', 'c1'), EMPTY_CYCLE_END_ANSWERS);
    }
  });
  it('deleting the season removes its draft too', () => {
    assert.match(read('src/app/useAppCycleActions.ts'), /clearCycleEndDraft\(/);
  });
});

describe('pass pause bridge', () => {
  const NOW = new Date('2027-01-05T10:00:00.000Z');
  const TODAY = '2027-01-05';
  const active = { passPlanId: 'cycle_pass_90d', passExpiresAt: '2027-03-01T00:00:00.000Z' } as unknown as UserProfile;
  const season = (over: Partial<Cycle> = {}) => cycle({ createdAt: '2026-12-01T00:00:00.000Z', isArchived: true, ...over } as Partial<Cycle>);

  it('active pass after archiving: available', () => {
    assert.equal(passPauseOffer(active, [season()], TODAY, NOW), 'available');
  });
  it('no pass, an open season, or no season yet: none', () => {
    assert.equal(passPauseOffer({} as UserProfile, [season()], TODAY, NOW), 'none');
    assert.equal(passPauseOffer(active, [season({ isArchived: false, endDate: '2027-01-20' })], TODAY, NOW), 'none');
    assert.equal(passPauseOffer(active, [], TODAY, NOW), 'none');
    assert.equal(passPauseOffer(null, [season()], TODAY, NOW), 'none');
  });
  it('pause already used in this gap: none', () => {
    const used = { ...active, passLastPauseAt: '2027-01-02T00:00:00.000Z' } as UserProfile;
    assert.equal(passPauseOffer(used, [season()], TODAY, NOW), 'none');
  });
  it('paused now: paused', () => {
    const paused = { ...active, passPausedAt: '2027-01-04T00:00:00.000Z', passLastPauseAt: '2027-01-04T00:00:00.000Z' } as UserProfile;
    assert.equal(passPauseOffer(paused, [season()], TODAY, NOW), 'paused');
  });
  it('the Battlefield gets ready content only; one pause handler serves both places', () => {
    assert.match(read('src/features/battlefield/BattlefieldView.tsx'), /seasonGapNotice\?: React\.ReactNode/);
    for (const f of ['src/App.tsx', 'src/features/profile/components/SubscriptionPanel.tsx']) {
      assert.match(read(f), /usePassPause\(/, f);
      assert.doesNotMatch(read(f), /fetch\('\/api\/pass/, f);
    }
  });
});
