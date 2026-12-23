import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createKeyedLatestWriter } from '../../src/sync/keyedLatestWriter';
import { prepareDirectLogPayload } from '../../src/sync/directMutation/helpers';
import { isCredentialAttempt } from '../../server/middleware/security';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('ADR-030 §1 — rapid habit taps: serial latest-intent writer', () => {
  it('runs one task per key at a time and skips superseded waiting tasks', async () => {
    const writer = createKeyedLatestWriter();
    const sent: number[] = [];
    let running = 0;
    let maxRunning = 0;
    const tap = (n: number) =>
      writer.submit('u:2026-12-14', async ({ isLatest }) => {
        if (!isLatest()) return;
        running += 1;
        maxRunning = Math.max(maxRunning, running);
        await tick(10);
        sent.push(n);
        running -= 1;
      });
    const first = tap(1);
    await tick(1); // tap 1 is now in flight
    await Promise.all([first, tap(2), tap(3), tap(4), tap(5)]);
    await tick();
    assert.equal(maxRunning, 1);
    // 2–4 are superseded by 5 while 1 is in flight: two requests for five taps.
    assert.deepEqual(sent, [1, 5]);
    assert.equal(writer.activeKeyCount(), 0);
  });

  it('keeps different days independent', async () => {
    const writer = createKeyedLatestWriter();
    const order: string[] = [];
    await Promise.all([
      writer.submit('u:a', async () => { await tick(15); order.push('a'); }),
      writer.submit('u:b', async () => { order.push('b'); }),
    ]);
    assert.deepEqual(order, ['b', 'a']);
  });

  it('a rejected task does not block the chain', async () => {
    const writer = createKeyedLatestWriter();
    const first = writer.submit('k', async () => { throw new Error('boom'); });
    const second = writer.submit('k', async () => {});
    await assert.rejects(first);
    await second;
    await tick();
    assert.equal(writer.activeKeyCount(), 0);
  });

  it('marks only the first task of a chain as startedChain', async () => {
    const writer = createKeyedLatestWriter();
    const flags: boolean[] = [];
    await Promise.all([
      writer.submit('k', async ({ startedChain }) => { flags.push(startedChain); await tick(5); }),
      writer.submit('k', async ({ startedChain }) => { flags.push(startedChain); }),
    ]);
    await writer.submit('k', async ({ startedChain }) => { flags.push(startedChain); });
    assert.deepEqual(flags, [true, false, true]);
  });
});

describe('ADR-030 §1 — day-log payload never carries a stale revision', () => {
  it('sends expectedRevision only (server rejects differing revision/expectedRevision)', () => {
    const log: any = { id: 'log-1', date: '2026-12-14', cycleId: 'c1', revision: 2, wakeUp: true, workout: false, study: false, journal: false };
    const { payload, expectedRevision } = prepareDirectLogPayload(log, { ...log, revision: 3 }, 'c1');
    assert.equal(expectedRevision, 3);
    assert.equal(payload.expectedRevision, 3);
    assert.equal('revision' in payload, false);
  });
});

describe('ADR-030 §1 — auth limiter counts credential attempts only', () => {
  it('ignores session reads and logout', () => {
    assert.equal(isCredentialAttempt({ method: 'GET', path: '/me' }), false);
    assert.equal(isCredentialAttempt({ method: 'POST', path: '/logout' }), false);
    assert.equal(isCredentialAttempt({ method: 'POST', path: '/logout-others' }), false);
    assert.equal(isCredentialAttempt({ method: 'PUT', path: '/profile' }), false);
    assert.equal(isCredentialAttempt({ method: 'POST', path: '/login' }), true);
    assert.equal(isCredentialAttempt({ method: 'POST', path: '/send-otp' }), true);
  });
});
