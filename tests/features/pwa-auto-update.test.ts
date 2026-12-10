import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  hasPendingOfflineQueueItems,
  hasActiveFormInput,
  getUpdateSafetySnapshot,
  getOfflineQueueDiagnostics,
  isSafeToApplyAppUpdate,
  isOfflineQueueStorageKey
} from '../../src/shared/pwa/updateSafety.js';
import {
  applyWaitingUpdate,
  getSwUpdateState,
  refreshUpdateSafety,
  subscribeSwUpdate,
  __resetSwUpdateManagerForTests,
  __setPendingControllerReloadForTests,
  __setWaitingWorkerForTests,
  __setForceUpdateRequiredForTests,
  __interpretRemoteStampForTests,
  __trySafeAutoApplyForTests,
  __setLastInteractionAtForTests,
  __setUpdateReadySinceForTests,
  __getQueueSoftWaitMsForTests
} from '../../src/shared/pwa/swUpdateManager.js';
import {
  subscribeOfflineQueueSafetySignal,
  notifyOfflineQueuePersisted
} from '../../src/shared/pwa/updateSafetySignals.js';
import {
  resetRuntimeInFlightState,
  saveOfflineQueue,
  clearOfflineQueue
} from '../../src/sync/offlineQueueUtils.js';

function makeStorage(seed: Record<string, string> = {}): Storage {
  const storageMock: Record<string, string> = { ...seed };
  return {
    get length() {
      return Object.keys(storageMock).length;
    },
    key(i: number) {
      return Object.keys(storageMock)[i] ?? null;
    },
    getItem(key: string) {
      return storageMock[key] ?? null;
    },
    setItem(key: string, val: string) {
      storageMock[key] = String(val);
    },
    removeItem(key: string) {
      delete storageMock[key];
    },
    clear() {
      for (const k of Object.keys(storageMock)) delete storageMock[k];
    }
  } as Storage;
}

function installSessionAndWindowMocks() {
  const mem: Record<string, string> = {};
  const sessionStorage = {
    getItem: (k: string) => mem[k] ?? null,
    setItem: (k: string, v: string) => {
      mem[k] = String(v);
    },
    removeItem: (k: string) => {
      delete mem[k];
    }
  };
  let reloaded = false;
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: sessionStorage,
    configurable: true
  });
  Object.defineProperty(globalThis, 'window', {
    value: {
      location: {
        reload() {
          reloaded = true;
        }
      }
    },
    configurable: true
  });
  return {
    wasReloaded: () => reloaded,
    resetReload() {
      reloaded = false;
    }
  };
}

test('Bushido OS — PWA auto-update after deploy', async (t) => {
  await t.test('1. Service worker uses build-id placeholder and self-heal skipWaiting', () => {
    const swPath = path.join(process.cwd(), 'public', 'sw.js');
    const swContent = fs.readFileSync(swPath, 'utf8');

    assert.ok(
      swContent.includes('__BUSHIDO_BUILD_ID__'),
      'SW must embed __BUSHIDO_BUILD_ID__ placeholder for per-deploy byte changes'
    );
    assert.ok(
      swContent.includes("bushido-static-' + SW_VERSION") ||
        swContent.includes('bushido-static-" + SW_VERSION') ||
        swContent.includes("'bushido-static-' + SW_VERSION"),
      'Static cache name must be derived from SW_VERSION / build id'
    );
    assert.ok(
      swContent.includes("if (event.data.type === 'SKIP_WAITING')"),
      'SW must still honor explicit SKIP_WAITING from the page'
    );
    assert.ok(
      swContent.includes('}).then(() => self.skipWaiting())'),
      'Install handler must self-heal with skipWaiting so stuck PWAs activate the new build'
    );
    assert.ok(
      swContent.includes('self.clients.claim()'),
      'SW must call clients.claim on activate'
    );
    assert.ok(
      swContent.includes("url.pathname === '/sw.js'"),
      'SW must bypass cache for its own script'
    );
    assert.ok(
      swContent.includes("cache: 'no-store'") || swContent.includes('cache: "no-store"'),
      'Navigation / SW fetches should prefer no-store'
    );
  });

  await t.test('2. Client update manager checks focus, interval, safe apply, idle/navigation', () => {
    const managerPath = path.join(process.cwd(), 'src', 'shared', 'pwa', 'swUpdateManager.ts');
    const mainPath = path.join(process.cwd(), 'src', 'main.tsx');
    const signalsPath = path.join(process.cwd(), 'src', 'shared', 'pwa', 'updateSafetySignals.ts');
    const manager = fs.readFileSync(managerPath, 'utf8');
    const main = fs.readFileSync(mainPath, 'utf8');
    const signals = fs.readFileSync(signalsPath, 'utf8');

    assert.ok(manager.includes('registration.update()'), 'Must call registration.update()');
    assert.ok(manager.includes('visibilitychange'), 'Must check updates on visibility');
    assert.ok(manager.includes("addEventListener('focus'"), 'Must check updates on focus');
    assert.ok(manager.includes('pageshow') || manager.includes('popstate'), 'Must check on navigation signals');
    assert.ok(manager.includes('UPDATE_CHECK_INTERVAL_MS'), 'Must define interval checks');
    assert.ok(
      manager.includes("updateViaCache: 'none'") || manager.includes('updateViaCache: "none"'),
      'SW registration must disable updateViaCache'
    );
    assert.ok(manager.includes('isSafeToApplyAppUpdate'), 'Must gate apply on safety');
    assert.ok(manager.includes('refreshUpdateSafety'), 'Must re-emit when queue/form safety changes');
    assert.ok(manager.includes('bushido-build.json'), 'Must poll remote build stamp');
    assert.ok(manager.includes("addEventListener('storage'"), 'Must listen for cross-tab queue drains');
    assert.ok(manager.includes('subscribeOfflineQueueSafetySignal'), 'Must bridge same-tab queue drains');
    assert.ok(manager.includes('VISIBLE_IDLE_AUTO_APPLY_MS'), 'Must auto-apply after visible idle');
    assert.ok(manager.includes("trySafeAutoApply('navigation')"), 'Must auto-apply on SPA navigation when safe');
    assert.ok(manager.includes('MAX_RELOAD_ATTEMPTS_PER_BUILD'), 'Must cap reload loops per build');
    assert.ok(manager.includes('forceUpdate'), 'Must honor forceUpdate stamp');
    assert.ok(manager.includes('minClientBuild'), 'Must honor minClientBuild stamp');
    assert.ok(signals.includes('notifyOfflineQueuePersisted'), 'Safety signal module must export notify');
    assert.ok(main.includes('initServiceWorkerUpdates'), 'main.tsx must init update manager');
    assert.ok(main.includes('applyBuildStampToDocument'), 'main.tsx must stamp build id on document');
  });

  await t.test('3. Vercel headers: no-cache for shell/SW, long-cache for hashed assets', () => {
    const vercel = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8')
    ) as { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> };

    const bySource = Object.fromEntries(
      vercel.headers.map((h) => [h.source, h.headers.find((x) => x.key === 'Cache-Control')?.value])
    );

    assert.match(String(bySource['/sw.js']), /no-cache/);
    assert.match(String(bySource['/index.html']), /no-cache/);
    assert.match(String(bySource['/']), /no-cache/);
    assert.match(String(bySource['/manifest.json']), /no-cache/);
    assert.match(String(bySource['/assets/(.*)']), /max-age=31536000/);
    assert.ok(
      vercel.headers.some((h) => h.source.includes('?!api') && String(h.headers[0]?.value).includes('no-cache')),
      'SPA HTML routes without extensions must be no-cache'
    );
  });

  await t.test('4. Vite plugin stamps SW, build json, and force/min fields', () => {
    const viteConfig = fs.readFileSync(path.join(process.cwd(), 'vite.config.ts'), 'utf8');
    assert.ok(viteConfig.includes('bushido-sw-build'), 'Must register bushido-sw-build plugin');
    assert.ok(viteConfig.includes('__BUSHIDO_BUILD_ID__'), 'Must define build id constant');
    assert.ok(viteConfig.includes('writeBundle') || viteConfig.includes('closeBundle'), 'Must rewrite dist/sw.js');
    assert.ok(viteConfig.includes('bushido-build.json'), 'Must emit bushido-build.json stamp file');
    assert.ok(viteConfig.includes('BUSHIDO_FORCE_UPDATE'), 'Must support forceUpdate via env');
    assert.ok(viteConfig.includes('BUSHIDO_MIN_CLIENT_BUILD'), 'Must support minClientBuild via env');
  });

  await t.test('5. Update safety: durable queue is advisory; form/in-flight hard-block; lookalikes ignored', () => {
    resetRuntimeInFlightState();
    const storage = makeStorage();
    const blankDoc = { activeElement: null } as unknown as Document;

    assert.equal(hasPendingOfflineQueueItems(storage), false);
    assert.equal(isOfflineQueueStorageKey('bushido_offline_queue_user_alpha'), true);
    assert.equal(isOfflineQueueStorageKey('bushido_offline_queue_guest'), true);
    assert.equal(isOfflineQueueStorageKey('bushido_offline_queue'), true);
    assert.equal(isOfflineQueueStorageKey('bushido_offline_queue_v1'), false, 'bootcamp lookalike must not count');
    assert.equal(isOfflineQueueStorageKey('bushido_offline_queue_quarantine'), false);

    storage.setItem('bushido_offline_queue_user_alpha', JSON.stringify([{ id: 'q1' }]));
    assert.equal(hasPendingOfflineQueueItems(storage), true);
    assert.equal(
      isSafeToApplyAppUpdate(storage, blankDoc),
      true,
      'durable localStorage queue must not hard-block Apply'
    );
    const pendingSnap = getUpdateSafetySnapshot(storage, blankDoc);
    assert.equal(pendingSnap.pendingQueue, true);
    assert.equal(pendingSnap.safe, true);
    assert.match(pendingSnap.diagnosticLine, /queue:pending/);

    storage.setItem('bushido_offline_queue_user_alpha', JSON.stringify([]));
    assert.equal(hasPendingOfflineQueueItems(storage), false);

    storage.setItem('bushido_offline_queue_v1', JSON.stringify([{ type: 'bootcamp.progress.upsert' }]));
    assert.equal(hasPendingOfflineQueueItems(storage), false);
    assert.equal(isSafeToApplyAppUpdate(storage, blankDoc), true);

    storage.setItem('bushido_offline_queue_quarantine', JSON.stringify([{ id: 'dead' }]));
    assert.equal(hasPendingOfflineQueueItems(storage), false);

    const input = { tagName: 'INPUT', isContentEditable: false, closest: () => null };
    const doc = { activeElement: input } as unknown as Document;
    assert.equal(hasActiveFormInput(doc), true);

    const snap = getUpdateSafetySnapshot(storage, doc);
    assert.equal(snap.activeFormInput, true);
    assert.equal(snap.safe, false);
    assert.match(snap.diagnosticLine, /hard:form-input/);

    assert.equal(isSafeToApplyAppUpdate(storage, blankDoc), true);
  });

  await t.test('6. AppUpdateBanner ready affordance + profile build stamp', () => {
    const banner = fs.readFileSync(
      path.join(process.cwd(), 'src', 'shared', 'components', 'pwa', 'AppUpdateBanner.tsx'),
      'utf8'
    );
    const app = [
      fs.readFileSync(path.join(process.cwd(), 'src', 'App.tsx'), 'utf8'),
      fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'AppModalHost.tsx'), 'utf8')
    ].join('\n');
    const profile = fs.readFileSync(
      path.join(process.cwd(), 'src', 'features', 'profile', 'ProfileSettingsView.tsx'),
      'utf8'
    );

    assert.ok(banner.includes('نسخهٔ جدید آماده است'), 'Banner must use stoic Persian copy');
    assert.ok(banner.includes('اعمال نسخه'), 'Ready CTA must be prominent Persian apply label');
    assert.ok(banner.includes('به‌روزرسانی الزامی است'), 'Forced copy must be present');
    assert.ok(banner.includes('min-h-[44px]'), 'Primary update button must meet 44px touch target');
    assert.ok(banner.includes('border-amber') || banner.includes('bg-amber'), 'Ready state must use amber affordance');
    assert.ok(banner.includes('data-update-ready'), 'Ready state must be testable');
    assert.ok(banner.includes('app-update-diagnostic'), 'Banner must expose diagnostic line');
    assert.ok(
      banner.includes('صف آفلاین روی همین دستگاه'),
      'Banner must explain durable queue is advisory and Apply is allowed'
    );
    assert.ok(banner.includes('app-update-blocked-reason') || banner.includes('blockedCopy'),
      'Disabled state must surface why next to the button');
    assert.ok(!banner.includes('left-3') && !banner.includes('right-3'), 'Banner must use logical inset props');
    assert.ok(!banner.includes('✨') && !banner.includes('🎉'), 'No decorative emoji');
    assert.ok(app.includes('AppUpdateBanner'), 'App must mount AppUpdateBanner');
    assert.ok(profile.includes('APP_BUILD_ID'), 'Profile must show build stamp');
    assert.ok(profile.includes('bushido-build-stamp'), 'Build stamp test id present');
  });

  await t.test('7. Stuck / foreign durable queue must not disable Apply (Saman laptop repro)', async () => {
    __resetSwUpdateManagerForTests();
    resetRuntimeInFlightState();
    const win = installSessionAndWindowMocks();

    const storage = makeStorage({
      bushido_active_account_id: 'saman',
      bushido_offline_queue_user_saman: JSON.stringify([
        { id: 'stuck-1', ownerId: 'saman', retryCount: 9, nextRetryAt: Date.now() + 8.64e7 }
      ]),
      bushido_offline_queue_guest: JSON.stringify([{ id: 'guest-left', ownerId: 'guest' }])
    });
    const blankDoc = { activeElement: null, visibilityState: 'visible' } as unknown as Document;

    const originalLocalStorage = globalThis.localStorage;
    const originalDocument = globalThis.document;
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: blankDoc, configurable: true });

    try {
      const diag = getOfflineQueueDiagnostics(storage);
      assert.equal(diag.pendingQueue, true);
      assert.equal(diag.activeOwnerPending, true);
      assert.equal(diag.foreignPending, true);

      const fakeWorker = {
        postMessage() {
          /* noop */
        },
        state: 'installed'
      } as unknown as ServiceWorker;

      const states: ReturnType<typeof getSwUpdateState>[] = [];
      const unsubscribe = subscribeSwUpdate((state) => {
        states.push({ ...state });
      });

      __setWaitingWorkerForTests(fakeWorker);
      await Promise.resolve();
      await Promise.resolve();

      const ready = getSwUpdateState();
      assert.equal(ready.updateReady, true);
      assert.equal(ready.blockedReason, null, 'durable queue must never hard-block the button');
      assert.equal(ready.pendingQueue, true);
      assert.match(ready.diagnosticLine, /queue:pending/);
      assert.equal(await applyWaitingUpdate({ force: false }), true);
      assert.equal(win.wasReloaded(), false, 'waiting worker path posts skipWaiting; reload may defer');

      unsubscribe();
      assert.ok(states.some((s) => s.updateReady && s.blockedReason === null && s.pendingQueue));
    } finally {
      __resetSwUpdateManagerForTests();
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true
      });
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true
      });
    }
  });

  await t.test('8. Pending controller reload is hard-safe with empty form/in-flight', async () => {
    __resetSwUpdateManagerForTests();
    resetRuntimeInFlightState();
    const storage = makeStorage();
    const blankDoc = { activeElement: null } as unknown as Document;
    const originalLocalStorage = globalThis.localStorage;
    const originalDocument = globalThis.document;
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: blankDoc, configurable: true });

    try {
      __setPendingControllerReloadForTests(true);
      const state = getSwUpdateState();
      assert.equal(state.updateReady, true);
      assert.equal(state.blockedReason, null);
      assert.equal(state.pendingQueue, false);
      assert.equal(state.forced, false);
    } finally {
      __resetSwUpdateManagerForTests();
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true
      });
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true
      });
    }
  });

  await t.test('9. Laptop same-tab: pending queue keeps Apply enabled; drain clears advisory', async () => {
    __resetSwUpdateManagerForTests();
    resetRuntimeInFlightState();
    installSessionAndWindowMocks();

    const storage = makeStorage({
      bushido_offline_queue_user_alpha: JSON.stringify([{ id: 'laptop-1' }]),
      bushido_offline_queue_v1: JSON.stringify([{ type: 'bootcamp.progress.upsert' }])
    });
    const blankDoc = {
      activeElement: null,
      visibilityState: 'visible'
    } as unknown as Document;
    const originalLocalStorage = globalThis.localStorage;
    const originalDocument = globalThis.document;
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: blankDoc, configurable: true });

    try {
      const states: ReturnType<typeof getSwUpdateState>[] = [];
      const unsub = subscribeSwUpdate((s) => states.push({ ...s }));
      const unsubSignal = subscribeOfflineQueueSafetySignal(() => {
        refreshUpdateSafety();
      });

      __setPendingControllerReloadForTests(true);
      await Promise.resolve();
      await Promise.resolve();

      const before = getSwUpdateState();
      assert.equal(before.blockedReason, null, 'Apply stays enabled while queue is durable');
      assert.equal(before.pendingQueue, true);
      assert.equal(await applyWaitingUpdate({ force: false }), true);

      storage.setItem('bushido_offline_queue_user_alpha', JSON.stringify([]));
      notifyOfflineQueuePersisted();

      const after = states[states.length - 1];
      assert.equal(after?.pendingQueue, false, 'signal must clear advisory without waiting for poll');
      assert.equal(getSwUpdateState().blockedReason, null);

      unsub();
      unsubSignal();
    } finally {
      __resetSwUpdateManagerForTests();
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true
      });
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true
      });
    }
  });

  await t.test('10. saveOfflineQueue / clearOfflineQueue emit safety signal', () => {
    const storage = makeStorage();
    const originalLocalStorage = globalThis.localStorage;
    const originalWindow = globalThis.window;
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true
    });

    let hits = 0;
    const unsub = subscribeOfflineQueueSafetySignal(() => {
      hits += 1;
    });

    try {
      assert.equal(saveOfflineQueue('user_signal', []), true);
      assert.ok(hits >= 1, 'empty persist/remove must notify');
      const beforeClear = hits;
      clearOfflineQueue('user_signal');
      assert.ok(hits > beforeClear, 'clear must notify');
    } finally {
      unsub();
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true
      });
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true
      });
    }
  });

  await t.test('11. Safe auto-apply on idle/navigation; blocked by form input; soft-wait then proceed', async () => {
    __resetSwUpdateManagerForTests();
    resetRuntimeInFlightState();
    let win = installSessionAndWindowMocks();

    const storage = makeStorage();
    const doc = {
      activeElement: null,
      visibilityState: 'visible'
    } as unknown as Document;
    const originalLocalStorage = globalThis.localStorage;
    const originalDocument = globalThis.document;
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: doc, configurable: true });

    try {
      __setPendingControllerReloadForTests(true);
      __setLastInteractionAtForTests(Date.now() - 60_000);
      __trySafeAutoApplyForTests('idle');
      assert.equal(win.wasReloaded(), true, 'idle + hard-safe + empty queue must silent-apply');

      // Fresh session reload guards between silent-apply phases.
      win = installSessionAndWindowMocks();
      __resetSwUpdateManagerForTests();
      storage.setItem('bushido_offline_queue_guest', JSON.stringify([{ id: 'soft' }]));
      __setPendingControllerReloadForTests(true);
      __setUpdateReadySinceForTests(Date.now());
      __setLastInteractionAtForTests(Date.now() - 60_000);
      __trySafeAutoApplyForTests('idle');
      assert.equal(win.wasReloaded(), false, 'silent apply prefers drain during soft-wait');
      assert.equal(getSwUpdateState().blockedReason, null, 'manual Apply remains enabled during soft-wait');

      __setUpdateReadySinceForTests(Date.now() - __getQueueSoftWaitMsForTests() - 1);
      __trySafeAutoApplyForTests('idle');
      assert.equal(win.wasReloaded(), true, 'after soft-wait, silent apply proceeds with durable queue');

      win = installSessionAndWindowMocks();
      __resetSwUpdateManagerForTests();
      storage.removeItem('bushido_offline_queue_guest');
      __setPendingControllerReloadForTests(true);
      Object.defineProperty(globalThis, 'document', {
        value: {
          activeElement: { tagName: 'TEXTAREA', isContentEditable: false, closest: () => null },
          visibilityState: 'visible'
        },
        configurable: true
      });
      __trySafeAutoApplyForTests('navigation');
      assert.equal(win.wasReloaded(), false, 'must never reload while form focused');
      assert.equal(getSwUpdateState().blockedReason, 'form-input');
    } finally {
      __resetSwUpdateManagerForTests();
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true
      });
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true
      });
    }
  });

  await t.test('12. forceUpdate / minClientBuild stamp marks forced upgrade', () => {
    __resetSwUpdateManagerForTests();
    resetRuntimeInFlightState();
    const storage = makeStorage();
    const blankDoc = { activeElement: null } as unknown as Document;
    const originalLocalStorage = globalThis.localStorage;
    const originalDocument = globalThis.document;
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: blankDoc, configurable: true });

    try {
      __interpretRemoteStampForTests({
        buildId: 'remote-build-xyz',
        forceUpdate: true
      });
      let state = getSwUpdateState();
      assert.equal(state.updateReady, true);
      assert.equal(state.forced, true);

      __resetSwUpdateManagerForTests();
      __interpretRemoteStampForTests({
        buildId: 'remote-build-xyz',
        minClientBuild: 'remote-build-xyz'
      });
      state = getSwUpdateState();
      assert.equal(state.updateReady, true);
      assert.equal(state.forced, true, 'minClientBuild differing from APP_BUILD_ID forces upgrade');

      __resetSwUpdateManagerForTests();
      __setForceUpdateRequiredForTests(false);
      __interpretRemoteStampForTests({ buildId: 'dev-local' });
      state = getSwUpdateState();
      assert.equal(state.updateReady, false, 'same buildId must not mark pending');
    } finally {
      __resetSwUpdateManagerForTests();
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true
      });
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true
      });
    }
  });

  await t.test('13. Docs describe persist-safe queue model + force stamp', () => {
    const deploy = fs.readFileSync(path.join(process.cwd(), 'docs', 'deployment-pwa.md'), 'utf8');
    assert.ok(deploy.includes('refreshUpdateSafety') || deploy.includes('صف آفلاین'), 'Deploy doc mentions queue');
    assert.ok(
      deploy.includes('localStorage') || deploy.includes('دوام') || deploy.includes('نرم'),
      'Deploy doc must explain durable queue is not a forever hard-block'
    );
    assert.ok(
      deploy.includes('forceUpdate') || deploy.includes('minClientBuild') || deploy.includes('BUSHIDO_FORCE'),
      'Deploy doc must document force/min stamp'
    );
    const adr = fs.readFileSync(
      path.join(process.cwd(), 'docs', 'decisions', '016-pwa-update-persist-safe-queue.md'),
      'utf8'
    );
    assert.ok(adr.includes('localStorage'), 'ADR-016 must lock persist-safe queue decision');
  });
});
