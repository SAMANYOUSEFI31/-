#!/usr/bin/env node
/**
 * Two-build PWA update reproduction (headless Chrome).
 *
 * 1) Build with BUSHIDO_BUILD_ID=repro-v1, serve dist, register SW
 * 2) Rebuild with BUSHIDO_BUILD_ID=repro-v2 (same port, new files)
 * 3) Trigger registration.update() and assert the controlling SW version changes
 *    (self-heal skipWaiting) and bushido-build.json reports v2.
 *
 * Usage: node scripts/pwa-two-build-repro.mjs
 * Exit 0 on success; non-zero on failure. Requires google-chrome / chromium.
 */
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const PORT = 4177;
const HOST = '127.0.0.1';
const ORIGIN = `http://${HOST}:${PORT}`;

function log(msg) {
  process.stdout.write(`[pwa-repro] ${msg}\n`);
}

function build(buildId) {
  log(`building ${buildId}…`);
  execSync('npx vite build', {
    cwd: root,
    env: { ...process.env, BUSHIDO_BUILD_ID: buildId },
    stdio: 'pipe'
  });
  const sw = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8');
  if (!sw.includes(buildId)) {
    throw new Error(`dist/sw.js missing stamped build id ${buildId}`);
  }
  const stamp = JSON.parse(fs.readFileSync(path.join(dist, 'bushido-build.json'), 'utf8'));
  if (stamp.buildId !== buildId) {
    throw new Error(`bushido-build.json mismatch: ${stamp.buildId}`);
  }
  log(`build ${buildId} ok`);
}

function contentType(filePath) {
  if (filePath.endsWith('.html')) return 'text/html; charset=utf-8';
  if (filePath.endsWith('.js')) return 'application/javascript; charset=utf-8';
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.svg')) return 'image/svg+xml';
  if (filePath.endsWith('.png')) return 'image/png';
  return 'application/octet-stream';
}

function cacheControl(urlPath) {
  if (urlPath === '/sw.js' || urlPath === '/index.html' || urlPath === '/' || urlPath === '/bushido-build.json' || urlPath === '/manifest.json') {
    return 'no-cache, no-store, must-revalidate';
  }
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  return 'no-cache';
}

const HARNESS_HTML = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>PWA update harness</title>
</head>
<body>
  <p id="status">harness</p>
  <script>
    // Minimal page: register SW only — no app shell reload loops.
    window.__bushidoHarness = true;
  </script>
</body>
</html>`;

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', ORIGIN);
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/' || rel === '/index.html' || rel === '/harness') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      });
      res.end(HARNESS_HTML);
      return;
    }
    const filePath = path.join(dist, rel);
    if (!filePath.startsWith(dist) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404).end('not found');
      return;
    }
    const body = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType(filePath),
      'Cache-Control': cacheControl(rel)
    });
    res.end(body);
  });
  return new Promise((resolve) => {
    server.listen(PORT, HOST, () => resolve(server));
  });
}

async function withChrome(run) {
  const chrome =
    process.env.CHROME_PATH ||
    ['google-chrome', 'chromium', 'chromium-browser'].map((c) => {
      try {
        return execSync(`which ${c}`, { encoding: 'utf8' }).trim();
      } catch {
        return null;
      }
    }).find(Boolean);

  if (!chrome) throw new Error('No Chrome/Chromium binary found');

  // Prefer puppeteer-core if present; otherwise drive Chrome via CDP manually with a tiny protocol.
  let puppeteer;
  try {
    const require = createRequire(import.meta.url);
    puppeteer = require('puppeteer-core');
  } catch {
    log('puppeteer-core missing — installing temporarily…');
    execSync('npm install --no-save puppeteer-core@24', { cwd: root, stdio: 'pipe' });
    const require = createRequire(import.meta.url);
    puppeteer = require('puppeteer-core');
  }

  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', `--unsafely-treat-insecure-origin-as-secure=${ORIGIN}`, '--disable-features=IsolateOrigins,site-per-process']
  });
  try {
    return await run(browser);
  } finally {
    await browser.close();
  }
}

async function main() {
  build('repro-v1');
  const server = await startStaticServer();
  log(`serving ${ORIGIN}`);

  try {
    const result = await withChrome(async (browser) => {
      const page = await browser.newPage();
      page.setDefaultTimeout(60000);
      await page.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });

      const v1 = await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) return { ok: false, reason: 'no SW API' };
        const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
        await navigator.serviceWorker.ready;
        // Wait until controlling (skipWaiting + claim on first install)
        if (!navigator.serviceWorker.controller) {
          await new Promise((resolve) => {
            navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
            setTimeout(resolve, 5000);
          });
        }
        if (!navigator.serviceWorker.controller) {
          return { ok: false, reason: 'no controller after register' };
        }
        const channel = new MessageChannel();
        const version = await new Promise((resolve) => {
          channel.port1.onmessage = (e) => resolve(e.data?.version || null);
          navigator.serviceWorker.controller.postMessage({ type: 'CHECK_VERSION' }, [channel.port2]);
          setTimeout(() => resolve(null), 3000);
        });
        return { ok: true, version, scope: reg.scope };
      });

      if (!v1.ok) throw new Error(`SW register failed: ${v1.reason}`);
      if (v1.version !== 'repro-v1') throw new Error(`Expected SW v1, got ${v1.version}`);
      log(`controlling SW version: ${v1.version}`);

      // Deploy v2 while the page (and SW) stay open
      build('repro-v2');

      const v2 = await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) return { ok: false, reason: 'no registration' };
        await reg.update();
        // Allow install → skipWaiting → activate → claim
        await new Promise((r) => setTimeout(r, 1500));
        if (!navigator.serviceWorker.controller) {
          await new Promise((resolve) => {
            navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
            setTimeout(resolve, 4000);
          });
        }
        const channel = new MessageChannel();
        const version = await new Promise((resolve) => {
          channel.port1.onmessage = (e) => resolve(e.data?.version || null);
          navigator.serviceWorker.controller?.postMessage({ type: 'CHECK_VERSION' }, [channel.port2]);
          setTimeout(() => resolve(null), 3000);
        });
        const stamp = await fetch('/bushido-build.json?t=' + Date.now(), { cache: 'no-store' })
          .then((r) => r.json())
          .catch(() => null);
        return { ok: true, version, stamp };
      });

      if (!v2.ok) throw new Error(`update failed: ${v2.reason}`);
      return { v1, v2 };
    });

    log(`after update: SW=${result.v2.version} stamp=${JSON.stringify(result.v2.stamp)}`);
    if (result.v2.stamp?.buildId !== 'repro-v2') {
      throw new Error('Remote stamp did not become repro-v2');
    }
    if (result.v2.version !== 'repro-v2') {
      throw new Error(
        `Controlling SW did not self-heal to repro-v2 (got ${result.v2.version}). Update detection/activation broken.`
      );
    }

    // Optional force stamp path (D): rebuild with BUSHIDO_FORCE_UPDATE and assert JSON fields.
    log('building repro-v2-force with BUSHIDO_FORCE_UPDATE=1…');
    execSync('npx vite build', {
      cwd: root,
      env: {
        ...process.env,
        BUSHIDO_BUILD_ID: 'repro-v2-force',
        BUSHIDO_FORCE_UPDATE: '1',
        BUSHIDO_MIN_CLIENT_BUILD: 'repro-v2-force'
      },
      stdio: 'pipe'
    });
    const forceStamp = JSON.parse(
      fs.readFileSync(path.join(dist, 'bushido-build.json'), 'utf8')
    );
    if (forceStamp.buildId !== 'repro-v2-force') {
      throw new Error(`force stamp buildId mismatch: ${forceStamp.buildId}`);
    }
    if (forceStamp.forceUpdate !== true) {
      throw new Error('force stamp missing forceUpdate:true');
    }
    if (forceStamp.minClientBuild !== 'repro-v2-force') {
      throw new Error(`force stamp minClientBuild mismatch: ${forceStamp.minClientBuild}`);
    }
    log('PASS: two-build update + force/min stamp fields');
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error('[pwa-repro] FAIL:', err);
  process.exit(1);
});
