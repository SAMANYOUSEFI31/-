import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildContentSecurityPolicy,
  PRODUCTION_PERMISSIONS_POLICY,
  productionSecurityHeaders,
  JSON_BODY_LIMIT,
  setSecurityHeaders
} from '../../server/middleware/security.js';
import { generateToken, verifyToken } from '../../server/config/security.js';
import type { Request, Response, NextFunction } from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

describe('Security: CSP and headers hardening', () => {
  it('vercel.json sends the same security headers for the page and files the CDN serves (ADR-044)', () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8')) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const rules = vercel.headers.filter((r) => r.headers.some((h) => h.key === 'Content-Security-Policy'));
    assert.equal(rules.length, 1);
    assert.deepEqual(Object.fromEntries(rules[0].headers.map((h) => [h.key, h.value])), productionSecurityHeaders());
    const source = new RegExp(`^${rules[0].source}$`);
    for (const p of ['/', '/index.html', '/sw.js', '/assets/a.js', '/icons/x.png', '/goals', '/apiary']) assert.ok(source.test(p), p);
    // API answers carry the server's own headers (it also has a staging profile).
    for (const p of ['/api', '/api/health']) assert.ok(!source.test(p), p);
  });

  it('production CSP drops script unsafe-inline and unsafe-eval', () => {
    const csp = buildContentSecurityPolicy('production');
    assert.match(csp, /script-src 'self'/);
    assert.equal(csp.includes("'unsafe-inline'"), true); // style residual only
    assert.equal(/script-src[^;]*'unsafe-inline'/.test(csp), false);
    assert.equal(csp.includes("'unsafe-eval'"), false);
    assert.match(csp, /object-src 'none'/);
    assert.match(csp, /base-uri 'self'/);
    assert.match(csp, /form-action 'self'/);
    assert.match(csp, /frame-ancestors 'self'/);
    assert.match(csp, /upgrade-insecure-requests/);
    assert.match(csp, /worker-src 'self'/);
    // Self-hosted fonts/styles only — no Google Fonts hosts
    assert.match(csp, /style-src 'self' 'unsafe-inline'/);
    assert.match(csp, /font-src 'self' data:/);
    assert.equal(csp.includes('fonts.googleapis.com'), false);
    assert.equal(csp.includes('fonts.gstatic.com'), false);
  });

  it('development CSP remains permissive for preview tooling', () => {
    const csp = buildContentSecurityPolicy('development');
    assert.match(csp, /script-src 'self' 'unsafe-inline' 'unsafe-eval'/);
    assert.match(csp, /frame-ancestors 'self' \*/);
    assert.match(csp, /font-src 'self' data:/);
    assert.equal(csp.includes('fonts.googleapis.com'), false);
    assert.equal(csp.includes('fonts.gstatic.com'), false);
  });

  it('index.html boot helpers are external (no inline script/style blocks)', () => {
    const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    assert.match(html, /href="\/boot-shell\.css"/);
    assert.match(html, /src="\/boot-shell\.js"/);
    assert.equal(/<script>(?!\s*<\/script>)/.test(html.replace(/<script type="module"[^>]*>[\s\S]*?<\/script>/g, '')), false);
    assert.equal(html.includes('<style>'), false);
    assert.equal(html.includes('fonts.googleapis.com'), false);
    assert.equal(html.includes('fonts.gstatic.com'), false);
    assert.ok(fs.existsSync(path.join(rootDir, 'public/boot-shell.js')));
    assert.ok(fs.existsSync(path.join(rootDir, 'public/boot-shell.css')));
  });

  it('setSecurityHeaders applies Permissions-Policy and COOP in production mode', () => {
    const originalAppEnv = process.env.APP_ENV;
    const originalAllow = process.env.ALLOW_TEST_SHORTCUTS;
    const originalJwt = process.env.JWT_SECRET;
    try {
      process.env.APP_ENV = 'production';
      process.env.ALLOW_TEST_SHORTCUTS = 'false';
      process.env.JWT_SECRET =
        process.env.JWT_SECRET || 'valid-production-jwt-secret-with-minimum-32-characters!';

      const headers: Record<string, string> = {};
      const req = {} as Request;
      const res = {
        setHeader(name: string, value: string) {
          headers[name.toLowerCase()] = value;
        },
        removeHeader() {}
      } as unknown as Response;

      let nextCalled = false;
      setSecurityHeaders(req, res, (() => {
        nextCalled = true;
      }) as NextFunction);

      assert.equal(nextCalled, true);
      assert.equal(headers['permissions-policy'], PRODUCTION_PERMISSIONS_POLICY);
      assert.equal(headers['cross-origin-opener-policy'], 'same-origin');
      assert.equal(headers['cross-origin-resource-policy'], 'same-origin');
      assert.equal(headers['x-frame-options'], 'SAMEORIGIN');
      assert.match(headers['content-security-policy'], /script-src 'self'/);
      assert.equal(/script-src[^;]*'unsafe-inline'/.test(headers['content-security-policy']), false);
    } finally {
      if (originalAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = originalAppEnv;
      if (originalAllow === undefined) delete process.env.ALLOW_TEST_SHORTCUTS;
      else process.env.ALLOW_TEST_SHORTCUTS = originalAllow;
      if (originalJwt === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = originalJwt;
    }
  });

  it('exports a bounded JSON body limit', () => {
    assert.equal(JSON_BODY_LIMIT, '256kb');
    const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
    assert.match(serverSrc, /express\.json\(\{\s*limit:\s*JSON_BODY_LIMIT\s*\}\)/);
  });

  it('JWT verify rejects tokens that are not HS256', () => {
    const originalAppEnv = process.env.APP_ENV;
    const originalJwt = process.env.JWT_SECRET;
    try {
      process.env.APP_ENV = 'test';
      process.env.JWT_SECRET = 'test-secret-for-hs256-lock';

      const token = generateToken({ userId: 'u1' }, '1h');
      const ok = verifyToken<{ userId: string }>(token);
      assert.ok(ok);
      assert.equal(ok!.userId, 'u1');

      // Craft a none-alg style payload — verifyToken must return null
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ userId: 'attacker' })).toString('base64url');
      const forged = `${header}.${payload}.`;
      assert.equal(verifyToken(forged), null);
    } finally {
      if (originalAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = originalAppEnv;
      if (originalJwt === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = originalJwt;
    }
  });
});
