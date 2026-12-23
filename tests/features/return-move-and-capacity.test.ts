/**
 * ADR-042 §1–2 (wave N3): «حرکت بازگشت» lives on today's DailyLog and is never a fact of the day;
 * «افت ظرفیت» is a label that changes no number except its own count.
 */
import { describe, it, beforeEach, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Cycle, DailyLog } from '../../shared/types.js';
import {
  createCycle,
  getDailyLogByDate,
  memoryStore,
  setPrismaState,
  updateDailyLog,
  upsertDailyLog,
} from '../../server/db/index.js';
import { computeDisciplineKpis, type KpiSnapshot } from '../../server/db/analyticsKpis.js';
import { updateDailyLogSchema, upsertDailyLogSchema } from '../../server/utils/validation.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { computeCycleMetrics, isUnloggedDayLog } from '../../shared/engine/bushidoCalculations.js';
import { countSeasonDays, seasonDays } from '../../shared/engine/seasonDays.js';
import { summarizeCycleEnd } from '../../shared/engine/cycleEnd.js';
import { getDeterministicAutopsy } from '../../shared/engine/deterministicSensei.js';
import { convertVirtualIncompleteLogForMutation, createVirtualIncompletePlaceholder } from '../../shared/engine/incompleteAutopsy.js';
import { CAPACITY_DROP_REASON, isCapacityDropReason, normalizeFailureReason } from '../../shared/engine/capacityDrop.js';
import { RETURN_MOVE_CLEARED, RETURN_MOVE_MAX_CHARS } from '../../shared/engine/returnMove.js';
import { NEXT_MOVE_PLAYBOOK } from '../../src/features/return-path/nextMovePlaybook.js';
import { prepareDirectLogPayload } from '../../src/sync/directMutationUtils.js';
import { isValidLogResponse } from '../../src/sync/offlineQueueUtils.js';
import { buildExportPayload } from '../../src/sync/dataExport.js';
import { openScratchDb, type ScratchDb } from '../server/pg-test-helper.js';

const cycle = {
  id: 's1', title: 'فصل', startDate: '2026-12-01', endDate: '2026-12-05', lengthDays: 5,
  targetTheme: 'معنا', meaningSource: 'user', rules: [], isArchived: false,
} as unknown as Cycle;
const full = { wakeUp: true, workout: true, study: true, journal: true };
const none = { wakeUp: false, workout: false, study: false, journal: false };
const log = (date: string, extra: Partial<DailyLog> = {}): DailyLog =>
  ({ id: `l-${date}`, cycleId: 's1', date, ...none, ...extra }) as DailyLog;
const TODAY = '2026-12-06';

describe('a row that only holds a return move is «ثبت‌نشده»', () => {
  const base = [log('2026-12-01', full), log('2026-12-02', full), log('2026-12-04', full)];
  for (const done of [false, true]) {
    const withMove = [...base, log('2026-12-03', { returnMove: 'ده دقیقه پیاده‌روی', returnMoveDone: done })];
    it(`changes no day state, streak or rate (done: ${done})`, () => {
      assert.equal(isUnloggedDayLog(withMove[3]), true);
      assert.equal(seasonDays(cycle, withMove, TODAY, NO_GOAL_FOCUS)[2].state, 'unlogged');
      const a = computeCycleMetrics(cycle, base, [cycle], TODAY, NO_GOAL_FOCUS);
      const b = computeCycleMetrics(cycle, withMove, [cycle], TODAY, NO_GOAL_FOCUS);
      for (const key of ['cycleAdherenceRate', 'eligibleDaysCount', 'standardDaysCount', 'maxPureStreak', 'globalLiveStreak'] as const) {
        assert.equal(b[key], a[key], key);
      }
      assert.deepEqual(
        summarizeCycleEnd(cycle, withMove, TODAY, NO_GOAL_FOCUS),
        summarizeCycleEnd(cycle, base, TODAY, NO_GOAL_FOCUS)
      );
    });
  }

  it('is not an incomplete day in the server KPIs', () => {
    const snapshot = (extra: object): KpiSnapshot => ({
      users: [{ id: 'u', createdAt: '2026-11-01T00:00:00Z' }], goals: [], habits: [], checkins: [],
      reviews: [], links: [], events: [], subscriptions: [], cycles: [],
      logs: [{ id: 'l', userId: 'u', date: '2026-12-03', ...none, createdAt: '2026-12-03T10:00:00Z', updatedAt: '2026-12-03T10:00:00Z', ...extra }],
    }) as unknown as KpiSnapshot;
    const now = Date.parse('2026-12-10T10:00:00Z');
    const strip = (v: unknown) => JSON.stringify(v, (k, x) => (/generatedAt/i.test(k) ? undefined : x));
    assert.equal(
      strip(computeDisciplineKpis(snapshot({ returnMove: 'x', returnMoveDone: true }), 'all', now)),
      strip(computeDisciplineKpis(snapshot({}), 'all', now))
    );
  });
});

/** The same contract on both stores: absent = keep, null = clear, `done` never without a text. */
function storageContract(read: () => { userId: string; ready: boolean }) {
  const date = '2026-12-02';
  const body = (extra: object = {}) => ({ cycleId: 'season-n3', date, ...none, ...extra });

  it('keeps, ticks and clears the move', async (t) => {
    const { userId, ready } = read();
    if (!ready) return t.skip('no local PostgreSQL reachable');
    let row = await upsertDailyLog(userId, body({ returnMove: '  ده دقیقه پیاده‌روی ' }));
    assert.equal(row.returnMove, 'ده دقیقه پیاده‌روی');
    row = await upsertDailyLog(userId, body({ returnMoveDone: true }), row.revision);
    assert.equal(row.returnMoveDone, true);
    // The body of a client that does not know the two fields (five-wave).
    row = await upsertDailyLog(userId, body({ wakeUp: true, notes: 'یادداشت' }), row.revision);
    assert.deepEqual([row.returnMove, row.returnMoveDone, row.wakeUp], ['ده دقیقه پیاده‌روی', true, true]);
    row = (await updateDailyLog(userId, row.id, { workout: true }, row.revision))!;
    assert.deepEqual([row.returnMove, row.returnMoveDone], ['ده دقیقه پیاده‌روی', true]);
    // A different move was not done yet.
    row = await upsertDailyLog(userId, body({ returnMove: 'یک صفحه مطالعه' }), row.revision);
    assert.deepEqual([row.returnMove, row.returnMoveDone], ['یک صفحه مطالعه', null]);
    row = await upsertDailyLog(userId, body({ returnMove: null, returnMoveDone: true }), row.revision);
    assert.deepEqual([row.returnMove, row.returnMoveDone], [null, null]);
    const stored = await getDailyLogByDate(userId, date);
    assert.deepEqual([stored!.returnMove, stored!.returnMoveDone], [null, null]);
  });
}

describe('return move storage: memory', () => {
  beforeEach(async () => {
    setPrismaState(null, false);
    memoryStore.cycles = [];
    memoryStore.dailyLogs = [];
    await createCycle('n3-user', { ...cycle, id: 'season-n3' } as any);
  });
  storageContract(() => ({ userId: 'n3-user', ready: true }));
});

describe('return move storage: PostgreSQL', () => {
  let scratch: ScratchDb | null = null;
  before(async () => {
    scratch = await openScratchDb('return_move');
    if (!scratch) return;
    await scratch.db.user.create({ data: { id: 'n3-user', name: 'کاربر', phoneNumber: '09120000001' } });
    await scratch.db.cycle.create({
      data: { id: 'season-n3', userId: 'n3-user', title: 'فصل', startDate: cycle.startDate, endDate: cycle.endDate },
    });
    setPrismaState(scratch.db, true);
  });
  after(async () => {
    setPrismaState(null, false);
    await scratch?.drop();
  });
  storageContract(() => ({ userId: 'n3-user', ready: Boolean(scratch) }));
});

describe('return move on the wire', () => {
  it('is trimmed and bounded by both schemas, never cut', () => {
    const body = { cycleId: 'c', date: '2026-12-02', clientLogicalToday: '2026-12-02', expectedRevision: 1 };
    for (const schema of [upsertDailyLogSchema, updateDailyLogSchema]) {
      const ok: any = schema.parse({ ...body, returnMove: ` ${'آ'.repeat(RETURN_MOVE_MAX_CHARS)} `, returnMoveDone: false });
      assert.equal(ok.returnMove.length, RETURN_MOVE_MAX_CHARS);
      assert.equal(schema.safeParse({ ...body, returnMove: 'آ'.repeat(RETURN_MOVE_MAX_CHARS + 1) }).success, false);
      assert.equal('returnMove' in (schema.parse(body) as object), false);
    }
  });

  it('a device that never saw the move says nothing about it; removing it is said until confirmed', () => {
    const existing = log('2026-12-02', { revision: 3, returnMove: null as any });
    const tick = prepareDirectLogPayload({ ...existing, wakeUp: true }, existing).payload;
    assert.equal('returnMove' in tick || 'returnMoveDone' in tick, false);
    const removed = { ...existing, returnMove: RETURN_MOVE_CLEARED, returnMoveDone: null };
    assert.equal(prepareDirectLogPayload(removed, existing).payload.returnMove, null);
    // A later offline tick replaces the queued item, so it must repeat the removal.
    assert.equal(prepareDirectLogPayload({ ...removed, study: true }, removed).payload.returnMove, null);
    const kept = prepareDirectLogPayload({ ...existing, returnMove: 'حرکت', returnMoveDone: true }, existing).payload;
    assert.deepEqual([kept.returnMove, kept.returnMoveDone], ['حرکت', true]);
  });

  it('survives the first write of an empty day, the server answer check and the backup file', () => {
    const today = { ...createVirtualIncompletePlaceholder('s1', '2026-12-02'), returnMove: 'حرکت', returnMoveDone: true };
    const row = convertVirtualIncompleteLogForMutation(today, 's1', []);
    assert.deepEqual([row.returnMove, row.returnMoveDone], ['حرکت', true]);
    const answer = { ...row, revision: 1 };
    assert.equal(isValidLogResponse(answer, '2026-12-02'), true);
    assert.equal(isValidLogResponse({ ...answer, returnMove: 5 }, '2026-12-02'), false);
    assert.equal(isValidLogResponse({ ...answer, returnMoveDone: 'yes' }, '2026-12-02'), false);
    assert.equal(buildExportPayload({ cycles: [], logs: [row] }).logs[0].returnMove, 'حرکت');
  });

  it('every playbook move fits the column', () => {
    for (const m of NEXT_MOVE_PLAYBOOK) assert.ok(m.nextMoveFa.length <= RETURN_MOVE_MAX_CHARS, m.id);
  });
});

describe('no free text in return-path events', () => {
  it('props never carry the move or the typed text', () => {
    for (const file of ['src/features/return-path/NextMoveCard.tsx', 'src/features/return-path/ReturnMoveTile.tsx']) {
      const src = fs.readFileSync(file, 'utf8');
      const calls = [...src.matchAll(/trackProductEvent\(\{[\s\S]*?\}\);/g)].map((m) => m[0]);
      assert.ok(calls.length > 0, file);
      for (const call of calls) {
        const props = call.match(/props:\s*\{([^}]*)\}/)?.[1].trim() ?? '';
        assert.match(props, /^(contextId(: 'unknown')?)?$/, `${file}: ${props}`);
      }
    }
  });
});

describe('«افت ظرفیت» changes no number except its own count', () => {
  const season = (reason?: string) => [
    log('2026-12-01', full),
    log('2026-12-02', { wakeUp: true, autopsyNotes: 'مواجهه ثبت شد', ...(reason ? { failureReason: reason as any } : {}) }),
    log('2026-12-03', full),
    log('2026-12-04', { wakeUp: true, autopsyNotes: 'مواجهه ثبت شد', failureReason: 'بی‌برنامه بودم' }),
  ];

  it('knows both labels and only them', () => {
    assert.equal(CAPACITY_DROP_REASON, 'افت ظرفیت');
    for (const r of ['افت ظرفیت', 'دلایل شخصی', ' افت ظرفیت ']) assert.equal(isCapacityDropReason(r), true, r);
    for (const r of ['', null, undefined, 'بی‌برنامه بودم']) assert.equal(isCapacityDropReason(r), false);
    assert.equal(normalizeFailureReason('دلایل شخصی'), 'افت ظرفیت');
    assert.equal(normalizeFailureReason('بی‌برنامه بودم'), 'بی‌برنامه بودم');
  });

  for (const label of ['افت ظرفیت', 'دلایل شخصی']) {
    it(`«${label}» counts inside «مرورشده»; everything else is equal`, () => {
      const [plain, dropped] = [season(), season(label)];
      const end = (logs: DailyLog[]) => summarizeCycleEnd(cycle, logs, TODAY, NO_GOAL_FOCUS);
      const days = (logs: DailyLog[]) => countSeasonDays(seasonDays(cycle, logs, TODAY, NO_GOAL_FOCUS));
      assert.equal(end(plain).capacityDrop, 0);
      assert.deepEqual(end(dropped), { ...end(plain), capacityDrop: 1 });
      assert.deepEqual(days(dropped), { ...days(plain), capacityDrop: 1 });
      const metrics = (logs: DailyLog[]) => {
        const { dominantFailureReason, ...rest } = computeCycleMetrics(cycle, logs, [cycle], TODAY, NO_GOAL_FOCUS);
        return rest;
      };
      assert.deepEqual(metrics(dropped), metrics(plain));
    });
  }

  it('a standard day keeps no capacity-drop count from an old autopsy', () => {
    const logs = [log('2026-12-01', { ...full, failureReason: 'افت ظرفیت' })];
    assert.equal(summarizeCycleEnd(cycle, logs, TODAY, NO_GOAL_FOCUS).capacityDrop, 0);
  });

  it('old and new labels are one reason in «بیشترین دلیل»', () => {
    const logs = [
      log('2026-12-01', { wakeUp: true, failureReason: 'دلایل شخصی' }),
      log('2026-12-02', { wakeUp: true, failureReason: 'بی‌برنامه بودم' }),
      log('2026-12-03', { wakeUp: true, failureReason: 'بی‌برنامه بودم' }),
      log('2026-12-04', { wakeUp: true, failureReason: 'افت ظرفیت' }),
      log('2026-12-05', { wakeUp: true, failureReason: 'افت ظرفیت' }),
    ];
    assert.equal(computeCycleMetrics(cycle, logs, [cycle], TODAY, NO_GOAL_FOCUS).dominantFailureReason, 'افت ظرفیت');
    // Two reasons written equally often: neither is «بیشترین».
    const tied = [logs[1], logs[3]];
    assert.equal(computeCycleMetrics(cycle, tied, [cycle], TODAY, NO_GOAL_FOCUS).dominantFailureReason, 'بدون شکست');
  });

  it('its suggestion is calm, for both labels', () => {
    const ask = (failureReason: string) =>
      getDeterministicAutopsy({ date: '2026-12-02', missedHabits: ['مطالعه'], failureReason, failureTime: 'آخر روز', userNotes: 'x' });
    assert.deepEqual(ask('دلایل شخصی'), ask('افت ظرفیت'));
    const text = Object.values(ask('افت ظرفیت')).join(' ');
    for (const banned of ['توجیه', 'حقیقت عریان', 'پرقدرت', 'بدون درنگ', 'تله', 'انرژی ساختاری', 'موجه']) {
      assert.equal(text.includes(banned), false, banned);
    }
  });
});
