import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTH_COOKIE_NAME,
  parseCookieHeader,
  extractAuthToken,
  buildAuthCookieHeader,
  buildClearAuthCookieHeader,
  isCookieMutationOriginAllowed
} from '../../server/utils/authCookie.js';

describe('Security: session hardening phase 1 — auth cookies', () => {
  it('parses Cookie header values', () => {
    const parsed = parseCookieHeader(`${AUTH_COOKIE_NAME}=abc.def.ghi; other=1`);
    assert.equal(parsed[AUTH_COOKIE_NAME], 'abc.def.ghi');
    assert.equal(parsed.other, '1');
  });

  it('prefers Bearer over cookie when both are present', () => {
    const req = {
      headers: {
        authorization: 'Bearer bearer-token-value',
        cookie: `${AUTH_COOKIE_NAME}=cookie-token-value`
      }
    } as any;
    const extracted = extractAuthToken(req);
    assert.equal(extracted.source, 'bearer');
    assert.equal(extracted.token, 'bearer-token-value');
  });

  it('falls back to HttpOnly session cookie when Bearer is absent', () => {
    const req = {
      headers: {
        cookie: `${AUTH_COOKIE_NAME}=cookie-only-token`
      }
    } as any;
    const extracted = extractAuthToken(req);
    assert.equal(extracted.source, 'cookie');
    assert.equal(extracted.token, 'cookie-only-token');
  });

  it('builds HttpOnly SameSite=Strict session cookie without exposing token to JS flags', () => {
    const header = buildAuthCookieHeader('jwt.token.value');
    assert.match(header, new RegExp(`^${AUTH_COOKIE_NAME}=`));
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Strict/);
    assert.match(header, /Path=\//);
    assert.match(header, /Max-Age=\d+/);
  });

  it('builds a clearing cookie with Max-Age=0', () => {
    const header = buildClearAuthCookieHeader();
    assert.match(header, /Max-Age=0/);
    assert.match(header, /HttpOnly/);
  });

  it('rejects cross-origin cookie mutations without matching Origin', () => {
    const req = {
      method: 'POST',
      headers: {
        host: 'app.example.com',
        origin: 'https://evil.example'
      }
    } as any;
    assert.equal(isCookieMutationOriginAllowed(req), false);
  });

  it('allows same-host Origin for cookie mutations', () => {
    const req = {
      method: 'PUT',
      headers: {
        host: 'app.example.com',
        origin: 'https://app.example.com'
      }
    } as any;
    assert.equal(isCookieMutationOriginAllowed(req), true);
  });

  it('allows safe methods without Origin for cookie auth', () => {
    const req = {
      method: 'GET',
      headers: {
        host: 'app.example.com'
      }
    } as any;
    assert.equal(isCookieMutationOriginAllowed(req), true);
  });
});

describe('Security: session hardening phase 1 — client token store', () => {
  const store: Record<string, string> = {};
  const sessionStore: Record<string, string> = {};

  beforeEach(async () => {
    for (const key of Object.keys(store)) delete store[key];
    for (const key of Object.keys(sessionStore)) delete sessionStore[key];

    (globalThis as any).localStorage = {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => {
        store[k] = String(v);
      },
      removeItem: (k: string) => {
        delete store[k];
      }
    };
    (globalThis as any).sessionStorage = {
      getItem: (k: string) => (k in sessionStore ? sessionStore[k] : null),
      setItem: (k: string, v: string) => {
        sessionStore[k] = String(v);
      },
      removeItem: (k: string) => {
        delete sessionStore[k];
      }
    };
    (globalThis as any).window = {
      localStorage: (globalThis as any).localStorage,
      sessionStorage: (globalThis as any).sessionStorage
    };

    // Re-import module fresh so memory cache resets with storage mocks
    const modPath = '../../src/shared/auth/sessionTokenStore.ts';
    // Dynamic import cache bust via query not available; use reset helper after import.
    const session = await import(modPath);
    session.resetSessionTokenMemoryForTests();
  });

  it('migrates legacy localStorage token to sessionStorage without dropping it', async () => {
    store['bushido_auth_token'] = 'legacy-jwt-token';
    const session = await import('../../src/shared/auth/sessionTokenStore.ts');
    session.resetSessionTokenMemoryForTests();

    const token = session.readSessionToken();
    assert.equal(token, 'legacy-jwt-token');
    assert.equal(sessionStore['bushido_auth_token'], 'legacy-jwt-token');
    assert.equal(store['bushido_auth_token'], undefined);
  });

  it('writeSessionToken never persists to localStorage', async () => {
    const session = await import('../../src/shared/auth/sessionTokenStore.ts');
    session.resetSessionTokenMemoryForTests();
    session.writeSessionToken('fresh-jwt');
    assert.equal(sessionStore['bushido_auth_token'], 'fresh-jwt');
    assert.equal(store['bushido_auth_token'], undefined);
    assert.equal(session.readSessionToken(), 'fresh-jwt');
  });

  it('clearSessionToken wipes memory, session, and legacy local', async () => {
    const session = await import('../../src/shared/auth/sessionTokenStore.ts');
    session.resetSessionTokenMemoryForTests();
    store['bushido_auth_token'] = 'should-go';
    sessionStore['bushido_auth_token'] = 'should-go-too';
    session.writeSessionToken('active');
    session.clearSessionToken();
    const locations = session.getSessionTokenStorageLocations();
    assert.equal(locations.memory, null);
    assert.equal(locations.sessionStorage, null);
    assert.equal(locations.localStorage, null);
  });
});
