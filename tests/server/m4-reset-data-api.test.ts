/**
 * M4 / ADR-027 §5 — reset for a signed-in user (owner decision «همه‌جا، حساب بماند»).
 * Permanent: no trace of A's training data in any table; account and subscription stay;
 * every delete scoped by userId (B untouched); explicit confirm phrase required.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  memoryStore,
  setPrismaState,
  RESET_DATA_TABLES,
  RESET_KEPT_TABLES,
} from '../../server/db/index.js';
import { generateToken } from '../../server/auth.js';
import { RESET_DATA_CONFIRM_PHRASE } from '../../server/utils/validation.js';
import { app } from '../../server.js';

const userA = 'm4-reset-alpha';
const userB = 'm4-reset-beta';
const MARK_A = 'M4-RESET-PRIVATE-ALPHA-5521';
const MARK_B = 'M4-RESET-PRIVATE-BETA-8834';

function user(id: string, phone: string) {
  const now = new Date().toISOString();
  return {
    id, phoneNumber: phone, name: id, email: null, passwordHash: null, tier: 'free', isVip: false, isAdmin: false,
    tokenVersion: 0, nightOwlCutoffHour: 4, accentTheme: 'amber', vipSince: null, vipExpiresAt: null,
    paymentRefId: null, createdAt: now, updatedAt: now,
  };
}

function rowsFor(userId: string, mark: string) {
  return {
    cycles: [{ id: `${userId}-c`, userId, title: `${mark} cycle`, targetTheme: mark, startDate: '2026-12-01', endDate: '2027-02-28' }],
    dailyLogs: [{ id: `${userId}-l`, userId, cycleId: `${userId}-c`, date: '2026-12-02', notes: mark }],
    reviews: [{ id: `${userId}-r`, userId, scope: 'weekly', cycleId: `${userId}-c`, note: mark }],
    goals: [{ id: `${userId}-g`, userId, title: `${mark} goal` }],
    goalHabits: [{ id: `${userId}-h`, userId, goalId: `${userId}-g`, title: `${mark} habit` }],
    goalCheckins: [{ id: `${userId}-k`, userId, goalHabitId: `${userId}-h`, date: '2026-12-02', note: mark }],
    goalHabitLinks: [{ id: `${userId}-hl`, userId, goalId: `${userId}-g`, goalHabitId: `${userId}-h` }],
    goalPillarLinks: [{ id: `${userId}-pl`, userId, goalId: `${userId}-g`, pillarKey: 'study' }],
    subscriptions: [{ id: `${userId}-s`, userId, status: 'ACTIVE' }],
    bootcampProgress: [{ id: `${userId}-b`, userId, programId: 'p', dayIndex: 1, completed: true }],
    productEvents: [{ id: `${userId}-e`, userId, name: 'review_shown', props: {} }],
  } as Record<string, any[]>;
}

describe('M4 server: POST /api/me/reset-data', () => {
  let server: http.Server;
  let baseUrl = '';
  const tokenA = generateToken({ userId: userA, phoneNumber: '09120000011', isVip: false, tier: 'FREE' });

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
    const store = memoryStore as unknown as Record<string, any[]>;
    const a = rowsFor(userA, MARK_A);
    const b = rowsFor(userB, MARK_B);
    for (const key of Object.keys(a)) store[key] = [...a[key], ...b[key]];
    store.otpCodes = [];
    memoryStore.users = [user(userA, '09120000011'), user(userB, '09120000012')] as any;
  });

  const post = (body: unknown, token: string | null = tokenA) =>
    fetch(`${baseUrl}/api/me/reset-data`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });

  it('every memory-store table is either reset or deliberately kept (new tables force a decision)', () => {
    const covered = new Set<string>([...RESET_DATA_TABLES, ...RESET_KEPT_TABLES]);
    const missing = Object.keys(memoryStore).filter((t) => !covered.has(t));
    assert.deepEqual(missing, [], `tables without a reset decision: ${missing.join(', ')}`);
  });

  it('refuses without the exact confirm phrase and without auth; nothing is deleted', async () => {
    assert.equal((await post({})).status, 400);
    assert.equal((await post({ confirm: 'yes' })).status, 400);
    assert.equal((await post({ confirm: RESET_DATA_CONFIRM_PHRASE }, null)).status, 401);
    assert.ok(JSON.stringify(memoryStore).includes(MARK_A));
  });

  it("deletes A's training data with no trace in any table; account and subscription stay", async () => {
    const res = await post({ confirm: RESET_DATA_CONFIRM_PHRASE });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.deleted.cycles, 1);
    assert.equal(body.deleted.goals, 1);

    const store = memoryStore as unknown as Record<string, any[]>;
    for (const table of RESET_DATA_TABLES) {
      assert.equal(store[table].filter((r) => r.userId === userA).length, 0, `${table} still has A rows`);
    }
    assert.equal(JSON.stringify(memoryStore).includes(MARK_A), false, 'private text of A survived somewhere');
    assert.ok(memoryStore.users.some((u: any) => u.id === userA), 'account must stay');
    assert.equal(store.subscriptions.filter((r) => r.userId === userA).length, 1, 'subscription must stay');
  });

  it("two accounts: B's data is untouched by A's reset", async () => {
    await post({ confirm: RESET_DATA_CONFIRM_PHRASE });
    const store = memoryStore as unknown as Record<string, any[]>;
    for (const table of RESET_DATA_TABLES) {
      assert.equal(store[table].filter((r) => r.userId === userB).length, 1, `${table} lost B rows`);
    }
    assert.ok(JSON.stringify(memoryStore).includes(MARK_B));
  });
});
