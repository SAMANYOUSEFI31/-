/** Client corrections of mode-one: file downloads, story card, payment dialog, messages, brand words. */
import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { downloadBlob, DOWNLOAD_URL_TTL_MS } from '../../src/shared/utils/downloadBlob.js';
import { buildExportPayload } from '../../src/sync/dataExport.js';
import { roundedRect } from '../../src/features/story/renderSeasonStory.js';

const read = (rel: string) => fs.readFileSync(rel, 'utf8');
const code = (rel: string) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(tsx?|json|html|js)$/.test(e.name) ? [p] : [];
  });

describe('file downloads', () => {
  it('keeps the object URL alive after the click and releases it later', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    const originalDocument = (globalThis as any).document;
    const events: string[] = [];
    const create = mock.method(URL, 'createObjectURL', () => 'blob:x');
    const revoke = mock.method(URL, 'revokeObjectURL', () => { events.push('revoke'); });
    (globalThis as any).document = {
      body: { appendChild: () => events.push('append') },
      createElement: () => ({ click: () => events.push('click'), remove: () => events.push('remove') }),
    };
    try {
      downloadBlob(new Blob(['x']), 'a.json');
      assert.deepEqual(events, ['append', 'click', 'remove']);
      mock.timers.tick(DOWNLOAD_URL_TTL_MS - 1);
      assert.equal(revoke.mock.callCount(), 0);
      mock.timers.tick(1);
      assert.equal(revoke.mock.callCount(), 1);
    } finally {
      (globalThis as any).document = originalDocument;
      create.mock.restore();
      revoke.mock.restore();
      mock.timers.reset();
    }
  });

  it('downloadBlob is the only place that saves a file', () => {
    const others = walk('src').filter((f) => !f.endsWith('downloadBlob.ts') && /\.download\s*=|setAttribute\('download'/.test(code(f)));
    assert.deepEqual(others, []);
  });

  it('the JSON backup holds the lessons marked read', () => {
    const lesson = { programId: 'p', dayIndex: 3, completed: true, note: 'n' };
    assert.deepEqual(buildExportPayload({ cycles: [], logs: [], bootcampProgress: [lesson] }).bootcampProgress, [lesson]);
    assert.match(read('src/features/profile/components/ProfileAccountSection.tsx'), /bootcampProgress: readCachedProgressList\(\)/);
  });
});

describe('season story card', () => {
  it('draws on a browser whose canvas has no roundRect', () => {
    const calls: string[] = [];
    const ctx = new Proxy({}, {
      get: (_t, name: string) => (name === 'roundRect' ? undefined : () => calls.push(name)),
    }) as CanvasRenderingContext2D;
    roundedRect(ctx, 0, 0, 40, 40, 8);
    assert.deepEqual(calls, ['beginPath', 'moveTo', 'arcTo', 'arcTo', 'arcTo', 'arcTo', 'closePath']);
    assert.equal(code('src/features/story/renderSeasonStory.ts').match(/\.roundRect\(/g)?.length, 1);
  });
});

describe('payment dialog', () => {
  const src = code('src/features/payment/PaymentModal.tsx');
  it('opens with nothing chosen (offer.md §2)', () => {
    assert.match(src, /useState<SubscriptionPlan \| null>\(null\)/);
    assert.match(src, /disabled=\{!selectedPlan/);
  });
  it('sends only what the server needs', () => {
    assert.doesNotMatch(src, /userEmail/);
  });
  it('says the 30-day pass is any 30 days, not a season remainder', () => {
    assert.doesNotMatch(src, /تکمیل فصل/);
  });
  it('shows a step error outside the scrolling body', () => {
    assert.match(src, /ds-dialog-error/);
    assert.match(read('src/design-system/patterns.css'), /\.ds-dialog-error \{/);
  });
});

describe('messages above the bottom navigation', () => {
  const css = read('src/design-system/patterns.css');
  it('toast and undo stand on the dock clearance, never on a fixed offset', () => {
    assert.match(css, /\.ds-toast-region \{ inset-block-end: var\(--dock-clearance\); \}/);
    assert.match(css, /\.ds-undo-region \{ inset-block-end: calc\(var\(--dock-clearance\)/);
    assert.match(read('src/shared/components/feedback/Toast.tsx'), /ds-toast-region/);
    assert.match(read('src/features/goals/UndoNotice.tsx'), /ds-undo-region/);
  });
});

describe('leftovers of the first versions', () => {
  it('no «سامورایی» or «تسلط ۹۰ روزه» in the app, its shell or the server', () => {
    const files = ['index.html', 'public/manifest.json', ...walk('src'), ...walk('server'), ...walk('shared')];
    assert.deepEqual(files.filter((f) => /سامورا|تسلط ۹۰/.test(code(f))), []);
  });
  it('the service worker has no rule for hosts the app never calls', () => {
    assert.doesNotMatch(read('public/sw.js'), /googleapis|gstatic/);
  });
  it('data-model.md states the real number of migrations', () => {
    const count = fs.readdirSync('prisma/migrations', { withFileTypes: true }).filter((e) => e.isDirectory()).length;
    assert.match(read('docs/current/data-model.md'), new RegExp(`زنجیرهٔ ${count.toLocaleString('fa-IR')} مایگریشن`));
  });
});
