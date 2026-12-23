#!/usr/bin/env node
/**
 * Optional geometry / screenshot pass (D1).
 *
 * NOT part of `npm test` or default CI. Run locally:
 *
 *   npx --yes playwright@1.49.0 install chromium
 *   npm i -D playwright@1.49.0   # optional; script also works via npx cache
 *   ENABLE_QUICK_LOGIN=true npm run dev   # terminal A
 *   npm run screens                      # terminal B
 *
 * Output PNGs land in .screens/ (gitignored). The script reports:
 *   - icons whose vertical center is >1px from the first line box center
 *   - horizontal overflow (scrollWidth > clientWidth + 1)
 *   - touch targets < 44×44
 *   - text nodes clipped by overflow:hidden ancestors
 *
 * Exit: 0 always when Playwright is missing (prints skip); 1 on geometry failures
 * when Playwright ran; 2 on boot/config errors.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, '.screens');
const baseUrl = process.env.SCREENS_BASE_URL || 'http://127.0.0.1:3000';

const VIEWPORTS = [
  { name: '320x568', width: 320, height: 568 }, // overflow guard (D4)
  { name: '390x844', width: 390, height: 844 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '1280x800', width: 1280, height: 800 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
];

const ROUTES = [
  { id: 'battlefield', path: '/' },
  { id: 'command', path: '/dashboard' },
  { id: 'goals', path: '/goals' },
  { id: 'account', path: '/account' },
  { id: 'settings', path: '/settings' },
  { id: 'archives', path: '/archives' },
];

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    return null;
  }
}

function ensureServer() {
  try {
    const res = spawnSync('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}', baseUrl], {
      encoding: 'utf8',
    });
    return res.stdout.trim() === '200' || res.stdout.trim() === '304';
  } catch {
    return false;
  }
}

async function quickLogin(page) {
  // Prefer UI-less API login when the server exposes quick-login (dev).
  const result = await page.evaluate(async () => {
    try {
      const res = await fetch('/api/auth/quick-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'test_user' }),
      });
      if (!res.ok) return { ok: false, status: res.status };
      const data = await res.json();
      if (data?.token) {
        localStorage.setItem('bushido_auth_token', data.token);
        if (data.user) localStorage.setItem('bushido_auth_user', JSON.stringify(data.user));
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });
  return result;
}

async function measure(page) {
  return page.evaluate(() => {
    const reports = {
      iconMisalign: [],
      overflow: [],
      smallTargets: [],
      clippedText: [],
    };

    // Horizontal overflow on documentElement / body
    const docEl = document.documentElement;
    if (docEl.scrollWidth > docEl.clientWidth + 1) {
      reports.overflow.push({
        el: 'documentElement',
        scrollWidth: docEl.scrollWidth,
        clientWidth: docEl.clientWidth,
      });
    }

    // Touch targets
    const candidates = Array.from(
      document.querySelectorAll('button, a, [role="button"], input, select, textarea')
    );
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5) {
        reports.smallTargets.push({
          tag: el.tagName.toLowerCase(),
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          text: (el.textContent || '').trim().slice(0, 40),
        });
      }
    }

    // Icon vs first-line center — only when icon sits *beside* the label (principle 1).
    // Bottom-nav stacks icon above label by design; skip vertical stack pairs.
    const navIcons = Array.from(
      document.querySelectorAll(
        '[data-rail-item] svg, .bushido-nav-rail svg, .bushido-bottom-nav button svg'
      )
    );
    for (const svg of navIcons) {
      const btn = svg.closest('button') || svg.parentElement;
      if (!btn) continue;
      const label =
        btn.querySelector('span:not(.sr-only):not([aria-hidden])') ||
        Array.from(btn.querySelectorAll('span')).find((s) => (s.textContent || '').trim());
      if (!label) continue;
      const ir = svg.getBoundingClientRect();
      const lr = label.getBoundingClientRect();
      const iconCy = ir.top + ir.height / 2;
      const labelCy = lr.top + lr.height / 2;
      // Stacked (icon above/below label): centers diverge vertically by > half icon height
      if (Math.abs(iconCy - labelCy) > ir.height * 0.6) continue;
      const cs = getComputedStyle(label);
      const lh = parseFloat(cs.lineHeight) || lr.height;
      const firstLineCy = lr.top + Math.min(lh, lr.height) / 2;
      const delta = Math.abs(iconCy - firstLineCy);
      if (delta > 1) {
        reports.iconMisalign.push({
          delta: Math.round(delta * 10) / 10,
          label: (label.textContent || '').trim().slice(0, 32),
        });
      }
    }

    // Bottom nav: icons should share one horizontal baseline (centers within 1px)
    const bottomIcons = Array.from(
      document.querySelectorAll('.bushido-bottom-nav button svg')
    ).map((svg) => svg.getBoundingClientRect());
    if (bottomIcons.length >= 2) {
      const baseCy = bottomIcons[0].top + bottomIcons[0].height / 2;
      for (let i = 1; i < bottomIcons.length; i++) {
        const cy = bottomIcons[i].top + bottomIcons[i].height / 2;
        const delta = Math.abs(cy - baseCy);
        if (delta > 1) {
          reports.iconMisalign.push({
            delta: Math.round(delta * 10) / 10,
            label: `bottom-nav-icon-row#${i}`,
          });
        }
      }
    }

    // Text clipped by overflow:hidden
    const texts = Array.from(document.querySelectorAll('p, span, label, h1, h2, h3, li'));
    for (const el of texts.slice(0, 400)) {
      if (!(el.textContent || '').trim()) continue;
      let p = el.parentElement;
      let clipped = false;
      while (p && p !== document.body) {
        const cs = getComputedStyle(p);
        if (cs.overflow === 'hidden' || cs.overflowY === 'hidden' || cs.overflowX === 'hidden') {
          if (el.scrollHeight > p.clientHeight + 1 && p.clientHeight > 0) {
            clipped = true;
            break;
          }
        }
        p = p.parentElement;
      }
      if (clipped) {
        reports.clippedText.push((el.textContent || '').trim().slice(0, 48));
      }
    }

    // Cap noisy lists
    reports.smallTargets = reports.smallTargets.slice(0, 40);
    reports.clippedText = [...new Set(reports.clippedText)].slice(0, 20);
    return reports;
  });
}

async function main() {
  const pw = await loadPlaywright();
  if (!pw) {
    console.log(`screens: Playwright not installed — skipping.
Install locally:
  npm i -D playwright@1.49.0 && npx playwright install chromium
Then start the app (ENABLE_QUICK_LOGIN=true) and re-run: npm run screens`);
    process.exit(0);
  }

  if (!ensureServer()) {
    console.error(
      `screens: no server at ${baseUrl}. Start with ENABLE_QUICK_LOGIN=true npm run dev`
    );
    process.exit(2);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const { chromium } = pw;
  const browser = await chromium.launch({ headless: true });
  /** @type {string[]} */
  const failures = [];
  /** @type {import('playwright').BrowserContextOptions['storageState'] | undefined} */
  let storageState;

  try {
    // One quick-login for all viewports (avoids auth rate-limit across contexts).
    {
      const boot = await browser.newContext({ locale: 'fa-IR' });
      const page = await boot.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 60_000 });
      const login = await quickLogin(page);
      if (!login.ok) {
        console.warn(`screens: quick-login soft-fail (${JSON.stringify(login)}); continuing`);
      } else {
        await page.reload({ waitUntil: 'networkidle' });
        storageState = await boot.storageState();
        console.log('screens: quick-login OK (storage reused for all viewports)');
      }
      await boot.close();
    }

    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        locale: 'fa-IR',
        ...(storageState ? { storageState } : {}),
      });
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 60_000 });

      for (const route of ROUTES) {
        const url = new URL(route.path, baseUrl).toString();
        await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 });
        await page.waitForTimeout(400);
        const file = path.join(outDir, `${route.id}-${vp.name}.png`);
        await page.screenshot({ path: file, fullPage: true });
        const report = await measure(page);
        const prefix = `${route.id}@${vp.name}`;
        console.log(
          `screens: ${prefix} → ${path.relative(root, file)} | misalign=${report.iconMisalign.length} overflow=${report.overflow.length} small=${report.smallTargets.length} clipped=${report.clippedText.length}`
        );
        if (report.overflow.length) {
          failures.push(`${prefix}: horizontal overflow ${JSON.stringify(report.overflow[0])}`);
        }
        for (const m of report.iconMisalign) {
          failures.push(`${prefix}: icon misaligned by ${m.delta}px (${m.label})`);
        }
        // Touch targets + clipped text are reported but not hard-fail in D1 (ratchet later)
        if (report.smallTargets.length) {
          console.log(`  touch<44 sample: ${JSON.stringify(report.smallTargets.slice(0, 3))}`);
        }
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }

  if (failures.length) {
    console.error('screens: geometry failures:');
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`screens: OK — PNGs in ${path.relative(root, outDir)}/`);
  process.exit(0);
}

main().catch((err) => {
  console.error('screens: crashed', err);
  process.exit(2);
});
