/**
 * G4 (ADR-052 §۷): «/?start=YYYY-MM-DD» puts a shared start date in the season form. One test per
 * row of the ADR's table.
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Cycle } from '../../shared/types.js';
import { judgeSharedStart, parseSharedStart } from '../../shared/engine/sharedStart.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';
import { clearSharedStart, takeSharedStart } from '../../src/app/sharedStart.js';

const TODAY = '2026-12-10';
const at = (n: number) => addDaysToDate(TODAY, n);
const season = (from: number, to: number, over: Partial<Cycle> = {}) =>
  ({ id: 's1', startDate: at(from), endDate: at(to), lengthDays: 90, ...over }) as Cycle;

describe('the shared date in the form', () => {
  it('from two days after the start to thirty days before it: that date', () => {
    for (const n of [-2, 0, 30]) {
      assert.deepEqual(judgeSharedStart(at(n), TODAY, []), { startDate: at(n), passed: false }, String(n));
    }
  });

  it('later than two days: today, and the form says so', () => {
    assert.deepEqual(judgeSharedStart(at(-3), TODAY, []), { startDate: TODAY, passed: true });
  });

  it('never says «today» when another season still holds today', () => {
    assert.equal(judgeSharedStart(at(-3), TODAY, [season(-30, 0, { endedEarlyAt: 'x' })]), null);
  });

  it('with a running or planned season the link does nothing', () => {
    assert.equal(judgeSharedStart(at(1), TODAY, [season(-5, 25)]), null);
    assert.equal(judgeSharedStart(at(1), TODAY, [season(5, 35)]), null);
  });

  it('a finished season and the sample do not block it', () => {
    const sample = season(-5, 25, { id: 'cycle-1' });
    assert.equal(judgeSharedStart(at(1), TODAY, [season(-60, -31), sample])?.startDate, at(1));
  });

  it('a date too far ahead, or on days a season already took, is ignored', () => {
    assert.equal(judgeSharedStart(at(31), TODAY, []), null);
    assert.equal(judgeSharedStart(at(-1), TODAY, [season(-30, -1)]), null);
  });

  it('reads only one real date', () => {
    assert.equal(parseSharedStart('?start=2026-12-11'), '2026-12-11');
    for (const bad of ['', '?start=', '?start=2026-02-30', '?start=<script>', '?start=2026-12-11&start=2026-12-12', '?start=1405-09-20T1']) {
      assert.equal(parseSharedStart(bad), null, bad);
    }
  });
});

describe('the link on this device', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const store = new Map<string, string>();
  const open = (href: string) => {
    const location = { href };
    const history = { state: null, replaceState: (_s: unknown, _t: string, url: string) => void (location.href = new URL(url, href).href) };
    const localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { location, history, localStorage } });
    return location;
  };
  beforeEach(() => store.clear());
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  });

  it('keeps the date, takes only «start» off the address, and survives a closed tab', () => {
    const location = open(`https://bushido.test/?start=${at(2)}&Authority=A1`);
    assert.equal(takeSharedStart(TODAY), at(2));
    assert.equal(location.href, 'https://bushido.test/?Authority=A1', 'the payment return is untouched');
    open('https://bushido.test/');
    assert.equal(takeSharedStart(TODAY), at(2), 'back from the SMS');
    clearSharedStart();
    assert.equal(takeSharedStart(TODAY), null);
  });

  it('keeps nothing from a bad or far link, and forgets after thirty days', () => {
    for (const bad of ['%3Cscript%3E', at(31), '2026-13-01']) {
      const location = open(`https://bushido.test/?start=${bad}`);
      assert.equal(takeSharedStart(TODAY), null, bad);
      assert.equal(location.href, 'https://bushido.test/');
    }
    open(`https://bushido.test/?start=${at(2)}`);
    takeSharedStart(TODAY);
    open('https://bushido.test/');
    assert.equal(takeSharedStart(at(31)), null);
    assert.equal(store.size, 0);
  });

  it('reaches the form, which keeps its own prefill and draft date first', () => {
    const modal = fs.readFileSync('src/features/cycles/CreateCycleModal.tsx', 'utf8');
    assert.match(modal, /prefill \|\| draft\?\.startDate \? null : judgeSharedStart\(sharedStartDate/);
    assert.match(fs.readFileSync('src/App.tsx', 'utf8'), /sharedStartDate=\{sharedStartDate\}/);
  });
});
