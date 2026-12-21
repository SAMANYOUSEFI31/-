import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  DBUser,
  seedUserData,
  newEntityId,
} from './base';
import {
  SUPER_ADMIN_PHONE,
  SUPER_ADMIN_EMAIL,
  isSuperAdminIdentifier,
  allowTestShortcuts
} from '../config/security.js';
import { normalizePhoneNumber } from '../utils/phone';
import { DEFAULT_NIGHT_OWL_CUTOFF_HOUR } from '../../shared/utils/dateUtils.js';
import { applyPassPurchase } from '../../shared/offer/entitlement.js';

export function normalizeIdentifier(val: string): string {
  if (!val) return '';
  // Convert Persian/Arabic digits to English digits
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let res = val.trim().toLowerCase();
  for (let i = 0; i < 10; i++) {
    res = res.replace(new RegExp(persianDigits[i], 'g'), String(i));
    res = res.replace(new RegExp(arabicDigits[i], 'g'), String(i));
  }
  return res;
}

/**
 * Super Admin = the configured master phone/email OR the fixed master id. One predicate for both
 * shields (updateUser, adminUpdateUser) so they cannot drift apart.
 */
export function isMasterUser(user: Pick<DBUser, 'id' | 'phoneNumber' | 'email'> | null | undefined): boolean {
  if (!user) return false;
  return (
    user.id === 'admin-master-001' ||
    isSuperAdminIdentifier(user.phoneNumber) ||
    isSuperAdminIdentifier(user.email)
  );
}

function toIsoOrNull(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'string' ? value : null;
}

/** Pass date columns are DateTime in Prisma; ISO strings in DBUser. */
export const PASS_DATE_FIELDS = ['passExpiresAt', 'passPausedAt', 'passLastPauseAt'] as const;

export function toPrismaPassDates<T extends Record<string, any>>(payload: T): T {
  const next: any = { ...payload };
  for (const key of PASS_DATE_FIELDS) {
    if (typeof next[key] === 'string') next[key] = new Date(next[key]);
  }
  return next;
}

/** The one Prisma → DBUser mapper (users and the payment transaction share it). */
export function mapPrismaUser(user: any): DBUser {
  if (!user) return user;
  return {
    ...user,
    name: user.name ?? null,
    email: user.email ?? null,
    phoneNumber: user.phoneNumber ?? null,
    passwordHash: user.passwordHash ?? null,
    isAdmin: Boolean(user.isAdmin),
    paymentRefId: user.paymentRefId ?? null,
    nightOwlCutoffHour: user.nightOwlCutoffHour ?? DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
    accentTheme: user.accentTheme ?? 'amber',
    tokenVersion: user.tokenVersion !== undefined && user.tokenVersion !== null ? user.tokenVersion : 0,
    analyticsOptOut: Boolean(user.analyticsOptOut),
    datasetGeneration: typeof user.datasetGeneration === 'number' ? user.datasetGeneration : 1,
    passPlanId: user.passPlanId ?? null,
    passExpiresAt: toIsoOrNull(user.passExpiresAt),
    passPausedAt: toIsoOrNull(user.passPausedAt),
    passLastPauseAt: toIsoOrNull(user.passLastPauseAt),
    freeSeasonEndsOn: user.freeSeasonEndsOn ?? null,
    createdAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : user.createdAt,
    updatedAt: user.updatedAt instanceof Date ? user.updatedAt.toISOString() : user.updatedAt
  };
}

export async function findUserById(id: string): Promise<DBUser | null> {
  // Fail-closed (docs/current/architecture.md §4): when PostgreSQL is the active source it is the
  // only source. A Prisma error propagates; a miss is a miss (never a memoryStore lookup).
  if (isPrismaAvailable && prisma) {
    const user = await prisma.user.findUnique({
      where: { id }
    });
    return user ? mapPrismaUser(user) : null;
  }

  const found = memoryStore.users.find(u => u.id === id);
  return found || null;
}

export async function findUserByPhoneNumber(phone: string): Promise<DBUser | null> {
  const canonicalPhone = normalizePhoneNumber(phone);
  if (!canonicalPhone) return null;

  if (isPrismaAvailable && prisma) {
    const user = await prisma.user.findFirst({
      where: { phoneNumber: canonicalPhone }
    });
    return user ? mapPrismaUser(user) : null;
  }

  const found = memoryStore.users.find(u => {
    if (!u.phoneNumber) return false;
    const uPhoneNorm = normalizePhoneNumber(u.phoneNumber);
    return uPhoneNorm === canonicalPhone || u.phoneNumber === canonicalPhone;
  });

  return found || null;
}

export async function findUserByIdentifier(identifier: string): Promise<DBUser | null> {
  const canonicalPhone = normalizePhoneNumber(identifier);
  if (canonicalPhone) {
    const byPhone = await findUserByPhoneNumber(canonicalPhone);
    if (byPhone) return byPhone;
  }

  const normalized = normalizeIdentifier(identifier);
  
  if (isPrismaAvailable && prisma) {
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: normalized, mode: 'insensitive' } },
          { phoneNumber: normalized }
        ]
      }
    });
    return user ? mapPrismaUser(user) : null;
  }

  const found = memoryStore.users.find(
    u => (u.email && u.email.toLowerCase() === normalized) || (u.phoneNumber && u.phoneNumber === normalized)
  );
  return found || null;
}

export async function createUser(data: {
  email?: string;
  phoneNumber?: string;
  name?: string;
  passwordHash?: string;
  isAdmin?: boolean;
  tokenVersion?: number;
  withStarterCycle?: boolean;
}): Promise<DBUser> {
  const now = new Date().toISOString();
  const id = newEntityId('user');

  const cleanEmail = data.email ? normalizeIdentifier(data.email) : undefined;
  const cleanPhone = data.phoneNumber ? normalizeIdentifier(data.phoneNumber) : undefined;

  const prismaActive = Boolean(isPrismaAvailable && prisma);

  // Enforce unique phone / email in the memory store (PostgreSQL enforces its own unique indexes)
  if (!prismaActive && cleanPhone) {
    const existingPhone = memoryStore.users.find(u => u.phoneNumber === cleanPhone);
    if (existingPhone) {
      const err: any = new Error(`User with phone ${cleanPhone} already exists`);
      err.code = 'P2002';
      throw err;
    }
  }
  if (!prismaActive && cleanEmail) {
    const existingEmail = memoryStore.users.find(u => u.email === cleanEmail);
    if (existingEmail) {
      const err: any = new Error(`User with email ${cleanEmail} already exists`);
      err.code = 'P2002';
      throw err;
    }
  }

  const isMasterAccount = isSuperAdminIdentifier(cleanEmail) || isSuperAdminIdentifier(cleanPhone);
  const isFirstUser = prismaActive ? false : memoryStore.users.length === 0;
  const isAdmin = isMasterAccount ? true : (data.isAdmin !== undefined ? data.isAdmin : (allowTestShortcuts() ? isFirstUser : false));

  const newUser: DBUser = {
    id: isMasterAccount ? 'admin-master-001' : id,
    email: cleanEmail || null,
    phoneNumber: cleanPhone || null,
    name: data.name || (cleanPhone ? `کاربر ${cleanPhone.slice(-4)}` : (cleanEmail ? cleanEmail.split('@')[0] : 'سامورایی دیسیپلین')),
    passwordHash: data.passwordHash || null,
    isAdmin,
    tokenVersion: data.tokenVersion !== undefined && data.tokenVersion !== null ? data.tokenVersion : 0,
    nightOwlCutoffHour: DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
    accentTheme: 'amber',
    analyticsOptOut: false,
    datasetGeneration: 1,
    passPlanId: null,
    passExpiresAt: null,
    passPausedAt: null,
    passLastPauseAt: null,
    freeSeasonEndsOn: null,
    paymentRefId: null,
    createdAt: now,
    updatedAt: now
  };

  if (prismaActive) {
    // A Prisma error (including P2002 unique conflict) propagates; never a silent memory copy.
    const created = await prisma.user.create({
      data: {
        id: newUser.id,
        email: newUser.email,
        phoneNumber: newUser.phoneNumber,
        name: newUser.name,
        passwordHash: newUser.passwordHash,
        isAdmin: newUser.isAdmin,
        tokenVersion: newUser.tokenVersion,
        nightOwlCutoffHour: newUser.nightOwlCutoffHour,
        accentTheme: newUser.accentTheme,
        datasetGeneration: 1,
        paymentRefId: newUser.paymentRefId
      }
    });
    return mapPrismaUser(created);
  }

  memoryStore.users.push(newUser);

  // Seed starter cycle and logs only if explicitly requested (e.g. initial demo setup)
  if (data.withStarterCycle) {
    const seed = seedUserData(newUser.id);
    memoryStore.cycles.push(seed.cycle);
    memoryStore.dailyLogs.push(...seed.logs);
  }

  return newUser;
}

export async function updateUser(
  id: string,
  data: Partial<Omit<DBUser, 'id' | 'createdAt'>>
): Promise<DBUser | null> {
  const now = new Date().toISOString();
  const prismaActive = Boolean(isPrismaAvailable && prisma);
  const idx = prismaActive ? -1 : memoryStore.users.findIndex(u => u.id === id);
  // Read the user from the ACTIVE source: with PostgreSQL on, memoryStore is empty and the
  // Super Admin shield below would silently never apply (architecture.md §4 item 3).
  const existingUser: DBUser | null = prismaActive
    ? await findUserById(id)
    : (idx !== -1 ? memoryStore.users[idx] : null);

  // Super Admin security shield: prevent revoking admin status
  const isMaster = isMasterUser(existingUser);
  const safeData: any = { ...data };
  if (isMaster) {
    safeData.isAdmin = true;
  }

  // Hardened Identity & Creation Immutability:
  // Explicitly prevent mutation of id, userId, or createdAt under all circumstances
  delete safeData.id;
  delete safeData.userId;
  delete safeData.createdAt;

  if (prismaActive) {
    if (!existingUser) return null;
    const prismaUpdatePayload: any = toPrismaPassDates({ ...safeData, updatedAt: new Date() });

    const updated = await prisma.user.update({
      where: { id },
      data: prismaUpdatePayload
    });
    return mapPrismaUser(updated);
  }

  if (!existingUser) return null;

  memoryStore.users[idx] = {
    ...memoryStore.users[idx],
    ...safeData,
    id: existingUser.id,
    createdAt: existingUser.createdAt,
    updatedAt: now
  };

  return memoryStore.users[idx];
}

function purgeUserOwnedCollections(id: string) {
  if (Array.isArray(memoryStore.productEvents)) {
    memoryStore.productEvents = memoryStore.productEvents.filter((e) => e.userId !== id);
  }
  if (Array.isArray(memoryStore.reviews)) {
    memoryStore.reviews = memoryStore.reviews.filter((r) => r.userId !== id);
  }
  if (Array.isArray(memoryStore.goalHabitLinks)) {
    memoryStore.goalHabitLinks = memoryStore.goalHabitLinks.filter((l) => l.userId !== id);
  }
  if (Array.isArray(memoryStore.goalPillarLinks)) {
    memoryStore.goalPillarLinks = memoryStore.goalPillarLinks.filter((l) => l.userId !== id);
  }
  if (Array.isArray(memoryStore.goalCheckins)) {
    memoryStore.goalCheckins = memoryStore.goalCheckins.filter((c) => c.userId !== id);
  }
  if (Array.isArray(memoryStore.goalHabits)) {
    memoryStore.goalHabits = memoryStore.goalHabits.filter((h) => h.userId !== id);
  }
  if (Array.isArray(memoryStore.goals)) {
    memoryStore.goals = memoryStore.goals.filter((g) => g.userId !== id);
  }
  if (Array.isArray(memoryStore.dailyLogs)) {
    memoryStore.dailyLogs = memoryStore.dailyLogs.filter((l) => l.userId !== id);
  }
  if (Array.isArray(memoryStore.cycles)) {
    memoryStore.cycles = memoryStore.cycles.filter((c) => c.userId !== id);
  }
}

export async function deleteUser(id: string): Promise<boolean> {
  if (isPrismaAvailable && prisma) {
    // Errors propagate: reporting "deleted" after a failed PostgreSQL delete would be a lie.
    await prisma.user.delete({ where: { id } });
    return true;
  }

  const prevLen = memoryStore.users.length;
  memoryStore.users = memoryStore.users.filter(u => u.id !== id);
  purgeUserOwnedCollections(id);
  return memoryStore.users.length < prevLen;
}

// -------------------------------------------------------------
// Admin Portal User Management
// -------------------------------------------------------------
export async function adminGetAllUsers(): Promise<DBUser[]> {
  if (isPrismaAvailable && prisma) {
    const list = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' }
    });
    return list.map(mapPrismaUser);
  }

  return [...memoryStore.users].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function adminUpdateUser(
  userId: string,
  data: {
    name?: string;
    isAdmin?: boolean;
    /** Add this many days to the Cycle Pass (same rule as a purchase, ADR-040). */
    grantPassDays?: number;
    /** End the pass now (records stay; only new seasons/goals need a pass again). */
    revokePass?: boolean;
  }
): Promise<DBUser | null> {
  const targetUser = await findUserById(userId);
  if (!targetUser) return null;

  // Super Admin security shield
  const isMaster = isMasterUser(targetUser);
  if (isMaster && data.isAdmin === false) {
    throw new Error('حساب مالک و فرمانده ارشد سیستم غیرقابل تنزل یا لغو دسترسی است.');
  }

  const updatePayload: Partial<DBUser> = { updatedAt: new Date().toISOString() };
  if (typeof data.name === 'string') updatePayload.name = data.name;
  if (isMaster) {
    updatePayload.isAdmin = true;
  } else if (data.isAdmin !== undefined) {
    updatePayload.isAdmin = data.isAdmin;
  }

  if (data.revokePass) {
    Object.assign(updatePayload, { passExpiresAt: new Date().toISOString(), passPausedAt: null });
  } else if (typeof data.grantPassDays === 'number' && data.grantPassDays > 0) {
    Object.assign(
      updatePayload,
      applyPassPurchase(targetUser, targetUser.passPlanId || 'cycle_pass_90d', data.grantPassDays)
    );
  }

  return updateUser(userId, updatePayload);
}

export async function adminCreateTestUser(data: {
  name: string;
  email?: string;
  phoneNumber?: string;
  identifier?: string;
  isAdmin?: boolean;
}): Promise<DBUser> {
  const rawId = data.email || data.phoneNumber || data.identifier || '';
  const cleanId = normalizeIdentifier(rawId);
  const isEmail = cleanId.includes('@');

  const user = await createUser({
    name: data.name,
    email: data.email ? normalizeIdentifier(data.email) : (isEmail ? cleanId : undefined),
    phoneNumber: data.phoneNumber ? normalizeIdentifier(data.phoneNumber) : (!isEmail && cleanId ? cleanId : undefined),
    isAdmin: data.isAdmin,
  });

  return user;
}

/**
 * Claim the free first season for a season ending on `endsOn` (ADR-040). Atomic: only an
 * unused free season is claimed, so two concurrent creates cannot both take it.
 */
export async function claimFreeSeason(userId: string, endsOn: string): Promise<boolean> {
  if (isPrismaAvailable && prisma) {
    const result = await prisma.user.updateMany({
      where: { id: userId, freeSeasonEndsOn: null },
      data: { freeSeasonEndsOn: endsOn },
    });
    return result.count === 1;
  }
  const user = memoryStore.users.find((u) => u.id === userId);
  if (!user || user.freeSeasonEndsOn) return false;
  user.freeSeasonEndsOn = endsOn;
  return true;
}

/** Undo a claim whose season was not created (only the same claim is released). */
export async function releaseFreeSeason(userId: string, endsOn: string): Promise<void> {
  if (isPrismaAvailable && prisma) {
    await prisma.user.updateMany({
      where: { id: userId, freeSeasonEndsOn: endsOn },
      data: { freeSeasonEndsOn: null },
    });
    return;
  }
  const user = memoryStore.users.find((u) => u.id === userId);
  if (user && user.freeSeasonEndsOn === endsOn) user.freeSeasonEndsOn = null;
}
