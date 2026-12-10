import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveDocumentTitle } from '../../src/shared/pwa/documentTitle.ts';

const root = process.cwd();

describe('PWA desktop shell (BA-24 PR4)', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(root, 'public/manifest.json'), 'utf8')
  );
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const layoutCss = fs.readFileSync(
    path.join(root, 'src/shared/components/layout/layoutPrimitives.css'),
    'utf8'
  );
  const navbar = fs.readFileSync(
    path.join(root, 'src/shared/components/layout/Navbar.tsx'),
    'utf8'
  );
  const appShell = [
    fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8'),
    fs.readFileSync(path.join(root, 'src/app/useAppShellRouting.ts'), 'utf8'),
  ].join('\n');

  it('manifest allows any orientation and keeps a stable id for install updates', () => {
    assert.equal(manifest.orientation, 'any');
    assert.equal(manifest.id, '/');
    assert.ok(Array.isArray(manifest.display_override));
    assert.ok(manifest.display_override.includes('window-controls-overlay'));
    assert.equal(manifest.display, 'standalone');
  });

  it('viewport meta no longer locks zoom (a11y 200%)', () => {
    const viewport = indexHtml.match(/<meta\s+name="viewport"[^>]*>/i)?.[0] ?? '';
    assert.match(viewport, /width=device-width/);
    assert.doesNotMatch(viewport, /maximum-scale\s*=/i);
    assert.doesNotMatch(viewport, /user-scalable\s*=\s*no/i);
  });

  it('Top Hub supports window-controls-overlay titlebar env geometry', () => {
    assert.match(layoutCss, /display-mode:\s*window-controls-overlay/);
    assert.match(layoutCss, /env\(titlebar-area-x/);
    assert.match(layoutCss, /env\(titlebar-area-y/);
    assert.match(layoutCss, /env\(titlebar-area-width/);
    assert.match(layoutCss, /env\(titlebar-area-height/);
    assert.match(layoutCss, /#top-hub-bar/);
    assert.match(navbar, /top-hub-titlebar-content/);
    assert.match(navbar, /id="top-hub-bar"/);
  });

  it('document title follows the active destination', () => {
    assert.equal(resolveDocumentTitle('battlefield'), 'نبرد · بوشیدو');
    assert.equal(resolveDocumentTitle('dashboard'), 'داشبورد · بوشیدو');
    assert.equal(resolveDocumentTitle('archives'), 'بایگانی · بوشیدو');
    assert.equal(resolveDocumentTitle('profile'), 'پروفایل · بوشیدو');
    assert.equal(resolveDocumentTitle('admin'), 'ادمین · بوشیدو');
    assert.match(appShell, /useDocumentTitle\(activeTab\)/);
  });

  it('keeps any + maskable icon purposes for install UI', () => {
    const purposes = (manifest.icons as Array<{ purpose?: string }>).map((i) => i.purpose);
    assert.ok(purposes.includes('any'));
    assert.ok(purposes.includes('maskable'));
  });
});
