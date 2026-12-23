/**
 * Account deletion (wave 2.3). Training rows cascade with the user.
 * Subscription rows are financial records: detach and anonymize, do not cascade-delete.
 */
import { prisma, isPrismaAvailable, memoryStore } from './base.js';
import { findUserById, isMasterUser } from './users.js';
import { verifyPassword } from '../config/security.js';
import { verifyOtpChallenge } from '../otp/index.js';

export type DeleteAccountInput = {
  userId: string;
  password?: string;
  otpCode?: string;
  isImpersonated?: boolean;
};

export type DeleteAccountResult =
  | { ok: true }
  | { ok: false; status: number; code: string; messageFa: string };

async function reauthenticate(userId: string, password?: string, otpCode?: string): Promise<boolean> {
  const user = await findUserById(userId);
  if (!user) return false;
  if (typeof password === 'string' && password.length > 0) {
    return verifyPassword(password, user.passwordHash);
  }
  if (typeof otpCode === 'string' && otpCode.length > 0 && user.phoneNumber) {
    const verified = await verifyOtpChallenge({
      phoneNumber: user.phoneNumber,
      purpose: 'ACCOUNT_DELETION',
      code: otpCode,
      consume: true,
    });
    return verified.success === true;
  }
  return false;
}

export async function deleteUserAccount(input: DeleteAccountInput): Promise<DeleteAccountResult> {
  if (input.isImpersonated) {
    return {
      ok: false,
      status: 403,
      code: 'IMPERSONATION_DELETION_FORBIDDEN',
      messageFa: 'حذف حساب در نشست شبیه‌سازی‌شده مجاز نیست.',
    };
  }

  const user = await findUserById(input.userId);
  if (!user) {
    return { ok: false, status: 404, code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' };
  }
  if (isMasterUser(user) || user.isAdmin) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_SUPER_ADMIN_IMMUTABLE',
      messageFa: 'حساب مدیریت ارشد از این مسیر حذف نمی‌شود.',
    };
  }

  const authed = await reauthenticate(input.userId, input.password, input.otpCode);
  if (!authed) {
    return {
      ok: false,
      status: 401,
      code: 'REAUTH_REQUIRED',
      messageFa: 'برای حذف حساب باید رمز یا کد تأیید دوباره وارد شود.',
    };
  }

  if (isPrismaAvailable && prisma) {
    await prisma.$transaction(async (tx: any) => {
      await tx.subscription.updateMany({
        where: { userId: input.userId },
        data: {
          userId: null,
          cardPan: null,
          description: null,
          anonymizedAt: new Date(),
        },
      });
      // Sign-up and reset codes carry the phone number without a userId, so the cascade misses them.
      if (user.phoneNumber) await tx.otpCode.deleteMany({ where: { identifier: user.phoneNumber } });
      await tx.user.delete({ where: { id: input.userId } });
    });
    return { ok: true };
  }

  const now = new Date().toISOString();
  for (const sub of memoryStore.subscriptions) {
    if (sub.userId === input.userId) {
      sub.userId = null;
      sub.cardPan = null;
      sub.description = null;
      sub.anonymizedAt = now;
    }
  }
  memoryStore.users = memoryStore.users.filter((u) => u.id !== input.userId);
  const wipe = <T extends { userId?: string | null }>(rows: T[]) =>
    rows.filter((row) => row.userId !== input.userId);
  memoryStore.cycles = wipe(memoryStore.cycles);
  memoryStore.dailyLogs = wipe(memoryStore.dailyLogs);
  memoryStore.otpCodes = memoryStore.otpCodes.filter(
    (o) => o.userId !== input.userId && (!user.phoneNumber || o.identifier !== user.phoneNumber)
  );
  memoryStore.bootcampProgress = wipe(memoryStore.bootcampProgress as Array<{ userId?: string | null }>) as typeof memoryStore.bootcampProgress;
  memoryStore.productEvents = memoryStore.productEvents.filter((e) => e.userId !== input.userId);
  memoryStore.reviews = wipe(memoryStore.reviews as Array<{ userId?: string | null }>) as typeof memoryStore.reviews;
  memoryStore.goals = wipe(memoryStore.goals as Array<{ userId?: string | null }>) as typeof memoryStore.goals;
  memoryStore.goalHabits = wipe(memoryStore.goalHabits as Array<{ userId?: string | null }>) as typeof memoryStore.goalHabits;
  memoryStore.goalCheckins = wipe(memoryStore.goalCheckins as Array<{ userId?: string | null }>) as typeof memoryStore.goalCheckins;
  memoryStore.goalHabitLinks = wipe(memoryStore.goalHabitLinks as Array<{ userId?: string | null }>) as typeof memoryStore.goalHabitLinks;
  memoryStore.goalPillarLinks = wipe(memoryStore.goalPillarLinks as Array<{ userId?: string | null }>) as typeof memoryStore.goalPillarLinks;
  return { ok: true };
}
