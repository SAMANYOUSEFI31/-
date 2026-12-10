import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NAV_RAIL_EXPANDED_STORAGE_KEY,
  defaultRailExpandedForSize,
} from '../../src/shared/hooks/useNavRailExpanded.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('nav rail expanded (ADR-018)', () => {
  it('defaults medium collapsed and expanded open before storage', () => {
    assert.equal(defaultRailExpandedForSize('medium'), false);
    assert.equal(defaultRailExpandedForSize('expanded'), true);
  });

  it('uses a stable localStorage key', () => {
    assert.equal(NAV_RAIL_EXPANDED_STORAGE_KEY, 'bushido.navRail.expanded');
  });

  it('rail component exposes toggle + logical active edge + docked class', () => {
    const src = fs.readFileSync(
      path.join(root, 'src/shared/components/layout/navbar/NavbarNavRail.tsx'),
      'utf8'
    );
    assert.match(src, /bushido-nav-rail--docked/);
    assert.doesNotMatch(src, /bushido-nav-rail--float/);
    assert.match(src, /bushido-nav-rail__active-edge/);
    assert.match(src, /aria-expanded/);
    assert.match(src, /onToggleRailExpanded/);
    assert.match(src, /inset-inline-start/);
  });

  it('layout primitives use docked rail width datasets (not float chrome)', () => {
    const css = fs.readFileSync(
      path.join(root, 'src/shared/components/layout/layoutPrimitives.css'),
      'utf8'
    );
    assert.doesNotMatch(css, /data-shell-chrome='float'/);
    assert.match(css, /data-rail-expanded/);
    assert.match(css, /--layout-side-panel-width/);
    assert.match(css, /bushido-nav-rail__active-edge/);
  });

  it('design-system and app bridge expose new shell tokens', () => {
    const ds = fs.readFileSync(path.join(root, 'design-system/tokens.css'), 'utf8');
    const app = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
    const json = fs.readFileSync(path.join(root, 'design-system/tokens.json'), 'utf8');
    for (const src of [ds, app]) {
      assert.match(src, /--layout-shell-inset:\s*12px/);
      assert.match(src, /--layout-shell-gap:\s*12px/);
      assert.match(src, /--layout-side-panel-width:\s*17\.5rem/);
      assert.match(src, /--shadow-shell-float:/);
    }
    assert.match(json, /"name": "layout-shell-inset"/);
    assert.match(json, /"name": "shadow-shell-float"/);
  });

  it('AppShell accepts optional sidePanel slot', () => {
    const src = fs.readFileSync(
      path.join(root, 'src/shared/components/layout/AppShell.tsx'),
      'utf8'
    );
    assert.match(src, /sidePanel\?:/);
    assert.match(src, /data-layout-region="side-panel"/);
  });
});
