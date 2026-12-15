/**
 * ADR-032 — responsive system guards (rail group, type scale, token namespaces, touch targets).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('ADR-032 responsive system', () => {
  it("design tokens never shadow Tailwind's --container-* (max-w-* and @container sizes)", () => {
    for (const f of ['design-system/tokens.css', 'src/styles/tokens.css', 'src/index.css']) {
      assert.doesNotMatch(read(f), /(^|[\s;{])--container-[a-z0-9]+\s*:/m, `${f} redefines --container-*`);
    }
  });

  it('UI type is fixed rem with a 12px floor (ADR-033: text-xs); only display sizes are fluid', () => {
    const css = read('src/index.css');
    assert.doesNotMatch(css, /--text-2xs/);
    const tsx = execSync("git grep -nE '(^|[^a-zA-Z0-9-])text-(2xs|micro)([^a-zA-Z0-9-]|$)' -- 'src/*.tsx' || true").toString().trim();
    assert.equal(tsx, '', `sub-floor text classes:\n${tsx}`);
    for (const k of ['2xl', '3xl', '4xl']) assert.match(css, new RegExp(`--text-${k}:\\s*clamp\\(`));
    const hits = execSync("git grep -nE 'text-\\[(9|10|10\\.5|11|11\\.5)px\\]' -- 'src/*.tsx' || true").toString().trim();
    assert.equal(hits, '', `sub-floor or arbitrary px text sizes:\n${hits}`);
  });

  it('UI text has no breakpoint size steps (sm:/md:/lg:/xl:text-*); display sizes use clamp', () => {
    const hits = execSync(
      "git grep -nE '(^|[^a-zA-Z0-9-])(sm|md|lg|xl):text-(2xs|xs|sm|base|lg|xl|2xl|3xl|4xl|5xl)([^a-zA-Z0-9-]|$)' -- 'src/*.tsx' || true"
    ).toString().trim();
    assert.equal(hits, '', `breakpoint text steps:\n${hits}`);
  });

  it('rail is pinned to the start edge at every width; the column centres in the remaining space', () => {
    const css = read('src/shared/components/layout/layoutPrimitives.css');
    assert.doesNotMatch(css, /--layout-group-start/);
    assert.match(css, /\.bushido-nav-rail--floating\s*\{[^}]*inset-inline-start:\s*var\(--layout-rail-inset\)/s);
    assert.match(css, /\.layout-main-offset-rail\s*\{[^}]*padding-inline-start:\s*calc\(var\(--layout-rail-inset\) \* 2 \+ var\(--layout-rail-current\)\)/s);
  });

  it('page gutter is one fluid token, not breakpoint steps', () => {
    assert.match(read('src/styles/tokens.css'), /--layout-page-gutter:\s*clamp\(/);
    assert.match(read('src/shared/components/layout/PageContainer.tsx'), /main: 'layout-page-gutter'/);
  });

  it('compact header controls keep a 44px touch target', () => {
    assert.match(read('src/shared/components/layout/layoutPrimitives.css'), /\.hit-y-44::before\s*\{[^}]*top:\s*calc\(50% - 22px\)/s);
    const status = read('src/shared/components/layout/navbar/NavbarStatusControls.tsx');
    assert.doesNotMatch(status.replace(/relative hit-y-44 h-8/g, ''), /\bh-8 sm:h-9\b/);
  });

  it('cycle popover in the rail is portalled beside the rail, not inside its scroll box', () => {
    const nav = read('src/shared/components/layout/Navbar.tsx');
    assert.match(nav, /createPortal\(cyclePopover, document\.body\)/);
  });

  it('app shell uses dynamic viewport height', () => {
    assert.match(read('src/App.tsx'), /min-h-dvh/);
  });
});
