/** T5 (owner decision 13): Jalali date picker; storage stays ISO. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  addDaysToDate,
  isoToJalali,
  jalaliToIso,
  jalaliMonthLength,
} from '../../src/shared/utils/dateUtils.js';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('Jalali conversion round-trips', () => {
  it('every day 2015–2069 survives ISO → Jalali → ISO', () => {
    let d = '2015-01-01';
    for (let i = 0; i < 20000; i++) {
      const [y, m, day] = isoToJalali(d);
      assert.equal(jalaliToIso(y, m, day), d);
      d = addDaysToDate(d, 1);
    }
  });

  it('known anchors and month lengths', () => {
    assert.deepEqual(isoToJalali('2026-12-13'), [1405, 9, 22]);
    assert.equal(jalaliToIso(1405, 1, 1), '2026-03-21');
    assert.equal(jalaliMonthLength(1405, 1), 31);
    assert.equal(jalaliMonthLength(1405, 7), 30);
    assert.equal(jalaliMonthLength(1403, 12), 30);
    assert.equal(jalaliMonthLength(1404, 12), 29);
  });
});

describe('Date fields use the Jalali picker', () => {
  it('no native Gregorian date input or «معادل» helper remains in create forms', () => {
    for (const rel of ['src/features/cycles/CreateCycleModal.tsx', 'src/features/goals/CreateGoalFlow.tsx']) {
      const src = read(rel);
      assert.doesNotMatch(src, /type="date"/, `${rel} still has a native date input`);
      assert.doesNotMatch(src, /معادل:/, `${rel} still shows the Gregorian «معادل» helper`);
      assert.match(src, /<JalaliDateInput/);
    }
  });
});
