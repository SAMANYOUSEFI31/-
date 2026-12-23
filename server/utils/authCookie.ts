import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ADMIN_SESSION_SECONDS, isProduction, isStaging } from '../config/security.js';

/** HttpOnly session cookie: keeps the account open after the app is closed (ADR-051 §3). */
export const AUTH_COOKIE_NAME = 'bushido_session';

/**
 * What an app opened without a tab token sends as its Bearer: «use the session cookie, if it is
 * still this account's». The id stops a tab of one account from writing into another account that
 * signed in later on the same browser.
 */
export const DEVICE_SESSION_PREFIX = 'device:';

/** Unverified read, only to compare the owner; the token itself is verified by the middleware. */
function tokenOwner(token: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    return typeof payload?.userId === 'string' ? payload.userId : null;
  } catch {
    return null;
  }
}

export type AuthTokenSource = 'bearer' | 'cookie';

export interface ExtractedAuthToken {
  token: string | null;
  source: AuthTokenSource | null;
}

/**
 * Minimal Cookie header parser (no dependency). Values are URI-decoded when possible.
 */
export function parseCookieHeader(header: unknown): Record<string, string> {
  const raw = Array.isArray(header) ? header.join(';') : typeof header === 'string' ? header : '';
  if (!raw.trim()) return {};

  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (!key) continue;
    let value = part.slice(idx + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      // keep raw value
    }
    out[key] = value;
  }
  return out;
}

export function readSessionCookie(req: Request): string | null {
  return parseCookieHeader(req.headers.cookie)[AUTH_COOKIE_NAME]?.trim() || null;
}

/**
 * Prefer Authorization Bearer (offline replay / impersonation). Fall back to session cookie, also
 * when the Bearer is a device marker (`device:<userId>`); then the cookie must be that account's.
 * Never mix sources: if Bearer is present (even empty/invalid), cookie is ignored by callers
 * that only use the returned token when Bearer header exists — see extractAuthToken.
 */
export function extractAuthToken(req: Request): ExtractedAuthToken {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token.startsWith(DEVICE_SESSION_PREFIX)) return { token: token || null, source: 'bearer' };
    const owner = token.slice(DEVICE_SESSION_PREFIX.length);
    const deviceToken = readSessionCookie(req);
    const matches = Boolean(owner && deviceToken && tokenOwner(deviceToken) === owner);
    return { token: matches ? deviceToken : null, source: 'cookie' };
  }

  const cookieToken = readSessionCookie(req);
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }

  return { token: null, source: null };
}

function cookieSecureFlag(): boolean {
  // Secure in public production and staging; leave off for local http:// development.
  return isProduction() || isStaging();
}

/** The cookie lives exactly as long as the token in it. */
function secondsLeft(token: string): number {
  const exp = Number((jwt.decode(token) as { exp?: number } | null)?.exp);
  return Number.isFinite(exp) ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : ADMIN_SESSION_SECONDS;
}

export function buildAuthCookieHeader(token: string): string {
  const parts = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${secondsLeft(token)}`,
    'HttpOnly',
    'SameSite=Strict'
  ];
  if (cookieSecureFlag()) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearAuthCookieHeader(): string {
  const parts = [
    `${AUTH_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Strict'
  ];
  if (cookieSecureFlag()) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function setAuthCookie(res: Response, token: string): void {
  if (!token || typeof token !== 'string') return;
  res.setHeader('Set-Cookie', buildAuthCookieHeader(token));
}

export function clearAuthCookie(res: Response): void {
  res.setHeader('Set-Cookie', buildClearAuthCookieHeader());
}

/**
 * CSRF mitigation for cookie-authenticated mutating requests.
 * Bearer-authenticated requests are exempt (custom header is not auto-sent cross-site).
 */
export function isCookieMutationOriginAllowed(req: Request): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const host = String(req.headers.host || '').trim().toLowerCase();
  if (!host) return false;

  const allowed = new Set<string>();
  allowed.add(`https://${host}`);
  allowed.add(`http://${host}`);
  // Behind a proxy `host` can be internal. A cross-site page cannot set this header (no CORS here).
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
  if (forwardedHost) allowed.add(`https://${forwardedHost}`);

  const configured = process.env.APP_ORIGIN || process.env.ALLOWED_ORIGINS || '';
  for (const part of configured.split(',')) {
    const origin = part.trim().replace(/\/$/, '');
    if (origin) allowed.add(origin);
  }

  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (originHeader) {
    return allowed.has(originHeader.replace(/\/$/, ''));
  }

  const referer = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      return allowed.has(refOrigin);
    } catch {
      return false;
    }
  }

  // Same-site navigations sometimes omit Origin/Referer; fail closed for cookie auth.
  return false;
}
