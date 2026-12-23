#!/usr/bin/env node
/**
 * One-off desktop layout capture for BA-64 (before/after).
 * Viewports: 1024, 1280, 1440, 1920 — routes: battlefield, dashboard, goals, more, archives, profile.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const baseUrl = process.env.SCREENS_BASE_URL || 'http://127.0.0.1:3000';
const outDir = process.env.CAPTURE_OUT || path.join(root, '.screens/desktop-layout');
const tag = process.env.CAPTURE_TAG || 'shot';

const VIEWPORTS = [
  { name: '1024', width: 1024, height: 768 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
];

const ROUTES = [
  { id: 'battlefield', path: '/' },
  { id: 'command', path: '/dashboard' },
  { id: 'goals', path: '/goals' },
  { id: 'account', path: '/account' },
  { id: 'archives', path: '/archives' },
  { id: 'settings', path: '/settings' },
];

async function main() {
  const { chromium } = await import('playwright');
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  let storageState;

  {
    const boot = await browser.newContext({ locale: 'fa-IR' });
    const page = await boot.newPage();
    await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 60_000 });
    await page.evaluate(async () => {
      const res = await fetch('/api/auth/quick-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'test_user' }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.token) localStorage.setItem('bushido_auth_token', data.token);
      if (data?.user) localStorage.setItem('bushido_auth_user', JSON.stringify(data.user));
    });
    await page.reload({ waitUntil: 'networkidle' });
    // Dismiss auto-opened create-cycle modal so layout chrome is visible.
    const closeBtn = page.locator('button[aria-label="بستن"], button:has-text("انصراف")').first();
    try {
      if (await closeBtn.isVisible({ timeout: 2500 })) await closeBtn.click({ timeout: 3000 });
    } catch {
      /* ignore */
    }
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(400);
    storageState = await boot.storageState();
    await boot.close();
  }

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      locale: 'fa-IR',
      storageState,
    });
    const page = await context.newPage();
    for (const route of ROUTES) {
      await page.goto(new URL(route.path, baseUrl).toString(), {
        waitUntil: 'networkidle',
        timeout: 60_000,
      });
      await page.waitForTimeout(500);
      const file = path.join(outDir, `${tag}-${route.id}-${vp.name}.png`);
      await page.screenshot({ path: file, fullPage: false });
      console.log(`wrote ${path.relative(root, file)}`);
    }
    await context.close();
  }

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
