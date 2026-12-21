import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  decideUpdateAction,
  resolveTargetBuild,
  NOTICE_AFTER_MS,
  type UpdateDecisionInput
} from '../../src/shared/pwa/swUpdateManager.js';
import { getUpdateSafetySnapshot, hasActiveFormInput } from '../../src/shared/pwa/updateSafety.js';
import { markFormDirty, setExportInProgress, resetUpdateSafetyRuntimeForTests } from '../../src/shared/pwa/formDrafts.js';
import { isAnyOverlayOpen } from '../../src/shared/hooks/useBodyScrollLock.js';
import { resetRuntimeInFlightState } from '../../src/sync/offlineQueueUtils.js';

const read = (...p: string[]) => fs.readFileSync(path.join(process.cwd(), ...p), 'utf8');

function input(overrides: Partial<UpdateDecisionInput> = {}): UpdateDecisionInput {
  return {
    pageBuild: 'v1',
    waitingBuild: null,
    controllerBuild: 'v1',
    visibility: 'visible',
    safe: true,
    pendingMs: 0,
    alreadyReloadedForTarget: false,
    noticeDismissedForTarget: false,
    ...overrides
  };
}

function fakeDoc(active: Partial<HTMLElement> | null): Document {
  return { activeElement: active } as unknown as Document;
}

test('Bushido OS — PWA silent update at a safe moment (ADR-028)', async (t) => {
  await t.test('1. Page already runs the new build (fresh launch): activate the worker, never reload', () => {
    for (const visibility of ['visible', 'hidden'] as const) {
      for (const safe of [true, false]) {
        assert.equal(
          decideUpdateAction(input({ pageBuild: 'v2', waitingBuild: 'v2', controllerBuild: 'v1', visibility, safe })),
          'activate-silently'
        );
      }
    }
  });

  await t.test('2. Current page, nothing newer → none; first install (no controller) → none', () => {
    assert.equal(decideUpdateAction(input()), 'none');
    assert.equal(decideUpdateAction(input({ controllerBuild: null })), 'none');
    assert.equal(resolveTargetBuild(input()), null);
  });

  await t.test('3. Stale page while visible: no reload under the user, no notice before the long wait', () => {
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2' })), 'none');
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', pendingMs: NOTICE_AFTER_MS - 1 })), 'none');
  });

  await t.test('4. Stale page + app hidden + safe → switch and reload in the background', () => {
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', visibility: 'hidden' })), 'activate-and-reload');
    // Another tab already switched the worker: only a reload is needed.
    assert.equal(decideUpdateAction(input({ controllerBuild: 'v2', visibility: 'hidden' })), 'reload');
  });

  await t.test('5. Never reload while unsafe (typing, saving, open modal) — even when hidden', () => {
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', visibility: 'hidden', safe: false })), 'none');
    assert.equal(
      decideUpdateAction(input({ waitingBuild: 'v2', safe: false, pendingMs: NOTICE_AFTER_MS * 2 })),
      'none',
      'notice hides while the user is in a form; no disabled button'
    );
  });

  await t.test('6. Fallback notice only after a long visible session, and «بعداً» hides it for that build', () => {
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', pendingMs: NOTICE_AFTER_MS })), 'notice');
    assert.equal(
      decideUpdateAction(input({ waitingBuild: 'v2', pendingMs: NOTICE_AFTER_MS, noticeDismissedForTarget: true })),
      'none'
    );
    // Dismissed notice never blocks the silent background path.
    assert.equal(
      decideUpdateAction(input({ waitingBuild: 'v2', visibility: 'hidden', noticeDismissedForTarget: true })),
      'activate-and-reload'
    );
  });

  await t.test('7. Loop guard: one reload per target build per session', () => {
    assert.equal(
      decideUpdateAction(input({ waitingBuild: 'v2', visibility: 'hidden', alreadyReloadedForTarget: true })),
      'none'
    );
    assert.equal(
      decideUpdateAction(input({ waitingBuild: 'v2', pendingMs: NOTICE_AFTER_MS, alreadyReloadedForTarget: true })),
      'none'
    );
  });

  await t.test('8. Safety gate: focus, in-flight, open overlay block; durable queue does not', () => {
    resetRuntimeInFlightState();
    assert.equal(isAnyOverlayOpen(), false);
    assert.deepEqual(getUpdateSafetySnapshot(fakeDoc(null)), { safe: true, blockers: [] });
    assert.equal(hasActiveFormInput(fakeDoc({ tagName: 'TEXTAREA' } as Partial<HTMLElement>)), true);
    assert.deepEqual(getUpdateSafetySnapshot(fakeDoc({ tagName: 'INPUT' } as Partial<HTMLElement>)).blockers, ['form-input']);

    const safetySrc = read('src', 'shared', 'pwa', 'updateSafety.ts');
    assert.ok(!/localStorage|offline_queue/.test(safetySrc.replace(/\/\*[\s\S]*?\*\//g, '')), 'queue survives reload, never a gate');
    resetUpdateSafetyRuntimeForTests();
    markFormDirty('page-form', true);
    assert.equal(getUpdateSafetySnapshot(fakeDoc(null)).blockers.includes('dirty-form'), true);
    resetUpdateSafetyRuntimeForTests();
    setExportInProgress(true);
    assert.equal(getUpdateSafetySnapshot(fakeDoc(null)).blockers.includes('export'), true);
    resetUpdateSafetyRuntimeForTests();
    const sw = read('public', 'sw.js');
    assert.ok(sw.includes("url.pathname.startsWith('/api/')"));
    assert.ok(sw.includes('Purging outdated cache'));
  });

  await t.test('9. Service worker waits after install and honours SKIP_WAITING / CHECK_VERSION', () => {
    const sw = read('public', 'sw.js');
    assert.ok(sw.includes('__BUSHIDO_BUILD_ID__'));
    assert.ok(!sw.includes('}).then(() => self.skipWaiting())'), 'install must not self-activate');
    assert.ok(sw.includes("event.data.type === 'SKIP_WAITING'"));
    assert.ok(sw.includes("event.data.type === 'CHECK_VERSION'"));
    assert.ok(sw.includes('self.clients.claim()'));
    assert.ok(sw.includes("fetch(request, { cache: 'no-store' })"), 'navigation is network-first');
  });

  await t.test('10. Manager wiring: no-cache SW fetch, checks on launch/resume/interval, hidden = apply moment', () => {
    const m = read('src', 'shared', 'pwa', 'swUpdateManager.ts');
    assert.ok(m.includes("updateViaCache: 'none'"));
    assert.ok(m.includes("addEventListener('visibilitychange'"));
    assert.ok(m.includes("addEventListener('controllerchange'"));
    assert.ok(m.includes('UPDATE_CHECK_INTERVAL_MS'));
    assert.ok(!m.includes('bushido-build.json'), 'one source of truth: the service worker version');
    assert.ok(!m.includes('pushState'), 'no history monkey-patching');
    assert.ok(read('src', 'main.tsx').includes('initServiceWorkerUpdates()'));
  });

  await t.test('11. Hosting headers: shell and SW no-cache, hashed assets immutable', () => {
    const vercel = JSON.parse(read('vercel.json')) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const by = Object.fromEntries(
      vercel.headers.map((h) => [h.source, h.headers.find((x) => x.key === 'Cache-Control')?.value])
    );
    assert.match(String(by['/sw.js']), /no-cache/);
    assert.match(String(by['/index.html']), /no-cache/);
    assert.match(String(by['/']), /no-cache/);
    assert.match(String(by['/assets/(.*)']), /max-age=31536000/);
    const server = read('server.ts');
    assert.ok(server.includes("filePath.endsWith('sw.js') || filePath.endsWith('index.html')"));
  });

  await t.test('12. Notice is a neutral fallback with «بارگذاری دوباره» and «بعداً», never a disabled button', () => {
    const b = read('src', 'shared', 'components', 'pwa', 'AppUpdateBanner.tsx');
    assert.ok(b.includes('بارگذاری دوباره'));
    assert.ok(b.includes('بعداً'));
    assert.ok(!b.includes('disabled='), 'no dead button');
    assert.ok(!/(text|bg|border)-amber/.test(b), 'amber is reserved for mastery / VIP');
    assert.ok(read('src', 'app', 'AppModalHost.tsx').includes('<AppUpdateBanner />'));
  });
});
