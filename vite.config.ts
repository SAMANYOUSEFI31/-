import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';

const BUILD_ID_PLACEHOLDER = '__BUSHIDO_BUILD_ID__';

function resolveBushidoBuildId(): string {
  const fromEnv =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.CF_PAGES_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    process.env.BUSHIDO_BUILD_ID;
  if (fromEnv && fromEnv.trim().length >= 7) {
    return fromEnv.trim().slice(0, 12);
  }
  try {
    return execSync('git rev-parse --short=12 HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return createHash('sha1').update(`bushido-${Date.now()}`).digest('hex').slice(0, 12);
  }
}

function bushidoSwBuildPlugin(buildId: string): Plugin {
  return {
    name: 'bushido-sw-build',
    apply: 'build',
    transformIndexHtml(html) {
      const stamped = html.includes('name="bushido-build"')
        ? html.replace(
            /<meta\s+name="bushido-build"[^>]*>/i,
            `<meta name="bushido-build" content="${buildId}" />`
          )
        : html.replace(
            '</head>',
            `    <meta name="bushido-build" content="${buildId}" />\n  </head>`
          );
      return stamped.replace('<html', `<html data-bushido-build="${buildId}"`);
    },
    writeBundle(outputOptions) {
      const outDir = outputOptions.dir || path.resolve('dist');
      const swPath = path.join(outDir, 'sw.js');
      if (!fs.existsSync(swPath)) {
        console.warn('[bushido-sw-build] dist/sw.js missing — skip stamp');
        return;
      }
      const raw = fs.readFileSync(swPath, 'utf8');
      if (!raw.includes(BUILD_ID_PLACEHOLDER)) {
        console.warn('[bushido-sw-build] placeholder not found in sw.js');
      }
      const stamped = raw.split(BUILD_ID_PLACEHOLDER).join(buildId);
      fs.writeFileSync(swPath, stamped, 'utf8');

      const stampPath = path.join(outDir, 'bushido-build.json');
      const forceUpdate =
        process.env.BUSHIDO_FORCE_UPDATE === '1' ||
        process.env.BUSHIDO_FORCE_UPDATE === 'true';
      const minClientBuild = (process.env.BUSHIDO_MIN_CLIENT_BUILD || '').trim() || undefined;
      const stamp: Record<string, unknown> = {
        buildId,
        stampedAt: new Date().toISOString()
      };
      if (forceUpdate) stamp.forceUpdate = true;
      if (minClientBuild) stamp.minClientBuild = minClientBuild;
      fs.writeFileSync(stampPath, JSON.stringify(stamp, null, 2), 'utf8');
    }
  };
}

const bushidoBuildId = resolveBushidoBuildId();

export default defineConfig({
  define: {
    __BUSHIDO_BUILD_ID__: JSON.stringify(bushidoBuildId)
  },
  plugins: [
    tailwindcss(),
    react(),
    bushidoSwBuildPlugin(bushidoBuildId)
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    dedupe: ['react', 'react-dom'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react-dom') || id.includes('react/') || id.includes('scheduler')) {
              return 'vendor-react';
            }
            if (id.includes('motion')) {
              return 'vendor-motion';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-lucide';
            }
            return 'vendor';
          }
          if (id.includes('/src/features/admin/') || id.includes('/src/components/AdminView')) {
            return 'feature-admin';
          }
          if (id.includes('/src/features/dashboard/') || id.includes('/src/components/CycleDashboardView')) {
            return 'feature-dashboard';
          }
          if (id.includes('/src/features/archives/') || id.includes('/src/components/ArchivesView')) {
            return 'feature-archives';
          }
          if (id.includes('/src/features/profile/') || id.includes('/src/components/ProfileSettingsView')) {
            return 'feature-profile';
          }
        },
      },
    },
  },
});
