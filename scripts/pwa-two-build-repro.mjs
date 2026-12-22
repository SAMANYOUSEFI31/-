#!/usr/bin/env node
/**
 * Real-browser check of the app update model (ADR-028), full app, three builds.
 *
 * Builds build-v1..v4 into a temp folder, serves one at a time like
 * production (no-cache shell + sw.js, immutable /assets, old assets gone after
 * a deploy) and drives headless Chromium through 12 scenarios: first install,
 * deploy while visible, typing / open modal while hidden, long-session notice,
 * «بعداً», background apply, tap apply, cold launch after a deploy.
 *
 * Usage: node scripts/pwa-two-build-repro.mjs   (needs Playwright + Chromium)
 * Exit 0 when every scenario passes.
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bushido-pwa-'));
for (const v of ['v1', 'v2', 'v3', 'v4']) {
  process.stdout.write(`[pwa] building build-${v}…\n`);
  execSync(`npx vite build --outDir ${path.join(tmp, v)}`, {
    cwd: root,
    env: { ...process.env, BUSHIDO_BUILD_ID: `build-${v}` },
    stdio: 'pipe'
  });
}

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'x'))('playwright'));
}

const port = 4188; let cur = path.join(tmp, 'v1');
const ct = f => f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.json')?'application/json':f.endsWith('.svg')?'image/svg+xml':f.endsWith('.png')?'image/png':'application/octet-stream';
// Same response headers as the CDN (vercel.json), so a CSP that blocks the worker or the app fails here.
const hostRules = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).headers.map((r) => ({ re: new RegExp(`^${r.source}$`), headers: r.headers }));
const server = http.createServer((req,res)=>{
  const u = new URL(req.url,'http://x');
  for (const r of hostRules) if (r.re.test(u.pathname)) for (const h of r.headers) res.setHeader(h.key, h.value);
  if (u.pathname==='/__switch'){ cur = path.join(tmp, u.searchParams.get('to')); res.end('ok'); return; }
  if (u.pathname.startsWith('/api')){ res.writeHead(404,{'content-type':'application/json'}); res.end('{}'); return; }
  let p = path.join(cur, u.pathname);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { if (u.pathname.startsWith('/assets/')) { res.writeHead(404); res.end(); return;} p = path.join(cur,'index.html'); }
  const nc = /\.(html)$/.test(p) || u.pathname==='/sw.js' || u.pathname.endsWith('.json');
  res.writeHead(200,{'content-type':ct(p),'cache-control': u.pathname.startsWith('/assets/')?'public, max-age=31536000, immutable': nc?'no-cache, no-store, must-revalidate':'no-cache'});
  res.end(fs.readFileSync(p));
});
await new Promise((r) => server.listen(port, r));

const sw = to => fetch('http://localhost:4188/__switch?to='+to);
const browser = await chromium.launch();
const ctx = await browser.newContext({viewport:{width:390,height:844}, deviceScaleFactor:2});
const t0=Date.now(); const ts=()=>((Date.now()-t0)/1000).toFixed(1);
await ctx.addInitScript(()=>{ localStorage.setItem('bushido_onboarding_create_cycle_seen:guest','true'); });
let navs=0; let fails=0;
const hook = p => { p.on('console', m=>{ const t=m.text(); if(/\[PWA\]/.test(t)) console.log(ts(),'console:',t.slice(0,160)); }); p.on('load', ()=>{ navs++; console.log(ts(),'LOAD #'+navs); }); };
const st = (p) => p.evaluate(async()=>{ const ask=w=>w?new Promise(r=>{const ch=new MessageChannel(); ch.port1.onmessage=e=>r(e.data.version); w.postMessage({type:'CHECK_VERSION'},[ch.port2]); setTimeout(()=>r('?'),1000);}):null; const reg=await navigator.serviceWorker.getRegistration(); return {page:document.documentElement.dataset.bushidoBuild, ctrl:await ask(navigator.serviceWorker.controller), waiting:await ask(reg?.waiting), banner: document.querySelector('#app-update-banner')?.innerText?.replace(/\s+/g,' ')||null}; });
const expect = (label, cond, s) => { console.log(ts(), cond?'PASS':'FAIL', label, JSON.stringify(s)); if(!cond) fails++; };
const setHidden = (p, hidden) => p.evaluate(h=>{ Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>h?'hidden':'visible'}); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
const update = p => p.evaluate(async()=>{ const r=await navigator.serviceWorker.getRegistration(); await r.update(); });

let page = await ctx.newPage(); hook(page);
await page.goto('http://localhost:4188/');
await page.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:20000});
await page.waitForTimeout(3000);
let s = await st(page); expect('1 first install: v1, no extra reload', s.page==='build-v1' && s.ctrl==='build-v1' && navs===1, {...s,navs});

await sw('v2'); await update(page); await page.waitForTimeout(4000);
s = await st(page); expect('2 deploy v2 while visible: waits, no reload, no banner', s.page==='build-v1' && s.waiting==='build-v2' && !s.banner && navs===1, {...s,navs});

await page.evaluate(()=>{ const i=document.createElement('input'); i.id='probe'; i.style.cssText='position:fixed;top:0;left:0;z-index:99999'; document.body.appendChild(i); i.focus(); });
await setHidden(page,true); await page.waitForTimeout(4000);
s = await st(page); expect('3 hidden while typing: no reload', s.page==='build-v1' && navs===1, {...s,navs});
await setHidden(page,false);

await page.evaluate(()=>document.getElementById('probe').blur());
await page.evaluate(()=>{ const real=Date.now.bind(Date); Date.now=()=>real()+31*60*1000; });
await page.waitForTimeout(12000);
s = await st(page); expect('4 long visible session: fallback notice appears', !!s.banner, s);
await page.click('[data-testid=app-update-later]'); await page.waitForTimeout(12000);
s = await st(page); expect('5 «بعداً» hides it and it does not come back', !s.banner && navs===1, {...s,navs});

await setHidden(page,true); await page.waitForTimeout(5000);
s = await st(page); expect('6 app backgrounded + safe: silently on v2', s.page==='build-v2' && s.ctrl==='build-v2' && navs===2, {...s,navs});
await page.waitForTimeout(12000);
s = await st(page); expect('7 no further reloads or banner', navs===2 && !s.banner, {...s,navs});


// v3: modal open + hidden must not reload; then manual tap path
await sw('v3'); await update(page); await page.waitForTimeout(4000);
const opened = await page.evaluate(()=>{ const b=[...document.querySelectorAll('header button, button')].find(x=>/حساب|ورود|کاربر/.test(x.getAttribute('aria-label')||'')); b?.click(); return b?.getAttribute('aria-label')||null; });
await page.waitForTimeout(1500);
const locked = await page.evaluate(()=>document.body.style.overflow);
await setHidden(page,true); await page.waitForTimeout(4000);
s = await st(page); expect('9 modal open ('+opened+', body overflow='+locked+') + hidden: no reload', s.page==='build-v2' && navs===2 && locked==='hidden', {...s,navs});
await setHidden(page,false); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
await page.evaluate(()=>{ const real=Date.now.bind(Date); Date.now=()=>real()+62*60*1000; });
await page.waitForTimeout(12000);
s = await st(page); expect('10 notice for v3', !!s.banner, s);
await page.click('[data-testid=app-update-apply]'); await page.waitForTimeout(5000);
s = await st(page); expect('11 tap «بارگذاری دوباره»: on v3, notice gone', s.page==='build-v3' && s.ctrl==='build-v3' && !s.banner && navs===3, {...s,navs});
await page.waitForTimeout(12000);
s = await st(page); expect('12 notice does not come back', !s.banner && navs===3, {...s,navs});
// cold launch of the installed app after another deploy
await page.close(); navs = 0;
await sw('v4');
page = await ctx.newPage(); hook(page);
await page.goto('http://localhost:4188/'); await page.waitForTimeout(8000);
s = await st(page); expect('13 cold launch after deploy v4: new version at once, worker swapped, zero reloads', s.page==='build-v4' && s.ctrl==='build-v4' && !s.waiting && navs===1 && !s.banner, {...s,navs});
console.log('FAILS', fails); await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(fails ? 1 : 0);