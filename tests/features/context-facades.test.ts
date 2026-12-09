import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('BushidoContext domain facades (PR13)', () => {
  const root = process.cwd();

  it('keeps useBushido as the stable full-context API', () => {
    const ctx = fs.readFileSync(path.join(root, 'src/context/BushidoContext.tsx'), 'utf8');
    assert.match(ctx, /export const useBushido/);
    assert.match(ctx, /ARCHITECTURAL NOTICE - SPRINT 3B\.1 CONTRACT/);
    assert.match(ctx, /export type \{ BushidoContextType \}/);
  });

  it('exposes session, cycle, sync-status, and ui facade hooks', () => {
    const facades = [
      'useBushidoSession',
      'useBushidoCycle',
      'useBushidoSyncStatus',
      'useBushidoUi',
    ];
    const barrel = fs.readFileSync(path.join(root, 'src/context/facades/index.ts'), 'utf8');
    for (const name of facades) {
      assert.match(barrel, new RegExp(`export \\{ ${name} \\}`));
      assert.ok(fs.existsSync(path.join(root, `src/context/facades/${name}.ts`)));
      const source = fs.readFileSync(path.join(root, `src/context/facades/${name}.ts`), 'utf8');
      assert.match(source, /from '\.\.\/BushidoContext'/);
      assert.match(source, /useBushido\(\)/);
    }
  });

  it('defines shared context types as the seam for facade slices', () => {
    const types = fs.readFileSync(path.join(root, 'src/context/bushidoContextTypes.ts'), 'utf8');
    assert.match(types, /export interface BushidoContextType/);
    assert.match(types, /export type BushidoSessionFacade/);
    assert.match(types, /export type BushidoCycleFacade/);
    assert.match(types, /export type BushidoSyncStatusFacade/);
    assert.match(types, /export type BushidoUiFacade/);
  });
});
