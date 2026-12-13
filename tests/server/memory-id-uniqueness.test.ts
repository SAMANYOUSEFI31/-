/**
 * R-FLAKY-OWNERSHIP root cause (docs/design/roots.md): memory-store ids were
 * `prefix-${Date.now()}-${random 0..999}`. Two records made in the same millisecond collided
 * about once in a thousand, so «User A moves log to User B's cycle» saw the same cycle id
 * for both users and answered 200 instead of 404. Ids must be unique regardless of the clock.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { memoryStore, setPrismaState, createCycle } from '../../server/db/index.js';

describe('Memory-store ids do not collide within one millisecond', () => {
  const realNow = Date.now;
  const realRandom = Math.random;

  beforeEach(() => {
    setPrismaState(null, false);
    memoryStore.cycles = [];
    Date.now = () => 1_800_000_000_000;
    Math.random = () => 0.5;
  });

  afterEach(() => {
    Date.now = realNow;
    Math.random = realRandom;
  });

  it('two cycles created at the same instant get different ids', async () => {
    const a = await createCycle('user-a', { title: 'الف', startDate: '2026-09-01', endDate: '2026-09-30' });
    const b = await createCycle('user-b', { title: 'ب', startDate: '2026-09-01', endDate: '2026-09-30' });
    assert.notEqual(a.id, b.id);
  });

  it('no server/db module builds an id from Date.now() and Math.random()', () => {
    const dir = path.join(process.cwd(), 'server/db');
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const src = fs.readFileSync(path.join(dir, file), 'utf8');
      assert.doesNotMatch(src, /\$\{Date\.now\(\)\}-[^`]*Math\.random/, `${file} still builds a clock+random id`);
    }
  });
});
