import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BREAKPOINT_2XL_PX,
  BREAKPOINT_LG_PX,
  BREAKPOINT_MD_PX,
  BREAKPOINT_SM_PX,
  BREAKPOINT_XL_PX,
  COMPACT_LANDSCAPE_MAX_HEIGHT_PX,
  prefersBottomNavigation,
  prefersCenteredDialog,
  prefersNavigationRail,
  prefersOverlaySheet,
  resolveWindowSizeClass,
} from '../../src/shared/layout/windowSizeClass.ts';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

describe('Window size class resolver', () => {
  it('maps widths to compact / medium / expanded at md and lg token thresholds', () => {
    assert.equal(
      resolveWindowSizeClass({ width: 360, height: 800 }),
      'compact'
    );
    assert.equal(
      resolveWindowSizeClass({ width: 390, height: 844 }),
      'compact'
    );
    assert.equal(
      resolveWindowSizeClass({ width: BREAKPOINT_MD_PX - 1, height: 900 }),
      'compact'
    );
    assert.equal(
      resolveWindowSizeClass({ width: BREAKPOINT_MD_PX, height: 1024 }),
      'medium'
    );
    assert.equal(
      resolveWindowSizeClass({ width: 768, height: 1024 }),
      'medium'
    );
    assert.equal(
      resolveWindowSizeClass({ width: BREAKPOINT_LG_PX - 1, height: 800 }),
      'medium'
    );
    assert.equal(
      resolveWindowSizeClass({ width: BREAKPOINT_LG_PX, height: 900 }),
      'expanded'
    );
    assert.equal(
      resolveWindowSizeClass({ width: 1280, height: 900 }),
      'expanded'
    );
    assert.equal(
      resolveWindowSizeClass({ width: 1920, height: 1080 }),
      'expanded'
    );
  });

  it('keeps coarse short-landscape in compact even when width is medium+', () => {
    assert.equal(
      resolveWindowSizeClass({
        width: 900,
        height: COMPACT_LANDSCAPE_MAX_HEIGHT_PX,
        pointerCoarse: true,
        orientation: 'landscape',
      }),
      'compact'
    );
    assert.equal(
      resolveWindowSizeClass({
        width: 900,
        height: COMPACT_LANDSCAPE_MAX_HEIGHT_PX,
        pointerCoarse: false,
        orientation: 'landscape',
      }),
      'medium'
    );
  });

  it('exposes navigation and overlay preferences per size class', () => {
    assert.equal(prefersBottomNavigation('compact'), true);
    assert.equal(prefersBottomNavigation('medium'), false);
    assert.equal(prefersNavigationRail('expanded'), true);
    assert.equal(prefersOverlaySheet('compact'), true);
    assert.equal(prefersCenteredDialog('expanded'), true);
  });

  it('keeps breakpoint literals aligned with design-system token values', () => {
    assert.equal(BREAKPOINT_SM_PX, 640);
    assert.equal(BREAKPOINT_MD_PX, 768);
    assert.equal(BREAKPOINT_LG_PX, 1024);
    assert.equal(BREAKPOINT_XL_PX, 1280);
    assert.equal(BREAKPOINT_2XL_PX, 1536);
  });
});

describe('Adaptive layout token bridge contract', () => {
  const dsTokensCss = fs.readFileSync(path.join(root, 'design-system/tokens.css'), 'utf8');
  const dsTokensJson = fs.readFileSync(path.join(root, 'design-system/tokens.json'), 'utf8');
  const appTokens = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
  const layoutMd = fs.readFileSync(path.join(root, 'design-system/09-layout.md'), 'utf8');
  const primitivesCss = fs.readFileSync(
    path.join(root, 'src/shared/components/layout/layoutPrimitives.css'),
    'utf8'
  );
  const appShell = fs.readFileSync(
    path.join(root, 'src/shared/components/layout/AppShell.tsx'),
    'utf8'
  );
  const hook = fs.readFileSync(
    path.join(root, 'src/shared/hooks/useWindowSizeClass.ts'),
    'utf8'
  );

  it('design-system exposes rail and shell-max layout tokens', () => {
    assert.match(dsTokensCss, /--layout-rail-width:\s*4\.5rem/);
    assert.match(dsTokensCss, /--layout-rail-width-expanded:\s*12rem/);
    assert.match(dsTokensCss, /--layout-shell-max:\s*1536px/);
    assert.match(dsTokensJson, /"name": "layout-rail-width"/);
    assert.match(dsTokensJson, /"name": "layout-shell-max"/);
  });

  it('app token bridge imports layout primitives and aliases content max to containers', () => {
    assert.match(appTokens, /layoutPrimitives\.css/);
    assert.match(appTokens, /--layout-content-max:\s*var\(--layout-container-lg\)/);
    assert.match(appTokens, /--layout-wide-max:\s*var\(--layout-container-xl\)/);
    for (const [key, px] of [
      ['breakpoint-sm', BREAKPOINT_SM_PX],
      ['breakpoint-md', BREAKPOINT_MD_PX],
      ['breakpoint-lg', BREAKPOINT_LG_PX],
      ['breakpoint-xl', BREAKPOINT_XL_PX],
      ['breakpoint-2xl', BREAKPOINT_2XL_PX],
      ['layout-compact-landscape-max-height', COMPACT_LANDSCAPE_MAX_HEIGHT_PX],
    ]) assert.ok(dsTokensCss.includes(`--${key}:${px}px;`));
  });

  it('documents size classes in design-system 09-layout.md', () => {
    assert.match(layoutMd, /compact/);
    assert.match(layoutMd, /medium/);
    assert.match(layoutMd, /expanded/);
    assert.match(layoutMd, /Navigation Rail/);
  });

  it('ships AppShell + useWindowSizeClass primitives', () => {
    assert.match(appShell, /data-size-class/);
    assert.match(appShell, /layout-rail/);
    assert.match(hook, /BREAKPOINT_MD_PX/);
    assert.match(hook, /window\.matchMedia\(medium\)\.matches/);
    assert.match(hook, /window\.matchMedia\(expanded\)\.matches/);
    assert.doesNotMatch(hook, /window\.innerWidth/);
    assert.match(primitivesCss, /\.layout-content/);
    assert.match(primitivesCss, /\.bushido-app-shell/);
  });
});
