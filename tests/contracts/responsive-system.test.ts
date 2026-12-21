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
    for (const k of ['2xl', '3xl', '4xl', '5xl']) {
      assert.ok(css.includes(`--text-${k}: var(--type-display-${k})`));
      assert.ok(read('design-system/tokens.css').includes(`--type-display-${k}:clamp(`));
    }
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
    assert.match(read('design-system/tokens.css'), /--layout-page-gutter:\s*clamp\(/);
    assert.match(read('src/shared/components/layout/PageContainer.tsx'), /main: 'layout-page-gutter'/);
  });

  it('compact header controls keep a 44px touch target', () => {
    assert.match(read('src/shared/components/layout/layoutPrimitives.css'), /\.hit-y-44::before\s*\{[^}]*top:\s*calc\(50% - 22px\)/s);
    const status = read('src/shared/components/layout/navbar/NavbarStatusControls.tsx');
    // ADR-039 hub control: every compact status/account control is one quiet form with the 44px hit area.
    assert.equal(status.match(/className="ds-hub-control (?:layout-admin-action )?hit-y-44/g)?.length, 4);
    assert.match(read('src/design-system/patterns.css'), /\.ds-hub-control\s*\{[^}]*position:\s*relative/s);
  });

  it('generates phone, tablet and desktop roles, resetting short touch landscape as a unit', () => {
    const css = read('design-system/tokens.css');
    const profiles = new Map<string, string>();
    for (const block of css.matchAll(/@media ([^{]+)\{:root\{([^}]+)\}\}/g)) {
      profiles.set(block[1], block[2]);
    }
    const roles = JSON.parse(read('design-system/tokens.json')).layout.tokens;
    const limits = Object.fromEntries(roles.map(({ name, value }) => [name, value]));
    assert.equal(limits['breakpoint-phone'], '360px');
    assert.equal(limits['breakpoint-phone-wide'], '412px');
    const landscape = profiles.get('(pointer:coarse) and (orientation:landscape) and (max-height:500px)');
    for (const { name, at } of roles.filter(t => t.at)) {
      for (const key of Object.keys(at)) {
        assert.ok(profiles.get(`(min-width:${limits[key]})`)?.includes(`--${name}:`), `${name} at ${key}`);
      }
      assert.ok(landscape?.includes(`--${name}:`), name);
    }
    assert.match(read('src/index.css'), /scroll-padding-bottom: var\(--dock-clearance\)/);
    assert.match(read('src/shared/components/layout/layoutPrimitives.css'), /padding-block-end: var\(--dock-clearance\)/);
  });

  it('cycle popover in the rail is portalled beside the rail, not inside its scroll box', () => {
    const nav = read('src/shared/components/layout/Navbar.tsx');
    assert.match(nav, /createPortal\(cyclePopover, document\.body\)/);
  });

  it('app shell uses dynamic viewport height', () => {
    assert.match(read('src/App.tsx'), /min-h-dvh/);
  });
});
