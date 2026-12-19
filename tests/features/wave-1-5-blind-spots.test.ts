/**
 * Wave 1.5 — logout wipe on a shared device, leftover memoryStore holes,
 * unused autopsy route, and shelved discipline math.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  writeStateDirect,
  getScopedStorageKey,
  getScopedOfflineQueueKey,
  cancelPendingStorageSave,
} from '../../src/sync/storageUtils.js';
import { wipeAccountScopedLocalData } from '../../src/sync/logoutWipe.js';
import { getScopedQuarantineKey } from '../../src/sync/offlineQueue/queueState.js';
import { createInitialSystemState } from '../../src/data/initialData.js';
import { setPrismaState } from '../../server/db/index.js';
import { listBootcampProgress, upsertBootcampProgress } from '../../server/bootcamp/store.js';
import { loadDisciplineKpiSnapshot } from '../../server/db/index.js';
import { buildAuthCookieHeader, buildClearAuthCookieHeader } from '../../server/utils/authCookie.js';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('Wave 1.5 blind spots', () => {
  const storageMock: Record<string, string> = {};
  const originalNodeEnv = process.env.NODE_ENV;
  const originalAppEnv = process.env.APP_ENV;

  beforeEach(() => {
    for (const k in storageMock) delete storageMock[k];
    cancelPendingStorageSave();
    (globalThis as any).window = {
      localStorage: {
        getItem: (key: string) => storageMock[key] ?? null,
        setItem: (key: string, val: string) => {
          storageMock[key] = String(val);
        },
        removeItem: (key: string) => {
          delete storageMock[key];
        },
        key: (index: number) => Object.keys(storageMock)[index] ?? null,
        get length() {
          return Object.keys(storageMock).length;
        },
      },
    };
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = originalAppEnv;
    setPrismaState(null, false);
  });

  it('session cookie stays HttpOnly, SameSite=Strict, and Secure in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    const setCookie = buildAuthCookieHeader('tok');
    const clearCookie = buildClearAuthCookieHeader();
    for (const header of [setCookie, clearCookie]) {
      assert.match(header, /HttpOnly/);
      assert.match(header, /SameSite=Strict/);
      assert.match(header, /Secure/);
    }
  });

  it('explicit logout wipes the signed-in account partition and private caches', () => {
    const ownerId = 'user-wave-15';
    const state = createInitialSystemState({
      id: ownerId,
      name: 'آلفا',
      email: '',
      phoneNumber: '',
      tier: 'free',
      isVip: false,
      isAdmin: false,
      activeCycleLimit: 1,
    });
    writeStateDirect(state, ownerId);
    storageMock[getScopedOfflineQueueKey(ownerId)] = '[]';
    storageMock[getScopedQuarantineKey(ownerId)] = '[]';
    storageMock[getScopedStorageKey(null)] = '{"guest":true}';
    storageMock['bushido_bootcamp_progress_cache_v1'] = '[]';
    storageMock['bushido_bootcamp_entitlement_cache_v1'] = '{}';
    storageMock['bushido_weekly_snooze_cycle-1'] = 'later';
    storageMock['bushido_next_move_2026-12-20'] = '1';

    wipeAccountScopedLocalData(ownerId);

    assert.equal(storageMock[getScopedStorageKey(ownerId)], undefined);
    assert.equal(storageMock[getScopedOfflineQueueKey(ownerId)], undefined);
    assert.equal(storageMock[getScopedQuarantineKey(ownerId)], undefined);
    assert.equal(storageMock['bushido_bootcamp_progress_cache_v1'], undefined);
    assert.equal(storageMock['bushido_bootcamp_entitlement_cache_v1'], undefined);
    assert.equal(storageMock['bushido_weekly_snooze_cycle-1'], undefined);
    assert.equal(storageMock['bushido_next_move_2026-12-20'], undefined);
    assert.equal(storageMock[getScopedStorageKey(null)], '{"guest":true}');
  });

  it('App logout calls the shared-device wipe after leaving the account', () => {
    const src = read('src/App.tsx');
    assert.match(src, /wipeAccountScopedLocalData\(outgoingOwnerId\)/);
    assert.match(src, /handleLogout/);
  });

  it('bootcamp progress fails closed in production when Prisma is down', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    setPrismaState(null, false);
    await assert.rejects(
      () => listBootcampProgress('u1', 'guide'),
      (err: any) => err?.code === 'SERVICE_UNAVAILABLE' && err?.statusCode === 503
    );
    await assert.rejects(
      () =>
        upsertBootcampProgress({
          userId: 'u1',
          programId: 'guide',
          dayIndex: 1,
          completed: true,
        }),
      (err: any) => err?.code === 'SERVICE_UNAVAILABLE' && err?.statusCode === 503
    );
  });

  it('KPI snapshot fails closed in production when Prisma is down', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    setPrismaState(null, false);
    await assert.rejects(
      () => loadDisciplineKpiSnapshot('7d'),
      (err: any) => err?.code === 'SERVICE_UNAVAILABLE' && err?.statusCode === 503
    );
  });

  it('unused autopsy route and shelved discipline math are gone', () => {
    assert.equal(fs.existsSync(path.join(process.cwd(), 'server/routes/ai.routes.ts')), false);
    assert.doesNotMatch(read('shared/engine/bushidoCalculations.ts'), /disciplineScore|disciplineLevel|phantom_denominator/);
    assert.doesNotMatch(read('shared/types.ts'), /disciplineScore|disciplineLevel|DisciplineLevel/);
    assert.match(read('src/features/autopsy/AutopsyModal.tsx'), /getDeterministicAutopsy/);
  });
});
