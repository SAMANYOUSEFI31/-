import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import viteConfig from '../../vite.config.ts';

/**
 * Boot guard (2026-12-21): grouping src/ by feature folder in manualChunks put
 * eagerly-used helpers inside lazy feature chunks and created circular chunk
 * imports (feature-dashboard <-> feature-profile). The production build then
 * threw "Cannot access 'ht' before initialization" at boot and the app stayed
 * on the splash with the "clear cache" button. Rollup splits each React.lazy
 * view on its own without cycles, so app code must never be force-chunked.
 */
describe('Build chunking contract', () => {
  const config = typeof viteConfig === 'function' ? (viteConfig as any)({ mode: 'production', command: 'build' }) : viteConfig;
  const output = (config as any).build?.rollupOptions?.output;
  const manualChunks = Array.isArray(output) ? output[0]?.manualChunks : output?.manualChunks;

  it('never assigns application source (src/) to a manual chunk', () => {
    if (typeof manualChunks !== 'function') return;
    const samples = [
      '/repo/src/features/dashboard/x.tsx',
      '/repo/src/features/profile/x.tsx',
      '/repo/src/features/admin/x.tsx',
      '/repo/src/features/archives/x.tsx',
      '/repo/src/components/CycleDashboardView.tsx',
      '/repo/src/shared/utils/persianDigits.ts',
      '/repo/src/App.tsx',
    ];
    for (const id of samples) {
      assert.equal(manualChunks(id, {} as any), undefined, `src module forced into a chunk: ${id}`);
    }
  });

  it('still splits third-party vendors', () => {
    if (typeof manualChunks !== 'function') return;
    assert.equal(manualChunks('/repo/node_modules/react-dom/index.js', {} as any), 'vendor-react');
  });
});
