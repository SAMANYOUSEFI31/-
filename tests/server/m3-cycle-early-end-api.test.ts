/**
 * M3 — server: early end / restore via PUT /api/cycles/:id, and delete leaves no review trace.
 * Two accounts: B can never change or erase A's cycle or reviews.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  memoryStore,
  setPrismaState,
  createCycle,
  deleteCycle,
  createReview,
} from '../../server/db/index.js';
import { generateToken } from '../../server/auth.js';
import { app } from '../../server.js';

const userA = 'm3-user-alpha';
const userB = 'm3-user-beta';

function user(id: string, phone: string) {
  const now = new Date().toISOString();
  return {
    id, phoneNumber: phone, name: id, email: null, passwordHash: null, isAdmin: false,
    tokenVersion: 0, nightOwlCutoffHour: 4, accentTheme: 'amber', passPlanId: null, passExpiresAt: null,
    paymentRefId: null, createdAt: now, updatedAt: now,
  };
}

describe('M3 server: early end, restore, delete', () => {
  let server: http.Server;
  let baseUrl = '';
  const tokenA = generateToken({ userId: userA, phoneNumber: '09120000001' });
  const tokenB = generateToken({ userId: userB, phoneNumber: '09120000002' });

  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
        resolve();
      });
    });
  });
  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  beforeEach(() => {
    setPrismaState(null, false);
    memoryStore.cycles = [];
    memoryStore.dailyLogs = [];
    memoryStore.reviews = [];
    memoryStore.users = [user(userA, '09120000001'), user(userB, '09120000002')] as any;
  });

  async function put(token: string, id: string, body: object) {
    return fetch(`${baseUrl}/api/cycles/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  }

  it('owner ends early: endDate shortens, planned end and moment are stored', async () => {
    const c = await createCycle(userA, { title: 't', startDate: '2026-12-01', endDate: '2027-02-28' });
    const res = await put(tokenA, c.id, {
      endDate: '2026-12-20', plannedEndDate: '2027-02-28', endedEarlyAt: '2026-12-20T10:00:00.000Z', expectedRevision: 1,
    });
    assert.equal(res.status, 200);
    const { cycle } = await res.json();
    assert.equal(cycle.endDate, '2026-12-20');
    assert.equal(cycle.plannedEndDate, '2027-02-28');
    assert.ok(cycle.endedEarlyAt);
  });

  it('restore to the planned end is allowed; a later end is brought back to it', async () => {
    const c = await createCycle(userA, { title: 't', startDate: '2026-12-01', endDate: '2027-02-28' });
    await put(tokenA, c.id, { endDate: '2026-12-20', plannedEndDate: '2027-02-28', endedEarlyAt: '2026-12-20T10:00:00.000Z', expectedRevision: 1 });
    const tooFar = await put(tokenA, c.id, { endDate: '2027-03-15', expectedRevision: 2 });
    // A device may still hold an end from before unused months went back (ADR-047 §3): it gets the held one.
    assert.equal(tooFar.status, 200);
    assert.equal((await tooFar.json()).cycle.endDate, '2027-02-28');
    const ok = await put(tokenA, c.id, { endDate: '2027-02-28', plannedEndDate: null, endedEarlyAt: null, expectedRevision: 3 });
    assert.equal(ok.status, 200);
    const { cycle } = await ok.json();
    assert.equal(cycle.endDate, '2027-02-28');
    assert.equal(cycle.plannedEndDate, null);
    assert.equal(cycle.endedEarlyAt, null);
  });

  it('an end date before the start is refused', async () => {
    const c = await createCycle(userA, { title: 't', startDate: '2026-12-01', endDate: '2027-02-28' });
    const res = await put(tokenA, c.id, { endDate: '2026-11-30', expectedRevision: 1 });
    assert.equal(res.status, 400);
  });

  it('account B cannot end A\'s cycle early', async () => {
    const c = await createCycle(userA, { title: 't', startDate: '2026-12-01', endDate: '2027-02-28' });
    const res = await put(tokenB, c.id, { endDate: '2026-12-20', expectedRevision: 1 });
    assert.equal(res.status, 404);
    assert.equal(memoryStore.cycles.find((x) => x.id === c.id)?.endDate, '2027-02-28');
  });

  it('deleting a cycle removes its reviews (note text included), only for the owner', async () => {
    const a = await createCycle(userA, { title: 'a', startDate: '2026-12-01', endDate: '2027-02-28' });
    const b = await createCycle(userB, { title: 'b', startDate: '2026-12-01', endDate: '2027-02-28' });
    await createReview(userA, {
      scope: 'cycle_end', cycleId: a.id, periodStart: '2026-12-01', periodEnd: '2026-12-20', decision: 'stop',
      note: 'M3-PRIVATE-NOTE-ZETA-7731',
    } as any);
    await createReview(userB, {
      scope: 'weekly', cycleId: b.id, periodStart: '2026-12-01', periodEnd: '2026-12-07', decision: 'continue',
    } as any);
    // B cannot delete A's cycle.
    const denied = await fetch(`${baseUrl}/api/cycles/${a.id}?expectedRevision=1`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.notEqual(denied.status, 200);
    assert.equal(memoryStore.reviews.filter((r) => r.cycleId === a.id).length, 1);

    assert.equal(await deleteCycle(userA, a.id, 1), true);
    const dump = JSON.stringify(memoryStore);
    assert.doesNotMatch(dump, /M3-PRIVATE-NOTE-ZETA-7731/);
    assert.equal(memoryStore.reviews.filter((r) => r.cycleId === a.id).length, 0);
    assert.equal(memoryStore.reviews.filter((r) => r.userId === userB).length, 1, 'B\'s review untouched');
  });
});
