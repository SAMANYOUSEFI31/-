/**
 * Stabilization wave, part 2 (2026-12-15): server guards, One Base for the autopsy, layer
 * direction, payment terminal states and KPI honesty. One contract test per behaviour change;
 * the docs that carry each rule are named next to it.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

import {
  memoryStore,
  setPrismaState,
  createCycle,
  updateCycle,
  createSubscriptionRecord,
  markSubscriptionFailed,
} from '../../server/db/index.js';
import { assertCycleUpdateRangeAllowed } from '../../server/db/cycles.js';
import {
  computeDisciplineKpis,
  logicalDateOfWrite,
  isLiveWrite,
  type KpiSnapshot,
} from '../../server/db/analyticsKpis.js';
import { getDeterministicAutopsy } from '../../shared/engine/deterministicSensei.js';
import { generateToken } from '../../server/auth.js';
import { app } from '../../server.js';

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(rel));
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(rel);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Item 7 — cycle overlap on every update (domain-rules.md, api.md, ADR-026 §3)
// ---------------------------------------------------------------------------
describe('7. server refuses overlaps on create and longer ranges, archived or not (CYCLE_OVERLAP)', () => {
  const user = 'u-stab-overlap';
  const base = { title: 'فصل', targetTheme: 'معنا', lengthDays: 90 };

  beforeEach(() => {
    setPrismaState(null, false);
    memoryStore.cycles = memoryStore.cycles.filter((c) => c.userId !== user);
    memoryStore.users = [{ id: user } as any];
  });

  it('an archived cycle keeps its range: a new one over it is refused, and unarchiving never conflicts', async () => {
    const old = await createCycle(user, { ...base, id: 'c-old', startDate: '2026-01-01', endDate: '2026-03-31' });
    await updateCycle(user, old.id, { isArchived: true }, 1);
    await assert.rejects(
      () => createCycle(user, { ...base, id: 'c-new', startDate: '2026-03-30', endDate: '2026-06-27' }),
      (e: any) => e.code === 'CYCLE_OVERLAP' && e.status === 400
    );
    await createCycle(user, { ...base, id: 'c-new', startDate: '2026-04-01', endDate: '2026-06-29' });
    assert.equal((await updateCycle(user, old.id, { isArchived: false }, 2))?.isArchived, false);
  });

  it('restoring the planned end of an early-ended cycle into a newer cycle is refused', async () => {
    const a = await createCycle(user, { ...base, id: 'c-a', startDate: '2026-01-01', endDate: '2026-03-31' });
    await updateCycle(user, a.id, {
      endDate: '2026-01-20', plannedEndDate: '2026-03-31', endedEarlyAt: '2026-01-20T10:00:00.000Z', isArchived: true,
    } as any, 1);
    await createCycle(user, { ...base, id: 'c-b', startDate: '2026-01-21', endDate: '2026-04-20' });
    await assert.rejects(
      () => updateCycle(user, a.id, { isArchived: false, endDate: '2026-03-31', plannedEndDate: null, endedEarlyAt: null } as any, 2),
      (e: any) => e.code === 'CYCLE_OVERLAP'
    );
  });

  it('unarchive with a free range, shortening, and archiving stay allowed (even over a legacy overlap)', async () => {
    const a = await createCycle(user, { ...base, id: 'c-a', startDate: '2026-01-01', endDate: '2026-03-31' });
    await updateCycle(user, a.id, { isArchived: true }, 1);
    const back = await updateCycle(user, a.id, { isArchived: false }, 2);
    assert.equal(back?.isArchived, false);

    // A legacy overlap written before the guard existed must never block ending a cycle.
    memoryStore.cycles.push({ ...memoryStore.cycles.find((c) => c.id === 'c-a')!, id: 'c-legacy', revision: 1 });
    const shorter = await updateCycle(user, 'c-legacy', { endDate: '2026-02-01', endedEarlyAt: '2026-02-01T10:00:00.000Z' } as any, 1);
    assert.equal(shorter?.endDate, '2026-02-01');
    const archived = await updateCycle(user, 'c-legacy', { isArchived: true }, 2);
    assert.equal(archived?.isArchived, true);
  });

  it('the pure guard checks only ranges that grow', () => {
    const existing: any = { id: 'x', startDate: '2026-01-10', endDate: '2026-01-20', isArchived: false };
    const peer: any = { id: 'y', startDate: '2026-01-21', endDate: '2026-02-20', isArchived: false };
    assert.doesNotThrow(() => assertCycleUpdateRangeAllowed(existing, { title: 'renamed' }, [existing, peer]));
    assert.throws(() => assertCycleUpdateRangeAllowed(existing, { endDate: '2026-01-25' }, [existing, peer]));
    assert.throws(() => assertCycleUpdateRangeAllowed({ ...peer }, { startDate: '2026-01-15' }, [existing, peer]));
  });

  describe('HTTP: PUT /api/cycles/:id answers 400 CYCLE_OVERLAP; /restore only unarchives', () => {
    let server: http.Server;
    let baseUrl = '';
    const userId = 'u-stab-http';
    const token = generateToken({ userId, phoneNumber: '09120000077' });

    before(async () => {
      server = http.createServer(app);
      await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', () => {
          baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
          resolve();
        })
      );
    });
    after(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    it('a taken planned end is refused with its code; unarchiving the same season succeeds', async () => {
      setPrismaState(null, false);
      const now = new Date().toISOString();
      memoryStore.users.push({
        id: userId, phoneNumber: '09120000077', name: 'h', email: null, passwordHash: null, isAdmin: false, tokenVersion: 0, nightOwlCutoffHour: 4, accentTheme: 'amber', passPlanId: null, passExpiresAt: null,
        paymentRefId: null, createdAt: now, updatedAt: now,
      } as any);
      const old = await createCycle(userId, { ...base, id: 'h-old', startDate: '2026-01-01', endDate: '2026-03-31' });
      await updateCycle(userId, old.id, {
        isArchived: true, endDate: '2026-01-31', plannedEndDate: '2026-03-31', endedEarlyAt: '2026-01-31T10:00:00.000Z',
      } as any, 1);
      await createCycle(userId, { ...base, id: 'h-new', startDate: '2026-02-01', endDate: '2026-05-01' });

      for (const [url, body, status, code] of [
        [`/api/cycles/${old.id}`, { endDate: '2026-03-31', plannedEndDate: null, endedEarlyAt: null, expectedRevision: 2 }, 400, 'CYCLE_OVERLAP'],
        [`/api/cycles/${old.id}/restore`, { expectedRevision: 2 }, 200, undefined],
      ] as const) {
        const res = await fetch(`${baseUrl}${url}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'If-Match': '2' },
          body: JSON.stringify(body),
        });
        assert.equal(res.status, status, url);
        assert.equal((await res.json()).code, code, url);
      }
      memoryStore.cycles = memoryStore.cycles.filter((c) => c.userId !== userId);
      memoryStore.users = memoryStore.users.filter((u) => u.id !== userId);
    });
  });
});

// ---------------------------------------------------------------------------
// Item 8 — autopsy One Base, layer direction, dead code, payment terminal states
// ---------------------------------------------------------------------------
describe('8a. autopsy: one rule set, and the action follows the stated reason', () => {
  it('a stated reason owns the whole chain (no time-branch action left behind)', () => {
    const r = getDeterministicAutopsy({
      date: '2026-12-01', missedHabits: [], failureReason: 'بی‌برنامه بودم', failureTime: 'آخر روز',
    });
    assert.match(r.countermeasure, /شامگاه/);
    assert.match(r.tacticalActionTomorrow, /امشب پیش از خواب/);
    assert.doesNotMatch(r.tacticalActionTomorrow, /مطالعه و ژورنال/);
  });

  it('every reason branch sets its own action', () => {
    const times = ['اول روز', 'وسط روز', 'آخر روز', ''];
    for (const reason of ['نیمه‌کاره رها کردم', 'بی‌برنامه بودم', 'وقتم رو به خوبی مدیریت نکردم']) {
      const actions = new Set(
        times.map((t) => getDeterministicAutopsy({ date: 'x', missedHabits: [], failureReason: reason, failureTime: t }).tacticalActionTomorrow)
      );
      assert.equal(actions.size, 1, reason);
    }
  });

  it('the unused /api/ai/autopsy route is gone; local autopsy stays on the client', () => {
    assert.equal(fs.existsSync(path.join(process.cwd(), 'server/routes/ai.routes.ts')), false);
    assert.doesNotMatch(read('server/routes/index.ts'), /registerAiRoutes|ai\.routes/);
    assert.doesNotMatch(read('src/features/autopsy/AutopsyModal.tsx'), /\/api\/ai\/autopsy/);
    assert.match(read('src/features/autopsy/AutopsyModal.tsx'), /getDeterministicAutopsy/);
  });
});

describe('8b. layering and dead code', () => {
  it('shared/engine never imports from src/features', () => {
    for (const f of listFiles('shared/engine')) {
      assert.doesNotMatch(read(f), /from\s+['"][^'"]*features\//, f);
    }
  });

  it('needsIntervention is gone from types and engine', () => {
    assert.doesNotMatch(read('shared/types.ts'), /needsIntervention/);
    assert.doesNotMatch(read('shared/engine/bushidoCalculations.ts'), /needsIntervention/);
  });
});

describe('8c. markSubscriptionFailed never downgrades a SUCCESS that lands mid-flight', () => {
  after(() => setPrismaState(null, false));

  it('uses a PENDING-only conditional write and returns the re-read record', async () => {
    const row: any = { id: 's1', userId: 'u', planId: 'p', amount: 1, authority: 'A-RACE', status: 'PENDING', createdAt: new Date(), updatedAt: new Date() };
    const fake: any = {
      subscription: {
        findUnique: async () => ({ ...row }),
        updateMany: async ({ where }: any) => {
          // Another request completed the payment between the read and this write.
          row.status = 'SUCCESS';
          return { count: where.status === 'PENDING' && row.status === 'PENDING' ? 1 : 0 };
        },
        update: async () => {
          throw new Error('unconditional update must not be used');
        },
      },
    };
    setPrismaState(fake, true);
    const result = await markSubscriptionFailed('A-RACE', 'x');
    assert.equal(result?.status, 'SUCCESS');
    setPrismaState(null, false);
  });

  it('memory backend: PENDING → FAILED still works', async () => {
    setPrismaState(null, false);
    await createSubscriptionRecord({ userId: 'u-sub', planId: 'samurai_90days', amount: 1, authority: 'A-MEM' } as any);
    const failed = await markSubscriptionFailed('A-MEM', 'r');
    assert.equal(failed?.status, 'FAILED');
  });
});

// ---------------------------------------------------------------------------
// Item 9 — KPI honesty (analytics-kpi.md)
// ---------------------------------------------------------------------------
describe('9. KPIs: backfilled rows do not distort hour buckets or the return rate', () => {
  const emptySnapshot = (): KpiSnapshot => ({ users: [], logs: [], goals: [], habits: [], links: [], checkins: [], reviews: [], events: [] });
  const log = (id: string, userId: string, date: string, createdAt: string, ticks: boolean) => ({
    id, userId, date, wakeUp: ticks, workout: false, study: false, journal: false,
    createdAt, updatedAt: createdAt,
  });

  it('logical date of a write uses Tehran time and the 04:00 cutoff', () => {
    // 2026-12-10 01:30 Tehran (UTC+3:30) = 2026-12-09T22:00Z → still the 9th.
    assert.equal(logicalDateOfWrite('2026-12-09T22:00:00.000Z'), '2026-12-09');
    // 2026-12-10 05:00 Tehran = 01:30Z → the 10th.
    assert.equal(logicalDateOfWrite('2026-12-10T01:30:00.000Z'), '2026-12-10');
    assert.equal(isLiveWrite({ date: '2026-12-09', createdAt: '2026-12-09T22:00:00.000Z' }), true);
    assert.equal(isLiveWrite({ date: '2026-12-05', createdAt: '2026-12-10T06:30:00.000Z' }), false);
  });

  it('hour buckets count live writes; backfills go to backfilled_ticks_excluded', () => {
    const now = Date.parse('2026-12-12T12:00:00.000Z');
    const s = emptySnapshot();
    s.logs.push(log('live', 'u1', '2026-12-09', '2026-12-09T22:00:00.000Z', true)); // 01:30 Tehran, same logical day
    s.logs.push(log('back', 'u1', '2026-12-01', '2026-12-10T06:30:00.000Z', true)); // 10:00 Tehran, a week late
    const k = computeDisciplineKpis(s, '30d', now);
    assert.equal(k.ticks_by_hour_bucket[1].home, 1);
    assert.equal(k.ticks_by_hour_bucket[10].home, 0);
    assert.deepEqual(k.backfilled_ticks_excluded, { home: 1, goal: 0, n: 1 });
  });

  it('return_48h uses the log date: a backfilled week is not a «return»', () => {
    // A miss is a zero-tick row that reports the day (here a note); a bare empty row is unlogged.
    const now = Date.parse('2026-12-20T12:00:00.000Z');
    const s = emptySnapshot();
    // Missed the 1st, then backfilled the 10th a minute later: the old createdAt rule called it a return.
    s.logs.push({ ...log('m', 'u1', '2026-12-01', '2026-12-15T10:00:00.000Z', false), notes: 'روز سخت' });
    s.logs.push(log('t', 'u1', '2026-12-10', '2026-12-15T10:01:00.000Z', true));
    // Missed the 5th and really came back on the 6th.
    s.logs.push({ ...log('m2', 'u2', '2026-12-05', '2026-12-05T20:00:00.000Z', false), notes: 'روز سخت' });
    s.logs.push(log('t2', 'u2', '2026-12-06', '2026-12-06T20:00:00.000Z', true));
    // Missed yesterday: not matured yet, so it is left out of n.
    s.logs.push({ ...log('m3', 'u3', '2026-12-19', '2026-12-19T20:00:00.000Z', false), notes: 'روز سخت' });
    const k = computeDisciplineKpis(s, '30d', now);
    assert.equal(k.return_48h_after_miss.n, 2);
    assert.equal(k.return_48h_after_miss.value, 0.5);
  });
});
