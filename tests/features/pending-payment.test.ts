import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearPendingPayment,
  readPendingPayment,
  readReturnedPayment,
  rememberPendingPayment,
} from '../../src/features/payment/pendingPayment.js';
import { wipeAccountScopedLocalData } from '../../src/sync/logoutWipe.js';

describe('the purchase remembered on this device (ADR-049)', () => {
  const saved = (globalThis as any).window;
  beforeEach(() => {
    const map = new Map<string, string>();
    const localStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      key: (i: number) => [...map.keys()][i] ?? null,
      get length() { return map.size; },
    };
    (globalThis as any).window = { localStorage, sessionStorage: localStorage };
    (globalThis as any).localStorage = localStorage;
  });
  afterEach(() => {
    (globalThis as any).window = saved;
    delete (globalThis as any).localStorage;
  });

  it('belongs to one account, ends after a day, and goes away with logout', () => {
    rememberPendingPayment('u1', 'A1', 1000);
    assert.equal(readPendingPayment('u1', 2000), 'A1');
    assert.equal(readPendingPayment('u2', 2000), null);
    assert.equal(readPendingPayment(null, 2000), null);
    assert.equal(readPendingPayment('u1', 1000 + 24 * 3600_000), null);
    rememberPendingPayment('u1', 'A2');
    wipeAccountScopedLocalData('u1');
    assert.equal(readPendingPayment('u1'), null);
    rememberPendingPayment('u1', 'A3');
    clearPendingPayment('u1');
    assert.equal(readPendingPayment('u1'), null);
  });

  it('reads the purchase from the return address only', () => {
    assert.equal(readReturnedPayment('?payment=A%2B1'), 'A+1');
    assert.equal(readReturnedPayment('?x=1'), null);
    assert.equal(readReturnedPayment(`?payment=${'a'.repeat(201)}`), null);
  });
});
