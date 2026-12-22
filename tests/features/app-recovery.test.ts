import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { decideChunkFailureAction, importWithRetry } from '../../src/shared/pwa/chunkRecovery.js';
import { CrashScreen } from '../../src/shared/components/feedback/ErrorBoundary.js';
import { ViewUnavailable } from '../../src/shared/components/feedback/lazyView.js';
import { SET_ASIDE_STATE_PREFIX, getScopedStorageKey, setAsideStoredState } from '../../src/sync/storageUtils.js';
import { wipeAccountScopedLocalData } from '../../src/sync/logoutWipe.js';

const read = (...p: string[]) => fs.readFileSync(path.join(process.cwd(), ...p), 'utf8');
const JARGON = /کش(?![\u0600-\u06FF])|کَش|حافظه|بازنشانی|سامانه|رندر|خطای|سرور|نسخه/;

function withStorage(initial: Record<string, string>, run: (data: Map<string, string>) => void) {
  const data = new Map(Object.entries(initial));
  const g = globalThis as unknown as { window?: unknown };
  const previous = g.window;
  g.window = {
    localStorage: {
      get length() { return data.size; },
      key: (i: number) => [...data.keys()][i] ?? null,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k)
    }
  };
  try {
    run(data);
  } finally {
    g.window = previous;
  }
}

// The behaviour in a real browser is covered by scripts/app-recovery-repro.mjs.
test('App recovery after a deploy or on a bad network (ADR-045)', async (t) => {
  await t.test('missing section file: reload once, only when the server answers and nothing is lost', () => {
    const base = { reachable: true, alreadyReloaded: false, safe: true };
    assert.equal(decideChunkFailureAction(base), 'reload');
    assert.equal(decideChunkFailureAction({ ...base, alreadyReloaded: true }), 'show-unavailable');
    assert.equal(decideChunkFailureAction({ ...base, safe: false }), 'show-unavailable');
    for (const alreadyReloaded of [true, false]) {
      assert.equal(decideChunkFailureAction({ reachable: false, alreadyReloaded, safe: true }), 'show-offline');
    }
  });

  await t.test('a load that fails once is tried again; twice is a failure', async () => {
    let calls = 0;
    assert.equal(await importWithRetry(async () => { if (++calls === 1) throw new Error('x'); return 'ok'; }, 0), 'ok');
    calls = 0;
    await assert.rejects(importWithRetry(async () => { calls++; throw new Error('x'); }, 0));
    assert.equal(calls, 2);
  });

  await t.test('no recovery text needs technical knowledge', () => {
    const noop = () => {};
    const markup = [
      ...(['offline', 'unavailable'] as const).map((reason) => renderToStaticMarkup(createElement(ViewUnavailable, { reason, busy: false, onRetry: noop }))),
      ...[true, false].flatMap((atHome) => [true, false].map((signedIn) =>
        renderToStaticMarkup(createElement(CrashScreen, { error: new Error('x'), atHome, signedIn, online: true }))))
    ];
    for (const html of markup) assert.doesNotMatch(html.replace(/<[^>]+>/g, ' '), JARGON);
    const boot = read('public', 'boot-shell.js');
    for (const text of boot.match(/'[^'\n]*[\u0600-\u06FF][^'\n]*'/g) ?? []) assert.doesNotMatch(text, JARGON);
    assert.doesNotMatch(read('index.html').replace(/<!--[\s\S]*?-->/g, ''), /کَش|کش /);
  });

  await t.test('crash screen: «رفتن به میدان» elsewhere, a fresh copy at home, never offered offline', () => {
    const html = (atHome: boolean, online = true) =>
      renderToStaticMarkup(createElement(CrashScreen, { error: new Error('x'), atHome, signedIn: true, online }));
    assert.ok(html(false).includes('رفتن به میدان'));
    assert.ok(html(true).includes('گرفتن دوباره از حساب'));
    assert.equal((html(true, false).match(/<button/g) ?? []).length, 1);
  });

  await t.test('setting the saved copy aside keeps it, the unsent queue and the drafts', () => {
    const key = getScopedStorageKey('u1');
    withStorage({ [key]: '{"a":1}', 'bushido_offline_queue_user_u1': '[1]', 'bushido_draft:u1:note': 'متن' }, (data) => {
      assert.equal(setAsideStoredState('u1'), true);
      assert.equal(data.has(key), false);
      assert.equal(data.get(SET_ASIDE_STATE_PREFIX + key), '{"a":1}');
      assert.equal(data.get('bushido_offline_queue_user_u1'), '[1]');
      assert.equal(data.get('bushido_draft:u1:note'), 'متن');
      wipeAccountScopedLocalData('u1');
      assert.equal(data.has(SET_ASIDE_STATE_PREFIX + key), false, 'an explicit logout still leaves nothing behind');
    });
  });

  await t.test('no recovery path can delete user data', () => {
    for (const file of ['src/shared/components/feedback/ErrorBoundary.tsx', 'src/shared/components/feedback/lazyView.tsx', 'src/shared/pwa/chunkRecovery.ts', 'public/boot-shell.js']) {
      assert.doesNotMatch(read(file), /localStorage\.(clear|removeItem)|sessionStorage\.clear|clearUserLocalState|clearSessionToken|deleteDatabase/, file);
    }
  });

  await t.test('every section goes through the recovering loader', () => {
    const bare: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name) && !p.endsWith('lazyView.tsx') && /\blazy\(/.test(fs.readFileSync(p, 'utf8'))) bare.push(p);
      }
    };
    walk('src');
    assert.deepEqual(bare, []);
  });

  await t.test('the worker saves the shell with all files of its build, or does not install', () => {
    const sw = read('public', 'sw.js');
    assert.ok(sw.includes("'__BUSHIDO_BUILD_ASSETS__'"));
    assert.ok(sw.includes('shell belongs to another build'));
    assert.ok(read('vite.config.ts').includes('__BUSHIDO_BUILD_ASSETS__'));
    // boot-shell must run before the bundle to see it fail.
    const html = read('index.html');
    assert.ok(html.indexOf('<script src="/boot-shell.js">') < html.indexOf('</head>'));
  });
});
