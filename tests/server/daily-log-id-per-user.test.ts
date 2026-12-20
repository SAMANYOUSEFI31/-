/**
 * Clients send a day row with `id: log-<date>`, the same string for every account. The server
 * owns the id and scopes it to the user, so a second account logging the same date is a fresh
 * row, not a 409 against someone else's row (memory) or a primary-key clash (Postgres).
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { memoryStore, setPrismaState, createUser, createCycle } from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';

const DAY = '2026-03-10';
const USERS = [
  { id: 'user-log-id-a', phone: '09121119931' },
  { id: 'user-log-id-b', phone: '09121119932' },
];

describe('DailyLog id is server-owned and scoped to its user', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';
  const cycleOf: Record<string, string> = {};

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
    process.env = { ...originalEnv };
  });
  beforeEach(async () => {
    setPrismaState(null, false);
    clearRateLimitStore();
    Object.assign(memoryStore, { users: [], cycles: [], dailyLogs: [] });
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    for (const u of USERS) {
      await createUser({ phoneNumber: u.phone, name: u.id, passwordHash: hashPassword('Pass12345!'), tier: 'free', isVip: false, isAdmin: false });
      memoryStore.users.find((x) => x.phoneNumber === u.phone)!.id = u.id;
      cycleOf[u.id] = (await createCycle(u.id, { title: 'چرخه', startDate: '2026-03-01', endDate: '2026-05-29' })).id;
    }
  });

  async function postLog(userId: string, body: Record<string, unknown>) {
    const token = generateToken({ userId, phoneNumber: '0912', isVip: false, tier: 'free', isAdmin: false, tokenVersion: 0 });
    const res = await fetch(`${baseUrl}/api/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    return { status: res.status, json: (await res.json()) as any };
  }

  it('two accounts sending the same client id for the same date each get their own row', async () => {
    const results = [];
    for (const u of USERS) {
      results.push(await postLog(u.id, {
        id: `log-${DAY}`,
        cycleId: cycleOf[u.id],
        date: DAY,
        wakeUp: true,
        clientLogicalToday: DAY,
        clientOperationId: `op-${u.id}`,
      }));
    }
    assert.deepEqual(results.map((r) => r.status), [200, 200]);
    const rows = memoryStore.dailyLogs.filter((l) => l.date === DAY);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map((r) => r.id).sort(), USERS.map((u) => `log-${u.id}-${DAY}`).sort());
    assert.ok(rows.every((r) => r.revision === 1 && r.wakeUp === true));
  });

  it('a later write by the same account updates its own row by revision', async () => {
    const [a] = USERS;
    const first = await postLog(a.id, { id: `log-${DAY}`, cycleId: cycleOf[a.id], date: DAY, wakeUp: true, clientLogicalToday: DAY });
    assert.equal(first.status, 200);
    const second = await postLog(a.id, {
      id: `log-${DAY}`, cycleId: cycleOf[a.id], date: DAY, wakeUp: true, workout: true, expectedRevision: 1, clientLogicalToday: DAY,
    });
    assert.equal(second.status, 200);
    const row = memoryStore.dailyLogs.find((l) => l.userId === a.id && l.date === DAY)!;
    assert.equal(row.id, `log-${a.id}-${DAY}`);
    assert.equal(row.revision, 2);
    assert.equal(row.workout, true);
  });
});
