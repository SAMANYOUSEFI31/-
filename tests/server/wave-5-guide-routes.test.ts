/**
 * Wave 5: guide routes follow the one offer status — full marks lessons, the landing reads
 * but cannot mark, preview cannot mark, and an unknown program is rejected.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { memoryStore, setPrismaState, createUser } from '../../server/db/index.js';
import { generateToken, hashPassword } from '../../server/auth.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { GUIDE_LANDING_DAYS } from '../../shared/offer/entitlement.js';
import { GUIDE_PROGRAM } from '../../shared/offer/guideProgram.js';
import { app } from '../../server.js';

const U = 'user-w5-guide-01';
const DAY = 86400000;
const fromNow = (days: number) => new Date(Date.now() + days * DAY).toISOString();

describe('Wave 5 guide routes (memory backend)', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let baseUrl = '';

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
    Object.assign(memoryStore, { users: [], bootcampProgress: [] });
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    await createUser({ phoneNumber: '09121115501', name: U, passwordHash: hashPassword('Pass12345!'), isAdmin: false });
    memoryStore.users.find((u) => u.phoneNumber === '09121115501')!.id = U;
  });

  function setGuideEnd(iso: string | null) {
    const user = memoryStore.users.find((u) => u.id === U)!;
    user.passPlanId = iso ? 'cycle_pass_90d' : null;
    user.passExpiresAt = iso;
  }

  async function api(p: string, init: { method?: string; body?: unknown } = {}) {
    const token = generateToken({ userId: U, phoneNumber: '0912', isAdmin: false, tokenVersion: 0 });
    const res = await fetch(`${baseUrl}${p}`, {
      method: init.method || 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    return { status: res.status, json: (await res.json().catch(() => null)) as any };
  }

  const mark = (body: Record<string, unknown> = {}) =>
    api('/api/bootcamp/progress', { method: 'POST', body: { programId: GUIDE_PROGRAM.id, dayIndex: 2, ...body } });

  it('full: /me reports the plan and a lesson can be marked read', async () => {
    setGuideEnd(fromNow(10));
    const me = await api('/api/bootcamp/me');
    assert.equal(me.status, 200);
    assert.equal(me.json.offer.pass, 'active');
    assert.equal(me.json.offer.planId, 'cycle_pass_90d');
    assert.equal(me.json.offer.guide, 'full');
    assert.equal(me.json.entitlement, undefined);

    const res = await mark();
    assert.equal(res.status, 200);
    assert.equal(res.json.progress.dayIndex, 2);
    assert.equal(memoryStore.bootcampProgress.length, 1);
  });

  it('landing: lessons stay readable, marking is closed with GUIDE_LOCKED', async () => {
    setGuideEnd(fromNow(-1));
    const me = await api('/api/bootcamp/me');
    assert.equal(me.status, 200);
    assert.equal(me.json.offer.guide, 'landing');
    assert.ok(me.json.offer.landingDaysLeft <= GUIDE_LANDING_DAYS);
    assert.equal(me.json.program.days.length, GUIDE_PROGRAM.durationDays);
    assert.ok(me.json.program.days.every((d: any) => typeof d.body === 'string'), 'every lesson readable');

    const res = await mark();
    assert.equal(res.status, 403);
    assert.equal(res.json.code, 'GUIDE_LOCKED');
    assert.equal(memoryStore.bootcampProgress.length, 0);
  });

  it('paused: a paused pass keeps the full guide', async () => {
    setGuideEnd(fromNow(10));
    memoryStore.users.find((u) => u.id === U)!.passPausedAt = fromNow(-2);
    const me = await api('/api/bootcamp/me');
    assert.equal(me.json.offer.pass, 'paused');
    assert.equal(me.json.offer.guide, 'full');
    assert.equal((await mark()).status, 200);
  });

  it('preview: marking is closed', async () => {
    setGuideEnd(null);
    const res = await mark({ dayIndex: 1 });
    assert.equal(res.status, 403);
    assert.equal(res.json.code, 'GUIDE_LOCKED');
  });

  it('preview: /me carries titles only, and there is no public program route', async () => {
    setGuideEnd(null);
    const me = await api('/api/bootcamp/me');
    const withBody = me.json.program.days.filter((d: any) => d.body !== undefined || d.summary !== undefined);
    assert.deepEqual(withBody.map((d: any) => d.dayIndex), [1]);
    assert.ok(me.json.program.days.every((d: any) => d.title));
    assert.equal((await fetch(`${baseUrl}/api/bootcamp/program`)).status, 404);
    assert.equal((await api('/api/bootcamp/program')).status, 404);
  });

  it('a mark is a strict body: wrong types and unknown fields are 400, the app body is accepted', async () => {
    setGuideEnd(fromNow(10));
    for (const bad of [{ dayIndex: '2' }, { dayIndex: 0 }, { completed: 'yes' }, { note: 'x'.repeat(2001) }, { userId: 'other' }]) {
      const res = await mark(bad);
      assert.equal(res.status, 400, JSON.stringify(bad));
    }
    assert.equal(memoryStore.bootcampProgress.length, 0);
    const appBody = { completed: true, completedAt: new Date().toISOString(), note: null, revision: 1 };
    assert.equal((await mark(appBody)).status, 200);
  });

  it('a mark made before a data reset on another device is kept (reset keeps lesson marks)', async () => {
    setGuideEnd(fromNow(10));
    memoryStore.users.find((u) => u.id === U)!.datasetGeneration = 5;
    assert.equal((await mark()).status, 200);
  });

  it('rejects an unknown program and an out-of-range day', async () => {
    setGuideEnd(fromNow(10));
    const badProgram = await mark({ programId: 'bootcamp-21-v1' });
    assert.equal(badProgram.status, 400);
    assert.equal(badProgram.json.code, 'INVALID_PROGRAM');
    const badDay = await mark({ dayIndex: GUIDE_PROGRAM.durationDays + 1 });
    assert.equal(badDay.status, 400);
    assert.equal(badDay.json.code, 'INVALID_DAY');
    assert.equal(memoryStore.bootcampProgress.length, 0);
  });
});
