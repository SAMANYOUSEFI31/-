import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('PageContainer shared column (BA-64)', () => {
  it('defines PageContainer with layout-app-frame', () => {
    const src = read('src/shared/components/layout/PageContainer.tsx');
    assert.match(src, /layout-app-frame/);
    assert.match(src, /data-layout="page-container"/);
    assert.match(src, /padding\?: PageContainerPadding/);
  });

  it('hub and main consume PageContainer (same column after rail)', () => {
    const nav = read('src/shared/components/layout/Navbar.tsx');
    const shell = read('src/app/AppTabShell.tsx');
    assert.match(nav, /PageContainer/);
    assert.match(shell, /PageContainer/);
    assert.doesNotMatch(nav, /max-w-7xl/);
    assert.doesNotMatch(shell, /max-w-7xl/);
  });

  it('battlefield day body shares full page column (no start-aligned hollow)', () => {
    const bf = readBattlefieldSource();
    assert.match(bf, /data-layout="page-column"/);
    assert.doesNotMatch(bf, /max-w-2xl ms-0 me-auto/);
    assert.doesNotMatch(bf, /layout-battlefield-desk/);
  });

  it('layout-app-frame uses one page column for every tab (ADR-030 §6)', () => {
    const css = read('src/shared/components/layout/layoutPrimitives.css');
    assert.match(css, /\.layout-app-frame\s*\{[^}]*max-width:\s*var\(--layout-page-max\)/s);
  });
});
