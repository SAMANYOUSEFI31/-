#!/usr/bin/env node
/**
 * Real-browser check that a user never meets a technical "recover / reset" screen
 * after a deploy or on a bad network (ADR-045). Full app, two production builds,
 * served like the CDN (vercel.json headers, old assets gone after a deploy).
 *
 * Usage: node scripts/app-recovery-repro.mjs [--shots <dir>] [--only 1,4]
 *   PREBUILT=<dir with v1/ and v2/> skips the builds.
 *   OLD_DIST=<dist of a build made before this change> adds the old-worker scenario.
 * Needs Playwright + Chromium. Exit 0 when every scenario passes.
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
};
const shots = arg('--shots');
const only = arg('--only')?.split(',');
const builds = process.env.PREBUILT || fs.mkdtempSync(path.join(os.tmpdir(), 'bushido-recovery-'));
if (!process.env.PREBUILT) {
  for (const v of ['v1', 'v2']) {
    console.log(`[recovery] building build-${v}…`);
    execSync(`npx vite build --outDir ${path.join(builds, v)}`, {
      cwd: root,
      env: { ...process.env, VERCEL_GIT_COMMIT_SHA: '', CF_PAGES_COMMIT_SHA: '', GITHUB_SHA: '', BUSHIDO_BUILD_ID: `build-${v}` },
      stdio: 'pipe'
    });
  }
}
const dirs = { v1: path.join(builds, 'v1'), v2: path.join(builds, 'v2'), old: process.env.OLD_DIST };

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'x'))('playwright'));
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const rules = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).headers.map((r) => ({ re: new RegExp(`^${r.source}$`), headers: r.headers }));

/** One origin per scenario: its own port, so storage, worker and HTTP cache never leak. */
let nextPort = 4301;
async function host() {
  const net = { cur: 'v1', down: false, missing: null, assetDelay: 0, hangHtml: false, replace: null, apiDelay: 0, hits: [] };
  const server = http.createServer(async (req, res) => {
    if (net.down) return void req.socket.destroy();
    const u = new URL(req.url, 'http://x');
    for (const r of rules) if (r.re.test(u.pathname)) for (const h of r.headers) if (h.key !== 'Strict-Transport-Security') res.setHeader(h.key, h.key === 'Content-Security-Policy' ? h.value.replace('; upgrade-insecure-requests', '') : h.value);
    if (u.pathname.startsWith('/api')) {
      if (net.apiDelay) await new Promise((r) => setTimeout(r, net.apiDelay));
      res.writeHead(404, { 'content-type': 'application/json' });
      return void res.end('{}');
    }
    const isAsset = u.pathname.startsWith('/assets/');
    if (isAsset) net.hits.push(u.pathname);
    if (isAsset && net.assetDelay) await new Promise((r) => setTimeout(r, net.assetDelay));
    if (net.down) return void req.socket.destroy();
    if (isAsset && net.replace?.re.test(u.pathname)) {
      res.writeHead(200, { 'content-type': 'application/javascript', 'cache-control': 'no-store' });
      return void res.end(net.replace.body);
    }
    let file = path.join(dirs[net.cur], u.pathname);
    const found = fs.existsSync(file) && !fs.statSync(file).isDirectory();
    if (isAsset && (!found || net.missing?.test(u.pathname))) {
      if (found && net.missingOnce) net.missing = null;
      res.writeHead(404, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
      return void res.end('not found');
    }
    if (!found) file = path.join(dirs[net.cur], 'index.html');
    if (net.hangHtml && file.endsWith('index.html')) return;
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  const port = nextPort++;
  await new Promise((r) => server.listen(port, r));
  return { net, url: `http://localhost:${port}`, close: () => { server.closeAllConnections(); server.close(); } };
}

const browser = await chromium.launch();
/** Words a user should never have to decode, and the old two-button screen. */
const JARGON = /کَش|کش |حافظه موقت|حافظهٔ موقت|بازنشانی کامل|رندرینگ|سامانه به‌صورت خودکار|مهار خطا/;
const results = [];

const queue = [];
function scenario(id, title, options, run) {
  if (!only || only.includes(String(id))) queue.push(() => runScenario(id, title, options, run));
}

async function runScenario(id, title, { sw = true, width = 390 }, run) {
  const lines = [];
  const h = await host();
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, serviceWorkers: sw ? 'allow' : 'block' });
  await ctx.addInitScript(() => {
    localStorage.setItem('bushido_onboarding_create_cycle_seen:guest', 'true');
    // Remember any jargon that was on screen even for a moment.
    const re = /کَش|حافظه موقت|بازنشانی کامل|مهار خطا/;
    new MutationObserver(() => {
      const seen = document.body?.innerText || '';
      if (re.test(seen)) sessionStorage.setItem('__jargon', seen.slice(0, 200));
    }).observe(document, { childList: true, subtree: true, attributes: true });
  });
  const open = async (p = '/') => {
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.loads = 0;
    page.on('load', () => { page.loads += 1; });
    await page.goto(h.url + p, { waitUntil: 'commit' }).catch(() => {});
    return page;
  };
  const checks = [];
  const check = (label, ok, detail) => { checks.push(ok); lines.push(`   ${ok ? 'ok  ' : 'FAIL'} ${label}${ok || detail === undefined ? '' : ` → ${JSON.stringify(detail)}`}`); };
  const clean = async (page) => {
    const seen = await page.evaluate(() => sessionStorage.getItem('__jargon') || document.body.innerText).catch(() => '');
    check('no technical message was ever shown', !JARGON.test(seen), seen.slice(0, 160));
  };
  try {
    await Promise.race([
      run({ ...h, ctx, open, check, clean }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('scenario timed out')), 60000).unref())
    ]);
  } catch (err) {
    check('scenario ran to its end', false, String(err).slice(0, 300));
  }
  results.push({ id, title, ok: checks.length > 0 && checks.every(Boolean) });
  console.log(`\n${id}. ${title}\n${lines.join('\n')}`);
  h.close();
  await ctx.close();
}

const mounted = (page, timeout = 20000) => page.waitForFunction(() => !!document.querySelector('#main-content'), null, { timeout });
const controlled = async (page) => {
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
  await page.waitForTimeout(1500);
};
const tab = (page, name) => page.locator('nav button', { hasText: name }).first().click();
const build = (page) => page.evaluate(() => document.documentElement.dataset.bushidoBuild);
const text = (page) => page.evaluate(() => document.body.innerText);
const shot = async (page, name) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${name}.png`) }); } };
const dashboardOpen = (page, timeout = 9000) => page.waitForFunction(() => location.pathname !== '/' && !document.querySelector('[aria-busy="true"]') && !document.querySelector('[data-testid=view-unavailable]') && document.querySelector('#main-content')?.innerText.length > 60 && !document.querySelector('#main-content').innerText.includes('روز جاری میدان'), null, { timeout }).then(() => true, () => false);

scenario(1, 'old tab, new deploy, first tap on «مسیر» (no worker): one silent reload', { sw: false }, async ({ net, open, check, clean }) => {
  const page = await open(); await mounted(page); await page.waitForTimeout(800);
  net.cur = 'v2'; await tab(page, 'مسیر');
  check('«مسیر» opens', await dashboardOpen(page));
  await shot(page, '1-old-tab-new-deploy');
  check('now on the new build', (await build(page)) === 'build-v2', await build(page));
  check('exactly one reload', page.loads === 2, page.loads);
  await clean(page);
});

scenario(2, 'old tab with worker, new deploy: «مسیر» opens at once, no reload', {}, async ({ net, open, check, clean }) => {
  const page = await open(); await mounted(page); await controlled(page);
  net.cur = 'v2'; await tab(page, 'مسیر');
  check('«مسیر» opens', await dashboardOpen(page));
  check('no reload', page.loads === 1, page.loads);
  await clean(page);
});

scenario(3, 'a second tab already moved the worker to the new build', {}, async ({ net, open, check, clean }) => {
  const page = await open(); await mounted(page); await controlled(page);
  net.cur = 'v2';
  const second = await open(); await mounted(second); await second.waitForTimeout(3500);
  await tab(page, 'مسیر');
  check('«مسیر» opens in the first tab', await dashboardOpen(page));
  check('at most one reload', page.loads <= 2, page.loads);
  await clean(page);
});

scenario(4, 'a section file stays missing: no loop, calm message, rest of the app works', { sw: false }, async ({ net, open, check, clean }) => {
  const page = await open(); await mounted(page); await page.waitForTimeout(800);
  net.missing = /CycleDashboardView/; await tab(page, 'مسیر');
  const shown = await page.waitForSelector('[data-testid=view-unavailable]', { timeout: 15000 }).then(() => true, () => false);
  check('calm in-page message', shown, (await text(page)).slice(0, 200));
  await page.waitForTimeout(3000);
  check('at most one reload, no loop', page.loads <= 2, page.loads);
  await shot(page, '4-section-unavailable');
  await tab(page, 'اهداف');
  check('other sections still open', await dashboardOpen(page));
  await tab(page, 'مسیر');
  // Coming back starts a quiet new attempt of its own; let it fail first.
  await page.waitForSelector('[data-testid=view-unavailable] button[aria-busy=true]').catch(() => {});
  await page.waitForSelector('[data-testid=view-unavailable] button:not([disabled])');
  net.missing = null;
  await page.locator('[data-testid=view-unavailable] button').click();
  check('the button opens the section', await dashboardOpen(page));
  await clean(page);
});

scenario(5, 'server unreachable, worker installed: unvisited section still opens', {}, async ({ net, open, check, clean }) => {
  const page = await open(); await mounted(page); await controlled(page);
  net.down = true; await tab(page, 'مسیر');
  check('«مسیر» opens offline', await dashboardOpen(page));
  check('no reload', page.loads === 1, page.loads);
  await clean(page);
});

scenario(6, 'server unreachable, no worker: says so, opens by itself when back', { sw: false }, async ({ net, ctx, open, check, clean }) => {
  const page = await open(); await mounted(page); await page.waitForTimeout(800);
  net.down = true; await ctx.setOffline(true); await tab(page, 'مسیر');
  const shown = await page.waitForSelector('[data-testid=view-unavailable]', { timeout: 15000 }).then(() => true, () => false);
  check('calm in-page message', shown, (await text(page)).slice(0, 200));
  await shot(page, '6-section-offline');
  check('no reload while offline', page.loads === 1, page.loads);
  net.down = false; await ctx.setOffline(false);
  check('opens without a tap once online', await dashboardOpen(page));
  await clean(page);
});

scenario(7, 'slow network: 12 s of loading is not an error', { sw: false }, async ({ net, open, check, clean }) => {
  net.assetDelay = 12000;
  const page = await open(); await page.waitForTimeout(11000);
  const t = await text(page);
  check('no button while it is only slow', !(await page.locator('button:visible').count()), t);
  check('says it is still opening', /دارد باز می‌شود/.test(t), t);
  await shot(page, '7-slow-boot');
  await mounted(page, 60000);
  check('app opens with no reload', page.loads <= 1, page.loads);
  await clean(page);
});

scenario(8, 'main file missing once (deploy raced the page): silent single reload', { sw: false }, async ({ net, open, check, clean }) => {
  net.missing = /\/index-.*\.js/; net.missingOnce = true;
  const page = await open();
  check('app opens by itself', await mounted(page).then(() => true, () => false));
  await clean(page);
});

scenario(9, 'main file stays missing: one reload, then one clear message with one button', { sw: false }, async ({ net, open, check, clean }) => {
  net.missing = /\/index-.*\.js/;
  const page = await open();
  const btn = await page.waitForSelector('#bushido-boot-retry', { state: 'visible', timeout: 15000 }).then(() => true, () => false);
  check('clear message with one button', btn && (await page.locator('button:visible').count()) === 1, await text(page));
  await page.waitForTimeout(3000);
  check('no reload loop', page.loads <= 2, page.loads);
  await shot(page, '9-boot-failed');
  net.missing = null;
  await page.locator('#bushido-boot-retry').click({ timeout: 3000 });
  check('the button opens the app', await mounted(page).then(() => true, () => false));
  await clean(page);
});

scenario(10, 'connection drops while opening: opens by itself when back', { sw: false }, async ({ net, ctx, open, check, clean }) => {
  net.assetDelay = 1500;
  const page = await open(); await page.waitForTimeout(500);
  net.down = true; await ctx.setOffline(true); await page.waitForTimeout(3000);
  const t = await text(page);
  check('says the internet is off', /اینترنت وصل نیست/.test(t), t);
  await shot(page, '10-boot-offline');
  net.assetDelay = 0; net.down = false; await ctx.setOffline(false);
  check('opens without a tap', await mounted(page).then(() => true, () => false));
  await clean(page);
});

scenario(11, 'installed app, server answers nothing: the saved version opens', {}, async ({ net, open, check, clean }) => {
  const first = await open(); await mounted(first); await controlled(first); await first.close();
  net.hangHtml = true;
  const page = await open();
  check('app opens within 8 s', await mounted(page, 8000).then(() => true, () => false));
  if (await page.evaluate(() => !!document.querySelector('#main-content')).catch(() => false)) await clean(page);
});

scenario(12, 'a real crash in a section: nothing unsent is ever deleted', { sw: false }, async ({ net, open, check, clean }) => {
  const page = await open(); await mounted(page); await page.waitForTimeout(800);
  await page.evaluate(() => {
    localStorage.setItem('bushido_active_account_id', 'u1');
    localStorage.setItem('bushido_offline_queue_user_u1', '[{"id":"unsent"}]');
    localStorage.setItem('bushido_draft:u1:note', 'نوشتهٔ من');
    localStorage.setItem('bushido_state_probe', '1');
  });
  const keys = () => page.evaluate(() => Object.keys(localStorage).filter((k) => /queue_user_u1$|bushido_draft:u1/.test(k)).sort());
  net.replace = { re: /CycleDashboardView/, body: 'export const CycleDashboardView=()=>{throw new Error("boom")};' };
  await tab(page, 'مسیر');
  const seen = await page.waitForFunction(() => !!document.querySelector('[data-testid=view-unavailable]'), null, { timeout: 15000 }).then(() => true, () => false);
  check('the notice appears, inside the section, only after one silent retry', seen && page.loads === 2, page.loads);
  await page.waitForTimeout(1500);
  check('no reload loop', page.loads <= 2, page.loads);
  await shot(page, '12-crash');
  check('navigation still works', (await page.locator('nav button:visible').count()) >= 4);
  const before = await keys();
  await page.locator('[data-testid=view-unavailable] button').click();
  await page.waitForTimeout(3500);
  check('unsent queue and drafts survive every button', JSON.stringify(await keys()) === JSON.stringify(before) && before.length === 2, { before, after: await keys() });
  net.replace = null; net.cur = 'v2';
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  check('the fixed version opens by itself, no tap', await dashboardOpen(page));
  check('on the new build', (await build(page)) === 'build-v2', await build(page));
  await clean(page);
});

scenario(15, 'weak network drops a file while the app is being saved: next open finishes the job', {}, async ({ net, open, check, clean }) => {
  net.missing = /BootcampView/;
  const page = await open(); await mounted(page); await page.waitForTimeout(4000);
  check('app works, nothing half-saved', await page.evaluate(async () => !(await navigator.serviceWorker.getRegistration())?.active && !(await caches.keys()).some((k) => k.includes('static'))));
  net.missing = null; net.hits.length = 0;
  await page.reload(); await controlled(page);
  const again = net.hits.filter((p) => /\/(index|vendor)[-.].*\.js/.test(p) || /vendor-/.test(p));
  check('big files are not downloaded twice', again.length === 0, again);
  check('the admin section is not on every phone', !(await page.evaluate(async () => (await (await caches.open((await caches.keys()).find((k) => k.includes('static')))).keys()).map((r) => r.url).join())).includes('AdminView'));
  net.down = true; await tab(page, 'مسیر');
  check('sections open offline', await dashboardOpen(page));
  await clean(page);
});

scenario(13, 'slow API (cold server): the shell opens anyway', { sw: false }, async ({ net, open, check, clean }) => {
  net.apiDelay = 15000;
  const page = await open();
  check('app opens within 5 s', await mounted(page, 5000).then(() => true, () => false));
  await page.waitForTimeout(6000); await clean(page);
});

if (dirs.old) {
  scenario(14, 'worker of a version before this change, app reopened after the deploy', {}, async ({ net, open, check, clean }) => {
    net.cur = 'old';
    const first = await open(); await mounted(first); await controlled(first); await first.close();
    net.cur = 'v1';
    const page = await open(); await mounted(page); await page.waitForTimeout(4000);
    check('runs the new build', (await build(page)) === 'build-v1', await build(page));
    net.down = true; await tab(page, 'مسیر');
    check('new worker serves every section', await dashboardOpen(page));
    await clean(page);
  });
}

// Each scenario has its own origin and context, so a few can run side by side.
await Promise.all(Array.from({ length: 3 }, async () => {
  while (queue.length) await queue.shift()();
}));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} scenarios pass${failed.length ? `; failed: ${failed.map((f) => f.id).join(', ')}` : ''}`);
await browser.close();
if (!process.env.PREBUILT) fs.rmSync(builds, { recursive: true, force: true });
process.exit(failed.length ? 1 : 0);
