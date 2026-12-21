/**
 * Five-wave ت۶ (الف۲): a new season never starts before `logicalToday − 2`, the same floor as the
 * late-log window. One shared rule (dayEditWindow.ts), the form checks it, the server checks it
 * at the device's own logical day (so an offline create is judged when it was made, not replayed).
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  earliestEditableDate,
  earliestSeasonStartDate,
  SEASON_START_TOO_EARLY_FA,
} from '../../shared/engine/dayEditWindow.js';
import { memoryStore, setPrismaState, createCycle } from '../../server/db/index.js';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('season start floor (ت۶)', () => {
  before(() => setPrismaState(null, false));

  it('is the late-log window floor: today and the two days before', () => {
    assert.equal(earliestSeasonStartDate('2026-12-21'), '2026-12-19');
    assert.equal(earliestSeasonStartDate('2026-12-21'), earliestEditableDate('2026-12-21'));
    assert.equal(earliestSeasonStartDate('2026-03-01'), '2026-02-27');
  });

  it('server refuses an earlier start judged at the device day, and accepts the floor itself', async () => {
    const userId = 'u-season-floor';
    memoryStore.cycles = memoryStore.cycles.filter((c) => c.userId !== userId);
    // The device day is in the past (an offline create replayed later): judged at that day.
    await assert.rejects(
      createCycle(userId, {
        title: 'فصل',
        startDate: '2026-03-01',
        endDate: '2026-03-30',
        targetTheme: 'معنای فصل',
        lengthDays: 30,
        clientLogicalToday: '2026-03-04',
      }),
      (err: Error) => err.message === SEASON_START_TOO_EARLY_FA
    );
    const ok = await createCycle(userId, {
      title: 'فصل',
      startDate: '2026-03-02',
      endDate: '2026-03-31',
      targetTheme: 'معنای فصل',
      lengthDays: 30,
      clientLogicalToday: '2026-03-04',
    });
    assert.equal(ok.startDate, '2026-03-02');
    assert.equal((ok as unknown as Record<string, unknown>).clientLogicalToday, undefined, 'request metadata is not stored');
  });

  it('the app always sends its logical day with a new season, and the form uses the same floor', () => {
    assert.match(read('src/app/useAppCycleActions.ts'), /clientLogicalToday: logicalToday/);
    assert.match(read('src/sync/directMutation/cycleMutations.ts'), /cyclePayload\.clientLogicalToday = params\.clientLogicalToday/);
    const form = read('src/features/cycles/CreateCycleModal.tsx');
    assert.match(form, /earliestSeasonStartDate\(/);
    assert.match(form, /min=\{earliestSeasonStartDate\(logicalToday\)\}/);
    assert.match(read('server/utils/validation.ts'), /clientLogicalToday: dateStringSchema\.optional\(\)/);
  });
});
