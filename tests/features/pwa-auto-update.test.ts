import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  hasPendingOfflineQueueItems,
  hasActiveFormInput,
  getUpdateSafetySnapshot,
  isSafeToApplyAppUpdate
} from '../../src/shared/pwa/updateSafety.js';
import { resetRuntimeInFlightState } from '../../src/utils/offlineQueueUtils.js';

test('Bushido OS — PWA auto-update after deploy', async (t) => {
  await t.test('1. Service worker uses build-id placeholder and deferred skipWaiting', () => {
    const swPath = path.join(process.cwd(), 'public', 'sw.js');
    const swContent = fs.readFileSync(swPath, 'utf8');

    assert.ok(
      swContent.includes("__BUSHIDO_BUILD_ID__"),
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
      'SW must only skipWaiting on explicit client message'
    );
    assert.equal(
      /self\.skipWaiting\(\)/g.test(swContent) &&
        !swContent.includes('}).then(() => self.skipWaiting())'),
      true,
      'Install handler must NOT auto-call skipWaiting'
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

  await t.test('2. Client update manager checks focus, interval, and safe apply', () => {
    const managerPath = path.join(process.cwd(), 'src', 'shared', 'pwa', 'swUpdateManager.ts');
    const mainPath = path.join(process.cwd(), 'src', 'main.tsx');
    const manager = fs.readFileSync(managerPath, 'utf8');
    const main = fs.readFileSync(mainPath, 'utf8');

    assert.ok(manager.includes('registration.update()'), 'Must call registration.update()');
    assert.ok(manager.includes("visibilitychange"), 'Must check updates on visibility');
    assert.ok(manager.includes("addEventListener('focus'"), 'Must check updates on focus');
    assert.ok(manager.includes('pageshow') || manager.includes('popstate'), 'Must check on navigation signals');
    assert.ok(manager.includes('UPDATE_CHECK_INTERVAL_MS'), 'Must define interval checks');
    assert.ok(manager.includes('updateViaCache: \'none\'') || manager.includes('updateViaCache: "none"'),
      'SW registration must disable updateViaCache');
    assert.ok(manager.includes('isSafeToApplyAppUpdate'), 'Must gate apply on safety');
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

  await t.test('4. Vite plugin stamps SW and defines __BUSHIDO_BUILD_ID__', () => {
    const viteConfig = fs.readFileSync(path.join(process.cwd(), 'vite.config.ts'), 'utf8');
    assert.ok(viteConfig.includes('bushido-sw-build'), 'Must register bushido-sw-build plugin');
    assert.ok(viteConfig.includes('__BUSHIDO_BUILD_ID__'), 'Must define build id constant');
    assert.ok(viteConfig.includes('writeBundle') || viteConfig.includes('closeBundle'), 'Must rewrite dist/sw.js');
    assert.ok(viteConfig.includes('bushido-build.json'), 'Must emit bushido-build.json stamp file');
  });

  await t.test('5. Update safety blocks pending queue and active form input', () => {
    resetRuntimeInFlightState();
    const storageMock: Record<string, string> = {};
    const storage = {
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

    assert.equal(hasPendingOfflineQueueItems(storage), false);

    storage.setItem('bushido_offline_queue_user_alpha', JSON.stringify([{ id: 'q1' }]));
    assert.equal(hasPendingOfflineQueueItems(storage), true);
    assert.equal(isSafeToApplyAppUpdate(storage, null), false);

    storage.setItem('bushido_offline_queue_user_alpha', JSON.stringify([]));
    assert.equal(hasPendingOfflineQueueItems(storage), false);

    // Quarantine must not block updates
    storage.setItem('bushido_offline_queue_quarantine', JSON.stringify([{ id: 'dead' }]));
    assert.equal(hasPendingOfflineQueueItems(storage), false);

    const input = { tagName: 'INPUT', isContentEditable: false, closest: () => null };
    const doc = { activeElement: input } as unknown as Document;
    assert.equal(hasActiveFormInput(doc), true);

    const snap = getUpdateSafetySnapshot(storage, doc);
    assert.equal(snap.activeFormInput, true);
    assert.equal(snap.safe, false);

    const blankDoc = { activeElement: null } as unknown as Document;
    assert.equal(isSafeToApplyAppUpdate(storage, blankDoc), true);
  });

  await t.test('6. AppUpdateBanner + profile build stamp are wired', () => {
    const banner = fs.readFileSync(
      path.join(process.cwd(), 'src', 'shared', 'components', 'pwa', 'AppUpdateBanner.tsx'),
      'utf8'
    );
    const app = [
      fs.readFileSync(path.join(process.cwd(), 'src', 'App.tsx'), 'utf8'),
      fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'AppModalHost.tsx'), 'utf8'),
    ].join('\n');
    const profile = fs.readFileSync(
      path.join(process.cwd(), 'src', 'features', 'profile', 'ProfileSettingsView.tsx'),
      'utf8'
    );

    assert.ok(banner.includes('نسخهٔ جدید آماده است'), 'Banner must use stoic Persian copy');
    assert.ok(banner.includes('به‌روزرسانی'), 'Primary action must say به‌روزرسانی');
    assert.ok(!banner.includes('✨') && !banner.includes('🎉'), 'No decorative emoji');
    assert.ok(app.includes('AppUpdateBanner'), 'App must mount AppUpdateBanner');
    assert.ok(profile.includes('APP_BUILD_ID'), 'Profile must show build stamp');
    assert.ok(profile.includes('bushido-build-stamp'), 'Build stamp test id present');
  });
});
