import type { Request, Response } from 'express';
import type { DBUser } from '../db/base.js';
import { isMasterUser } from '../db/users.js';
import { ADMIN_SESSION_SECONDS, SESSION_SECONDS, SUPER_ADMIN_PHONE, generateToken, isSuperAdminIdentifier, verifyToken } from '../config/security.js';
import { normalizePhoneNumber } from './phone.js';
import { readSessionCookie, setAuthCookie } from './authCookie.js';

/** The configured owner number, whether or not its account exists yet. */
export function isOwnerPhone(phoneNumber: string | null | undefined): boolean {
  if (!phoneNumber) return false;
  return isSuperAdminIdentifier(phoneNumber) || phoneNumber === normalizePhoneNumber(SUPER_ADMIN_PHONE);
}

/** Every account the admin panel opens for. */
export function isAdminAccount(user: DBUser): boolean {
  return Boolean(user.isAdmin) || isMasterUser(user) || isOwnerPhone(user.phoneNumber);
}

/** The one place a session starts: the token for this tab and the cookie for this device. */
export function startSession(res: Response, user: DBUser): string {
  const token = generateToken(
    {
      userId: user.id,
      email: user.email,
      phoneNumber: user.phoneNumber,
      isAdmin: Boolean(user.isAdmin),
      tokenVersion: user.tokenVersion ?? 0
    },
    isAdminAccount(user) ? ADMIN_SESSION_SECONDS : SESSION_SECONDS
  );
  setAuthCookie(res, token);
  return token;
}

const RENEW_AFTER_SECONDS = 24 * 60 * 60;

/**
 * Whoever keeps coming back stays signed in: a device cookie older than a day is replaced by a
 * fresh one. Never for admins, and never for a cookie that is revoked or belongs to another account.
 */
export function renewDeviceSession(req: Request, res: Response, user: DBUser): void {
  if (isAdminAccount(user)) return;
  const cookie = readSessionCookie(req);
  const session = cookie
    ? verifyToken<{ userId?: string; iat?: number; tokenVersion?: number; isImpersonated?: boolean }>(cookie)
    : null;
  if (!session || session.userId !== user.id || session.isImpersonated) return;
  if ((session.tokenVersion ?? 0) < (user.tokenVersion ?? 0)) return;
  if (Date.now() / 1000 - (session.iat ?? 0) < RENEW_AFTER_SECONDS) return;
  startSession(res, user);
}
