/**
 * M3 — cycle-end review + real early end (ADR-025, ADR-023 §4–5, brief docs/design/briefs/M3.md).
 * Written red before the implementation.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveDueLayer, type DueLayerInput } from '../../src/features/battlefield/dueQueue.js';
import {
  applyEarlyEnd,
  canEndCycleEarly,
  isCycleEndReviewAvailable,
  isCycleEndReviewDue,
  findCycleEndReview,
  summarizeCycleEnd,
  resolveUnarchive,
  isAllowedCycleEndDate,
  cycleEndDestination,
  continuePrefillFromCycle,
} from '../../shared/engine/cycleEnd.js';
import { computeCycleMetrics } from '../../shared/engine/bushidoCalculations.js';
import { NO_DAY_GOAL_FOCUS, NO_GOAL_FOCUS, type GoalFocusLookup } from '../../shared/engine/dayFocus.js';
import { findOverlappingCycle, defaultCycleStartDate } from '../../shared/engine/cycleValidation.js';
import { toReviewRequestBody } from '../../src/sync/reviewRequestBody.js';
import { createReviewSchema, updateCycleSchema } from '../../server/utils/validation.js';
import {
  WEEKLY_REVIEW_COPY,
  CYCLE_END_REVIEW_COPY,
} from '../../shared/config/reviewStrategicTurnCopy.js';
import type { Cycle, DailyLog, Review } from '../../shared/types.js';
import { readAppShellSource } from '../contracts/appShellSource';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

function cycle(over: Partial<Cycle> = {}): Cycle {
  return {
    id: 'c-real',
    title: 'فصل آزمون',
    startDate: '2026-12-01',
    endDate: '2027-02-28',
    lengthDays: 90,
    targetTheme: 'معنای آزمون',
    ...over,
  };
}

function log(date: string, over: Partial<DailyLog> = {}): DailyLog {
  return {
    id: `log-${date}`,
    cycleId: 'c-real',
    date,
    wakeUp: false,
    workout: false,
    study: false,
    journal: false,
    ...over,
  } as DailyLog;
}

const full = { wakeUp: true, workout: true, study: true, journal: true };

const baseInput: DueLayerInput = {
  isToday: true,
  isSample: false,
  hasMissedIncomplete: false,
  hasMissedUnlogged: false,
  hasWeeklyDue: false,
  hasGoalEndDue: false,
  hasCycleEndDue: false,
};

describe('M3-1 due queue → PRD 2.3: cycle_end leads once the period is over', () => {
  it('cycle_end outranks every other due card', () => {
    assert.equal(
      resolveDueLayer({
        ...baseInput,
        hasCycleEndDue: true,
        hasMissedIncomplete: true,
        hasMissedUnlogged: true,
        hasGoalEndDue: true,
        hasWeeklyDue: true,
      }),
      'cycle_end'
    );
    assert.equal(resolveDueLayer({ ...baseInput, hasCycleEndDue: true }), 'cycle_end');
  });
  it('without a season end, a missed day still comes first', () => {
    assert.equal(resolveDueLayer({ ...baseInput, hasMissedUnlogged: true, hasWeeklyDue: true }), 'missed_unlogged');
  });
  it('never on sample data', () => {
    assert.equal(resolveDueLayer({ ...baseInput, isSample: true, hasCycleEndDue: true }), null);
  });
});

describe('M3-2 review availability', () => {
  it('not available mid-cycle', () => {
    assert.equal(isCycleEndReviewAvailable(cycle(), '2026-12-20'), false);
  });
  it('not available on the last planned day (still in progress)', () => {
    assert.equal(isCycleEndReviewAvailable(cycle(), '2027-02-28'), false);
  });
  it('available once the period is over', () => {
    assert.equal(isCycleEndReviewAvailable(cycle(), '2027-03-01'), true);
  });
  it('available right after an early end, on the same day', () => {
    const ended = applyEarlyEnd(cycle(), '2026-12-20', '2026-12-20T10:00:00.000Z');
    assert.equal(isCycleEndReviewAvailable(ended, '2026-12-20'), true);
  });
  it('never for sample or archived cycles', () => {
    assert.equal(isCycleEndReviewAvailable(cycle({ id: 'cycle-1' }), '2027-03-01'), false);
    assert.equal(isCycleEndReviewAvailable(cycle({ isArchived: true }), '2027-03-01'), false);
  });
  it('due only while no cycle_end review covers the current end date', () => {
    const c = cycle();
    const review: Review = {
      id: 'r1', scope: 'cycle_end', cycleId: c.id, periodStart: c.startDate, periodEnd: c.endDate, decision: 'continue',
    };
    assert.equal(isCycleEndReviewDue(c, [], '2027-03-01'), true);
    assert.equal(isCycleEndReviewDue(c, [review], '2027-03-01'), false);
    assert.equal(findCycleEndReview(c, [review])?.id, 'r1');
    // After unarchive restores a later end, the old review no longer covers it.
    const restored = { ...c, endDate: '2027-03-30' };
    assert.equal(findCycleEndReview(restored, [review]), undefined);
  });
});

describe('M3-3 honest summary', () => {
  it('counts each closed day once; «روز پیشرو» days are a subset of standard', () => {
    const c = cycle({ startDate: '2026-12-01', endDate: '2026-12-05' });
    const missionDoneOnFirst: GoalFocusLookup = (date) =>
      date === '2026-12-01' ? { dueGoalHabitIds: ['gh-1'], doneGoalHabitIds: new Set(['gh-1']) } : NO_DAY_GOAL_FOCUS;
    const s = summarizeCycleEnd(c, [
      log('2026-12-01', { ...full }),
      log('2026-12-02', { ...full }),
      log('2026-12-03', { wakeUp: true }),
      log('2026-12-04', { wakeUp: true, failureReason: 'x', countermeasure: 'y' }),
    ], '2026-12-10', missionDoneOnFirst);
    assert.deepEqual(s, {
      totalDays: 5, standard: 2, mastery: 1, incomplete: 2, reviewed: 1, capacityDrop: 0, unlogged: 1, loggedDays: 4,
    });
  });
  it('ignores virtual placeholders and sample rows; a day counts by its date (ADR-039 §7)', () => {
    const c = cycle({ startDate: '2026-12-01', endDate: '2026-12-03' });
    const s = summarizeCycleEnd(c, [
      log('2026-12-01', { id: 'virtual-x', isVirtual: true } as Partial<DailyLog>),
      log('2026-12-02', { ...full, cycleId: 'sample-cycle-u1' }),
      // Written under the previous season's id while its end review was pending: still this season's day.
      log('2026-12-03', { ...full, cycleId: 'previous-season' }),
    ], '2026-12-10', NO_GOAL_FOCUS);
    assert.equal(s.loggedDays, 1);
    assert.equal(s.standard, 1);
    assert.equal(s.unlogged, 2);
  });
  it('review surface shows no percentage, grade or title', () => {
    const src = stripComments(read('src/features/reviews/CycleEndReview.tsx'));
    assert.doesNotMatch(src, /٪|%|grade|disciplinePercentage|disciplineLevel|verdict/);
    assert.match(src, /summarizeCycleEnd/);
    assert.match(src, /loggedDays === 0/);
  });
});

describe('M3-4 early end and unarchive', () => {
  it('early end: today becomes the last day; planned end and the moment are kept', () => {
    const c = cycle();
    const ended = applyEarlyEnd(c, '2026-12-20', '2026-12-20T10:00:00.000Z');
    assert.equal(ended.endDate, '2026-12-20');
    assert.equal(ended.plannedEndDate, '2027-02-28');
    assert.equal(ended.endedEarlyAt, '2026-12-20T10:00:00.000Z');
    assert.equal(ended.isArchived, c.isArchived, 'early end alone does not archive; the review does');
    assert.equal(c.endDate, '2027-02-28', 'input is not mutated (cancel changes nothing)');
  });
  it('a second early end keeps the first planned end', () => {
    const once = applyEarlyEnd(cycle(), '2026-12-20', 't1');
    const twice = applyEarlyEnd({ ...once, endDate: '2027-02-28' }, '2026-12-25', 't2');
    assert.equal(twice.plannedEndDate, '2027-02-28');
  });
  it('allowed only inside the period, never on sample/archived/already-ended cycles', () => {
    assert.equal(canEndCycleEarly(cycle(), '2026-12-20'), true);
    assert.equal(canEndCycleEarly(cycle(), '2026-11-30'), false);
    assert.equal(canEndCycleEarly(cycle(), '2027-03-01'), false);
    assert.equal(canEndCycleEarly(cycle({ id: 'cycle-1' }), '2026-12-20'), false);
    assert.equal(canEndCycleEarly(cycle({ isArchived: true }), '2026-12-20'), false);
    assert.equal(canEndCycleEarly(applyEarlyEnd(cycle(), '2026-12-20', 't'), '2026-12-20'), false);
  });
  it('metrics of an early-ended cycle span only its real days', () => {
    const ended = applyEarlyEnd(cycle(), '2026-12-20', 't');
    const m = computeCycleMetrics(ended, [], [ended], '2026-12-25', NO_GOAL_FOCUS);
    assert.equal(m.elapsedDays, 20);
    assert.equal(m.remainingDays, 0);
    const today = computeCycleMetrics(ended, [], [ended], '2026-12-20', NO_GOAL_FOCUS);
    assert.equal(today.remainingDays, 0);
  });
  it('unarchive restores the planned end when nothing overlaps', () => {
    const ended = { ...applyEarlyEnd(cycle(), '2026-12-20', 't'), isArchived: true, reportRead: true };
    const r = resolveUnarchive(ended, [ended]);
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.next.endDate, '2027-02-28');
      assert.equal(r.next.plannedEndDate, null);
      assert.equal(r.next.endedEarlyAt, null);
      assert.equal(r.next.isArchived, false);
      assert.equal(r.next.reportRead, false);
    }
  });
  it('unarchive is refused when the restored range overlaps an active cycle', () => {
    const ended = { ...applyEarlyEnd(cycle(), '2026-12-20', 't'), isArchived: true };
    const next = cycle({ id: 'c-next', startDate: '2026-12-21', endDate: '2027-03-20' });
    const r = resolveUnarchive(ended, [ended, next]);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.conflict.id, 'c-next');
  });
  it('an early-ended cycle keeps blocking its own days even when archived (today holds its log)', () => {
    const ended = { ...applyEarlyEnd(cycle(), '2026-12-20', 't'), isArchived: true };
    assert.equal(findOverlappingCycle('2026-12-20', '2027-03-19', [ended])?.id, 'c-real');
    assert.equal(findOverlappingCycle('2026-12-21', '2027-03-20', [ended]), undefined);
    assert.equal(defaultCycleStartDate([ended], '2026-12-20', 90), '2026-12-21');
  });
  it('server accepts only a shorter end or a restore to the planned end', () => {
    const c = { startDate: '2026-12-01', endDate: '2027-02-28', plannedEndDate: null };
    assert.equal(isAllowedCycleEndDate(c, '2026-12-20'), true);
    assert.equal(isAllowedCycleEndDate(c, '2027-02-28'), true);
    assert.equal(isAllowedCycleEndDate(c, '2027-03-01'), false);
    assert.equal(isAllowedCycleEndDate(c, '2026-11-30'), false);
    const ended = { startDate: '2026-12-01', endDate: '2026-12-20', plannedEndDate: '2027-02-28' };
    assert.equal(isAllowedCycleEndDate(ended, '2027-02-28'), true);
    assert.equal(isAllowedCycleEndDate(ended, '2027-03-01'), false);
  });
  it('update schema carries endDate / plannedEndDate / endedEarlyAt', () => {
    const r = updateCycleSchema.safeParse({
      endDate: '2026-12-20', plannedEndDate: '2027-02-28', endedEarlyAt: '2026-12-20T10:00:00.000Z', expectedRevision: 1,
    });
    assert.equal(r.success, true);
    if (r.success) {
      assert.equal((r.data as any).endDate, '2026-12-20');
      assert.equal((r.data as any).plannedEndDate, '2027-02-28');
    }
  });
  it('prisma schema and a migration add the two fields', () => {
    const schema = read('prisma/schema.prisma');
    assert.match(schema, /plannedEndDate\s+String\?/);
    assert.match(schema, /endedEarlyAt\s+DateTime\?/);
    const dirs = fs.readdirSync(path.join(root, 'prisma/migrations'));
    const m3 = dirs.find((d) => d.includes('m3_cycle_early_end'));
    assert.ok(m3, 'migration folder exists');
    const sql = read(`prisma/migrations/${m3}/migration.sql`);
    assert.match(sql, /plannedEndDate/);
    assert.match(sql, /endedEarlyAt/);
  });
});

describe('M3-5 review decision → destination', () => {
  it('three decisions, three destinations', () => {
    assert.equal(cycleEndDestination('continue'), 'create_prefilled');
    assert.equal(cycleEndDestination('adjust'), 'create_with_reference');
    assert.equal(cycleEndDestination('stop'), 'battlefield');
  });
  it('continue pre-fills meaning and length, never dates or title', () => {
    const p = continuePrefillFromCycle(cycle());
    assert.deepEqual(p, {
      targetTheme: 'معنای آزمون',
      lengthDays: 90,
    });
  });
  it('copy is one source with the shared triad labels', () => {
    assert.equal(CYCLE_END_REVIEW_COPY.titleFa, 'مرور پایان فصل');
    assert.equal(CYCLE_END_REVIEW_COPY.continue.labelFa, 'ادامه');
    assert.equal(CYCLE_END_REVIEW_COPY.adjust.labelFa, 'تنظیم مسیر');
    assert.equal(CYCLE_END_REVIEW_COPY.stop.labelFa, 'فعلاً نه');
  });
  it('App saves Review scope cycle_end, archives the cycle and routes by decision', () => {
    assert.match(readAppShellSource(), /useAppCycleEnd\(/);
    const app = read('src/app/useAppCycleEnd.ts');
    assert.match(app, /scope: 'cycle_end'/);
    assert.match(app, /cycleEndDestination\(/);
    assert.match(app, /isArchived: true/);
  });
  it('CreateCycleModal accepts a prefill', () => {
    const src = read('src/features/cycles/CreateCycleModal.tsx');
    assert.match(src, /prefill\?:/);
  });
  it('review request body is the contract shape (strict server schema accepts it)', () => {
    const local: Review = {
      id: 'review-1', scope: 'cycle_end', cycleId: 'c-real', periodStart: '2026-12-01', periodEnd: '2026-12-20',
      decision: 'stop', note: 'n', revision: 1, isSynced: false,
    };
    const body = toReviewRequestBody(local);
    assert.equal(createReviewSchema.safeParse(body).success, true);
    assert.equal('isSynced' in body, false);
    assert.equal('revision' in body, false);
  });
  it('both review send paths use the contract body', () => {
    assert.match(read('src/app/useAppGoalsOrchestration.ts'), /toReviewRequestBody\(newReview\)/);
    assert.match(read('src/sync/offlineQueue/replay.ts'), /toReviewRequestBody\(/);
  });
});

describe('M3-6 one name: no court words in shipped text', () => {
  const banned = /دیوان|دادگاه|قرارگاه|(?<![؀-ۿ])حکم/;
  function walk(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) walk(rel, out);
      else if (/\.(tsx?|json)$/.test(e.name)) out.push(rel);
    }
    return out;
  }
  // server/ is scanned too: API messageFa strings reach the user (an «دیوان» survived there).
  it('src/, shared/ and server/ have no دیوان / دادگاه / قرارگاه / حکم outside comments', () => {
    const hits = [...walk('src'), ...walk('shared'), ...walk('server')]
      .map((f) => ({ f, src: stripComments(read(f)) }))
      .filter(({ src }) => banned.test(src))
      .map(({ f }) => f);
    assert.deepEqual(hits, []);
  });
  it('the court view and verdict panel are gone', () => {
    assert.equal(fs.existsSync(path.join(root, 'src/features/court/BushidoCourtView.tsx')), false);
    assert.equal(fs.existsSync(path.join(root, 'src/features/archives/components/ArchivesVerdictPanel.tsx')), false);
  });
});

describe('M3-7 weekly «پایان» is back and opens the early-end confirmation', () => {
  it('weekly copy has end again', () => {
    assert.equal(WEEKLY_REVIEW_COPY.end.labelFa, 'پایان');
    assert.match(WEEKLY_REVIEW_COPY.framingFa, /پایان/);
  });
  it('Battlefield wires weekly end to the early-end request', () => {
    const bf = read('src/features/battlefield/BattlefieldView.tsx');
    const weeklyStart = bf.indexOf('<WeeklyReviewCard');
    const weeklyBlock = bf.slice(weeklyStart, bf.indexOf('<GoalEndReviewCard', weeklyStart));
    assert.match(weeklyBlock, /onEnd=/);
    assert.match(weeklyBlock, /onRequestEarlyEnd/);
  });
  it('early-end confirmation names the effect and both buttons', () => {
    const src = read('src/features/reviews/EarlyEndConfirmDialog.tsx');
    // Owner wave 2026-12-15 item 4: one promise = one truth. Today stays in this cycle, so a
    // new cycle made now starts tomorrow; archive happens when the review is saved.
    assert.match(src, /روزهای باقی‌مانده ثبت‌نشده حساب نمی‌شوند/);
    assert.match(src, /با ذخیرهٔ مرور پایان، فصل بایگانی می‌شود/);
    assert.match(src, /از فردا شروع می‌شود/);
    assert.doesNotMatch(src, /بلافاصله فصل تازه/);
    assert.match(src, /امروز آخرین روز این فصل حساب می‌شود/);
    assert.match(src, /پایان فصل/);
    assert.match(src, /<ConfirmDialog/); // «انصراف» is the shared ConfirmDialog's second action
  });
  it('the weekly stop is stored only after the early end is confirmed', () => {
    const app = read('src/app/useAppCycleEnd.ts');
    assert.match(app, /decision: 'stop'/);
  });
  it('cycle settings sheet and the create-cycle overlap error offer the early end', () => {
    assert.match(read('src/features/dashboard/CycleSettingsSheet.tsx'), /onRequestEarlyEnd/);
    const create = read('src/features/cycles/CreateCycleModal.tsx');
    assert.match(create, /id="create-cycle-end-active-early-btn"/);
    assert.match(create, />\s*پایان زودهنگام\s*</);
    assert.match(create, /onRequestEarlyEnd/);
  });
  it('ADR-023 §4 interim status is marked ended', () => {
    assert.match(read('docs/decisions/023-macro-flow-rules.md'), /وضعیت موقت[^\n]*پایان‌یافته/);
  });
});

describe('M3-8 entries', () => {
  it('Command shows the review CTA instead of «رفتن به دیوان»', () => {
    const src = read('src/features/dashboard/CycleDashboardView.tsx');
    assert.match(src, /onOpenCycleEndReview/);
    assert.match(src, /مرور پایان فصل/);
  });
  it('Battlefield renders the cycle_end due card', () => {
    const src = read('src/features/battlefield/BattlefieldView.tsx');
    assert.match(src, /hasCycleEndDue/);
    assert.match(src, /dueLayer === 'cycle_end'/);
  });
  it('→ ADR-039 (ت۷): a day after the cycle end stays writable and is never orphaned', () => {
    const bf = read('src/features/battlefield/BattlefieldView.tsx');
    // The period lock no longer includes the after-end days; the banner says where they count.
    assert.match(bf, /const isPeriodLocked = isCycleArchived \|\| isFuture \|\| isBeforeCycleStart;/);
    assert.match(bf, /isAfterCycleEnd\s*\?\s*'این روز بعد از پایان فصل است/);
    // Membership is by date range (logBelongsToCycle), and a cycle delete adopts covered rows.
    assert.match(read('server/db/cycles.ts'), /adoptionTargetOnCycleDelete/);
    assert.match(read('src/app/useAppCycleActions.ts'), /adoptionTargetOnCycleDelete/);
  });
  it('archived banner offers a next step («شروع فصل»), not a dead end', () => {
    const src = read('src/features/battlefield/BattlefieldView.tsx');
    const banner = src.slice(src.indexOf('battlefield-archived-banner'), src.indexOf('showMissedDayReview ?'));
    assert.match(banner, /شروع فصل/);
  });
});

describe('M3-9 delete cycle leaves no trace', () => {
  it('server deletes the cycle reviews too (prisma and memory)', () => {
    const src = read('server/db/cycles.ts');
    const del = src.slice(src.indexOf('export async function deleteCycle'));
    assert.match(del, /tx\.review\.deleteMany/);
    assert.match(del, /memoryStore\.reviews\s*=\s*memoryStore\.reviews\.filter/);
  });
  it('client drops the cycle reviews locally', () => {
    assert.match(readAppShellSource(), /setReviews\(\(prev\) => prev\.filter\(\(r\) => r\.cycleId !== cycleId\)\)/);
  });
  it('delete text names exactly what is removed', () => {
    const src = read('src/features/archives/components/ArchivesCycleModals.tsx');
    assert.match(src, /روزهای ثبت‌شده، کالبدشکافی‌ها و مرورهای این فصل/);
  });
});

describe('M3-10 an early-ended cycle no longer reads as «active»', () => {
  it('status is review-ready on the early-end day', () => {
    const ended = applyEarlyEnd(cycle(), '2026-12-20', 't');
    const m = computeCycleMetrics(ended, [], [ended], '2026-12-20', NO_GOAL_FOCUS);
    assert.equal(m.status, 'ready_for_court');
    assert.equal(m.statusLabelFa, 'آمادهٔ مرور پایان فصل');
  });
  it('Command shows the real span, not the planned length', () => {
    const src = read('src/features/dashboard/CycleDashboardView.tsx');
    // The day map is built from the season's real range (seasonDays), so an early end shortens it.
    assert.match(src, /const spanDays = days\.length \|\| metrics\.elapsedDays \+ metrics\.remainingDays/);
  });
});
