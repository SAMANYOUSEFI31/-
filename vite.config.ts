import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';

const BUILD_ID_PLACEHOLDER = '__BUSHIDO_BUILD_ID__';
const BUILD_ASSETS_PLACEHOLDER = "'__BUSHIDO_BUILD_ASSETS__'";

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
    writeBundle(outputOptions, bundle) {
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
      if (!raw.includes(BUILD_ASSETS_PLACEHOLDER)) {
        throw new Error('[bushido-sw-build] build file list placeholder not found in sw.js');
      }
      const files = Object.keys(bundle)
        .filter((file) => /^assets\/.*\.(js|css)$/.test(file))
        // Only the owner opens it, and it is online-only: not worth every user's data (ADR-050).
        .filter((file) => !/\/AdminView-/.test(file))
        .sort()
        .map((file) => JSON.stringify(`/${file}`));
      const stamped = raw
        .split(BUILD_ID_PLACEHOLDER).join(buildId)
        .replace(BUILD_ASSETS_PLACEHOLDER, files.join(', '));
      fs.writeFileSync(swPath, stamped, 'utf8');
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
          // Feature code is NOT forced into named chunks. Grouping src/ by folder
          // made eagerly-used helpers land in a lazy feature chunk and created
          // circular chunk imports (feature-dashboard <-> feature-profile): the
          // app then died at boot with "Cannot access 'x' before initialization"
          // and stayed on the splash. Rollup already splits each React.lazy view
          // into its own chunk without cycles; leave src/ to it.
          return undefined;
        },
      },
    },
  },
});
