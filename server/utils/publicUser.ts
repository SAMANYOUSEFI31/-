import type { DBUser } from '../db/base.js';

/**
 * Safe client-facing user projection.
 * Never expose credential material (passwordHash) or other server-only secrets.
 */
export type PublicUser = Omit<DBUser, 'passwordHash'> & {
  passwordHash?: never;
  isSuperAdmin?: boolean;
};

const SENSITIVE_USER_KEYS = ['passwordHash'] as const;

/**
 * Strip credential and other non-public fields from a user record before
 * sending it over any API response (auth, profile, admin, payment, etc.).
 */
export function toPublicUser<T extends Record<string, unknown> | DBUser | null | undefined>(
  user: T,
  extras?: { isSuperAdmin?: boolean }
): T extends null | undefined ? null : PublicUser {
  if (!user || typeof user !== 'object') {
    return null as T extends null | undefined ? null : PublicUser;
  }

  const clone: Record<string, unknown> = { ...(user as Record<string, unknown>) };
  for (const key of SENSITIVE_USER_KEYS) {
    delete clone[key];
  }

  if (extras && typeof extras.isSuperAdmin === 'boolean') {
    clone.isSuperAdmin = extras.isSuperAdmin;
  }

  return clone as T extends null | undefined ? null : PublicUser;
}

/**
 * Map an array of users to public projections (admin listings).
 */
export function toPublicUsers<T extends Record<string, unknown> | DBUser>(
  users: T[],
  mapExtras?: (user: T) => { isSuperAdmin?: boolean } | undefined
): PublicUser[] {
  return users.map((user) => toPublicUser(user, mapExtras?.(user)));
}

/** The pass fields the client copies into its profile (server-owned; resolveOfferStatus reads them). */
export function publicPassFields(user: Partial<DBUser> | null | undefined) {
  return {
    passPlanId: user?.passPlanId ?? null,
    passExpiresAt: user?.passExpiresAt ?? null,
    passPausedAt: user?.passPausedAt ?? null,
    passLastPauseAt: user?.passLastPauseAt ?? null,
    freeSeasonEndsOn: user?.freeSeasonEndsOn ?? null,
  };
}
