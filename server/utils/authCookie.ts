import type { Request, Response } from 'express';
import { isProduction, isStaging } from '../config/security.js';

/** HttpOnly session cookie — Phase 1 dual-issue alongside JSON Bearer token. */
export const AUTH_COOKIE_NAME = 'bushido_session';

const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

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

/**
 * Prefer Authorization Bearer (offline replay / impersonation). Fall back to session cookie.
 * Never mix sources: if Bearer is present (even empty/invalid), cookie is ignored by callers
 * that only use the returned token when Bearer header exists — see extractAuthToken.
 */
export function extractAuthToken(req: Request): ExtractedAuthToken {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    return { token: token || null, source: 'bearer' };
  }

  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[AUTH_COOKIE_NAME]?.trim() || '';
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }

  return { token: null, source: null };
}

function cookieSecureFlag(): boolean {
  // Secure in public production and staging; leave off for local http:// development.
  return isProduction() || isStaging();
}

export function buildAuthCookieHeader(token: string): string {
  const parts = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SEVEN_DAYS_SECONDS}`,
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
