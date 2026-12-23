import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  decideUpdateAction,
  resolveTargetBuild,
  resolveUpdateMoment,
  IDLE_AFTER_MS,
  RETURN_WINDOW_MS,
  SECTION_AFTER_MS,
  type MomentInput,
  type UpdateDecisionInput
} from '../../src/shared/pwa/swUpdateManager.js';
import { getUpdateSafetySnapshot, hasActiveFormInput } from '../../src/shared/pwa/updateSafety.js';
import { markFormDirty, setExportInProgress, resetUpdateSafetyRuntimeForTests } from '../../src/shared/pwa/formDrafts.js';
import { hasTypedText, rememberField } from '../../src/shared/pwa/typedText.js';
import { isAnyOverlayOpen } from '../../src/shared/hooks/useBodyScrollLock.js';
import { resetRuntimeInFlightState } from '../../src/sync/offlineQueueUtils.js';

const read = (...p: string[]) => fs.readFileSync(path.join(process.cwd(), ...p), 'utf8');

function input(overrides: Partial<UpdateDecisionInput> = {}): UpdateDecisionInput {
  return {
    pageBuild: 'v1',
    waitingBuild: null,
    controllerBuild: 'v1',
    moment: 'active',
    safe: true,
    pendingMs: 0,
    alreadyReloadedForTarget: false,
    ...overrides
  };
}

function fakeDoc(active: Partial<HTMLElement> | null): Document {
  return { activeElement: active } as unknown as Document;
}

test('Bushido OS — PWA silent update at a safe moment (ADR-028)', async (t) => {
  await t.test('1. Page already runs the new build (fresh launch): activate the worker, never reload', () => {
    for (const moment of ['visible', 'hidden'] as const) {
      for (const safe of [true, false]) {
        assert.equal(
          decideUpdateAction(input({ pageBuild: 'v2', waitingBuild: 'v2', controllerBuild: 'v1', moment, safe })),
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
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', pendingMs: SECTION_AFTER_MS * 5 })), 'none');
  });

  await t.test('4. Stale page + app hidden + safe → switch and reload in the background', () => {
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', moment: 'hidden' })), 'activate-and-reload');
    // Another tab already switched the worker: only a reload is needed.
    assert.equal(decideUpdateAction(input({ controllerBuild: 'v2', moment: 'hidden' })), 'reload');
  });

  await t.test('5. Never reload while unsafe (typing, saving, open modal) — even when hidden', () => {
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', moment: 'hidden', safe: false })), 'none');
    for (const moment of ['return', 'idle', 'section'] as const) {
      assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', moment, safe: false, pendingMs: SECTION_AFTER_MS })), 'none');
    }
  });

  await t.test('6. Moments (ADR-050): return and idle apply at once, a section change only after long constant use', () => {
    for (const moment of ['return', 'idle'] as const) {
      assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', moment })), 'activate-and-reload');
    }
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', moment: 'section', pendingMs: SECTION_AFTER_MS - 1 })), 'none');
    assert.equal(decideUpdateAction(input({ waitingBuild: 'v2', moment: 'section', pendingMs: SECTION_AFTER_MS })), 'activate-and-reload');

    const now = 100 * 60 * 1000;
    const at = (o: Partial<MomentInput>) => resolveUpdateMoment({ visible: true, returnedAt: 0, lastInputAt: now, sectionChanged: false, now, ...o });
    assert.equal(at({}), 'active');
    assert.equal(at({ visible: false }), 'hidden');
    assert.equal(at({ returnedAt: now - 1000, lastInputAt: now - 60_000 }), 'return');
    assert.equal(at({ returnedAt: now - 1000, lastInputAt: now - 500 }), 'active', 'a touch starts the visit');
    assert.equal(at({ returnedAt: now - RETURN_WINDOW_MS, lastInputAt: now - 60_000 }), 'active');
    assert.equal(at({ lastInputAt: now - IDLE_AFTER_MS }), 'idle');
    assert.equal(at({ lastInputAt: now - IDLE_AFTER_MS + 1 }), 'active');
    assert.equal(at({ sectionChanged: true }), 'section');
  });

  await t.test('7. Loop guard: one reload per target build per session', () => {
    assert.equal(
      decideUpdateAction(input({ waitingBuild: 'v2', moment: 'hidden', alreadyReloadedForTarget: true })),
      'none'
    );
    assert.equal(
      decideUpdateAction(input({ waitingBuild: 'v2', moment: 'idle', alreadyReloadedForTarget: true })),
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

  await t.test('12. An update never asks the user anything', () => {
    assert.ok(!fs.existsSync(path.join(process.cwd(), 'src/shared/components/pwa/AppUpdateBanner.tsx')));
    assert.doesNotMatch(read('src', 'shared', 'pwa', 'swUpdateManager.ts'), /[\u0600-\u06FF]{3,}/);
  });

  await t.test('13. Typed text blocks every automatic reload, focused or not; a kept draft does not', () => {
    const field = (value: string, dataset = {}) => ({ tagName: 'TEXTAREA', type: 'textarea', value, dataset, isConnected: true });
    const typed = field('');
    rememberField(typed as unknown as EventTarget);
    assert.equal(hasTypedText(), false);
    typed.value = 'نیمه‌کاره';
    assert.ok(getUpdateSafetySnapshot(fakeDoc(null)).blockers.includes('typed-text'));
    rememberField(typed as unknown as EventTarget);
    assert.equal(hasTypedText(), true, 'coming back to the field does not make it saved');
    typed.value = '';
    assert.equal(hasTypedText(), false, 'saved and cleared');
    typed.value = 'دوباره';
    typed.isConnected = false;
    assert.equal(hasTypedText(), false, 'the form is gone');

    const prefilled = field('متن قبلی');
    rememberField(prefilled as unknown as EventTarget);
    prefilled.value = '';
    assert.equal(hasTypedText(), true, 'emptying a filled field is a change');
    prefilled.value = 'متن قبلی ';
    assert.equal(hasTypedText(), false, 'nothing really changed');
    prefilled.isConnected = false;

    const search = { ...field(''), tagName: 'INPUT', type: 'search' };
    rememberField(search as unknown as EventTarget);
    search.value = 'آذر';
    assert.equal(hasTypedText(), false, 'a search query is not work');

    const kept = field('', { draftKept: '' });
    rememberField(kept as unknown as EventTarget);
    kept.value = 'یادداشت';
    assert.equal(hasTypedText(), false);
    assert.match(read('src', 'main.tsx'), /installTypedTextTracking\(\)/);
  });

  await t.test('14. No way of saving the day note leaves its unsaved flag or its draft behind', () => {
    const hook = read('src', 'features', 'battlefield', 'useDayNote.ts');
    // One door: the write, the flag and the draft go together (a blur-save used to skip the last two).
    assert.equal(hook.match(/onUpdateLogRef\.current\(/g)?.length, 1);
    assert.doesNotMatch(hook, /[^.\w]onUpdateLog\(/);
    assert.match(hook, /const saveNote = [\s\S]*?onUpdateLogRef\.current\(updated\);\s+settleNote\(updated\.date\);/);
    // The weekly note's draft is durable and its card can leave the screen: no flag that outlives it.
    assert.doesNotMatch(read('src', 'features', 'reviews', 'WeeklyReviewCard.tsx'), /markFormDirty/);
  });
});
